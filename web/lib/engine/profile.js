// Taste profile: turns what you watched, rated, liked, saved and dropped into
// weighted feature affinities (genres, themes, people, language, kind, decade).
// Pure functions, shared by the API, the demo and the tests.
import { normalizeGenres, usefulTheme, stageFor, languageName, personName, personRole } from './vocab.js';

const DAY = 864e5;
const MANUAL_MINUTES = 45; // a title you added by hand counts like one solid sitting
const GROUPS = ['genres', 'themes', 'people', 'language', 'kind', 'decade'];
const ROLE_WEIGHT = { d: 1, s: 0.8, a: 0.5 };

export function itemFeatures(item = {}) {
  const { genres, themes } = normalizeGenres(item.genres);
  const keywords = (item.keywords || []).map((k) => String(k).toLowerCase()).filter(usefulTheme);
  return {
    genres,
    themes: [...new Set([...themes, ...keywords])].slice(0, 24),
    people: (item.people || []).filter((p) => /^[das]:/.test(p)).slice(0, 10),
    language: item.language || (item.kind === 'anime' ? 'ja' : null),
    kind: item.kind || null,
    decade: item.year ? `${Math.floor(item.year / 10) * 10}s` : null,
  };
}

/** How strongly one history row says "I like this": time × recency × completion, ± ratings and likes. */
export function signalWeight(row, { liked = false, disliked = false, now = Date.now() } = {}) {
  const item = row.item || {};
  const manual = !row.total_seconds && (row.platforms || []).includes('manual');
  const minutes = manual ? MANUAL_MINUTES : (row.total_seconds || 0) / 60;
  const runtime = item.kind === 'movie' && item.runtime > 0 ? item.runtime : null;
  const completion = runtime && !manual ? minutes / runtime : null;
  const days = Math.max(0, (now - new Date(row.last_watched || now).getTime()) / DAY);
  const recency = 0.35 + 0.65 * Math.exp(-days / 90); // older taste fades but never vanishes

  let status = row.status || null;
  if (!status && completion != null) status = completion >= 0.85 ? 'completed' : completion < 0.25 && days > 14 ? 'dropped' : null;
  const rewatch = completion != null && completion >= 1.6;

  let w = Math.min(1.6, Math.log1p(minutes) / Math.log1p(120)) * recency;
  if (status === 'completed') w *= 1.25;
  if (rewatch) w *= 1.3;
  if (row.rating) w += (row.rating - 3) * 0.45;
  if (liked) w += 1.1;
  if (status === 'dropped') w = Math.min(w, 0) - 0.5;
  if (disliked) w = -1.2;
  return { w, minutes, completion, status, rewatch, recency, manual };
}

const add = (map, key, v) => { map[key] = (map[key] || 0) + v; };
const emptyGroups = () => Object.fromEntries(GROUPS.map((g) => [g, {}]));

export function buildProfile({ library = [], feedback = [], watchlist = [], now = Date.now() } = {}) {
  const liked = new Set(feedback.filter((f) => f.signal > 0).map((f) => f.item_key));
  const disliked = new Set(feedback.filter((f) => f.signal < 0).map((f) => f.item_key));
  const entries = [];
  const have = new Set();

  for (const row of library) {
    if (!row.item) continue;
    const s = signalWeight(row, { liked: liked.has(row.item_key), disliked: disliked.has(row.item_key), now });
    entries.push({ key: row.item_key, item: row.item, source: 'history', rating: row.rating || null, last: row.last_watched, ...s, f: itemFeatures(row.item) });
    have.add(row.item_key);
  }
  for (const fb of feedback) {
    if (have.has(fb.item_key) || !fb.item) continue;
    entries.push({ key: fb.item_key, item: fb.item, source: 'feedback', w: fb.signal > 0 ? 1.1 : -1.2, minutes: 0, last: fb.updated_at, f: itemFeatures(fb.item) });
    have.add(fb.item_key);
  }
  for (const wl of watchlist) {
    if (have.has(wl.item_key) || !wl.item) continue;
    entries.push({ key: wl.item_key, item: wl.item, source: 'watchlist', w: wl.priority ? 0.6 : 0.35, minutes: 0, last: wl.added_at, f: itemFeatures(wl.item) });
  }

  const pos = emptyGroups();
  const neg = emptyGroups();
  for (const e of entries) {
    if (!e.w) continue;
    const t = e.w > 0 ? pos : neg;
    const w = Math.abs(e.w);
    e.f.genres.forEach((g) => add(t.genres, g, w));
    e.f.themes.forEach((x) => add(t.themes, x, w));
    e.f.people.forEach((p) => add(t.people, p, w * (ROLE_WEIGHT[p[0]] || 0.5)));
    if (e.f.language) add(t.language, e.f.language, w);
    if (e.f.kind) add(t.kind, e.f.kind, w);
    if (e.f.decade) add(t.decade, e.f.decade, w);
  }

  // Affinity in [-1, 1], relative to your strongest positive in each group.
  const affinity = {};
  for (const g of GROUPS) {
    const keys = new Set([...Object.keys(pos[g]), ...Object.keys(neg[g])]);
    const net = {};
    for (const k of keys) net[k] = (pos[g][k] || 0) - 0.8 * (neg[g][k] || 0);
    const max = Math.max(0, ...Object.values(net));
    affinity[g] = {};
    for (const k of keys) affinity[g][k] = max ? Math.max(-1, Math.min(1, net[k] / max)) : net[k] < 0 ? -1 : 0;
  }

  const rated = entries.filter((e) => e.rating);
  const titles = entries.filter((e) => e.source !== 'watchlist' && e.w > 0).length;
  return {
    entries,
    positives: entries.filter((e) => e.w > 0).sort((a, b) => b.w - a.w),
    pos,
    neg,
    affinity,
    titles,
    stage: stageFor(titles),
    rated: rated.map((e) => ({ f: e.f, rating: e.rating })),
    meanRating: rated.length ? rated.reduce((n, e) => n + e.rating, 0) / rated.length : null,
    exclude: new Set([...library.map((l) => l.item_key), ...watchlist.map((w) => w.item_key), ...disliked]),
  };
}

/* ---------- the "My Taste" report ---------- */

const sum = (o) => Object.values(o).reduce((n, v) => n + v, 0);
const countWith = (entries, test) => entries.filter((e) => e.w > 0 && test(e.f)).length;
const pct = (x) => Math.round(x * 1000) / 10;

function shares(profile, group, test, n) {
  const total = sum(profile.pos[group]);
  if (!total) return [];
  return Object.entries(profile.pos[group])
    .map(([key, v]) => ({ key, share: v / total, titles: countWith(profile.entries, (f) => test(f, key)) }))
    .sort((a, b) => b.share - a.share)
    .slice(0, n);
}

const sureness = (titles) => (titles >= 5 ? 'high' : titles >= 2 ? 'medium' : 'low');
const COMMON = ['Drama', 'Comedy', 'Action', 'Sci-Fi', 'Thriller', 'Romance', 'Horror', 'Animation', 'Crime', 'Fantasy', 'Documentary', 'Mystery'];

function windowShares(entries, from, to) {
  const s = {};
  let n = 0;
  for (const e of entries) {
    if (e.w <= 0 || !e.last) continue;
    const t = new Date(e.last).getTime();
    if (t < from || t >= to) continue;
    n += 1;
    e.f.genres.forEach((g) => add(s, g, e.w));
  }
  const total = sum(s);
  return { n, shares: Object.fromEntries(Object.entries(s).map(([k, v]) => [k, total ? v / total : 0])) };
}

export function tasteReport(profile, { now = Date.now() } = {}) {
  const { entries, stage } = profile;
  const genres = shares(profile, 'genres', (f, k) => f.genres.includes(k), 12).map((g) => ({
    name: g.key,
    share: pct(g.share),
    titles: g.titles,
    level: g.share >= 0.2 ? 'Favourite' : g.share >= 0.1 ? 'Strong' : 'Occasional',
    confidence: sureness(g.titles),
  }));

  const least = Object.entries(profile.neg.genres)
    .filter(([g]) => (profile.affinity.genres[g] ?? 0) < 0)
    .sort((a, b) => b[1] - a[1]).slice(0, 4).map(([name]) => ({ name, why: 'You dropped or disliked titles like this' }));
  if (profile.titles >= 10) {
    for (const g of COMMON) {
      if (least.length >= 5) break;
      if (!profile.pos.genres[g] && !least.some((l) => l.name === g)) least.push({ name: g, why: 'You rarely watch it' });
    }
  }

  const themeMin = profile.titles >= 10 ? 2 : 1;
  const themes = shares(profile, 'themes', (f, k) => f.themes.includes(k), 30)
    .filter((t) => t.titles >= themeMin).slice(0, 10).map((t) => ({ name: t.key, titles: t.titles }));

  const people = shares(profile, 'people', (f, k) => f.people.includes(k), 60).filter((p) => p.titles >= 2);
  const byRole = (r) => people.filter((p) => p.key[0] === r).slice(0, 5).map((p) => ({ name: personName(p.key), role: personRole(p.key), titles: p.titles }));

  const languages = shares(profile, 'language', (f, k) => f.language === k, 8)
    .map((l) => ({ code: l.key, name: languageName(l.key), share: pct(l.share), titles: l.titles }));
  const kinds = ['movie', 'series', 'anime'].map((kind) => ({
    kind,
    share: pct((profile.pos.kind[kind] || 0) / (sum(profile.pos.kind) || 1)),
    titles: countWith(entries, (f) => f.kind === kind),
  }));
  const decades = shares(profile, 'decade', (f, k) => f.decade === k, 3).map((d) => ({ name: d.key, share: pct(d.share) }));

  const runtimes = (kind) => {
    const xs = entries.filter((e) => e.w > 0 && e.item.kind === kind && e.item.runtime > 0);
    if (!xs.length) return null;
    const total = xs.reduce((n, e) => n + e.w, 0);
    return Math.round(xs.reduce((n, e) => n + e.item.runtime * e.w, 0) / total);
  };
  const movieMin = runtimes('movie');
  const episodeMin = runtimes('series') || runtimes('anime');
  const duration = {
    movie: movieMin,
    episode: episodeMin,
    label: movieMin == null ? null : movieMin < 100 ? 'Shorter films (under 100 min)' : movieMin <= 130 ? 'Standard length (100–130 min)' : 'Long films (over 130 min)',
  };

  // Taste evolution: last 60 days vs everything before.
  const cut = now - 60 * DAY;
  const recent = windowShares(entries, cut, Infinity);
  const older = windowShares(entries, 0, cut);
  const evolution = { rising: [], fading: [], enough: recent.n >= 3 && older.n >= 3 };
  if (evolution.enough) {
    const all = new Set([...Object.keys(recent.shares), ...Object.keys(older.shares)]);
    for (const g of all) {
      const d = (recent.shares[g] || 0) - (older.shares[g] || 0);
      if (d >= 0.08) evolution.rising.push({ name: g, change: pct(d) });
      if (d <= -0.08) evolution.fading.push({ name: g, change: pct(-d) });
    }
    evolution.rising.sort((a, b) => b.change - a.change).splice(3);
    evolution.fading.sort((a, b) => b.change - a.change).splice(3);
  }

  const top = genres[0]?.name || null;
  const nonEnglish = languages.filter((l) => l.code !== 'en' && l.share >= 20).map((l) => l.name);
  const descriptors = [
    ...genres.slice(1, 4).map((g) => g.name),
    ...themes.slice(0, 3).map((t) => t.name),
    ...nonEnglish.slice(0, 1),
    ...byRole('d').slice(0, 1).map((p) => p.name),
  ].filter((v, i, a) => v && a.indexOf(v) === i).slice(0, 8);

  return {
    stage,
    top_genre: stage.level >= 1 ? top : null,
    provisional_top: top,
    descriptors,
    summary: summarize({ genres, languages: nonEnglish, themes, kinds, stage }),
    genres,
    least,
    themes,
    directors: byRole('d'),
    actors: byRole('a'),
    studios: byRole('s'),
    languages,
    kinds,
    decades,
    duration,
    evolution,
  };
}

function summarize({ genres, languages, themes, kinds, stage }) {
  if (!genres.length) return null;
  const top = genres.slice(0, 2).map((g) => g.name).join(' and ');
  const mainKind = [...kinds].sort((a, b) => b.share - a.share)[0];
  const kindWord = { movie: 'films', series: 'series', anime: 'anime' }[mainKind.kind];
  let s = `Mostly ${top}${mainKind.share >= 50 ? `, and mostly ${kindWord}` : ''}`;
  if (languages.length) s += `, often in ${languages.join(' and ')}`;
  if (themes.length) s += `, with a pull towards ${themes.slice(0, 2).map((t) => t.name).join(' and ')}`;
  s += '.';
  if (stage.level <= 1) s += ' Early read: it sharpens as you watch more.';
  return s;
}
