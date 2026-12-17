const $ = s => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
let working = mergeSettings({});
let usage = {};

function dayFor(id) {
  if (id === "gemini") return new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
  const p = n => String(n).padStart(2, "0"), d = new Date();
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}

async function init() {
  const d = await chrome.storage.local.get(["settings", "usage"]);
  working = mergeSettings(d.settings);
  usage = d.usage || {};
  renderProviders();
  renderRest();
}

function paint(msgEl, inputEl, issues, opts) {
  msgEl.className = "fieldmsg";
  msgEl.textContent = "";
  inputEl.removeAttribute("aria-invalid");
  if (!opts.show) return;
  const errs = issues.filter(i => i.level === "error"), warns = issues.filter(i => i.level === "warn");
  if (errs.length) {
    msgEl.classList.add("bad");
    msgEl.textContent = errs.map(i => i.message).join(" ");
    inputEl.setAttribute("aria-invalid", "true");
  } else if (warns.length) {
    msgEl.classList.add("warn");
    msgEl.textContent = warns.map(i => i.message).join(" ") + " You can still test it.";
  } else if (opts.good) {
    msgEl.classList.add("good");
    msgEl.textContent = opts.good;
  }
}

function renderProviders() {
  const box = $("#providers");
  box.innerHTML = "";
  working.order.forEach((id, idx) => {
    const P = PROVIDERS[id], cfg = working.providers[id];
    const card = el("div", "prov" + (cfg.enabled === false ? " off" : ""));

    const head = el("div", "prov-head");
    const badge = el("span", "verified", "Verified");
    badge.hidden = !cfg.verifiedAt;
    if (cfg.verifiedAt) badge.title = "Verified by your backend on " + new Date(cfg.verifiedAt).toLocaleString();
    head.append(el("span", "rank", "#" + (idx + 1)), el("span", "name", P.label), badge, el("span", "spacer"));
    const up = el("button", "mini", "Up"), down = el("button", "mini", "Down");
    up.disabled = idx === 0; down.disabled = idx === working.order.length - 1;
    up.setAttribute("aria-label", "Move " + P.label + " up"); down.setAttribute("aria-label", "Move " + P.label + " down");
    up.addEventListener("click", () => { swap(idx, idx - 1); });
    down.addEventListener("click", () => { swap(idx, idx + 1); });
    const en = el("label", "switch");
    const cb = el("input"); cb.type = "checkbox"; cb.checked = cfg.enabled !== false;
    cb.addEventListener("change", () => { cfg.enabled = cb.checked; card.classList.toggle("off", !cb.checked); });
    en.append(cb, document.createTextNode(" Use"));
    head.append(up, down, en);
    card.appendChild(head);

    const keyLabel = el("label", "", "API key (token)");
    const row = el("div", "keyrow");
    const key = el("input"); key.type = "password"; key.autocomplete = "off"; key.value = cfg.apiKey; key.placeholder = "Paste your key";
    key.setAttribute("aria-label", P.label + " API key");
    const show = el("button", "mini", "Show");
    show.type = "button";
    show.addEventListener("click", () => { const hidden = key.type === "password"; key.type = hidden ? "text" : "password"; show.textContent = hidden ? "Hide" : "Show"; });
    const get = el("a", "", "Get a key"); get.href = P.keyUrl; get.target = "_blank"; get.rel = "noopener noreferrer";
    row.append(key, show, get);
    keyLabel.appendChild(row);
    card.appendChild(keyLabel);
    const keyMsg = el("p", "fieldmsg");
    keyMsg.setAttribute("aria-live", "polite");
    card.appendChild(keyMsg);

    const two = el("div", "two");
    const mLabel = el("label", "", "Model");
    const model = el("input"); model.type = "text"; model.value = cfg.model;
    mLabel.appendChild(model);
    const cLabel = el("label", "", "Daily request cap (0 = none)");
    const cap = el("input"); cap.type = "number"; cap.min = "0"; cap.value = cfg.cap;
    cLabel.appendChild(cap);
    two.append(mLabel, cLabel);
    card.appendChild(two);
    const modelMsg = el("p", "fieldmsg");
    modelMsg.setAttribute("aria-live", "polite");
    card.appendChild(modelMsg);

    // Current form values, checked against the provider's schema.
    const vals = () => ({ apiKey: key.value.trim(), model: model.value.trim(), cap: parseInt(cap.value, 10) || 0 });
    const refresh = () => {
      if ($("#backendOn").checked) { paint(keyMsg, key, [], { show: false }); paint(modelMsg, model, [], { show: false }); return; }
      const v = vals(), issues = validateSchema(providerSchema(id), v);
      paint(keyMsg, key, issues.filter(i => i.path === "apiKey"), { show: !!v.apiKey, good: "Format looks right (not tested yet)." });
      paint(modelMsg, model, issues.filter(i => i.path === "model" || i.path === "cap"), { show: true });
    };
    key.addEventListener("input", () => { cfg.apiKey = key.value.trim(); delete cfg.verifiedAt; badge.hidden = true; refresh(); });
    model.addEventListener("input", () => { cfg.model = model.value.trim(); delete cfg.verifiedAt; badge.hidden = true; refresh(); });
    cap.addEventListener("input", () => { cfg.cap = Math.max(0, parseInt(cap.value, 10) || 0); refresh(); });
    refresh();

    card.appendChild(el("p", "note", P.note));

    const u = usage[id] || {};
    const used = u.day === dayFor(id) ? (u.count || 0) : 0;
    let line = "Used today: " + used + (cfg.cap > 0 ? " of " + cfg.cap : "");
    if (u.blockedDay === dayFor(id)) line += ". The provider reported its limit is reached; it will be tried again tomorrow.";
    card.appendChild(el("p", "stat", line));
    if (u.lastError) card.appendChild(el("p", "stat bad", "Last problem: " + u.lastError));

    // Test = step 1 format check, step 2 live call (only if step 1 passes).
    const test = el("div", "test");
    const tb = el("button", "", "Test this key");
    const res = el("div", "testres");
    res.setAttribute("role", "status");
    tb.addEventListener("click", async () => {
      const v = vals();
      res.replaceChildren();
      const line = (cls, text) => { const d = el("div", cls, text); res.appendChild(d); return d; };
      const backend = readBackend();
      tb.disabled = true;
      try {
        if (backend.enabled) {
          // Your backend does everything. We only send the three values and read the answer.
          const berrs = validateSchema(BACKEND_SETTINGS_SCHEMA, { url: backend.url, timeoutSec: backend.timeoutSec }).filter(i => i.level === "error");
          if (berrs.length) { line("no", "Backend settings need fixing, nothing was sent. " + berrs.map(i => i.message).join(" ")); return; }
          const live = line("muted", "Testing with your backend…");
          const r = await chrome.runtime.sendMessage({ type: "backendTest", id, cfg: { apiKey: v.apiKey, model: v.model }, backend });
          if (!r) { live.className = "no"; live.textContent = "No response."; return; }
          const facts = [];
          if (typeof r.authenticationValid === "boolean") facts.push("API key valid: " + (r.authenticationValid ? "yes" : "no"));
          if (typeof r.modelAvailable === "boolean") facts.push("Model available: " + (r.modelAvailable ? "yes" : "no"));
          if (r.ok) {
            live.className = "ok";
            live.textContent = "Success: " + r.message;
            if (facts.length) line("muted", facts.join(", "));
            await addProviderToTool(id, v);
            cfg.verifiedAt = working.providers[id].verifiedAt;
            badge.hidden = false;
            badge.title = "Verified by your backend on " + new Date(cfg.verifiedAt).toLocaleString();
            line("ok", P.label + " (" + v.model + ") was added to the tool and is ready to use.");
          } else {
            live.className = "no";
            live.textContent = (r.httpStatus && r.httpStatus !== 200 ? "Error (HTTP " + r.httpStatus + "): " : "Error: ") + r.message;
            if (facts.length) line("muted", facts.join(", "));
          }
          return;
        }
        // Backend switched off: built-in format check, then a live call to the provider.
        if (!v.apiKey) { line("no", "Step 1, format check: paste your API key first."); return; }
        const issues = validateSchema(providerSchema(id), v);
        const errs = issues.filter(i => i.level === "error"), warns = issues.filter(i => i.level === "warn");
        if (errs.length) {
          line("no", "Step 1, format check failed: " + errs.map(i => i.message).join(" "));
          line("muted", "Step 2, live test skipped. No request was sent.");
          return;
        }
        line(warns.length ? "warnc" : "ok", "Step 1, format check: " + (warns.length ? "passed, with a note. " + warns.map(i => i.message).join(" ") : "passed."));
        const live = line("muted", "Step 2, live test: contacting " + P.label + "…");
        const r = await chrome.runtime.sendMessage({ type: "test", id, cfg: { apiKey: v.apiKey, model: v.model } });
        live.className = r && r.ok ? "ok" : "no";
        live.textContent = "Step 2, live test: " + (r ? r.message : "No response.");
      } catch (e) {
        line("no", "Test failed: " + e.message);
      } finally { tb.disabled = false; }
    });
    test.append(tb, res);
    card.appendChild(test);
    box.appendChild(card);
  });
}

function swap(a, b) {
  const o = working.order;
  [o[a], o[b]] = [o[b], o[a]];
  renderProviders();
}

function renderRest() {
  const s = working;
  $("#interests").value = s.interests;
  $("#autoRate").checked = s.autoRate;
  $("#perSource").value = s.perSource;
  $("#maxAge").value = s.maxAgeDays;
  $("#openOnFetch").checked = s.openOnFetch;
  $("#briefingOn").checked = s.briefing !== false;
  $("#backendOn").checked = !!s.backend.enabled;
  $("#backendUrl").value = s.backend.url;
  $("#backendTimeout").value = s.backend.timeoutSec;
  refreshBackend();
  renderProviders();
  const ph = s.phone;
  $("#phoneVia").value = ph.via;
  $("#minImp").value = String(ph.minImportance);
  $("#incBriefing").checked = ph.includeBriefing !== false;
  $("#tgToken").value = ph.tgToken;
  $("#tgChat").value = ph.tgChat;
  $("#ntfyTopic").value = ph.ntfyTopic;
  togglePhoneBoxes();
  const box = $("#sourceList");
  box.innerHTML = "";
  DEFAULT_SOURCES.forEach(src => {
    const l = el("label", "row");
    const cb = el("input"); cb.type = "checkbox"; cb.dataset.id = src.id; cb.checked = s.enabled[src.id] !== false;
    l.append(cb, document.createTextNode(COMPANIES[src.company].label + ": " + src.name));
    box.appendChild(l);
  });
  $("#custom").value = (s.custom || []).map(c => c.name + " | " + c.url).join("\n");
}

async function save() {
  // Format-check every provider that has a key. Real problems block the save; advice does not.
  const problems = [];
  working.order.forEach(id => {
    const cfg = working.providers[id];
    if (!cfg.apiKey || cfg.enabled === false || $("#backendOn").checked) return;
    validateSchema(providerSchema(id), { apiKey: cfg.apiKey, model: cfg.model, cap: cfg.cap })
      .filter(i => i.level === "error").forEach(i => problems.push(PROVIDERS[id].label + ": " + i.message));
  });
  const ag = readBackend();
  if (ag.enabled) {
    validateSchema(BACKEND_SETTINGS_SCHEMA, { url: ag.url, timeoutSec: ag.timeoutSec })
      .filter(i => i.level === "error").forEach(i => problems.push("Backend: " + i.message));
  }
  if (problems.length) {
    $("#saveMsg").className = "no";
    $("#saveMsg").textContent = "Not saved. Fix these first. " + problems.join(" ");
    return;
  }
  $("#saveMsg").className = "muted";
  const custom = [];
  $("#custom").value.split("\n").forEach(line => {
    line = line.trim(); if (!line) return;
    const parts = line.split("|").map(x => x.trim());
    const url = parts.length > 1 ? parts[1] : parts[0];
    const name = parts.length > 1 ? parts[0] : "";
    try { const u = new URL(/^https?:\/\//i.test(url) ? url : "https://" + url); custom.push({ name: name || u.hostname, url: u.href }); } catch (e) { /* skip invalid */ }
  });
  // First await in the click handler so it counts as a user gesture.
  let granted = true;
  const origins = Array.from(new Set(custom.map(c => new URL(c.url).origin + "/*")));
  if (origins.length) granted = await chrome.permissions.request({ origins });

  const enabled = {};
  document.querySelectorAll("#sourceList input").forEach(cb => { if (!cb.checked) enabled[cb.dataset.id] = false; });
  const settings = {
    enabled, custom,
    interests: $("#interests").value.trim(),
    autoRate: $("#autoRate").checked,
    briefing: $("#briefingOn").checked,
    backend: readBackend(),
    phone: readPhone(),
    perSource: Math.min(10, Math.max(1, +$("#perSource").value || 4)),
    maxAgeDays: Math.min(365, Math.max(1, +$("#maxAge").value || 30)),
    openOnFetch: $("#openOnFetch").checked,
    providers: working.providers,
    order: working.order
  };
  await chrome.storage.local.set({ settings });
  working = mergeSettings(settings);
  renderProviders();
  $("#saveMsg").textContent = granted
    ? "Saved. Back on the dashboard, Explain will use these providers in this order."
    : "Saved, but Chrome needs permission to read your custom sites. Save again and allow it.";
}

$("#save").addEventListener("click", save);
$("#saveTop").addEventListener("click", save);
$("#resetUsage").addEventListener("click", async () => {
  await chrome.storage.local.remove("usage");
  usage = {};
  renderProviders();
  $("#resetMsg").textContent = "Counters reset.";
});

init();


// ---------- phone alerts ----------
function readPhone() {
  return {
    via: $("#phoneVia").value,
    minImportance: +$("#minImp").value || 4,
    includeBriefing: $("#incBriefing").checked,
    tgToken: $("#tgToken").value.trim(),
    tgChat: $("#tgChat").value.trim(),
    ntfyTopic: $("#ntfyTopic").value.trim()
  };
}
function togglePhoneBoxes() {
  const v = $("#phoneVia").value;
  $("#tgBox").hidden = v !== "telegram";
  $("#ntfyBox").hidden = v !== "ntfy";
  $("#testPhone").disabled = v === "off";
}
$("#phoneVia").addEventListener("change", togglePhoneBoxes);
$("#genTopic").addEventListener("click", () => {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  $("#ntfyTopic").value = "aiupdates-" + Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
});
$("#findChat").addEventListener("click", async () => {
  const msg = $("#findMsg");
  msg.className = "muted"; msg.textContent = "Looking…";
  try {
    const r = await chrome.runtime.sendMessage({ type: "findChat", token: $("#tgToken").value.trim() });
    if (r && r.ok) { $("#tgChat").value = r.chatId; msg.className = "ok"; } else msg.className = "no";
    msg.textContent = r ? r.message : "No response.";
  } catch (e) { msg.className = "no"; msg.textContent = e.message; }
});
$("#testPhone").addEventListener("click", async () => {
  const btn = $("#testPhone"), msg = $("#phoneMsg");
  btn.disabled = true; msg.className = "muted"; msg.textContent = "Sending…";
  try {
    const r = await chrome.runtime.sendMessage({ type: "phoneTest", cfg: readPhone() });
    msg.className = r && r.ok ? "ok" : "no";
    msg.textContent = r ? r.message : "No response.";
  } catch (e) { msg.className = "no"; msg.textContent = e.message; }
  btn.disabled = false;
});


// ---------- your backend (the Test button) ----------
function readBackend() {
  return { enabled: $("#backendOn").checked, url: $("#backendUrl").value.trim(), timeoutSec: parseInt($("#backendTimeout").value, 10) || 15 };
}
function refreshBackend() {
  const a = readBackend();
  const issues = validateSchema(BACKEND_SETTINGS_SCHEMA, { url: a.url, timeoutSec: a.timeoutSec });
  paint($("#backendMsg"), $("#backendUrl"), issues.filter(i => i.path === "url"), {
    show: !!a.url || a.enabled, good: "Looks right. This address stays on your computer."
  });
}
["#backendOn", "#backendUrl", "#backendTimeout"].forEach(sel => {
  $(sel).addEventListener("input", refreshBackend);
  $(sel).addEventListener("change", refreshBackend);
});



// Redraw the provider cards when the backend is switched on or off (built-in hints depend on it).
$("#backendOn").addEventListener("change", renderProviders);


// A provider that your backend verified is stored straight away, so Explain can use it without pressing Save.
// Only this provider's key and model are written; unsaved edits elsewhere on the page are left alone.
async function addProviderToTool(id, v) {
  const stored = (await chrome.storage.local.get("settings")).settings || {};
  const providers = { ...(stored.providers || {}) };
  const verifiedAt = Date.now();
  providers[id] = { ...(providers[id] || {}), apiKey: v.apiKey, model: v.model, enabled: true, verifiedAt };
  await chrome.storage.local.set({ settings: { ...stored, providers } });
  const cfg = working.providers[id];
  cfg.apiKey = v.apiKey; cfg.model = v.model; cfg.enabled = true; cfg.verifiedAt = verifiedAt;
}
