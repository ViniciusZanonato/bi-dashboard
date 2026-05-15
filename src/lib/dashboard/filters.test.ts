import assert from 'node:assert/strict';

import {
  buildMultiValueFilterOptions,
  countRowsWithoutDate,
  filterByDateRange,
  leadAdset,
  leadCampaign,
  leadCourse,
  leadCourseValues,
  leadMatchesSelectedCourses,
} from './filters';

const rows = [
  { id: 'a', date: new Date('2026-05-02T10:00:00') },
  { id: 'b', date: null },
  { id: 'c', date: new Date('2026-04-20T10:00:00') },
];

const scoped = filterByDateRange(rows, '2026-05-01', '2026-05-31', (row) => row.date);
assert.deepEqual(scoped.map((row) => row.id), ['a']);

const allRows = filterByDateRange(rows, '', '', (row) => row.date);
assert.deepEqual(allRows.map((row) => row.id), ['a', 'b', 'c']);

assert.equal(countRowsWithoutDate(rows, (row) => row.date), 1);

assert.equal(
  leadCampaign({ campanha_de_origem: '', origem_lead: 'Meta Ads' }),
  'Não informado'
);

assert.equal(
  leadCampaign({ utm_campaign: 'Vest 2026 - RS' }),
  'Vest 2026 - RS'
);

assert.equal(
  leadAdset({ utm_content: 'adset-rs-porto-alegre' }),
  'adset-rs-porto-alegre'
);

const multiCourseLead = {
  curso_etiqueta: 'MBA Business Intuition, Outra Frente',
  etiquetas: 'MBA Business Intuition',
};

assert.deepEqual(leadCourseValues(multiCourseLead), ['MBA Business Intuition', 'Outra Frente']);
assert.equal(leadCourse(multiCourseLead), 'MBA Business Intuition');
assert.equal(leadMatchesSelectedCourses(multiCourseLead, new Set(['MBA Business Intuition'])), true);
assert.equal(leadMatchesSelectedCourses(multiCourseLead, new Set(['Esp. CDIA'])), false);

const options = buildMultiValueFilterOptions([
  multiCourseLead,
  { curso_etiqueta: 'MBA Business Intuition; Esp. CDIA' },
  { curso_final: 'Não informado' },
], leadCourseValues);

assert.deepEqual(options, [
  { id: 'MBA Business Intuition', label: 'MBA Business Intuition', count: 2 },
  { id: 'Esp. CDIA', label: 'Esp. CDIA', count: 1 },
  { id: 'Não informado', label: 'Não informado', count: 1 },
  { id: 'Outra Frente', label: 'Outra Frente', count: 1 },
]);

console.log('dashboard filters ok');
