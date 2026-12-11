import { admin, requireUser, json, toItemRow, ITEM_KEY_RE } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const user = await requireUser(req);
  if (!user) return json({ error: 'Sign in first' }, 401);
  const db = admin();

  const [lib, fb, miss] = await Promise.all([
    db.from('library')
      .select('item_key, total_seconds, sessions, platforms, last_watched, item:items(*)')
      .eq('user_id', user.id)
      .order('last_watched', { ascending: false }),
    db.from('feedback').select('item_key, signal').eq('user_id', user.id),
    db.from('watch_events')
      .select('raw_title, platform, seconds, watched_at')
      .eq('user_id', user.id).is('item_key', null)
      .order('watched_at', { ascending: false }).limit(300),
  ]);
  const err = lib.error || fb.error || miss.error;
  if (err) return json({ error: err.message }, 500);

  const unmatched = new Map();
  for (const e of miss.data) {
    const k = `${e.platform}|${e.raw_title}`;
    const u = unmatched.get(k) || { title: e.raw_title, platform: e.platform, seconds: 0 };
    u.seconds += e.seconds;
    unmatched.set(k, u);
  }

  const library = lib.data.filter((l) => l.item);
  const genreTime = {};
  const platformTime = {};
  let totalSeconds = 0;
  for (const l of library) {
    totalSeconds += l.total_seconds;
    for (const g of l.item.genres || []) genreTime[g] = (genreTime[g] || 0) + l.total_seconds;
    for (const p of l.platforms || []) platformTime[p] = (platformTime[p] || 0) + l.total_seconds / l.platforms.length;
  }
  const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);

  return json({
    library,
    feedback: fb.data,
    unmatched: [...unmatched.values()].slice(0, 20),
    stats: {
      hours: Math.round((totalSeconds / 3600) * 10) / 10,
      titles: library.length,
      topGenres: top(genreTime, 3),
      platforms: top(platformTime, 4),
      byKind: ['movie', 'series', 'anime'].map((k) => ({ kind: k, count: library.filter((l) => l.item.kind === k).length })),
    },
  });
}

export async function POST(req) {
  const user = await requireUser(req);
  if (!user) return json({ error: 'Sign in first' }, 401);
  const body = await req.json().catch(() => ({}));
  const db = admin();

  if (body.action === 'feedback') {
    const item = body.item || {};
    if (!ITEM_KEY_RE.test(item.item_key || '') || ![-1, 0, 1].includes(body.signal)) {
      return json({ error: 'Bad feedback' }, 400);
    }
    const isAnime = item.item_key.startsWith('mal:');
    const row = toItemRow({
      ...item,
      source: isAnime ? 'mal' : 'tmdb',
      source_id: item.item_key.split(':').pop(),
      kind: isAnime ? 'anime' : item.item_key.includes(':movie:') ? 'movie' : 'series',
    });
    // Don't let the client overwrite metadata we already have
    const { error: itemErr } = await db.from('items').upsert(row, { onConflict: 'item_key', ignoreDuplicates: true });
    if (itemErr) return json({ error: itemErr.message }, 500);

    const q = body.signal === 0
      ? db.from('feedback').delete().eq('user_id', user.id).eq('item_key', item.item_key)
      : db.from('feedback').upsert({ user_id: user.id, item_key: item.item_key, signal: body.signal, updated_at: new Date().toISOString() });
    const { error } = await q;
    return error ? json({ error: error.message }, 500) : json({ ok: true });
  }

  if (body.action === 'remove') {
    if (!ITEM_KEY_RE.test(body.item_key || '')) return json({ error: 'Bad item' }, 400);
    const { error } = await db.from('library').delete().eq('user_id', user.id).eq('item_key', body.item_key);
    await db.from('rec_cache').delete().eq('user_id', user.id);
    return error ? json({ error: error.message }, 500) : json({ ok: true });
  }

  return json({ error: 'Unknown action' }, 400);
}
