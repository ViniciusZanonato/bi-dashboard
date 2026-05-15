export const DEFAULT_VESTIBULAR_META_TOTAL = 150;
export const VESTIBULAR_META_CONFIG_KEY = 'vestibular_total_meta';

export const VESTIBULAR_FRONT_GOALS: Array<{ key: string; label: string }> = [
  { key: 'TRAFEGO_PAGO', label: 'Tráfego Pago' },
  { key: 'ORGANICO', label: 'Orgânico' },
  { key: 'CONTATO_ANTIGO', label: 'Contato Antigo' },
  { key: 'INDIQUE_E_GANHE', label: 'Indique e Ganhe' },
  { key: 'TRANSFERENCIA', label: 'Transferência' },
  { key: 'EVENTOS', label: 'Eventos' },
];

export type VestibularMetaSource = 'config' | 'fallback';

export interface VestibularMetaResolution {
  total: number;
  source: VestibularMetaSource;
  sourceLabel: string;
  sourceDetail: string;
  frontGoals: Record<string, number>;
}

function parsePositiveInteger(value: unknown): number | null {
  const parsed = Number.parseInt(String(value || '').trim(), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return parsed;
}

export function normalizeVestibularFrontKey(value: unknown): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function parseVestibularFrontGoals(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .map(([key, goal]) => [normalizeVestibularFrontKey(key), Math.max(0, Number.parseInt(String(goal || '0'), 10) || 0)])
      .filter(([key]) => Boolean(key))
  );
}

function getConfigFrontGoals(config?: Record<string, string> | null): Record<string, number> {
  const goals: Record<string, number> = {};
  Object.entries(config || {}).forEach(([key, value]) => {
    if (!key.startsWith('meta_segment_')) return;
    goals[normalizeVestibularFrontKey(key.replace('meta_segment_', ''))] = Math.max(0, Number.parseInt(String(value || '0'), 10) || 0);
  });
  return goals;
}

export function resolveVestibularMeta(
  config?: Record<string, string> | null,
  tvSettings?: { vestibularGoalTotal?: number; vestibularFrontGoals?: Record<string, number> } | null
): VestibularMetaResolution {
  const tvGoal = parsePositiveInteger(tvSettings?.vestibularGoalTotal);
  const tvFrontGoals = parseVestibularFrontGoals(tvSettings?.vestibularFrontGoals);
  if (tvGoal) {
    return {
      total: tvGoal,
      source: 'config',
      sourceLabel: 'Config TV',
      sourceDetail: 'dashboard/config > TV > Vestibular',
      frontGoals: tvFrontGoals,
    };
  }

  const configured = parsePositiveInteger(config?.[VESTIBULAR_META_CONFIG_KEY]);
  if (configured) {
    return {
      total: configured,
      source: 'config',
      sourceLabel: 'Planilha config',
      sourceDetail: VESTIBULAR_META_CONFIG_KEY,
      frontGoals: Object.keys(tvFrontGoals).length > 0 ? tvFrontGoals : getConfigFrontGoals(config),
    };
  }

  return {
    total: DEFAULT_VESTIBULAR_META_TOTAL,
    source: 'fallback',
    sourceLabel: 'Fallback interno',
    sourceDetail: `${VESTIBULAR_META_CONFIG_KEY} ausente ou invalido`,
    frontGoals: Object.keys(tvFrontGoals).length > 0 ? tvFrontGoals : getConfigFrontGoals(config),
  };
}
