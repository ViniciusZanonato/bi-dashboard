import assert from 'node:assert/strict';

import { PipefyCard } from '../pipefy/types';
import { buildSellerStats } from './sellers';

function makeCard(params: {
  id: string;
  title: string;
  phase: string;
  assignees?: string[];
  responsavel_fechamento?: string;
  confirmed_sale?: boolean;
  passed_realized?: boolean;
  pipeName?: string;
  valor_negociado?: string;
}): PipefyCard {
  return {
    id: params.id,
    title: params.title,
    created_at: '2026-05-11T00:00:00Z',
    updated_at: '2026-05-11T00:00:00Z',
    current_phase: { name: params.phase },
    assignees: (params.assignees ?? []).map((name) => ({ name })),
    labels: [],
    fields: [],
    pipe: params.pipeName ? { name: params.pipeName } : undefined,
    responsavel_fechamento: params.responsavel_fechamento,
    confirmed_sale: params.confirmed_sale ?? false,
    passed_realized: params.passed_realized ?? false,
    valor_negociado: params.valor_negociado,
  };
}

{
  const stats = buildSellerStats(
    [
      makeCard({
        id: 'sdr-1',
        title: 'Maria Silva',
        phase: 'Reunião Agendada',
        assignees: ['Alice'],
      }),
      makeCard({
        id: 'sdr-2',
        title: 'Maria Silva',
        phase: 'Reunião Agendada',
        assignees: ['Bruno'],
      }),
    ],
    [
      makeCard({
        id: 'sdr-1',
        title: 'Maria Silva',
        phase: 'Inscrição Realizada',
        pipeName: 'Closer',
        responsavel_fechamento: 'Carla',
        confirmed_sale: true,
        passed_realized: true,
      }),
      makeCard({
        id: 'sdr-2',
        title: 'Maria Silva',
        phase: 'Perdido',
        pipeName: 'Closer',
        responsavel_fechamento: 'Diego',
      }),
    ],
  );

  const bySeller = new Map(stats.map((entry) => [entry.name, entry]));

  assert.equal(bySeller.get('Alice')?.leads, 1);
  assert.equal(bySeller.get('Alice')?.sales, 1);
  assert.equal(bySeller.get('Bruno')?.leads, 1);
  assert.equal(bySeller.get('Bruno')?.sales, 0);
}

{
  const stats = buildSellerStats(
    [
      makeCard({
        id: '',
        title: 'Lead Legado',
        phase: 'Reunião Agendada',
        assignees: ['Alice'],
      }),
    ],
    [
      makeCard({
        id: '',
        title: 'Lead Legado',
        phase: 'Inscrição Realizada',
        pipeName: 'Closer',
        responsavel_fechamento: 'Carla',
        confirmed_sale: true,
        passed_realized: true,
      }),
    ],
  );

  assert.deepStrictEqual(stats, [
    {
      name: 'Alice',
      sales: 1,
      revenue: 0,
      meetings: 1,
      noShows: 0,
      leads: 1,
      conversionRate: 100,
      rank: 1,
    },
  ]);
}

console.log('sellers.test.ts passed');
