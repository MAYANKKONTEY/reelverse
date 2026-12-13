import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seal, unseal, keyHint } from '../lib/secrets.js';
import { listModels, defaultModel, parseJSON, completeJSON, AiError } from '../lib/ai/providers.js';
import { blendAi } from '../lib/ai/tasks.js';

process.env.AI_KEYS_SECRET = 'test-secret-for-unit-tests-only';

function mockFetch(handler) {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const { status = 200, body = {}, headers = {} } = handler(String(url), init);
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
  };
  return calls;
}

test('API keys are encrypted with authentication and only a hint is shown', () => {
  const key = 'gsk_abcdefghijklmnopqrstuvwxyz1234';
  const sealed = seal(key);
  assert.ok(!sealed.includes(key));
  assert.notEqual(seal(key), sealed, 'random IV every time');
  assert.equal(unseal(sealed), key);
  const parts = sealed.split('.');
  parts[3] = parts[3].slice(0, -2) + (parts[3].endsWith('A') ? 'BB' : 'AA');
  assert.throws(() => unseal(parts.join('.')), 'tampering is detected');
  assert.equal(keyHint(key), '…1234');
});

test('parseJSON copes with code fences and reasoning tags', () => {
  assert.deepEqual(parseJSON('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(parseJSON('<think>maybe {x}</think>\nSure: {"ok": true}'), { ok: true });
  assert.throws(() => parseJSON('no json here'), (e) => e instanceof AiError && e.code === 'bad_output');
});

test('defaultModel prefers a fast free-tier model the key can use', () => {
  assert.equal(defaultModel('gemini', ['gemini-pro-latest', 'gemini-9.9-flash', 'gemini-9.9-flash-lite']), 'gemini-9.9-flash');
  assert.equal(defaultModel('openrouter', ['a/b:free', 'meta-llama/llama-3.3-70b-instruct:free']), 'meta-llama/llama-3.3-70b-instruct:free');
  assert.equal(defaultModel('groq', []), null);
});

test('Gemini: lists chat models only, and a bad key is reported as a key problem', async () => {
  mockFetch(() => ({ body: { models: [
    { name: 'models/gemini-9-flash', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/text-embedding-9', supportedGenerationMethods: ['embedContent'] },
    { name: 'models/gemini-9-flash-image', supportedGenerationMethods: ['generateContent'] },
  ] } }));
  assert.deepEqual(await listModels('gemini', 'AIza-test'), ['gemini-9-flash']);

  mockFetch(() => ({ status: 400, body: { error: { code: 400, message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT' } } }));
  await assert.rejects(listModels('gemini', 'bad'), (e) => e.code === 'auth');
});

test('rate limits and outages are classified, so the local engine takes over', async () => {
  mockFetch(() => ({ status: 429, body: { error: { message: 'Rate limit reached' } }, headers: { 'retry-after': '30' } }));
  await assert.rejects(completeJSON({ provider: 'groq', key: 'k', model: 'm', system: 's', prompt: 'p' }), (e) => e.code === 'rate_limit' && e.retryAfter === 30);
  mockFetch(() => ({ status: 503, body: 'upstream down' }));
  await assert.rejects(completeJSON({ provider: 'mistral', key: 'k', model: 'm', system: 's', prompt: 'p' }), (e) => e.code === 'unavailable');
  mockFetch(() => ({ status: 404, body: { error: { message: 'The model `x` does not exist' } } }));
  await assert.rejects(completeJSON({ provider: 'groq', key: 'k', model: 'x', system: 's', prompt: 'p' }), (e) => e.code === 'model');
});

test('OpenAI-compatible providers: JSON mode, retried without it when a model refuses the option', async () => {
  const calls = mockFetch((url, init) => {
    const body = JSON.parse(init.body);
    if (body.response_format) return { status: 400, body: { error: { message: 'model does not support response_format json_object' } } };
    return { body: { choices: [{ message: { content: '{"ok": true}' }, finish_reason: 'stop' }] } };
  });
  assert.deepEqual(await completeJSON({ provider: 'openrouter', key: 'k', model: 'x:free', system: 's', prompt: 'p' }), { ok: true });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].init.headers.authorization, 'Bearer k');
  assert.ok(calls[0].url.startsWith('https://openrouter.ai/api/v1/chat/completions'));
});

test('OpenRouter: checks the key itself and lists only free models', async () => {
  const calls = mockFetch((url) => (url.endsWith('/key')
    ? { body: { data: { label: 'x' } } }
    : { body: { data: [{ id: 'paid/model' }, { id: 'meta-llama/llama-3.3-70b-instruct:free' }, { id: 'openai/whisper:free' }] } }));
  assert.deepEqual(await listModels('openrouter', 'sk-or-test'), ['meta-llama/llama-3.3-70b-instruct:free']);
  assert.ok(calls[0].url.endsWith('/api/v1/key'));
});

test('blendAi: the AI reorders and explains, but the local score still carries 70%', () => {
  const scored = [
    { item_key: 'a', score: 0.8, match: 85, reasons: ['Local A'], reason: 'Local A' },
    { item_key: 'b', score: 0.7, match: 77, reasons: ['Local B'], reason: 'Local B' },
  ];
  const out = blendAi(scored, new Map([['a', { fit: 10, reason: null }], ['b', { fit: 100, reason: 'Because you loved Dark' }]]));
  assert.equal(out[0].item_key, 'b');
  assert.equal(out[0].reason, 'Because you loved Dark');
  assert.deepEqual(out[0].reasons, ['Because you loved Dark', 'Local B']);
  assert.ok(Math.abs(out[1].score - (0.7 * 0.8 + 0.03)) < 1e-9);
  assert.equal(out[1].reason, 'Local A');
});
