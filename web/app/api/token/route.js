// Personal extension tokens. One active token per user; the plaintext is shown once.
import { randomBytes } from 'node:crypto';
import { admin, requireUser, json, sha256 } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const user = await requireUser(req);
  if (!user) return json({ error: 'Sign in first' }, 401);
  const { data } = await admin().from('extension_tokens')
    .select('created_at, last_used_at').eq('user_id', user.id)
    .order('created_at', { ascending: false }).limit(1).maybeSingle();
  return json({ connected: !!data, created_at: data?.created_at ?? null, last_used_at: data?.last_used_at ?? null });
}

export async function POST(req) {
  const user = await requireUser(req);
  if (!user) return json({ error: 'Sign in first' }, 401);
  const db = admin();
  const token = `kc_${randomBytes(24).toString('base64url')}`;
  await db.from('extension_tokens').delete().eq('user_id', user.id);
  const { error } = await db.from('extension_tokens').insert({ token_hash: sha256(token), user_id: user.id });
  return error ? json({ error: error.message }, 500) : json({ token });
}

export async function DELETE(req) {
  const user = await requireUser(req);
  if (!user) return json({ error: 'Sign in first' }, 401);
  await admin().from('extension_tokens').delete().eq('user_id', user.id);
  return json({ ok: true });
}
