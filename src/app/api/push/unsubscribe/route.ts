import { NextRequest, NextResponse } from 'next/server';
import { getAppSession } from '@/lib/auth/session';
import { getSupabaseServiceClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const session = getAppSession(request);
  if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });

  const payload = await request.json().catch(() => ({}));
  const endpoint = String(payload?.endpoint || '').trim();
  if (!endpoint) return NextResponse.json({ error: 'Endpoint ausente.' }, { status: 400 });

  try {
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase
      .from('web_push_subscriptions')
      .update({
        enabled: false,
        disabled_reason: 'user_unsubscribed',
        updated_at: new Date().toISOString(),
      })
      .eq('endpoint', endpoint)
      .eq('user_id', session.id);

    if (error) throw new Error(`Supabase update error: ${error.message}`);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Falha ao remover inscrição push.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

