import { admin, requireUser, json, dbError } from '@/lib/db';
import { loadUserData, recommendFor, signature, CACHE_MS } from '@/lib/engine/recommend';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req) {
  const user = await requireUser(req);
  if (!user) return json({ error: 'Sign in first' }, 401);
  const refresh = new URL(req.url).searchParams.get('refresh') === '1';
  const db = admin();

  let data;
  try {
    data = await loadUserData(db, user.id);
  } catch (err) {
    console.error('[recommend] load', err.message);
    return json({ error: dbError(err) }, 500);
  }

  // Cached until you watch, rate, save or change a setting (or 12 hours pass).
  const sig = signature(data);
  if (!refresh) {
    const { data: cached } = await db.from('rec_cache').select('*').eq('user_id', user.id).maybeSingle();
    if (cached && cached.signature === sig && Date.now() - new Date(cached.created_at) < CACHE_MS) {
      return json({ ...cached.payload, cached: true });
    }
  }

  try {
    const payload = await recommendFor(db, user.id, data);
    await db.from('rec_cache').upsert({ user_id: user.id, signature: sig, payload, created_at: payload.generated_at });
    return json(payload);
  } catch (err) {
    console.error('[recommend]', err);
    return json({ error: dbError(err, 'Could not build your picks right now. Try again in a minute.') }, 500);
  }
}
