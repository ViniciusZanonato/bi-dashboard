import { KPIData } from '@/types/dashboard';
import { sumOfficialRevenue } from './revenue';
import { DEFAULT_VESTIBULAR_META_TOTAL } from './vestibular-meta';
import {
  VESTIBULAR_CONTACT_PHASE_MARKERS,
  canonicalKpiPhase,
  countUniqueLeadRows,
  hasHistoryPhase,
  isExtensaoSaleRow,
  isVestibularSaleRow,
  isYes,
  normalizeKpiText,
} from './kpi-source';

const PAID_ORIGIN_MARKERS = ['META ADS', 'WHATSAPP', 'LANDING PAGE', 'FACEBOOK', 'INSTAGRAM', 'ADS', 'PAGO'];

export const VESTIBULAR_META_TOTAL = DEFAULT_VESTIBULAR_META_TOTAL;

function dedupeRows(rows: Record<string, any>[]) {
  const map = new Map<string, Record<string, any>>();
  rows.forEach((row, index) => {
    const key = String(row.card_id || row.id || `${row.nome_lead || row.nome || 'lead'}-${index}`).trim();
    if (!map.has(key)) map.set(key, row);
  });
  return Array.from(map.values());
}

function rowHasHistoryPhase(row: Record<string, any>, phaseMatchers: string[]) {
  return hasHistoryPhase(row.phases_history_json, phaseMatchers);
}

function isPaidTraffic(row: Record<string, any>) {
  const text = normalizeKpiText([
    row.origem_lead,
    row.campanha_de_origem,
    row.conjunto_anuncios,
    row.observacao_inicial,
    row.etiquetas,
  ].join(' '));
  return PAID_ORIGIN_MARKERS.some((marker) => text.includes(marker));
}

function isEffectivePaidLead(row: Record<string, any>, setor: 'extensao' | 'vestibular') {
  const phase = canonicalKpiPhase(row.etapa_atual || row.fase);
  if (phase.includes('PERDIDO')) return false;
  if (setor === 'vestibular') {
    return VESTIBULAR_CONTACT_PHASE_MARKERS.some((marker) => phase.includes(marker)) || isYes(row.lead_atendeu);
  }
  return !phase.includes('NOVAS OPORTUNIDADES') && Boolean(phase);
}

function paidTrafficConversion(rows: Record<string, any>[], setor: 'extensao' | 'vestibular') {
  const paid = rows.filter(isPaidTraffic);
  if (paid.length === 0) return 0;
  return (paid.filter((row) => isEffectivePaidLead(row, setor)).length / paid.length) * 100;
}

export function buildExtensaoKpis(rows: Record<string, any>[]): KPIData {
  const list = dedupeRows(rows);
  const totalLeads = countUniqueLeadRows(list);
  const meetingsScheduled = list.filter((row) =>
    isYes(row.passou_por_agendada) ||
    normalizeKpiText(row.etapa_atual || row.fase).includes('AGEND') ||
    rowHasHistoryPhase(row, ['REUNIAO AGENDADA'])
  ).length;
  const meetingsDone = list.filter((row) =>
    isYes(row.passou_por_realizada) ||
    normalizeKpiText(row.etapa_atual || row.fase).includes('REALIZ') ||
    rowHasHistoryPhase(row, ['REUNIAO REALIZADA'])
  ).length;
  const sales = list.filter(isExtensaoSaleRow);
  const closedSales = sales.length;
  const conversionRate = totalLeads > 0 ? (closedSales / totalLeads) * 100 : 0;
  const realConversionRate = meetingsDone > 0 ? (closedSales / meetingsDone) * 100 : 0;
  const noShowCount = list.filter((row) => normalizeKpiText(row.etapa_atual || row.fase).includes('NOSHOW')).length;
  const inNegotiation = list.filter((row) => {
    const phase = normalizeKpiText(row.etapa_atual || row.fase);
    return phase.includes('NEGOCI') || phase.includes('ATENCAO');
  }).length;

  return {
    totalLeads,
    meetingsScheduled,
    meetingsDone,
    closedSales,
    conversionRate,
    realConversionRate,
    paidTrafficConversion: paidTrafficConversion(list, 'extensao'),
    totalRevenue: sumOfficialRevenue(sales),
    noShowCount,
    inNegotiation,
  };
}

export function buildVestibularKpis(rows: Record<string, any>[]): KPIData {
  const list = dedupeRows(rows);
  const totalLeads = countUniqueLeadRows(list);
  const meetingsScheduled = list.filter((row) =>
    isYes(row.passou_por_agendada) ||
    normalizeKpiText(row.etapa_atual || row.fase).includes('AGEND') ||
    rowHasHistoryPhase(row, ['AGEND'])
  ).length;
  const meetingsDone = list.filter((row) => {
    const phase = canonicalKpiPhase(row.etapa_atual || row.fase);
    return isYes(row.lead_atendeu) || VESTIBULAR_CONTACT_PHASE_MARKERS.some((marker) => phase.includes(marker));
  }).length;
  const closedSales = list.filter(isVestibularSaleRow).length;
  const conversionRate = totalLeads > 0 ? (closedSales / totalLeads) * 100 : 0;
  const realConversionRate = meetingsDone > 0 ? (closedSales / meetingsDone) * 100 : 0;
  const inNegotiation = list.filter((row) => normalizeKpiText(row.etapa_atual || row.fase).includes('NEGOCI')).length;

  return {
    totalLeads,
    meetingsScheduled,
    meetingsDone,
    closedSales,
    conversionRate,
    realConversionRate,
    paidTrafficConversion: paidTrafficConversion(list, 'vestibular'),
    totalRevenue: 0,
    noShowCount: 0,
    inNegotiation,
  };
}

export function formatCompactCurrency(value: number) {
  if (value >= 1_000_000) return `R$ ${(Math.trunc((value / 1_000_000) * 100) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}Mi`;
  if (value >= 1_000) return `R$ ${(Math.trunc((value / 1_000) * 10) / 10).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}k`;
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(value || 0);
}
