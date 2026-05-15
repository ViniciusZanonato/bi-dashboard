import { parseMetricMoney } from './kpi-source';

export type MetaLeadTrackingSource = 'actions' | 'direct' | 'mixed' | 'none';

export type MetaLeadTrackingResult = {
  leads: number;
  isTracked: boolean;
  source: MetaLeadTrackingSource;
};

const LEAD_VALUE_KEYS = ['leads', 'lead', 'resultado_lead', 'result_lead'];
const LEAD_ACTION_HINTS = ['lead', 'onsite_conversion.lead_grouped'];

function normalizeMetaText(value: unknown): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
}

function findValueFromRow(row: Record<string, unknown>, keys: string[]) {
  const normalizedKeys = keys.map((key) => normalizeMetaText(key));

  for (const [rawKey, value] of Object.entries(row)) {
    const normalizedKey = normalizeMetaText(rawKey);
    if (normalizedKeys.some((key) => normalizedKey === key)) return { found: true, value };
  }

  return { found: false, value: '' };
}

function parseActionList(value: unknown): { action_type?: string; value?: unknown }[] {
  if (Array.isArray(value)) return value as { action_type?: string; value?: unknown }[];

  const text = String(value || '').trim();
  if (!text || text[0] !== '[') return [];

  try {
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function isNumericMetric(value: unknown) {
  const raw = String(value ?? '').trim();
  if (!raw) return false;
  const numeric = raw.replace(/[^\d,.-]/g, '');
  if (!numeric) return false;
  return Number.isFinite(parseMetricMoney(value));
}

function getMatchedLeadActions(row: Record<string, unknown>) {
  const hints = LEAD_ACTION_HINTS.map((hint) => normalizeMetaText(hint));

  return ['actions', 'acoes_json'].flatMap((key) => {
    const result = findValueFromRow(row, [key]);
    if (!result.found) return [];

    return parseActionList(result.value).filter((action) => {
      const actionType = normalizeMetaText(action.action_type);
      return hints.some((hint) => actionType === hint || actionType.includes(hint));
    });
  });
}

export function getMetaLeadTracking(row: Record<string, unknown>): MetaLeadTrackingResult {
  const directLead = findValueFromRow(row, LEAD_VALUE_KEYS);
  const directLeads = directLead.found ? parseMetricMoney(directLead.value) : 0;
  const hasDirectLeadMetric = directLead.found && isNumericMetric(directLead.value);

  const matchedActions = getMatchedLeadActions(row);
  const actionLeads = matchedActions.reduce((sum, action) => sum + parseMetricMoney(action.value), 0);
  const hasActionLeadMetric = matchedActions.some((action) => isNumericMetric(action.value));

  const source: MetaLeadTrackingSource =
    hasDirectLeadMetric && hasActionLeadMetric
      ? 'mixed'
      : hasActionLeadMetric
        ? 'actions'
        : hasDirectLeadMetric
          ? 'direct'
          : 'none';

  return {
    leads: Math.max(directLeads, actionLeads),
    isTracked: source !== 'none',
    source,
  };
}
