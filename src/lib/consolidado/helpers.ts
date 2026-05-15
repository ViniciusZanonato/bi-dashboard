/**
 * Helper functions for Consolidado Dashboard
 * Extracted to keep component clean and testable
 */

import {
  canonicalKpiPhase,
  isExtensaoSalePhase,
  isVestibularSalePhase,
  normalizeKpiText,
  parseKpiDate,
  parseMetricMoney,
} from '@/lib/dashboard/kpi-source';

export const normalize = normalizeKpiText;
export const canonicalPhase = canonicalKpiPhase;
export const toMoney = parseMetricMoney;
export const parseDate = (value: unknown) => parseKpiDate(value)?.getTime() || 0;
export const isSaleExt = (phase: string) => isExtensaoSalePhase(phase);
export const isSaleVest = (phase: string) => isVestibularSalePhase(phase);

export const isScheduled = (phase: string, raw: Record<string, any>) =>
  ['sim', 'true', '1', 'yes'].includes(String(raw.passou_por_agendada || '').toLowerCase()) || phase.includes('AGEND');

export const isMeetingDone = (phase: string, raw: Record<string, any>) =>
  ['sim', 'true', '1', 'yes'].includes(String(raw.reuniao_realizada || raw.passou_por_realizada || '').toLowerCase()) || phase.includes('REALIZ');

export const formatCurrencyRounded = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(Math.round(v || 0));
