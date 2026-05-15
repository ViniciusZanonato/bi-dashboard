import { parseRevenueMoney } from './revenue';

export const EXTENSAO_WON_PHASE_MARKERS = [
  'CONFIRMOU PARTICIPACAO',
  'INSCRICAO REALIZADA',
  'CONTRATO ASSINADO',
  'FINANCEIRO REALIZADO',
  'BOLETO LINK ENVIADO',
  'GANHO',
  'MATRICULA REALIZADA',
];

export const VESTIBULAR_CONTACT_PHASE_MARKERS = [
  'CONTATO',
  'NEGOCI',
  'AGEND',
  'REAGEND',
  'MATRIC',
];

export type KpiSetor = 'extensao' | 'vestibular';

export function normalizeKpiText(value: unknown) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
}

export function canonicalKpiPhase(value: unknown) {
  return normalizeKpiText(value)
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
}

export function isYes(value: unknown) {
  return ['sim', 'true', '1', 'yes'].includes(String(value || '').trim().toLowerCase());
}

export function parseKpiDate(raw: unknown): Date | null {
  if (!raw) return null;
  const text = String(raw).trim();
  if (!text) return null;

  const match = text.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:\s+(\d{1,2}):(\d{2}))?$/);
  if (match) {
    const year = Number(match[3].length === 2 ? `20${match[3]}` : match[3]);
    const date = new Date(year, Number(match[2]) - 1, Number(match[1]), Number(match[4] || 0), Number(match[5] || 0));
    return Number.isNaN(date.getTime()) ? null : date;
  }

  const direct = new Date(text);
  return Number.isNaN(direct.getTime()) ? null : direct;
}

export function getCreatedLeadDate(row: Record<string, any>) {
  return (
    parseKpiDate(row.data_criacao) ||
    parseKpiDate(row.created_at) ||
    parseKpiDate(row.data_atualizacao) ||
    parseKpiDate(row.updated_at)
  );
}

export function extractHistoryPhases(rawHistory: unknown): string[] {
  if (!rawHistory) return [];

  try {
    const history = typeof rawHistory === 'string' ? JSON.parse(rawHistory) : rawHistory;
    if (!Array.isArray(history)) return [];

    return history
      .map((entry) => canonicalKpiPhase(entry?.phase?.name || entry?.phase || entry?.name || ''))
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function hasHistoryPhase(rawHistory: unknown, phaseMatchers: string[]) {
  const matchers = phaseMatchers.map((value) => canonicalKpiPhase(value)).filter(Boolean);
  if (matchers.length === 0) return false;

  return extractHistoryPhases(rawHistory).some((phase) =>
    matchers.some((matcher) => phase.includes(matcher)),
  );
}

export function buildLeadRowIdentity(row: Record<string, any>, fallbackIndex?: number) {
  const cardId = String(row.card_id || row.id || '').trim();
  if (cardId) return `card:${cardId}`;

  const name = String(row.nome_lead || row.nome || '').trim().toLowerCase();
  if (name) return `name:${name}`;

  return fallbackIndex === undefined ? '' : `fallback:${fallbackIndex}`;
}

export function countUniqueLeadRows(rows: Record<string, any>[]) {
  const keys = new Set<string>();

  rows.forEach((row, index) => {
    const key = buildLeadRowIdentity(row, index);
    if (key) keys.add(key);
  });

  return keys.size || rows.length;
}

export function isLostPhase(phase: unknown) {
  return canonicalKpiPhase(phase).includes('PERDIDO');
}

export function isExtensaoSalePhase(phase: unknown) {
  const canonical = canonicalKpiPhase(phase);
  if (!canonical || canonical.includes('PERDIDO')) return false;
  return EXTENSAO_WON_PHASE_MARKERS.some((marker) => canonical.includes(marker));
}

export function isVestibularSalePhase(phase: unknown) {
  const canonical = canonicalKpiPhase(phase);
  if (!canonical || canonical.includes('PERDIDO')) return false;
  return canonical.includes('MATRICULA');
}

export function isExtensaoSaleRow(row: Record<string, any>) {
  return isYes(row.venda_confirmada) || isYes(row.confirmed_sale) || isExtensaoSalePhase(row.etapa_atual || row.fase || row.current_phase?.name);
}

export function isVestibularSaleRow(row: Record<string, any>) {
  return isVestibularSalePhase(row.etapa_atual || row.fase || row.current_phase?.name);
}

export function isSaleRow(row: Record<string, any>, setor: KpiSetor) {
  return setor === 'vestibular' ? isVestibularSaleRow(row) : isExtensaoSaleRow(row);
}

export function parseMetricMoney(value: unknown) {
  return parseRevenueMoney(value);
}
