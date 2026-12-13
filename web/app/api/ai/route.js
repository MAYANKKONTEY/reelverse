// Bring-your-own AI. Keys are checked against the provider, encrypted, and
// stored server-side; the browser only ever sees the last 4 characters.
//   GET                          providers, connections, which one is active
//   GET ?models=<provider>       models available to the saved key
//   POST { action: 'connect', provider, key, model? }
//   POST { action: 'test' | 'remove', provider }
//   POST { action: 'model', provider, model }
import { admin, requireUser, json, dbError } from '@/lib/db';
import { PROVIDERS, PROVIDER_IDS, isProvider, MODEL_RE, listModels, defaultModel, testConnection, AiError } from '@/lib/ai/providers';
import { seal, unseal, keyHint } from '@/lib/secrets';
import { allow } from '@/lib/ratelimit';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const builtin = () => (process.env.ANTHROPIC_API_KEY ? { name: 'Claude (built in)', model: process.env.ANTHROPIC_MODEL || 'claude-opus-5-5' } : null);

async function state(db, uid) {
  const [conns, prefs] = await Promise.all([
    db.from('ai_connections').select('provider, model, key_hint, status, last_error, checked_at, cooldown_until').eq('user_id', uid),
    db.from('user_prefs').select('ai_provider').eq('user_id', uid).maybeSingle(),
  ]);
  if (conns.error || prefs.error) throw conns.error || prefs.error;
  const byId = new Map(conns.data.map((c) => [c.provider, c]));
  return {
    active: prefs.data?.ai_provider || 'auto',
    builtin: builtin(),
    providers: PROVIDER_IDS.map((id) => {
      const { prefer: _p, base: _b, ...info } = PROVIDERS[id];
      return { id, ...info, connection: byId.get(id) || null };
    }),
  };
}

const touchPrefs = (db, uid, patch = {}) => db.from('user_prefs').upsert({ user_id: uid, ...patch, updated_at: new Date().toISOString() });
const fail = (err) => (err instanceof AiError
  ? json({ error: err.message, code: err.code }, err.code === 'auth' || err.code === 'model' ? 400 : 502)
  : json({ error: dbError(err) }, 500));

export async function GET(req) {
  const user = await requireUser(req);
  if (!user) return json({ error: 'Sign in first' }, 401);
  const db = admin();
  const provider = new URL(req.url).searchParams.get('models');
  try {
    if (provider) {
      if (!isProvider(provider)) return json({ error: 'Unknown provider' }, 400);
      const { data: conn } = await db.from('ai_connections').select('key_enc').eq('user_id', user.id).eq('provider', provider).maybeSingle();
      if (!conn) return json({ error: 'Not connected' }, 404);
      if (!allow(`models:${user.id}`, 20, 600e3)) return json({ error: 'Too many requests. Wait a few minutes.' }, 429);
      return json({ models: (await listModels(provider, unseal(conn.key_enc))).slice(0, 200) });
    }
    return json(await state(db, user.id));
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req) {
  const user = await requireUser(req);
  if (!user) return json({ error: 'Sign in first' }, 401);
  const body = await req.json().catch(() => ({}));
  const { action, provider } = body;
  if (!isProvider(provider)) return json({ error: 'Unknown provider' }, 400);
  if (!allow(`ai:${user.id}`, 12, 600e3)) return json({ error: 'Too many attempts. Wait a few minutes and try again.' }, 429);
  const db = admin();
  const uid = user.id;
  const now = () => new Date().toISOString();

  try {
    if (action === 'connect') {
      const key = typeof body.key === 'string' ? body.key.trim() : '';
      if (key.length < 16 || key.length > 300 || /\s/.test(key)) return json({ error: 'That does not look like an API key.' }, 400);
      const models = await listModels(provider, key); // also proves the key works
      const model = body.model && models.includes(body.model) ? body.model : defaultModel(provider, models);
      if (!model) return json({ error: 'This key has no chat models available.' }, 400);
      await testConnection({ provider, key, model });
      const { error } = await db.from('ai_connections').upsert({
        user_id: uid, provider, model, key_enc: seal(key), key_hint: keyHint(key),
        status: 'ok', last_error: null, checked_at: now(), cooldown_until: null,
      });
      if (error) throw error;
      await touchPrefs(db, uid, { ai_provider: provider });
      return json(await state(db, uid));
    }

    const { data: conn, error } = await db.from('ai_connections').select('*').eq('user_id', uid).eq('provider', provider).maybeSingle();
    if (error) throw error;
    if (!conn) return json({ error: 'Not connected' }, 404);

    if (action === 'remove') {
      await db.from('ai_connections').delete().eq('user_id', uid).eq('provider', provider);
      const { data: prefs } = await db.from('user_prefs').select('ai_provider').eq('user_id', uid).maybeSingle();
      await touchPrefs(db, uid, prefs?.ai_provider === provider ? { ai_provider: 'auto' } : {});
      return json(await state(db, uid));
    }

    if (action === 'test' || action === 'model') {
      const model = action === 'model' ? String(body.model || '') : conn.model;
      if (!MODEL_RE.test(model)) return json({ error: 'Bad model name' }, 400);
      try {
        await testConnection({ provider, key: unseal(conn.key_enc), model });
      } catch (err) {
        if (err instanceof AiError && action === 'test') {
          await db.from('ai_connections').update({ status: err.code, last_error: err.message, checked_at: now() }).eq('user_id', uid).eq('provider', provider);
        }
        throw err;
      }
      await db.from('ai_connections').update({ model, status: 'ok', last_error: null, checked_at: now(), cooldown_until: null }).eq('user_id', uid).eq('provider', provider);
      if (action === 'model') await touchPrefs(db, uid);
      return json(await state(db, uid));
    }

    return json({ error: 'Unknown action' }, 400);
  } catch (err) {
    if (!(err instanceof AiError)) console.error('[ai]', err);
    return fail(err);
  }
}
