import { admin, requireUser, json } from '@/lib/db';
import { recommend, publicPick } from '@/lib/rank';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const CACHE_MS = 12 * 3600e3;

export async function GET(req) {
  const user = await requireUser(req);
  if (!user) return json({ error: 'Sign in first' }, 401);
  const refresh = new URL(req.url).searchParams.get('refresh') === '1';
  const db = admin();

  const [lib, fb, wl] = await Promise.all([
    db.from('library').select('item_key, total_seconds, platforms, last_watched, item:items(*)').eq('user_id', user.id),
    db.from('feedback').select('item_key, signal, updated_at, item:items(*)').eq('user_id', user.id),
    db.from('watchlist').select('item_key, added_at, item:items(*)').eq('user_id', user.id),
  ]);
  const err = lib.error || fb.error || wl.error;
  if (err) return json({ error: err.message }, 500);
  const library = lib.data;
  const feedback = fb.data;
  const watchlist = wl.data;

  // Cache is valid until you watch something new or give feedback.
  const latest = (rows, k) => rows.reduce((m, r) => (r[k] > m ? r[k] : m), '');
  const signature = [library.length, latest(library, 'last_watched'), feedback.length, latest(feedback, 'updated_at'),
    watchlist.length, latest(watchlist, 'added_at')].join('|');

  if (!refresh) {
    const { data: cached } = await db.from('rec_cache').select('*').eq('user_id', user.id).maybeSingle();
    if (cached && cached.signature === signature && Date.now() - new Date(cached.created_at) < CACHE_MS) {
      return json({ ...cached.payload, cached: true });
    }
  }

  try {
    const result = await recommend({ library, feedback, watchlist });
    const payload = {
      engine: result.engine,
      taste_summary: result.taste_summary,
      picks: result.picks.map(publicPick),
      generated_at: new Date().toISOString(),
    };
    await db.from('rec_cache').upsert({ user_id: user.id, signature, payload, created_at: payload.generated_at });
    return json(payload);
  } catch (err) {
    console.error('[recommend]', err);
    return json({ error: err.message }, 500);
  }
}
