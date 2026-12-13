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

const ITEM_COLUMNS = ['item_key', 'source', 'source_id', 'kind', 'title', 'year', 'poster', 'backdrop', 'genres', 'overview',
  'rating', 'vote_count', 'popularity', 'language', 'keywords', 'people', 'runtime', 'url', 'meta_at'];
const strings = (v, n, max = 80) => (Array.isArray(v) ? v.map((x) => String(x).slice(0, max)).slice(0, n) : []);
const int = (v, lo, hi) => (Number.isFinite(Number(v)) && v !== null && Number(v) >= lo && Number(v) <= hi ? Math.round(Number(v)) : null);
export const ITEM_KEY_RE = /^(tmdb:(movie|tv):\d+|mal:\d+)$/;

// Strip helper fields (_altTitles etc.) and anything untrusted before writing.
export function toItemRow(item) {
  const row = {};
  for (const c of ITEM_COLUMNS) row[c] = item[c] ?? null;
  row.genres = strings(row.genres, 12);
  row.keywords = strings(row.keywords, 24);
  row.people = strings(row.people, 10, 90).filter((p) => /^[das]:/.test(p));
  row.language = /^[a-z]{2,3}$/.test(row.language || '') ? row.language : null;
  row.runtime = int(row.runtime, 1, 1000);
  row.vote_count = int(row.vote_count, 0, 1e9);
  row.popularity = Number.isFinite(Number(row.popularity)) && row.popularity !== null ? Number(row.popularity) : null;
  row.meta_at = row.meta_at && !Number.isNaN(Date.parse(row.meta_at)) ? row.meta_at : null;
  row.title = String(row.title || 'Untitled').slice(0, 300);
  row.overview = row.overview ? String(row.overview).slice(0, 600) : null;
  // Only https links/images — blocks javascript: URLs from client-supplied feedback items
  for (const k of ['poster', 'backdrop', 'url']) if (row[k] && !/^https:\/\//i.test(String(row[k]))) row[k] = null;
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

// A database that hasn't run the latest supabase/schema.sql reports missing columns, tables or functions.
const OUTDATED = /42703|42P01|PGRST20[02]|PGRST204|does not exist|Could not find the/i;
export function dbError(err, fallback = 'Something went wrong. Try again in a minute.') {
  const msg = `${err?.code || ''} ${err?.message || ''}`;
  if (OUTDATED.test(msg)) return 'The database needs an update: run supabase/schema.sql in the Supabase SQL Editor (it is safe to re-run).';
  return fallback;
}
