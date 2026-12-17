# AI Updates Dashboard (Chrome extension) v3.5

Once a day, when Chrome opens, it collects the latest updates from Claude/Anthropic, OpenAI, DeepSeek and
Google DeepMind and shows them in a dashboard. Click Explain on any update and an AI reads the page and
explains it in plain language.

## Install
1. chrome://extensions, turn on Developer mode, Load unpacked, choose this folder
   (if upgrading from v1, click the reload arrow on the extension instead).
2. The dashboard opens. Click Settings (top right) and add at least one API key.

## New in v3.5: Test this key calls your own backend
- Settings > **Provider test service**: **Test this key** POSTs `{provider, api_key, model}` to your backend
  (default `http://127.0.0.1:3000/api/v1/providers/test`). The backend does all validation and checks the key with the
  AI provider; the extension does neither.
- HTTP status other than 200 -> shows the error text. HTTP 200 and `success: true` -> the provider, key and model are
  **added to the tool** straight away (marked Verified). `success: false` -> shows the message.
- Only addresses on localhost / 127.0.0.1 are accepted, because the key is sent there.
- Contract and a stand-in server: `BACKEND.md`, `tools/mock-backend.py`. Untick the box to go back to the built-in
  format check plus a direct provider test.

## New in v3.3: schema validation on the Settings page
- Each provider's **API key (token)** and **model name** are checked against a schema (`schema.js`, a small
  hand-written validator that works inside Chrome extensions). Hints appear as you type.
- **Test this key** is now two steps: (1) format check, (2) live call. If step 1 finds a real problem
  (empty, too short, spaces, quote marks, bad model characters), no request is sent. Unusual prefixes such as a
  Gemini key not starting with AIza are advice only, so the test can still run.
- **Save** is blocked only by real format errors.
- `schema.js` (`validateSchema`) is reusable for checking AI JSON replies.

## New in v3.2
- **Big pop-up for the AI explanation.** Click Explain and a large window opens over the dashboard: loading state,
  then headline, what changed, why it matters, key terms, what to do, and which AI wrote it. Ask a question and
  Quiz me live inside it. The footer has **Send to phone** (sends this update, with its explanation, to your
  Telegram or ntfy), Open original, and Bookmark. Close with the Close button, Esc, or by clicking outside.
- Cards stay compact; an explained card shows a "Read explanation" button that reopens the pop-up instantly
  with no new AI request.

## New in v3
- **Phone alerts (Telegram or ntfy):** after the daily fetch, updates the AI rates 4-5 are sent to your phone with a
  one-line summary and the link. Settings > Phone alerts. For Telegram: create a bot with @BotFather, press Start on
  it, paste the token, click "Find it for me" to fill your chat ID, then "Send a test message". Failed sends are
  queued and retried hourly. It only happens when Chrome opens that day.
- **Daily briefing:** a 5-sentence summary of the day's new updates at the top of the dashboard (1 AI request/day).
- **Ask a question and Quiz me:** appear under any explained update. Questions use the page text plus the earlier
  explanation; the quiz has 3 multiple-choice questions you answer in the card. Each question or new quiz is 1 AI request.
- AI requests per daily fetch: 1 per 12 updates for importance rating + 1 for the briefing.

- **Send to phone button** on every card: sends that one update (title, explanation if you made one, and the link)
  to your Telegram or ntfy right away. No AI request is used.

## Layout
- A summary strip runs left to right: new updates, important, bookmarked, and AI requests used today
  (with a meter per provider). The first three are buttons that filter the list.
- "By company" view: one column per company, side by side. "Timeline" view: cards in a grid grouped
  Today / Yesterday. Your choice is remembered.

## Settings page (top-right button)
- Keys for Gemini, DeepSeek, OpenAI and Claude. "Test this key" checks each one.
- Priority order (Up/Down) and a daily request cap per provider. Set the cap to match your account's
  free-tier limit (Gemini's limits depend on your project and model; check Google AI Studio).
- Importance priorities in your own words, and sources.

## How Explain chooses a provider
Tries providers top to bottom. Skips one that hit your cap, that reported "limit reached" or "out of balance"
today, or that is rate-limited for a moment. Falls through to the next. If none can answer, the card offers
"Copy prompt for a free chat" plus links to Claude, ChatGPT, DeepSeek and Gemini chat.

## Notes
- Explain reads the full article when the site allows it (Chrome asks once per new site). If it can't, it
  explains from the feed excerpt and says so on the card.
- Explanations are cached, so reopening costs nothing.
- Keys are stored unencrypted in this browser profile (chrome.storage.local). Use keys with spend limits.
- Defaults: gemini-3.1-flash-lite, deepseek-flash, gpt-6-luna, claude-haiku-5-5. Edit model names in Settings
  if a provider renames them.
