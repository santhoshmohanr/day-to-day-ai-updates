# AI Provider Validator (Rust Backend)

A lightweight local service built with **Rust** that validates AI provider configurations before they are used by the **AI Updates Dashboard** Chrome extension.

The service accepts an AI provider, API key, and model name. It validates the input, verifies the API key directly with the AI provider, and checks whether the requested model is available.

> **Folder:** `ai-json-schema-validator`  
> **Companion project:** `ai-updates` (Chrome extension)

> [!NOTE]
> Sections marked **TODO** contain implementation details that need to be confirmed and updated by the project maintainer.

---

## Why It Exists

The AI Updates Dashboard Chrome extension allows users to configure their own AI providers using personal API keys.

Validating an API key requires more than checking its format. The application needs to make an actual request to the provider to verify authentication and model availability.

This dedicated Rust backend handles the validation process, keeping the Chrome extension lightweight and centralizing provider validation logic.

## Architecture

```text
 Chrome Extension
 (Settings Page)
       |
       | POST /api/v1/providers/test
       | { provider, api_key, model }
       |
       v
+-----------------------------+
|    Rust Backend Service     |
|                             |
|  Input Validation           |
|  Authentication Check       |
|  Model Availability Check   |
|                             |
|  127.0.0.1:3000              |
+-----------------------------+
       |
       | Provider API Request
       v
+-----------------------------+
|       AI Providers          |
|                             |
|  OpenAI                     |
|  Gemini                     |
|  DeepSeek                   |
|  Claude                     |
+-----------------------------+
       |
       | Validation Result
       v
 Chrome Extension
 (Success / Error Message)
```

### Request Flow

1. The user enters an API key and model name in the Chrome extension settings.
2. The user clicks **Test this key**.
3. The extension sends the configuration to the Rust backend.
4. The backend validates the request.
5. The backend communicates directly with the selected AI provider.
6. The provider authentication and model availability are verified.
7. The backend returns the validation result.
8. If validation succeeds, the extension saves the provider configuration.

**Important:** The backend handles all provider validation. The Chrome extension does not directly call the AI provider during the test operation.

---

## API Reference

### Test AI Provider Configuration

`POST /api/v1/providers/test`

**Request Headers**

```http
Content-Type: application/json
```

**Request Body**

```json
{
  "provider": "openai",
  "api_key": "YOUR_API_KEY",
  "model": "gpt-4o-mini"
}
```

### Request Parameters

| Field | Type | Description |
|---|---|---|
| `provider` | String | AI provider identifier |
| `api_key` | String | API key to validate |
| `model` | String | AI model name to verify |

### Supported Provider Identifiers

- `openai`
- `gemini`
- `deepseek`
- `claude`

---

## API Responses

The extension checks the HTTP status code first and then processes the response body.

### 1. Successful Validation

**HTTP Status:** `200 OK`

```json
{
  "success": true,
  "provider": "openai",
  "model": "gpt-4o-mini",
  "authentication_valid": true,
  "model_available": true,
  "message": "provider configuration verified successfully"
}
```

### 2. Valid API Key but Model Not Found

**HTTP Status:** `200 OK`

```json
{
  "success": false,
  "provider": "openai",
  "model": "gpt-4o-mini2",
  "authentication_valid": true,
  "model_available": false,
  "message": "API key is valid, but the requested model was not found"
}
```

### 3. Invalid Input

**HTTP Status:** Non-200 (TODO: confirm exact status codes).

Example:

```text
API key cannot be empty
```

```text
Model name cannot be empty
```

### Response Fields

| Field | Description |
|---|---|
| `success` | Indicates whether the complete validation succeeded |
| `provider` | Provider identifier that was tested |
| `model` | Model name that was tested |
| `authentication_valid` | Indicates whether the provider accepted the API key |
| `model_available` | Indicates whether the requested model is available |
| `message` | Human-readable validation result |

> **TODO:** Document the response structure for invalid API keys (`authentication_valid: false`) and unsupported providers.

---

## What It Validates

The validation process consists of three major steps.

### 1. Input Validation

Validates the incoming request before making any external API calls.

- API key must not be empty.
- Model name must not be empty.
- Provider must be supported.
- Additional input constraints (TODO: document maximum lengths and JSON schema rules).

### 2. Provider Verification

Makes a real API request to the selected AI provider to verify:

- API key authentication.
- Model availability.
- Provider API response.

### 3. Validation Result

Returns a structured result indicating whether the provider configuration is valid.

---

## Supported Providers

| Provider | Identifier | Status |
|---|---|---|
| OpenAI | `openai` | Tested with real requests |
| Google Gemini | `gemini` | TODO |
| DeepSeek | `deepseek` | TODO |
| Anthropic Claude | `claude` | TODO |

---

## Getting Started

### Prerequisites

- Rust toolchain (Cargo).
- Internet connectivity to access AI provider APIs.
- A valid API key from a supported provider.

### Run Locally

```bash
cd ai-json-schema-validator

cargo run --release
```

Expected service address:

```text
http://127.0.0.1:3000
```

> **TODO:** Confirm the actual bind address and document how to configure the port.

### Test Using cURL

**1. Successful validation**

```bash
curl -X POST http://localhost:3000/api/v1/providers/test \
  -H "Content-Type: application/json" \
  -d '{
    "provider": "openai",
    "api_key": "YOUR_API_KEY",
    "model": "gpt-4o-mini"
  }'
```

**2. Empty API key and model**

```bash
curl -X POST http://localhost:3000/api/v1/providers/test \
  -H "Content-Type: application/json" \
  -d '{
    "provider": "openai",
    "api_key": "",
    "model": ""
  }'
```

Expected error:

```text
API key cannot be empty
```

**3. Valid API key with an unknown model**

```bash
curl -X POST http://localhost:3000/api/v1/providers/test \
  -H "Content-Type: application/json" \
  -d '{
    "provider": "openai",
    "api_key": "YOUR_API_KEY",
    "model": "gpt-4o-mini2"
  }'
```

Expected result:

```json
{
  "success": false,
  "authentication_valid": true,
  "model_available": false,
  "message": "API key is valid, but the requested model was not found"
}
```

> [!WARNING]
> Never use a real API key in publicly shared terminal commands, screenshots, documentation, or GitHub repositories.

---

## Configuration

Configuration is currently handled through:

```text
src/config.rs
src/env
```

**TODO:** Document the available configuration options.

Suggested configuration details:

| Setting | Description | Required |
|---|---|---|
| Port | HTTP server port | TODO |
| Provider base URLs | AI provider API endpoints | TODO |
| Request timeout | Maximum provider request duration | TODO |
| API configuration | Provider-specific settings | TODO |

Do not commit environment files containing API keys or other private configuration values.

---

## Security Considerations

Security is important because the service handles user-provided AI provider API keys.

- **Localhost only:** Bind the service to `127.0.0.1` to prevent access from other network interfaces.
- **No API key logging:** Never log or store API keys.
- **Secure responses:** Never include API keys in error messages or response bodies.
- **CORS:** No CORS headers are required for the current extension architecture. The extension calls the backend from its background script and has permission for `http://localhost/*` and `http://127.0.0.1/*`.
- **Local backend restriction:** The extension only accepts backend addresses on `localhost`, `127.0.0.1`, or `[::1]`.
- **Credential management:** If an API key is accidentally exposed in a chat, screenshot, recording, or publicly accessible shell history, revoke it with the provider and generate a replacement.

---

## Project Structure

```text
ai-json-schema-validator/
│
├── src/
│   ├── main.rs
│   ├── config.rs
│   ├── model_state.rs
│   ├── router.rs
│   ├── env
│   │
│   ├── agents/
│   │   ├── mod.rs
│   │   ├── validation_agent.rs
│   │   └── provider_model_validation_tools.rs
│   │
│   ├── handlers/
│   │   ├── mod.rs
│   │   └── provider_handler.rs
│   │
│   └── models/
│       ├── provider_request.rs
│       └── provider_response.rs
│
└── README.md
```

### Module Responsibilities

| File | Responsibility |
|---|---|
| `main.rs` | Application entry point. Starts the HTTP server. |
| `config.rs` | Reads and manages application configuration. |
| `model_state.rs` | Holds shared application state. |
| `router.rs` | Defines HTTP routes and endpoint configuration. |
| `env` | Environment settings file. |
| `agents/mod.rs` | Declares modules under the agents directory. |
| `agents/validation_agent.rs` | Coordinates provider validation. |
| `agents/provider_model_validation_tools.rs` | Implements validation and provider verification tools. |
| `handlers/mod.rs` | Declares HTTP handler modules. |
| `handlers/provider_handler.rs` | Handles incoming provider validation requests. |
| `models/provider_request.rs` | Defines the provider validation request model. |
| `models/provider_response.rs` | Defines the provider validation response model. |

> **TODO:** Confirm these responsibilities against the actual implementation. Add `models/mod.rs` or the relevant module declaration if required by the project.

### Request Execution Flow

```text
router.rs
    |
    v
handlers/provider_handler.rs
    |
    v
agents/validation_agent.rs
    |
    v
agents/provider_model_validation_tools.rs
    |
    v
AI Provider API
    |
    v
models/provider_response.rs
    |
    v
HTTP Response
```

---

## Testing

Run the Rust test suite:

```bash
cargo test
```

**TODO:** Confirm test coverage and add provider mocking where appropriate.

### Recommended Test Cases

| Test Case | Expected Result |
|---|---|
| Empty API key | Input validation error |
| Empty model name | Input validation error |
| Valid API key and model | Validation success |
| Valid API key with unknown model | Authentication success, model unavailable |
| Invalid API key | Authentication failure |
| Unsupported provider | Provider validation error |
| Provider timeout | Appropriate timeout error |
| Invalid JSON request | Request parsing error |

---

## Future Improvements

- [ ] Standardize error responses using a common JSON structure.
- [ ] Add a `GET /health` endpoint to check backend availability.
- [ ] Complete integration for OpenAI, Gemini, DeepSeek, and Claude.
- [ ] Add unit tests and integration tests.
- [ ] Introduce mocked provider APIs for testing without real API keys.
- [ ] Improve provider-specific error handling.
- [ ] Add configurable request timeouts.
- [ ] Add structured logging and request tracing without exposing credentials.

### Suggested Standard Error Response

```json
{
  "success": false,
  "error_code": "empty_api_key",
  "message": "API key cannot be empty"
}
```

---

## Related Projects

| Project | Description |
|---|---|
| `ai-updates` | AI Updates Dashboard Chrome extension |
| `ai-json-schema-validator` | Rust backend for AI provider configuration validation |

The Chrome extension's `README.md` and `BACKEND.md` contain additional information about its integration with this service.

---

## License

TODO: Add the project license.

---

**Built with Rust 🦀**