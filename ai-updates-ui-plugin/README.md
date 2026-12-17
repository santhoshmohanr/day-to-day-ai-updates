# AI Updates Dashboard

A Chrome extension that brings the latest AI industry updates into one dashboard. Track new models, product releases, pricing changes, and API announcements from leading AI companies.

Use AI to understand updates, ask questions, take quizzes, and receive important notifications on your phone.

**Version:** 3.5.0 | **Manifest:** V3 | **JavaScript:** Vanilla JS

## Features

- **Daily AI Updates:** Collects updates from OpenAI, Anthropic, DeepSeek, and Google DeepMind.
- **Unified Dashboard:** View updates by company or timeline.
- **AI Importance Rating:** Prioritize updates based on your interests (1–5).
- **Daily Briefing:** AI-generated summary of important updates.
- **Explain:** Understand technical announcements in simple language.
- **Ask & Quiz:** Ask follow-up questions and test your knowledge.
- **Phone Notifications:** Receive important updates through Telegram or ntfy.
- **Bring Your Own AI Key (BYOK):** Configure Gemini, DeepSeek, OpenAI, and Claude.
- **Provider Failover:** Automatically switch providers based on priority and daily usage limits.
- **Rust Backend Integration:** Validate API keys and model availability before adding providers.

## Architecture

```text
 RSS / Atom Feeds & Changelogs
              |
              v
  +---------------------------+
  |   Chrome Extension        |
  |                           |
  |   Background Service      |
  |   Dashboard & Settings    |
  |   AI Provider Router      |
  +-------------+-------------+
                |
       +--------+---------+
       |                  |
       v                  v
+---------------+  +------------------+
| Rust Backend  |  | AI Providers     |
|               |  |                  |
| Key Validation|  | Gemini           |
| Model Check   |  | DeepSeek          |
|               |  | OpenAI            |
| localhost:3000|  | Claude             |
+---------------+  +------------------+
                          |
                          v
                   AI Explanations
                   Briefing / Quiz

       Chrome Extension
              |
              v
        Telegram / ntfy
        Phone Notifications
```

**Note:** The Rust backend (`ai-json-schema-validator`) is used only for testing provider configurations. All AI operations communicate directly with the selected providers from the extension.

## Quick Start

### 1. Start the Rust Backend

```bash
cd ai-json-schema-validator
cargo run --release
```

Backend endpoint:

```text
http://127.0.0.1:3000/api/v1/providers/test
```

### 2. Install the Chrome Extension

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select the `ai-updates` folder.

### 3. Configure AI Providers

1. Open the dashboard and click **Settings**.
2. Add your AI provider API key and model.
3. Click **Test this key**.
4. Save the verified provider.

### 4. Enable Phone Notifications (Optional)

Configure Telegram or ntfy in Settings to receive important AI updates.

## Technology Stack

| Technology | Purpose |
|---|---|
| JavaScript | Chrome extension |
| Chrome Manifest V3 | Extension architecture |
| Chrome Storage API | Local data storage |
| RSS / Atom | News collection |
| JSON Schema | Input validation |
| Rust | Backend service |
| Rig | Agent orchestration |
| Gemini, OpenAI, DeepSeek, Claude | AI providers |
| Telegram / ntfy | Notifications |

## Project Structure

```text
ai-updates/
├── manifest.json
├── background.js
├── ai.js
├── schema.js
├── sources.js
├── dashboard.html
├── dashboard.js
├── dashboard.css
├── settings.html
├── settings.js
├── settings.css
├── tools/
│   └── mock-backend.py
├── BACKEND.md
├── CHANGELOG.md
└── README.md
```

## Privacy & Security

- All extension data is stored locally using `chrome.storage.local`.
- API keys are stored unencrypted in the Chrome profile.
- API keys are sent directly to their respective AI providers.
- The Rust backend only receives keys during provider testing.
- The extension restricts backend connections to localhost.
- Article content is shared with the selected AI provider when requesting explanations.

> Use API keys with spending limits. Never commit API keys or private credentials to GitHub.

## Known Limitations

- Proof of concept; no automated test suite yet.
- Daily collection runs when Chrome opens.
- Some news sources use unofficial feeds or changelog scraping.
- Some websites restrict automated article reading.
- AI-generated explanations may be inaccurate or incomplete.

## Future Improvements

- [ ] Historical update search
- [ ] Read/unread tracking
- [ ] Source health monitoring
- [ ] Export updates to notes
- [ ] Monthly AI usage and cost estimation

## Related Projects

- **Rust Backend:** `ai-json-schema-validator`
- **Backend API Contract:** `BACKEND.md`
- **Version History:** `CHANGELOG.md`

---

**AI Updates Dashboard** — Stay informed. Understand faster. Keep learning about AI.