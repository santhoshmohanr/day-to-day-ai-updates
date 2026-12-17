# AI Provider Validator (Rust backend)

A small local service, written in Rust, that checks an AI provider configuration before the **AI Updates Dashboard**
Chrome extension uses it. You send it a provider, an API key and a model. It validates the input, verifies the key
with the AI provider itself, and tells you whether the key works and whether the model exists.

> Folder: `ai-json-schema-validator` · Companion project: the Chrome extension in the `ai-updates` folder.
> Lines marked **TODO** are details only the author of this service knows. Fill them in.

## Why it exists
The Chrome extension lets people bring their own API keys. Checking a key means validating the input and making a real
call to the provider. Doing that in one dedicated service keeps the extension simple and keeps the validation logic in one place.

## Where it fits
```
  Chrome extension  ──  POST /api/v1/providers/test  ──►  This Rust backend  ──►  AI provider
  (Settings page,        { provider, api_key, model }      127.0.0.1:3000          (for example OpenAI)
   "Test this key")  ◄──  success / error + message  ───   validate + verify  ◄──
```
- The extension sends the request when the user clicks **Test this key**.
- The backend does **all** the checking: input validation, authentication check and model check.
- The extension does not validate or call the provider for the test. On success it adds the provider (key and model) to its settings.

## API

### `POST /api/v1/providers/test`
Request header: `Content-Type: application/json`

```json
{
  "provider": "openai",
  "api_key": "YOUR_API_KEY",
  "model": "gpt-4o-mini"
}
```

| Field | Meaning |
|---|---|
| `provider` | Provider id. The extension sends one of `gemini`, `deepseek`, `openai`, `claude`. |
| `api_key` | The key to check. |
| `model` | The model name to check. |

### Responses
The extension reads the HTTP status first, then the body:

| Situation | HTTP status | Body | What the extension does |
|---|---|---|---|
| Missing or empty field | not 200 (**TODO:** confirm, for example 400) | plain text, for example `API key cannot be empty` or `Model name cannot be empty` | Shows the text as an error |
| Key and model are good | 200 | JSON with `"success": true` | Shows the message and adds the provider to the tool |
| Key is good, model not found | 200 | JSON with `"success": false` | Shows the message as an error |
| Any other failure | not 200 | text or JSON | Shows the text, or the `message` / `error` field if the body is JSON |

Success:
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

Key valid, model not found:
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

| Response field | Meaning |
|---|---|
| `success` | `true` only if everything checked out. This is the field the extension decides on (when the status is 200). |
| `provider`, `model` | Echo of what was tested |
| `authentication_valid` | The provider accepted the API key |
| `model_available` | The provider knows the model name |
| `message` | Human-readable result, shown in the extension |

**TODO:** document the response for an invalid key (`authentication_valid: false`) and for an unsupported provider.

## What it checks
1. **Input validation.** `api_key` and `model` must not be empty. **TODO:** list the other rules (provider must be known, maximum lengths, JSON schema used).
2. **Provider verification.** A real request to the provider to confirm the key is accepted and the model exists.
3. **Result.** A single `success` value plus the details above.

## Supported providers
| Provider id | Status |
|---|---|
| `openai` | Tested with real requests (examples above) |
| `gemini` | **TODO** |
| `deepseek` | **TODO** |
| `claude` | **TODO** |

## Run it locally
**TODO:** replace with your real steps. A typical Cargo project would be:

```bash
cd ai-json-schema-validator
cargo run --release
```

Expected: the service listens on `http://127.0.0.1:3000`. **TODO:** confirm the bind address and how to change the port.

Try it with curl (use a test key, never a real key you share anywhere):
```bash
# success path
curl -X POST http://localhost:3000/api/v1/providers/test \
  -H "Content-Type: application/json" \
  -d '{"provider":"openai","api_key":"YOUR_API_KEY","model":"gpt-4o-mini"}'

# empty key -> "API key cannot be empty"
curl -X POST http://localhost:3000/api/v1/providers/test \
  -H "Content-Type: application/json" \
  -d '{"provider":"openai","api_key":"","model":""}'

# unknown model -> success:false, "requested model was not found"
curl -X POST http://localhost:3000/api/v1/providers/test \
  -H "Content-Type: application/json" \
  -d '{"provider":"openai","api_key":"YOUR_API_KEY","model":"gpt-4o-mini2"}'
```

## Configuration
Configuration is handled in `src/config.rs` and the `src/env` file.
**TODO:** list the settings (port, timeouts, provider base URLs) and say which ones are required.
Do not commit the `env` file if it contains private values.

## Security notes
- Bind to `127.0.0.1` only, so nothing else on the network can reach it.
- Never log or store the `api_key`, and never include it in an error message or in the response.
- No CORS headers are needed. The extension calls the service from its background script, which has permission for `http://localhost/*` and `http://127.0.0.1/*`.
- The extension refuses any backend address that is not on `localhost`, `127.0.0.1` or `[::1]`.
- If a real key ever appears in a chat, a screenshot, a recording or shell history that others can see, revoke it at the provider and create a new one.

## Project structure
```
src/
├── main.rs
├── config.rs
├── model_state.rs
├── router.rs
├── env
├── agents/
│   ├── mod.rs
│   ├── validation_agent.rs
│   └── provider_model_validation_tools.rs
├── handlers/
│   ├── mod.rs
│   └── provider_handler.rs
└── models/
    ├── provider_request.rs
    └── provider_response.rs
```

| Path | Purpose (written from the file names, **TODO:** confirm and correct) |
|---|---|
| `main.rs` | Entry point. Starts the HTTP server on port 3000. |
| `config.rs` | Reads and holds the service configuration. |
| `model_state.rs` | Shared application state made available to the handlers. |
| `router.rs` | Defines the routes, including `POST /api/v1/providers/test`. |
| `env` | Environment settings file. If it holds keys or other private values, keep it out of version control. |
| `agents/mod.rs` | Module declarations for the `agents` folder. |
| `agents/validation_agent.rs` | The validation agent: runs the checks for one provider test request. |
| `agents/provider_model_validation_tools.rs` | The tools the agent uses to validate the input and to verify the key and model with the AI provider. |
| `handlers/mod.rs` | Module declarations for the `handlers` folder. |
| `handlers/provider_handler.rs` | The HTTP handler for the test endpoint. Receives the request, calls the agent, returns the response. |
| `models/provider_request.rs` | The request type: `provider`, `api_key`, `model`. |
| `models/provider_response.rs` | The response type: `success`, `provider`, `model`, `authentication_valid`, `model_available`, `message`. |

**Likely request flow (TODO: confirm):**
`router.rs` → `handlers/provider_handler.rs` → `agents/validation_agent.rs` → `agents/provider_model_validation_tools.rs` → AI provider → response built from `models/provider_response.rs`.

Note: the `models` folder has no `mod.rs` in this list. If the project has one (or a `models.rs` file that declares the folder), add it here.

## Testing
**TODO:** how to run the tests (`cargo test`?). Suggested cases, matching the behaviour above:
empty key, empty model, valid key and model, valid key with unknown model, invalid key, unsupported provider, provider timeout.

## Ideas for later
- Return the same JSON error shape for every failure, for example `{ "success": false, "error_code": "empty_api_key", "message": "..." }`. The extension already understands JSON errors with a `message` or `error` field.
- A `GET /health` endpoint, so the extension can show whether the service is running.
- Support for all four provider ids the extension sends.
- Tests that use a mocked provider, so no real key is needed.

## Related
- Chrome extension: the `ai-updates` folder (`README.md` and `BACKEND.md` describe how it calls this service).
