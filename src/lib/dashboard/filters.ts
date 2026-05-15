import { getCreatedLeadDate, parseKpiDate } from './kpi-source';

export const normalizeFilterText = (value: unknown) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim()
    .replace(/\s+/g, ' ');

export const displayValue = (value: unknown, fallback = 'Não informado') => {
  const text = String(value || '').trim();
  return text || fallback;
};

export const firstListValue = (value: unknown, fallback = 'Não informado') => {
  const text = String(value || '').trim();
  if (!text) return fallback;
  return text.split(/[|,;]+/).map((item) => item.trim()).filter(Boolean)[0] || fallback;
};

export const listValues = (values: unknown[], fallback?: string) => {
  const seen = new Set<string>();
  const result: string[] = [];

  values
    .flatMap((value) => String(value || '').split(/[|,;]+/))
    .map((item) => item.trim())
    .filter(Boolean)
    .forEach((item) => {
      const key = normalizeFilterText(item);
      if (seen.has(key)) return;
      seen.add(key);
      result.push(item);
    });

  return result.length > 0 ? result : (fallback ? [fallback] : []);
};

export const parseDashboardDate = parseKpiDate;

export const toIsoDate = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const currentSemesterStart = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() < 6 ? 0 : 6, 1);
};

export const hasActiveDateRange = (from: string, to: string) => Boolean(from || to);

export const formatRangeLabel = (from: string, to: string) => {
  if (!from && !to) return 'tudo';
  const fmt = (value: string) => {
    const [year, month, day] = value.split('-');
    return `${day}/${month}/${year.slice(2)}`;
  };
  if (from && to) return `${fmt(from)} - ${fmt(to)}`;
  if (from) return `desde ${fmt(from)}`;
  return `até ${fmt(to)}`;
};

export const leadDate = (lead: Record<string, any>) =>
  getCreatedLeadDate(lead);

export const leadCourse = (lead: Record<string, any>) =>
  leadCourseValues(lead)[0] || 'Não informado';

export const leadCourseValues = (lead: Record<string, any>) =>
  listValues([lead.curso_etiqueta, lead.etiquetas, lead.curso_final, lead.curso_interesse, lead.curso, lead.segmento], 'Não informado');

export const leadMatchesSelectedCourses = (lead: Record<string, any>, selected: Set<string>) => {
  if (selected.size === 0) return false;
  return leadCourseValues(lead).some((course) => selected.has(course));
};

export const leadOrigin = (lead: Record<string, any>) =>
  displayValue(lead.origem_lead || lead.origem || lead.campanha_de_origem);

export const leadCampaign = (lead: Record<string, any>) =>
  displayValue(lead.campanha_de_origem || lead.utm_campaign || lead.campaign_name || lead.campanha);

export const leadAdset = (lead: Record<string, any>) =>
  displayValue(lead.conjunto_anuncios || lead.conjunto_de_anuncios || lead.conjunto_nome || lead.adset_name || lead.utm_content);

export const leadSector = (lead: Record<string, any>, fallback?: string) =>
  displayValue(lead.__setor || lead.setor || fallback);

export function countRowsWithoutDate<T>(rows: T[], dateGetter: (row: T) => Date | null): number {
  return rows.reduce((count, row) => count + (dateGetter(row) ? 0 : 1), 0);
}

export interface DateRangeFilterOptions {
  includeRowsWithoutDate?: boolean;
}

export function filterByDateRange<T>(
  rows: T[],
  from: string,
  to: string,
  dateGetter: (row: T) => Date | null,
  options: DateRangeFilterOptions = {}
): T[] {
  if (!hasActiveDateRange(from, to)) return rows;
  const { includeRowsWithoutDate = false } = options;
  const fromTs = from ? new Date(`${from}T00:00:00`).getTime() : -Infinity;
  const toTs = to ? new Date(`${to}T23:59:59`).getTime() : Infinity;
  return rows.filter((row) => {
    const date = dateGetter(row);
    if (!date) return includeRowsWithoutDate;
    const ts = date.getTime();
    return ts >= fromTs && ts <= toTs;
  });
}

export function buildFilterOptions<T>(rows: T[], getter: (row: T) => string) {
  const counts = rows.reduce<Record<string, number>>((acc, row) => {
    const key = displayValue(getter(row));
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  return Object.entries(counts)
    .map(([id, count]) => ({ id, label: id, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'pt-BR'));
}

export function buildMultiValueFilterOptions<T>(rows: T[], getter: (row: T) => string[]) {
  const counts = rows.reduce<Record<string, number>>((acc, row) => {
    for (const key of listValues(getter(row), 'Não informado')) {
      acc[key] = (acc[key] || 0) + 1;
    }
    return acc;
  }, {});

  return Object.entries(counts)
    .map(([id, count]) => ({ id, label: id, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'pt-BR'));
}

export function applySelected<T>(rows: T[], selected: Set<string>, getter: (row: T) => string) {
  if (selected.size === 0) return [];
  return rows.filter((row) => selected.has(displayValue(getter(row))));
}

export function allOptionIds(options: { id: string | number }[]) {
  return new Set(options.map((option) => String(option.id)));
}
