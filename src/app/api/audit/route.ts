import { NextRequest, NextResponse } from 'next/server';
import { getAppSession } from '@/lib/auth/session';
import { writeAuditLog, type AuditStatus } from '@/lib/audit';

const STATUSES = new Set(['success', 'failure', 'warning', 'info']);
const ALLOWED_CLIENT_TYPES = new Set(['client', 'ui']);
const ALLOWED_CLIENT_AREAS = new Set(['dashboard', 'ui', 'navigation']);
const CLIENT_ACTION_PATTERN = /^[a-z0-9_.:-]{1,80}$/i;

export async function POST(request: NextRequest) {
  const session = getAppSession(request);
  if (!session) return NextResponse.json({ ok: false, error: 'Não autorizado' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const status = String(body.status || 'info');
  const eventType = String(body.eventType || 'client');
  const eventArea = String(body.eventArea || 'dashboard');
  const eventAction = String(body.eventAction || 'event');

  if (!ALLOWED_CLIENT_TYPES.has(eventType)) {
    return NextResponse.json({ ok: false, error: 'eventType não permitido para eventos client-side.' }, { status: 400 });
  }
  if (!ALLOWED_CLIENT_AREAS.has(eventArea)) {
    return NextResponse.json({ ok: false, error: 'eventArea não permitido para eventos client-side.' }, { status: 400 });
  }
  if (!CLIENT_ACTION_PATTERN.test(eventAction)) {
    return NextResponse.json({ ok: false, error: 'eventAction inválido.' }, { status: 400 });
  }

  await writeAuditLog({
    request,
    actor: session,
    eventType,
    eventArea,
    eventAction,
    status: (STATUSES.has(status) ? status : 'info') as AuditStatus,
    targetType: body.targetType ? String(body.targetType) : null,
    targetId: body.targetId ? String(body.targetId) : null,
    targetLabel: body.targetLabel ? String(body.targetLabel) : null,
    metadata: body.metadata && typeof body.metadata === 'object' ? body.metadata : {},
    errorMessage: body.errorMessage ? String(body.errorMessage) : null,
  });

  return NextResponse.json({ ok: true });
}
