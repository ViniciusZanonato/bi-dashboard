import { NextRequest, NextResponse } from 'next/server';
import { isApiRequestAuthenticated } from '@/lib/auth/session';
import { writeAuditLog } from '@/lib/audit';

const MAX_QUERY_LENGTH = 10_000; // 10KB max GraphQL query

export async function POST(request: NextRequest) {
  if (!isApiRequestAuthenticated(request)) {
    await writeAuditLog({
      request,
      eventType: 'integration',
      eventArea: 'pipefy',
      eventAction: 'proxy_query',
      status: 'failure',
      errorMessage: 'Não autorizado',
    });
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  }

  const token = process.env.PIPEFY_TOKEN;
  if (!token) {
    await writeAuditLog({
      request,
      eventType: 'integration',
      eventArea: 'pipefy',
      eventAction: 'proxy_query',
      status: 'failure',
      errorMessage: 'PIPEFY_TOKEN ausente.',
    });
    return NextResponse.json({ error: 'Serviço indisponível' }, { status: 503 });
  }

  let body: { query: string; variables?: Record<string, unknown> };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Requisição inválida' }, { status: 400 });
  }

  if (!body.query || typeof body.query !== 'string') {
    return NextResponse.json({ error: 'Query inválida' }, { status: 400 });
  }

  // Guard against oversized queries (DoS / complexity attacks)
  if (body.query.length > MAX_QUERY_LENGTH) {
    return NextResponse.json({ error: 'Query muito longa' }, { status: 413 });
  }

  // Allow read-only queries and the single write operation the dashboard needs.
  const trimmed = body.query.trimStart().toLowerCase();
  const isReadOnlyQuery = trimmed.startsWith('query ');
  const isCreateCommentMutation =
    trimmed.startsWith('mutation ') &&
    /\bcreateComment\b/.test(body.query) &&
    !/\b(moveCardToPhase|updateCardField|delete|destroy|update|createCard|createPhase)\b/i.test(body.query.replace(/\bcreateComment\b/g, ''));

  if (!isReadOnlyQuery && !isCreateCommentMutation) {
    await writeAuditLog({
      request,
      eventType: 'integration',
      eventArea: 'pipefy',
      eventAction: 'proxy_blocked_operation',
      status: 'warning',
      errorMessage: 'Operação não permitida',
    });
    return NextResponse.json({ error: 'Operação não permitida' }, { status: 403 });
  }

  // Block GraphQL introspection queries
  if (body.query.includes('__schema') || body.query.includes('__type')) {
    return NextResponse.json({ error: 'Introspection não permitida' }, { status: 403 });
  }

  const response = await fetch('https://api.pipefy.com/graphql', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ 
      query: body.query,
      variables: body.variables || {},
    }),
  });

  if (!response.ok) {
    await writeAuditLog({
      request,
      eventType: 'integration',
      eventArea: 'pipefy',
      eventAction: isCreateCommentMutation ? 'proxy_create_comment' : 'proxy_query',
      status: 'failure',
      metadata: { status: response.status },
      errorMessage: 'Erro ao consultar Pipefy',
    });
    return NextResponse.json({ error: 'Erro ao consultar Pipefy' }, { status: response.status });
  }

  const data = await response.json();
  await writeAuditLog({
    request,
    eventType: 'integration',
    eventArea: 'pipefy',
    eventAction: isCreateCommentMutation ? 'proxy_create_comment' : 'proxy_query',
    status: 'success',
    metadata: { operation: isCreateCommentMutation ? 'createComment' : 'query' },
  });
  return NextResponse.json(data);
}
