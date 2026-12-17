#!/usr/bin/env python3
"""
Stand-in for your real backend, for trying the extension's "Test this key" button without it.
It copies the behaviour shown in your curl examples. It never contacts an AI provider.

Run:   python3 tools/mock-backend.py 3000
Endpoint:  http://127.0.0.1:3000/api/v1/providers/test

Behaviour (the first four are copied from your examples; the rest are test hooks I made up):
  empty api_key            -> HTTP 400, plain text  "API key cannot be empty"
  empty model              -> HTTP 400, plain text  "Model name cannot be empty"
  model ends with "2"      -> HTTP 200, success:false, "API key is valid, but the requested model was not found"
  anything else            -> HTTP 200, success:true,  "provider configuration verified successfully"
  key contains "bad"       -> HTTP 200, success:false, authentication_valid:false
  key contains "garbage"   -> HTTP 200 with a body that is not JSON
  key contains "slow"      -> waits 6 seconds (to try the timeout)
  key contains "boom"      -> HTTP 500 with a text message
The key is never printed or stored.
"""
import json, sys, time
from http.server import BaseHTTPRequestHandler, HTTPServer

PROVIDERS = {"gemini", "deepseek", "openai", "claude"}


class Handler(BaseHTTPRequestHandler):
    def _text(self, code, text):
        body = text.encode()
        self.send_response(code)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _json(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path != "/api/v1/providers/test":
            return self._text(404, "Not found")
        try:
            n = int(self.headers.get("Content-Length", "0"))
            req = json.loads(self.rfile.read(n) or b"{}")
        except Exception:
            return self._text(400, "Invalid request body")
        provider, key, model = req.get("provider", ""), req.get("api_key", ""), req.get("model", "")
        if provider not in PROVIDERS:
            return self._text(400, "Unsupported provider")
        if not key:
            return self._text(400, "API key cannot be empty")
        if not model:
            return self._text(400, "Model name cannot be empty")
        print("test request for provider=%s model=%s" % (provider, model), flush=True)   # never log the key
        k = key.lower()
        if "garbage" in k:
            body = b"this is not json"
            self.send_response(200); self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body); return
        if "slow" in k:
            time.sleep(6)
        if "boom" in k:
            return self._text(500, "internal error while contacting the provider")
        base = {"provider": provider, "model": model}
        if "bad" in k:
            return self._json(200, {"success": False, **base, "authentication_valid": False, "model_available": False, "message": "API key is invalid"})
        if model.endswith("2"):
            return self._json(200, {"success": False, **base, "authentication_valid": True, "model_available": False, "message": "API key is valid, but the requested model was not found"})
        return self._json(200, {"success": True, **base, "authentication_valid": True, "model_available": True, "message": "provider configuration verified successfully"})

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 3000
    srv = HTTPServer(("127.0.0.1", port), Handler)    # loopback only
    print("Mock backend listening on http://127.0.0.1:%d/api/v1/providers/test  (Ctrl+C to stop)" % port, flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
