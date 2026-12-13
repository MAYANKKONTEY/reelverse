// Bring-your-own AI. People connect a key from a provider with a free tier in
// Settings; the key is encrypted on the server and never reaches the browser or
// the extension. Every call has a timeout, errors are classified, and the local
// engine is always the fallback.
import Anthropic from '@anthropic-ai/sdk';

export const PROVIDERS = {
  gemini: {
    name: 'Google Gemini',
    free: 'Free tier with daily limits',
    keyUrl: 'https://aistudio.google.com/apikey',
    keyHint: 'Starts with AIza',
    prefer: [/^gemini-[\d.]+-flash$/, /^gemini-[\d.]+-flash-lite$/, /flash/],
  },
  groq: {
    name: 'Groq',
    free: 'Free tier, rate limited per minute',
    keyUrl: 'https://console.groq.com/keys',
    keyHint: 'Starts with gsk_',
    base: 'https://api.groq.com/openai/v1',
    prefer: [/llama-3\.3-70b/, /llama-4/, /gpt-oss-120b/, /70b/],
  },
  openrouter: {
    name: 'OpenRouter',
    free: 'Models ending in :free cost nothing',
    keyUrl: 'https://openrouter.ai/keys',
    keyHint: 'Starts with sk-or-',
    base: 'https://openrouter.ai/api/v1',
    prefer: [/llama-3\.3-70b.*:free$/, /deepseek.*:free$/, /gemini.*:free$/, /:free$/],
  },
  mistral: {
    name: 'Mistral',
    free: 'Free "Experiment" plan',
    keyUrl: 'https://console.mistral.ai/api-keys',
    keyHint: '32 characters',
    base: 'https://api.mistral.ai/v1',
    prefer: [/^mistral-small-latest$/, /^mistral-medium-latest$/, /^mistral-large-latest$/, /small/],
  },
  anthropic: {
    name: 'Anthropic Claude',
    free: 'Paid, no free tier',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    keyHint: 'Starts with sk-ant-',
    prefer: [/^claude-opus-5-5$/, /^claude-sonnet-5-5$/, /^claude-haiku-5-5$/, /^claude-/],
  },
};
export const PROVIDER_IDS = Object.keys(PROVIDERS);
export const isProvider = (id) => Object.hasOwn(PROVIDERS, id);
export const MODEL_RE = /^[\w.\-:/@]{2,120}$/;

const MESSAGES = {
  auth: 'The provider rejected this key. Check it and paste it again.',
  rate_limit: 'Free-tier limit reached. Picks use the built-in engine until it resets.',
  model: 'That model is not available with this key. Pick another one.',
  unavailable: 'The provider is not responding right now. Try again in a few minutes.',
  bad_output: 'The model answered in a format we could not use.',
  refused: 'The model declined this request.',
};

export class AiError extends Error {
  constructor(code, detail, retryAfter = null) {
    super(MESSAGES[code] || MESSAGES.unavailable);
    this.code = code;
    this.detail = detail ? String(detail).slice(0, 300) : null;
    this.retryAfter = retryAfter;
  }
}

const TIMEOUT = 25000;

function classifyHttp(status, body, headers) {
  const text = typeof body === 'string' ? body : JSON.stringify(body || {});
  const retry = Number(headers?.get?.('retry-after')) || null;
  if (status === 401 || /api key not valid|invalid api key|invalid_api_key|unauthori[sz]ed|incorrect api key/i.test(text)) return new AiError('auth', text);
  if (status === 429 || status === 402 || /RESOURCE_EXHAUSTED|rate.?limit|quota/i.test(text)) return new AiError('rate_limit', text, retry);
  if (status === 403) return new AiError('auth', text);
  if (status === 404 || (status === 400 && /model/i.test(text))) return new AiError('model', text);
  if (status >= 500) return new AiError('unavailable', text);
  return new AiError('unavailable', `${status} ${text}`);
}

async function request(url, init) {
  let res;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(init.timeout || TIMEOUT), cache: 'no-store' });
  } catch (err) {
    throw new AiError('unavailable', err.name === 'TimeoutError' ? 'Timed out' : err.message);
  }
  const text = await res.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = text; }
  if (!res.ok) throw classifyHttp(res.status, body, res.headers);
  return body;
}

/* ---------- Gemini ---------- */

const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';

async function geminiModels(key) {
  const d = await request(`${GEMINI}/models?pageSize=200`, { headers: { 'x-goog-api-key': key } });
  return (d.models || [])
    .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map((m) => m.name.replace(/^models\//, ''))
    .filter((id) => /^gemini/.test(id) && !/(image|tts|audio|live|embedding|vision|learnlm|aqa)/.test(id));
}

async function geminiComplete({ key, model, system, prompt, maxTokens }) {
  const d = await request(`${GEMINI}/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.4, maxOutputTokens: Math.max(maxTokens, 8192) }, // thinking models share this budget
    }),
  });
  if (d.promptFeedback?.blockReason) throw new AiError('refused', d.promptFeedback.blockReason);
  const cand = d.candidates?.[0];
  if (cand?.finishReason === 'SAFETY' || cand?.finishReason === 'PROHIBITED_CONTENT') throw new AiError('refused', cand.finishReason);
  return (cand?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('');
}

/* ---------- OpenAI-compatible: Groq, OpenRouter, Mistral ---------- */

const bearerHeaders = (key, id) => ({
  'content-type': 'application/json',
  authorization: `Bearer ${key}`,
  ...(id === 'openrouter' ? { 'x-title': 'KONTEYcaty' } : {}),
});

async function compatModels(id, key) {
  const { base } = PROVIDERS[id];
  if (id === 'openrouter') {
    // The model list is public, so check the key itself first.
    await request(`${base}/key`, { headers: bearerHeaders(key, id) })
      .catch((err) => (err.code === 'model' ? request(`${base}/auth/key`, { headers: bearerHeaders(key, id) }) : Promise.reject(err)));
  }
  const d = await request(`${base}/models`, { headers: bearerHeaders(key, id) });
  const ids = (d.data || d || [])
    .filter((m) => m && m.id && (m.capabilities?.completion_chat ?? true))
    .map((m) => m.id)
    .filter((m) => !/(whisper|tts|embed|moderation|guard|ocr|orpheus|playai|transcribe|audio|image)/i.test(m));
  return id === 'openrouter' ? ids.filter((m) => m.endsWith(':free')) : ids;
}

async function compatComplete({ id, key, model, system, prompt, maxTokens }) {
  const { base } = PROVIDERS[id];
  const body = {
    model,
    temperature: 0.4,
    max_tokens: maxTokens,
    messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }],
    response_format: { type: 'json_object' },
  };
  let d;
  try {
    d = await request(`${base}/chat/completions`, { method: 'POST', headers: bearerHeaders(key, id), body: JSON.stringify(body) });
  } catch (err) {
    // Some models don't support JSON mode: ask again without it.
    if (err.code !== 'model' || !/response_format|json/i.test(err.detail || '')) throw err;
    delete body.response_format;
    d = await request(`${base}/chat/completions`, { method: 'POST', headers: bearerHeaders(key, id), body: JSON.stringify(body) });
  }
  if (d.error) throw classifyHttp(d.error.code || 500, d.error);
  const choice = d.choices?.[0];
  if (choice?.finish_reason === 'content_filter') throw new AiError('refused', 'content_filter');
  return choice?.message?.content || '';
}

/* ---------- Anthropic (official SDK) ---------- */

// Server-side refusal fallbacks exist for these models.
const FALLBACK_MODELS = /^claude-(opus-5-5|opus-5|fable-5|sonnet-5-5)\b/;

function anthropicError(err) {
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) return new AiError('auth', err.message);
  if (err instanceof Anthropic.RateLimitError) return new AiError('rate_limit', err.message, Number(err.headers?.get?.('retry-after')) || null);
  if (err instanceof Anthropic.NotFoundError) return new AiError('model', err.message);
  if (err instanceof Anthropic.APIConnectionError) return new AiError('unavailable', err.message);
  if (err instanceof Anthropic.APIError) {
    if (err.status === 400 && /model/i.test(err.message)) return new AiError('model', err.message);
    if (err.status === 402) return new AiError('rate_limit', err.message);
    return new AiError('unavailable', err.message);
  }
  return err instanceof AiError ? err : new AiError('unavailable', err?.message);
}

const anthropicClient = (key) => new Anthropic({ apiKey: key, maxRetries: 1, timeout: TIMEOUT });

async function anthropicModels(key) {
  try {
    const ids = [];
    for await (const m of anthropicClient(key).models.list({ limit: 100 })) ids.push(m.id);
    return ids;
  } catch (err) {
    throw anthropicError(err);
  }
}

async function anthropicComplete({ key, model, system, prompt, maxTokens }) {
  const client = anthropicClient(key);
  const params = {
    model,
    max_tokens: Math.max(maxTokens, 16000), // thinking shares this budget
    system,
    messages: [{ role: 'user', content: prompt }],
  };
  if (/^claude-[a-z]+-5/.test(model)) params.output_config = { effort: 'low' };
  let msg;
  try {
    msg = FALLBACK_MODELS.test(model)
      ? await client.beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
      : await client.messages.create(params);
  } catch (err) {
    throw anthropicError(err);
  }
  if (msg.stop_reason === 'refusal') throw new AiError('refused', msg.stop_details?.category || 'refusal');
  return msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
}

/* ---------- public API ---------- */

/** Lists chat models the key can use. Doubles as the key check. */
export async function listModels(provider, key) {
  if (provider === 'gemini') return geminiModels(key);
  if (provider === 'anthropic') return anthropicModels(key);
  return compatModels(provider, key);
}

export function defaultModel(provider, models = []) {
  for (const re of PROVIDERS[provider]?.prefer || []) {
    const hit = models.find((m) => re.test(m));
    if (hit) return hit;
  }
  return models[0] || null;
}

/** One JSON completion. Returns the parsed object or throws AiError. */
export async function completeJSON({ provider, key, model, system, prompt, maxTokens = 4000 }) {
  const args = { id: provider, key, model, system, prompt, maxTokens };
  const text = provider === 'gemini' ? await geminiComplete(args)
    : provider === 'anthropic' ? await anthropicComplete(args)
      : await compatComplete(args);
  return parseJSON(text);
}

export function parseJSON(text) {
  const s = String(text || '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '');
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start < 0 || end <= start) throw new AiError('bad_output', s.slice(0, 200));
  try {
    return JSON.parse(s.slice(start, end + 1));
  } catch {
    throw new AiError('bad_output', s.slice(0, 200));
  }
}

/** A tiny request that proves the key and model work. */
export async function testConnection({ provider, key, model }) {
  const out = await completeJSON({
    provider, key, model, maxTokens: 300,
    system: 'You answer with JSON only.',
    prompt: 'Reply with exactly {"ok": true}',
  });
  if (out?.ok !== true) throw new AiError('bad_output', JSON.stringify(out).slice(0, 200));
  return true;
}
