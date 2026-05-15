import assert from 'node:assert/strict';

import { countRowsWithoutDate, filterByDateRange } from './helpers';

const rows = [
  { id: 'a', data_criacao: '2026-05-02T10:00:00' },
  { id: 'b', data_criacao: '' },
  { id: 'c', data_criacao: '2026-04-20T10:00:00' },
];

const scoped = filterByDateRange(rows, '2026-05-01', '2026-05-31');
assert.deepEqual(scoped.map((row) => row.id), ['a']);

const allRows = filterByDateRange(rows, '', '');
assert.deepEqual(allRows.map((row) => row.id), ['a', 'b', 'c']);

assert.equal(countRowsWithoutDate(rows), 1);

console.log('vestibular helpers ok');
