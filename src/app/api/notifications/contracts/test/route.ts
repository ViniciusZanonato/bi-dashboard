import { NextRequest, NextResponse } from 'next/server';
import webpush, { type PushSubscription } from 'web-push';
import { getAppSession } from '@/lib/auth/session';
import { resolveProfileAccess } from '@/lib/access-control';
import { configureWebPush } from '@/lib/push/contracts';
import { getSupabaseServiceClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

interface PushSubscriptionRow {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

async function canUseContractNotifications(
  supabase: ReturnType<typeof getSupabaseServiceClient>,
  userId: string,
) {
  const { data, error } = await supabase
    .from('profiles')
    .select('id,email,role,function_key,function_name,dashboard_permissions,can_manage_users,active')
    .eq('id', userId)
    .maybeSingle();

  if (error) throw new Error(`Supabase profiles select error: ${error.message}`);
  if (!data || data.active === false) return false;
  return resolveProfileAccess(data as Record<string, unknown>).dashboards.includes('contratos');
}

async function disableSubscription(
  supabase: ReturnType<typeof getSupabaseServiceClient>,
  row: PushSubscriptionRow,
  reason: string,
) {
  await supabase
    .from('web_push_subscriptions')
    .update({ enabled: false, disabled_reason: reason, updated_at: new Date().toISOString() })
    .eq('id', row.id);
}

export async function POST(request: NextRequest) {
  const session = getAppSession(request);
  if (!session) return NextResponse.json({ ok: false, error: 'Não autorizado' }, { status: 401 });

  try {
    const supabase = getSupabaseServiceClient();
    const allowed = await canUseContractNotifications(supabase, session.id);
    if (!allowed) {
      return NextResponse.json({ ok: false, error: 'Sem acesso à aba contratos.' }, { status: 403 });
    }

    configureWebPush();

    const { data, error } = await supabase
      .from('web_push_subscriptions')
      .select('id,endpoint,p256dh,auth')
      .eq('user_id', session.id)
      .eq('enabled', true);

    if (error) throw new Error(`Supabase web_push_subscriptions select error: ${error.message}`);

    const rows = (data || []) as PushSubscriptionRow[];
    let sent = 0;
    let failed = 0;

    await Promise.all(rows.map(async (row) => {
      const subscription: PushSubscription = {
        endpoint: row.endpoint,
        keys: { p256dh: row.p256dh, auth: row.auth },
      };

      try {
        await webpush.sendNotification(subscription, JSON.stringify({
          cardId: 'test',
          title: 'Teste de notificacao',
          body: 'Notificacoes de contratos ativas neste navegador.',
          url: '/dashboard/contratos',
        }), { TTL: 60 * 10 });
        sent += 1;
      } catch (error) {
        failed += 1;
        const statusCode = Number((error as { statusCode?: number }).statusCode || 0);
        if (statusCode === 404 || statusCode === 410) {
          await disableSubscription(supabase, row, `push_${statusCode}`);
        }
      }
    }));

    return NextResponse.json({
      ok: true,
      sent,
      failed,
      activeSubscriptions: rows.length,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Falha ao enviar teste de notificacao.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}