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
const minutes = (d) => { const m = /(\d+)\s*hr?.*?(\d+)\s*min|(\d+)\s*min/.exec(d || ''); return m ? (m[1] ? Number(m[1]) * 60 + Number(m[2]) : Number(m[3])) : null; };

export function jikanToItem(a) {
  return {
    item_key: `mal:${a.mal_id}`,
    source: 'mal',
    source_id: String(a.mal_id),
    kind: 'anime',
    title: a.title_english || a.title,
    year: a.year || a.aired?.prop?.from?.year || null,
    poster: img(a.images),
    backdrop: null,
    genres: (a.genres || []).map((g) => g.name),
    keywords: [...(a.themes || []), ...(a.demographics || [])].map((g) => g.name),
    people: (a.studios || []).slice(0, 2).map((s) => `s:${s.name}`),
    language: 'ja',
    runtime: minutes(a.duration),
    overview: (a.synopsis || '').replace(/\[Written by MAL Rewrite\]/g, '').trim().slice(0, 600),
    rating: a.score ?? null,
    vote_count: a.scored_by ?? null,
    popularity: a.members ?? null,
    url: a.url,
    meta_at: a.studios ? new Date().toISOString() : null,
    _altTitles: [a.title, a.title_english, a.title_japanese, ...(a.title_synonyms || []),
      ...(a.titles || []).map((t) => t.title)].filter(Boolean),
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

/** Anime by filters (Discover). genres: MAL genre ids. */
export async function discoverAnime({ q, genres, exclude, minScore, yearFrom, yearTo, orderBy = 'members' } = {}) {
  const d = await jikan('/anime', {
    q, genres, genres_exclude: exclude, min_score: minScore, sfw: 'true', limit: 20,
    start_date: yearFrom ? `${yearFrom}-01-01` : null, end_date: yearTo ? `${yearTo}-12-31` : null,
    order_by: q ? null : orderBy, sort: q ? null : 'desc',
  });
  return (d.data || []).map(jikanToItem);
}

export async function topAiringAnime() {
  const d = await jikan('/top/anime', { filter: 'airing', limit: 15, sfw: 'true' });
  return (d.data || []).map(jikanToItem);
}

export async function animeById(malId) {
  const d = await jikan(`/anime/${malId}/full`);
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
