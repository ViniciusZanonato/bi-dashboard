import { NextRequest, NextResponse } from 'next/server';
import { writeAuditLog } from '@/lib/audit';
import { createPasswordHash } from '@/lib/auth/password';
import { getAppSession } from '@/lib/auth/session';
import { getSupabaseServiceClient } from '@/lib/supabase/server';
import {
  DashboardKey,
  TV_CONFIG_DASHBOARD_KEYS,
  getFunctionLabel,
  hasAnyTvConfigDashboard,
  normalizeDashboardKeys,
  normalizeFunctionKey,
  resolveProfileAccess,
  serializeRoleAccess,
} from '@/lib/access-control';
import { broadcastDashboardChange } from '@/lib/realtime/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface ManagedProfilePayload {
  id: string;
  email: string;
  name: string;
  avatarUrl: string;
  avatarColor: string;
  pipefyAliases: string[];
  functionKey: string;
  dashboards: DashboardKey[];
  canManageUsers: boolean;
  active: boolean;
  updatedAt: string;
  lastSeenAt: string;
}

const getErrorText = (error: unknown) => {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null) {
    const maybeMessage = (error as { message?: string }).message;
    const maybeDetails = (error as { details?: string }).details;
    if (maybeMessage && maybeDetails) return `${maybeMessage} (${maybeDetails})`;
    if (maybeMessage) return maybeMessage;
  }
  return 'Falha ao acessar perfis no Supabase.';
};

const needsExplicitId = (message: string) => {
  const normalized = message.toLowerCase();
  return (
    normalized.includes('null value in column "id"') ||
    normalized.includes('violates not-null constraint') ||
    normalized.includes("column 'id'") ||
    normalized.includes('column "id"')
  );
};

const isMissingColumnError = (message: string, column: string) => {
  const normalized = message.toLowerCase();
  const normalizedColumn = column.toLowerCase();
  const mentionsMissingColumn = normalized.includes('schema cache') || normalized.includes('does not exist') || normalized.includes('could not find');
  const mentionsColumn = normalized.includes(`'${normalizedColumn}'`) || normalized.includes(`"${normalizedColumn}"`) || normalized.includes(`column ${normalizedColumn}`);
  return mentionsMissingColumn && mentionsColumn;
};

const toManagedProfile = (row: Record<string, unknown>): ManagedProfilePayload => {
  const access = resolveProfileAccess(row);
  return {
    id: String(row.id),
    email: String(row.email || ''),
    name: String(row.name || row.email || 'Sem nome'),
    avatarUrl: String(row.avatar_url || ''),
    avatarColor: String(row.avatar_color || '#6366f1'),
    pipefyAliases: Array.isArray(row.pipefy_responsible_aliases) ? row.pipefy_responsible_aliases.map(String) : [],
    functionKey: access.functionKey,
    dashboards: access.dashboards,
    canManageUsers: access.canManageUsers,
    active: row.active !== false,
    updatedAt: String(row.updated_at || ''),
    lastSeenAt: String(row.last_seen_at || ''),
  };
};

const getCurrentProfile = async (request: NextRequest) => {
  const session = getAppSession(request);
  if (!session) return null;

  const supabase = getSupabaseServiceClient();
  const { data, error } = await supabase
    .from('profiles')
    .select('id,email,login,name,function_key,function_name,dashboard_permissions,can_manage_users,active,role')
    .eq('id', session.id)
    .maybeSingle();

  if (error) throw error;
  if (!data || data.active === false) return null;

  return { supabase, session, profile: data as Record<string, unknown>, access: resolveProfileAccess(data as Record<string, unknown>) };
};

const requireManager = async (request: NextRequest) => {
  const current = await getCurrentProfile(request);
  if (!current) return { response: NextResponse.json({ ok: false, error: 'Não autorizado' }, { status: 401 }) };
  if (!current.access.canManageUsers && !hasAnyTvConfigDashboard(current.access.dashboards)) return { response: NextResponse.json({ ok: false, error: 'Sem permissão para gerenciar usuários.' }, { status: 403 }) };
  return { current };
};

const insertProfileRow = async (payload: Record<string, unknown>) => {
  const supabase = getSupabaseServiceClient();
  const insert = await supabase.from('profiles').insert(payload).select('id').maybeSingle();
  if (!insert.error) return null;

  const firstErrorMessage = getErrorText(insert.error);
  if (!needsExplicitId(firstErrorMessage)) return insert.error;

  const fallbackInsert = await supabase
    .from('profiles')
    .insert({ ...payload, id: crypto.randomUUID() })
    .select('id')
    .maybeSingle();

  return fallbackInsert.error || null;
};

export async function GET(request: NextRequest) {
  try {
    const manager = await requireManager(request);
    if ('response' in manager) return manager.response;

    let result: any = await manager.current.supabase
      .from('profiles')
      .select('id,email,name,avatar_url,avatar_color,pipefy_responsible_aliases,function_key,function_name,dashboard_permissions,can_manage_users,active,updated_at,last_seen_at,role')
      .order('created_at', { ascending: false });

    if (result.error && isMissingColumnError(getErrorText(result.error), 'pipefy_responsible_aliases')) {
      result = await manager.current.supabase
        .from('profiles')
        .select('id,email,name,avatar_url,avatar_color,function_key,function_name,dashboard_permissions,can_manage_users,active,updated_at,last_seen_at,role')
        .order('created_at', { ascending: false });
    }
    if (result.error && isMissingColumnError(getErrorText(result.error), 'last_seen_at')) {
      result = await manager.current.supabase
        .from('profiles')
        .select('id,email,name,avatar_url,avatar_color,function_key,function_name,dashboard_permissions,can_manage_users,active,updated_at,role')
        .order('created_at', { ascending: false });
    }
    if (result.error && isMissingColumnError(getErrorText(result.error), 'avatar_url')) {
      result = await manager.current.supabase
        .from('profiles')
        .select('id,email,name,function_key,function_name,dashboard_permissions,can_manage_users,active,updated_at,last_seen_at,role')
        .order('created_at', { ascending: false });
    }

    if (result.error) throw result.error;

    return NextResponse.json({
      ok: true,
      profiles: (result.data || []).map((row: Record<string, unknown>) => toManagedProfile(row)),
    });
  } catch (error) {
    return NextResponse.json({ ok: false, error: getErrorText(error) }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const manager = await requireManager(request);
    if ('response' in manager) return manager.response;
    if (!manager.current.access.canManageUsers) {
      return NextResponse.json({ ok: false, error: 'Sem permissão para criar usuários.' }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const login = String(body.login || body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const name = String(body.name || '').trim() || login.split('@')[0] || 'Novo usuário';
    const selectedDashboards = normalizeDashboardKeys(body.dashboards);
    const normalizedFunction = normalizeFunctionKey(body.functionKey);

    if (!login || !password || password.length < 8) {
      return NextResponse.json({ ok: false, error: 'Informe login/e-mail e senha com pelo menos 8 caracteres.' }, { status: 400 });
    }
    if (selectedDashboards.length === 0) {
      return NextResponse.json({ ok: false, error: 'Selecione ao menos um dashboard para a conta.' }, { status: 400 });
    }

    const byEmail = await manager.current.supabase.from('profiles').select('id').eq('email', login).maybeSingle();
    if (byEmail.error) throw byEmail.error;
    if (byEmail.data) {
      return NextResponse.json({ ok: false, error: 'Já existe uma conta com este e-mail/login.' }, { status: 409 });
    }

    const passwordPayload = await createPasswordHash(password);
    const roleValue = serializeRoleAccess(normalizedFunction, selectedDashboards);
    const insertError = await insertProfileRow({
      email: login,
      login,
      name,
      role: roleValue,
      function_key: normalizedFunction,
      function_name: getFunctionLabel(normalizedFunction),
      dashboard_permissions: selectedDashboards,
      pipefy_responsible_aliases: [],
      can_manage_users: normalizedFunction === 'admin',
      active: true,
      password: '',
      password_hash: passwordPayload.hash,
      password_salt: passwordPayload.salt,
      password_hash_algorithm: passwordPayload.algorithm,
      password_hash_iterations: passwordPayload.iterations,
    });

    if (insertError) {
      const message = getErrorText(insertError);
      const isSchemaOutdated =
        isMissingColumnError(message, 'password_salt') ||
        isMissingColumnError(message, 'password_hash_algorithm') ||
        isMissingColumnError(message, 'password_hash_iterations') ||
        isMissingColumnError(message, 'login') ||
        isMissingColumnError(message, 'pipefy_responsible_aliases');

      if (isSchemaOutdated) {
        return NextResponse.json(
          { ok: false, error: 'O schema de perfis está desatualizado para o novo auth. Aplique a migration de hardening de senhas e tente novamente.' },
          { status: 409 }
        );
      }
      throw insertError;
    }

    await writeAuditLog({
      request,
      actor: manager.current.session,
      eventType: 'config',
      eventArea: 'users',
      eventAction: 'create',
      status: 'success',
      targetType: 'profile',
      targetLabel: login,
      metadata: { functionKey: normalizedFunction, dashboards: selectedDashboards },
    });
    await broadcastDashboardChange('profile_change', {
      area: 'profiles',
      targetId: login,
      action: 'create',
      metadata: { dashboards: selectedDashboards },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = getErrorText(error);
    const isAuthUsersFk = message.toLowerCase().includes('foreign key') || message.toLowerCase().includes('auth.users');
    return NextResponse.json(
      { ok: false, error: isAuthUsersFk ? 'Seu schema exige vínculo com auth.users. Crie o usuário no Supabase Auth (ou via service role) e depois associe o profile.' : message },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const manager = await requireManager(request);
    if ('response' in manager) return manager.response;

    const body = await request.json().catch(() => ({}));
    const profileId = String(body.id || '').trim();
    const normalizedFunction = normalizeFunctionKey(body.functionKey);
    const normalizedDashboards = normalizeDashboardKeys(body.dashboards);
    const active = body.active !== false;
    const pipefyAliases = Array.isArray(body.pipefyAliases)
      ? body.pipefyAliases.map((alias: unknown) => String(alias || '').trim()).filter(Boolean)
      : [];

    if (!profileId) return NextResponse.json({ ok: false, error: 'id obrigatório.' }, { status: 400 });
    if (profileId === manager.current.session.id) {
      return NextResponse.json({ ok: false, error: 'Não é possível alterar sua própria conta por aqui.' }, { status: 400 });
    }
    if (normalizedDashboards.length === 0 && manager.current.access.canManageUsers) {
      return NextResponse.json({ ok: false, error: 'Selecione ao menos um dashboard para a conta.' }, { status: 400 });
    }

    if (!manager.current.access.canManageUsers) {
      const editableTvKeys = TV_CONFIG_DASHBOARD_KEYS.filter((key) => manager.current.access.dashboards.includes(key));
      if (editableTvKeys.length === 0) {
        return NextResponse.json({ ok: false, error: 'Sem permissão para gerenciar TV.' }, { status: 403 });
      }

      const target = await manager.current.supabase
        .from('profiles')
        .select('id,function_key,dashboard_permissions,role')
        .eq('id', profileId)
        .maybeSingle();
      if (target.error) throw target.error;
      if (!target.data) return NextResponse.json({ ok: false, error: 'Usuário não encontrado.' }, { status: 404 });

      const currentAccess = resolveProfileAccess(target.data as Record<string, unknown>);
      const requestedSet = new Set(normalizedDashboards);
      const nextDashboards = normalizeDashboardKeys([
        ...currentAccess.dashboards.filter((key) => !editableTvKeys.includes(key)),
        ...editableTvKeys.filter((key) => requestedSet.has(key)),
      ]);
      if (nextDashboards.length === 0) {
        return NextResponse.json({ ok: false, error: 'A conta não pode ficar sem permissões.' }, { status: 400 });
      }

      const targetFunction = normalizeFunctionKey(String((target.data as Record<string, unknown>).function_key || 'colaborador'));
      const update = await manager.current.supabase
        .from('profiles')
        .update({
          dashboard_permissions: nextDashboards,
          role: serializeRoleAccess(targetFunction, nextDashboards),
          updated_at: new Date().toISOString(),
        })
        .eq('id', profileId);
      if (update.error) throw update.error;

      await writeAuditLog({
        request,
        actor: manager.current.session,
        eventType: 'config',
        eventArea: 'users',
        eventAction: 'update_tv_permissions',
        status: 'success',
        targetType: 'profile',
        targetId: profileId,
        metadata: { dashboards: nextDashboards, editableTvKeys },
      });
      await broadcastDashboardChange('profile_change', {
        area: 'profiles',
        targetId: profileId,
        action: 'update_tv_permissions',
        metadata: { dashboards: nextDashboards },
      });

      return NextResponse.json({ ok: true });
    }

    const payload: Record<string, unknown> = {
      function_key: normalizedFunction,
      function_name: getFunctionLabel(normalizedFunction),
      dashboard_permissions: normalizedDashboards,
      pipefy_responsible_aliases: pipefyAliases,
      can_manage_users: normalizedFunction === 'admin',
      active,
      role: serializeRoleAccess(normalizedFunction, normalizedDashboards),
      updated_at: new Date().toISOString(),
    };

    let update = await manager.current.supabase.from('profiles').update(payload).eq('id', profileId);
    if (update.error && isMissingColumnError(getErrorText(update.error), 'pipefy_responsible_aliases')) {
      const fallbackPayload = { ...payload };
      delete fallbackPayload.pipefy_responsible_aliases;
      update = await manager.current.supabase.from('profiles').update(fallbackPayload).eq('id', profileId);
    }
    if (update.error) throw update.error;

    await writeAuditLog({
      request,
      actor: manager.current.session,
      eventType: 'config',
      eventArea: 'users',
      eventAction: 'update_permissions',
      status: 'success',
      targetType: 'profile',
      targetId: profileId,
      metadata: { functionKey: normalizedFunction, dashboards: normalizedDashboards, active, pipefyAliases },
    });
    await broadcastDashboardChange('profile_change', {
      area: 'profiles',
      targetId: profileId,
      action: 'update_permissions',
      metadata: { dashboards: normalizedDashboards, active },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ ok: false, error: getErrorText(error) }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const manager = await requireManager(request);
    if ('response' in manager) return manager.response;
    if (!manager.current.access.canManageUsers) {
      return NextResponse.json({ ok: false, error: 'Sem permissão para excluir usuários.' }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const profileId = String(body.id || '').trim();
    if (!profileId) return NextResponse.json({ ok: false, error: 'id obrigatório.' }, { status: 400 });
    if (profileId === manager.current.session.id) {
      return NextResponse.json({ ok: false, error: 'Não é possível excluir sua própria conta.' }, { status: 400 });
    }

    const target = await manager.current.supabase
      .from('profiles')
      .select('id,email,name')
      .eq('id', profileId)
      .maybeSingle();
    if (target.error) throw target.error;
    if (!target.data) return NextResponse.json({ ok: false, error: 'Usuário não encontrado.' }, { status: 404 });

    const deleteResult = await manager.current.supabase
      .from('profiles')
      .delete()
      .eq('id', profileId);
    if (deleteResult.error) throw deleteResult.error;

    await writeAuditLog({
      request,
      actor: manager.current.session,
      eventType: 'config',
      eventArea: 'users',
      eventAction: 'delete',
      status: 'success',
      targetType: 'profile',
      targetId: profileId,
      targetLabel: String((target.data as Record<string, unknown>).email || (target.data as Record<string, unknown>).name || profileId),
    });
    await broadcastDashboardChange('profile_change', {
      area: 'profiles',
      targetId: profileId,
      action: 'delete',
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ ok: false, error: getErrorText(error) }, { status: 500 });
  }
}
