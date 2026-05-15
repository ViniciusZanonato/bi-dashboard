import assert from 'node:assert/strict';
import { buildKPIs } from './metrics';
import { PipefyCard } from '../pipefy/types';

function makeCard(params: {
  id: string;
  title: string;
  phase: string;
  confirmed_sale?: boolean;
  passed_realized?: boolean;
  campanha_de_origem?: string;
}): PipefyCard {
  return {
    id: params.id,
    title: params.title,
    created_at: '2026-05-11T00:00:00Z',
    updated_at: '2026-05-11T00:00:00Z',
    current_phase: { name: params.phase },
    assignees: [],
    labels: [],
    fields: [],
    confirmed_sale: params.confirmed_sale ?? false,
    passed_realized: params.passed_realized ?? false,
    campanha_de_origem: params.campanha_de_origem,
  };
}

{
  const closerCards = [
    makeCard({
      id: '1001',
      title: 'Maria Silva',
      phase: 'Inscrição Realizada',
      confirmed_sale: true,
      passed_realized: true,
    }),
    makeCard({
      id: '1002',
      title: 'Maria Silva',
      phase: 'Inscrição Realizada',
      confirmed_sale: true,
      passed_realized: true,
    }),
  ];

  const kpis = buildKPIs([], closerCards, 'extensao');

  assert.equal(kpis.totalLeads, 2);
  assert.equal(kpis.meetingsScheduled, 2);
  assert.equal(kpis.meetingsDone, 2);
  assert.equal(kpis.closedSales, 2);
  assert.equal(kpis.conversionRate, 100);
  assert.equal(kpis.realConversionRate, 100);
}

{
  const kpis = buildKPIs(
    [
      makeCard({
        id: '',
        title: 'Lead Legado',
        phase: 'Reunião Agendada',
      }),
    ],
    [
      makeCard({
        id: '',
        title: 'Lead Legado',
        phase: 'Inscrição Realizada',
        confirmed_sale: true,
        passed_realized: true,
      }),
    ],
    'extensao',
  );

  assert.equal(kpis.totalLeads, 1);
  assert.equal(kpis.closedSales, 1);
}

console.log('metrics.test.ts passed');
