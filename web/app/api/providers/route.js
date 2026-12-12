// "Where to watch" for one title. Movies/series: JustWatch data via TMDB, per country.
// Anime: the official streaming links listed on MyAnimeList.
import { requireUser, json } from '@/lib/db';
import { parseItemKey } from '@/lib/items';
import { tmdbProviders } from '@/lib/tmdb';
import { animeStreaming } from '@/lib/jikan';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const user = await requireUser(req);
  if (!user) return json({ error: 'Sign in first' }, 401);
  const params = new URL(req.url).searchParams;
  const key = parseItemKey(params.get('item_key'));
  if (!key) return json({ error: 'Bad item' }, 400);
  const region = /^[A-Z]{2}$/.test(params.get('region') || '') ? params.get('region') : 'US';

  try {
    if (key.source === 'mal') {
      const links = await animeStreaming(key.id);
      return json({ source: 'mal', region: null, link: null, offers: links.map((l) => ({ name: l.name, type: 'Stream', url: l.url })) });
    }
    const p = await tmdbProviders(key.type, key.id, region);
    return json({ source: 'justwatch', region, ...p });
  } catch (err) {
    console.error('[providers]', err.message);
    return json({ error: 'Could not load streaming info right now.' }, 502);
  }
}
