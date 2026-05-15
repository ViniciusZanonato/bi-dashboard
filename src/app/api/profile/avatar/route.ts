import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getAppSession, hasInternalKey } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function envValue(key: string): string {
  return String(process.env[key] || process.env[`NEXT_PUBLIC_${key}`] || '').trim();
}

function getSupabaseEnv() {
  const url = envValue('SUPABASE_URL');
  const key =
    envValue('SUPABASE_SECRET_KEY') ||
    envValue('SUPABASE_SERVICE_ROLE_KEY') ||
    envValue('SUPABASE_SERVICE_KEY');

  return { url, key };
}

export async function GET(request: NextRequest) {
  const isInternal = hasInternalKey(request);
  const session = getAppSession(request);

  if (!isInternal && !session) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id')?.trim();
  if (!id) {
    return NextResponse.json({ error: 'id obrigatório' }, { status: 400 });
  }

  if (!isInternal && session && id !== session.id) {
    return NextResponse.json({ error: 'Acesso negado' }, { status: 403 });
  }

  const { url, key } = getSupabaseEnv();
  if (!url || !key) {
    return NextResponse.json({ error: 'Supabase server envs ausentes.' }, { status: 500 });
  }

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase
    .from('profiles')
    .select('avatar_url, avatar_color')
    .eq('id', id)
    .maybeSingle();

  if (error) {
    console.error('[/api/profile/avatar] Supabase error:', error.message);
    return NextResponse.json({ error: 'Falha ao carregar avatar.' }, { status: 500 });
  }

  return NextResponse.json({
    avatar_url: data?.avatar_url ?? null,
    avatar_color: data?.avatar_color ?? '#6366f1',
  });
}
