import assert from 'node:assert/strict';

import { extractPixelEventCounts } from './pixels';

const nestedPayload = {
  data: [
    {
      aggregation: 'event_total_counts',
      data: [
        { event: 'PageView', count: 6121 },
        { event_name: 'Lead', value: '6' },
      ],
    },
  ],
};

assert.deepEqual(extractPixelEventCounts(nestedPayload), [
  { eventName: 'PageView', count: 6121 },
  { eventName: 'Lead', count: 6 },
]);

const mappedPayload = {
  data: {
    ViewContent: 7520,
    Lead: 121,
  },
};

assert.deepEqual(extractPixelEventCounts(mappedPayload), [
  { eventName: 'ViewContent', count: 7520 },
  { eventName: 'Lead', count: 121 },
]);

const repeatedPayload = {
  data: [
    { event: 'Lead', count: 2 },
    { name: 'Lead', total: 3 },
  ],
};

assert.deepEqual(extractPixelEventCounts(repeatedPayload), [
  { eventName: 'Lead', count: 5 },
]);

console.log('meta pixels ok');
