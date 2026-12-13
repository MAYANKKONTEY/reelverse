// Discover: filters and plain-language requests ("korean thriller under 2 hours",
// "like Dark but funnier"), ranked by your taste profile.
import { admin, requireUser, json, dbError } from '@/lib/db';
import { tmdbDiscover, tmdbKeywordIds, tmdbRecommendations, searchTmdb } from '@/lib/tmdb';
import { discoverAnime, searchAnime, animeRecommendations } from '@/lib/jikan';
import { similarity as titleSimilarity } from '@/lib/normalize';
import { allow } from '@/lib/ratelimit';
import { loadUserData } from '@/lib/engine/recommend';
import { buildProfile } from '@/lib/engine/profile';
import { scoreCandidates, publicPick } from '@/lib/engine/score';
import { parseQuery, sanitizeFilters, hasFilters, queryFit, emptyFilters } from '@/lib/engine/query';
import { TMDB_GENRE_IDS, MAL_GENRE_IDS, moodById } from '@/lib/engine/vocab';
import { enrich, mergeMeta } from '@/lib/engine/sources';
import { resolveAi, aiParseQuery } from '@/lib/ai/tasks';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const settled = async (p) => { try { return await p; } catch (err) { console.error('[discover]', err.message); return []; } };
const union = (a, b) => [...new Set([...a, ...b])];

function merge(base, extra) {
  const f = { ...base };
  for (const k of ['kinds', 'genres', 'exclude', 'languages', 'moods', 'similar', 'themes']) f[k] = union(base[k], extra[k]);
  for (const k of ['yearFrom', 'yearTo', 'maxRuntime', 'minRating']) f[k] = extra[k] ?? base[k];
  f.genres = f.genres.filter((g) => !f.exclude.includes(g));
  return f;
}

async function bestMatch(title) {
  const [t, a] = await Promise.all([settled(searchTmdb(title)), settled(searchAnime(title))]);
  const score = (c) => Math.max(...(c._altTitles?.length ? c._altTitles : [c.title]).map((x) => titleSimilarity(title, x)));
  return [...t.slice(0, 5), ...a.slice(0, 3)].map((c) => ({ c, s: score(c) })).sort((x, y) => y.s - x.s)[0]?.c || null;
}

async function candidatesFor(f, q) {
  const out = [];
  const tag = (items, extra = {}) => items.forEach((i) => out.push({ ...i, because: [], tags: [], ...extra }));

  // "like X": start from that title's neighbours
  for (const title of f.similar.slice(0, 2)) {
    const seed = await bestMatch(title);
    if (!seed) continue;
    const recs = seed.source === 'mal' ? await settled(animeRecommendations(seed.source_id))
      : await settled(tmdbRecommendations(seed.kind === 'movie' ? 'movie' : 'tv', seed.source_id));
    tag(recs, { because: [seed.title], cf: 1 });
  }

  const kinds = f.kinds.length ? f.kinds : ['movie', 'series', 'anime'];
  const moods = f.moods.map(moodById).filter(Boolean);
  const keywordIds = f.themes.length ? (await Promise.all(f.themes.slice(0, 2).map((t) => settled(tmdbKeywordIds(t))))).flat() : [];
  const jobs = [];
  for (const type of ['movie', 'tv']) {
    if (!kinds.includes(type === 'movie' ? 'movie' : 'series')) continue;
    const ids = (gs) => gs.map((g) => TMDB_GENRE_IDS[type][g]).filter(Boolean);
    const genres = f.genres.length ? ids(f.genres).slice(0, 2).join(',') : ids(moods.flatMap((m) => m.genres)).join('|');
    const without = ids([...f.exclude, ...moods.flatMap((m) => m.avoid || [])]).join(',');
    const base = {
      genres: genres || undefined,
      without: without || undefined,
      language: f.languages.join('|') || undefined,
      minRating: f.minRating || undefined,
      maxRuntime: type === 'movie' ? f.maxRuntime || moods.find((m) => m.maxRuntime)?.maxRuntime : undefined,
      yearFrom: f.yearFrom, yearTo: f.yearTo,
      minVotes: f.languages.some((l) => l !== 'en') ? 30 : 150,
      sort: f.minRating ? 'vote_average.desc' : 'popularity.desc',
    };
    if (keywordIds.length) jobs.push(settled(tmdbDiscover(type, { ...base, keywords: keywordIds.join('|') })));
    if (!f.similar.length || f.genres.length) jobs.push(settled(tmdbDiscover(type, base)));
  }
  const animeOk = kinds.includes('anime') && (!f.languages.length || f.languages.includes('ja'));
  if (animeOk) {
    const g = (f.genres.length ? f.genres : moods.flatMap((m) => m.genres)).map((x) => MAL_GENRE_IDS[x]).filter(Boolean);
    const ex = f.exclude.map((x) => MAL_GENRE_IDS[x]).filter(Boolean);
    jobs.push(settled(discoverAnime({ genres: g.slice(0, f.genres.length ? 2 : 1).join(',') || undefined, exclude: ex.join(',') || undefined, minScore: f.minRating || 7, yearFrom: f.yearFrom, yearTo: f.yearTo, orderBy: f.minRating ? 'score' : 'members' })));
  }
  (await Promise.all(jobs)).forEach((items) => tag(items));

  // Nothing structured in the request: treat it as a title search.
  if (!out.length && q) {
    const [t, a] = await Promise.all([settled(searchTmdb(q)), settled(searchAnime(q))]);
    tag([...t.slice(0, 12), ...a.slice(0, 6)]);
  }

  const byKey = new Map();
  for (const c of out) {
    const prev = byKey.get(c.item_key);
    if (!prev) byKey.set(c.item_key, c);
    else { mergeMeta(prev, c); prev.because = union(prev.because, c.because); prev.cf = Math.max(prev.cf || 0, c.cf || 0); }
  }
  return [...byKey.values()];
}

export async function GET(req) {
  const user = await requireUser(req);
  if (!user) return json({ error: 'Sign in first' }, 401);
  if (!allow(`discover:${user.id}`, 60, 600e3)) return json({ error: 'Too many searches. Wait a few minutes.' }, 429);
  const params = Object.fromEntries(new URL(req.url).searchParams);
  const q = String(params.q || '').trim().slice(0, 300);
  const db = admin();

  let data;
  try {
    data = await loadUserData(db, user.id);
  } catch (err) {
    return json({ error: dbError(err) }, 500);
  }

  let filters = sanitizeFilters(params);
  let parsedBy = null;
  if (q) {
    const ai = await resolveAi(db, user.id, data.prefs);
    const fromAi = await aiParseQuery(ai, user.id, q);
    const parsed = fromAi && hasFilters(fromAi) ? fromAi : parseQuery(q);
    parsedBy = fromAi && hasFilters(fromAi) ? 'ai' : 'local';
    filters = merge(parsed, filters);
  }
  if (!hasFilters(filters) && !q) return json({ filters: emptyFilters(), results: [] });

  try {
    const profile = buildProfile(data);
    const cands = (await candidatesFor(filters, q)).filter((c) => !profile.exclude.has(c.item_key));
    const ctx = { languages: union(data.prefs.languages, filters.languages), mood: filters.moods[0] || null };
    const rough = scoreCandidates(profile, cands, ctx);
    const byKey = new Map(cands.map((c) => [c.item_key, c]));
    await enrich(db, rough.slice(0, 24).map((c) => byKey.get(c.item_key)), { limit: 20, malLimit: 2 });

    const ranked = scoreCandidates(profile, cands, ctx)
      .map((c) => {
        const fit = hasFilters(filters) ? queryFit(c, filters) : 0.6;
        return { c, fit, s: 0.55 * c.score + 0.45 * fit };
      })
      .filter((x) => x.fit > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 30)
      .map(({ c }) => publicPick(c));
    return json({ filters, parsed_by: parsedBy, results: ranked });
  } catch (err) {
    console.error('[discover]', err);
    return json({ error: 'Discover is unavailable right now. Try again in a minute.' }, 502);
  }
}
