// Hybrid ranking. Each candidate gets up to five signals in [0, 1]:
//   content  – how well its genres, themes, people, language, kind and era fit your profile
//   itemcf   – how many of your titles list it as similar (TMDB / MyAnimeList recommendations)
//   usercf   – what viewers who share titles with you also watched (aggregate, 3+ viewers)
//   quality  – rating, shrunk towards the average when few people voted
//   context  – your languages, your streaming services, the mood you picked
// Missing signals are left out (weights renormalize), never guessed.
import { itemFeatures } from './profile.js';
import { languageName, personName, moodById } from './vocab.js';

const WEIGHTS = { content: 0.38, itemcf: 0.24, usercf: 0.12, quality: 0.12, context: 0.14 };
const GROUP_WEIGHTS = { genres: 0.42, themes: 0.16, people: 0.14, language: 0.12, kind: 0.1, decade: 0.06 };
const SPARSE = new Set(['themes', 'people']); // no match there = no information, not a bad sign

const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const mean = (xs) => (xs.length ? xs.reduce((n, x) => n + x, 0) / xs.length : 0);
const topMean = (xs, n) => mean([...xs].sort((a, b) => b - a).slice(0, n));

export function contentScore(profile, f) {
  const A = profile.affinity;
  const raw = {
    genres: f.genres.length ? 0.6 * Math.max(...f.genres.map((g) => A.genres[g] ?? 0)) + 0.4 * mean(f.genres.map((g) => A.genres[g] ?? 0)) : null,
    themes: f.themes.length ? topMean(f.themes.map((t) => A.themes[t] ?? 0), 3) : null,
    people: f.people.length ? topMean(f.people.map((p) => A.people[p] ?? 0), 2) : null,
    language: f.language ? A.language[f.language] ?? 0 : null,
    kind: f.kind ? A.kind[f.kind] ?? 0 : null,
    decade: f.decade ? A.decade[f.decade] ?? 0 : null,
  };
  let s = 0;
  let w = 0;
  const parts = {};
  for (const [g, v] of Object.entries(raw)) {
    if (v == null || !Object.keys(A[g]).length) continue;
    if (SPARSE.has(g) && v === 0) continue;
    parts[g] = v;
    s += GROUP_WEIGHTS[g] * (0.5 + 0.5 * v);
    w += GROUP_WEIGHTS[g];
  }
  return { value: w ? s / w : null, parts };
}

/** Rating shrunk towards a prior, so a 9.0 from 12 votes doesn't beat an 8.4 from 20,000. */
export function qualityScore(c) {
  if (!c.rating) return null;
  const mal = c.source === 'mal';
  const prior = mal ? 7.0 : 6.8;
  const m = mal ? 3000 : 250;
  const v = c.vote_count ?? (mal ? 3000 : 250);
  const bayes = (v * c.rating + m * prior) / (v + m);
  return clamp((bayes - 5.5) / 3);
}

/** Weighted overlap of two titles' features, 0..1 (used for diversity and rating prediction). */
export function similarity(a, b) {
  const j = (x, y) => {
    if (!x.length || !y.length) return 0;
    const sx = new Set(x);
    const inter = y.filter((v) => sx.has(v)).length;
    return inter / (x.length + y.length - inter);
  };
  return 0.5 * j(a.genres, b.genres) + 0.2 * j(a.themes, b.themes) + 0.12 * j(a.people, b.people)
    + 0.1 * (a.language && a.language === b.language ? 1 : 0) + 0.08 * (a.kind === b.kind ? 1 : 0);
}

/** Item-based rating prediction (1–5 stars) from titles you rated. Null when there isn't enough to go on. */
export function predictRating(profile, f) {
  if (profile.rated.length < 3) return null;
  let num = 0;
  let den = 0;
  for (const r of profile.rated) {
    const sim = similarity(f, r.f);
    if (sim < 0.25) continue; // sharing only a language or a format says little
    num += sim * sim * (r.rating - profile.meanRating);
    den += sim * sim;
  }
  if (den < 0.15) return null;
  return Math.round(clamp(profile.meanRating + num / den, 1, 5) * 2) / 2;
}

/* ---------- calibration: how often each match band actually worked out for you ---------- */

export const band = (match) => (match >= 80 ? 'high' : match >= 60 ? 'mid' : 'low');

/**
 * seen: [{ item_key, shown, first_shown, last_match }] (picks we showed you)
 * Hit  = you liked it, saved it, or watched it after we showed it.
 * Miss = you said "not for me", or it was shown 4+ times and you passed.
 */
export function calibrate(seen = [], { feedback = [], watchlist = [], library = [] } = {}) {
  const fb = new Map(feedback.map((f) => [f.item_key, f.signal]));
  const saved = new Set(watchlist.map((w) => w.item_key));
  const watched = new Map(library.map((l) => [l.item_key, l.first_watched]));
  const out = { high: { hits: 0, misses: 0 }, mid: { hits: 0, misses: 0 }, low: { hits: 0, misses: 0 } };
  for (const s of seen) {
    if (s.last_match == null) continue;
    const b = out[band(s.last_match)];
    const w = watched.get(s.item_key);
    const hit = fb.get(s.item_key) === 1 || saved.has(s.item_key) || (w && s.first_shown && new Date(w) >= new Date(s.first_shown));
    if (hit) b.hits += 1;
    else if (fb.get(s.item_key) === -1 || s.shown >= 4) b.misses += 1;
  }
  for (const b of Object.values(out)) {
    b.n = b.hits + b.misses;
    b.rate = (b.hits + 1) / (b.n + 2); // Laplace-smoothed hit rate
  }
  return out;
}

function confidenceLabel({ stageLevel, evidence, bandRate }) {
  let s = [0, 0.5, 1, 1.5, 2][stageLevel] ?? 0;
  s += Math.min(2, evidence) * 0.6;
  if (bandRate != null) s += (bandRate - 0.5) * 2;
  return s >= 2.6 ? 'high' : s >= 1.4 ? 'medium' : 'low';
}

/* ---------- explanations ---------- */

const list = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}` : xs[0]);

export function explain(c, profile, signals, ctx = {}) {
  const out = [];
  const A = profile.affinity;
  const f = c.f;
  if (c.because?.length) out.push({ k: 'because', s: signals.itemcf ?? 0.5, text: `Because you watched ${list(c.because.slice(0, 2))}` });
  const person = f.people.map((p) => [p, A.people[p] ?? 0]).filter(([, v]) => v >= 0.5).sort((a, b) => b[1] - a[1])[0];
  if (person) {
    const [p] = person;
    const text = p[0] === 'd' ? `From ${personName(p)}, whose work you watch` : p[0] === 's' ? `From studio ${personName(p)}, behind titles you watched` : `With ${personName(p)}, from titles you watched`;
    out.push({ k: 'people', s: person[1], text });
  }
  const genres = f.genres.filter((g) => (A.genres[g] ?? 0) >= 0.55).sort((a, b) => A.genres[b] - A.genres[a]).slice(0, 2);
  if (genres.length) out.push({ k: 'genres', s: A.genres[genres[0]] * 0.8, text: `Fits your taste for ${list(genres)}` });
  const themes = f.themes.filter((t) => (A.themes[t] ?? 0) >= 0.4).slice(0, 2);
  if (themes.length) out.push({ k: 'themes', s: 0.55, text: `Themes you come back to: ${themes.join(', ')}` });
  if (f.language && f.language !== 'en' && ((A.language[f.language] ?? 0) >= 0.4 || ctx.languages?.includes(f.language))) {
    out.push({ k: 'language', s: 0.5, text: `In ${languageName(f.language)}, one of your languages` });
  }
  if (signals.usercf >= 0.3) out.push({ k: 'usercf', s: signals.usercf, text: 'Viewers with similar taste watch this' });
  if (c.mine) out.push({ k: 'service', s: 0.45, text: `On your ${c.mine}` });
  if (c.tags.includes('gem')) out.push({ k: 'gem', s: 0.4, text: 'Highly rated, less known' });
  if (c.tags.includes('explore')) out.push({ k: 'explore', s: 0.6, text: `Something new: ${f.genres[0] || 'a genre'} is outside your usual` });
  if (c.tags.includes('trending')) out.push({ k: 'trending', s: 0.2, text: 'Trending this week' });
  if (!out.length) out.push({ k: 'quality', s: 0.1, text: c.rating ? `Well rated (${c.rating}/10)` : 'A different pick, to keep things varied' });
  return out.sort((a, b) => b.s - a.s).slice(0, 3).map((r) => r.text);
}

/* ---------- scoring ---------- */

/**
 * candidates: items plus { cf, because[], co, co_users, tags[], mine?, onServices? }
 * ctx: { languages[], mood, seenCount: Map, calibration, exploration (0..1) }
 */
export function scoreCandidates(profile, candidates, ctx = {}) {
  const maxCf = Math.max(0, ...candidates.map((c) => c.cf || 0));
  const maxCo = Math.max(0, ...candidates.map((c) => c.co || 0));
  const mood = ctx.mood ? moodById(ctx.mood) : null;
  const langs = ctx.languages || [];

  return candidates.map((raw) => {
    const c = { tags: [], because: [], ...raw };
    c.f = itemFeatures(c);
    const signals = {};
    const content = contentScore(profile, c.f);
    if (content.value != null) signals.content = content.value;
    if (maxCf) signals.itemcf = (c.cf || 0) / maxCf;
    if (maxCo) signals.usercf = (c.co || 0) / maxCo;
    const q = qualityScore(c);
    if (q != null) signals.quality = q;

    const ctxParts = [];
    if (langs.length && c.f.language) ctxParts.push(langs.includes(c.f.language) ? 1 : 0.15);
    if (c.onServices != null) ctxParts.push(c.onServices ? 1 : 0.25);
    if (mood) {
      const hit = c.f.genres.filter((g) => mood.genres.includes(g)).length;
      const avoid = c.f.genres.some((g) => mood.avoid?.includes(g));
      const theme = c.f.themes.some((t) => mood.themes?.includes(t));
      ctxParts.push(avoid ? 0 : clamp(hit / 2 + (theme ? 0.3 : 0)));
    }
    if (ctxParts.length) signals.context = mean(ctxParts);

    let s = 0;
    let w = 0;
    for (const [k, v] of Object.entries(signals)) { s += WEIGHTS[k] * v; w += WEIGHTS[k]; }
    let score = w ? s / w : 0;

    const shown = ctx.seenCount?.get(c.item_key) || 0;
    if (shown >= 3) score *= 0.85 ** (shown - 2); // you've passed on it a few times: rotate it out

    // Exploration and hidden gems
    const genreFit = content.parts.genres ?? 0;
    if (c.tags.includes('explore') || (genreFit <= 0.15 && (signals.quality ?? 0) >= 0.7 && profile.titles >= 5)) {
      if (!c.tags.includes('explore')) c.tags.push('explore');
    }
    if ((signals.quality ?? 0) >= 0.72 && (c.vote_count == null || c.vote_count < (c.source === 'mal' ? 60000 : 3000)) && genreFit > 0.2) {
      if (!c.tags.includes('gem')) c.tags.push('gem');
    }

    const match = Math.round(clamp(score) ** 0.75 * 100);
    const evidence = [(signals.itemcf ?? 0) >= 0.35, (signals.content ?? 0) >= 0.7, (signals.usercf ?? 0) >= 0.3, c.because.length >= 2].filter(Boolean).length;
    const cal = ctx.calibration?.[band(match)];
    c.score = score;
    c.signals = signals;
    c.match = Math.max(1, Math.min(99, match));
    c.confidence = confidenceLabel({ stageLevel: profile.stage.level, evidence, bandRate: cal && cal.n >= 5 ? cal.rate : null });
    c.predicted = predictRating(profile, c.f);
    c.reasons = explain(c, profile, signals, { languages: langs });
    c.reason = c.reasons[0];
    return c;
  }).sort((a, b) => b.score - a.score);
}

/** Maximal marginal relevance: keep the best picks, but don't show five near-identical ones in a row. */
export function diversify(ranked, n, lambda = 0.75) {
  const pool = [...ranked];
  const out = [];
  while (out.length < n && pool.length) {
    let best = 0;
    let bestV = -Infinity;
    for (let i = 0; i < Math.min(pool.length, 80); i++) {
      const c = pool[i];
      const sim = out.length ? Math.max(...out.map((o) => similarity(c.f, o.f))) : 0;
      const v = lambda * c.score - (1 - lambda) * sim;
      if (v > bestV) { bestV = v; best = i; }
    }
    out.push(pool.splice(best, 1)[0]);
  }
  return out;
}

/**
 * The home page: one "next best watch", then rows.
 * exploration 0..1 sets how many slots go to titles outside your usual genres.
 */
export function composeHome(scored, profile, { exploration = 0.3, size = 24 } = {}) {
  const familiar = scored.filter((c) => !c.tags.includes('explore'));
  const explore = scored.filter((c) => c.tags.includes('explore'));
  const lambda = 0.82 - 0.25 * exploration;
  const top = diversify(familiar, size, lambda);
  const slots = Math.round(size * (0.05 + 0.25 * exploration));
  explore.slice(0, slots).forEach((c, i) => top.splice(Math.min(top.length, 4 + i * 5), 0, c));

  const hero = top.find((c) => c.confidence !== 'low') || top[0] || null;
  const used = new Set(hero ? [hero.item_key] : []);
  const rows = [];

  const seeds = profile.positives.filter((e) => e.source !== 'watchlist').slice(0, 6);
  for (const seed of seeds) {
    if (rows.length >= 3) break;
    const picks = scored.filter((c) => c.because.includes(seed.item.title) && c.item_key !== hero?.item_key).slice(0, 12);
    if (picks.length >= 4) rows.push({ id: `because:${seed.key}`, type: 'because', title: `Because you watched ${seed.item.title}`, seed: seed.key, keys: picks.map((c) => c.item_key) });
  }
  const topKeys = top.filter((c) => !used.has(c.item_key)).map((c) => c.item_key);
  rows.unshift({ id: 'top', type: 'top', title: 'Top picks for you', keys: topKeys });

  const gems = scored.filter((c) => c.tags.includes('gem') && c.item_key !== hero?.item_key).slice(0, 12);
  if (gems.length >= 3) rows.push({ id: 'gems', type: 'gems', title: 'Hidden gems', keys: gems.map((c) => c.item_key) });
  if (explore.length >= 3) rows.push({ id: 'explore', type: 'explore', title: 'Something new for you', keys: explore.slice(0, 12).map((c) => c.item_key) });
  const trending = scored.filter((c) => c.tags.includes('trending') && (c.signals.content ?? 0) >= 0.45).slice(0, 12);
  if (trending.length >= 3) rows.push({ id: 'trending', type: 'trending', title: 'Trending, picked for you', keys: trending.map((c) => c.item_key) });

  const keys = new Set([hero?.item_key, ...rows.flatMap((r) => r.keys)].filter(Boolean));
  return { hero: hero?.item_key || null, rows, picks: scored.filter((c) => keys.has(c.item_key)) };
}

// What the client needs (drops scoring internals)
export const publicPick = (p) => ({
  item_key: p.item_key, source: p.source, source_id: p.source_id, kind: p.kind, title: p.title, year: p.year,
  poster: p.poster, backdrop: p.backdrop ?? null, genres: p.genres, overview: p.overview, rating: p.rating,
  language: p.language ?? null, runtime: p.runtime ?? null, url: p.url,
  reason: p.reason, reasons: p.reasons, match: p.match, confidence: p.confidence, predicted: p.predicted ?? null,
  tags: p.tags, because: p.because?.slice(0, 3), ai: Boolean(p.ai),
});
