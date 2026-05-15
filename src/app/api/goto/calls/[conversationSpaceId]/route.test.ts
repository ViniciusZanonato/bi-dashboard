import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';

import { handleGetGoToCallDetail, type GoToCallDetailRouteDeps } from './route';

const makeRequest = (conversationSpaceId = 'conv-1') =>
  new NextRequest(`https://bi.example.test/api/goto/calls/${conversationSpaceId}`);

const routeParams = (conversationSpaceId = 'conv-1') => ({
  params: Promise.resolve({ conversationSpaceId }),
});

const baseAccess = {
  session: { id: 'user-1', email: 'user@example.com' },
  profile: {},
  access: {
    functionKey: 'colaborador',
    functionLabel: 'Colaborador',
    dashboards: ['goto-extensao'],
    canManageUsers: false,
  },
};

async function main() {
  {
    let touchedProtectedDeps = false;
    const deps: GoToCallDetailRouteDeps = {
      getRequestAccess: async () => ({
        ...baseAccess,
        access: {
          ...baseAccess.access,
          dashboards: ['marketing'],
        },
      }),
      getSupabase: () => {
        touchedProtectedDeps = true;
        throw new Error('Nao deveria consultar Supabase sem permissao.');
      },
      getSyncIntegration: async () => {
        touchedProtectedDeps = true;
        throw new Error('Nao deveria consultar integracao sem permissao.');
      },
      getAccessToken: async () => {
        touchedProtectedDeps = true;
        throw new Error('Nao deveria pedir token sem permissao.');
      },
      fetchReport: async () => {
        touchedProtectedDeps = true;
        throw new Error('Nao deveria buscar relatorio sem permissao.');
      },
      broadcastChange: async () => {
        touchedProtectedDeps = true;
      },
    };

    const response = await handleGetGoToCallDetail(makeRequest(), routeParams(), deps);
    const payload = await response.json();

    assert.equal(response.status, 403);
    assert.equal(payload.ok, false);
    assert.equal(payload.error, 'Sem permissão para detalhes GoTo.');
    assert.equal(touchedProtectedDeps, false);
  }

  {
    const upserts: Array<{ row: Record<string, unknown>; options: Record<string, unknown> }> = [];
    const broadcasts: Array<{ channel: string; payload: Record<string, unknown> }> = [];

    const gotoCallReportsTable = {
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: null, error: null }),
        }),
      }),
      upsert: async (row: Record<string, unknown>, options: Record<string, unknown>) => {
        upserts.push({ row, options });
        return { error: null };
      },
    };

    const deps: GoToCallDetailRouteDeps = {
      getRequestAccess: async () => baseAccess,
      getSupabase: () => ({
        from: (table: string) => {
          assert.equal(table, 'goto_call_reports');
          return gotoCallReportsTable;
        },
      }) as any,
      getSyncIntegration: async () => ({
        connected: true,
        userId: 'sync-user',
        config: { refreshToken: 'redacted' },
      }) as any,
      getAccessToken: async (userId, config) => {
        assert.equal(userId, 'sync-user');
        assert.deepEqual(config, { refreshToken: 'redacted' });
        return 'token-123';
      },
      fetchReport: async (accessToken, conversationSpaceId) => {
        assert.equal(accessToken, 'token-123');
        assert.equal(conversationSpaceId, 'conv-1');
        return { reportId: 'conv-1', durationSeconds: 42 };
      },
      broadcastChange: async (channel, payload) => {
        broadcasts.push({ channel, payload });
      },
    };

    const response = await handleGetGoToCallDetail(makeRequest(), routeParams(), deps);
    const payload = await response.json();

    assert.equal(response.status, 200);
    assert.equal(payload.ok, true);
    assert.equal(payload.cached, false);
    assert.deepEqual(payload.report, { reportId: 'conv-1', durationSeconds: 42 });
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.equal(upserts.length, 1);
    assert.equal(upserts[0]?.row.conversation_space_id, 'conv-1');
    assert.deepEqual(upserts[0]?.row.raw_report_json, { reportId: 'conv-1', durationSeconds: 42 });
    assert.deepEqual(upserts[0]?.options, { onConflict: 'conversation_space_id' });
    assert.deepEqual(broadcasts, [
      {
        channel: 'goto_change',
        payload: {
          area: 'goto_call_reports',
          targetId: 'conv-1',
          action: 'fetch_report',
        },
      },
    ]);
  }

  console.log('goto call detail route authz test passed');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
