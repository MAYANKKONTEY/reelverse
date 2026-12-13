// AES-256-GCM for API keys people connect in Settings. Keys are encrypted before
// they reach the database and only decrypted on the server, right before a call.
// Secret: AI_KEYS_SECRET (recommended), else derived from SUPABASE_SERVICE_ROLE_KEY.
import { createCipheriv, createDecipheriv, randomBytes, hkdfSync } from 'node:crypto';

function masterKey() {
  const secret = process.env.AI_KEYS_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error('Set AI_KEYS_SECRET to store API keys');
  return Buffer.from(hkdfSync('sha256', secret, 'konteycaty', 'ai-provider-keys-v1', 32));
}

export function seal(plain) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', masterKey(), iv);
  const data = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]);
  return ['v1', iv, c.getAuthTag(), data].map((p) => (typeof p === 'string' ? p : p.toString('base64url'))).join('.');
}

export function unseal(sealed) {
  const [v, iv, tag, data] = String(sealed || '').split('.');
  if (v !== 'v1' || !iv || !tag || !data) throw new Error('Unreadable key');
  const d = createDecipheriv('aes-256-gcm', masterKey(), Buffer.from(iv, 'base64url'));
  d.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([d.update(Buffer.from(data, 'base64url')), d.final()]).toString('utf8');
}

/** "…k3Fq": enough to recognise a key, useless to anyone else. */
export const keyHint = (key) => `…${String(key).slice(-4)}`;
