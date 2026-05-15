import { NextRequest, NextResponse } from 'next/server';
import { writeAuditLog } from '@/lib/audit';
import { forbiddenJson, getAppRequestAccess, unauthorizedJson } from '@/lib/auth/request-access';
import { clearMetaCache } from '@/lib/meta/cache';
import {
  disconnectMetaApiSettings,
  getMetaApiSettingsStatus,
  getMetaApiVersionLabel,
  saveMetaApiSettings,
  testMetaApiSettings,
} from '@/lib/meta/settings';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function getErrorText(error: unknown) {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string') return error;
  return 'Falha ao configurar Meta API.';
}

async function requireAdmin(request: NextRequest) {
  const current = await getAppRequestAccess(request);
  if (!current) return { response: unauthorizedJson() };
  if (!current.access.canManageUsers) {
    return { response: forbiddenJson('Sem permissão para alterar a Meta API.') };
  }
  return { current };
}

export async function GET(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    if ('response' in admin) return admin.response;

    const status = await getMetaApiSettingsStatus();
    return NextResponse.json(
      { ok: true, settings: status, apiVersion: getMetaApiVersionLabel() },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: getErrorText(error) },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    if ('response' in admin) return admin.response;

    const body = await request.json().catch(() => ({}));
    const result = await testMetaApiSettings({
      accessToken: String(body.accessToken || '').trim() || undefined,
      accountHints: String(body.accountHints || '').trim() || undefined,
    });

    await writeAuditLog({
      request,
      actor: admin.current.session,
      eventType: 'config',
      eventArea: 'meta',
      eventAction: 'test_api_settings',
      status: 'success',
      metadata: { accountCount: result.accountCount },
    });

    return NextResponse.json(
      { ok: true, ...result },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: getErrorText(error) },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    if ('response' in admin) return admin.response;

    const body = await request.json().catch(() => ({}));
    const accessToken = String(body.accessToken || '').trim();
    const accountHints = String(body.accountHints || '').trim();
    const enabled = body.enabled !== false;

    await saveMetaApiSettings({
      userId: admin.current.session.id,
      accessToken: accessToken || undefined,
      accountHints,
      enabled,
    });
    clearMetaCache();

    await writeAuditLog({
      request,
      actor: admin.current.session,
      eventType: 'config',
      eventArea: 'meta',
      eventAction: 'update_api_settings',
      status: 'success',
      metadata: { hasNewToken: Boolean(accessToken), hasAccountHints: Boolean(accountHints), enabled },
    });

    return NextResponse.json(
      { ok: true, settings: await getMetaApiSettingsStatus() },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: getErrorText(error) },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    if ('response' in admin) return admin.response;

    await disconnectMetaApiSettings(admin.current.session.id);
    clearMetaCache();

    await writeAuditLog({
      request,
      actor: admin.current.session,
      eventType: 'config',
      eventArea: 'meta',
      eventAction: 'disconnect_api_settings',
      status: 'success',
    });

    return NextResponse.json(
      { ok: true, settings: await getMetaApiSettingsStatus() },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: getErrorText(error) },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
