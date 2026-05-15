import { NextRequest, NextResponse } from 'next/server';
import { getAppSession } from '@/lib/auth/session';
import { resolveProfileAccess } from '@/lib/access-control';
import { getSupabaseServiceClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

interface SubscriptionPayload {
  endpoint?: string;
  keys?: {
    p256dh?: string;
    auth?: string;
  };
}

function getUserAgent(request: NextRequest) {
  return String(request.headers.get('user-agent') || '').slice(0, 500);
}

async function canUseContractNotifications(supabase: ReturnType<typeof getSupabaseServiceClient>, userId: string) {
  const { data, error } = await supabase
    .from('profiles')
    .select('id,email,role,function_key,function_name,dashboard_permissions,can_manage_users,active')
    .eq('id', userId)
    .maybeSingle();

  if (error) throw new Error(`Supabase profiles select error: ${error.message}`);
  if (!data || data.active === false) return false;
  return resolveProfileAccess(data as Record<string, unknown>).dashboards.includes('contratos');
}

export async function POST(request: NextRequest) {
  const session = getAppSession(request);
  if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });

  let payload: SubscriptionPayload;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: 'Payload inválido.' }, { status: 400 });
  }

  const endpoint = String(payload.endpoint || '').trim();
  const p256dh = String(payload.keys?.p256dh || '').trim();
  const auth = String(payload.keys?.auth || '').trim();

  if (!endpoint || !p256dh || !auth) {
    return NextResponse.json({ error: 'Inscrição push incompleta.' }, { status: 400 });
  }

  try {
    const supabase = getSupabaseServiceClient();
    const allowed = await canUseContractNotifications(supabase, session.id);
    if (!allowed) return NextResponse.json({ error: 'Sem acesso à aba contratos.' }, { status: 403 });

    const now = new Date().toISOString();
    const { error } = await supabase.from('web_push_subscriptions').upsert({
      user_id: session.id,
      endpoint,
      p256dh,
      auth,
      user_agent: getUserAgent(request),
      enabled: true,
      disabled_reason: null,
      last_seen_at: now,
      updated_at: now,
    }, { onConflict: 'endpoint' });

    if (error) throw new Error(`Supabase upsert error: ${error.message}`);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Falha ao salvar inscrição push.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

