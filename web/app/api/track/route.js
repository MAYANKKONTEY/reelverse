// Called by the extension. Auth: personal "kc_…" token (older "rv_…" tokens still work).
import { admin, userFromExtensionToken } from '@/lib/db';
import { resolveTitle } from '@/lib/resolve';

export const dynamic = 'force-dynamic';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const reply = (body, status = 200) => Response.json(body, { status, headers: CORS });

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

// Connection test from the extension popup
export async function GET(req) {
  const userId = await userFromExtensionToken(req);
  if (!userId) return reply({ ok: false, error: 'Invalid or revoked token' }, 401);
  return reply({ ok: true });
}

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export async function POST(req) {
  const userId = await userFromExtensionToken(req);
  if (!userId) return reply({ ok: false, error: 'Invalid or revoked token' }, 401);

  let body;
  try { body = await req.json(); } catch { return reply({ ok: false, error: 'Bad JSON' }, 400); }
  const events = Array.isArray(body?.events) ? body.events.slice(0, 50) : [];

  const db = admin();
  const results = [];
  const resolved = new Map(); // same title appears many times in one batch (heartbeats)

  // Your own fixes win over automatic matching; item_key null = "ignore this title".
  const titles = [...new Set(events.map((e) => str(e?.title, 300)).filter(Boolean))];
  const chunks = [];
  for (let i = 0; i < titles.length; i += 10) chunks.push(titles.slice(i, i + 10)); // keep request URLs short
  const found = await Promise.all(chunks.map((c) =>
    db.from('title_overrides').select('platform, raw_title, item_key').eq('user_id', userId).in('raw_title', c)));
  const override = new Map(found.flatMap((r) => r.data || []).map((o) => [`${o.platform}|${o.raw_title}`, o.item_key]));

  for (const e of events) {
    const title = str(e.title, 300);
    const platform = str(e.platform, 60).toLowerCase() || 'unknown';
    const seconds = Math.round(Number(e.seconds));
    if (!title || !Number.isFinite(seconds) || seconds < 1 || seconds > 6 * 3600) {
      results.push({ ok: false });
      continue;
    }
    let at = new Date(e.at);
    if (Number.isNaN(at.getTime()) || at > new Date(Date.now() + 60e3) || at < new Date(Date.now() - 30 * 864e5)) at = new Date();

    const cacheKey = `${platform}|${title}`;
    if (override.has(cacheKey) && override.get(cacheKey) === null) {
      results.push({ ok: true, item_key: null, ignored: true });
      continue;
    }
    let itemKey = override.get(cacheKey) ?? resolved.get(cacheKey);
    if (itemKey === undefined) {
      try {
        itemKey = await resolveTitle(db, { title, platform });
      } catch (err) {
        console.error('[track] resolve failed:', err.message);
        itemKey = null;
      }
      resolved.set(cacheKey, itemKey);
    }

    const { error } = await db.from('watch_events').insert({
      user_id: userId, platform, raw_title: title, subtitle: str(e.subtitle, 300) || null,
      url: str(e.url, 1000) || null, seconds, item_key: itemKey, watched_at: at.toISOString(),
    });
    if (error) { console.error('[track] insert failed:', error.message); results.push({ ok: false }); continue; }

    if (itemKey) {
      const { error: bumpErr } = await db.rpc('bump_library', {
        p_user: userId, p_item: itemKey, p_seconds: seconds, p_platform: platform, p_at: at.toISOString(),
      });
      if (bumpErr) console.error('[track] bump failed:', bumpErr.message);
    }
    results.push({ ok: true, item_key: itemKey });
  }

  return reply({ ok: true, results });
}
