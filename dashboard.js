const $ = s => document.querySelector(s);
const state = {
  items: [], saved: {}, settings: mergeSettings({}), status: null, usage: {}, explanations: {},
  tab: "recent", view: "columns", company: "all", important: false, busy: new Set(), errors: {},
  briefing: null, chats: {}, quizzes: {}, quizAnswers: {}, drafts: {},
  askOpen: new Set(), quizOpen: new Set(), askBusy: new Set(), quizBusy: new Set(), askErr: {}, quizErr: {}, sendState: {}, modalId: null
};
try { const v = localStorage.getItem("view"); if (v === "list" || v === "columns") state.view = v; } catch (e) { /* storage blocked */ }

const startOfDay = (off = 0) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - off); return d.getTime(); };
const fmtDate = ts => new Date(ts).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

async function load() {
  const d = await chrome.storage.local.get(["items", "saved", "settings", "status", "usage", "explanations", "briefing", "chats", "quizzes"]);
  state.items = d.items || [];
  state.saved = d.saved || {};
  state.settings = mergeSettings(d.settings);
  state.status = d.status || null;
  state.usage = d.usage || {};
  state.explanations = d.explanations || {};
  state.briefing = d.briefing || null;
  state.chats = d.chats || {};
  state.quizzes = d.quizzes || {};
  renderTop();
  renderBriefing();
  renderFeed();
}

function dayFor(id) {
  if (id === "gemini") return new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
  const p = n => String(n).padStart(2, "0"), d = new Date();
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}

const importanceOf = it => (state.explanations[it.id] && state.explanations[it.id].importance) || it.importance || 0;
const recentItems = () => { const from = startOfDay(1); return state.items.filter(it => it.firstSeen >= from); };

function pulseButton(label, value, sub, hot, onClick) {
  const b = el("button", "pulse-item");
  b.append(el("p", "p-label", label), el("p", "p-value" + (hot ? " hot" : ""), String(value)), el("p", "p-sub", sub));
  b.addEventListener("click", onClick);
  return b;
}

function renderTop() {
  const st = state.status;
  if (st) {
    const f = d => d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
    let line = f(new Date(startOfDay(1))) + " to " + f(new Date()) + ". " + st.message + " Last checked " + new Date(st.time).toLocaleString() + ".";
    if (st.errors && st.errors.length) line += " Skipped: " + st.errors.join("; ");
    $("#status").textContent = line;
  }
  const savedN = Object.keys(state.saved).length;
  $("#savedCount").textContent = savedN;

  const recent = recentItems(), todayN = recent.filter(it => it.firstSeen >= startOfDay(0)).length;
  const impN = recent.filter(it => importanceOf(it) >= 4).length;
  const box = $("#pulse");
  box.innerHTML = "";
  box.appendChild(pulseButton("New in 2 days", recent.length, todayN + " arrived today", false, () => { setTab("recent"); setImportant(false); }));
  box.appendChild(pulseButton("Important", impN, impN ? "Show only these" : "Nothing rated 4 or 5", impN > 0, () => { setTab("recent"); setImportant(true); }));
  box.appendChild(pulseButton("Bookmarked", savedN, "Kept until you remove them", false, () => setTab("saved")));

  const ai = el("div");
  ai.appendChild(el("p", "p-label", "AI requests today"));
  const active = state.settings.order.filter(id => state.settings.providers[id].apiKey && state.settings.providers[id].enabled !== false);
  if (!active.length) {
    const p = el("p", "p-sub");
    p.append("No AI provider yet. ");
    const a = el("a", "", "Add an API key");
    a.href = "#"; a.addEventListener("click", e => { e.preventDefault(); chrome.runtime.openOptionsPage(); });
    p.append(a, " to use Explain.");
    ai.appendChild(p);
  } else {
    active.forEach(id => {
      const cfg = state.settings.providers[id], u = state.usage[id] || {};
      const used = u.day === dayFor(id) ? (u.count || 0) : 0;
      const blocked = u.blockedDay === dayFor(id);
      const full = blocked || (cfg.cap > 0 && used >= cfg.cap);
      const row = el("div", "meter-row");
      row.appendChild(el("span", "", PROVIDERS[id].label.split(" ")[0]));
      const m = el("div", "meter");
      const fill = el("i", full ? "full" : "");
      fill.style.width = (cfg.cap > 0 ? Math.min(100, Math.round(used / cfg.cap * 100)) : (used ? 12 : 0)) + "%";
      m.appendChild(fill);
      row.appendChild(m);
      row.appendChild(el("span", "num" + (full ? " full" : ""), blocked ? "limit reached" : (cfg.cap > 0 ? used + "/" + cfg.cap : used + " used")));
      ai.appendChild(row);
    });
  }
  box.appendChild(ai);
}

function visibleItems() {
  if (state.tab === "saved") return Object.values(state.saved).sort((a, b) => b.savedAt - a.savedAt);
  return recentItems().sort((a, b) => importanceOf(b) - importanceOf(a) || b.firstSeen - a.firstSeen || b.date - a.date);
}

function renderChips(base) {
  const box = $("#chips");
  box.innerHTML = "";
  const show = state.view === "list" && state.tab === "recent" && base.length > 0;
  box.hidden = !show;
  if (!show) return;
  const counts = {};
  base.forEach(it => { counts[it.company] = (counts[it.company] || 0) + 1; });
  const mk = (key, label, n) => {
    const b = el("button", "chip", label + " " + n);
    b.setAttribute("aria-pressed", String(state.company === key));
    b.addEventListener("click", () => { state.company = key; renderFeed(); });
    box.appendChild(b);
  };
  mk("all", "All", base.length);
  Object.keys(counts).forEach(k => mk(k, (COMPANIES[k] || COMPANIES.custom).label, counts[k]));
}

function setTab(tab) {
  state.tab = tab; state.company = "all";
  document.querySelectorAll(".tabs button").forEach(x => x.setAttribute("aria-pressed", String(x.dataset.tab === tab)));
  renderFeed();
}
function setImportant(v) {
  state.important = v;
  $("#importantOnly").checked = v;
  renderFeed();
}
function setView(v) {
  state.view = v;
  try { localStorage.setItem("view", v); } catch (e) { /* storage blocked */ }
  document.querySelectorAll(".seg button").forEach(x => x.setAttribute("aria-pressed", String(x.dataset.view === v)));
  renderFeed();
}

function explanationBody(ex) {
  const box = el("div", "m-exp");
  if (ex.headline) box.appendChild(el("h3", "", ex.headline));
  const sec = (title, text) => { if (text) box.append(el("h4", "", title), el("p", "", text)); };
  sec("What changed", ex.what_changed);
  sec("Why it matters", ex.why_it_matters);
  if (ex.key_terms && ex.key_terms.length) {
    box.appendChild(el("h4", "", "Key terms"));
    const dl = el("dl");
    ex.key_terms.forEach(t => dl.append(el("dt", "", t.term), el("dd", "", t.meaning)));
    box.appendChild(dl);
  }
  if (ex.what_to_do) {
    const todo = el("div", "todo");
    todo.append(el("strong", "", "What to do"), el("p", "", ex.what_to_do));
    box.appendChild(todo);
  }
  if (ex.caveat) box.appendChild(el("p", "caveat", ex.caveat));
  box.appendChild(el("p", "by", "Explained by " + ex.provider + " (" + ex.model + ") from " + ex.basis + ". Check the original link for details."));
  return box;
}

const CHATS = [["Claude", "https://claude.ai/new"], ["ChatGPT", "https://chatgpt.com/"], ["DeepSeek", "https://chat.deepseek.com/"], ["Gemini", "https://gemini.google.com/app"]];

function errorBlock(it, err) {
  const box = el("div", "exp err");
  box.setAttribute("role", "alert");
  if (err.reason === "no-provider") {
    box.appendChild(el("p", "", "No AI provider is set up yet. Add an API key in Settings, or copy the prompt and use a free chat site."));
  } else if (err.reason === "all-failed") {
    box.appendChild(el("p", "", "No provider could answer right now."));
  } else {
    box.appendChild(el("p", "", err.message || "Something went wrong."));
  }
  if (err.attempts && err.attempts.length) {
    const ul = el("ul");
    err.attempts.forEach(a => ul.appendChild(el("li", "", a.label + ": " + a.status + " (" + a.detail + ")")));
    box.appendChild(ul);
  }
  if (err.reason !== "missing" && err.reason !== "no-text") {
    const row = el("div", "row");
    const copy = el("button", "", "Copy prompt for a free chat");
    copy.addEventListener("click", async () => {
      copy.disabled = true;
      const r = await chrome.runtime.sendMessage({ type: "prompt", id: it.id });
      if (r && r.ok) {
        try { await navigator.clipboard.writeText(r.text); copy.textContent = "Copied. Paste it into a chat."; }
        catch (e) { copy.textContent = "Could not copy"; }
      } else { copy.textContent = "Could not build the prompt"; }
      copy.disabled = false;
    });
    row.appendChild(copy);
    CHATS.forEach(([name, url]) => { const a = el("a", "", "Open " + name); a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer"; row.appendChild(a); });
    box.appendChild(row);
  }
  return box;
}

function card(it) {
  const co = COMPANIES[it.company] || COMPANIES.custom;
  const article = el("article", "card");
  article.style.setProperty("--hue", co.hue);

  const meta = el("div", "meta");
  const imp = importanceOf(it);
  if (imp >= 4) meta.appendChild(el("span", "badge", "Important"));
  const when = el("time", "", fmtDate(it.date));
  when.title = "Published " + fmtDate(it.date);
  meta.append(el("span", "co", co.label), el("span", "src", it.source), when);

  const h = el("h3");
  const a = el("a", "", it.title);
  if (/^https?:\/\//i.test(it.link)) { a.href = it.link; a.target = "_blank"; a.rel = "noopener noreferrer"; }
  h.appendChild(a);
  article.append(meta, h);
  if (imp >= 4 && it.importanceReason) article.appendChild(el("p", "reason", it.importanceReason));

  const ex = state.explanations[it.id];
  const preview = it.summary || it.snippet;
  if (!ex && preview) article.appendChild(el("p", "snip", preview));
  if (ex) article.appendChild(el("p", "explained", "Explained by AI. Click Read explanation."));

  const foot = el("div", "foot");
  foot.appendChild(el("div"));
  const actions = el("div", "foot-actions");
  {
    const busy = state.busy.has(it.id);
    const b = el("button", "explain-btn", ex ? "Read explanation" : busy ? "Reading…" : "Explain");
    b.addEventListener("click", () => (ex || busy) ? openModal(it) : explain(it));
    actions.appendChild(b);
  }
  const ss = state.sendState[it.id] || {};
  const sendBtn = el("button", "send-btn", ss.status === "busy" ? "Sending…" : ss.status === "ok" ? "Sent" : "Send to phone");
  sendBtn.disabled = ss.status === "busy" || ss.status === "ok";
  sendBtn.addEventListener("click", () => sendToPhone(it));
  actions.appendChild(sendBtn);
  const btn = el("button", "save");
  const on = !!state.saved[it.id];
  btn.setAttribute("aria-pressed", String(on));
  btn.textContent = on ? "Bookmarked" : "Bookmark";
  btn.addEventListener("click", () => toggleSave(it));
  actions.appendChild(btn);
  foot.appendChild(actions);
  article.appendChild(foot);
  if (ss.status === "err") {
    const m = el("p", "sendmsg", ss.message);
    m.setAttribute("role", "alert");
    article.appendChild(m);
  }
  return article;
}

function renderFeed() { drawFeed(); renderModal(); }

function drawFeed() {
  const base = visibleItems();
  renderChips(base);
  const feed = $("#feed");
  feed.innerHTML = "";
  const passes = it => !state.important || importanceOf(it) >= 4;

  if (state.tab === "recent" && state.view === "columns") {
    const enabled = new Set(DEFAULT_SOURCES.filter(x => state.settings.enabled[x.id] !== false).map(x => x.company));
    const have = new Set(base.map(i => i.company));
    const cols = Object.keys(COMPANIES).filter(k => enabled.has(k) || have.has(k));
    if (!cols.length) { feed.appendChild(el("div", "empty", "Turn on at least one source in Settings.")); return; }
    const board = el("div", "board");
    cols.forEach(k => {
      const co = COMPANIES[k];
      const items = base.filter(i => i.company === k && passes(i));
      const col = el("section", "col");
      col.style.setProperty("--hue", co.hue);
      const head = el("div", "col-head");
      head.append(el("h2", "", co.label), el("span", "n", String(items.length)));
      col.appendChild(head);
      if (!items.length) col.appendChild(el("p", "none", state.important ? "Nothing important here." : "Nothing new in the last 2 days."));
      items.forEach(it => col.appendChild(card(it)));
      board.appendChild(col);
    });
    feed.appendChild(board);
    return;
  }

  if (state.company !== "all" && !base.some(i => i.company === state.company)) state.company = "all";
  const list = base.filter(i => (state.company === "all" || i.company === state.company) && passes(i));
  if (!list.length) {
    let msg = "No updates in the last 2 days. Click Refresh now to check again.";
    if (state.tab === "saved") msg = "Nothing bookmarked yet. Use Bookmark on any update to keep it here.";
    else if (state.important) msg = "No important updates right now. Turn off Important only to see everything.";
    feed.appendChild(el("div", "empty", msg));
    return;
  }
  const grid = el("div", "grid");
  if (state.tab === "saved") {
    list.forEach(it => grid.appendChild(card(it)));
  } else {
    const today = startOfDay(0);
    [["Today", it => it.firstSeen >= today], ["Yesterday", it => it.firstSeen < today]].forEach(([label, test]) => {
      const part = list.filter(test);
      if (!part.length) return;
      grid.appendChild(el("h2", "span", label));
      part.forEach(it => grid.appendChild(card(it)));
    });
  }
  feed.appendChild(grid);
}

async function explain(it) {
  // Must be the first await so the click still counts as a user gesture. If the article is on a
  // site the extension cannot read yet, Chrome asks once; declining just means the feed excerpt is used.
  if (!state.explanations[it.id] && !it.noFetch && /^https?:\/\//i.test(it.link)) {
    try { await chrome.permissions.request({ origins: [new URL(it.link).origin + "/*"] }); } catch (e) { /* ignore */ }
  }
  state.modalId = it.id;
  if (state.explanations[it.id]) { renderFeed(); return; }
  delete state.errors[it.id];
  state.busy.add(it.id);
  renderFeed();
  let r;
  try { r = await chrome.runtime.sendMessage({ type: "explain", id: it.id }); }
  catch (e) { r = { ok: false, message: e.message }; }
  state.busy.delete(it.id);
  if (r && r.ok) state.explanations[it.id] = r.explanation;
  else state.errors[it.id] = r || { message: "No response from the extension." };
  await load();
}

async function toggleSave(it) {
  const saved = { ...state.saved };
  if (saved[it.id]) delete saved[it.id]; else saved[it.id] = { ...it, savedAt: Date.now() };
  state.saved = saved;
  await chrome.storage.local.set({ saved });
  renderTop(); renderFeed();
}

document.querySelectorAll(".tabs button").forEach(b => b.addEventListener("click", () => setTab(b.dataset.tab)));
document.querySelectorAll(".seg button").forEach(b => b.addEventListener("click", () => setView(b.dataset.view)));
$("#importantOnly").addEventListener("change", e => setImportant(e.target.checked));
$("#openSettings").addEventListener("click", () => chrome.runtime.openOptionsPage());

$("#refresh").addEventListener("click", async () => {
  const btn = $("#refresh");
  btn.disabled = true; btn.textContent = "Fetching…";
  try { const r = await chrome.runtime.sendMessage({ type: "run" }); if (r && r.message) $("#status").textContent = r.message; }
  catch (e) { $("#status").textContent = "Error: " + e.message; }
  btn.disabled = false; btn.textContent = "Refresh now";
  await load();
});

chrome.storage.onChanged.addListener((ch, area) => {
  if (area !== "local") return;
  if (ch.items || ch.status || ch.saved || ch.settings || ch.usage || ch.briefing) {
    if (!state.busy.size && !state.askBusy.size && !state.quizBusy.size) load();
  }
});

document.querySelectorAll(".seg button").forEach(x => x.setAttribute("aria-pressed", String(x.dataset.view === state.view)));
load();


// ---------- daily briefing ----------
function renderBriefing() {
  const box = $("#briefing"), b = state.briefing;
  if (!b || !b.text) { box.hidden = true; return; }
  box.hidden = false;
  box.innerHTML = "";
  const todayKey = dayFor("local");
  const when = b.day === todayKey ? "Today's briefing" : "Briefing from " + new Date(b.time).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  box.append(
    el("h2", "", when),
    el("p", "brief-text", b.text),
    el("p", "by", "Written by " + b.provider + " from " + b.count + " new updates. Check the original links for details.")
  );
}

// ---------- ask a question and quiz (shown under an explanation) ----------
function toggleIn(set, id) { if (set.has(id)) set.delete(id); else set.add(id); }

function inlineError(err) {
  const box = el("div", "inline-err");
  box.setAttribute("role", "alert");
  let msg = err.message || "Something went wrong.";
  if (err.reason === "no-provider") msg = "No AI provider is set up. Add an API key in Settings.";
  else if (err.reason === "all-failed") msg = "No provider could answer right now.";
  box.appendChild(el("p", "", msg));
  if (err.attempts && err.attempts.length) {
    const ul = el("ul");
    err.attempts.forEach(a => ul.appendChild(el("li", "", a.label + ": " + a.status + " (" + a.detail + ")")));
    box.appendChild(ul);
  }
  return box;
}

function learnBlock(it) {
  const box = el("div", "learn");
  const row = el("div", "learn-row");
  const askOpen = state.askOpen.has(it.id), quizOpen = state.quizOpen.has(it.id), hasQuiz = !!state.quizzes[it.id];

  const ab = el("button", "ask-btn", "Ask a question");
  ab.setAttribute("aria-expanded", String(askOpen));
  ab.addEventListener("click", () => { toggleIn(state.askOpen, it.id); renderFeed(); });

  const qb = el("button", "quiz-btn", hasQuiz ? (quizOpen ? "Hide quiz" : "Show quiz") : "Quiz me");
  qb.setAttribute("aria-expanded", String(quizOpen));
  qb.disabled = state.quizBusy.has(it.id);
  qb.addEventListener("click", () => {
    if (hasQuiz) { toggleIn(state.quizOpen, it.id); renderFeed(); } else makeQuiz(it);
  });
  row.append(ab, qb);
  box.appendChild(row);

  if (askOpen) box.appendChild(askPanel(it));
  if (state.quizBusy.has(it.id)) box.appendChild(el("p", "spin", "Writing your quiz…"));
  if (state.quizErr[it.id]) box.appendChild(inlineError(state.quizErr[it.id]));
  if (quizOpen && hasQuiz) box.appendChild(quizPanel(it));
  return box;
}

function askPanel(it) {
  const panel = el("div", "qa");
  (state.chats[it.id] || []).forEach(t => {
    const turn = el("div", "turn");
    turn.append(el("p", "q", "You: " + t.q), el("p", "a", t.a), el("p", "by", "Answered by " + t.provider));
    panel.appendChild(turn);
  });
  const busy = state.askBusy.has(it.id);
  if (busy) panel.appendChild(el("p", "spin", "Thinking…"));
  if (state.askErr[it.id]) panel.appendChild(inlineError(state.askErr[it.id]));
  const row = el("div", "askrow");
  const input = el("input");
  input.type = "text"; input.maxLength = 500; input.disabled = busy;
  input.placeholder = "e.g. Does this affect my API calls?";
  input.setAttribute("aria-label", "Ask a question about this update");
  input.value = state.drafts[it.id] || "";
  input.addEventListener("input", () => { state.drafts[it.id] = input.value; });
  input.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); askQuestion(it, input.value); } });
  const send = el("button", "ask-send", "Send");
  send.disabled = busy;
  send.addEventListener("click", () => askQuestion(it, input.value));
  row.append(input, send);
  panel.appendChild(row);
  return panel;
}

async function askQuestion(it, text) {
  text = (text || "").trim();
  if (!text) return;
  state.drafts[it.id] = "";
  delete state.askErr[it.id];
  state.askBusy.add(it.id);
  renderFeed();
  let r;
  try { r = await chrome.runtime.sendMessage({ type: "ask", id: it.id, question: text }); }
  catch (e) { r = { ok: false, message: e.message }; }
  state.askBusy.delete(it.id);
  if (!(r && r.ok)) { state.askErr[it.id] = r || { message: "No response from the extension." }; state.drafts[it.id] = text; }
  await load();
}

async function makeQuiz(it) {
  delete state.quizErr[it.id];
  state.quizBusy.add(it.id);
  renderFeed();
  let r;
  try { r = await chrome.runtime.sendMessage({ type: "quiz", id: it.id }); }
  catch (e) { r = { ok: false, message: e.message }; }
  state.quizBusy.delete(it.id);
  if (r && r.ok) { state.quizzes[it.id] = r.quiz; state.quizOpen.add(it.id); state.quizAnswers[it.id] = {}; }
  else state.quizErr[it.id] = r || { message: "No response from the extension." };
  await load();
}

function quizPanel(it) {
  const quiz = state.quizzes[it.id];
  const answers = state.quizAnswers[it.id] = state.quizAnswers[it.id] || {};
  const box = el("div", "quiz");
  quiz.questions.forEach((q, qi) => {
    const fs = el("fieldset");
    fs.appendChild(el("legend", "", (qi + 1) + ". " + q.q));
    const opts = el("div", "opts");
    const picked = answers[qi];
    q.choices.forEach((c, ci) => {
      const b = el("button", "", c);
      b.type = "button";
      if (picked !== undefined) {
        b.disabled = true;
        if (ci === q.answer) b.className = "right";
        else if (ci === picked) b.className = "wrong";
        b.setAttribute("aria-pressed", String(ci === picked));
      }
      b.addEventListener("click", () => { answers[qi] = ci; renderFeed(); });
      opts.appendChild(b);
    });
    fs.appendChild(opts);
    if (picked !== undefined) fs.appendChild(el("p", "why", (picked === q.answer ? "Correct. " : "Not quite. ") + (q.why || "")));
    box.appendChild(fs);
  });
  if (quiz.questions.every((_, qi) => answers[qi] !== undefined)) {
    const score = quiz.questions.filter((q, qi) => answers[qi] === q.answer).length;
    box.appendChild(el("p", "score", "Score: " + score + " of " + quiz.questions.length));
    const again = el("button", "", "Try again");
    again.style.marginTop = "6px";
    again.addEventListener("click", () => { state.quizAnswers[it.id] = {}; renderFeed(); });
    box.appendChild(again);
  }
  return box;
}


// ---------- send one update to the phone ----------
async function sendToPhone(it) {
  state.sendState[it.id] = { status: "busy" };
  renderFeed();
  let r;
  try { r = await chrome.runtime.sendMessage({ type: "sendItem", id: it.id }); }
  catch (e) { r = { ok: false, message: e.message }; }
  state.sendState[it.id] = r && r.ok ? { status: "ok" } : { status: "err", message: (r && r.message) || "Could not send." };
  renderFeed();
  if (r && r.ok) setTimeout(() => { delete state.sendState[it.id]; renderFeed(); }, 4000);
}


// ---------- the big pop-up that shows the AI explanation ----------
function findItem(id) { return state.items.find(i => i.id === id) || state.saved[id] || null; }
function openModal(it) { state.modalId = it.id; renderFeed(); }
function closeDialog(dlg) {
  if (typeof dlg.close === "function") dlg.close(); else dlg.removeAttribute("open");
}
function closeModal() {
  state.modalId = null;
  const dlg = $("#modal");
  if (dlg.hasAttribute("open")) closeDialog(dlg);
}

function renderModal() {
  const dlg = $("#modal");
  const it = state.modalId ? findItem(state.modalId) : null;
  if (!it) {
    state.modalId = null;
    if (dlg.hasAttribute("open")) closeDialog(dlg);
    return;
  }
  const oldBody = dlg.querySelector(".m-body");
  const keep = oldBody ? oldBody.scrollTop : 0;
  dlg.innerHTML = "";
  const co = COMPANIES[it.company] || COMPANIES.custom;
  dlg.style.setProperty("--hue", co.hue);

  const head = el("header", "m-head");
  const left = el("div", "m-title");
  const meta = el("div", "meta");
  if (importanceOf(it) >= 4) meta.appendChild(el("span", "badge", "Important"));
  meta.append(el("span", "co", co.label), el("span", "", it.source), el("time", "", "Published " + fmtDate(it.date)));
  const h = el("h2"); h.id = "m-title";
  const a = el("a", "", it.title);
  if (/^https?:\/\//i.test(it.link)) { a.href = it.link; a.target = "_blank"; a.rel = "noopener noreferrer"; }
  h.appendChild(a);
  left.append(meta, h);
  const x = el("button", "m-close", "Close");
  x.setAttribute("aria-label", "Close explanation");
  x.addEventListener("click", closeModal);
  head.append(left, x);

  const body = el("div", "m-body");
  const ex = state.explanations[it.id];
  if (ex) {
    body.appendChild(explanationBody(ex));
    body.appendChild(learnBlock(it));
  } else if (state.busy.has(it.id)) {
    const p = el("p", "spin big", "Reading the page and writing your explanation…");
    p.setAttribute("role", "status");
    body.appendChild(p);
  } else if (state.errors[it.id]) {
    body.appendChild(errorBlock(it, state.errors[it.id]));
    const retry = el("button", "m-retry", "Try again");
    retry.addEventListener("click", () => explain(it));
    body.appendChild(retry);
  } else {
    const go = el("button", "m-retry", "Explain this update");
    go.addEventListener("click", () => explain(it));
    body.appendChild(go);
  }

  const foot = el("footer", "m-foot");
  const ss = state.sendState[it.id] || {};
  const send = el("button", "primary", ss.status === "busy" ? "Sending…" : ss.status === "ok" ? "Sent to your phone" : "Send to phone");
  send.disabled = ss.status === "busy" || ss.status === "ok";
  send.addEventListener("click", () => sendToPhone(it));
  const open = el("a", "btn", "Open original");
  if (/^https?:\/\//i.test(it.link)) { open.href = it.link; open.target = "_blank"; open.rel = "noopener noreferrer"; }
  const on = !!state.saved[it.id];
  const save = el("button", "", on ? "Bookmarked" : "Bookmark");
  save.setAttribute("aria-pressed", String(on));
  save.addEventListener("click", () => toggleSave(it));
  foot.append(send, open, save);
  if (ss.status === "err") {
    const m = el("p", "sendmsg", ss.message);
    m.setAttribute("role", "alert");
    foot.appendChild(m);
  }

  dlg.append(head, body, foot);
  if (!dlg.hasAttribute("open")) {
    if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
  }
  body.scrollTop = keep;
}

(function wireModal() {
  const dlg = $("#modal");
  dlg.addEventListener("close", () => { state.modalId = null; });
  dlg.addEventListener("click", e => { if (e.target === dlg) closeModal(); });
})();
