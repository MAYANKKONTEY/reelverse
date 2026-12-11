'use client';
import { createClient } from '@supabase/supabase-js';

let sb;
export function supabase() {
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
