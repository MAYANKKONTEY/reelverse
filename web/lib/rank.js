// Recommendation engine:
// 1. Weight what you watched (watch time × recency, + likes)
// 2. Pull "similar titles" for the top seeds from TMDB and Jikan
// 3. Score candidates by how many strong seeds point at them
// 4. Claude re-ranks the shortlist and writes a reason for each pick (optional)
import { tmdbRecommendations, tmdbTrending } from './tmdb.js';
import { animeRecommendations, topAiringAnime } from './jikan.js';

const DAY = 864e5;
const SHORTLIST = 40;
const FINAL = 18;
const MANUAL_MINUTES = 45; // a title you added by hand counts like a solid sitting

export function buildSeeds(library, feedback, watchlist = []) {
  const disliked = new Set(feedback.filter((f) => f.signal < 0).map((f) => f.item_key));
  const liked = new Set(feedback.filter((f) => f.signal > 0).map((f) => f.item_key));
  const now = Date.now();
  const seeds = new Map();

  for (const l of library) {
    if (!l.item || disliked.has(l.item_key)) continue;
    const manual = !l.total_seconds && (l.platforms || []).includes('manual');
    const minutes = manual ? MANUAL_MINUTES : l.total_seconds / 60;
    const days = (now - new Date(l.last_watched).getTime()) / DAY;
    const weight = Math.log1p(minutes) * Math.exp(-days / 45) + (liked.has(l.item_key) ? 2 : 0);
    seeds.set(l.item_key, { item: l.item, weight, minutes, liked: liked.has(l.item_key) });
  }
  for (const f of feedback) {
    if (f.signal > 0 && f.item && !seeds.has(f.item_key)) {
      seeds.set(f.item_key, { item: f.item, weight: 1.5, minutes: 0, liked: true });
    }
  }
  for (const w of watchlist) { // saved for later = mild interest
    if (w.item && !seeds.has(w.item_key) && !disliked.has(w.item_key)) {
      seeds.set(w.item_key, { item: w.item, weight: 0.6, minutes: 0, liked: false, saved: true });
    }
  }
  return [...seeds.values()].sort((a, b) => b.weight - a.weight);
}

async function gatherCandidates(seeds, exclude) {
  const candidates = new Map();
  const add = (item, weight, because) => {
    if (exclude.has(item.item_key)) return;
    const c = candidates.get(item.item_key) || { ...item, score: 0, because: [] };
    c.score += weight;
    if (because && !c.because.includes(because)) c.because.push(because);
    // Keep the richer metadata if we see the same title twice
    for (const k of ['genres', 'overview', 'year', 'rating']) if (!c[k]?.length && item[k]) c[k] = item[k];
    candidates.set(item.item_key, c);
  };

  const tmdbSeeds = seeds.filter((s) => s.item.source === 'tmdb').slice(0, 6);
  const malSeeds = seeds.filter((s) => s.item.source === 'mal').slice(0, 3);

  const tmdbResults = await Promise.allSettled(
    tmdbSeeds.map((s) => {
      const [, type, id] = s.item.item_key.split(':');
      return tmdbRecommendations(type, id);
    }),
  );
  tmdbResults.forEach((r, i) => {
    if (r.status !== 'fulfilled') return;
    r.value.forEach((item, rank) => add(item, tmdbSeeds[i].weight * (1 - rank / 30), tmdbSeeds[i].item.title));
  });

  for (const s of malSeeds) { // sequential: Jikan rate limit
    try {
      const recs = await animeRecommendations(s.item.source_id);
      recs.forEach((item, rank) => add(item, s.weight * (1 - rank / 30), s.item.title));
    } catch { /* skip this seed */ }
  }

  return [...candidates.values()].sort((a, b) => b.score - a.score);
}

async function coldStart(exclude = new Set()) {
  const [trending, anime] = await Promise.allSettled([tmdbTrending(), topAiringAnime()]);
  const picks = [
    ...(trending.status === 'fulfilled' ? trending.value.filter((i) => !exclude.has(i.item_key)).slice(0, 12) : []),
    ...(anime.status === 'fulfilled' ? anime.value.filter((i) => !exclude.has(i.item_key)).slice(0, 6) : []),
  ].map((item) => ({ ...item, reason: 'Trending right now. Add a few favourites or watch something, and your picks get personal.' }));
  return { engine: 'trending', taste_summary: null, picks };
}

async function claudeRerank(seeds, shortlist, dislikedTitles) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;

  const profile = seeds.slice(0, 12).map((s) =>
    `- ${s.item.title} (${s.item.kind}${s.item.year ? `, ${s.item.year}` : ''}; ${s.item.genres?.slice(0, 3).join('/') || 'genre unknown'}; ${s.saved ? 'saved to watch later' : `${Math.round(s.minutes)} min watched`}${s.liked ? '; liked' : ''})`,
  ).join('\n');

  const list = shortlist.map((c, i) =>
    `${i}. ${c.title} [${c.kind}${c.year ? `, ${c.year}` : ''}] ${c.genres?.slice(0, 3).join('/') || ''} — ${(c.overview || '').slice(0, 140)} (similar to: ${c.because.slice(0, 2).join(', ')})`,
  ).join('\n');

  const prompt = `Viewer's recent watch history:
${profile}
${dislikedTitles.length ? `\nThey said "not for me" to: ${dislikedTitles.join(', ')}\n` : ''}
Candidates:
${list}

Pick the ${FINAL} best candidates for this viewer.
- Favour strong taste matches, but include 2–3 bolder picks they might not find alone.
- Mix movies, series and anime in roughly the proportion they watch them.
- reason: one sentence, max 20 words, tied to specific titles they watched. No spoilers, no hype words.
- taste_summary: 2 short sentences in second person describing their taste.

Return only JSON: {"taste_summary": string, "picks": [{"i": number, "reason": string}]}`;

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5',
      max_tokens: 2000,
      system: 'You are a sharp, well-read curator of films, TV series and anime. You only answer with valid JSON.',
      messages: [{ role: 'user', content: prompt }],
    }),
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`Claude API ${res.status}`);
  const data = await res.json();
  const text = data.content?.find((b) => b.type === 'text')?.text || '';
  const parsed = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));

  const seen = new Set();
  const picks = (parsed.picks || [])
    .filter((p) => Number.isInteger(p.i) && shortlist[p.i] && !seen.has(p.i) && seen.add(p.i))
    .map((p) => ({ ...shortlist[p.i], reason: String(p.reason || '').slice(0, 200) }));
  if (picks.length < 5) throw new Error('Claude returned too few picks');
  return { engine: 'ai', taste_summary: parsed.taste_summary ? String(parsed.taste_summary).slice(0, 400) : null, picks };
}

function basicReason(c) {
  const [a, b] = c.because;
  return b ? `Because you watched ${a} and ${b}.` : `Because you watched ${a}.`;
}

export async function recommend({ library, feedback, watchlist = [] }) {
  const seeds = buildSeeds(library, feedback, watchlist);
  const exclude = new Set([
    ...library.map((l) => l.item_key),
    ...watchlist.map((w) => w.item_key),
    ...feedback.filter((f) => f.signal < 0).map((f) => f.item_key),
  ]);
  if (!seeds.length) return coldStart(exclude);
  const shortlist = (await gatherCandidates(seeds, exclude)).slice(0, SHORTLIST);
  if (!shortlist.length) return coldStart(exclude);

  const dislikedTitles = feedback.filter((f) => f.signal < 0 && f.item).map((f) => f.item.title).slice(0, 10);
  try {
    const ai = await claudeRerank(seeds, shortlist, dislikedTitles);
    if (ai) return ai;
  } catch (err) {
    console.error('[recommend] Claude rerank failed, using basic ranking:', err.message);
  }
  return {
    engine: 'basic',
    taste_summary: null,
    picks: shortlist.slice(0, 24).map((c) => ({ ...c, reason: basicReason(c) })),
  };
}

// What the client needs (drops scoring internals)
export const publicPick = (p) => ({
  item_key: p.item_key, source: p.source, source_id: p.source_id, kind: p.kind, title: p.title,
  year: p.year, poster: p.poster, genres: p.genres, overview: p.overview, rating: p.rating,
  url: p.url, reason: p.reason,
});
