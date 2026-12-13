import { admin, requireUser, json } from '@/lib/db';
import { getItem, parseItemKey } from '@/lib/items';
import { buildContinue } from '@/lib/insights';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const user = await requireUser(req);
  if (!user) return json({ error: 'Sign in first' }, 401);
  const db = admin();

  const [lib, fb, miss, list, recent] = await Promise.all([
    db.from('library')
      .select('item_key, total_seconds, sessions, platforms, last_watched, item:items(*)')
      .eq('user_id', user.id)
      .order('last_watched', { ascending: false }),
    db.from('feedback').select('item_key, signal').eq('user_id', user.id),
    db.from('watch_events')
      .select('raw_title, platform, seconds, watched_at')
      .eq('user_id', user.id).is('item_key', null)
      .order('watched_at', { ascending: false }).limit(300),
    db.from('watchlist')
      .select('item_key, added_at, item:items(*)')
      .eq('user_id', user.id)
      .order('added_at', { ascending: false }),
    db.from('watch_events')
      .select('item_key, subtitle, url, platform, watched_at')
      .eq('user_id', user.id).not('item_key', 'is', null)
      .order('watched_at', { ascending: false }).limit(400),
  ]);
  const err = lib.error || fb.error || miss.error || list.error || recent.error;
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
    const tracked = (l.platforms || []).filter((p) => p !== 'manual');
    for (const p of tracked) platformTime[p] = (platformTime[p] || 0) + l.total_seconds / tracked.length;
  }
  const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);

  return json({
    library,
    feedback: fb.data,
    watchlist: list.data.filter((w) => w.item),
    unmatched: [...unmatched.values()].slice(0, 30),
    continue: buildContinue(recent.data, new Map(library.map((l) => [l.item_key, l.item]))),
    stats: {
      hours: Math.round((totalSeconds / 3600) * 10) / 10,
      titles: library.length,
      topGenres: top(genreTime, 3),
      platforms: top(platformTime, 4),
      byKind: ['movie', 'series', 'anime'].map((k) => ({ kind: k, count: library.filter((l) => l.item.kind === k).length })),
    },
  });
}

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

// Every action takes an item_key only; getItem() fetches the real metadata server-side.
async function item(db, key) {
  if (!parseItemKey(key)) return { error: json({ error: 'Bad item' }, 400) };
  try {
    const row = await getItem(db, key);
    return row ? { row } : { error: json({ error: 'Title not found' }, 404) };
  } catch (err) {
    console.error('[library] item lookup failed:', err.message);
    return { error: json({ error: 'Could not load that title right now. Try again in a minute.' }, 502) };
  }
}

const done = (res) => (res.error ? json({ error: res.error.message }, 500) : json({ ok: true }));

export async function POST(req) {
  const user = await requireUser(req);
  if (!user) return json({ error: 'Sign in first' }, 401);
  const body = await req.json().catch(() => ({}));
  const db = admin();
  const uid = user.id;
  const key = body.item_key || body.item?.item_key;
  const clearCache = () => db.from('rec_cache').delete().eq('user_id', uid);

  switch (body.action) {
    // 👍 / 👎 / clear
    case 'feedback': {
      if (![-1, 0, 1].includes(body.signal)) return json({ error: 'Bad feedback' }, 400);
      const it = await item(db, key);
      if (it.error) return it.error;
      return done(body.signal === 0
        ? await db.from('feedback').delete().eq('user_id', uid).eq('item_key', key)
        : await db.from('feedback').upsert({ user_id: uid, item_key: key, signal: body.signal, updated_at: new Date().toISOString() }));
    }

    // "I've watched this": for TV, other devices, or seeding a new profile
    case 'add': {
      const it = await item(db, key);
      if (it.error) return it.error;
      const res = await db.from('library').upsert(
        { user_id: uid, item_key: key, total_seconds: 0, sessions: 0, platforms: ['manual'] },
        { onConflict: 'user_id,item_key', ignoreDuplicates: true },
      );
      if (res.error) return done(res);
      if (body.loved) {
        const fb = await db.from('feedback').upsert({ user_id: uid, item_key: key, signal: 1, updated_at: new Date().toISOString() });
        if (fb.error) return done(fb);
      }
      await clearCache();
      return json({ ok: true, item: it.row });
    }

    case 'remove': {
      if (!parseItemKey(key)) return json({ error: 'Bad item' }, 400);
      const res = await db.from('library').delete().eq('user_id', uid).eq('item_key', key);
      await clearCache();
      return done(res);
    }

    // Point an unmatched page title at the right title. Remembered for next time.
    case 'fix': {
      const rawTitle = str(body.raw_title, 300);
      const platform = str(body.platform, 60).toLowerCase();
      if (!rawTitle || !platform) return json({ error: 'Bad title' }, 400);
      const it = await item(db, key);
      if (it.error) return it.error;

      const { data: events, error } = await db.from('watch_events')
        .select('id, seconds, watched_at')
        .eq('user_id', uid).eq('platform', platform).eq('raw_title', rawTitle).is('item_key', null);
      if (error) return done({ error });
      if (events.length) {
        const up = await db.from('watch_events').update({ item_key: key }).in('id', events.map((e) => e.id));
        if (up.error) return done(up);
        const seconds = events.reduce((n, e) => n + e.seconds, 0);
        const lastAt = events.reduce((m, e) => (e.watched_at > m ? e.watched_at : m), events[0].watched_at);
        const bump = await db.rpc('bump_library', { p_user: uid, p_item: key, p_seconds: seconds, p_platform: platform, p_at: lastAt });
        if (bump.error) return done(bump);
      }
      const ov = await db.from('title_overrides').upsert({ user_id: uid, platform, raw_title: rawTitle, item_key: key });
      await clearCache();
      return done(ov);
    }

    // "Not a movie or show": forget it and skip it from now on
    case 'ignore': {
      const rawTitle = str(body.raw_title, 300);
      const platform = str(body.platform, 60).toLowerCase();
      if (!rawTitle || !platform) return json({ error: 'Bad title' }, 400);
      const del = await db.from('watch_events').delete()
        .eq('user_id', uid).eq('platform', platform).eq('raw_title', rawTitle).is('item_key', null);
      if (del.error) return done(del);
      return done(await db.from('title_overrides').upsert({ user_id: uid, platform, raw_title: rawTitle, item_key: null }));
    }

    // Watchlist
    case 'save': {
      const it = await item(db, key);
      if (it.error) return it.error;
      return done(await db.from('watchlist').upsert(
        { user_id: uid, item_key: key, added_at: new Date().toISOString() },
        { onConflict: 'user_id,item_key', ignoreDuplicates: true },
      ));
    }
    case 'unsave': {
      if (!parseItemKey(key)) return json({ error: 'Bad item' }, 400);
      return done(await db.from('watchlist').delete().eq('user_id', uid).eq('item_key', key));
    }

    default:
      return json({ error: 'Unknown action' }, 400);
  }
}
