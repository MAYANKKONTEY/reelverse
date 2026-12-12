// Jikan = free, keyless MyAnimeList API. Limit: ~3 req/s, 60/min → we throttle.
const BASE = 'https://api.jikan.moe/v4';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let nextSlot = 0;

async function jikan(path, params = {}) {
  const wait = Math.max(0, nextSlot - Date.now());
  nextSlot = Date.now() + wait + 400;
  if (wait) await sleep(wait);

  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) if (v != null) url.searchParams.set(k, String(v));
  let res = await fetch(url, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(10000) });
  if (res.status === 429) {
    await sleep(1500);
    res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  }
  if (!res.ok) throw new Error(`Jikan ${res.status} on ${path}`);
  return res.json();
}

const img = (images) => images?.webp?.large_image_url || images?.jpg?.large_image_url || null;

export function jikanToItem(a) {
  return {
    item_key: `mal:${a.mal_id}`,
    source: 'mal',
    source_id: String(a.mal_id),
    kind: 'anime',
    title: a.title_english || a.title,
    year: a.year || a.aired?.prop?.from?.year || null,
    poster: img(a.images),
    genres: [...(a.genres || []), ...(a.themes || [])].map((g) => g.name),
    overview: (a.synopsis || '').replace(/\[Written by MAL Rewrite\]/g, '').trim().slice(0, 600),
    rating: a.score ?? null,
    url: a.url,
    _altTitles: [a.title, a.title_english, a.title_japanese, ...(a.title_synonyms || []),
      ...(a.titles || []).map((t) => t.title)].filter(Boolean),
    _popularity: a.members || 0,
  };
}

export async function searchAnime(q) {
  const d = await jikan('/anime', { q, limit: 8, sfw: 'true' });
  return (d.data || []).map(jikanToItem);
}

export async function animeRecommendations(malId) {
  const d = await jikan(`/anime/${malId}/recommendations`);
  return (d.data || []).slice(0, 20).map((r) => ({
    item_key: `mal:${r.entry.mal_id}`,
    source: 'mal',
    source_id: String(r.entry.mal_id),
    kind: 'anime',
    title: r.entry.title,
    year: null,
    poster: img(r.entry.images),
    genres: [],
    overview: '',
    rating: null,
    url: r.entry.url,
  }));
}

export async function topAiringAnime() {
  const d = await jikan('/top/anime', { filter: 'airing', limit: 15, sfw: 'true' });
  return (d.data || []).map(jikanToItem);
}

export async function animeById(malId) {
  const d = await jikan(`/anime/${malId}`);
  return jikanToItem(d.data);
}

// Official streaming links listed on MyAnimeList (not region-specific)
export async function animeStreaming(malId) {
  const d = await jikan(`/anime/${malId}/streaming`);
  return (d.data || [])
    .filter((s) => /^https:\/\//i.test(s.url || ''))
    .slice(0, 12)
    .map((s) => ({ name: s.name, url: s.url }));
}
