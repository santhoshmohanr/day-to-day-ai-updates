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

function renderProviders() {
  const box = $("#providers");
  box.innerHTML = "";
  working.order.forEach((id, idx) => {
    const P = PROVIDERS[id], cfg = working.providers[id];
    const card = el("div", "prov" + (cfg.enabled === false ? " off" : ""));

    const head = el("div", "prov-head");
    head.append(el("span", "rank", "#" + (idx + 1)), el("span", "name", P.label), el("span", "spacer"));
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

    const keyLabel = el("label", "", "API key");
    const row = el("div", "keyrow");
    const key = el("input"); key.type = "password"; key.autocomplete = "off"; key.value = cfg.apiKey; key.placeholder = "Paste your key";
    key.setAttribute("aria-label", P.label + " API key");
    key.addEventListener("input", () => { cfg.apiKey = key.value.trim(); });
    const show = el("button", "mini", "Show");
    show.type = "button";
    show.addEventListener("click", () => { const hidden = key.type === "password"; key.type = hidden ? "text" : "password"; show.textContent = hidden ? "Hide" : "Show"; });
    const get = el("a", "", "Get a key"); get.href = P.keyUrl; get.target = "_blank"; get.rel = "noopener noreferrer";
    row.append(key, show, get);
    keyLabel.appendChild(row);
    card.appendChild(keyLabel);

    const two = el("div", "two");
    const mLabel = el("label", "", "Model");
    const model = el("input"); model.type = "text"; model.value = cfg.model;
    model.addEventListener("input", () => { cfg.model = model.value.trim() || P.model; });
    mLabel.appendChild(model);
    const cLabel = el("label", "", "Daily request cap (0 = none)");
    const cap = el("input"); cap.type = "number"; cap.min = "0"; cap.value = cfg.cap;
    cap.addEventListener("input", () => { cfg.cap = Math.max(0, parseInt(cap.value, 10) || 0); });
    cLabel.appendChild(cap);
    two.append(mLabel, cLabel);
    card.appendChild(two);

    card.appendChild(el("p", "note", P.note));

    const u = usage[id] || {};
    const used = u.day === dayFor(id) ? (u.count || 0) : 0;
    let line = "Used today: " + used + (cfg.cap > 0 ? " of " + cfg.cap : "");
    if (u.blockedDay === dayFor(id)) line += ". The provider reported its limit is reached; it will be tried again tomorrow.";
    card.appendChild(el("p", "stat", line));
    if (u.lastError) card.appendChild(el("p", "stat bad", "Last problem: " + u.lastError));

    const test = el("div", "test");
    const tb = el("button", "", "Test this key");
    const res = el("span");
    res.setAttribute("role", "status");
    tb.addEventListener("click", async () => {
      tb.disabled = true; res.className = ""; res.textContent = "Testing…";
      try {
        const r = await chrome.runtime.sendMessage({ type: "test", id, cfg: { apiKey: cfg.apiKey, model: cfg.model } });
        res.className = r && r.ok ? "ok" : "no"; res.textContent = r ? r.message : "No response.";
      } catch (e) { res.className = "no"; res.textContent = e.message; }
      tb.disabled = false;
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
    phone: readPhone(),
    perSource: Math.min(10, Math.max(1, +$("#perSource").value || 4)),
    maxAgeDays: Math.min(365, Math.max(1, +$("#maxAge").value || 30)),
    openOnFetch: $("#openOnFetch").checked,
    providers: working.providers,
    order: working.order
  };
  await chrome.storage.local.set({ settings });
  working = mergeSettings(settings);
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
