import assert from 'node:assert/strict';
import { buildDashboardData } from './index';
import { PipefyCard } from '../pipefy/types';

function makeVestibularCard(params: {
  id: string;
  title: string;
  courseLabel: string;
  origin: string;
  phase?: string;
  confirmedSale?: boolean;
  createdAt?: string;
}): PipefyCard {
  return {
    id: params.id,
    title: params.title,
    created_at: params.createdAt ?? '2026-05-11T00:00:00Z',
    updated_at: '2026-05-11T00:00:00Z',
    current_phase: { name: params.phase ?? 'Agendado' },
    assignees: [],
    labels: [{ name: params.courseLabel }],
    fields: [
      { name: 'Origem do lead', value: params.origin },
      { name: 'etiquetas', value: params.courseLabel },
    ],
    confirmed_sale: params.confirmedSale ?? false,
  };
}

const dashboard = buildDashboardData(
  [
    makeVestibularCard({
      id: 'hidden-afe',
      title: 'Lead oculto',
      courseLabel: 'AFE',
      origin: 'Meta Ads',
    }),
    makeVestibularCard({
      id: 'visible-organic',
      title: 'Lead organico',
      courseLabel: 'MBA Business Intuition',
      origin: 'Orgânico',
    }),
    makeVestibularCard({
      id: 'visible-paid',
      title: 'Lead pago',
      courseLabel: 'MBA Business Intuition',
      origin: 'Meta Ads',
      phase: 'Matrícula Pré-Matrícula',
      confirmedSale: true,
    }),
    makeVestibularCard({
      id: 'old-visible',
      title: 'Lead antigo',
      courseLabel: 'MBA Business Intuition',
      origin: 'Orgânico',
      createdAt: '2026-04-10T00:00:00Z',
    }),
  ],
  {
    filter_period: '01/05/2026 a 31/05/2026',
    hidden_courses: 'AFE, ESCOLA DE NEGÓCIOS',
    vestibular_total_meta: '210',
    meta_segment_trafego_pago: '77',
    meta_segment_organico: '12',
  },
  [],
  'vestibular',
);

assert.deepStrictEqual(
  dashboard.courses.map((course) => course.displayName),
  ['MBA Business Intuition'],
);

assert.equal(dashboard.kpis.totalLeads, 2);
assert.equal(dashboard.config?.filter_period, '01/05/2026 a 31/05/2026');
assert.equal(dashboard.config?.vestibular_total_meta, '210');

const segmentMetaByName = new Map(
  dashboard.segmentConversion.map((segment) => [segment.segment, segment.meta]),
);

assert.equal(segmentMetaByName.get('Tráfego Pago'), 77);
assert.equal(segmentMetaByName.get('Orgânico'), 12);

console.log('index.test.ts passed');
