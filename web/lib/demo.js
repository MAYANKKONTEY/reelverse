// Sample viewer for /demo, so people can try the dashboard without signing up.
// Titles, years, genres, languages, creators, runtimes and images are real (images
// from TMDB). The viewer, their history and the "people who liked X also liked Y"
// links are samples. Picks, scores, reasons and the taste profile come from the
// real engine. Nothing is saved: state lives in memory until you reload.
import { buildInsights, dayKey, addDays, weekday, validTimeZone } from './insights.js';
import { buildProfile, tasteReport } from './engine/profile.js';
import { scoreCandidates, composeHome, publicPick } from './engine/score.js';
import { parseQuery, sanitizeFilters, hasFilters, queryFit, emptyFilters } from './engine/query.js';
import { PROVIDER_INFO } from './ai/catalog.js';

const IMG = 'https://image.tmdb.org/t/p/';

// key, kind, title, year, genres, language, runtime (min, per episode for series), people, themes, poster, backdrop
const t = (item_key, kind, title, year, genres, language, runtime, people, keywords, poster, backdrop = null) => {
  const [src, a, b] = item_key.split(':');
  const url = src === 'mal' ? `https://myanimelist.net/anime/${a}` : `https://www.themoviedb.org/${a}/${b}`;
  return {
    item_key, source: src, source_id: b || a, kind, title, year, genres, language, runtime, people, keywords,
    poster: `${IMG}w342/${poster}.jpg`, backdrop: backdrop ? `${IMG}w1280/${backdrop}.jpg` : null,
    overview: '', rating: null, vote_count: null, url,
  };
};

const CATALOG = [
  // the sample viewer's history
  t('tmdb:movie:438631', 'movie', 'Dune', 2021, ['Sci-Fi', 'Adventure'], 'en', 155, ['d:Denis Villeneuve'], ['desert planet', 'space opera', 'chosen one'], 'd5NXSklXo0qyIYkgV94XAgMIckC', 'zRKQW58MBEY078AxkHxEJzUskCl'),
  t('tmdb:tv:1396', 'series', 'Breaking Bad', 2008, ['Drama', 'Crime', 'Thriller'], 'en', 47, ['d:Vince Gilligan'], ['drug trade', 'antihero', 'moral decline'], 'ggFHVNu6YYI5L9pCfOacjizRGt', 'tsRy63Mu5cu8etL1X7ZLyf7UP1M'),
  t('mal:52991', 'anime', "Frieren: Beyond Journey's End", 2023, ['Adventure', 'Drama', 'Fantasy'], 'ja', 24, ['s:Madhouse'], ['journey', 'grief', 'magic'], 'dqZENchTd7lp5zht7BdlqM7RBhD'),
  t('tmdb:movie:157336', 'movie', 'Interstellar', 2014, ['Sci-Fi', 'Drama', 'Adventure'], 'en', 169, ['d:Christopher Nolan'], ['space travel', 'time dilation', 'black hole'], 'gEU2QniE6E77NI6lCU6MxlNBvIx', '8sNiAPPYU14PUepFNeSNGUTiHW'),
  t('mal:16498', 'anime', 'Attack on Titan', 2013, ['Action', 'Drama', 'Suspense'], 'ja', 24, ['s:Wit Studio'], ['survival', 'military', 'dystopia'], 'hTP1DtLGFamjfu8WqjnuQdP1n4i'),
  t('tmdb:tv:70523', 'series', 'Dark', 2017, ['Sci-Fi', 'Mystery', 'Crime', 'Drama'], 'de', 60, ['d:Baran bo Odar', 'd:Jantje Friese'], ['time travel', 'small town', 'nonlinear timeline'], 'apbrbWs8M9lyOpJYU5WXrpFbk1Z', '3jDXL4Xvj3AzDOF6UH1xeyHW8MH'),
  t('tmdb:movie:129', 'movie', 'Spirited Away', 2001, ['Animation', 'Fantasy', 'Family'], 'ja', 125, ['d:Hayao Miyazaki', 's:Studio Ghibli'], ['spirit', 'coming of age'], '39wmItIWsg5sZMyRUHLkWBcuVCM', 'mSDsSDwaP3E7dEfUPWy4J0djt4O'),
  t('tmdb:movie:534780', 'movie', 'Andhadhun', 2018, ['Thriller', 'Crime', 'Comedy'], 'hi', 139, ['d:Sriram Raghavan'], ['twist ending', 'murder', 'pianist'], 'cAtK4YBeVxObK9mZqQfNaVWAFAM', '73aKTjdQ46jpv3InqNVnV76Nl0K'),
  // everything else the engine can pick from
  t('tmdb:movie:693134', 'movie', 'Dune: Part Two', 2024, ['Sci-Fi', 'Adventure'], 'en', 167, ['d:Denis Villeneuve'], ['desert planet', 'space opera', 'chosen one'], '1pdfLvkbY9ohJlCjQH2CZjjYVvJ', '24Ov8wnusgnzXwjV1eDm0Lzo5da'),
  t('tmdb:tv:95396', 'series', 'Severance', 2022, ['Drama', 'Mystery', 'Sci-Fi'], 'en', 55, ['d:Dan Erickson'], ['workplace', 'memory', 'dystopia'], 'lFf6LLrQjYldcZItzOkGmMMigP7', 'ixgFmf1X59PUZam2qbAfskx2gQr'),
  t('tmdb:tv:94605', 'series', 'Arcane', 2021, ['Animation', 'Sci-Fi & Fantasy', 'Action & Adventure'], 'en', 40, ['s:Fortiche'], ['sisters', 'steampunk'], 'fqldf2t8ztc9aiwn3k6mlX3tvRT', '5cvnxEHT3e39DvT6ARw4GNCFrB0'),
  t('tmdb:movie:335984', 'movie', 'Blade Runner 2049', 2017, ['Sci-Fi', 'Drama'], 'en', 164, ['d:Denis Villeneuve'], ['dystopia', 'android', 'neo-noir'], 'gajva2L0rPYkEWjzgFlBXCAVBE5', 'gNdLJU9TxrpGx4dkZidjys3fyy0'),
  t('tmdb:movie:372058', 'movie', 'Your Name.', 2016, ['Animation', 'Romance', 'Drama'], 'ja', 106, ['d:Makoto Shinkai', 's:CoMix Wave Films'], ['body swap', 'time travel', 'comet'], 'q719jXXEzOoYaps6babgKnONONX', 'mMtUybQ6hL24FXo0F3Z4j2KG7kZ'),
  t('mal:40748', 'anime', 'Jujutsu Kaisen', 2020, ['Action', 'Supernatural'], 'ja', 24, ['s:MAPPA'], ['curse', 'school'], 'fHpKWq9ayzSk8nSwqRuaAUemRKh'),
  t('tmdb:movie:27205', 'movie', 'Inception', 2010, ['Action', 'Sci-Fi', 'Thriller'], 'en', 148, ['d:Christopher Nolan'], ['dream', 'heist', 'twist ending'], 'oYuLEt3zVCKq57qu2F8dT7NIa6f', '8ZTVqvKDQ8emSGUEMjsS4yHAwrp'),
  t('tmdb:movie:872585', 'movie', 'Oppenheimer', 2023, ['Drama', 'History'], 'en', 180, ['d:Christopher Nolan'], ['biography', 'atomic bomb', 'based on true story'], '8Gxv8gSFCU0XGDykEGv7zR1n2ua', 'neeNHeXjMF5fXoCJRsOmkNGC7q'),
  t('tmdb:tv:66732', 'series', 'Stranger Things', 2016, ['Drama', 'Sci-Fi & Fantasy', 'Mystery'], 'en', 50, ['d:The Duffer Brothers'], ['small town', 'supernatural', '1980s'], '49WJfeN0moxb9IPfGn8AIqMGskD', '9P4IIMYY3HifqeruZq0ZZ9g7YUi'),
  t('mal:44511', 'anime', 'Chainsaw Man', 2022, ['Action', 'Fantasy'], 'ja', 24, ['s:MAPPA'], ['devil', 'gore'], 'npdB6eFzizki0WaZ1OvKcJrWe97'),
  t('tmdb:movie:496243', 'movie', 'Parasite', 2019, ['Thriller', 'Drama', 'Comedy'], 'ko', 133, ['d:Bong Joon Ho'], ['class differences', 'social commentary', 'twist ending'], '7IiTTgloJzvGI1TAYymCfbfl3vT', 'hiKmpZMGZsrkA3cdce8a7Dpos1j'),
  t('tmdb:movie:569094', 'movie', 'Spider-Man: Across the Spider-Verse', 2023, ['Animation', 'Action', 'Adventure', 'Sci-Fi'], 'en', 140, ['d:Joaquim Dos Santos', 'd:Kemp Powers'], ['multiverse', 'superhero'], '8Vt6mWEReuy4Of61Lnj5Xj704m8', 'kVd3a9YeLGkoeR50jGEXM6EqseS'),
  t('mal:38000', 'anime', 'Demon Slayer', 2019, ['Action', 'Fantasy'], 'ja', 24, ['s:ufotable'], ['demon', 'swordsmanship'], 'xUfRZu2mi8jH6SzQEJGP6tjBuYj'),
  t('tmdb:tv:136315', 'series', 'The Bear', 2022, ['Comedy', 'Drama'], 'en', 30, ['d:Christopher Storer'], ['restaurant', 'grief'], 'sHFlbKS3WLqMnp9t2ghADIJFnuQ', 'aJtG4txtmiRHwAAqENQHZvBs6kY'),
  t('tmdb:movie:545611', 'movie', 'Everything Everywhere All at Once', 2022, ['Action', 'Comedy', 'Sci-Fi'], 'en', 140, ['d:Daniel Kwan', 'd:Daniel Scheinert'], ['multiverse', 'family'], 'w3LxiVYdWWRvEVdn5RYq6jIqkb1', 'fIwiFha3WPu5nHkBeMQ4GzEk0Hv'),
  t('mal:50265', 'anime', 'Spy x Family', 2022, ['Action', 'Comedy'], 'ja', 24, ['s:Wit Studio'], ['espionage', 'found family'], '3r4LYFuXrg3G8fepysr4xSLWnQL'),
  t('tmdb:movie:155', 'movie', 'The Dark Knight', 2008, ['Action', 'Crime', 'Drama'], 'en', 152, ['d:Christopher Nolan'], ['superhero', 'vigilante'], 'qJ2tW6WMUDux911r6m7haRef0WH', 'cfT29Im5VDvjE0RpyKOSdCKZal7'),
  t('tmdb:tv:79352', 'series', 'Sacred Games', 2018, ['Crime', 'Drama', 'Thriller'], 'hi', 50, ['d:Vikramaditya Motwane', 'd:Anurag Kashyap'], ['gangster', 'police', 'mumbai'], 'uEbNtFbK4At9WBDGap23lt1qO9n', 'clRCme9o0EiJPZYXHmne0smpchl'),
  t('tmdb:tv:87508', 'series', 'Delhi Crime', 2019, ['Crime', 'Drama'], 'hi', 50, ['d:Richie Mehta'], ['police', 'based on true story'], 'xkpkTj6KGsjSaet0VQaq0aTn31D', 'j6djmR4hi8ULL0xUPQN4ZVyzgVN'),
  t('tmdb:tv:93405', 'series', 'Squid Game', 2021, ['Action & Adventure', 'Mystery', 'Drama'], 'ko', 55, ['d:Hwang Dong-hyuk'], ['survival', 'deadly game', 'debt'], '1QdXdRYfktUSONkl1oD5gc6Be0s', '2meX1nMdScFOoV4370rqHWKmXhY'),
  t('tmdb:tv:71446', 'series', 'Money Heist', 2017, ['Crime', 'Drama'], 'es', 50, ['d:Álex Pina'], ['heist', 'hostage'], 'reEMJA1uzscCbkpeRJeTT2bjqUp', 'xGexTKCJDkl12dTW4YCBDXWb1AD'),
  t('tmdb:movie:579974', 'movie', 'RRR', 2022, ['Action', 'Drama'], 'te', 187, ['d:S. S. Rajamouli'], ['friendship', 'revolution', 'epic'], 'wE0I6efAW4cDDmZQWtwZMOW44EJ', 'i0Y0wP8H6SRgjr6QmuwbtQbS24D'),
  t('tmdb:movie:396535', 'movie', 'Train to Busan', 2016, ['Horror', 'Thriller', 'Action'], 'ko', 118, ['d:Yeon Sang-ho'], ['zombie', 'survival', 'train'], 'vNVFt6dtcqnI7hqa6LFBUibuFiw', 'brnfCYyz8EMbBrHgmh8sCwBi5i1'),
];
const byKey = Object.fromEntries(CATALOG.map((i) => [i.item_key, i]));

// Sample "people who liked X also liked" links, standing in for TMDB/MyAnimeList recommendations.
const RELATED = {
  'tmdb:movie:438631': ['tmdb:movie:693134', 'tmdb:movie:335984', 'tmdb:movie:27205'],
  'tmdb:tv:1396': ['tmdb:tv:71446', 'tmdb:tv:79352', 'tmdb:movie:155', 'tmdb:movie:496243'],
  'mal:52991': ['tmdb:movie:372058', 'mal:38000', 'mal:50265'],
  'tmdb:movie:157336': ['tmdb:movie:27205', 'tmdb:movie:872585', 'tmdb:movie:335984', 'tmdb:movie:693134'],
  'mal:16498': ['mal:40748', 'mal:44511', 'mal:38000', 'tmdb:tv:93405'],
  'tmdb:tv:70523': ['tmdb:tv:95396', 'tmdb:tv:66732', 'tmdb:tv:93405'],
  'tmdb:movie:129': ['tmdb:movie:372058', 'tmdb:movie:569094', 'tmdb:tv:94605'],
  'tmdb:movie:534780': ['tmdb:tv:79352', 'tmdb:tv:87508', 'tmdb:movie:496243'],
};

const hoursAgo = (h) => new Date(Date.now() - h * 3600e3).toISOString();
// key, seconds, platforms, hours ago, status, rating
const HISTORY = [
  ['tmdb:movie:438631', 9300, ['prime'], 20, null, 4],
  ['mal:52991', 14400, ['crunchyroll'], 30, 'watching', 5],
  ['tmdb:tv:1396', 46800, ['netflix'], 52, 'completed', 5],
  ['tmdb:tv:70523', 21600, ['netflix'], 96, 'watching', null],
  ['tmdb:movie:534780', 8340, ['netflix'], 130, null, 4],
  ['tmdb:movie:157336', 10140, ['netflix'], 160, null, 5],
  ['mal:16498', 25200, ['crunchyroll'], 230, 'completed', 4],
  ['tmdb:movie:129', 0, ['manual'], 300, 'completed', null],
];

// Where the sample viewer left off. Links go to each platform's home page (it's a demo).
const CONTINUE = [
  ['tmdb:tv:70523', 'S2:E5', 'netflix', 'https://www.netflix.com/', 26],
  ['mal:52991', 'Episode 19', 'crunchyroll', 'https://www.crunchyroll.com/', 30],
];

function state() {
  if (!globalThis.__kcDemo) {
    globalThis.__kcDemo = {
      library: HISTORY.map(([key, s, platforms, h, status, rating]) => ({
        item_key: key, total_seconds: s, sessions: Math.max(1, Math.round(s / 2700)), platforms,
        first_watched: hoursAgo(h + 48), last_watched: hoursAgo(h), updated_at: hoursAgo(h), status, rating, item: byKey[key],
      })),
      feedback: [{ item_key: 'tmdb:tv:1396', signal: 1 }, { item_key: 'tmdb:tv:136315', signal: -1 }],
      watchlist: [{ item_key: 'tmdb:tv:95396', added_at: hoursAgo(5), priority: true, item: byKey['tmdb:tv:95396'] }],
      unmatched: [
        { title: 'Morning routine vlog | day in my life', platform: 'youtube', seconds: 420 },
        { title: 'Inception (Hindi Dub) - Prime Video', platform: 'prime', seconds: 3300 },
      ],
      prefs: { languages: ['en', 'hi'], services: ['netflix', 'prime'], region: 'IN', exploration: 30, ai_provider: 'auto', saved: true },
      token: false,
    };
  }
  return globalThis.__kcDemo;
}

const withItems = (rows) => rows.map((r) => ({ ...r, item: r.item || byKey[r.item_key] })).filter((r) => r.item);
const profileOf = (s) => buildProfile({ library: s.library, feedback: withItems(s.feedback), watchlist: s.watchlist });

function libraryPayload(s) {
  return {
    library: [...s.library].sort((a, b) => new Date(b.last_watched) - new Date(a.last_watched)),
    feedback: s.feedback,
    watchlist: s.watchlist,
    unmatched: s.unmatched,
    continue: CONTINUE.filter(([key]) => s.library.some((l) => l.item_key === key && l.status !== 'completed'))
      .map(([key, subtitle, platform, url, h]) => ({ item_key: key, item: byKey[key], subtitle, platform, url, watched_at: hoursAgo(h) })),
  };
}

// Candidates the way the server builds them: item-CF links from what you liked, plus everything else.
function candidates(profile) {
  const weight = new Map(profile.positives.map((e) => [e.key, e.w]));
  const top = new Set(Object.entries(profile.pos.genres).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([g]) => g));
  return CATALOG.filter((c) => !profile.exclude.has(c.item_key)).map((c) => {
    const seeds = Object.keys(RELATED).filter((k) => weight.has(k) && RELATED[k].includes(c.item_key)).sort((a, b) => weight.get(b) - weight.get(a));
    const explore = profile.titles >= 5 && !c.genres.some((g) => top.has(g));
    return { ...c, because: seeds.map((k) => byKey[k].title), cf: seeds.reduce((n, k) => n + weight.get(k), 0), tags: explore ? ['explore'] : [] };
  });
}

const DEMO_AI = { provider: null, model: null, name: null, builtin: false, status: 'none', error: null };

function recommendPayload(s) {
  const profile = profileOf(s);
  const scored = scoreCandidates(profile, candidates(profile), { languages: s.prefs.languages });
  const home = composeHome(scored, profile, { exploration: s.prefs.exploration / 100 });
  return {
    engine: profile.titles ? 'hybrid' : 'starter',
    ai: DEMO_AI,
    profile: { stage: profile.stage, titles: profile.titles },
    taste_summary: tasteReport(profile).summary,
    insights: [],
    hero: home.hero,
    rows: home.rows,
    picks: home.picks.map(publicPick),
    region: s.prefs.region,
    availability: {},
    generated_at: hoursAgo(0.05),
  };
}

function discoverPayload(s, params) {
  const q = String(params.q || '').trim().slice(0, 300);
  const filters = sanitizeFilters(params);
  if (q) {
    const p = parseQuery(q);
    for (const k of ['kinds', 'genres', 'exclude', 'languages', 'moods', 'similar', 'themes']) filters[k] = [...new Set([...p[k], ...filters[k]])];
    for (const k of ['yearFrom', 'yearTo', 'maxRuntime', 'minRating']) filters[k] = filters[k] ?? p[k];
  }
  if (!hasFilters(filters)) return { filters: emptyFilters(), results: [] };
  const profile = profileOf(s);
  // "like X": X's neighbours lead, the way the server starts from X's recommendations
  const find = (x) => {
    const n = x.toLowerCase();
    return CATALOG.find((c) => c.title.toLowerCase() === n) || CATALOG.find((c) => c.title.toLowerCase().startsWith(n)) || CATALOG.find((c) => c.title.toLowerCase().includes(n));
  };
  const like = filters.similar.map(find).filter(Boolean);
  const cands = candidates(profile).map((c) => {
    if (!like.length) return c;
    const refs = like.filter((l) => RELATED[l.item_key]?.includes(c.item_key));
    return { ...c, because: refs.map((r) => r.title), cf: refs.length };
  });
  const results = scoreCandidates(profile, cands, { languages: [...new Set([...s.prefs.languages, ...filters.languages])], mood: filters.moods[0] || null })
    .map((c) => ({ c, fit: queryFit(c, filters) }))
    .filter((x) => x.fit > 0)
    .sort((a, b) => (0.55 * b.c.score + 0.45 * b.fit) - (0.55 * a.c.score + 0.45 * a.fit))
    .slice(0, 30)
    .map(({ c }) => publicPick(c));
  return { filters, parsed_by: q ? 'local' : null, results };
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

function tastePayload(s, tz) {
  const today = dayKey(new Date(), tz);
  const days = sampleDays(today);
  const total = days.reduce((n, [, x]) => n + x, 0);
  const weight = SAMPLE_HOURS.reduce((n, [, w]) => n + w, 0);
  const hours = SAMPLE_HOURS.map(([h, w]) => [h, Math.round((total * w) / weight)]);
  return {
    tz,
    taste: tasteReport(profileOf(s)),
    behaviour: buildInsights({ days, hours, library: s.library, today }),
    ai: null,
  };
}

function aiPayload() {
  return {
    active: 'auto',
    builtin: null,
    providers: Object.entries(PROVIDER_INFO).map(([id, info]) => ({ id, ...info, connection: null })),
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => new Date().toISOString();

function libraryAction(s, body) {
  const key = body.item_key;
  const item = byKey[key];
  const row = () => s.library.find((l) => l.item_key === key);
  const ensureRow = () => {
    if (!row() && item) s.library.unshift({ item_key: key, total_seconds: 0, sessions: 0, platforms: ['manual'], first_watched: now(), last_watched: now(), updated_at: now(), status: null, rating: null, item });
    return row();
  };
  switch (body.action) {
    case 'feedback':
      s.feedback = s.feedback.filter((f) => f.item_key !== key);
      if (body.signal) s.feedback.push({ item_key: key, signal: body.signal });
      return { ok: true };
    case 'add':
      ensureRow();
      if (body.loved) s.feedback = [...s.feedback.filter((f) => f.item_key !== key), { item_key: key, signal: 1 }];
      return { ok: true, item };
    case 'remove':
      s.library = s.library.filter((l) => l.item_key !== key);
      return { ok: true };
    case 'status': {
      const r = ensureRow();
      if (r) Object.assign(r, { status: body.status, updated_at: now() });
      if (body.status) s.watchlist = s.watchlist.filter((w) => w.item_key !== key);
      return { ok: true };
    }
    case 'rate': {
      const r = ensureRow();
      if (r) Object.assign(r, { rating: body.rating, updated_at: now() });
      return { ok: true };
    }
    case 'fix':
    case 'ignore':
      s.unmatched = s.unmatched.filter((u) => !(u.title === body.raw_title && u.platform === body.platform));
      if (body.action === 'fix' && item && !row()) {
        s.library.unshift({ item_key: key, total_seconds: 3300, sessions: 1, platforms: [body.platform], first_watched: now(), last_watched: now(), updated_at: now(), status: null, rating: null, item });
      }
      return { ok: true };
    case 'save':
      if (item && !s.watchlist.some((w) => w.item_key === key)) s.watchlist.unshift({ item_key: key, added_at: now(), priority: false, item });
      return { ok: true };
    case 'priority':
      s.watchlist = s.watchlist.map((w) => (w.item_key === key ? { ...w, priority: Boolean(body.priority) } : w));
      return { ok: true };
    case 'unsave':
      s.watchlist = s.watchlist.filter((w) => w.item_key !== key);
      return { ok: true };
    default:
      throw new Error('Unknown action');
  }
}

export async function demoApi(path, { method = 'GET', body } = {}) {
  await sleep(200);
  const s = state();
  const url = new URL(path, 'https://demo.local');
  const params = Object.fromEntries(url.searchParams);

  switch (url.pathname) {
    case '/api/library': return method === 'GET' ? libraryPayload(s) : libraryAction(s, body);
    case '/api/recommend': return recommendPayload(s);
    case '/api/discover': return discoverPayload(s, params);
    case '/api/taste': return tastePayload(s, validTimeZone(params.tz) ? params.tz : 'UTC');
    case '/api/prefs':
      if (method === 'PUT') s.prefs = { ...s.prefs, ...body, saved: true };
      return s.prefs;
    case '/api/ai':
      if (method !== 'GET') throw new Error('Connecting AI keys is off in the demo. Sign in to use your own.');
      return aiPayload();
    case '/api/token':
      if (method === 'POST') { s.token = true; return { token: 'kc_demo-only-this-token-does-not-work' }; }
      return { connected: s.token, created_at: null, last_used_at: null };
    case '/api/search': {
      const q = (params.q || '').toLowerCase();
      return { results: CATALOG.filter((i) => i.title.toLowerCase().includes(q)).slice(0, 12) };
    }
    case '/api/providers': return { demo: true, offers: [], link: null };
    default: throw new Error('Not available in the demo');
  }
}
