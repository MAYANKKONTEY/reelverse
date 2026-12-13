// The extension's companion panel. Auth: the personal extension token.
//   GET  ?title=…&platform=…   what you're watching now: match, similar titles, your next picks, your taste
//   POST { action: 'save' | 'unsave' | 'like' | 'dislike' | 'clear', item_key }
import { admin, userFromExtensionToken, dbError } from '@/lib/db';
import { getItem, parseItemKey } from '@/lib/items';
import { resolveTitle } from '@/lib/resolve';
import { tmdbRecommendations } from '@/lib/tmdb';
import { animeRecommendations } from '@/lib/jikan';
import { allow } from '@/lib/ratelimit';
import { loadUserData } from '@/lib/engine/recommend';
import { buildProfile, tasteReport } from '@/lib/engine/profile';
import { scoreCandidates, publicPick } from '@/lib/engine/score';
import { enrich } from '@/lib/engine/sources';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const reply = (body, status = 200) => Response.json(body, { status, headers: CORS });
export const OPTIONS = () => new Response(null, { status: 204, headers: CORS });

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const slim = (p) => ({ item_key: p.item_key, title: p.title, year: p.year, kind: p.kind, poster: p.poster, match: p.match, reason: p.reason, url: p.url });

const similarCache = new Map(); // `${user}|${item}` → { at, picks }

async function currentTitle(db, userId, title, platform) {
  if (!title || !platform) return null;
  const { data: o } = await db.from('title_overrides').select('item_key').eq('user_id', userId).eq('platform', platform).eq('raw_title', title).maybeSingle();
  if (o) return o.item_key; // null = you said "not a title"
  try {
    return await resolveTitle(db, { title, platform });
  } catch {
    return null;
  }
}

export async function GET(req) {
  const userId = await userFromExtensionToken(req);
  if (!userId) return reply({ error: 'Invalid or revoked token' }, 401);
  if (!allow(`ext:${userId}`, 120, 600e3)) return reply({ error: 'Too many requests' }, 429);
  const params = new URL(req.url).searchParams;
  const db = admin();

  try {
    const [data, cache] = await Promise.all([
      loadUserData(db, userId),
      db.from('rec_cache').select('payload').eq('user_id', userId).maybeSingle(),
    ]);
    const profile = buildProfile(data);
    const taste = tasteReport(profile);

    let now = null;
    const key = await currentTitle(db, userId, str(params.get('title'), 300), str(params.get('platform'), 60).toLowerCase());
    if (key) {
      const item = await getItem(db, key);
      if (item) {
        await enrich(db, [item], { limit: 1, malLimit: 1 });
        const [scored] = scoreCandidates(profile, [{ ...item, tags: [], because: [] }], { languages: data.prefs.languages });
        const cacheKey = `${userId}|${key}`;
        let similar = similarCache.get(cacheKey);
        if (!similar || Date.now() - similar.at > 600e3) {
          const k = parseItemKey(key);
          const recs = await (k.source === 'mal' ? animeRecommendations(k.id) : tmdbRecommendations(k.type, k.id)).catch(() => []);
          const picks = scoreCandidates(profile, recs.filter((r) => !profile.exclude.has(r.item_key)).map((r) => ({ ...r, because: [item.title], cf: 1 })), { languages: data.prefs.languages })
            .slice(0, 5).map((p) => slim(publicPick(p)));
          similar = { at: Date.now(), picks };
          if (similarCache.size > 2000) similarCache.delete(similarCache.keys().next().value);
          similarCache.set(cacheKey, similar);
        }
        now = {
          ...slim(publicPick(scored)),
          reasons: scored.reasons,
          watched: data.library.some((l) => l.item_key === key),
          saved: data.watchlist.some((w) => w.item_key === key),
          signal: data.feedback.find((f) => f.item_key === key)?.signal || 0,
          similar: similar.picks,
        };
      }
    }

    const payload = cache.data?.payload;
    const next = payload
      ? [payload.hero, ...(payload.rows?.[0]?.keys || [])].filter(Boolean)
        .map((k) => payload.picks.find((p) => p.item_key === k)).filter((p) => p && p.item_key !== key && !profile.exclude.has(p.item_key))
        .slice(0, 3).map(slim)
      : [];

    return reply({
      now,
      next,
      taste: {
        stage: taste.stage,
        top_genre: taste.top_genre,
        top: taste.genres.slice(0, 4).map((g) => ({ name: g.name, share: g.share })),
        kinds: taste.kinds,
        summary: taste.summary,
      },
    });
  } catch (err) {
    console.error('[ext]', err.message);
    return reply({ error: dbError(err, 'Could not load right now.') }, 500);
  }
}

export async function POST(req) {
  const userId = await userFromExtensionToken(req);
  if (!userId) return reply({ error: 'Invalid or revoked token' }, 401);
  if (!allow(`ext:${userId}`, 120, 600e3)) return reply({ error: 'Too many requests' }, 429);
  const body = await req.json().catch(() => ({}));
  const key = body.item_key;
  if (!parseItemKey(key)) return reply({ error: 'Bad item' }, 400);
  const db = admin();
  const at = new Date().toISOString();

  try {
    if (!(await getItem(db, key))) return reply({ error: 'Title not found' }, 404);
    let res;
    switch (body.action) {
      case 'save': res = await db.from('watchlist').upsert({ user_id: userId, item_key: key, added_at: at }, { onConflict: 'user_id,item_key', ignoreDuplicates: true }); break;
      case 'unsave': res = await db.from('watchlist').delete().eq('user_id', userId).eq('item_key', key); break;
      case 'like': res = await db.from('feedback').upsert({ user_id: userId, item_key: key, signal: 1, updated_at: at }); break;
      case 'dislike': res = await db.from('feedback').upsert({ user_id: userId, item_key: key, signal: -1, updated_at: at }); break;
      case 'clear': res = await db.from('feedback').delete().eq('user_id', userId).eq('item_key', key); break;
      default: return reply({ error: 'Unknown action' }, 400);
    }
    if (res.error) throw res.error;
    return reply({ ok: true });
  } catch (err) {
    console.error('[ext]', err.message);
    return reply({ error: dbError(err, 'Could not save that right now.') }, 500);
  }
}
