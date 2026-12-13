// Sample profile for /demo, so people can try the dashboard without signing up.
// Titles, years, genres and posters are real (posters from TMDB); the viewer and
// the reasons are made up for the demo, and nothing is saved.
import { buildInsights, dayKey, addDays, weekday, validTimeZone } from './insights.js';

const IMG = 'https://image.tmdb.org/t/p/w342/';

const t = (item_key, kind, title, year, genres, poster, overview = '') => {
  const [src, a, b] = item_key.split(':');
  const url = src === 'mal'
    ? `https://myanimelist.net/anime/${a}`
    : `https://www.themoviedb.org/${a}/${b}`;
  return { item_key, source: src, source_id: b || a, kind, title, year, genres, poster: IMG + poster + '.jpg', overview, rating: null, url };
};

const CATALOG = [
  t('tmdb:movie:438631', 'movie', 'Dune', 2021, ['Sci-Fi', 'Adventure'], 'd5NXSklXo0qyIYkgV94XAgMIckC'),
  t('tmdb:tv:1396', 'series', 'Breaking Bad', 2008, ['Drama', 'Crime'], 'ggFHVNu6YYI5L9pCfOacjizRGt'),
  t('mal:52991', 'anime', "Frieren: Beyond Journey's End", 2023, ['Adventure', 'Drama', 'Fantasy'], 'dqZENchTd7lp5zht7BdlqM7RBhD'),
  t('tmdb:movie:157336', 'movie', 'Interstellar', 2014, ['Sci-Fi', 'Drama'], 'gEU2QniE6E77NI6lCU6MxlNBvIx'),
  t('mal:16498', 'anime', 'Attack on Titan', 2013, ['Action', 'Drama'], 'hTP1DtLGFamjfu8WqjnuQdP1n4i'),
  t('tmdb:tv:70523', 'series', 'Dark', 2017, ['Sci-Fi', 'Mystery'], 'apbrbWs8M9lyOpJYU5WXrpFbk1Z'),
  t('tmdb:movie:129', 'movie', 'Spirited Away', 2001, ['Animation', 'Fantasy'], '39wmItIWsg5sZMyRUHLkWBcuVCM'),
  // recommendations
  t('tmdb:movie:693134', 'movie', 'Dune: Part Two', 2024, ['Sci-Fi', 'Adventure'], '1pdfLvkbY9ohJlCjQH2CZjjYVvJ'),
  t('tmdb:tv:95396', 'series', 'Severance', 2022, ['Drama', 'Mystery', 'Sci-Fi'], 'lFf6LLrQjYldcZItzOkGmMMigP7'),
  t('tmdb:tv:94605', 'series', 'Arcane', 2021, ['Animation', 'Sci-Fi & Fantasy'], 'fqldf2t8ztc9aiwn3k6mlX3tvRT'),
  t('tmdb:movie:335984', 'movie', 'Blade Runner 2049', 2017, ['Sci-Fi', 'Drama'], 'gajva2L0rPYkEWjzgFlBXCAVBE5'),
  t('tmdb:movie:372058', 'movie', 'Your Name.', 2016, ['Animation', 'Romance', 'Drama'], 'q719jXXEzOoYaps6babgKnONONX'),
  t('mal:40748', 'anime', 'Jujutsu Kaisen', 2020, ['Action', 'Supernatural'], 'fHpKWq9ayzSk8nSwqRuaAUemRKh'),
  t('tmdb:movie:27205', 'movie', 'Inception', 2010, ['Action', 'Sci-Fi', 'Thriller'], 'oYuLEt3zVCKq57qu2F8dT7NIa6f'),
  t('tmdb:movie:872585', 'movie', 'Oppenheimer', 2023, ['Drama', 'History'], '8Gxv8gSFCU0XGDykEGv7zR1n2ua'),
  t('tmdb:tv:66732', 'series', 'Stranger Things', 2016, ['Drama', 'Sci-Fi & Fantasy', 'Mystery'], '49WJfeN0moxb9IPfGn8AIqMGskD'),
  t('mal:44511', 'anime', 'Chainsaw Man', 2022, ['Action', 'Fantasy'], 'npdB6eFzizki0WaZ1OvKcJrWe97'),
  t('tmdb:movie:496243', 'movie', 'Parasite', 2019, ['Thriller', 'Drama', 'Comedy'], '7IiTTgloJzvGI1TAYymCfbfl3vT'),
  t('tmdb:movie:569094', 'movie', 'Spider-Man: Across the Spider-Verse', 2023, ['Animation', 'Action'], '8Vt6mWEReuy4Of61Lnj5Xj704m8'),
  t('mal:38000', 'anime', 'Demon Slayer', 2019, ['Action', 'Fantasy'], 'xUfRZu2mi8jH6SzQEJGP6tjBuYj'),
  t('tmdb:tv:136315', 'series', 'The Bear', 2022, ['Comedy', 'Drama'], 'sHFlbKS3WLqMnp9t2ghADIJFnuQ'),
  t('tmdb:movie:545611', 'movie', 'Everything Everywhere All at Once', 2022, ['Action', 'Comedy', 'Sci-Fi'], 'w3LxiVYdWWRvEVdn5RYq6jIqkb1'),
  t('mal:50265', 'anime', 'Spy x Family', 2022, ['Action', 'Comedy'], '3r4LYFuXrg3G8fepysr4xSLWnQL'),
  t('tmdb:movie:155', 'movie', 'The Dark Knight', 2008, ['Action', 'Crime', 'Drama'], 'qJ2tW6WMUDux911r6m7haRef0WH'),
];
const byKey = Object.fromEntries(CATALOG.map((i) => [i.item_key, i]));

const hoursAgo = (h) => new Date(Date.now() - h * 3600e3).toISOString();
const HISTORY = [
  ['tmdb:movie:438631', 9300, ['prime'], 20],
  ['mal:52991', 14400, ['crunchyroll'], 30],
  ['tmdb:tv:1396', 46800, ['netflix'], 52],
  ['tmdb:tv:70523', 21600, ['netflix'], 96],
  ['tmdb:movie:157336', 10140, ['netflix'], 160],
  ['mal:16498', 25200, ['crunchyroll'], 230],
  ['tmdb:movie:129', 0, ['manual'], 300],
];

const REASONS = {
  'tmdb:movie:693134': 'You watched Dune to the end; this picks up right where it stops.',
  'tmdb:tv:95396': 'Slow-burn mystery with a cold, precise look, close to what kept you on Dark.',
  'tmdb:tv:94605': 'Animated but heavy, with the slow moral slide you binged in Breaking Bad.',
  'tmdb:movie:335984': 'Patient, huge-scale sci-fi with the same mood as Dune and Interstellar.',
  'tmdb:movie:372058': 'Time, distance and longing, a good follow-up to Frieren and Spirited Away.',
  'mal:40748': 'Fast, dark action anime for when you miss Attack on Titan.',
  'tmdb:movie:27205': 'A puzzle-box blockbuster from the director of Interstellar.',
  'tmdb:movie:872585': 'Another Nolan epic, weighty and dialogue-driven.',
  'tmdb:tv:66732': 'Small-town mystery with time-bending stakes, like Dark but warmer.',
  'mal:44511': 'Bleak, stylish and violent; a bolder pick after Attack on Titan.',
  'tmdb:movie:496243': 'A tense, clever crime story if you liked how Breaking Bad escalates.',
  'tmdb:movie:569094': 'A wild animated pick, since you watch plenty of animation.',
  'mal:38000': 'Gorgeous fights and a simple, strong quest, close to Frieren in heart.',
  'tmdb:tv:136315': 'A short, intense series; a change of pace from your sci-fi run.',
  'tmdb:movie:545611': 'Multiverse chaos with real heart, a bold pick outside your usual.',
  'mal:50265': 'Lighter anime between heavier shows like Attack on Titan.',
  'tmdb:movie:155': 'Crime and moral pressure, which you clearly enjoy in Breaking Bad.',
};

function state() {
  if (!globalThis.__kcDemo) {
    globalThis.__kcDemo = {
      library: HISTORY.map(([key, s, platforms, h]) => ({
        item_key: key, total_seconds: s, sessions: Math.max(1, Math.round(s / 2700)), platforms, last_watched: hoursAgo(h), item: byKey[key],
      })),
      feedback: [{ item_key: 'tmdb:tv:1396', signal: 1 }],
      watchlist: [{ item_key: 'tmdb:tv:95396', added_at: hoursAgo(5), item: byKey['tmdb:tv:95396'] }],
      unmatched: [
        { title: 'Morning routine vlog | day in my life', platform: 'youtube', seconds: 420 },
        { title: 'Inception (Hindi Dub) - Prime Video', platform: 'prime', seconds: 3300 },
      ],
      token: false,
    };
  }
  return globalThis.__kcDemo;
}

// Where the sample viewer left off. Links go to each platform's home page (it's a demo).
const CONTINUE = [
  ['tmdb:tv:70523', 'S2:E5', 'netflix', 'https://www.netflix.com/', 26],
  ['mal:52991', 'Episode 19', 'crunchyroll', 'https://www.crunchyroll.com/', 30],
  ['tmdb:tv:1396', 'S3:E7', 'netflix', 'https://www.netflix.com/', 52],
];

function libraryPayload(s) {
  const lib = s.library;
  const secs = lib.reduce((n, l) => n + l.total_seconds, 0);
  const genreTime = {};
  const platTime = {};
  for (const l of lib) {
    for (const g of l.item.genres) genreTime[g] = (genreTime[g] || 0) + l.total_seconds;
    for (const p of l.platforms.filter((x) => x !== 'manual')) platTime[p] = (platTime[p] || 0) + l.total_seconds;
  }
  const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k]) => k);
  return {
    library: lib,
    feedback: s.feedback,
    watchlist: s.watchlist,
    unmatched: s.unmatched,
    continue: CONTINUE.filter(([key]) => s.library.some((l) => l.item_key === key))
      .map(([key, subtitle, platform, url, h]) => ({ item_key: key, item: byKey[key], subtitle, platform, url, watched_at: hoursAgo(h) })),
    stats: { hours: Math.round((secs / 3600) * 10) / 10, titles: lib.length, topGenres: top(genreTime).slice(0, 3), platforms: top(platTime).slice(0, 4) },
  };
}

function recommendPayload(s) {
  const skip = new Set([...s.library.map((l) => l.item_key), ...s.watchlist.map((w) => w.item_key),
    ...s.feedback.filter((f) => f.signal < 0).map((f) => f.item_key)]);
  return {
    engine: 'ai',
    taste_summary: 'You go for big, patient sci-fi and slow-burn mysteries, and you mix in anime about loss and long journeys. Dark, clever stories hold you longest.',
    picks: CATALOG.filter((i) => REASONS[i.item_key] && !skip.has(i.item_key)).map((i) => ({ ...i, reason: REASONS[i.item_key] })),
    generated_at: hoursAgo(0.2),
  };
}

// Deterministic sample watch pattern: evenings, more on weekends, ~35h over 26 weeks.
function sampleDays(today) {
  let seed = 7;
  const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const days = [];
  for (let i = 181; i >= 0; i--) {
    const d = addDays(today, -i);
    const weekend = weekday(d) >= 4;
    if (rand() < (weekend ? 0.62 : 0.3) || i <= 2) days.push([d, Math.round((15 + rand() * (weekend ? 110 : 55)) * 60)]);
  }
  return days;
}
const SAMPLE_HOURS = [[0, 9], [1, 3], [12, 2], [13, 4], [14, 5], [15, 4], [16, 3], [17, 5], [18, 8], [19, 12], [20, 18], [21, 22], [22, 19], [23, 14]];

function insightsPayload(s, tz) {
  const today = dayKey(new Date(), tz);
  const days = sampleDays(today);
  const total = days.reduce((n, [, x]) => n + x, 0);
  const weight = SAMPLE_HOURS.reduce((n, [, w]) => n + w, 0);
  const hours = SAMPLE_HOURS.map(([h, w]) => [h, Math.round((total * w) / weight)]);
  return { tz, ...buildInsights({ days, hours, library: s.library, today }) };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function demoApi(path, { method = 'GET', body } = {}) {
  await sleep(250);
  const s = state();
  const url = new URL(path, 'https://demo.local');

  if (url.pathname === '/api/library' && method === 'GET') return libraryPayload(s);
  if (url.pathname === '/api/recommend') return recommendPayload(s);
  if (url.pathname === '/api/token') {
    if (method === 'POST') { s.token = true; return { token: 'kc_demo-only-this-token-does-not-work' }; }
    return { connected: s.token, created_at: null, last_used_at: null };
  }
  if (url.pathname === '/api/search') {
    const q = (url.searchParams.get('q') || '').toLowerCase();
    return { results: CATALOG.filter((i) => i.title.toLowerCase().includes(q)).slice(0, 12) };
  }
  if (url.pathname === '/api/insights') {
    const tz = url.searchParams.get('tz');
    return insightsPayload(s, validTimeZone(tz) ? tz : 'UTC');
  }
  if (url.pathname === '/api/providers') {
    return { demo: true, offers: [], link: null };
  }
  if (url.pathname === '/api/library' && method === 'POST') {
    const key = body.item_key || body.item?.item_key;
    const item = byKey[key];
    switch (body.action) {
      case 'feedback':
        s.feedback = s.feedback.filter((f) => f.item_key !== key);
        if (body.signal) s.feedback.push({ item_key: key, signal: body.signal });
        return { ok: true };
      case 'add':
        if (item && !s.library.some((l) => l.item_key === key)) {
          s.library.unshift({ item_key: key, total_seconds: 0, sessions: 0, platforms: ['manual'], last_watched: new Date().toISOString(), item });
        }
        if (body.loved) s.feedback.push({ item_key: key, signal: 1 });
        return { ok: true, item };
      case 'remove':
        s.library = s.library.filter((l) => l.item_key !== key);
        return { ok: true };
      case 'fix':
      case 'ignore':
        s.unmatched = s.unmatched.filter((u) => !(u.title === body.raw_title && u.platform === body.platform));
        if (body.action === 'fix' && item && !s.library.some((l) => l.item_key === key)) {
          s.library.unshift({ item_key: key, total_seconds: 3300, sessions: 1, platforms: [body.platform], last_watched: new Date().toISOString(), item });
        }
        return { ok: true };
      case 'save':
        if (item && !s.watchlist.some((w) => w.item_key === key)) s.watchlist.unshift({ item_key: key, added_at: new Date().toISOString(), item });
        return { ok: true };
      case 'unsave':
        s.watchlist = s.watchlist.filter((w) => w.item_key !== key);
        return { ok: true };
      default:
        throw new Error('Unknown action');
    }
  }
  throw new Error('Not available in the demo');
}
