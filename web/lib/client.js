'use client';
import { createClient } from '@supabase/supabase-js';

// False until NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are set (e.g. a fresh Vercel deploy).
export const isConfigured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

// Built into public/ by `npm run build` (see scripts/build-extension.mjs), so every deploy serves its own copy.
export const EXTENSION_URL = process.env.NEXT_PUBLIC_EXTENSION_URL || '/konteycaty-extension.zip';

let sb;
export function supabase() {
  if (!isConfigured) throw new Error('Supabase is not configured yet (see .env.example).');
  if (!sb) {
    sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
      auth: { persistSession: true, detectSessionInUrl: true },
    });
  }
  return sb;
}

export async function api(path, { method = 'GET', body } = {}) {
  const { data } = await supabase().auth.getSession();
  const res = await fetch(path, {
    method,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${data.session?.access_token || ''}`,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error || `Request failed (${res.status})`);
  return out;
}
