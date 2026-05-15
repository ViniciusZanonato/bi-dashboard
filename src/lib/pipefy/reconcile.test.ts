import assert from 'node:assert/strict';

import { mapPipefyAttributionFields } from './reconcile';

const baseCard = {
  id: 'card-1',
  title: 'Lead teste',
  created_at: '2026-05-12T00:00:00Z',
  updated_at: '2026-05-12T00:00:00Z',
  current_phase: { name: 'Novas oportunidades' },
  assignees: [],
  labels: [],
  phases_history: [],
};

{
  const attribution = mapPipefyAttributionFields(
    {
      ...baseCard,
      fields: [
        {
          name: 'Campanha de Origem',
          value: 'Meta | Extensao | Conversao',
          array_value: null,
          field: { id: 'campo_customizado_987', label: 'Campanha de Origem', type: 'short_text' },
        },
        {
          name: 'Conjunto de Anúncios',
          value: 'Adset Porto Alegre',
          array_value: null,
          field: { id: 'campo_customizado_654', label: 'Conjunto de Anúncios', type: 'short_text' },
        },
        {
          name: 'Origem do Lead',
          value: 'Meta Ads',
          array_value: null,
          field: { id: 'campo_customizado_321', label: 'Origem do Lead', type: 'short_text' },
        },
      ],
    },
    'extensao'
  );

  assert.deepStrictEqual(attribution, {
    origem_lead: 'Meta Ads',
    campanha_de_origem: 'Meta | Extensao | Conversao',
    conjunto_anuncios: 'Adset Porto Alegre',
  });
}

{
  const attribution = mapPipefyAttributionFields(
    {
      ...baseCard,
      fields: [
        {
          name: 'campo legado',
          value: 'Vestibular Inverno 2026',
          array_value: null,
          field: { id: 'campanha_de_origem_1', label: 'Qual campanha trouxe o lead?', type: 'short_text' },
        },
        {
          name: 'campo legado 2',
          value: 'Adset Serra',
          array_value: null,
          field: { id: 'conjunto_de_an_ncios_1', label: 'Qual conjunto trouxe o lead?', type: 'short_text' },
        },
      ],
    },
    'vestibular'
  );

  assert.deepStrictEqual(attribution, {
    origem_lead: '',
    campanha_de_origem: 'Vestibular Inverno 2026',
    conjunto_anuncios: 'Adset Serra',
  });
}

console.log('pipefy reconcile ok');
