import assert from 'node:assert/strict';

import {
  buildTvCourseOptionsFromRows,
  rowMatchesActiveCourses,
  type TvCourseFilterSetting,
  type TvCourseOption,
} from './tv-course-filters';

const baseSetting: TvCourseFilterSetting = {
  excludedKeys: [],
};

const rows = [
  { id: 'mba-multi', curso_etiqueta: 'MBA Business Intuition, Outra Frente', data_criacao: '2026-05-10T10:00:00' },
  { id: 'cdia', curso_etiqueta: 'Esp. CDIA', data_criacao: '2026-05-10T10:00:00' },
];

const courseOptions: TvCourseOption[] = [
  { key: 'MBA_BUSINESS_INTUITION', label: 'MBA Business Intuition', source: 'supabase' },
  { key: 'OUTRA_FRENTE', label: 'Outra Frente', source: 'supabase' },
  { key: 'ESP_CDIA', label: 'Esp. CDIA', source: 'supabase' },
];

const filterRows = (setting: TvCourseFilterSetting) =>
  rows.filter((row) => rowMatchesActiveCourses(row, setting, 'extensao', courseOptions)).map((row) => row.id);

assert.deepEqual(
  filterRows({ ...baseSetting, excludedKeys: ['OUTRA_FRENTE', 'ESP_CDIA'] }),
  ['mba-multi'],
);

assert.deepEqual(
  filterRows({ ...baseSetting, excludedKeys: ['MBA_BUSINESS_INTUITION', 'ESP_CDIA'] }),
  ['mba-multi'],
);

assert.deepEqual(
  filterRows({ ...baseSetting, excludedKeys: ['MBA_BUSINESS_INTUITION', 'OUTRA_FRENTE', 'ESP_CDIA'] }),
  [],
);

assert.deepEqual(
  buildTvCourseOptionsFromRows(rows, 'extensao').some((option) => option.key === 'MBA_BUSINESS_INTUITION'),
  true,
);

console.log('tv settings filters ok');
