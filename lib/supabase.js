import { createClient } from '@supabase/supabase-js';

// Service-role client — server-side only (bypasses RLS). NEVER expose to browser.
let _client = null;
export function db() {
  if (_client) return _client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY env vars not set.');
  _client = createClient(url, key, { auth: { persistSession: false } });
  return _client;
}
