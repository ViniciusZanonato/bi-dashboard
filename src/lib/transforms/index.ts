import { PipefyCard } from '../pipefy/types';
import { DashboardData } from '../../types/dashboard';
import { shouldIgnoreCard } from './normalize';
import { buildKPIs, evaluateAlerts } from './metrics';
import { buildFunnel } from './funnel';
import { buildSellerStats } from './sellers';
import { buildCourseStats } from './courses';
import { buildDailyRhythm } from './rhythm';
import { buildCityCounts } from './cities';
import { buildLeadOriginStats } from './origins';
import { filterByPeriod, filterByCourses } from './filters';
import { buildRecentSales } from './recent';
import { buildCampaignStats } from './campaigns';
import { ensureSupportedDashboardSetor } from '../dashboard/setor-contract';

import { buildLossReasonStats } from './loss';
import { buildSegmentStats } from './segments';
import { buildSegmentConversion } from './segmentConversion';
import { buildLeadTrend } from './trend';

const SEGMENT_META_LABELS: Record<string, string> = {
  trafego_pago: 'Tráfego Pago',
  organico: 'Orgânico',
  contato_antigo: 'Contato Antigo',
  indique_e_ganhe: 'Indique e Ganhe',
  transferencia: 'Transferência',
  eventos: 'Eventos',
};

function resolveSegmentMetaLabel(rawKey: string): string {
  const normalizedKey = rawKey
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  return SEGMENT_META_LABELS[normalizedKey] ?? rawKey.replace(/_/g, ' ');
}

export function buildDashboardData(
  allCardsRaw: PipefyCard[],
  config: Record<string, string> = {},
  metaRows: any[] = [],
  setor: string = 'extensao'
): DashboardData {
  const supportedSetor = ensureSupportedDashboardSetor(setor);
  const monthFilter = config['filter_period'] || ''; 
  const hiddenCourses = config['hidden_courses'] ? config['hidden_courses'].split(',') : [];

  // Extensão usa o snapshot atual completo do funil.
  // O filtro de período por data de criação removia leads antigos ainda ativos.
  let allCards = supportedSetor === 'extensao'
    ? allCardsRaw
    : filterByPeriod(allCardsRaw, monthFilter);

  if (hiddenCourses.length > 0) {
    allCards = filterByCourses(allCards, hiddenCourses);
  }

  const sdrCards: PipefyCard[] = [];
  const closerCards: PipefyCard[] = [];

  if (supportedSetor === 'vestibular') {
    sdrCards.push(...allCards);
  } else {
    for (const card of allCards) {
      const pipeName = (card.pipe?.name || '').toLowerCase();
      const isCloserByPipe = pipeName.includes('closer');
      const isSdrByPipe = pipeName.includes('sdr');
      const isCloserBySignal =
        !!String(card.responsavel_fechamento || '').trim() ||
        card.passed_realized ||
        card.confirmed_sale;

      if (isCloserByPipe || (!isSdrByPipe && isCloserBySignal)) {
        closerCards.push(card);
      } else {
        sdrCards.push(card);
      }
    }
  }

  const filteredForCities = allCards.filter((c) => !shouldIgnoreCard(c));
  
  const kpis = buildKPIs(sdrCards, closerCards, supportedSetor);
  const funnel = buildFunnel(sdrCards, closerCards, supportedSetor);
  const sellers = buildSellerStats(sdrCards, closerCards, supportedSetor);
  const courses = buildCourseStats(sdrCards, closerCards);
  const dailyRhythm = buildDailyRhythm(sdrCards, closerCards, supportedSetor);
  const cities = buildCityCounts(filteredForCities);
  const leadOrigins = buildLeadOriginStats(sdrCards, closerCards);
  const recentSales = buildRecentSales(closerCards);
  const lossReasons = buildLossReasonStats(sdrCards, closerCards);
  const segments = buildSegmentStats(sdrCards, closerCards);
  
  // Metas do Vestibular
  const totalMeta = parseInt(config['vestibular_total_meta'] || '150', 10);
  const segmentMetas: Record<string, number> = {};
  Object.keys(config).forEach(key => {
    if (key.startsWith('meta_segment_')) {
      const segmentName = resolveSegmentMetaLabel(key.replace('meta_segment_', ''));
      segmentMetas[segmentName] = parseInt(config[key], 10);
    }
  });

  const segmentConversion = buildSegmentConversion(allCards, totalMeta, segmentMetas);
  
  const leadTrend = buildLeadTrend(sdrCards);
  const campaigns = buildCampaignStats(allCards, metaRows);

  const meetingsScheduled = funnel
    .filter((f) => f.displayName.includes('Agendada') || f.displayName.includes('agendada') || f.displayName.includes('Agendado'))
    .reduce((s, f) => s + f.count, 0);

  const meetingsDone = funnel
    .filter((f) => f.displayName.includes('Realizada') || f.displayName.includes('Andamento'))
    .reduce((s, f) => s + f.count, 0);

  const alerts = evaluateAlerts(kpis, meetingsScheduled, meetingsDone, courses);

  const publicConfig: Record<string, string> = { ...config };

  return {
    kpis,
    funnel,
    sellers,
    courses,
    dailyRhythm,
    cities,
    leadOrigins,
    alerts,
    recentSales,
    lossReasons,
    segments,
    segmentConversion,
    leadTrend,
    campaigns,
    lastRefreshed: new Date().toISOString(),
    config: publicConfig,
  };
}
