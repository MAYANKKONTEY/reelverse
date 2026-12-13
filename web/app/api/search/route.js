// Title search for "Add what you've watched" and "Fix match". Signed-in users only.
import { requireUser, json } from '@/lib/db';
import { searchTmdb } from '@/lib/tmdb';
import { searchAnime } from '@/lib/jikan';
import { similarity } from '@/lib/normalize';
import { publicPick } from '@/lib/engine/score';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const user = await requireUser(req);
  if (!user) return json({ error: 'Sign in first' }, 401);
  const q = (new URL(req.url).searchParams.get('q') || '').trim().slice(0, 100);
  if (q.length < 2) return json({ results: [] });

  const [tmdb, anime] = await Promise.allSettled([searchTmdb(q), searchAnime(q)]);
  if (tmdb.status === 'rejected' && anime.status === 'rejected') {
    return json({ error: 'Search is unavailable right now. Try again in a minute.' }, 502);
  }
  const animeHits = anime.status === 'fulfilled' ? anime.value : [];
  // Japanese animation shows up in both catalogues; keep the MyAnimeList entry when we have one.
  const tmdbHits = (tmdb.status === 'fulfilled' ? tmdb.value : []).filter((t) => !(t._anime && animeHits.length));

  const score = (c) => Math.max(...(c._altTitles?.length ? c._altTitles : [c.title]).map((t) => similarity(q, t)))
    + Math.min(0.15, Math.log10(1 + (c.popularity || 0)) / (c.source === 'mal' ? 60 : 40)) // TMDB popularity or MAL members;
  const results = [...tmdbHits.slice(0, 10), ...animeHits.slice(0, 6)]
    .map((c) => ({ c, s: score(c) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, 12)
    .map(({ c }) => publicPick(c));
  return json({ results });
}
