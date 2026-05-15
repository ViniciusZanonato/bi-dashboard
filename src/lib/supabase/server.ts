import 'server-only';

import { createClient } from '@supabase/supabase-js';

const readEnv = (...keys: string[]) => {
  for (const key of keys) {
    const value = String(process.env[key] || '').trim();
    if (value) return value;
  }
  return '';
};

export function getSupabaseServiceClient() {
  const url = readEnv('SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL');
  const key = readEnv('SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SERVICE_KEY');

  if (!url || !key) {
    throw new Error('Supabase service envs ausentes.');
  }

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

