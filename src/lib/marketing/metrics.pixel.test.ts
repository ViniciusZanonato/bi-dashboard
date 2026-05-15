import assert from 'node:assert/strict';

import { getMarketingProjectMetrics } from './metrics';
import type { MarketingProject } from './projects';

const projects: MarketingProject[] = [
  {
    id: 'mba-business',
    name: 'MBA Business',
    logoSrc: '',
    sector: 'Extensao',
    labelMatchers: ['MBA'],
    campaignMatchers: ['MBA'],
    adsetMatchers: ['MBA'],
    courseMatchers: ['MBA'],
  },
];

const metrics = getMarketingProjectMetrics(
  [
    {
      campaign_name: 'MBA 2026',
      adset_name: 'MBA RS',
      impressions: '1000',
      clicks: '100',
      actions: JSON.stringify([{ action_type: 'lead', value: 10 }]),
      date_start: '2026-05-01',
    },
  ],
  [
    { curso_etiqueta: 'MBA Business Intuition', origem_lead: 'Landing Page', data_criacao: '2026-05-02' },
    { curso_etiqueta: 'MBA Business Intuition', origem_lead: 'Landing Page', data_criacao: '2026-05-03' },
  ],
  [],
  projects,
  [
    {
      pixelId: '999',
      pixelName: 'MBA 2026',
      accountName: 'Example | Extensao',
      eventName: 'PageView',
      count: 6121,
      dateStart: '2026-05-01',
      dateEnd: '2026-05-14',
      lastFiredTime: '2026-05-14T10:00:00+0000',
    },
    {
      pixelId: '999',
      pixelName: 'MBA 2026',
      accountName: 'Example | Extensao',
      eventName: 'Lead',
      count: 2,
      dateStart: '2026-05-01',
      dateEnd: '2026-05-14',
      lastFiredTime: '2026-05-14T10:00:00+0000',
    },
  ]
);

assert.equal(metrics.length, 1);
assert.equal(metrics[0].totals.pixelPageViews, 6121);
assert.equal(metrics[0].totals.pixelLeads, 2);
assert.equal(metrics[0].trackingReliability.status, 'green');
assert.equal(metrics[0].trackingReliability.pipefyCadastros, 2);

console.log('marketing pixel metrics ok');

const startdayProjects: MarketingProject[] = [
  {
    id: 'startday',
    name: 'STARTDAY',
    logoSrc: '',
    sector: 'Vestibular',
    labelMatchers: ['STARTDAY'],
    campaignMatchers: ['STARTDAY'],
    adsetMatchers: ['STARTDAY'],
    courseMatchers: ['STARTDAY'],
  },
];

const [startdayMetrics] = getMarketingProjectMetrics(
  [],
  [
    {
      pipe: 'Vestibular',
      etiquetas: 'STARTDAY',
      origem_lead: 'Landing Page',
      fase: 'MATRÍCULA / PRÉ-MATRICULA',
      data_criacao: '2026-05-02',
      cidade: 'Santa Maria',
    },
    {
      pipe: 'Vestibular',
      etiquetas: 'STARTDAY',
      origem_lead: 'Landing Page',
      fase: 'Reagendado',
      data_criacao: '2026-05-03',
      cidade: 'Santa Maria',
    },
    {
      pipe: 'Vestibular',
      etiquetas: 'STARTDAY',
      origem_lead: 'Instagram',
      fase: 'MATRÍCULA / PRÉ-MATRICULA',
      data_criacao: '2026-05-04',
      cidade: 'Santa Maria',
    },
  ],
  [],
  startdayProjects
);

assert.equal(startdayMetrics.totals.cadastrosLP, 2);
assert.equal(startdayMetrics.totals.inscricoes, 1);
assert.equal(startdayMetrics.cities[0].leads, 2);
assert.equal(startdayMetrics.cities[0].sales, 1);

console.log('marketing startday lp conversion metrics ok');
