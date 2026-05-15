import assert from 'node:assert/strict';
import { getOfficialRevenueValue, sumOfficialRevenue } from './revenue';

{
  const lead = {
    valor_negociado: 'R$ 1.234,56',
    valor_venda: 'R$ 9.999,99',
  };

  assert.equal(getOfficialRevenueValue(lead), 1234.56);
}

{
  const lead = {
    valor_venda: 'R$ 800,00',
  };

  assert.equal(getOfficialRevenueValue(lead), 0);
}

{
  const total = sumOfficialRevenue([
    { valor_negociado: '100' },
    { valor_negociado: 'R$ 250,50' },
    { valor_venda: 'R$ 900,00' },
  ]);

  assert.equal(total, 350.5);
}

console.log('revenue.test.ts passed');
