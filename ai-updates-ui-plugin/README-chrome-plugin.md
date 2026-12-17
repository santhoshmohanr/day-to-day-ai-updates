# AI Updates Dashboard (Chrome extension)

A proof-of-concept Chrome extension that gathers the latest AI updates in one dashboard, so you do not have to open
every company's website. When Chrome starts, it checks your sources once a day. An AI can then explain each update in
plain language, answer follow-up questions, quiz you, and send the important ones to your phone.

Version 3.5.0 · Manifest V3 · plain JavaScript, no build step, no dependencies.

## The problem
New AI models, price changes and API updates appear almost every day, spread across many blogs, release notes and
changelogs. Reading them all takes too long, much of it is written for experts, and it is hard to tell what matters.

## What it does
- **Daily collection.** On Chrome start (and hourly until it succeeds once that day) it reads RSS/Atom feeds and change-log
  pages from Claude/Anthropic, OpenAI, DeepSeek and Google DeepMind. You can add your own feeds.
- **Dashboard.** One column per company, or a timeline. Shows the last 2 days. Bookmark anything to keep it.
- **Important updates.** The AI rates each new update 1 to 5 using the priorities you write; filter with *Important only*.
- **Daily briefing.** A short summary of the day's new updates at the top of the dashboard.
- **Explain.** Opens a pop-up. The AI reads the full page and explains what changed, why it matters, key terms and what to do.
- **Ask and Quiz.** Ask follow-up questions about an update, or take a 3-question quiz to check your understanding.
- **Phone alerts.** Send updates to Telegram or ntfy: automatically for the important ones after the daily fetch, or by hand with
  **Send to phone** on any card.
- **Bring your own AI key.** Gemini, DeepSeek, OpenAI or Claude, tried in the order you choose, each with a daily request cap
  so you can stay inside a free tier.
- **Key testing through your own backend.** *Test this key* calls the Rust backend (`ai-json-schema-validator`), which validates the input
  and verifies the key with the provider. On success the provider is added to the tool.

## How the pieces fit
```
  RSS / Atom feeds                        ┌─────────────────────────────┐
  & change-log pages  ───────────────────►│  Chrome extension (this)    │───► Telegram / ntfy
  (Claude, OpenAI, DeepSeek, DeepMind)    │  background · dashboard ·   │     (phone alerts)
                                          │  settings                   │
                                          └──────┬───────────────┬──────┘
                          Test this key          │               │  Explain, briefing,
                      (provider, api_key, model) │               │  rating, Ask, Quiz
                                                 ▼               ▼
                              ┌──────────────────────┐    ┌───────────────────┐
                              │ Rust backend         │    │ AI providers      │
                              │ 127.0.0.1:3000       │───►│ Gemini · DeepSeek │
                              │ validate + verify key│    │ OpenAI · Claude   │
                              └──────────────────────┘    └───────────────────┘
```
The backend is only used to test and add keys. Explain, the briefing, rating, Ask and Quiz call the providers directly
from the extension, using the keys you added.

## Quick start
1. **Start the Rust backend** (see its README). It should answer on `http://127.0.0.1:3000/api/v1/providers/test`.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and choose this folder.
   To upgrade, click the reload arrow on the extension instead.
3. The dashboard opens. Click **Settings** (top right).
4. In **AI providers**, paste a key, check the model name, and click **Test this key**. On success the provider is added
   and marked **Verified**.
5. Optional: set up **Phone alerts** with a Telegram bot (create it with @BotFather, press Start on it, then use *Find it for me*).
6. Back on the dashboard, click **Explain** on any update.

Clicking the toolbar icon reopens the dashboard at any time.

## Settings at a glance
| Section | What you set |
|---|---|
| AI providers | Key and model per provider, priority order, daily request cap (0 = no cap), **Test this key** |
| Provider test service | Backend address (default `http://127.0.0.1:3000/api/v1/providers/test`), wait time, on/off |
| Phone alerts | Telegram or ntfy, minimum importance (3, 4 or 5), include the briefing |
| What matters to you | Your priorities in your own words, importance rating, daily briefing, open dashboard after fetch |
| Sources | Turn default sources on or off, add custom feeds, updates per source (default 4), ignore items older than (default 30 days) |

## How the AI is chosen
When an AI request is needed, providers are tried top to bottom. One is skipped if it reached the daily cap you set, if it
reported its limit or an empty balance today, or if it is briefly rate-limited. If none can answer, the card offers
**Copy prompt for a free chat** and links to the Claude, ChatGPT, DeepSeek and Gemini chat sites.

Per daily fetch the extension uses about 1 AI request per 12 new updates (importance rating) plus 1 (briefing).
Explain, each question you ask, and each new quiz use 1 request each. Sending a card to your phone uses none.

## Project structure
```
manifest.json     Manifest V3 settings and permissions
background.js     Service worker: daily fetch, feed parsing, Explain, Ask, Quiz, briefing, phone alerts, key testing
ai.js             Provider adapters (Gemini, DeepSeek, OpenAI, Claude) and the router that respects daily caps
schema.js         Small hand-written JSON-schema validator (works inside extensions) and the schemas used
sources.js        Default sources, providers, default settings
dashboard.*       The dashboard and the Explain pop-up
settings.*        The Settings page
tools/mock-backend.py   Stand-in for the Rust backend, for trying the screens without it
BACKEND.md        Exact contract between this extension and the backend
CHANGELOG.md      Version history
```

## Data and privacy
- Everything is stored in your browser (`chrome.storage.local`). API keys and the Telegram token are stored **unencrypted**
  in your Chrome profile, so use keys with spending limits and rotate any key you expose.
- Each key is sent only to its own provider for AI requests, and to the local backend when you click **Test this key**.
- The extension refuses any backend address that is not `localhost`, `127.0.0.1` or `[::1]`.
- When you explain an update, its page text is sent to the AI provider you chose. The rating and briefing send titles and short excerpts.
- Chrome asks once per site before the extension reads a full article. If you decline, the explanation uses the feed excerpt and says so.

## Known limitations
- It is a proof of concept. There is no automated test suite in this folder yet.
- The daily fetch only happens when Chrome opens that day.
- Anthropic has no official news feed, so two Claude sources use unofficial community feeds. DeepSeek has no feed, so its public
  change-log page is read directly and may break if the page layout changes. A failing source is skipped and listed in the status line.
- Some sites block automated reading. The card then says the explanation came from the feed excerpt.
- AI explanations can be wrong or incomplete. The original link is always on the card.
- Gemini has a free API tier with limits that depend on your project and model. The other providers charge per use.
  Model names can change, so they are editable in Settings.

## Ideas for later
Read/unread marks, search across older updates, a source-health panel, more sources, export to notes, and a monthly cost estimate.

## Related
- `BACKEND.md` for the request and response contract with the Rust backend.
- `CHANGELOG.md` for what changed in each version.
