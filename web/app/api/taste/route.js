// "My Taste": the taste profile (genres, people, languages, milestones…) plus
// viewing behaviour (calendar, streaks, hours) and the AI's notes, if any.
import { admin, requireUser, json, dbError } from '@/lib/db';
import { buildInsights, aggregateEvents, validTimeZone, dayKey, addDays, SPAN_DAYS } from '@/lib/insights';
import { loadUserData } from '@/lib/engine/recommend';
import { buildProfile, tasteReport } from '@/lib/engine/profile';
import { enrich } from '@/lib/engine/sources';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Aggregated in Postgres (watch_insights, see supabase/schema.sql); older
// databases without that function fall back to paging the raw events.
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
    const [data, agg, cache] = await Promise.all([
      loadUserData(db, user.id),
      dailyTotals(db, user.id, tz, since),
      db.from('rec_cache').select('payload').eq('user_id', user.id).maybeSingle(),
    ]);
    await enrich(db, [...data.library, ...data.feedback].map((r) => r.item).filter(Boolean), { limit: 12, malLimit: 2 });
    const taste = tasteReport(buildProfile(data));
    const p = cache.data?.payload;
    return json({
      tz,
      taste,
      behaviour: buildInsights({ days: agg.days || [], hours: agg.hours || [], library: data.library.filter((l) => l.item), today }),
      ai: p?.ai?.status === 'used' ? { summary: p.taste_summary, insights: p.insights || [], name: p.ai.name, at: p.generated_at } : null,
    });
  } catch (err) {
    console.error('[taste]', err.message);
    return json({ error: dbError(err, 'Could not load your taste profile right now.') }, 500);
  }
}
