// "Where to watch"
//   ?item_key=…&region=IN         one title (the ▶ panel)
//   ?keys=a,b,c&region=IN         up to 40 titles at once (badges + "on my services")
import { requireUser, json } from '@/lib/db';
import { parseItemKey } from '@/lib/items';
import { lookupProviders, lookupMany } from '@/lib/providers';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req) {
  const user = await requireUser(req);
  if (!user) return json({ error: 'Sign in first' }, 401);
  const params = new URL(req.url).searchParams;
  const region = /^[A-Z]{2}$/.test(params.get('region') || '') ? params.get('region') : 'US';

  if (params.has('keys')) {
    const keys = [...new Set(params.get('keys').split(','))].filter((k) => parseItemKey(k)).slice(0, 40);
    return json({ region, results: await lookupMany(keys, region) });
  }

  const key = params.get('item_key');
  if (!parseItemKey(key)) return json({ error: 'Bad item' }, 400);
  try {
    return json(await lookupProviders(key, region));
  } catch (err) {
    console.error('[providers]', err.message);
    return json({ error: 'Could not load streaming info right now.' }, 502);
  }
}
