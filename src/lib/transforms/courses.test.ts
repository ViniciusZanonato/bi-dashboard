import assert from 'node:assert/strict';
import { PipefyCard } from '../pipefy/types';
import { buildCourseStats } from './courses';

function makeCard(params: {
  id: string;
  title: string;
  labels?: string[];
  phase?: string;
  origin?: string;
  confirmed_sale?: boolean;
  passed_realized?: boolean;
  created_at?: string;
}): PipefyCard {
  return {
    id: params.id,
    title: params.title,
    created_at: params.created_at ?? '2026-05-11T00:00:00Z',
    updated_at: '2026-05-11T00:00:00Z',
    current_phase: { name: params.phase ?? 'novas oportunidades' },
    assignees: [],
    labels: (params.labels ?? ['AFE']).map((name) => ({ name })),
    fields: [{ name: 'Origem do lead', value: params.origin ?? 'Meta Ads' }],
    confirmed_sale: params.confirmed_sale ?? false,
    passed_realized: params.passed_realized ?? false,
  };
}

{
  const stats = buildCourseStats([], [
    makeCard({
      id: 'closer-1',
      title: 'Lead Homonimo',
      phase: 'inscricao realizada',
      confirmed_sale: true,
      origin: 'Meta Ads',
    }),
    makeCard({
      id: 'closer-2',
      title: 'Lead Homonimo',
      phase: 'inscricao realizada',
      confirmed_sale: true,
      origin: 'Meta Ads',
      created_at: '2026-05-12T00:00:00Z',
    }),
  ]);

  assert.equal(stats.length, 1);
  assert.deepStrictEqual(stats[0], {
    courseKey: 'AFE',
    displayName: 'AFE',
    leads: 2,
    sales: 2,
    meetings: 2,
    revenue: 0,
    averageTicket: 0,
    leadsLandingPage: 0,
    leadsOrganic: 0,
    leadsMetaAds: 2,
    conversionRate: 100,
    originStats: [
      {
        origin: 'Meta Ads',
        count: 2,
        leadCount: 0,
        confirmedCount: 2,
        percentage: 100,
      },
    ],
  });
}

{
  const sameLeadId = 'shared-card';
  const stats = buildCourseStats(
    [
      makeCard({
        id: sameLeadId,
        title: 'Lead Unico',
        phase: 'reuniao agendada',
        origin: 'Landing Page',
      }),
    ],
    [
      makeCard({
        id: sameLeadId,
        title: 'Lead Unico',
        phase: 'inscricao realizada',
        origin: 'Meta Ads',
        confirmed_sale: true,
        passed_realized: true,
      }),
      makeCard({
        id: sameLeadId,
        title: 'Lead Unico',
        phase: 'financeiro realizado',
        origin: 'Meta Ads',
        confirmed_sale: true,
        passed_realized: true,
      }),
    ],
  );

  assert.equal(stats.length, 1);
  assert.equal(stats[0].leads, 1);
  assert.equal(stats[0].sales, 1);
  assert.equal(stats[0].meetings, 1);
  assert.equal(stats[0].conversionRate, 100);
  assert.deepStrictEqual(stats[0].originStats, [
    {
      origin: 'Meta Ads',
      count: 1,
      leadCount: 0,
      confirmedCount: 1,
      percentage: 100,
    },
  ]);
}

console.log('courses.test.ts passed');
