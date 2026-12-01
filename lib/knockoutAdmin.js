// lib/knockoutAdmin.js
// SERVER-ONLY Supabase client using the service-role key. It bypasses RLS, so never import it
// from a page or component, only from files under pages/api/.
// Named knockoutAdmin so it can't clash with any helper you already have. If you'd rather reuse
// your own, change the import in lib/knockoutServer.js and the three routes that import this file.
import { createClient } from '@supabase/supabase-js';

let client;

export function getAdmin() {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error('NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not set');
    client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return client;
}
