// Your preferences: content languages, streaming services, country, how
// adventurous picks should be, and which AI (if any) refines them.
import { admin, requireUser, json, dbError } from '@/lib/db';
import { DEFAULT_PREFS } from '@/lib/engine/recommend';
import { isLanguage } from '@/lib/engine/vocab';
import { SERVICES } from '@/lib/services';
import { isProvider } from '@/lib/ai/providers';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const user = await requireUser(req);
  if (!user) return json({ error: 'Sign in first' }, 401);
  const { data, error } = await admin().from('user_prefs').select('*').eq('user_id', user.id).maybeSingle();
  if (error) return json({ error: dbError(error) }, 500);
  const { user_id: _u, ...prefs } = data || {};
  return json({ ...DEFAULT_PREFS, ...prefs, saved: Boolean(data) });
}

export async function PUT(req) {
  const user = await requireUser(req);
  if (!user) return json({ error: 'Sign in first' }, 401);
  const body = await req.json().catch(() => ({}));
  const row = { user_id: user.id, updated_at: new Date().toISOString() };
  if ('languages' in body) {
    if (!Array.isArray(body.languages)) return json({ error: 'Bad languages' }, 400);
    row.languages = [...new Set(body.languages.filter(isLanguage))].slice(0, 8);
  }
  if ('services' in body) {
    if (!Array.isArray(body.services)) return json({ error: 'Bad services' }, 400);
    row.services = [...new Set(body.services.filter((s) => SERVICES.some((x) => x.id === s)))];
  }
  if ('region' in body) {
    if (!/^[A-Z]{2}$/.test(body.region || '')) return json({ error: 'Bad region' }, 400);
    row.region = body.region;
  }
  if ('exploration' in body) {
    const x = Number(body.exploration);
    if (!Number.isFinite(x) || x < 0 || x > 100) return json({ error: 'Bad exploration' }, 400);
    row.exploration = Math.round(x);
  }
  if ('ai_provider' in body) {
    if (!['auto', 'off'].includes(body.ai_provider) && !isProvider(body.ai_provider)) return json({ error: 'Bad provider' }, 400);
    if (isProvider(body.ai_provider)) {
      const { data: conn } = await admin().from('ai_connections').select('provider').eq('user_id', user.id).eq('provider', body.ai_provider).maybeSingle();
      if (!conn) return json({ error: 'Connect that provider first' }, 400);
    }
    row.ai_provider = body.ai_provider;
  }
  const { data, error } = await admin().from('user_prefs').upsert(row).select('*').single();
  if (error) return json({ error: dbError(error) }, 500);
  const { user_id: _u, ...prefs } = data;
  return json({ ...DEFAULT_PREFS, ...prefs, saved: true });
}
