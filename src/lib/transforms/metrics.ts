import { PipefyCard } from '../pipefy/types';
import { KPIData, AlertRule } from '../../types/dashboard';
import { hasHistoryPhase } from '../dashboard/kpi-source';
import { parseRevenueMoney } from '../dashboard/revenue';
import { getLeadIdentity } from './leadIdentity';
import {
  normalizePhase,
  isPhase,
  isPhaseOneOf,
  SDR_PHASES,
  VESTIBULAR_PHASES,
  CLOSER_PHASES,
  WINNER_PHASES,
} from './normalize';

function normalizeFieldName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function extractRevenue(card: PipefyCard): number {
  const explicitValue = parseRevenueMoney(card.valor_negociado);
  if (explicitValue > 0) {
    return explicitValue;
  }

  const revenueField = card.fields.find((field) => {
    if (!field.value) return false;
    const norm = normalizeFieldName(field.name);
    if (norm.includes('nota') || norm.includes('observacao')) return false;
    return norm.includes('negociacao');
  });

  return parseRevenueMoney(revenueField?.value);
}

function dedupeCards(cards: PipefyCard[]): PipefyCard[] {
  const unique = new Map<string, PipefyCard>();

  for (const card of cards) {
    const key = card.id || `${card.title}::${card.current_phase?.name || ''}::${card.created_at || ''}`;
    if (!unique.has(key)) {
      unique.set(key, card);
    }
  }

  return Array.from(unique.values());
}

function checkPassedScheduledByHistory(card: PipefyCard): boolean {
  if (card.passed_scheduled) return true;
  return hasHistoryPhase(card.phases_history_json, [VESTIBULAR_PHASES.AGENDADO, SDR_PHASES.REUNIAO_AGENDADA]);
}

export function buildKPIs(sdrCards: PipefyCard[], closerCards: PipefyCard[], setor: string = 'extensao'): KPIData {
  const allCards = dedupeCards([...sdrCards, ...closerCards]);
  const allLeads = new Set<string>();
  allCards.forEach((card) => allLeads.add(getLeadIdentity(card)));
  const totalLeads = allLeads.size;

  let meetingsScheduled = 0;
  let meetingsDone = 0;
  let noShowCount = 0;
  let inNegotiation = 0;

  if (setor === 'vestibular') {
    const scheduledTitles = new Set<string>();
    const contactStartedTitles = new Set<string>();

    // Fases que confirmam que o lead foi contatado (independente do estado atual)
    const VESTIBULAR_CONTACTED_PHASES = [
      VESTIBULAR_PHASES.CONTATO_ANDAMENTO,
      VESTIBULAR_PHASES.NEGOCIACAO,
      VESTIBULAR_PHASES.NEGOCIACAO_AVANCADA,
      VESTIBULAR_PHASES.AGENDADO,
      VESTIBULAR_PHASES.REAGENDAR,
      VESTIBULAR_PHASES.MATRICULA,
    ];

    allCards.forEach(c => {
      const phase = normalizePhase(c.current_phase.name);
      const leadKey = getLeadIdentity(c);

      // Agendamento: todos que JÁ PASSARAM pela fase Agendado (histórico) OU estão nela agora
      if (phase === VESTIBULAR_PHASES.AGENDADO || checkPassedScheduledByHistory(c)) {
        scheduledTitles.add(leadKey);
      }

      // Contato Efetivado: todos que tiveram contato real —
      // lead_atendeu=SIM (inclui Perdidos que foram atendidos) OU em fase ativa pós-entrada
      if (
        String(c.lead_atendeu || '').toUpperCase() === 'SIM' ||
        VESTIBULAR_CONTACTED_PHASES.includes(phase)
      ) {
        contactStartedTitles.add(leadKey);
      }

      if (phase === VESTIBULAR_PHASES.NEGOCIACAO || phase === VESTIBULAR_PHASES.NEGOCIACAO_AVANCADA) {
        inNegotiation++;
      }
    });

    meetingsScheduled = scheduledTitles.size;
    meetingsDone = contactStartedTitles.size;
  } else {
    // Lógica padrão Extensão (SDR/Closer)
    const scheduledTitles = new Set<string>();
    sdrCards.forEach(c => {
      if (isPhase(c.current_phase.name, SDR_PHASES.REUNIAO_AGENDADA) || checkPassedScheduledByHistory(c)) {
        scheduledTitles.add(getLeadIdentity(c));
      }
    });
    closerCards.forEach(c => {
      scheduledTitles.add(getLeadIdentity(c));
    });
    meetingsScheduled = scheduledTitles.size;

    const realizedTitles = new Set<string>();
    sdrCards.forEach(c => {
      if (c.passed_realized) realizedTitles.add(getLeadIdentity(c));
    });
    closerCards.forEach(c => {
      if (c.passed_realized || !isPhaseOneOf(c.current_phase.name, [CLOSER_PHASES.REUNIAO_AGENDADA, CLOSER_PHASES.PERDIDO])) {
        realizedTitles.add(getLeadIdentity(c));
      }
    });
    meetingsDone = realizedTitles.size;

    noShowCount = closerCards.filter((c) => isPhase(c.current_phase.name, CLOSER_PHASES.NO_SHOW)).length;
    inNegotiation = closerCards.filter((c) => isPhaseOneOf(c.current_phase.name, [
      CLOSER_PHASES.NEGOCIACAO,
      CLOSER_PHASES.INSCRICAO,
      CLOSER_PHASES.CONTRATO,
      CLOSER_PHASES.FINANCEIRO,
    ])).length;
  }

  const closedSales = allCards.filter((c) =>
    c.confirmed_sale || isPhaseOneOf(c.current_phase.name, WINNER_PHASES)
  ).length;

  const conversionRate = totalLeads > 0 ? (closedSales / totalLeads) * 100 : 0;
  const realConversionRate = meetingsDone > 0 ? (closedSales / meetingsDone) * 100 : 0;

  // Tráfego Pago
  const paidOrigins = ['meta ads', 'whatsapp', 'landing page', 'facebook', 'instagram', 'ads', 'pago'];
  const paidLeads = new Set<string>();
  const effectivePaidLeads = new Set<string>();
  
  for (const card of allCards) {
    const leadKey = getLeadIdentity(card);
    const originVal = (card.campanha_de_origem || '').toLowerCase();

    if (paidOrigins.some(p => originVal.includes(p)) || paidOrigins.some(p => (card.fields.find(f => f.name.toLowerCase().includes('origem'))?.value || '').toLowerCase().includes(p))) {
      paidLeads.add(leadKey);
      
      const phase = normalizePhase(card.current_phase.name);
      const isEffective = 
        phase !== SDR_PHASES.NOVAS_OPORTUNIDADES && 
        phase !== VESTIBULAR_PHASES.NOVAS_OPORTUNIDADES &&
        phase !== 'perdido';

      if (isEffective) effectivePaidLeads.add(leadKey);
    }
  }

  const paidTrafficConversion = paidLeads.size > 0 ? (effectivePaidLeads.size / paidLeads.size) * 100 : 0;

  // No Vestibular, não calculamos receita financeira por lead, focamos em volume
  const totalRevenue = setor === 'vestibular' 
    ? 0 
    : allCards
        .filter((c) => c.confirmed_sale || isPhaseOneOf(c.current_phase.name, WINNER_PHASES))
        .reduce((sum, c) => sum + extractRevenue(c), 0);

  return {
    totalLeads,
    meetingsScheduled,
    meetingsDone,
    closedSales,
    conversionRate,
    realConversionRate,
    paidTrafficConversion,
    totalRevenue,
    noShowCount,
    inNegotiation,
  };
}

export function evaluateAlerts(
  kpis: KPIData,
  funnelMeetingsScheduled: number,
  funnelMeetingsDone: number,
  courses: { courseKey: string; displayName: string; leads: number; conversionRate: number }[]
): AlertRule[] {
  const alerts: AlertRule[] = [];

  alerts.push({
    id: 'LOW_CONVERSION',
    severity: 'critical',
    message: `Conversão geral abaixo de 10% (atual: ${kpis.conversionRate.toFixed(1)}%)`,
    triggered: kpis.conversionRate < 10 && kpis.totalLeads > 10,
  });

  const noShowRate =
    funnelMeetingsScheduled > 0 ? kpis.noShowCount / funnelMeetingsScheduled : 0;
  alerts.push({
    id: 'HIGH_NOSHOW',
    severity: 'warning',
    message: `Taxa de no-show acima de 30% (atual: ${(noShowRate * 100).toFixed(0)}%)`,
    triggered: noShowRate > 0.3 && funnelMeetingsScheduled > 5,
  });

  alerts.push({
    id: 'MEETING_DROP',
    severity: 'warning',
    message: 'Reuniões realizadas abaixo de 50% das agendadas',
    triggered:
      funnelMeetingsScheduled > 5 &&
      funnelMeetingsDone < funnelMeetingsScheduled * 0.5,
  });

  courses.forEach((course) => {
    if (course.conversionRate < 5 && course.leads > 5) {
      alerts.push({
        id: `LOW_COURSE_${course.courseKey}`,
        severity: 'warning',
        message: `Curso "${course.displayName}" com baixa conversão (${course.conversionRate.toFixed(1)}%)`,
        triggered: true,
      });
    }
  });

  return alerts.filter((a) => a.triggered);
}
