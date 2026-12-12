import { createClient } from '@supabase/supabase-js';
import { createHash } from 'node:crypto';

let client;
export function admin() {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error('Supabase env vars are missing (see .env.example)');
    client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return client;
}

const ITEM_COLUMNS = ['item_key', 'source', 'source_id', 'kind', 'title', 'year', 'poster', 'genres', 'overview', 'rating', 'url'];
export const ITEM_KEY_RE = /^(tmdb:(movie|tv):\d+|mal:\d+)$/;

// Strip helper fields (_altTitles etc.) and anything untrusted before writing.
export function toItemRow(item) {
  const row = {};
  for (const c of ITEM_COLUMNS) row[c] = item[c] ?? null;
  row.genres = Array.isArray(row.genres) ? row.genres.map(String).slice(0, 12) : [];
  row.title = String(row.title || 'Untitled').slice(0, 300);
  row.overview = row.overview ? String(row.overview).slice(0, 600) : null;
  // Only https links/images — blocks javascript: URLs from client-supplied feedback items
  for (const k of ['poster', 'url']) if (row[k] && !/^https:\/\//i.test(String(row[k]))) row[k] = null;
  row.year = Number.isInteger(Number(row.year)) && row.year ? Number(row.year) : null;
  row.rating = Number.isFinite(Number(row.rating)) && row.rating !== null ? Number(row.rating) : null;
  row.updated_at = new Date().toISOString();
  return row;
}

export const sha256 = (s) => createHash('sha256').update(s).digest('hex');

export function bearer(req) {
  const h = req.headers.get('authorization') || '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() : null;
}

// Website calls: Supabase session JWT
export async function requireUser(req) {
  const jwt = bearer(req);
  if (!jwt) return null;
  const { data, error } = await admin().auth.getUser(jwt);
  return error ? null : data.user;
}

// Extension calls: personal token generated on the dashboard
export async function userFromExtensionToken(req) {
  const token = bearer(req);
  if (!token || !/^(kc|rv)_/.test(token)) return null;
  const db = admin();
  const { data } = await db.from('extension_tokens').select('user_id').eq('token_hash', sha256(token)).maybeSingle();
  if (!data) return null;
  await db.from('extension_tokens').update({ last_used_at: new Date().toISOString() }).eq('token_hash', sha256(token));
  return data.user_id;
}

export const json = (body, status = 200, headers = {}) =>
  Response.json(body, { status, headers });
