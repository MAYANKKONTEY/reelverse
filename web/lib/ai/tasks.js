// What the connected AI does: re-rank the shortlist and explain each pick,
// describe your taste, and turn plain-language requests into filters.
// The local engine does all of this without AI; the AI only refines it.
import { PROVIDERS, isProvider, completeJSON, AiError } from './providers.js';
import { unseal } from '../secrets.js';
import { allow } from '../ratelimit.js';
import { GENRES, MOODS, LANGUAGES, languageName, personName } from '../engine/vocab.js';
import { sanitizeFilters } from '../engine/query.js';

const COOLDOWN_MS = 10 * 60e3;
let builtinCooldown = 0;
const builtinModel = () => process.env.ANTHROPIC_MODEL || 'claude-opus-5-5';

/**
 * Which AI to use for this user, if any.
 * prefs.ai_provider: 'auto' (default: the site's own key if set), 'off', or a provider id.
 */
export async function resolveAi(db, userId, prefs) {
  const choice = prefs?.ai_provider || 'auto';
  if (choice === 'off') return { status: 'off' };
  if (isProvider(choice)) {
    const { data: conn } = await db.from('ai_connections').select('*').eq('user_id', userId).eq('provider', choice).maybeSingle();
    if (conn) {
      const base = { provider: choice, model: conn.model, name: PROVIDERS[choice].name, own: true };
      if (conn.cooldown_until && new Date(conn.cooldown_until) > new Date()) return { ...base, status: 'cooldown', error: conn.last_error };
      try {
        return { ...base, status: 'ready', key: unseal(conn.key_enc) };
      } catch {
        return { ...base, status: 'error', error: 'The saved key can no longer be read. Connect it again.' };
      }
    }
  }
  if (process.env.ANTHROPIC_API_KEY) {
    const base = { provider: 'anthropic', model: builtinModel(), name: 'Claude (built in)', builtin: true };
    if (Date.now() < builtinCooldown) return { ...base, status: 'cooldown' };
    return { ...base, status: 'ready', key: process.env.ANTHROPIC_API_KEY };
  }
  return { status: 'none' };
}

/** Remember how the last call went, so a rate-limited key rests instead of failing on every page load. */
export async function recordAi(db, userId, ai, err = null) {
  const cooldown = err && (err.code === 'rate_limit' || err.code === 'unavailable')
    ? new Date(Date.now() + Math.max(COOLDOWN_MS, (err.retryAfter || 0) * 1000)).toISOString() : null;
  if (ai.builtin) {
    if (cooldown) builtinCooldown = new Date(cooldown).getTime();
    return;
  }
  if (!ai.own) return;
  await db.from('ai_connections').update({
    status: err ? err.code : 'ok',
    last_error: err ? err.message : null,
    checked_at: new Date().toISOString(),
    cooldown_until: cooldown,
  }).eq('user_id', userId).eq('provider', ai.provider);
}

/** Public view of the AI state for the client (no keys). */
export const aiStatus = (ai, used = false, err = null) => ({
  provider: ai.provider || null,
  model: ai.model || null,
  name: ai.name || null,
  builtin: Boolean(ai.builtin),
  status: err ? 'error' : used ? 'used' : ai.status,
  error: err ? err.message : ai.status === 'cooldown' ? 'Resting after hitting the free-tier limit.' : ai.error || null,
});

const clip = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
const SYSTEM = 'You are a well-read curator of films, TV series and anime. You judge fit for one specific viewer from their history, not general popularity. You never claim where a title is streaming. You answer with JSON only.';

function describeViewer(profile, taste, disliked) {
  const lines = [`Taste profile stage: ${taste.stage.label} (${profile.titles} titles)`];
  if (taste.genres.length) lines.push(`Top genres: ${taste.genres.slice(0, 6).map((g) => `${g.name} ${g.share}%`).join(', ')}`);
  if (taste.least.length) lines.push(`Avoids: ${taste.least.map((g) => g.name).join(', ')}`);
  if (taste.languages.length) lines.push(`Languages: ${taste.languages.slice(0, 4).map((l) => `${l.name} ${l.share}%`).join(', ')}`);
  if (taste.themes.length) lines.push(`Recurring themes: ${taste.themes.slice(0, 6).map((t) => t.name).join(', ')}`);
  const people = [...taste.directors, ...taste.studios, ...taste.actors].slice(0, 5).map((p) => `${p.name} (${p.role})`);
  if (people.length) lines.push(`People they follow: ${people.join(', ')}`);
  const recent = profile.entries
    .filter((e) => e.source !== 'watchlist')
    .sort((a, b) => new Date(b.last || 0) - new Date(a.last || 0))
    .slice(0, 14)
    .map((e) => {
      const notes = [e.rating ? `rated ${e.rating}/5` : null, e.w >= 1.5 ? 'loved' : null, e.status === 'completed' ? 'finished' : null,
        e.status === 'dropped' ? 'dropped' : null, e.rewatch ? 'rewatched' : null].filter(Boolean);
      return `- ${e.item.title} (${e.item.kind}${e.item.year ? `, ${e.item.year}` : ''})${notes.length ? `: ${notes.join(', ')}` : ''}`;
    });
  if (recent.length) lines.push('Recently watched, newest first:', ...recent);
  if (disliked.length) lines.push(`Said "not for me" to: ${disliked.slice(0, 8).join(', ')}`);
  return lines.join('\n');
}

/**
 * Re-rank a shortlist. Returns { taste_summary, insights[], fits: Map(item_key → { fit, reason }) }.
 * Throws AiError; the caller keeps the local ranking.
 */
export async function aiRerank(ai, { profile, taste, shortlist, disliked = [] }) {
  const list = shortlist.map((c, i) => {
    const meta = [c.kind, c.year, c.language ? languageName(c.language) : null].filter(Boolean).join(', ');
    const people = (c.people || []).filter((p) => p[0] !== 'a').slice(0, 1).map(personName);
    return `${i}. ${c.title} [${meta}] ${c.genres?.slice(0, 3).join('/') || ''}${people.length ? `, by ${people[0]}` : ''}: ${clip(c.overview, 150)} (local match ${c.match}${c.because?.length ? `; similar to ${c.because.slice(0, 2).join(', ')}` : ''})`;
  }).join('\n');

  const prompt = `${describeViewer(profile, taste, disliked)}

Candidates:
${list}

For every candidate:
- fit: 0-100, how likely this viewer enjoys it, judged from their history above.
- reason: one sentence under 18 words that names a specific title, person, genre or theme from their history. No spoilers, no hype, no streaming claims.

Also:
- taste_summary: two short sentences in the second person about what they enjoy.
- insights: up to 4 short observations (under 20 words each) about patterns in their interests that the numbers above do not already state. Only mention titles listed above.

Return JSON: {"taste_summary": string, "insights": [string], "picks": [{"i": number, "fit": number, "reason": string}]}`;

  const out = await completeJSON({ ...ai, system: SYSTEM, prompt, maxTokens: 4000 });
  const fits = new Map();
  for (const p of Array.isArray(out.picks) ? out.picks : []) {
    const c = Number.isInteger(p?.i) ? shortlist[p.i] : null;
    const fit = Number(p?.fit);
    if (!c || fits.has(c.item_key) || !Number.isFinite(fit)) continue;
    fits.set(c.item_key, { fit: Math.max(0, Math.min(100, fit)), reason: clip(p.reason, 160) || null });
  }
  if (fits.size < Math.min(5, shortlist.length)) throw new AiError('bad_output', `Only ${fits.size} usable picks`);
  return {
    taste_summary: clip(out.taste_summary, 400) || null,
    insights: (Array.isArray(out.insights) ? out.insights : []).map((s) => clip(s, 180)).filter(Boolean).slice(0, 4),
    fits,
  };
}

/** Blend: 70% local engine, 30% AI fit. The AI can reorder, not override. */
export function blendAi(scored, fits) {
  for (const c of scored) {
    const f = fits.get(c.item_key);
    if (!f) continue;
    c.score = 0.7 * c.score + 0.3 * (f.fit / 100);
    c.match = Math.max(1, Math.min(99, Math.round(Math.min(1, c.score) ** 0.75 * 100)));
    if (f.reason) c.reasons = [f.reason, ...c.reasons.filter((r) => r !== f.reason)].slice(0, 3);
    c.reason = c.reasons[0];
    c.ai = true;
  }
  return scored.sort((a, b) => b.score - a.score);
}

const QUERY_PROMPT = (text) => `Turn this request for something to watch into search filters.
Request: "${clip(text, 300).replace(/"/g, "'")}"

Allowed values:
- kinds: movie, series, anime
- genres and exclude: ${GENRES.join(', ')}
- languages (ISO 639-1): ${LANGUAGES.map(([c, n]) => `${c}=${n}`).join(', ')}
- moods: ${MOODS.map((m) => m.id).join(', ')}

Return JSON with: kinds[], genres[], exclude[] (genres to avoid), languages[], moods[], similar[] (titles named as references, max 2), themes[] (short keywords such as "time travel", max 3), yearFrom, yearTo, maxRuntime (minutes), minRating (0-10). Use [] or null for anything the request does not say.`;

/** Plain-language request → filters. Null when no AI is available or it fails (the local parser is used instead). */
export async function aiParseQuery(ai, userId, text) {
  if (ai?.status !== 'ready' || !allow(`q:${userId}`, 30, 3600e3)) return null;
  try {
    const out = await completeJSON({ ...ai, system: 'You convert requests into JSON search filters. JSON only.', prompt: QUERY_PROMPT(text), maxTokens: 800 });
    return sanitizeFilters(out);
  } catch (err) {
    if (!(err instanceof AiError)) console.error('[ai query]', err);
    return null;
  }
}
