// A tiny JSON-Schema-style validator, written by hand. It never generates code at run time, so it
// works inside Chrome extensions (where popular validators such as Ajv are blocked by security rules).
// Supported: type, enum, required, properties, additionalProperties:false, items, minItems, maxItems,
// minLength, maxLength, minimum, maximum, and "patterns": [{re, message, level}] for regex rules.
// A rule with level "warn" is advice only; every other failure has level "error".
const schemaTypeOf = v => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v);

function validateSchema(schema, value, path) {
  path = path || "";
  const out = [];
  const label = schema.title || path || "Value";
  const add = (message, level) => out.push({ path, message, level: level || "error" });
  const t = schemaTypeOf(value);

  if (schema.type) {
    const ok = schema.type === "integer" ? Number.isInteger(value)
      : schema.type === "number" ? (t === "number" && Number.isFinite(value))
      : schema.type === t;
    if (!ok) {
      const want = schema.type === "integer" ? "a whole number" : "a " + schema.type;
      add(label + " must be " + want + (t === "undefined" ? " (it is missing)" : ""));
      return out;
    }
  }
  if (schema.enum && !schema.enum.includes(value)) add(label + " must be one of: " + schema.enum.join(", "));

  if (t === "string") {
    if (schema.minLength != null && value.length < schema.minLength) {
      add(label + (value.length === 0 ? " is empty" : " is too short (at least " + schema.minLength + " characters)"));
    }
    if (schema.maxLength != null && value.length > schema.maxLength) add(label + " is too long (at most " + schema.maxLength + " characters)");
    (schema.patterns || []).filter(Boolean).forEach(p => { if (!p.re.test(value)) add(p.message, p.level); });
  }
  if (t === "number") {
    if (schema.minimum != null && value < schema.minimum) add(label + " must be at least " + schema.minimum);
    if (schema.maximum != null && value > schema.maximum) add(label + " must be at most " + schema.maximum);
  }
  if (t === "array") {
    if (schema.minItems != null && value.length < schema.minItems) add(label + " needs at least " + schema.minItems + " item(s)");
    if (schema.maxItems != null && value.length > schema.maxItems) add(label + " can have at most " + schema.maxItems + " item(s)");
    if (schema.items) value.forEach((v, i) => out.push(...validateSchema(schema.items, v, path + "[" + i + "]")));
  }
  if (t === "object") {
    const props = schema.properties || {};
    const join = k => (path ? path + "." + k : k);
    (schema.required || []).forEach(k => {
      if (value[k] === undefined) out.push({ path: join(k), message: ((props[k] && props[k].title) || k) + " is required", level: "error" });
    });
    Object.keys(props).forEach(k => { if (value[k] !== undefined) out.push(...validateSchema(props[k], value[k], join(k))); });
    if (schema.additionalProperties === false) {
      Object.keys(value).filter(k => !(k in props)).forEach(k => out.push({ path: join(k), message: "Unexpected field: " + k, level: "error" }));
    }
  }
  return out;
}

// What each provider's key and model names normally look like. Mismatches only produce advice
// (level "warn"), because providers can change their formats; real problems (spaces, quotes, too
// short) are errors and stop the test before any request is sent.
const PROVIDER_FORMAT = {
  gemini:   { key: /^AIza[0-9A-Za-z_-]{35}$/, keyHint: "Gemini keys usually start with AIza and are 39 characters long.", model: /^(models\/)?gemini-/, modelHint: 'Gemini model names usually start with "gemini-".' },
  deepseek: { key: /^sk-[0-9A-Za-z]{20,}$/, keyHint: "DeepSeek keys usually start with sk-.", model: /^deepseek-/, modelHint: 'DeepSeek model names usually start with "deepseek-".' },
  openai:   { key: /^sk-[0-9A-Za-z_-]{20,}$/, keyHint: "OpenAI keys usually start with sk- (or sk-proj-).", model: null, modelHint: "" },
  claude:   { key: /^sk-ant-[0-9A-Za-z_-]{20,}$/, keyHint: "Claude keys start with sk-ant-.", model: /^claude-/, modelHint: 'Claude model names usually start with "claude-".' }
};

function providerSchema(id) {
  const f = PROVIDER_FORMAT[id] || {};
  return {
    type: "object",
    required: ["apiKey", "model"],
    properties: {
      apiKey: {
        type: "string", title: "The API key", minLength: 20, maxLength: 300,
        patterns: [
          { re: /^\S+$/, message: "The API key must not contain spaces or line breaks. Copy it again without anything extra." },
          { re: /^[^"'`\u201c\u201d\u2018\u2019]+$/, message: "The API key must not include quote marks. Paste only the key itself." },
          f.key && { re: f.key, message: f.keyHint, level: "warn" }
        ]
      },
      model: {
        type: "string", title: "The model name", minLength: 2, maxLength: 80,
        patterns: [
          { re: /^[A-Za-z0-9][A-Za-z0-9._:\/-]*$/, message: "The model name may only contain letters, numbers and . _ - : /" },
          f.model && { re: f.model, message: f.modelHint, level: "warn" }
        ]
      },
      cap: { type: "integer", title: "The daily cap", minimum: 0, maximum: 100000 }
    }
  };
}


// ---- your backend (for "Test this key") ----
// The key is only ever sent to an address on this computer, so anything else is refused.
const BACKEND_SETTINGS_SCHEMA = {
  type: "object",
  required: ["url", "timeoutSec"],
  properties: {
    url: {
      type: "string", title: "The backend address", minLength: 8, maxLength: 300,
      patterns: [
        { re: /^https?:\/\//i, message: "The backend address must start with http:// (for example http://127.0.0.1:3000/api/v1/providers/test)." },
        { re: /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?(\/\S*)?$/i, message: "The backend address must point to this computer: use http://localhost or http://127.0.0.1, because your key is sent there." }
      ]
    },
    timeoutSec: { type: "integer", title: "The wait time", minimum: 1, maximum: 120 }
  }
};

// Reply of a HTTP 200 from the backend. Only "success" is needed to decide; "message" is shown when present.
const BACKEND_RESPONSE_SCHEMA = {
  type: "object",
  required: ["success"],
  properties: {
    success: { type: "boolean", title: 'The field "success"' },
    message: { type: "string", title: 'The field "message"', maxLength: 2000 }
  }
};
