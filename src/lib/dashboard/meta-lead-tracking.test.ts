import assert from 'node:assert/strict';

import { getMetaLeadTracking } from './meta-lead-tracking';

assert.deepEqual(
  getMetaLeadTracking({
    acoes_json: JSON.stringify([{ action_type: 'lead', value: '7' }]),
    spend: '100',
  }),
  { leads: 7, isTracked: true, source: 'actions' },
);

assert.deepEqual(
  getMetaLeadTracking({
    lead: '0',
    spend: '55',
  }),
  { leads: 0, isTracked: true, source: 'direct' },
);

assert.deepEqual(
  getMetaLeadTracking({
    leads_meta: '0',
    spend: '210',
  }),
  { leads: 0, isTracked: false, source: 'none' },
);

assert.deepEqual(
  getMetaLeadTracking({
    lead: '2',
    actions: JSON.stringify([{ action_type: 'onsite_conversion.lead_grouped', value: '3' }]),
  }),
  { leads: 3, isTracked: true, source: 'mixed' },
);

console.log('meta-lead-tracking ok');
