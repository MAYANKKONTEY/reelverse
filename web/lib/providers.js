// Where to watch. Movies/series: JustWatch data via TMDB, per country.
// Anime: the official streaming links MyAnimeList lists (not per country).
import { parseItemKey } from './items.js';
import { tmdbProviders } from './tmdb.js';
import { animeStreaming } from './jikan.js';

const TTL = 12 * 3600e3;
const cache = new Map(); // per server instance; availability changes slowly

export async function lookupProviders(key, region) {
  const k = parseItemKey(key);
  if (!k) return null;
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

/** Runs fn over items with at most `size` in flight. */
export async function pool(items, size, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) { const n = i++; out[n] = await fn(items[n], n); }
  }));
  return out;
}

/** Availability for many titles: TMDB in parallel, MyAnimeList one at a time (Jikan throttles). */
export async function lookupMany(keys, region, { malLimit = 40 } = {}) {
  const tmdbKeys = keys.filter((k) => k.startsWith('tmdb:'));
  const malKeys = keys.filter((k) => k.startsWith('mal:')).slice(0, malLimit);
  const safe = (k) => lookupProviders(k, region).catch((err) => { console.error('[providers]', k, err.message); return null; });
  const [a, b] = await Promise.all([pool(tmdbKeys, 8, safe), pool(malKeys, 1, safe)]);
  const found = [...a, ...b];
  return Object.fromEntries([...tmdbKeys, ...malKeys].map((k, i) => [k, found[i]]));
}
