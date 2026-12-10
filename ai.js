// Provider adapters and the router that respects each provider's daily limit.
// Loaded by background.js with importScripts (needs sources.js first).

class ProviderError extends Error {
  constructor(kind, message, extra) {
    super(message);
    this.kind = kind; // "quota" | "auth" | "other"
    Object.assign(this, extra || {});
  }
}

async function httpJson(url, init) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 60000);
  let res;
  try {
    res = await fetch(url, { ...init, signal: ctl.signal });
  } catch (e) {
    throw new ProviderError("other", e.name === "AbortError" ? "timed out" : "network error: " + e.message);
  } finally { clearTimeout(t); }
  const raw = await res.text();
  let data = null;
  try { data = JSON.parse(raw); } catch (e) { /* not JSON */ }
  if (!res.ok) {
    let msg = data && data.error && (data.error.message || data.error);
    if (!msg && data && data.message) msg = data.message;
    msg = typeof msg === "string" ? msg : (msg ? JSON.stringify(msg) : (raw.slice(0, 200) || "HTTP " + res.status));
    const ra = parseFloat(res.headers && res.headers.get && res.headers.get("retry-after"));
    const extra = { status: res.status, retryAfter: isNaN(ra) ? null : ra };
    if (res.status === 401 || res.status === 403) throw new ProviderError("auth", msg, extra);
    if (res.status === 400 && /api key|api_key|invalid key/i.test(msg)) throw new ProviderError("auth", msg, extra);
    if (res.status === 429 || res.status === 402 || /RESOURCE_EXHAUSTED|insufficient balance|quota/i.test(msg)) {
      throw new ProviderError("quota", msg, extra);
    }
    throw new ProviderError("other", msg, extra);
  }
  return data || {};
}

const CALLERS = {
  async claude(cfg, system, user) {
    const d = await httpJson("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": cfg.apiKey,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true"
      },
      body: JSON.stringify({ model: cfg.model, max_tokens: 1500, system, messages: [{ role: "user", content: user }] })
    });
    return (d.content || []).filter(c => c.type === "text").map(c => c.text).join("");
  },

  async openai(cfg, system, user) {
    const body = { model: cfg.model, instructions: system, input: user, max_output_tokens: 2000, reasoning: { effort: "low" } };
    const go = b => httpJson("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { "content-type": "application/json", Authorization: "Bearer " + cfg.apiKey },
      body: JSON.stringify(b)
    });
    let d;
    try { d = await go(body); }
    catch (e) {
      // If the model rejects the reasoning setting, retry once without it.
      if (e.kind === "other" && e.status === 400) { delete body.reasoning; d = await go(body); } else throw e;
    }
    if (typeof d.output_text === "string" && d.output_text) return d.output_text;
    const parts = [];
    (d.output || []).forEach(o => {
      if (o.type === "message") (o.content || []).forEach(c => { if (c.type === "output_text" && c.text) parts.push(c.text); });
    });
    return parts.join("");
  },

  async deepseek(cfg, system, user, json) {
    const body = {
      model: cfg.model, stream: false, max_tokens: 1800,
      messages: [{ role: "system", content: system }, { role: "user", content: user }]
    };
    if (json) body.response_format = { type: "json_object" };
    const d = await httpJson("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", Authorization: "Bearer " + cfg.apiKey },
      body: JSON.stringify(body)
    });
    const m = d.choices && d.choices[0] && d.choices[0].message;
    return (m && m.content) || "";
  },

  async gemini(cfg, system, user, json) {
    const gen = { maxOutputTokens: 3000, temperature: 0.2 };
    if (json) gen.responseMimeType = "application/json";
    const d = await httpJson("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(cfg.model) + ":generateContent", {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": cfg.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: gen
      })
    });
    const cand = d.candidates && d.candidates[0];
    const text = cand && cand.content && cand.content.parts ? cand.content.parts.map(p => p.text || "").join("") : "";
    if (!text) {
      const why = (d.promptFeedback && d.promptFeedback.blockReason) || (cand && cand.finishReason) || "empty reply";
      throw new ProviderError("other", "Gemini returned no text (" + why + ")");
    }
    return text;
  }
};

function dayKeyFor(providerId, now) {
  now = now || new Date();
  if (providerId === "gemini") return now.toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
  const p = n => String(n).padStart(2, "0");
  return now.getFullYear() + "-" + p(now.getMonth() + 1) + "-" + p(now.getDate());
}

// Tries providers in your priority order. Skips one that is over its daily cap, was rejected with a
// quota error today, or is rate-limited right now. Moves to the next on any failure.
async function runWithProviders(settings, system, user, opts) {
  const json = !opts || opts.json !== false;
  const stored = await chrome.storage.local.get("usage");
  const usage = stored.usage || {};
  const attempts = [];
  const now = Date.now();
  let tried = 0;

  for (const id of settings.order) {
    const cfg = settings.providers[id];
    if (!cfg || !cfg.apiKey || cfg.enabled === false) continue;
    tried++;
    const label = PROVIDERS[id].label;
    const day = dayKeyFor(id);
    const u = usage[id] || {};
    if (u.day !== day) { u.day = day; u.count = 0; }
    usage[id] = u;

    if (cfg.cap > 0 && u.count >= cfg.cap) {
      attempts.push({ id, label, status: "skipped", detail: "daily cap of " + cfg.cap + " reached" });
      continue;
    }
    if (u.blockedDay === day) {
      attempts.push({ id, label, status: "skipped", detail: "provider limit reached for today" });
      continue;
    }
    if (u.blockedUntil && u.blockedUntil > now) {
      attempts.push({ id, label, status: "skipped", detail: "rate-limited, retry in about " + Math.ceil((u.blockedUntil - now) / 1000) + "s" });
      continue;
    }

    try {
      const text = await CALLERS[id](cfg, system, user, json);
      if (!text || !text.trim()) throw new ProviderError("other", "empty reply");
      u.count++;
      delete u.lastError;
      await chrome.storage.local.set({ usage });
      return { text, provider: id, label, model: cfg.model, attempts };
    } catch (e) {
      const kind = e.kind || "other";
      if (kind === "quota") {
        if (e.retryAfter != null && e.retryAfter <= 120) u.blockedUntil = Date.now() + (e.retryAfter + 1) * 1000;
        else u.blockedDay = day;
        u.lastError = "Limit reached: " + e.message;
      } else if (kind === "auth") {
        u.lastError = "Key rejected: " + e.message;
      } else {
        u.lastError = e.message;
      }
      attempts.push({ id, label, status: "failed", detail: kind === "quota" ? "limit reached" : (kind === "auth" ? "key rejected" : e.message) });
      await chrome.storage.local.set({ usage });
    }
  }
  const err = new Error(tried ? "No provider could answer right now." : "No AI provider is set up.");
  err.attempts = attempts;
  err.noProvider = !tried;
  throw err;
}

// Pulls a JSON object or array out of a model reply, tolerating code fences and extra words.
function extractJson(text) {
  const t = String(text || "").replace(/```json|```/gi, "").trim();
  try { return JSON.parse(t); } catch (e) { /* fall through */ }
  const spans = [["{", "}"], ["[", "]"]]
    .map(([o, c]) => [t.indexOf(o), t.lastIndexOf(c)])
    .filter(([s, e]) => s >= 0 && e > s)
    .sort((a, b) => a[0] - b[0]);
  for (const [s, e] of spans) {
    try { return JSON.parse(t.slice(s, e + 1)); } catch (err) { /* try next */ }
  }
  return null;
}
