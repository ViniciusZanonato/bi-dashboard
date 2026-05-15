import 'server-only';

import { getSupabaseServiceClient } from '@/lib/supabase/server';
import {
  MARKETING_PROJECTS,
  type MarketingCampaignOption,
  type MarketingProject,
  type TvMarketingProjectFormValue,
  normalizeMarketingProjectKey,
} from '@/lib/marketing/projects';

function cleanText(value: unknown): string {
  return String(value || '').trim();
}

function cleanDate(value: unknown): string {
  const text = cleanText(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : '';
}

function cleanList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value.map((item) => cleanText(item)).filter(Boolean)));
}

function cleanKeyList(value: unknown): string[] {
  return cleanList(value).map(normalizeMarketingProjectKey).filter(Boolean);
}

function toNumber(value: unknown): number {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) ? Math.max(0, Math.trunc(parsed)) : 0;
}

function slugifyProjectId(value: unknown): string {
  const key = normalizeMarketingProjectKey(value).toLowerCase().replace(/_/g, '-');
  return key || `projeto-${Date.now()}`;
}

function fallbackProjects(): MarketingProject[] {
  return MARKETING_PROJECTS.map((project, index) => ({
    ...project,
    active: true,
    sortOrder: (index + 1) * 10,
    campaignKeys: [
      ...project.campaignMatchers,
      ...project.adsetMatchers,
      ...project.courseMatchers,
      ...project.labelMatchers,
    ].map(normalizeMarketingProjectKey).filter(Boolean),
  }));
}

function mapProjectRow(row: Record<string, any>): MarketingProject {
  const id = cleanText(row.id);
  const fallback = MARKETING_PROJECTS.find((project) => project.id === id);
  const campaignMatchers = cleanList(row.campaign_matchers);
  const campaignKeys = cleanKeyList(row.campaign_keys);
  return {
    id,
    name: cleanText(row.name),
    logoSrc: cleanText(row.logo_url),
    sector: cleanText(row.sector) || 'Vestibular',
    goalLeads: toNumber(row.goal_leads),
    dateStart: cleanDate(row.date_start),
    dateEnd: cleanDate(row.date_end),
    campaignKeys,
    labelMatchers: cleanList([...(fallback?.labelMatchers ?? []), ...campaignMatchers]),
    campaignMatchers: cleanList([...(fallback?.campaignMatchers ?? []), ...campaignMatchers]),
    adsetMatchers: cleanList([...(fallback?.adsetMatchers ?? []), ...campaignMatchers]),
    courseMatchers: cleanList(fallback?.courseMatchers ?? []),
    includeVestibularWithoutStartday: fallback?.includeVestibularWithoutStartday,
    active: row.active !== false,
    sortOrder: toNumber(row.sort_order),
  };
}

function textFromRow(row: Record<string, any>, keys: string[]): string {
  for (const key of keys) {
    const value = cleanText(row[key]);
    if (value) return value;
  }
  return '';
}

function addCampaignOption(map: Map<string, MarketingCampaignOption>, row: Record<string, any>) {
  const label = textFromRow(row, ['campanha_nome', 'campaign_name', 'name', 'campanha', 'campaign']);
  if (!label || label.toLowerCase() === 'nao informado') return;
  const key = normalizeMarketingProjectKey(label);
  if (!key) return;
  const campaignId = textFromRow(row, ['campanha_id', 'campaign_id', 'id_campanha', 'id']);
  const current = map.get(key);
  map.set(key, {
    key,
    label: current?.label || label,
    campaignId: current?.campaignId || campaignId,
    source: 'meta',
    rows: (current?.rows ?? 0) + 1,
  });
}

function normalizeStatus(value: unknown): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, '_')
    .trim();
}

function isActiveCampaignRow(row: Record<string, any>): boolean {
  const status = normalizeStatus(row.campanha_effective_status || row.campaign_effective_status || row.effective_status || row.campanha_status || row.campaign_status || row.status || row.campanha_configured_status || row.campaign_configured_status);
  return status === 'ACTIVE' || status === 'ENABLED';
}

export async function getTvMarketingProjects(): Promise<MarketingProject[]> {
  const supabase = getSupabaseServiceClient();
  const { data, error } = await supabase
    .from('tv_marketing_projects')
    .select('id,name,sector,logo_url,goal_leads,date_start,date_end,campaign_keys,campaign_matchers,active,sort_order')
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  if (error) {
    console.warn('[tv-marketing-projects] usando fallback:', error.message);
    return fallbackProjects();
  }

  const projects = (data || []).map((row: any) => mapProjectRow(row)).filter((project) => project.id && project.name);
  return projects.length > 0 ? projects : fallbackProjects();
}

export async function getMarketingCampaignOptions(): Promise<MarketingCampaignOption[]> {
  const supabase = getSupabaseServiceClient();
  const [insightsResult, campaignsResult] = await Promise.all([
    supabase
      .from('analytics_meta_insights')
      .select('*')
      .order('data_inicio', { ascending: false, nullsFirst: false })
      .limit(10000),
    supabase
      .from('analytics_meta_campaigns')
      .select('*')
      .order('updated_at', { ascending: false, nullsFirst: false })
      .limit(10000),
  ]);

  const map = new Map<string, MarketingCampaignOption>();
  const activeCampaignIds = new Set<string>();
  for (const row of campaignsResult.data || []) {
    const record = row as Record<string, any>;
    if (!isActiveCampaignRow(record)) continue;
    const id = textFromRow(record, ['campanha_id', 'campaign_id', 'id']);
    if (id) activeCampaignIds.add(id);
    addCampaignOption(map, record);
  }
  for (const row of insightsResult.data || []) {
    const record = row as Record<string, any>;
    const id = textFromRow(record, ['campanha_id', 'campaign_id', 'id_campanha', 'id']);
    if ((id && activeCampaignIds.has(id)) || isActiveCampaignRow(record)) addCampaignOption(map, record);
  }

  if (insightsResult.error) console.warn('[tv-marketing-projects] insights options:', insightsResult.error.message);
  if (campaignsResult.error) console.warn('[tv-marketing-projects] campaign options:', campaignsResult.error.message);

  return Array.from(map.values()).sort((a, b) => b.rows - a.rows || a.label.localeCompare(b.label, 'pt-BR'));
}

export function normalizeProjectInput(value: Partial<TvMarketingProjectFormValue>): TvMarketingProjectFormValue {
  const name = cleanText(value.name);
  const campaignMatchers = cleanList(value.campaignMatchers);
  return {
    id: value.id ? slugifyProjectId(value.id) : '',
    name,
    sector: cleanText(value.sector) || 'Vestibular',
    logoUrl: cleanText(value.logoUrl),
    goalLeads: toNumber(value.goalLeads),
    dateStart: cleanDate(value.dateStart),
    dateEnd: cleanDate(value.dateEnd),
    campaignKeys: cleanKeyList(value.campaignKeys),
    campaignMatchers,
    active: value.active !== false,
    sortOrder: toNumber(value.sortOrder),
  };
}

export async function createTvMarketingProject(
  input: Partial<TvMarketingProjectFormValue>,
  updatedBy: string
): Promise<MarketingProject> {
  const supabase = getSupabaseServiceClient();
  const normalized = normalizeProjectInput(input);
  const id = slugifyProjectId(normalized.id || normalized.name);
  const payload = {
    id,
    name: normalized.name,
    sector: normalized.sector,
    logo_url: normalized.logoUrl,
    goal_leads: normalized.goalLeads,
    date_start: normalized.dateStart || null,
    date_end: normalized.dateEnd || null,
    campaign_keys: normalized.campaignKeys,
    campaign_matchers: normalized.campaignMatchers,
    active: normalized.active,
    sort_order: normalized.sortOrder,
    updated_by: updatedBy,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from('tv_marketing_projects')
    .insert(payload)
    .select('id,name,sector,logo_url,goal_leads,date_start,date_end,campaign_keys,campaign_matchers,active,sort_order')
    .single();

  if (error) throw new Error(`Supabase tv marketing project insert error: ${error.message}`);
  return mapProjectRow(data as Record<string, any>);
}

export async function updateTvMarketingProject(
  id: string,
  input: Partial<TvMarketingProjectFormValue>,
  updatedBy: string
): Promise<MarketingProject> {
  const supabase = getSupabaseServiceClient();
  const normalized = normalizeProjectInput({ ...input, id });
  const payload = {
    name: normalized.name,
    sector: normalized.sector,
    logo_url: normalized.logoUrl,
    goal_leads: normalized.goalLeads,
    date_start: normalized.dateStart || null,
    date_end: normalized.dateEnd || null,
    campaign_keys: normalized.campaignKeys,
    campaign_matchers: normalized.campaignMatchers,
    active: normalized.active,
    sort_order: normalized.sortOrder,
    updated_by: updatedBy,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from('tv_marketing_projects')
    .update(payload)
    .eq('id', slugifyProjectId(id))
    .select('id,name,sector,logo_url,goal_leads,date_start,date_end,campaign_keys,campaign_matchers,active,sort_order')
    .single();

  if (error) throw new Error(`Supabase tv marketing project update error: ${error.message}`);
  return mapProjectRow(data as Record<string, any>);
}

export async function deleteTvMarketingProject(id: string): Promise<void> {
  const supabase = getSupabaseServiceClient();
  const { error } = await supabase
    .from('tv_marketing_projects')
    .delete()
    .eq('id', slugifyProjectId(id));

  if (error) throw new Error(`Supabase tv marketing project delete error: ${error.message}`);
}
