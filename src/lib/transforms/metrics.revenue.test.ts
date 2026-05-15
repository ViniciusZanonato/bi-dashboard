import assert from 'node:assert/strict';
import { extractRevenue } from './metrics';
import { PipefyCard } from '../pipefy/types';

function makeCard(overrides: Partial<PipefyCard> = {}): PipefyCard {
  return {
    id: overrides.id ?? 'card-1',
    title: overrides.title ?? 'Lead teste',
    created_at: overrides.created_at ?? '2026-05-11T00:00:00Z',
    updated_at: overrides.updated_at ?? '2026-05-11T00:00:00Z',
    current_phase: overrides.current_phase ?? { name: 'ganho' },
    assignees: overrides.assignees ?? [],
    labels: overrides.labels ?? [],
    fields: overrides.fields ?? [],
    ...overrides,
  };
}

{
  const card = makeCard({
    valor_negociado: 'R$ 1.234,56',
    fields: [
      { name: 'Valor venda', value: 'R$ 9.999,99' },
      { name: 'Negociação', value: 'R$ 3.000,00' },
    ],
  });

  assert.equal(extractRevenue(card), 1234.56);
}

{
  const card = makeCard({
    valor_negociado: '',
    fields: [
      { name: 'Notas Negociação', value: 'desconto especial' },
      { name: 'Negociação', value: '2500' },
    ],
  });

  assert.equal(extractRevenue(card), 2500);
}

{
  const card = makeCard({
    valor_negociado: '',
    fields: [{ name: 'Valor venda', value: 'R$ 800,00' }],
  });

  assert.equal(extractRevenue(card), 0);
}

console.log('metrics.revenue.test.ts passed');
