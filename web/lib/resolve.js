// Raw page title → canonical item (TMDB movie/series or MAL anime), cached.
import { cleanTitle, normKey, similarity, extractYear } from './normalize.js';
import { searchTmdb } from './tmdb.js';
import { searchAnime } from './jikan.js';
import { toItemRow } from './db.js';

const RETRY_UNMATCHED_AFTER_MS = 7 * 864e5;

function pickBest(query, year, candidates, min) {
  let best = null;
  let bestScore = 0;
  candidates.forEach((c, i) => {
    const titles = c._altTitles?.length ? c._altTitles : [c.title];
    let s = Math.max(...titles.map((t) => similarity(query, t)));
    if (year && c.year === year) s += 0.08;
    s -= i * 0.01; // the API's own ranking is a useful tiebreak
    if (s > bestScore) { best = c; bestScore = s; }
  });
  return bestScore >= min ? best : null;
}

async function lookup(query, year, { animeFirst, strict }) {
  const min = strict ? 0.86 : 0.62;

  if (animeFirst) {
    const a = pickBest(query, year, await searchAnime(query), min);
    if (a) return a;
  }

  const t = pickBest(query, year, await searchTmdb(query), min);
  if (t) {
    // Japanese animation → prefer the MyAnimeList entry (much better anime recs).
    if (t._anime && !animeFirst) {
      try {
        const a = pickBest(query, year, await searchAnime(query), min);
        if (a) return a;
      } catch { /* Jikan down → keep the TMDB match */ }
    }
    return t;
  }

  if (!animeFirst && !strict) {
    return pickBest(query, year, await searchAnime(query), min);
  }
  return null;
}

export async function resolveTitle(db, { title, platform }) {
  const query = cleanTitle(title);
  const key = normKey(query);
  if (!key || key.length < 2) return null;

  const strict = platform === 'youtube'; // most YouTube videos aren't films/shows
  const cacheKey = `${strict ? 'yt' : 'std'}:${key}`;

  const { data: cached } = await db.from('title_cache').select('item_key, created_at').eq('raw_key', cacheKey).maybeSingle();
  if (cached && (cached.item_key || Date.now() - new Date(cached.created_at) < RETRY_UNMATCHED_AFTER_MS)) {
    return cached.item_key;
  }

  // Throws on API failure → caller logs the event unmatched, and we don't cache the miss.
  const item = await lookup(query, extractYear(title), { animeFirst: platform === 'crunchyroll', strict });

  if (item) {
    const { error } = await db.from('items').upsert(toItemRow(item));
    if (error) throw error;
  }
  await db.from('title_cache').upsert({
    raw_key: cacheKey,
    item_key: item?.item_key ?? null,
    created_at: new Date().toISOString(),
  });
  return item?.item_key ?? null;
}
