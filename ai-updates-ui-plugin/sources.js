// Shared by the background worker, the dashboard and the settings page.
const COMPANIES = {
  claude:   { label: "Claude / Anthropic", hue: 18 },
  openai:   { label: "OpenAI", hue: 160 },
  deepseek: { label: "DeepSeek", hue: 225 },
  google:   { label: "Google DeepMind", hue: 265 },
  custom:   { label: "Custom", hue: 0 }
};

const DEFAULT_SOURCES = [
  { id: "anthropic-news", company: "claude", name: "Anthropic News (unofficial feed)", type: "feed",
    url: "https://raw.githubusercontent.com/Olshansk/rss-feeds/main/feeds/feed_anthropic_news.xml" },
  { id: "claude-blog", company: "claude", name: "Claude Blog (unofficial feed)", type: "feed",
    url: "https://raw.githubusercontent.com/Olshansk/rss-feeds/main/feeds/feed_claude.xml" },
  { id: "claude-code", company: "claude", name: "Claude Code changelog", type: "feed",
    url: "https://code.claude.com/docs/en/changelog/rss.xml" },
  { id: "openai-news", company: "openai", name: "OpenAI News", type: "feed",
    url: "https://openai.com/news/rss.xml",
    fallbacks: ["https://openrss.org/feed/openai.com/news/rss.xml"] },
  { id: "openai-release-notes", company: "openai", name: "OpenAI Release Notes", type: "feed",
    url: "https://openai.com/products/release-notes/rss.xml" },
  { id: "deepseek-changelog", company: "deepseek", name: "DeepSeek API Change Log", type: "deepseek-md",
    url: "https://api-docs.deepseek.com/updates.md", linkTo: "https://api-docs.deepseek.com/updates" },
  { id: "deepmind", company: "google", name: "Google DeepMind Blog", type: "feed",
    url: "https://deepmind.google/blog/rss.xml" }
];

// AI providers the Explain button can use. "cap" is a daily request cap you set to match your
// own account's limit (0 = no cap). The Gemini default is a cautious guess, not an official number.
const PROVIDERS = {
  gemini: {
    label: "Google Gemini", model: "gemini-3.1-flash-lite", cap: 20,
    keyUrl: "https://aistudio.google.com/apikey",
    note: "Has a free API tier with daily limits that depend on your project and the model. Check your real numbers in Google AI Studio and set the cap to match. Daily limits reset at midnight Pacific time."
  },
  deepseek: {
    label: "DeepSeek", model: "deepseek-flash", cap: 0,
    keyUrl: "https://platform.deepseek.com/api_keys",
    note: "No standing free API tier: usage is deducted from a balance you top up (any starter credit is a bonus). When the balance runs out, the extension moves on to the next provider."
  },
  openai: {
    label: "OpenAI", model: "gpt-6-luna", cap: 0,
    keyUrl: "https://platform.openai.com/api-keys",
    note: "The API uses prepaid credits and has no standing free tier (new accounts sometimes get starter credits). It is separate from a free ChatGPT account."
  },
  claude: {
    label: "Claude (Anthropic)", model: "claude-haiku-5-5", cap: 0,
    keyUrl: "https://platform.claude.com/settings/keys",
    note: "The API is billed separately from claude.ai plans, and the free chat plan does not include API access. Haiku 5.5 is the cheapest Claude model."
  }
};
const DEFAULT_ORDER = ["gemini", "deepseek", "openai", "claude"];

const DEFAULT_SETTINGS = {
  enabled: {},          // source id -> false to turn a default source off
  custom: [],           // [{ name, url }]
  interests: "",        // what matters to you; used to rate importance and tailor explanations
  autoRate: true,       // rate importance with AI after each daily fetch
  briefing: true,       // write one short daily briefing (1 AI request per day)
  // Your own backend that tests a provider, key and model (validation and provider check). On by default.
  backend: { enabled: true, url: "http://127.0.0.1:3000/api/v1/providers/test", timeoutSec: 30 },
  phone: { via: "off", tgToken: "", tgChat: "", ntfyTopic: "", minImportance: 4, includeBriefing: true },
  openOnFetch: true,
  perSource: 4,
  maxAgeDays: 30
};

function normalizeOrder(order) {
  const out = (order || []).filter(id => PROVIDERS[id]);
  DEFAULT_ORDER.forEach(id => { if (!out.includes(id)) out.push(id); });
  return out;
}

// Fills in defaults and migrates the old single "apiKey" setting.
function mergeSettings(s) {
  s = s || {};
  const out = { ...DEFAULT_SETTINGS, ...s };
  out.providers = {};
  Object.keys(PROVIDERS).forEach(id => {
    out.providers[id] = {
      apiKey: "", enabled: true, model: PROVIDERS[id].model, cap: PROVIDERS[id].cap,
      ...((s.providers && s.providers[id]) || {})
    };
  });
  if (!s.providers && s.apiKey) out.providers.claude.apiKey = s.apiKey;
  out.order = normalizeOrder(s.order);
  out.phone = { ...DEFAULT_SETTINGS.phone, ...(s.phone || {}) };
  out.backend = { ...DEFAULT_SETTINGS.backend, ...(s.backend || {}) };
  return out;
}

function hasProvider(settings) {
  return settings.order.some(id => settings.providers[id] && settings.providers[id].apiKey && settings.providers[id].enabled !== false);
}
