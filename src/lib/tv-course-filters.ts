export type TvCourseScope = 'marketing' | 'vestibular' | 'extensao';

export interface TvCourseOption {
  key: string;
  label: string;
  source: 'fixed' | 'supabase';
}

export interface TvCourseFilterSetting {
  excludedKeys: string[];
}

export const EXTENSAO_FIXED_OPTIONS: TvCourseOption[] = [
  { key: 'AFE', label: 'AFE', source: 'fixed' },
  { key: 'ESCOLA_DE_NEGOCIOS', label: 'Escola de Negócios', source: 'fixed' },
  { key: 'ESP_CDIA', label: 'Esp. CDIA', source: 'fixed' },
  { key: 'ESP_BUSINESS_LAW', label: 'Esp. Business Law', source: 'fixed' },
  { key: 'ESP_ONTOPSICOLOGIA', label: 'Esp. Ontopsicologia', source: 'fixed' },
  { key: 'MBA_BUSINESS_INTUITION', label: 'MBA Business Intuition', source: 'fixed' },
  { key: 'ESP_PEDAGOGIA_OPL', label: 'Esp. Pedagogia OPL', source: 'fixed' },
];

function normalizeText(value: unknown): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function normalizeTvKey(value: unknown): string {
  return normalizeText(value)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function splitCourseValues(value: unknown): string[] {
  return normalizeText(value)
    .split(/[,;|]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function addCourseOption(map: Map<string, TvCourseOption>, value: unknown, source: TvCourseOption['source']) {
  for (const label of splitCourseValues(value)) {
    const key = normalizeTvKey(label);
    if (!key || key.length < 2) continue;
    if (!map.has(key)) map.set(key, { key, label, source });
  }
}

export function buildTvCourseOptionsFromRows<T extends Record<string, any>>(rows: T[], scope: TvCourseScope): TvCourseOption[] {
  const map = scope === 'extensao'
    ? new Map(EXTENSAO_FIXED_OPTIONS.map((option) => [option.key, option]))
    : new Map<string, TvCourseOption>();

  if (scope === 'marketing') return [];

  for (const row of rows) {
    const values = scope === 'vestibular'
      ? [row.curso_interesse, row.curso_final, row.etiquetas]
      : [row.curso_etiqueta, row.curso_final, row.etiquetas];

    values.forEach((value) => addCourseOption(map, value, 'supabase'));
  }

  return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
}

function rowTextMatchesExcluded(values: unknown[], excludedKeys: string[]): boolean {
  if (excludedKeys.length === 0) return false;
  const normalizedValues = values
    .flatMap(splitCourseValues)
    .map(normalizeTvKey)
    .filter(Boolean);
  if (normalizedValues.length === 0) return false;

  return excludedKeys.some((key) => {
    const normalizedKey = normalizeTvKey(key);
    return normalizedValues.some((value) => value === normalizedKey || value.includes(normalizedKey));
  });
}

function courseKeyMatches(value: string, key: string): boolean {
  return value === key || value.includes(key);
}

function rowCourseKeys(row: Record<string, any>, scope: TvCourseScope): string[] {
  const values = scope === 'vestibular'
    ? [row.curso_interesse, row.curso_final, row.etiquetas]
    : [row.curso_etiqueta, row.curso_final, row.etiquetas];

  return values
    .flatMap(splitCourseValues)
    .map(normalizeTvKey)
    .filter(Boolean);
}

export function rowMatchesActiveCourses(
  row: Record<string, any>,
  setting: TvCourseFilterSetting,
  scope: TvCourseScope,
  courseOptions: TvCourseOption[]
): boolean {
  if (setting.excludedKeys.length === 0) return true;
  if (courseOptions.length === 0) {
    const courseValues = scope === 'vestibular'
      ? [row.curso_interesse, row.curso_final, row.etiquetas]
      : [row.curso_etiqueta, row.curso_final, row.etiquetas];
    return !rowTextMatchesExcluded(courseValues, setting.excludedKeys);
  }

  const excludedSet = new Set(setting.excludedKeys.map(normalizeTvKey).filter(Boolean));
  const activeKeys = courseOptions
    .map((option) => normalizeTvKey(option.key))
    .filter((key) => key && !excludedSet.has(key));

  if (activeKeys.length === 0) return false;

  const values = rowCourseKeys(row, scope);
  if (values.length === 0) return false;

  return values.some((value) => activeKeys.some((key) => courseKeyMatches(value, key)));
}
