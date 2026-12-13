// Your data: download all of it (GET), or delete your account and everything with it (DELETE).
import { admin, requireUser, json } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

async function all(query, cap = 50000) {
  const rows = [];
  for (let from = 0; from < cap; from += 1000) {
    const { data, error } = await query().range(from, from + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) break;
  }
  return rows;
}

export async function GET(req) {
  const user = await requireUser(req);
  if (!user) return json({ error: 'Sign in first' }, 401);
  const db = admin();
  const uid = user.id;
  try {
    const [library, feedback, watchlist, overrides, events, tokens, prefs, ai, seen] = await Promise.all([
      all(() => db.from('library').select('item_key, total_seconds, sessions, platforms, first_watched, last_watched, status, rating, item:items(title, kind, year, url)').eq('user_id', uid).order('last_watched', { ascending: false })),
      all(() => db.from('feedback').select('item_key, signal, updated_at').eq('user_id', uid)),
      all(() => db.from('watchlist').select('item_key, added_at, priority').eq('user_id', uid)),
      all(() => db.from('title_overrides').select('platform, raw_title, item_key, created_at').eq('user_id', uid)),
      all(() => db.from('watch_events').select('platform, raw_title, subtitle, url, seconds, item_key, watched_at').eq('user_id', uid).order('watched_at', { ascending: false })),
      all(() => db.from('extension_tokens').select('created_at, last_used_at').eq('user_id', uid)),
      db.from('user_prefs').select('languages, services, region, exploration, ai_provider, updated_at').eq('user_id', uid).maybeSingle(),
      // Never the keys themselves, not even encrypted
      all(() => db.from('ai_connections').select('provider, model, key_hint, status, checked_at, created_at').eq('user_id', uid)),
      all(() => db.from('rec_seen').select('item_key, shown, first_shown, last_shown, last_match').eq('user_id', uid)),
    ]);
    if (prefs.error) throw prefs.error;
    return json({
      exported_at: new Date().toISOString(),
      account: { email: user.email, created_at: user.created_at },
      library, feedback, watchlist, title_fixes: overrides, watch_events: events, extension_tokens: tokens,
      preferences: prefs.data, ai_connections: ai, recommendations_shown: seen,
    });
  } catch (err) {
    console.error('[account] export failed:', err.message);
    return json({ error: 'Export failed. Try again in a minute.' }, 500);
  }
}

export async function DELETE(req) {
  const user = await requireUser(req);
  if (!user) return json({ error: 'Sign in first' }, 401);
  const body = await req.json().catch(() => ({}));
  if (body.confirm !== 'DELETE') return json({ error: 'Type DELETE to confirm' }, 400);
  // Every table references auth.users with "on delete cascade", so this removes all of it.
  const { error } = await admin().auth.admin.deleteUser(user.id);
  if (error) {
    console.error('[account] delete failed:', error.message);
    return json({ error: 'Could not delete the account. Try again.' }, 500);
  }
  return json({ ok: true });
}
