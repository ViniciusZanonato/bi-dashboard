import 'server-only';

import { getSupabaseServiceClient } from '@/lib/supabase/server';
import type { MarketingCampaignOption, MarketingProject } from '@/lib/marketing/projects';
import { getMarketingCampaignOptions, getTvMarketingProjects } from '@/lib/tv-marketing-projects';
import { splitOwnerNames } from '@/lib/owners';
import type { SellerRow } from '@/types/dashboard';
import {
  EXTENSAO_FIXED_OPTIONS,
  addCourseOption,
  buildTvCourseOptionsFromRows,
  normalizeTvKey,
  rowMatchesActiveCourses,
  splitCourseValues,
} from '@/lib/tv-course-filters';

export { buildTvCourseOptionsFromRows, normalizeTvKey };

export type TvSettingsScope = 'marketing' | 'vestibular' | 'extensao';

export interface TvDashboardSetting {
  scope: TvSettingsScope;
  dateStart: string;
  dateEnd: string;
  rollingDays: number | null;
  excludedKeys: string[];
  rankingExcludedKeys: string[];
  activeCampaignKeys: string[];
  vestibularGoalTotal: number;
  vestibularFrontGoals: Record<string, number>;
  updatedAt: string;
  updatedBy: string | null;
}

export interface TvOption {
  key: string;
  label: string;
  source: 'fixed' | 'supabase';
}

export interface TvSettingsPayload {
  settings: Record<TvSettingsScope, TvDashboardSetting>;
  options: Record<TvSettingsScope, TvOption[]>;
  rankingOptions: Record<TvSettingsScope, TvOption[]>;
  marketingProjects: MarketingProject[];
  marketingCampaignOptions: MarketingCampaignOption[];
}

const SCOPES: TvSettingsScope[] = ['marketing', 'vestibular', 'extensao'];

function addPersonOption(map: Map<string, TvOption>, value: unknown, source: TvOption['source']) {
  for (const label of splitOwnerNames(value)) {
    const key = normalizeTvKey(label);
    if (!key || key.length < 2 || key === 'SEM_RESPONSAVEL') continue;
    if (!map.has(key)) map.set(key, { key, label, source });
  }
}

function emptySetting(scope: TvSettingsScope): TvDashboardSetting {
  return {
    scope,
    dateStart: '',
    dateEnd: '',
    rollingDays: null,
    excludedKeys: [],
    rankingExcludedKeys: [],
    activeCampaignKeys: [],
    vestibularGoalTotal: 0,
    vestibularFrontGoals: {},
    updatedAt: '',
    updatedBy: null,
  };
}

function normalizeRollingDays(value: unknown): number | null {
  const days = Number(value || 0);
  if (!Number.isFinite(days) || days <= 0) return null;
  return Math.trunc(days);
}

function mapSetting(row: Record<string, any> | undefined, scope: TvSettingsScope): TvDashboardSetting {
  if (!row) return emptySetting(scope);
  return {
    scope,
    dateStart: String(row.date_start || ''),
    dateEnd: String(row.date_end || ''),
    rollingDays: normalizeRollingDays(row.rolling_days),
    excludedKeys: Array.isArray(row.excluded_keys) ? row.excluded_keys.map(String) : [],
    rankingExcludedKeys: Array.isArray(row.ranking_excluded_keys) ? row.ranking_excluded_keys.map(String) : [],
    activeCampaignKeys: Array.isArray(row.active_campaign_keys) ? row.active_campaign_keys.map(String) : [],
    vestibularGoalTotal: Math.max(0, Number.parseInt(String(row.vestibular_goal_total || '0'), 10) || 0),
    vestibularFrontGoals: row.vestibular_front_goals && typeof row.vestibular_front_goals === 'object' && !Array.isArray(row.vestibular_front_goals)
      ? Object.fromEntries(Object.entries(row.vestibular_front_goals as Record<string, unknown>).map(([key, value]) => [key, Math.max(0, Number.parseInt(String(value || '0'), 10) || 0)]))
      : {},
    updatedAt: String(row.updated_at || ''),
    updatedBy: row.updated_by ? String(row.updated_by) : null,
  };
}

function parseDateOnly(value: unknown): Date | null {
  const text = String(value || '').trim();
  if (!text) return null;
  const ddmmyyyy = text.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (ddmmyyyy) {
    const parsed = new Date(Number(ddmmyyyy[3]), Number(ddmmyyyy[2]) - 1, Number(ddmmyyyy[1]));
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const parsed = new Date(text.slice(0, 10));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function toDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getEffectiveDateWindow(setting: TvDashboardSetting): Pick<TvDashboardSetting, 'dateStart' | 'dateEnd'> {
  if (!setting.rollingDays) return { dateStart: setting.dateStart, dateEnd: setting.dateEnd };

  const end = new Date();
  end.setHours(0, 0, 0, 0);
  const start = new Date(end);
  start.setDate(start.getDate() - setting.rollingDays + 1);

  return {
    dateStart: toDateInputValue(start),
    dateEnd: toDateInputValue(end),
  };
}

function isInsideDateWindow(value: unknown, setting: TvDashboardSetting): boolean {
  const window = getEffectiveDateWindow(setting);
  if (!window.dateStart && !window.dateEnd) return true;
  const date = parseDateOnly(value);
  if (!date) return false;
  if (window.dateStart) {
    const start = parseDateOnly(window.dateStart);
    if (start && date < start) return false;
  }
  if (window.dateEnd) {
    const end = parseDateOnly(window.dateEnd);
    if (end) {
      end.setHours(23, 59, 59, 999);
      if (date > end) return false;
    }
  }
  return true;
}

export function isTvSettingsScope(value: unknown): value is TvSettingsScope {
  return SCOPES.includes(value as TvSettingsScope);
}

export function isTvRequest(searchParams: URLSearchParams): boolean {
  return searchParams.get('scope') === 'tv';
}

export function getTvScopeFromSearchParams(searchParams: URLSearchParams, fallback: TvSettingsScope): TvSettingsScope {
  const raw = searchParams.get('tvScope') || fallback;
  return isTvSettingsScope(raw) ? raw : fallback;
}

export async function getTvDashboardSettings(): Promise<Record<TvSettingsScope, TvDashboardSetting>> {
  const supabase = getSupabaseServiceClient();
  const { data, error } = await supabase
    .from('tv_dashboard_settings')
    .select('scope,date_start,date_end,rolling_days,excluded_keys,ranking_excluded_keys,active_campaign_keys,vestibular_goal_total,vestibular_front_goals,updated_at,updated_by');

  if (error) throw new Error(`Supabase tv settings error: ${error.message}`);

  const byScope = new Map((data || []).map((row: any) => [String(row.scope), row]));
  return {
    marketing: mapSetting(byScope.get('marketing'), 'marketing'),
    vestibular: mapSetting(byScope.get('vestibular'), 'vestibular'),
    extensao: mapSetting(byScope.get('extensao'), 'extensao'),
  };
}

export async function getTvSettingsPayload(): Promise<TvSettingsPayload> {
  const supabase = getSupabaseServiceClient();
  const [settings, extensaoResult, vestibularResult, marketingProjects, marketingCampaignOptions] = await Promise.all([
    getTvDashboardSettings(),
    supabase.from('pipefy_leads_extensao').select('curso_etiqueta,curso_final,etiquetas,responsavel_sdr,responsavel_closer').limit(10000),
    supabase.from('pipefy_leads_vestibular').select('curso_interesse,curso_final,etiquetas,responsavel').limit(10000),
    getTvMarketingProjects(),
    getMarketingCampaignOptions(),
  ]);

  if (extensaoResult.error) throw new Error(`Supabase extensao options error: ${extensaoResult.error.message}`);
  if (vestibularResult.error) throw new Error(`Supabase vestibular options error: ${vestibularResult.error.message}`);

  const extensaoMap = new Map(EXTENSAO_FIXED_OPTIONS.map((option) => [option.key, option]));
  const extensaoRankingMap = new Map<string, TvOption>();
  for (const row of extensaoResult.data || []) {
    addCourseOption(extensaoMap, row.curso_etiqueta, 'supabase');
    addCourseOption(extensaoMap, row.curso_final, 'supabase');
    addCourseOption(extensaoMap, row.etiquetas, 'supabase');
    addPersonOption(extensaoRankingMap, row.responsavel_sdr, 'supabase');
    addPersonOption(extensaoRankingMap, row.responsavel_closer, 'supabase');
  }

  const vestibularMap = new Map<string, TvOption>();
  const vestibularRankingMap = new Map<string, TvOption>();
  for (const row of vestibularResult.data || []) {
    addCourseOption(vestibularMap, row.curso_interesse, 'supabase');
    addCourseOption(vestibularMap, row.curso_final, 'supabase');
    addCourseOption(vestibularMap, row.etiquetas, 'supabase');
    addPersonOption(vestibularRankingMap, row.responsavel, 'supabase');
  }

  return {
    settings,
    options: {
      marketing: marketingProjects.map((project) => ({
        key: project.id,
        label: project.name,
        source: 'fixed' as const,
      })),
      vestibular: Array.from(vestibularMap.values()).sort((a, b) => a.label.localeCompare(b.label, 'pt-BR')),
      extensao: Array.from(extensaoMap.values()).sort((a, b) => a.label.localeCompare(b.label, 'pt-BR')),
    },
    rankingOptions: {
      marketing: [],
      vestibular: Array.from(vestibularRankingMap.values()).sort((a, b) => a.label.localeCompare(b.label, 'pt-BR')),
      extensao: Array.from(extensaoRankingMap.values()).sort((a, b) => a.label.localeCompare(b.label, 'pt-BR')),
    },
    marketingProjects,
    marketingCampaignOptions,
  };
}

export async function upsertTvDashboardSetting(
  setting: Pick<TvDashboardSetting, 'scope' | 'dateStart' | 'dateEnd' | 'rollingDays' | 'excludedKeys' | 'rankingExcludedKeys' | 'activeCampaignKeys' | 'vestibularGoalTotal' | 'vestibularFrontGoals'>,
  updatedBy: string | null
): Promise<TvDashboardSetting> {
  const supabase = getSupabaseServiceClient();
  const rollingDays = normalizeRollingDays(setting.rollingDays);
  const payload = {
    scope: setting.scope,
    date_start: rollingDays ? null : setting.dateStart || null,
    date_end: rollingDays ? null : setting.dateEnd || null,
    rolling_days: rollingDays,
    excluded_keys: setting.excludedKeys.map((key) => normalizeTvKey(key)).filter(Boolean),
    ranking_excluded_keys: setting.rankingExcludedKeys.map((key) => normalizeTvKey(key)).filter(Boolean),
    active_campaign_keys: setting.activeCampaignKeys.map((key) => normalizeTvKey(key)).filter(Boolean),
    vestibular_goal_total: Math.max(0, Math.trunc(Number(setting.vestibularGoalTotal || 0))),
    vestibular_front_goals: Object.fromEntries(
      Object.entries(setting.vestibularFrontGoals || {}).map(([key, value]) => [
        normalizeTvKey(key),
        Math.max(0, Math.trunc(Number(value || 0))),
      ]).filter(([key]) => Boolean(key))
    ),
    updated_by: updatedBy,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from('tv_dashboard_settings')
    .upsert(payload, { onConflict: 'scope' })
    .select('scope,date_start,date_end,rolling_days,excluded_keys,ranking_excluded_keys,active_campaign_keys,vestibular_goal_total,vestibular_front_goals,updated_at,updated_by')
    .single();

  if (error) throw new Error(`Supabase tv settings upsert error: ${error.message}`);
  return mapSetting(data as Record<string, any>, setting.scope);
}

export function filterSellerRowsForTv(rows: SellerRow[], setting: TvDashboardSetting): SellerRow[] {
  if (setting.rankingExcludedKeys.length === 0) return rows;

  const excluded = new Set(setting.rankingExcludedKeys.map(normalizeTvKey).filter(Boolean));
  let rankCounter = 1;

  return rows
    .filter((row) => !excluded.has(normalizeTvKey(row.name)))
    .map((row) => {
      if (normalizeTvKey(row.name) === 'SEM_RESPONSAVEL') return { ...row, rank: 0 };
      return { ...row, rank: rankCounter++ };
    });
}

export function filterLeadRowsForTv<T extends Record<string, any>>(
  rows: T[],
  setting: TvDashboardSetting,
  scope: TvSettingsScope,
  courseOptions: TvOption[] = buildTvCourseOptionsFromRows(rows, scope)
): T[] {
  return rows.filter((row) => {
    if (!isInsideDateWindow(row.data_criacao || row.created_at, setting)) return false;
    if (scope === 'marketing') return true;

    if (setting.activeCampaignKeys.length > 0) {
      const campaignValues = [row.campanha_de_origem, row.campaign_name, row.campanha, row.utm_campaign];
      const normalizedValues = campaignValues.flatMap(splitCourseValues).map(normalizeTvKey).filter(Boolean);
      const activeCampaignSet = new Set(setting.activeCampaignKeys.map(normalizeTvKey).filter(Boolean));
      if (!normalizedValues.some((value) => Array.from(activeCampaignSet).some((key) => value === key || value.includes(key)))) return false;
    }

    return rowMatchesActiveCourses(row, setting, scope, courseOptions);
  });
}

export function filterMetaRowsForTv<T extends Record<string, any>>(rows: T[], setting: TvDashboardSetting): T[] {
  return rows.filter((row) => {
    if (!isInsideDateWindow(row.data_inicio || row.date_start, setting)) return false;
    if (setting.activeCampaignKeys.length === 0) return true;
    const campaignValues = [row.campanha_id, row.campaign_id, row.id_campanha, row.campanha_nome, row.campaign_name, row.campanha, row.campaign];
    const normalizedValues = campaignValues.flatMap(splitCourseValues).map(normalizeTvKey).filter(Boolean);
    const activeCampaignSet = new Set(setting.activeCampaignKeys.map(normalizeTvKey).filter(Boolean));
    return normalizedValues.some((value) => Array.from(activeCampaignSet).some((key) => value === key || value.includes(key)));
  });
}
