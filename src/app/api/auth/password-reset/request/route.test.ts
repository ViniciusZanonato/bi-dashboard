import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';

import {
  PASSWORD_RESET_PATH,
  buildPasswordResetRedirectTo,
  handlePasswordResetRequest,
  type PasswordResetRequestRouteDeps,
} from './route';

const originalEnv = {
  APP_BASE_URL: process.env.APP_BASE_URL,
  NEXT_PUBLIC_APP_BASE_URL: process.env.NEXT_PUBLIC_APP_BASE_URL,
  SITE_URL: process.env.SITE_URL,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL,
  VERCEL_URL: process.env.VERCEL_URL,
  NODE_ENV: process.env.NODE_ENV,
};

const makeRequest = (body: Record<string, unknown>) =>
  new NextRequest('https://api.internal.test/api/auth/password-reset/request', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'https://evil.example',
    },
    body: JSON.stringify(body),
  });

const buildDeps = (
  auditCalls: Array<Record<string, unknown>>,
  resetCalls: Array<{ email: string; redirectTo: string }>
): PasswordResetRequestRouteDeps => ({
  checkRateLimit: async () => true,
  getSupabase: () =>
    ({
      from: (table: string) => {
        assert.equal(table, 'profiles');
        return {
          select: () => ({
            eq: (column: string, value: string) => ({
              maybeSingle: async () => {
                assert.equal(column, 'email');
                assert.equal(value, 'user@example.com');
                return {
                  data: {
                    id: 'profile-1',
                    email: 'user@example.com',
                    login: 'user@example.com',
                    name: 'User',
                    active: true,
                  },
                  error: null,
                };
              },
            }),
          }),
        };
      },
      auth: {
        admin: {
          createUser: async () => ({
            data: { user: { id: 'auth-user-1' } },
            error: null,
          }),
        },
      },
    }) as ReturnType<typeof import('@/lib/supabase/server').getSupabaseServiceClient>,
  getPublicSupabase: () =>
    ({
      auth: {
        resetPasswordForEmail: async (email: string, options: { redirectTo: string }) => {
          resetCalls.push({ email, redirectTo: options.redirectTo });
          return { data: {}, error: null };
        },
      },
    }) as ReturnType<typeof import('@supabase/supabase-js').createClient>,
  writeAuditLog: async (input) => {
    auditCalls.push(input as unknown as Record<string, unknown>);
  },
  buildRedirectTo: (request) => buildPasswordResetRedirectTo(request),
});

async function main() {
  process.env.APP_BASE_URL = 'https://canonical.example.com/';
  process.env.NEXT_PUBLIC_APP_BASE_URL = '';
  process.env.SITE_URL = '';
  process.env.NEXT_PUBLIC_SITE_URL = '';
  process.env.VERCEL_PROJECT_PRODUCTION_URL = '';
  process.env.VERCEL_URL = '';
  process.env.NODE_ENV = 'production';

  {
    const auditCalls: Array<Record<string, unknown>> = [];
    const resetCalls: Array<{ email: string; redirectTo: string }> = [];

    const response = await handlePasswordResetRequest(makeRequest({ email: 'user@example.com' }), buildDeps(auditCalls, resetCalls));
    const payload = await response.json();

    assert.equal(response.status, 200);
    assert.equal(payload.ok, true);
    assert.deepEqual(resetCalls, [
      {
        email: 'user@example.com',
        redirectTo: `https://canonical.example.com${PASSWORD_RESET_PATH}`,
      },
    ]);

    const successAudit = auditCalls.find((entry) => entry.status === 'success');
    assert.ok(successAudit);
    assert.deepEqual(successAudit?.metadata, { redirectPath: PASSWORD_RESET_PATH });
    assert.equal(JSON.stringify(successAudit).includes('evil.example'), false);
    assert.equal(JSON.stringify(successAudit).includes('redirectTo'), false);
  }

  {
    delete process.env.APP_BASE_URL;

    assert.throws(
      () => buildPasswordResetRedirectTo(makeRequest({ email: 'user@example.com' })),
      /Base canonica do app nao configurada/
    );
  }

  console.log('password reset request route test passed');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => {
    process.env.APP_BASE_URL = originalEnv.APP_BASE_URL;
    process.env.NEXT_PUBLIC_APP_BASE_URL = originalEnv.NEXT_PUBLIC_APP_BASE_URL;
    process.env.SITE_URL = originalEnv.SITE_URL;
    process.env.NEXT_PUBLIC_SITE_URL = originalEnv.NEXT_PUBLIC_SITE_URL;
    process.env.VERCEL_PROJECT_PRODUCTION_URL = originalEnv.VERCEL_PROJECT_PRODUCTION_URL;
    process.env.VERCEL_URL = originalEnv.VERCEL_URL;
    process.env.NODE_ENV = originalEnv.NODE_ENV;
  });
