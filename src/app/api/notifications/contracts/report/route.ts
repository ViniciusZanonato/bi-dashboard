import { NextRequest, NextResponse } from 'next/server';
import { hasInternalKey, isApiRequestAuthenticated } from '@/lib/auth/session';
import { getSupabaseServiceClient } from '@/lib/supabase/server';
import { timingSafeEqual } from 'node:crypto';

export const runtime = 'nodejs';

function sinceFromRequest(request: NextRequest) {
  const hours = Number(request.nextUrl.searchParams.get('hours') || 24);
  const safeHours = Number.isFinite(hours) && hours > 0 && hours <= 168 ? hours : 24;
  return new Date(Date.now() - safeHours * 60 * 60 * 1000).toISOString();
}

function safeEqual(left: string, right: string) {
  try {
    const a = Buffer.from(left);
    const b = Buffer.from(right);
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function hasReportSecret(request: NextRequest) {
  const expected = String(process.env.CONTRACT_REPORT_SECRET || '').trim();
  const received = String(request.headers.get('x-contract-report-secret') || '').trim();
  return Boolean(expected && received && safeEqual(received, expected));
}

export async function GET(request: NextRequest) {
  if (!isApiRequestAuthenticated(request) && !hasInternalKey(request) && !hasReportSecret(request)) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  }

  try {
    const supabase = getSupabaseServiceClient();
    const since = sinceFromRequest(request);

    const [eventsResult, activeSubscriptionsResult, disabledSubscriptionsResult] = await Promise.all([
      supabase
        .from('contract_notification_events')
        .select('event_key,card_id,lead_title,sent_count,failed_count,created_at')
        .gte('created_at', since)
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('web_push_subscriptions')
        .select('id', { count: 'exact', head: true })
        .eq('enabled', true),
      supabase
        .from('web_push_subscriptions')
        .select('id', { count: 'exact', head: true })
        .eq('enabled', false),
    ]);

    if (eventsResult.error) throw new Error(eventsResult.error.message);
    if (activeSubscriptionsResult.error) throw new Error(activeSubscriptionsResult.error.message);
    if (disabledSubscriptionsResult.error) throw new Error(disabledSubscriptionsResult.error.message);

    const events = eventsResult.data || [];
    const sent = events.reduce((total: number, event: { sent_count?: number }) => total + Number(event.sent_count || 0), 0);
    const failed = events.reduce((total: number, event: { failed_count?: number }) => total + Number(event.failed_count || 0), 0);

    return NextResponse.json({
      ok: true,
      since,
      summary: {
        events: events.length,
        sent,
        failed,
        activeSubscriptions: activeSubscriptionsResult.count || 0,
        disabledSubscriptions: disabledSubscriptionsResult.count || 0,
      },
      events,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Falha ao gerar relatório.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
