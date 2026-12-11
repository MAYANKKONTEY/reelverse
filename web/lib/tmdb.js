const BASE = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p/w342';

const GENRES = {
  28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime', 99: 'Documentary',
  18: 'Drama', 10751: 'Family', 14: 'Fantasy', 36: 'History', 27: 'Horror', 10402: 'Music',
  9648: 'Mystery', 10749: 'Romance', 878: 'Sci-Fi', 10770: 'TV Movie', 53: 'Thriller',
  10752: 'War', 37: 'Western', 10759: 'Action & Adventure', 10762: 'Kids', 10763: 'News',
  10764: 'Reality', 10765: 'Sci-Fi & Fantasy', 10766: 'Soap', 10767: 'Talk', 10768: 'War & Politics',
};

async function tmdb(path, params = {}) {
  const key = process.env.TMDB_API_KEY;
  if (!key) throw new Error('TMDB_API_KEY is not set');
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) if (v != null) url.searchParams.set(k, String(v));
  const headers = { accept: 'application/json' };
  // Accept either the v4 "Read Access Token" (a JWT) or the v3 API key.
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;
  else url.searchParams.set('api_key', key);
  const res = await fetch(url, { headers, next: { revalidate: 3600 }, signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`TMDB ${res.status} on ${path}`);
  return res.json();
}

export function isJapaneseAnimation(r) {
  return (r.genre_ids || []).includes(16) &&
    (r.original_language === 'ja' || (r.origin_country || []).includes('JP'));
}

export function tmdbToItem(r, typeHint) {
  const type = r.media_type || typeHint; // 'movie' | 'tv'
  return {
    item_key: `tmdb:${type}:${r.id}`,
    source: 'tmdb',
    source_id: String(r.id),
    kind: type === 'movie' ? 'movie' : 'series',
    title: r.title || r.name || 'Untitled',
    year: Number((r.release_date || r.first_air_date || '').slice(0, 4)) || null,
    poster: r.poster_path ? IMG + r.poster_path : null,
    genres: (r.genre_ids || []).map((id) => GENRES[id]).filter(Boolean),
    overview: (r.overview || '').slice(0, 600),
    rating: r.vote_average ? Math.round(r.vote_average * 10) / 10 : null,
    url: `https://www.themoviedb.org/${type}/${r.id}`,
    _altTitles: [r.title, r.name, r.original_title, r.original_name].filter(Boolean),
    _anime: isJapaneseAnimation(r),
    _popularity: r.popularity || 0,
  };
}

export async function searchTmdb(query) {
  const d = await tmdb('/search/multi', { query, include_adult: 'false' });
  return (d.results || [])
    .filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
    .map((r) => tmdbToItem(r));
}

export async function tmdbRecommendations(type, id) {
  const d = await tmdb(`/${type}/${id}/recommendations`, { page: 1 });
  return (d.results || []).map((r) => tmdbToItem(r, type));
}

export async function tmdbTrending() {
  const d = await tmdb('/trending/all/week');
  return (d.results || [])
    .filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
    .map((r) => tmdbToItem(r));
}
