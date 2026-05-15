import assert from 'node:assert/strict';
import { buildCampaignStats } from './campaigns';
import { PipefyCard } from '../pipefy/types';

function makeCard(params: {
  id?: string;
  title: string;
  campaign?: string;
  phase?: string;
  confirmed_sale?: boolean;
  updated_at?: string;
}): PipefyCard {
  return {
    id: params.id ?? '',
    title: params.title,
    created_at: '2026-05-11T00:00:00Z',
    updated_at: params.updated_at ?? '2026-05-11T00:00:00Z',
    current_phase: { name: params.phase ?? 'novas oportunidades' },
    assignees: [],
    labels: [],
    fields: [],
    confirmed_sale: params.confirmed_sale ?? false,
    campanha_de_origem: params.campaign ?? '',
  };
}

{
  const stats = buildCampaignStats([
    makeCard({
      id: 'card-1',
      title: 'Lead duplicado',
      campaign: 'Meta Ads',
      updated_at: '2026-05-11T10:00:00Z',
    }),
    makeCard({
      id: 'card-1',
      title: 'Lead duplicado',
      phase: 'ganho',
      confirmed_sale: true,
      updated_at: '2026-05-11T12:00:00Z',
    }),
  ]);

  assert.deepStrictEqual(stats, [
    {
      campaign: 'Meta Ads',
      leads: 1,
      conversions: 1,
      conversionRate: 100,
    },
  ]);
}

{
  const stats = buildCampaignStats([
    makeCard({
      id: 'card-2',
      title: 'Lead fase winner',
      campaign: 'Google Ads',
      phase: 'confirmou participacao',
    }),
  ]);

  assert.deepStrictEqual(stats, [
    {
      campaign: 'Google Ads',
      leads: 1,
      conversions: 1,
      conversionRate: 100,
    },
  ]);
}

{
  const stats = buildCampaignStats([
    makeCard({
      id: 'card-3',
      title: 'Lead contrato',
      campaign: 'Indicação',
      phase: 'contrato assinado',
    }),
  ]);

  assert.deepStrictEqual(stats, [
    {
      campaign: 'Indicação',
      leads: 1,
      conversions: 1,
      conversionRate: 100,
    },
  ]);
}

console.log('campaigns.test.ts passed');
