#!/usr/bin/env node
// Masked per-key health check (master prompt §7A verification).
//
// Sends one tiny prompt through EACH configured Groq key INDIVIDUALLY and
// prints only the key's position and outcome — never the key itself, never a
// response body. Exit 0 if at least one key answers, 1 otherwise.
//
// Usage:  node backend/scripts/ai_keys_check.mjs
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const BASE_URL = process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1";
const MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";

const KEY_NAMES = ["GROQ_API_KEY_1", "GROQ_API_KEY_2", "GROQ_API_KEY_3"];

const keyList = () => {
  const named = KEY_NAMES.map((name) => process.env[name])
    .filter((value) => value && String(value).trim())
    .map((value) => String(value).trim());
  if (named.length) return named;
  return process.env.GROQ_API_KEY && process.env.GROQ_API_KEY.trim()
    ? [process.env.GROQ_API_KEY.trim()]
    : [];
};

const probe = async (key) => {
  const started = Date.now();
  try {
    const res = await fetch(`${BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        // A health probe only needs a 200 — JSON mode is deliberately NOT
        // requested here: gpt-oss is a reasoning model, and a truncated
        // generation makes Groq reject the response with 400 even though the
        // key is perfectly valid (the app's own calls supply bigger budgets).
        messages: [{ role: "user", content: "Reply with the single word OK." }],
        temperature: 0,
        max_tokens: 512,
      }),
      signal: AbortSignal.timeout(20000),
    });
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    if (res.ok) return { ok: true, label: `OK ${seconds}s` };
    // Surface the provider's own reason (never the key): a 400 here almost
    // always means the probe payload, not the credential.
    let detail = "";
    try {
      const body = await res.json();
      detail = body?.error?.message || body?.message || "";
    } catch {
      // non-JSON error body — status alone is enough
    }
    const suffix = detail ? ` (${String(detail).replace(/\s+/g, " ").slice(0, 140)})` : "";
    return { ok: false, label: `${res.status}${suffix}` };
  } catch (error) {
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    return { ok: false, label: `${error.name === "TimeoutError" ? "timeout" : "network error"} ${seconds}s` };
  }
};

const keys = keyList();
if (keys.length === 0) {
  console.error("No Groq key configured (set GROQ_API_KEY_1/2/3).");
  process.exit(1);
}

console.log(`Pool: ${keys.length} key(s), model=${MODEL}`);
let healthy = 0;
for (let i = 0; i < keys.length; i += 1) {
  // eslint-disable-next-line no-await-in-loop -- probes are sequential on purpose
  const result = await probe(keys[i]);
  if (result.ok) healthy += 1;
  console.log(`key#${i + 1} ${result.label}`);
}

console.log(`\nAvailable: ${healthy}/${keys.length}`);
process.exit(healthy > 0 ? 0 : 1);
