import 'server-only';

import { NextRequest } from 'next/server';
import { getAppSession } from '@/lib/auth/session';
import { getTrustedClientIp } from '@/lib/request-ip';
import { getSupabaseServiceClient } from '@/lib/supabase/server';

export type AuditStatus = 'success' | 'failure' | 'warning' | 'info';

export interface AuditLogInput {
  request?: NextRequest | Request;
  actor?: {
    id?: string | null;
    email?: string | null;
    name?: string | null;
  } | null;
  eventType: string;
  eventArea: string;
  eventAction: string;
  status: AuditStatus;
  targetType?: string | null;
  targetId?: string | null;
  targetLabel?: string | null;
  metadata?: Record<string, unknown>;
  errorMessage?: string | null;
}

function readHeader(request: NextRequest | Request | undefined, key: string): string {
  return request?.headers.get(key)?.trim() || '';
}

function getRequestPath(request: NextRequest | Request | undefined): string {
  if (!request) return '';
  if ('nextUrl' in request) return request.nextUrl.pathname;
  try {
    return new URL(request.url).pathname;
  } catch {
    return '';
  }
}

function getRequestIp(request: NextRequest | Request | undefined): string {
  return getTrustedClientIp(request);
}

function sanitizeMetadata(value: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!value) return {};
  const blocked = new Set(['password', 'senha', 'token', 'secret', 'cookie', 'authorization', 'apikey', 'api_key']);
  return Object.fromEntries(
    Object.entries(value).filter(([key]) => !blocked.has(key.toLowerCase()))
  );
}

export async function writeAuditLog(input: AuditLogInput): Promise<void> {
  try {
    const appSession = input.request && 'cookies' in input.request
      ? getAppSession(input.request)
      : null;
    const actor = input.actor || appSession;
    const actorName = actor && 'name' in actor ? actor.name : null;
    const request = input.request;

    const supabase = getSupabaseServiceClient();
    await supabase.from('bi_audit_logs').insert({
      actor_user_id: actor?.id || null,
      actor_email: actor?.email || null,
      actor_name: actorName || null,
      event_type: input.eventType,
      event_area: input.eventArea,
      event_action: input.eventAction,
      status: input.status,
      target_type: input.targetType || null,
      target_id: input.targetId || null,
      target_label: input.targetLabel || null,
      request_path: getRequestPath(request),
      request_method: request?.method || null,
      ip_address: getRequestIp(request),
      user_agent: readHeader(request, 'user-agent') || null,
      metadata: sanitizeMetadata(input.metadata),
      error_message: input.errorMessage || null,
    });
  } catch (error) {
    console.warn('[audit] Falha ao gravar log:', error instanceof Error ? error.message : String(error));
  }
}
