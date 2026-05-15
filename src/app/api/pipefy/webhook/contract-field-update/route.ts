import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { getSupabaseServiceClient } from '@/lib/supabase/server';
import { hashContractValue, sendContractPushNotification } from '@/lib/push/contracts';
import { writeAuditLog } from '@/lib/audit';
import { broadcastDashboardChange } from '@/lib/realtime/server';

export const runtime = 'nodejs';

interface PipefyField {
  name?: string;
  value?: unknown;
  report_value?: unknown;
  array_value?: unknown;
  field?: { id?: string; label?: string };
  phase_field?: { id?: string; label?: string };
}

interface PipefyCard {
  id: string;
  title?: string;
  url?: string;
  pipe?: { id?: string; name?: string };
  current_phase?: { id?: string; name?: string };
  fields?: PipefyField[];
}

const CONTRACT_FIELD_IDS = new Set(['contrato', 'contrato_assinado']);

const readEnv = (...keys: string[]) => {
  for (const key of keys) {
    const value = String(process.env[key] || '').trim();
    if (value) return value;
  }
  return '';
};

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

function isAuthorized(request: NextRequest) {
  const expected = readEnv('PIPEFY_CONTRACT_WEBHOOK_SECRET', 'PIPEFY_WEBHOOK_SECRET');
  if (!expected) return false;

  const candidates = [
    request.headers.get('x-pipefy-webhook-secret'),
    request.headers.get('x-webhook-secret'),
    // Removed: query string ?secret= — appears in proxy/CDN access logs in plaintext
  ].map((value) => String(value || '').trim()).filter(Boolean);

  return candidates.some((candidate) => safeEqual(candidate, expected));
}

function normalize(value: unknown) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function readPath(source: unknown, path: string[]) {
  let current = source;
  for (const key of path) {
    if (!current || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

function extractCardId(value: unknown): string {
  const candidates = [
    readPath(value, ['card_id']),
    readPath(value, ['cardId']),
    readPath(value, ['card', 'id']),
    readPath(value, ['data', 'card_id']),
    readPath(value, ['data', 'cardId']),
    readPath(value, ['data', 'card', 'id']),
    readPath(value, ['resource', 'id']),
    readPath(value, ['resource', 'card_id']),
    readPath(value, ['event', 'card_id']),
    readPath(value, ['payload', 'card_id']),
  ];

  for (const candidate of candidates) {
    const text = String(candidate || '').trim();
    if (text) return text;
  }

  return '';
}

function readFieldValue(field: PipefyField) {
  const raw = field.array_value ?? field.report_value ?? field.value;
  if (Array.isArray(raw)) return raw.map((item) => String(item || '').trim()).filter(Boolean)[0] || '';
  return String(raw || '').trim();
}

function extractContractValue(card: PipefyCard) {
  for (const field of card.fields || []) {
    const id = normalize(field.phase_field?.id || field.field?.id || '');
    const label = normalize(field.phase_field?.label || field.field?.label || field.name || '');
    if (!CONTRACT_FIELD_IDS.has(id) && label !== 'contrato' && label !== 'contrato assinado') continue;

    const value = readFieldValue(field);
    if (value) return value;
  }

  return '';
}

async function fetchPipefyCard(cardId: string): Promise<PipefyCard> {
  const token = readEnv('PIPEFY_TOKEN');
  if (!token) throw new Error('PIPEFY_TOKEN ausente.');

  const query = `
    query ContractCard($cardId: ID!) {
      card(id: $cardId) {
        id
        title
        url
        pipe { id name }
        current_phase { id name }
        fields {
          name
          value
          report_value
          array_value
          phase_field { id label }
        }
      }
    }
  `;

  const response = await fetch('https://api.pipefy.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query, variables: { cardId } }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.errors?.length) {
    throw new Error(payload.errors?.[0]?.message || `Pipefy HTTP ${response.status}`);
  }

  if (!payload.data?.card?.id) throw new Error('Card não encontrado no Pipefy.');
  return payload.data.card as PipefyCard;
}

async function upsertContractState(
  supabase: ReturnType<typeof getSupabaseServiceClient>,
  card: PipefyCard,
  contractValue: string,
  contractHash: string | null,
  firstNotifiedAt?: string,
) {
  const now = new Date().toISOString();
  const payload: Record<string, unknown> = {
    card_id: card.id,
    pipe_id: card.pipe?.id || null,
    lead_title: card.title || null,
    contract_url: contractValue || null,
    contract_value_hash: contractHash,
    last_seen_at: now,
    updated_at: now,
  };

  if (firstNotifiedAt) payload.first_notified_at = firstNotifiedAt;

  const { error } = await supabase
    .from('contract_attachment_state')
    .upsert(payload, { onConflict: 'card_id' });

  if (error) throw new Error(`Supabase contract state upsert error: ${error.message}`);
}

export async function POST(request: NextRequest) {
  if (!isAuthorized(request)) {
    await writeAuditLog({
      request,
      eventType: 'webhook',
      eventArea: 'pipefy_contract',
      eventAction: 'field_update',
      status: 'failure',
      errorMessage: 'Não autorizado',
    });
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const cardId = extractCardId(body);
  if (!cardId) {
    await writeAuditLog({
      request,
      eventType: 'webhook',
      eventArea: 'pipefy_contract',
      eventAction: 'field_update',
      status: 'warning',
      errorMessage: 'missing_card_id',
    });
    return NextResponse.json({ ok: true, ignored: 'missing_card_id' });
  }

  try {
    const supabase = getSupabaseServiceClient();
    const card = await fetchPipefyCard(cardId);
    const contractValue = extractContractValue(card);
    const contractHash = contractValue ? hashContractValue(contractValue) : null;

    const { data: previous, error: selectError } = await supabase
      .from('contract_attachment_state')
      .select('card_id,contract_value_hash,first_notified_at')
      .eq('card_id', card.id)
      .maybeSingle();

    if (selectError) throw new Error(`Supabase contract state select error: ${selectError.message}`);

    if (!contractValue) {
      await upsertContractState(supabase, card, '', null);
      await writeAuditLog({
        request,
        eventType: 'webhook',
        eventArea: 'pipefy_contract',
        eventAction: 'field_update',
        status: 'info',
        targetType: 'pipefy_card',
        targetId: card.id,
        targetLabel: card.title || card.id,
        metadata: { notified: false, reason: 'no_contract' },
      });
      await broadcastDashboardChange('contract_change', {
        area: 'contracts',
        targetId: card.id,
        action: 'field_update',
        metadata: { notified: false, reason: 'no_contract' },
      });
      return NextResponse.json({ ok: true, notified: false, reason: 'no_contract' });
    }

    const hadContract = Boolean(previous?.contract_value_hash);
    const shouldNotify = !hadContract;
    const notifiedAt = shouldNotify ? new Date().toISOString() : undefined;

    await upsertContractState(
      supabase,
      card,
      contractValue,
      contractHash,
      notifiedAt || previous?.first_notified_at || undefined,
    );

    if (!shouldNotify) {
      await writeAuditLog({
        request,
        eventType: 'webhook',
        eventArea: 'pipefy_contract',
        eventAction: 'field_update',
        status: 'info',
        targetType: 'pipefy_card',
        targetId: card.id,
        targetLabel: card.title || card.id,
        metadata: { notified: false, reason: 'already_had_contract' },
      });
      await broadcastDashboardChange('contract_change', {
        area: 'contracts',
        targetId: card.id,
        action: 'field_update',
        metadata: { notified: false, reason: 'already_had_contract' },
      });
      return NextResponse.json({ ok: true, notified: false, reason: 'already_had_contract' });
    }

    const eventKey = `${card.id}:${contractHash}`;
    const notification = await sendContractPushNotification(supabase, {
      cardId: card.id,
      title: 'Contrato anexado',
      body: `Contrato anexado no lead "${card.title || card.id}".`,
      url: `/dashboard/contratos?card=${encodeURIComponent(card.id)}`,
      contractUrl: contractValue,
    });

    const { error: eventError } = await supabase.from('contract_notification_events').upsert({
      event_key: eventKey,
      card_id: card.id,
      contract_value_hash: contractHash,
      lead_title: card.title || null,
      contract_url: contractValue,
      sent_count: notification.sent,
      failed_count: notification.failed,
      created_at: notifiedAt,
    }, { onConflict: 'event_key' });

    if (eventError) throw new Error(`Supabase event upsert error: ${eventError.message}`);

    await writeAuditLog({
      request,
      eventType: 'webhook',
      eventArea: 'pipefy_contract',
      eventAction: 'field_update',
      status: 'success',
      targetType: 'pipefy_card',
      targetId: card.id,
      targetLabel: card.title || card.id,
      metadata: { notified: true, sent: notification.sent, failed: notification.failed },
    });
    await broadcastDashboardChange('contract_change', {
      area: 'contracts',
      targetId: card.id,
      action: 'field_update',
      metadata: { notified: true, sent: notification.sent, failed: notification.failed },
    });
    return NextResponse.json({ ok: true, notified: true, ...notification });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Falha no webhook de contrato.';
    await writeAuditLog({
      request,
      eventType: 'webhook',
      eventArea: 'pipefy_contract',
      eventAction: 'field_update',
      status: 'failure',
      targetType: 'pipefy_card',
      targetId: cardId,
      errorMessage: message,
    });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
