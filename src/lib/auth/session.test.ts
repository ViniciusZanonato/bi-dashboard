import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';

import {
  APP_SESSION_COOKIE,
  APP_SESSION_MAX_AGE_SECONDS,
  createAppSessionToken,
  getAppSession,
} from './session';

process.env.DASHBOARD_PIN_SESSION_SECRET = 'test-session-secret';

const token = createAppSessionToken({
  id: 'profile-1',
  email: 'user@example.com',
  dashboards: ['marketing', 'comercial'],
  canManageUsers: false,
});

const request = new NextRequest('https://bi.example.test/dashboard/marketing', {
  headers: {
    cookie: `${APP_SESSION_COOKIE}=${token}`,
  },
});

const session = getAppSession(request);
assert.equal(session?.id, 'profile-1');
assert.equal(session?.email, 'user@example.com');
assert.equal(typeof session?.jti, 'string');
assert.ok((session?.jti || '').length > 20);
assert.deepEqual(session?.dashboards, ['marketing', 'comercial']);
assert.equal(session?.canManageUsers, false);
assert.equal(APP_SESSION_MAX_AGE_SECONDS, 4 * 60 * 60);

console.log('session.test.ts passed');
