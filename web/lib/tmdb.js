const BASE = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p/w342';
const BACKDROP = 'https://image.tmdb.org/t/p/w1280';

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
  for (const [k, v] of Object.entries(params)) if (v != null && v !== '') url.searchParams.set(k, String(v));
  const headers = { accept: 'application/json' };
  // Accept either the v4 "Read Access Token" (a JWT) or the v3 API key.
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;
  else url.searchParams.set('api_key', key);
  const res = await fetch(url, { headers, next: { revalidate: 3600 }, signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`TMDB ${res.status} on ${path}`);
  return res.json();
}

export function isJapaneseAnimation(r) {
  const ids = r.genre_ids || (r.genres || []).map((g) => g.id);
  return ids.includes(16) && (r.original_language === 'ja' || (r.origin_country || []).includes('JP'));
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
    backdrop: r.backdrop_path ? BACKDROP + r.backdrop_path : null,
    // search/recommendations give genre_ids; detail pages give genres: [{ id, name }]
    genres: (r.genre_ids || (r.genres || []).map((g) => g.id)).map((id) => GENRES[id]).filter(Boolean),
    overview: (r.overview || '').slice(0, 600),
    rating: r.vote_average ? Math.round(r.vote_average * 10) / 10 : null,
    vote_count: r.vote_count ?? null,
    popularity: r.popularity ?? null,
    language: r.original_language || null,
    url: `https://www.themoviedb.org/${type}/${r.id}`,
    _altTitles: [r.title, r.name, r.original_title, r.original_name].filter(Boolean),
    _anime: isJapaneseAnimation(r),
  };
}

const onlyTitles = (results) => (results || []).filter((r) => r.media_type === 'movie' || r.media_type === 'tv');

export async function searchTmdb(query) {
  const d = await tmdb('/search/multi', { query, include_adult: 'false' });
  return onlyTitles(d.results).map((r) => tmdbToItem(r));
}

export async function tmdbRecommendations(type, id) {
  const d = await tmdb(`/${type}/${id}/recommendations`, { page: 1 });
  return (d.results || []).map((r) => tmdbToItem(r, type));
}

export async function tmdbTrending() {
  const d = await tmdb('/trending/all/week');
  return onlyTitles(d.results).map((r) => tmdbToItem(r));
}

/** /discover with filters. type: 'movie' | 'tv'. */
export async function tmdbDiscover(type, f = {}) {
  const movie = type === 'movie';
  const d = await tmdb(`/discover/${type}`, {
    include_adult: 'false',
    sort_by: f.sort || 'popularity.desc',
    with_genres: f.genres,
    without_genres: f.without,
    with_original_language: f.language,
    with_keywords: f.keywords,
    'vote_count.gte': f.minVotes ?? 50,
    'vote_average.gte': f.minRating,
    'with_runtime.lte': f.maxRuntime,
    [movie ? 'primary_release_date.gte' : 'first_air_date.gte']: f.yearFrom ? `${f.yearFrom}-01-01` : null,
    [movie ? 'primary_release_date.lte' : 'first_air_date.lte']: f.yearTo ? `${f.yearTo}-12-31` : null,
    page: f.page || 1,
  });
  return (d.results || []).map((r) => tmdbToItem(r, type));
}

export async function tmdbKeywordIds(term) {
  const d = await tmdb('/search/keyword', { query: term });
  return (d.results || []).slice(0, 2).map((k) => k.id);
}

/** One title with everything the taste profile uses: keywords, director/creator, main cast, runtime. */
export async function tmdbDetails(type, id) {
  const d = await tmdb(`/${type}/${id}`, { append_to_response: 'keywords,credits' });
  const item = tmdbToItem(d, type);
  const crew = type === 'movie'
    ? (d.credits?.crew || []).filter((c) => c.job === 'Director').map((c) => c.name)
    : (d.created_by || []).map((c) => c.name);
  item.people = [
    ...crew.slice(0, 2).map((n) => `d:${n}`),
    ...(d.credits?.cast || []).slice(0, 6).map((c) => `a:${c.name}`),
  ];
  item.keywords = (d.keywords?.keywords || d.keywords?.results || []).map((k) => k.name).slice(0, 20);
  item.runtime = type === 'movie' ? d.runtime || null : d.episode_run_time?.[0] || d.last_episode_to_air?.runtime || null;
  item.meta_at = new Date().toISOString();
  return item;
}

// Where to watch (data from JustWatch via TMDB), for one country.
export async function tmdbProviders(type, id, region) {
  const d = await tmdb(`/${type}/${id}/watch/providers`);
  const r = d.results?.[region];
  if (!r) return { link: null, offers: [] };
  const offers = [];
  for (const [kind, label] of [['flatrate', 'Stream'], ['free', 'Free'], ['ads', 'Free with ads'], ['rent', 'Rent'], ['buy', 'Buy']]) {
    for (const p of r[kind] || []) {
      if (offers.some((o) => o.name === p.provider_name)) continue;
      offers.push({ name: p.provider_name, type: label, logo: p.logo_path ? `https://image.tmdb.org/t/p/w92${p.logo_path}` : null });
    }
  }
  return { link: r.link || null, offers: offers.slice(0, 12) };
}
