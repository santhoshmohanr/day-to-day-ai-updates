# AI Updates Dashboard

An AI-powered platform that collects the latest AI industry updates, explains technical announcements, and helps developers stay informed through personalized AI insights and notifications.

The project consists of two independent components: a **Rust-based AI Agent backend** and a **Chrome browser extension**.

## Project Architecture

```text
AI Updates Dashboard
│
├── ai-json-schema-validator/
│   ├── Rust Backend Service
│   ├── AI Agent Orchestration
│   ├── Provider Configuration Validation
│   └── API Key & Model Verification
│
└── ai-updates-ui-plugin/
    ├── Chrome Extension (Manifest V3)
    ├── AI Updates Dashboard
    ├── AI Provider Integration
    ├── Explain / Ask / Quiz
    └── Telegram / ntfy Notifications
```

## Components

### 1. ai-json-schema-validator

<badge color="success">Rust Backend</badge>

A Rust-based backend service that uses an **AI Agent** to validate AI provider configurations.

Responsibilities:
- Validate provider configuration and input.
- Verify API key authentication with the selected AI provider.
- Check model availability.
- Return structured validation results to the Chrome extension.

**Execution:** Refer to [`ai-json-schema-validator/README.md`](ai-json-schema-validator/Readme.md) for prerequisites, configuration, and execution instructions.

### 2. ai-updates-ui-plugin

<badge color="info">Chrome Extension</badge>

A Chrome extension that collects AI industry updates and provides an AI-powered learning and information dashboard.

Responsibilities:
- Collect daily updates from leading AI companies.
- Display updates in a unified dashboard.
- Generate AI-powered summaries and explanations.
- Support follow-up questions and knowledge quizzes.
- Send important updates through Telegram and ntfy.
- Integrate with the Rust backend for AI provider validation.

**Execution:** Refer to [`ai-updates-ui-plugin/README.md`](ai-updates-ui-plugin/Readme.md) for installation, configuration, and execution instructions.

## Technology Stack

| Component | Technologies |
|---|---|
| Backend | Rust, Rig, AI Agent orchestration |
| Frontend | JavaScript, Chrome Extension Manifest V3 |
| AI Providers | OpenAI, Gemini, DeepSeek, Claude |
| Notifications | Telegram, ntfy |
| Storage | Chrome Storage API |

## Getting Started

1. Navigate to `ai-json-schema-validator` and follow its README to configure and start the Rust backend.
2. Navigate to `ai-updates-ui-plugin` and follow its README to install and configure the Chrome extension.
3. Start the backend before testing AI provider configurations through the extension.
4. Configure your preferred AI provider and start exploring AI updates.

## Important

Each component maintains its own README with detailed prerequisites, configuration, setup, and execution instructions.

- [Backend Documentation](ai-json-schema-validator/README.md)
- [Chrome Extension Documentation](ai-updates-ui-plugin/README.md)

---

**AI Updates Dashboard** — Stay informed. Understand faster. Keep learning about AI.