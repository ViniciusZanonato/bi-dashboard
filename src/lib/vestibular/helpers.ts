/**
 * Helper functions for Vestibular Dashboard
 * Extracted to keep component clean and testable
 */

import {
  canonicalKpiPhase,
  getCreatedLeadDate,
  isVestibularSaleRow,
  isYes as isYesValue,
  parseKpiDate,
} from '@/lib/dashboard/kpi-source';

export const normalize = (value: unknown) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();

export const isYes = isYesValue;
export const parseDate = parseKpiDate;

export const phaseOf = (l: any) => canonicalKpiPhase(l.etapa_atual || l.fase);
export const nameOf = (l: any) => String(l.nome_lead || l.nome || 'Lead sem nome');

export const courseOf = (l: any) => {
  const v = String(l.curso_final || l.curso_interesse || l.curso || '').trim();
  return v || 'Não informado';
};

export const originOf = (l: any) => {
  const v = String(l.origem_lead || l.origem || l.campanha_de_origem || '').trim();
  return v || 'Não informado';
};

export const dateOf = (l: any) => parseDate(l.data_reuniao_visita || l.data_prova);

export const isScheduled = (l: any) => isYes(l.passou_por_agendada);
export const isNegotiating = (l: any) => phaseOf(l).includes('NEGOCI');

export const isEnrolled = (l: any) => isVestibularSaleRow(l);

export const fmtDM = (d: Date) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;

export const timeAgo = (d: Date | null): string => {
  if (!d) return '—';
  const diff = Date.now() - d.getTime();
  const h = Math.floor(diff / 3600_000);
  if (h < 1) return `há ${Math.max(1, Math.floor(diff / 60_000))}min`;
  if (h < 24) return `há ${h}h`;
  return `há ${Math.floor(h / 24)}d`;
};

export const toIsoDate = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const currentSemesterStart = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() < 6 ? 0 : 6, 1);
};

export const hasActiveDateRange = (from: string, to: string) => Boolean(from || to);

const createdLeadDate = (lead: any) => getCreatedLeadDate(lead);

export const countRowsWithoutDate = (list: any[]) =>
  list.reduce((count, lead) => count + (createdLeadDate(lead) ? 0 : 1), 0);

export const filterByDateRange = (
  list: any[],
  from: string,
  to: string,
  options: { includeRowsWithoutDate?: boolean } = {}
) => {
  if (!hasActiveDateRange(from, to)) return list;
  const { includeRowsWithoutDate = false } = options;
  const fromTs = from ? new Date(`${from}T00:00:00`).getTime() : -Infinity;
  const toTs = to ? new Date(`${to}T23:59:59`).getTime() : Infinity;
  return list.filter((l) => {
    const d = createdLeadDate(l);
    if (!d) return includeRowsWithoutDate;
    const t = d.getTime();
    return t >= fromTs && t <= toTs;
  });
};

export const formatRangeLabel = (from: string, to: string) => {
  if (!from && !to) return 'tudo';
  const fmt = (s: string) => {
    const [y, m, d] = s.split('-');
    return `${d}/${m}/${y.slice(2)}`;
  };
  if (from && to) return `${fmt(from)} — ${fmt(to)}`;
  if (from) return `desde ${fmt(from)}`;
  return `até ${fmt(to)}`;
};

export const ORIGIN_COLORS = [
  'var(--brand)', '#60a5fa', '#fbbf24', '#34d399', '#a78bfa',
];
