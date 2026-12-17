# Your backend and "Test this key"

With **Settings > Provider test service > Test keys with my backend** on (the default), the **Test this key** button
sends one request to your backend and does nothing else: no format check, no call to the AI provider.

**Default endpoint:** `http://127.0.0.1:3000/api/v1/providers/test` (change it in Settings).

## Request
```
POST /api/v1/providers/test
Content-Type: application/json

{ "provider": "openai", "api_key": "...", "model": "gpt-4o-mini" }
```
`provider` is one of `gemini`, `deepseek`, `openai`, `claude`. The three values are sent exactly as typed
(the key and model are only trimmed of spaces at the ends). Empty values are sent too, so your backend's own
messages such as "API key cannot be empty" are what you see.

## How the extension reads the answer
| Reply | Shown as |
|---|---|
| HTTP status other than 200 | **Error (HTTP nnn):** the reply text, for example `API key cannot be empty` |
| HTTP 200, `"success": true` | **Success:** the `message`, then the provider is **added to the tool** |
| HTTP 200, `"success": false` | **Error:** the `message` |
| HTTP 200 but not JSON, or no `success` boolean | **Error:** unexpected format |
| No answer / not running | **Error:** could not reach your backend, or timed out (default 30 seconds) |

Success example:
```json
{"success":true,"provider":"openai","model":"gpt-4o-mini","authentication_valid":true,"model_available":true,"message":"provider configuration verified successfully"}
```
Failure example (still HTTP 200):
```json
{"success":false,"provider":"openai","model":"gpt-4o-mini2","authentication_valid":true,"model_available":false,"message":"API key is valid, but the requested model was not found"}
```
If present, `authentication_valid` and `model_available` are shown as "API key valid: yes/no" and "Model available: yes/no".

## What "added to the tool" means
On success the extension saves that provider's key and model straight away, turns the provider on, and marks it
**Verified**. Explain then uses it. Nothing else in Settings is changed. Editing the key or model removes the Verified mark.
The extension does not call the AI provider again for this.

## Safety
- The endpoint must be on `localhost`, `127.0.0.1` or `[::1]`, because the key is sent there. Anything else is refused.
- Bind your backend to `127.0.0.1` and do not log the key.
- No CORS headers are needed: the request comes from the extension's background script, which has permission for
  `http://localhost/*` and `http://127.0.0.1/*`.

## Trying it without your backend
```
python3 tools/mock-backend.py 3000
```
It copies your curl examples (empty key, empty model, model not found, success) and adds a few test hooks. See the file header.
