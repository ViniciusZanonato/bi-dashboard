import assert from 'node:assert/strict';
import { buildLeadOriginStats } from './origins';
import { PipefyCard } from '../pipefy/types';

function makeCard(params: {
  id: string;
  title: string;
  origin: string;
  phase?: string;
  confirmed_sale?: boolean;
}): PipefyCard {
  return {
    id: params.id,
    title: params.title,
    created_at: '2026-05-11T00:00:00Z',
    updated_at: '2026-05-11T00:00:00Z',
    current_phase: { name: params.phase ?? 'novas oportunidades' },
    assignees: [],
    labels: [],
    fields: [{ name: 'Origem do lead', value: params.origin }],
    confirmed_sale: params.confirmed_sale ?? false,
  };
}

{
  const stats = buildLeadOriginStats(
    [
      makeCard({
        id: 'lead-a',
        title: 'Lead A',
        origin: 'Google Ads',
      }),
      makeCard({
        id: 'sdr-2',
        title: 'Lead B',
        origin: 'Google Ads',
      }),
    ],
    [
      makeCard({
        id: 'lead-a',
        title: 'Lead A',
        origin: 'Instagram',
        phase: 'inscricao realizada',
        confirmed_sale: true,
      }),
    ],
  );

  const byOrigin = new Map(stats.map((entry) => [entry.origin, entry]));

  assert.deepStrictEqual(byOrigin.get('Instagram'), {
    origin: 'Instagram',
    count: 1,
    leadCount: 0,
    confirmedCount: 1,
    percentage: 50,
  });

  assert.deepStrictEqual(byOrigin.get('Google Ads'), {
    origin: 'Google Ads',
    count: 1,
    leadCount: 1,
    confirmedCount: 0,
    percentage: 50,
  });
}

{
  const stats = buildLeadOriginStats(
    [
      makeCard({
        id: 'sdr-3',
        title: 'Lead C',
        origin: 'Meta Ads',
      }),
    ],
    [
      makeCard({
        id: 'closer-2',
        title: 'Lead D',
        origin: 'Organic',
      }),
    ],
  );

  const byOrigin = new Map(stats.map((entry) => [entry.origin, entry]));

  assert.deepStrictEqual(byOrigin.get('Meta Ads'), {
    origin: 'Meta Ads',
    count: 1,
    leadCount: 1,
    confirmedCount: 0,
    percentage: 50,
  });

  assert.deepStrictEqual(byOrigin.get('Organic'), {
    origin: 'Organic',
    count: 1,
    leadCount: 1,
    confirmedCount: 0,
    percentage: 50,
  });
}

{
  const stats = buildLeadOriginStats(
    [
      makeCard({
        id: 'sdr-4',
        title: 'Maria Silva',
        origin: 'Meta Ads',
      }),
      makeCard({
        id: 'sdr-5',
        title: 'Maria Silva',
        origin: 'Google Ads',
      }),
    ],
    [],
  );

  const byOrigin = new Map(stats.map((entry) => [entry.origin, entry]));

  assert.deepStrictEqual(byOrigin.get('Meta Ads'), {
    origin: 'Meta Ads',
    count: 1,
    leadCount: 1,
    confirmedCount: 0,
    percentage: 50,
  });

  assert.deepStrictEqual(byOrigin.get('Google Ads'), {
    origin: 'Google Ads',
    count: 1,
    leadCount: 1,
    confirmedCount: 0,
    percentage: 50,
  });
}

{
  const stats = buildLeadOriginStats(
    [
      makeCard({
        id: '',
        title: 'Lead Legado',
        origin: 'Meta Ads',
      }),
    ],
    [
      makeCard({
        id: '',
        title: 'Lead Legado',
        origin: 'Instagram',
        phase: 'inscricao realizada',
        confirmed_sale: true,
      }),
    ],
  );

  assert.deepStrictEqual(stats, [
    {
      origin: 'Instagram',
      count: 1,
      leadCount: 0,
      confirmedCount: 1,
      percentage: 100,
    },
  ]);
}

console.log('origins.test.ts passed');
