// Watch-time patterns for the Insights view: calendar, streaks, hours, genres, platforms.
import { admin, requireUser, json } from '@/lib/db';
import { buildInsights, aggregateEvents, validTimeZone, dayKey, addDays, SPAN_DAYS } from '@/lib/insights';

export const dynamic = 'force-dynamic';

// Aggregated in Postgres (watch_insights, see supabase/schema.sql). Databases set up
// before v0.3.0 don't have that function yet, so fall back to paging the raw events.
async function dailyTotals(db, userId, tz, since) {
  const rpc = await db.rpc('watch_insights', { p_user: userId, p_tz: tz, p_since: since });
  if (!rpc.error) return rpc.data;
  if (!/watch_insights|PGRST202|42883|22023|time zone/.test(`${rpc.error.code} ${rpc.error.message}`)) throw rpc.error;

  const events = [];
  for (let from = 0; from < 20000; from += 1000) {
    const { data, error } = await db.from('watch_events').select('seconds, watched_at')
      .eq('user_id', userId).gte('watched_at', since).order('watched_at').range(from, from + 999);
    if (error) throw error;
    events.push(...data);
    if (data.length < 1000) break;
  }
  return aggregateEvents(events, tz);
}

export async function GET(req) {
  const user = await requireUser(req);
  if (!user) return json({ error: 'Sign in first' }, 401);
  const tzParam = new URL(req.url).searchParams.get('tz');
  const tz = validTimeZone(tzParam) ? tzParam : 'UTC';
  const db = admin();

  const today = dayKey(new Date(), tz);
  // A little extra history so the first calendar week and the 60-day comparison are complete.
  const since = new Date(`${addDays(today, -(SPAN_DAYS + 7))}T00:00:00Z`).toISOString();

  try {
    const [agg, lib] = await Promise.all([
      dailyTotals(db, user.id, tz, since),
      db.from('library').select('item_key, total_seconds, platforms, item:items(*)').eq('user_id', user.id),
    ]);
    if (lib.error) throw lib.error;
    return json({ tz, ...buildInsights({ days: agg.days || [], hours: agg.hours || [], library: lib.data, today }) });
  } catch (err) {
    console.error('[insights]', err.message);
    return json({ error: 'Could not load your insights right now.' }, 500);
  }
}
