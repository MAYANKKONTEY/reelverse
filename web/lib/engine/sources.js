// Where candidates come from, and the metadata the profile needs.
//   item-CF   TMDB / MyAnimeList "recommendations" of your strongest titles
//   user-CF   co_watched(): titles other viewers (3+) who share yours also watched
//   content   TMDB discover / Jikan search in your genres and languages
//   explore   well-rated titles in genres you haven't tried
//   trending  this week's trending titles (also the cold-start pool)
import { tmdbRecommendations, tmdbTrending, tmdbDiscover, tmdbDetails } from '../tmdb.js';
import { animeRecommendations, topAiringAnime, animeById, discoverAnime } from '../jikan.js';
import { toItemRow } from '../db.js';
import { parseItemKey } from '../items.js';
import { pool } from '../providers.js';
import { TMDB_GENRE_IDS, MAL_GENRE_IDS } from './vocab.js';

const RICH = ['genres', 'keywords', 'people', 'runtime', 'language', 'backdrop', 'overview', 'rating', 'vote_count', 'popularity', 'year', 'poster', 'title', 'url', 'meta_at'];
const empty = (v) => v == null || (Array.isArray(v) && !v.length) || v === '';

/** Copies metadata from `rich` into `target` where the target has none. */
export function mergeMeta(target, rich) {
  for (const k of RICH) if (!empty(rich?.[k]) && (empty(target[k]) || k === 'meta_at')) target[k] = rich[k];
  return target;
}

/**
 * Makes sure titles have keywords, people and runtime: from the items table if
 * we fetched them before, else from TMDB / MyAnimeList (then saved for everyone).
 * Mutates the given objects; returns how many were fetched.
 */
export async function enrich(db, items, { limit = 24, malLimit = 3 } = {}) {
  const need = items.filter((i) => i?.item_key && !i.meta_at && parseItemKey(i.item_key));
  if (!need.length) return 0;
  const keys = [...new Set(need.map((i) => i.item_key))];
  const { data: stored } = await db.from('items').select('*').in('item_key', keys).not('meta_at', 'is', null);
  const byKey = new Map((stored || []).map((r) => [r.item_key, r]));

  const missing = keys.filter((k) => !byKey.has(k));
  const tmdbKeys = missing.filter((k) => k.startsWith('tmdb:')).slice(0, limit);
  const malKeys = missing.filter((k) => k.startsWith('mal:')).slice(0, malLimit);
  const fetchOne = async (key) => {
    const k = parseItemKey(key);
    try {
      return k.source === 'mal' ? await animeById(k.id) : await tmdbDetails(k.type, k.id);
    } catch (err) {
      console.error('[enrich]', key, err.message);
      return null;
    }
  };
  const fetched = [...(await pool(tmdbKeys, 6, fetchOne)), ...(await pool(malKeys, 1, fetchOne))].filter((i) => i?.item_key);
  if (fetched.length) {
    const { error } = await db.from('items').upsert(fetched.map(toItemRow));
    if (error) console.error('[enrich] save', error.message);
  }
  for (const f of fetched) byKey.set(f.item_key, f);
  for (const i of need) if (byKey.has(i.item_key)) mergeMeta(i, byKey.get(i.item_key));
  return fetched.length;
}

const settled = async (p) => { try { return await p; } catch (err) { console.error('[sources]', err.message); return []; } };
const topKeys = (obj, n, min = 0) => Object.entries(obj).filter(([, v]) => v > min).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);
const dayOfYear = () => Math.floor(Date.now() / 864e5);

export async function gatherCandidates({ db, userId, profile, prefs = {}, exclude = new Set() }) {
  const cands = new Map();
  const add = (item, { cf = 0, because = null, tag = null, co = 0, users = 0 } = {}) => {
    if (!item?.item_key || exclude.has(item.item_key)) return;
    let c = cands.get(item.item_key);
    if (!c) {
      c = { ...item, cf: 0, co: 0, because: [], tags: [] };
      cands.set(item.item_key, c);
    } else mergeMeta(c, item);
    c.cf += cf;
    if (co) { c.co = co; c.co_users = users; }
    if (because && !c.because.includes(because)) c.because.push(because);
    if (tag && !c.tags.includes(tag)) c.tags.push(tag);
  };

  const seeds = profile.positives.filter((e) => e.item?.item_key);
  const maxW = seeds[0]?.w || 1;
  const tmdbSeeds = seeds.filter((s) => s.item.source === 'tmdb').slice(0, 8);
  const malSeeds = seeds.filter((s) => s.item.source === 'mal').slice(0, 3);
  const A = profile.affinity;
  const topGenres = topKeys(A.genres, 3, 0.4);
  const animeFan = (A.kind.anime ?? 0) >= 0.3;
  const languages = [...new Set([...(prefs.languages || []), ...topKeys(A.language, 2, 0.4)])].filter((l) => l !== 'en' && l !== 'ja').slice(0, 2);

  // 1. item-CF from your strongest titles
  const tmdbJobs = tmdbSeeds.map((s) => {
    const [, type, id] = s.item.item_key.split(':');
    return settled(tmdbRecommendations(type, id)).then((recs) => recs.forEach((item, rank) => add(item, { cf: (s.w / maxW) * (1 - rank / 30), because: s.item.title })));
  });

  // 2. content: discover in your top genres (movies and series) and your languages
  const ids = (type) => topGenres.map((g) => TMDB_GENRE_IDS[type][g]).filter(Boolean);
  const discoverJobs = [];
  for (const type of ['movie', 'tv']) {
    if (ids(type).length) {
      discoverJobs.push(settled(tmdbDiscover(type, { genres: ids(type).slice(0, 2).join('|'), sort: 'vote_average.desc', minVotes: type === 'movie' ? 800 : 300 })));
    }
    for (const language of languages) {
      discoverJobs.push(settled(tmdbDiscover(type, { language, genres: ids(type).join('|') || undefined, sort: 'popularity.desc', minVotes: 30 })));
    }
  }
  if (!seeds.length) for (const language of (prefs.languages || []).slice(0, 2)) {
    if (language !== 'en' && !languages.includes(language)) discoverJobs.push(settled(tmdbDiscover('movie', { language, sort: 'popularity.desc' })));
  }

  // 3. explore: two well-rated genres you haven't watched (rotates daily)
  const fresh = ['Documentary', 'Mystery', 'Western', 'History', 'War', 'Music', 'Crime', 'Fantasy', 'Romance', 'Comedy', 'Sci-Fi', 'Animation', 'Thriller', 'Family']
    .filter((g) => A.genres[g] == null);
  const exploreGenres = seeds.length >= 3 ? [0, 1].map((i) => fresh[(dayOfYear() + i * 5) % Math.max(1, fresh.length)]).filter(Boolean) : [];
  const exploreJobs = [...new Set(exploreGenres)].map((g) => settled(tmdbDiscover('movie', { genres: TMDB_GENRE_IDS.movie[g], sort: 'vote_average.desc', minVotes: 2500 })));

  const [, discovered, explored, trending] = await Promise.all([
    Promise.all(tmdbJobs),
    Promise.all(discoverJobs),
    Promise.all(exploreJobs),
    settled(tmdbTrending()),
  ]);
  discovered.flat().forEach((item) => add(item));
  explored.flat().slice(0, 30).forEach((item) => add(item, { tag: 'explore' }));
  trending.filter((i) => !i._anime || animeFan).forEach((item) => add(item, { tag: 'trending' }));

  // 4. MyAnimeList (one call at a time: Jikan's rate limit)
  for (const s of malSeeds) {
    const recs = await settled(animeRecommendations(s.item.source_id));
    recs.forEach((item, rank) => add(item, { cf: (s.w / maxW) * (1 - rank / 30), because: s.item.title }));
  }
  if (animeFan || !seeds.length) {
    const malGenre = topGenres.map((g) => MAL_GENRE_IDS[g]).find(Boolean);
    if (malGenre) (await settled(discoverAnime({ genres: malGenre, minScore: 7.5, orderBy: 'score' }))).forEach((item) => add(item));
    (await settled(topAiringAnime())).forEach((item) => add(item, { tag: 'trending' }));
  }

  // 5. user-CF: aggregate co-watching, only titles 3+ other viewers share (never who)
  if (db && userId && seeds.length) {
    const { data: co, error } = await db.rpc('co_watched', { p_user: userId, p_seeds: seeds.slice(0, 20).map((s) => s.key), p_min_users: 3, p_limit: 60 });
    if (error) console.error('[co_watched]', error.message);
    const rows = (co || []).filter((r) => !exclude.has(r.item_key));
    if (rows.length) {
      const { data: items } = await db.from('items').select('*').in('item_key', rows.map((r) => r.item_key));
      const byKey = new Map((items || []).map((i) => [i.item_key, i]));
      for (const r of rows) if (byKey.has(r.item_key)) add(byKey.get(r.item_key), { co: Number(r.score) || r.users, users: r.users });
    }
  }

  return [...cands.values()];
}
