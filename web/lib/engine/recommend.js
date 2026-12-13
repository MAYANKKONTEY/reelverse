// The full pipeline behind the Home page:
// history → enrich → taste profile → candidates → score → (AI re-rank) → rows.
import { buildProfile, tasteReport } from './profile.js';
import { scoreCandidates, composeHome, calibrate, publicPick } from './score.js';
import { gatherCandidates, enrich } from './sources.js';
import { resolveAi, recordAi, aiStatus, aiRerank, blendAi } from '../ai/tasks.js';
import { lookupMany } from '../providers.js';
import { servicesFor } from '../services.js';

export const CACHE_MS = 12 * 3600e3;
const SHORTLIST = 45;
const AI_SHORTLIST = 30;

export const DEFAULT_PREFS = { languages: [], services: [], region: 'US', exploration: 30, ai_provider: 'auto' };

/** Everything the engine reads about one user, in one round trip. */
export async function loadUserData(db, userId) {
  const [lib, fb, wl, pr, seen] = await Promise.all([
    db.from('library').select('item_key, total_seconds, platforms, first_watched, last_watched, status, rating, updated_at, item:items(*)').eq('user_id', userId),
    db.from('feedback').select('item_key, signal, updated_at, item:items(*)').eq('user_id', userId),
    db.from('watchlist').select('item_key, added_at, priority, item:items(*)').eq('user_id', userId),
    db.from('user_prefs').select('*').eq('user_id', userId).maybeSingle(),
    db.from('rec_seen').select('item_key, shown, first_shown, last_match').eq('user_id', userId),
  ]);
  const error = lib.error || fb.error || wl.error || pr.error || seen.error;
  if (error) throw error;
  return {
    library: lib.data,
    feedback: fb.data,
    watchlist: wl.data,
    prefs: { ...DEFAULT_PREFS, ...(pr.data || {}) },
    seen: seen.data,
  };
}

const latest = (rows, ...keys) => rows.reduce((m, r) => keys.reduce((mm, k) => (r[k] && r[k] > mm ? r[k] : mm), m), '');

/** Recommendations stay cached until you watch, rate, save or change a setting. */
export function signature({ library, feedback, watchlist, prefs }) {
  return ['v4', library.length, latest(library, 'last_watched', 'updated_at'), feedback.length, latest(feedback, 'updated_at'),
    watchlist.length, latest(watchlist, 'added_at'), prefs.updated_at || ''].join('|');
}

export async function recommendFor(db, userId, data) {
  const { library, feedback, watchlist, prefs, seen } = data;

  // Fill in keywords / people / runtime for history titles we haven't enriched yet.
  await enrich(db, [...library, ...feedback, ...watchlist].map((r) => r.item).filter(Boolean), { limit: 16, malLimit: 3 });

  const profile = buildProfile({ library, feedback, watchlist });
  const taste = tasteReport(profile);
  const candidates = await gatherCandidates({ db, userId, profile, prefs, exclude: profile.exclude });

  const ctx = {
    languages: prefs.languages,
    seenCount: new Map(seen.map((s) => [s.item_key, s.shown])),
    calibration: calibrate(seen, { feedback, watchlist, library }),
  };

  // Rough ranking on list metadata, then enrich the shortlist and rank again.
  const rough = scoreCandidates(profile, candidates, ctx);
  const shortlist = [...rough.slice(0, SHORTLIST), ...rough.filter((c) => c.tags.includes('explore')).slice(0, 6)];
  const byKey = new Map(candidates.map((c) => [c.item_key, c]));
  const raw = [...new Set(shortlist.map((c) => c.item_key))].map((k) => byKey.get(k));
  await enrich(db, raw, { limit: 36, malLimit: 4 });

  // Your services, from JustWatch data for your country (never assumed).
  let availability = {};
  if (prefs.services.length) {
    availability = await lookupMany(raw.slice(0, 30).map((c) => c.item_key), prefs.region, { malLimit: 6 });
    for (const c of raw) {
      const p = availability[c.item_key];
      if (!p) continue;
      const mine = servicesFor(p.offers, prefs.services);
      c.onServices = mine.length > 0;
      if (mine.length) c.mine = mine[0].name;
    }
  }

  let scored = scoreCandidates(profile, candidates, ctx);

  // Optional AI re-rank of the top of the list.
  const ai = profile.titles ? await resolveAi(db, userId, prefs) : { status: 'none' };
  let aiOut = null;
  let aiErr = null;
  if (ai.status === 'ready') {
    try {
      const disliked = feedback.filter((f) => f.signal < 0 && f.item).map((f) => f.item.title);
      aiOut = await aiRerank(ai, { profile, taste, shortlist: scored.slice(0, AI_SHORTLIST), disliked });
      scored = blendAi(scored, aiOut.fits);
      await recordAi(db, userId, ai);
    } catch (err) {
      aiErr = err;
      console.error('[recommend] AI re-rank failed, using the local ranking:', err.code || '', err.message);
      await recordAi(db, userId, ai, err.code ? err : null);
    }
  }

  const home = composeHome(scored, profile, { exploration: (prefs.exploration ?? 30) / 100 });

  // Remember what we showed (for calibration and to rotate out titles you keep passing on).
  const shown = [home.hero, ...(home.rows[0]?.keys || []).slice(0, 11)].filter(Boolean);
  if (shown.length) {
    const matchOf = new Map(home.picks.map((p) => [p.item_key, p.match]));
    const { error } = await db.rpc('mark_seen', { p_user: userId, p_keys: shown, p_matches: shown.map((k) => matchOf.get(k) ?? null) });
    if (error) console.error('[mark_seen]', error.message);
  }

  const pickKeys = new Set(home.picks.map((p) => p.item_key));
  return {
    engine: !profile.titles ? 'starter' : aiOut ? 'hybrid+ai' : 'hybrid',
    ai: aiStatus(ai, Boolean(aiOut), aiErr),
    profile: { stage: profile.stage, titles: profile.titles },
    taste_summary: aiOut?.taste_summary || taste.summary,
    insights: aiOut?.insights || [],
    hero: home.hero,
    rows: home.rows,
    picks: home.picks.map(publicPick),
    region: prefs.region,
    availability: Object.fromEntries(Object.entries(availability).filter(([k, v]) => v && pickKeys.has(k))),
    generated_at: new Date().toISOString(),
  };
}
