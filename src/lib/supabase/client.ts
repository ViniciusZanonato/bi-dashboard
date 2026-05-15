import { createClient, type SupabaseClient } from '@supabase/supabase-js';

type SupabaseTable = {
  Row: Record<string, unknown>;
  Insert: Record<string, unknown>;
  Update: Record<string, unknown>;
  Relationships: [];
};

type SupabaseDatabase = {
  public: {
    Tables: Record<string, SupabaseTable>;
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

let cachedClient: SupabaseClient<SupabaseDatabase> | null | undefined;

export const getSupabaseClient = () => {
  if (cachedClient !== undefined) return cachedClient;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !key) {
    console.warn('[Supabase] NEXT_PUBLIC_SUPABASE_URL e chave pública não configurados.');
    cachedClient = null;
    return null;
  }

  cachedClient = createClient<SupabaseDatabase>(url, key);
  return cachedClient;
};
