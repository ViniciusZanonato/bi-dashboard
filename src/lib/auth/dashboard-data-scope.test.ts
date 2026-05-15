import assert from 'node:assert/strict';
import {
  getAllowedDashboardsForLeadsScope,
  inferClientDataScopes,
  parseLeadsAccessScope,
} from './dashboard-data-scope';

assert.equal(parseLeadsAccessScope(undefined), 'all');
assert.equal(parseLeadsAccessScope('extensao'), 'extensao');
assert.equal(parseLeadsAccessScope('vestibular'), 'vestibular');
assert.equal(parseLeadsAccessScope('marketing'), 'marketing');
assert.equal(parseLeadsAccessScope('nope'), 'all');

assert.deepEqual(getAllowedDashboardsForLeadsScope('extensao'), ['extensao', 'consolidado', 'comercial']);
assert.deepEqual(getAllowedDashboardsForLeadsScope('vestibular'), ['vestibular', 'consolidado', 'comercial']);
assert.deepEqual(getAllowedDashboardsForLeadsScope('marketing'), []);
assert.deepEqual(getAllowedDashboardsForLeadsScope('all'), ['consolidado', 'comercial']);

assert.deepEqual(inferClientDataScopes('/dashboard/extensao'), { leads: 'extensao', meta: null });
assert.deepEqual(inferClientDataScopes('/dashboard/vestibular'), { leads: 'vestibular', meta: null });
assert.deepEqual(inferClientDataScopes('/dashboard/marketing'), { leads: null, meta: 'marketing' });
assert.deepEqual(inferClientDataScopes('/dashboard/comercial'), { leads: 'all', meta: 'marketing' });
assert.deepEqual(inferClientDataScopes('/dashboard/config'), { leads: null, meta: null });
assert.deepEqual(inferClientDataScopes('/marketing', 'marketing'), { leads: 'marketing', meta: 'marketing' });

console.log('dashboard-data-scope.test.ts passed');
