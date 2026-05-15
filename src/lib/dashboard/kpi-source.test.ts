import assert from 'node:assert/strict';

import {
  buildLeadRowIdentity,
  canonicalKpiPhase,
  countUniqueLeadRows,
  hasHistoryPhase,
  isExtensaoSaleRow,
  isVestibularSaleRow,
  parseKpiDate,
} from './kpi-source';

assert.equal(canonicalKpiPhase('Boleto/Link Enviado'), 'BOLETO LINK ENVIADO');
assert.equal(parseKpiDate('12/05/2026 14:30')?.toISOString(), '2026-05-12T17:30:00.000Z');

assert.equal(
  hasHistoryPhase(JSON.stringify([{ phase: { name: 'Reunião Agendada' } }]), ['REUNIAO AGENDADA']),
  true,
);

assert.equal(
  buildLeadRowIdentity({ card_id: '123', nome_lead: 'Maria' }),
  'card:123',
);

assert.equal(
  countUniqueLeadRows([
    { id: '', nome_lead: 'Maria Silva' },
    { id: '', nome: 'maria silva' },
    { id: '200', nome_lead: 'Maria Silva' },
  ]),
  2,
);

assert.equal(
  isExtensaoSaleRow({ fase: 'Ganho', venda_confirmada: '' }),
  true,
);

assert.equal(
  isVestibularSaleRow({ fase: 'Em negociação', data_matricula: '2026-05-10' }),
  false,
);

assert.equal(
  isVestibularSaleRow({ fase: 'Em negociação', venda_confirmada: 'SIM' }),
  false,
);

assert.equal(
  isVestibularSaleRow({ fase: 'MATRÍCULA / PRÉ-MATRICULA' }),
  true,
);

assert.equal(
  isVestibularSaleRow({ fase: 'Confirmou participação' }),
  false,
);

assert.equal(
  isVestibularSaleRow({ fase: 'Inscrição realizada' }),
  false,
);

assert.equal(
  isVestibularSaleRow({ fase: 'Reagendado' }),
  false,
);

console.log('kpi-source ok');
