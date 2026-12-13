// "Where to watch". Movies/series: JustWatch data via TMDB, per country.
// Anime: the official streaming links listed on MyAnimeList (not per country).
//   ?item_key=…&region=IN         one title (the ▶ panel)
//   ?keys=a,b,c&region=IN         up to 40 titles at once (badges + "on my services")
import { requireUser, json } from '@/lib/db';
import { parseItemKey } from '@/lib/items';
import { tmdbProviders } from '@/lib/tmdb';
import { animeStreaming } from '@/lib/jikan';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const TTL = 12 * 3600e3;
const cache = new Map(); // per server instance; availability changes slowly

async function lookup(key, region) {
  const k = parseItemKey(key);
  const id = k.source === 'mal' ? key : `${key}|${region}`;
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < TTL) return hit.value;

  const value = k.source === 'mal'
    ? { source: 'mal', region: null, link: null, offers: (await animeStreaming(k.id)).map((l) => ({ name: l.name, type: 'Stream', url: l.url })) }
    : { source: 'justwatch', region, ...(await tmdbProviders(k.type, k.id, region)) };
  if (cache.size > 3000) cache.delete(cache.keys().next().value);
  cache.set(id, { at: Date.now(), value });
  return value;
}

async function pool(items, size, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) { const n = i++; out[n] = await fn(items[n]); }
  }));
  return out;
}

export async function GET(req) {
  const user = await requireUser(req);
  if (!user) return json({ error: 'Sign in first' }, 401);
  const params = new URL(req.url).searchParams;
  const region = /^[A-Z]{2}$/.test(params.get('region') || '') ? params.get('region') : 'US';

  if (params.has('keys')) {
    const keys = [...new Set(params.get('keys').split(','))].filter((k) => parseItemKey(k)).slice(0, 40);
    // TMDB in parallel; MyAnimeList one at a time (the Jikan client throttles itself).
    const tmdbKeys = keys.filter((k) => k.startsWith('tmdb:'));
    const malKeys = keys.filter((k) => k.startsWith('mal:'));
    const safe = (k) => lookup(k, region).catch((err) => { console.error('[providers]', k, err.message); return null; });
    const [a, b] = await Promise.all([pool(tmdbKeys, 8, safe), pool(malKeys, 1, safe)]);
    const found = [...a, ...b];
    const results = Object.fromEntries([...tmdbKeys, ...malKeys].map((k, i) => [k, found[i]]));
    return json({ region, results });
  }

  const key = params.get('item_key');
  if (!parseItemKey(key)) return json({ error: 'Bad item' }, 400);
  try {
    return json(await lookup(key, region));
  } catch (err) {
    console.error('[providers]', err.message);
    return json({ error: 'Could not load streaming info right now.' }, 502);
  }
}
