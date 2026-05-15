import assert from 'node:assert/strict';
import {
  DASHBOARD_SETOR_ALL_ERROR,
  ensureSupportedDashboardSetor,
  parseDashboardRequestSetor,
} from './setor-contract';
import { buildDashboardData } from '../transforms';
import { PipefyCard } from '../pipefy/types';

function makeCard(params: { id: string; title: string; phase: string }): PipefyCard {
  return {
    id: params.id,
    title: params.title,
    created_at: '2026-05-11T00:00:00Z',
    updated_at: '2026-05-11T00:00:00Z',
    current_phase: { name: params.phase },
    assignees: [],
    labels: [],
    fields: [],
  };
}

assert.equal(parseDashboardRequestSetor(undefined), 'extensao');
assert.equal(parseDashboardRequestSetor('vestibular'), 'vestibular');
assert.equal(parseDashboardRequestSetor('all'), 'all');

assert.equal(ensureSupportedDashboardSetor('extensao'), 'extensao');
assert.equal(ensureSupportedDashboardSetor('vestibular'), 'vestibular');

assert.equal(
  buildDashboardData([makeCard({ id: 'ext-1', title: 'Lead Ext', phase: 'Novas Oportunidades' })], {}, [], 'extensao').kpis.totalLeads,
  1,
);

assert.equal(
  buildDashboardData([makeCard({ id: 'vest-1', title: 'Lead Vest', phase: 'Agendado' })], {}, [], 'vestibular').kpis.totalLeads,
  1,
);

assert.throws(
  () => ensureSupportedDashboardSetor('all'),
  (error: unknown) => error instanceof Error && error.message === DASHBOARD_SETOR_ALL_ERROR,
);

assert.throws(
  () => buildDashboardData([makeCard({ id: 'all-1', title: 'Lead All', phase: 'Novas Oportunidades' })], {}, [], 'all'),
  (error: unknown) => error instanceof Error && error.message === DASHBOARD_SETOR_ALL_ERROR,
);

console.log('setor-contract.test.ts passed');
