import { NextRequest, NextResponse } from 'next/server';
import { writeAuditLog } from '@/lib/audit';
import { resolveProfileAccess } from '@/lib/access-control';
import { getAppSession } from '@/lib/auth/session';
import { getSupabaseServiceClient } from '@/lib/supabase/server';

type QueryValue = string | number | boolean | null | undefined;
type QueryRecord = Record<string, QueryValue>;
type MakeMethod = 'GET';

interface MakeProxyPayload {
  endpoint?: string;
  method?: string;
  query?: QueryRecord;
  body?: unknown;
}

interface AuthorizedMakeActor {
  id: string;
  email: string;
  name: string;
}

interface NormalizedMakeRequest {
  endpoint: string;
  logicalEndpoint: 'scenarios.list' | 'teams.get' | 'dlqs.list' | 'analytics.get';
  method: MakeMethod;
  query: QueryRecord;
}

const readEnv = (...keys: string[]) => {
  for (const key of keys) {
    const value = String(process.env[key] || '').trim();
    if (value) return value;
  }
  return '';
};

const getMakeBaseUrl = () => {
  const configured = readEnv('MAKE_ZONE_URL', 'NEXT_PUBLIC_MAKE_ZONE_URL');
  const base = configured || 'https://us1.make.com';
  const withProtocol = /^https?:\/\//i.test(base) ? base : `https://${base}`;
  return withProtocol.replace(/\/+$/, '');
};

const LOGICAL_ENDPOINT_UNKNOWN = 'unknown';
const TEAM_ENDPOINT_PATTERN = /^\/api\/v2\/teams\/(\d+|self)$/;
const ANALYTICS_ENDPOINT_PATTERN = /^\/api\/v2\/analytics\/(\d+|default)$/;
const SCENARIOS_QUERY_KEYS = new Set(['teamId', 'pg[limit]', 'pg[sortBy]', 'pg[sortDir]']);
const DLQ_QUERY_KEYS = new Set(['scenarioId']);
const ANALYTICS_QUERY_KEYS = new Set([
  'teamId',
  'timeframe[dateFrom]',
  'timeframe[dateTo]',
  'pg[limit]',
  'pg[sortBy]',
  'pg[sortDir]',
  'pg[returnTotalCount]',
]);

const parsePayload = async (request: NextRequest) => {
  try {
    return await request.json();
  } catch {
    return {};
  }
};

const getPositiveInteger = (value: QueryValue) => {
  const numeric = Number(value);
  if (!Number.isInteger(numeric) || numeric <= 0) return null;
  return numeric;
};

const assertOnlyAllowedQueryKeys = (query: QueryRecord, allowedKeys: Set<string>) => {
  const invalidKeys = Object.keys(query).filter((key) => !allowedKeys.has(key));
  if (invalidKeys.length > 0) {
    throw new Error(`Query inválida para proxy Make: ${invalidKeys.join(', ')}`);
  }
};

const assertNoBody = (body: unknown) => {
  if (body === undefined || body === null) return;
  throw new Error('Payload não permitido para este endpoint do Make.');
};

const assertDateTime = (value: QueryValue, field: string) => {
  const text = String(value || '').trim();
  if (!text) throw new Error(`Parâmetro obrigatório ausente: ${field}.`);
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Parâmetro inválido: ${field}.`);
  }
  return text;
};

const getResolvedTeamId = (query: QueryRecord) => {
  const explicitTeamId = getPositiveInteger(query.teamId);
  if (explicitTeamId) return explicitTeamId;

  const defaultTeamId = getPositiveInteger(readEnv('MAKE_TEAM_ID'));
  if (defaultTeamId) return defaultTeamId;
  throw new Error('MAKE_TEAM_ID não configurado.');
};

const normalizeMakeRequest = (payload: MakeProxyPayload): NormalizedMakeRequest => {
  const method = String(payload.method || 'GET').trim().toUpperCase();
  if (method !== 'GET') {
    throw new Error('Método HTTP não permitido para proxy Make.');
  }

  const query = { ...(payload.query || {}) } as QueryRecord;
  let endpoint = String(payload.endpoint || '').trim();
  endpoint = endpoint.replace(/\.\.+/g, '').replace(/\/\/+/g, '/');
  assertNoBody(payload.body);

  if (endpoint === '/api/v2/scenarios') {
    assertOnlyAllowedQueryKeys(query, SCENARIOS_QUERY_KEYS);
    query.teamId = getResolvedTeamId(query);

    if (query['pg[limit]'] !== undefined) {
      const limit = getPositiveInteger(query['pg[limit]']);
      if (!limit || limit > 1000) throw new Error('pg[limit] inválido para cenários.');
    }

    if (query['pg[sortBy]'] !== undefined && String(query['pg[sortBy]']) !== 'operations') {
      throw new Error('pg[sortBy] inválido para cenários.');
    }

    if (query['pg[sortDir]'] !== undefined && String(query['pg[sortDir]']).toLowerCase() !== 'desc') {
      throw new Error('pg[sortDir] inválido para cenários.');
    }

    return { endpoint, logicalEndpoint: 'scenarios.list', method: 'GET', query };
  }

  if (endpoint === '/api/v2/dlqs') {
    assertOnlyAllowedQueryKeys(query, DLQ_QUERY_KEYS);
    const scenarioId = getPositiveInteger(query.scenarioId);
    if (!scenarioId) throw new Error('scenarioId inválido.');
    query.scenarioId = scenarioId;
    return { endpoint, logicalEndpoint: 'dlqs.list', method: 'GET', query };
  }

  if (TEAM_ENDPOINT_PATTERN.test(endpoint)) {
    assertOnlyAllowedQueryKeys(query, new Set<string>());
    const teamMatch = endpoint.match(TEAM_ENDPOINT_PATTERN);
    const teamToken = teamMatch?.[1] || '';
    endpoint = teamToken === 'self' ? `/api/v2/teams/${getResolvedTeamId(query)}` : endpoint;
    return { endpoint, logicalEndpoint: 'teams.get', method: 'GET', query: {} };
  }

  if (ANALYTICS_ENDPOINT_PATTERN.test(endpoint)) {
    assertOnlyAllowedQueryKeys(query, ANALYTICS_QUERY_KEYS);
    query.teamId = getResolvedTeamId(query);
    query['timeframe[dateFrom]'] = assertDateTime(query['timeframe[dateFrom]'], 'timeframe[dateFrom]');
    query['timeframe[dateTo]'] = assertDateTime(query['timeframe[dateTo]'], 'timeframe[dateTo]');

    if (query['pg[limit]'] !== undefined) {
      const limit = getPositiveInteger(query['pg[limit]']);
      if (!limit || limit > 200) throw new Error('pg[limit] inválido para analytics.');
    }

    if (query['pg[sortBy]'] !== undefined && String(query['pg[sortBy]']) !== 'errors') {
      throw new Error('pg[sortBy] inválido para analytics.');
    }

    if (query['pg[sortDir]'] !== undefined && String(query['pg[sortDir]']).toLowerCase() !== 'desc') {
      throw new Error('pg[sortDir] inválido para analytics.');
    }

    if (query['pg[returnTotalCount]'] !== undefined) {
      const normalized = String(query['pg[returnTotalCount]']).trim().toLowerCase();
      if (!['true', '1'].includes(normalized)) {
        throw new Error('pg[returnTotalCount] inválido para analytics.');
      }
    }

    if (endpoint === '/api/v2/analytics/default') {
      const defaultOrgId = getPositiveInteger(readEnv('MAKE_ORGANIZATION_ID'));
      if (!defaultOrgId) throw new Error('MAKE_ORGANIZATION_ID não configurado.');
      endpoint = `/api/v2/analytics/${defaultOrgId}`;
    }

    return { endpoint, logicalEndpoint: 'analytics.get', method: 'GET', query };
  }

  throw new Error('Endpoint inválido para proxy Make.');
};

const getAuthorizedMakeActor = async (
  session: { id: string; email: string },
): Promise<AuthorizedMakeActor | null> => {
  const supabase = getSupabaseServiceClient();
  const { data, error } = await supabase
    .from('profiles')
    .select('id,email,name,function_key,function_name,dashboard_permissions,can_manage_users,role,active')
    .eq('id', session.id)
    .maybeSingle();

  if (error) throw error;
  if (!data || data.active === false) return null;

  const access = resolveProfileAccess(data as Record<string, unknown>);
  if (!access.canManageUsers && !access.dashboards.includes('automacoes')) {
    return null;
  }

  return {
    id: String(data.id),
    email: String(data.email || session.email),
    name: String(data.name || data.email || session.email),
  };
};

const logMakeProxyEvent = async (
  request: NextRequest,
  actor: AuthorizedMakeActor | null,
  status: 'success' | 'failure' | 'warning',
  logicalEndpoint: string,
  method: string,
  errorMessage?: string,
  upstreamStatus?: number,
) => {
  await writeAuditLog({
    request,
    actor,
    eventType: 'integration',
    eventArea: 'make',
    eventAction: 'proxy',
    status,
    targetType: 'make_endpoint',
    targetLabel: logicalEndpoint,
    metadata: {
      logicalEndpoint,
      method,
      upstreamStatus: upstreamStatus ?? null,
    },
    errorMessage: errorMessage || null,
  });
};

export async function POST(request: NextRequest) {
  const session = getAppSession(request);
  if (!session) {
    await logMakeProxyEvent(request, null, 'failure', LOGICAL_ENDPOINT_UNKNOWN, 'POST', 'Sessão app ausente ou inválida.');
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  const actor = await getAuthorizedMakeActor(session);
  if (!actor) {
    await logMakeProxyEvent(request, null, 'failure', LOGICAL_ENDPOINT_UNKNOWN, 'POST', 'Usuário sem acesso ao dashboard de automações.');
    return NextResponse.json({ error: 'Sem permissão para usar o proxy do Make.' }, { status: 403 });
  }

  const token = readEnv('MAKE_TOKEN');
  if (!token) {
    await logMakeProxyEvent(request, actor, 'failure', LOGICAL_ENDPOINT_UNKNOWN, 'POST', 'MAKE_TOKEN não configurado.');
    return NextResponse.json({ error: 'MAKE_TOKEN não configurado.' }, { status: 503 });
  }

  const payload = (await parsePayload(request)) as MakeProxyPayload;

  let normalizedRequest: NormalizedMakeRequest;
  try {
    normalizedRequest = normalizeMakeRequest(payload);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Requisição inválida para proxy Make.';
    await logMakeProxyEvent(request, actor, 'warning', LOGICAL_ENDPOINT_UNKNOWN, String(payload.method || 'GET').toUpperCase(), message);
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const url = new URL(`${getMakeBaseUrl()}${normalizedRequest.endpoint}`);
  Object.entries(normalizedRequest.query).forEach(([key, value]) => {
    if (value === undefined || value === null || String(value).trim() === '') return;
    url.searchParams.set(key, String(value));
  });

  const response = await fetch(url.toString(), {
    method: normalizedRequest.method,
    headers: {
      Authorization: `Token ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
  }).catch(() => null);

  if (!response) {
    await logMakeProxyEvent(
      request,
      actor,
      'failure',
      normalizedRequest.logicalEndpoint,
      normalizedRequest.method,
      'Falha ao conectar na API do Make.',
    );
    return NextResponse.json({ error: 'Falha ao conectar na API do Make.' }, { status: 502 });
  }

  const rawText = await response.text();
  let data: unknown = {};
  if (rawText) {
    try {
      data = JSON.parse(rawText);
    } catch {
      data = { message: rawText };
    }
  }

  if (!response.ok) {
    await logMakeProxyEvent(
      request,
      actor,
      'failure',
      normalizedRequest.logicalEndpoint,
      normalizedRequest.method,
      'Erro ao consultar Make API',
      response.status,
    );
    return NextResponse.json(
      {
        error: 'Erro ao consultar Make API',
        status: response.status,
        data,
      },
      { status: response.status }
    );
  }

  await logMakeProxyEvent(request, actor, 'success', normalizedRequest.logicalEndpoint, normalizedRequest.method, undefined, response.status);

  return NextResponse.json(data);
}

