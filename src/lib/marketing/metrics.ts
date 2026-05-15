import { isEnrolled } from '@/lib/vestibular/helpers';
import { getCityCoords } from '@/lib/geo/brazilianCities';
import { MARKETING_PROJECTS, MarketingProject, normalizeMarketingProjectKey } from './projects';

export interface NormalizedMetaRow {
  dateStart: string;
  createdAt: string;
  updatedAt: string;
  account: string;
  campaignId: string;
  campaign: string;
  adset: string;
  ad: string;
  status: string;
  effectiveStatus: string;
  configuredStatus: string;
  impressions: number;
  clicks: number;
  ctr: number;
  lpViews: number;
  leads: number;
  spend: number;
}

export interface MarketingCampaignMetric {
  id: string;
  name: string;
  status: string;
  effectiveStatus: string;
  configuredStatus: string;
  isActive: boolean;
  impressions: number;
  clicks: number;
  ctr: number;
  lpViews: number;
  leads: number;
  spend: number;
}

export interface MarketingCityMetric {
  city: string;
  leads: number;
  sales: number;
  conversion: number;
}

export interface MarketingProjectMetrics {
  project: MarketingProject;
  metaRows: NormalizedMetaRow[];
  leads: Record<string, unknown>[];
  pixelEvents: NormalizedMetaPixelEvent[];
  totals: {
    impressions: number;
    clicks: number;
    ctr: number;
    lpViews: number;
    pixelPageViews: number;
    pixelViewContent: number;
    pixelLeads: number;
    cadastrosLP: number;
    cadastrosStartdayLP: number;
    inscricoes: number;
    spend: number;
  };
  trackingReliability: MarketingTrackingReliability;
  campaigns: MarketingCampaignMetric[];
  cities: MarketingCityMetric[];
}

export interface NormalizedMetaPixelEvent {
  pixelId: string;
  pixelName: string;
  accountId: string;
  accountName: string;
  eventName: string;
  count: number;
  dateStart: string;
  dateEnd: string;
  lastFiredTime: string;
}

export interface MarketingTrackingReliability {
  status: 'green' | 'yellow' | 'red' | 'empty';
  label: string;
  gapPct: number | null;
  metaLeads: number;
  pixelLeads: number;
  pipefyCadastros: number;
  pixelPageViews: number;
  lastFiredTime: string;
}

const STARTDAY_LP_HINTS = ['INSCRICAO-STARTDAY-FORMULARIO', 'INSCRICAO STARTDAY FORMULARIO'];
const STARTDAY_HINTS = ['STARTDAY', 'START DAY', 'STARDAY', 'STAR DAY', 'VESTDAY', 'VEST DAY'];
const VESTIBULAR_HINTS = ['VEST', 'VESTIBULAR', 'VEST26', 'GRADUACAO', 'GRADUACAO', 'PROCESSO SELETIVO', 'FASE 1', 'ETAPA 1'];
const MBA_HINTS = ['MBA', 'BUSINESS', 'MBA BUSINESS INTUITION', 'MBA BUSINESS'];
const ACTIVE_STATUSES = new Set(['ACTIVE', 'ENABLED']);
const RECENT_INACTIVE_CAMPAIGN_DAYS = 92;

export function normalizeText(value: unknown): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
}

function textIncludesAny(value: unknown, matchers: string[]): boolean {
  const normalized = normalizeText(value);
  return matchers.some((matcher) => normalized.includes(normalizeText(matcher)));
}

function toNumber(value: unknown): number {
  const raw = String(value ?? '').trim();
  if (!raw) return 0;
  const numeric = raw.replace(/[^\d,.-]/g, '');
  if (!numeric) return 0;
  const hasComma = numeric.includes(',');
  const hasDot = numeric.includes('.');
  let normalized = numeric;
  if (hasComma && hasDot) {
    normalized = numeric.lastIndexOf(',') > numeric.lastIndexOf('.')
      ? numeric.replace(/\./g, '').replace(',', '.')
      : numeric.replace(/,/g, '');
  } else if (hasComma) {
    normalized = numeric.replace(/\./g, '').replace(',', '.');
  } else {
    normalized = numeric.replace(/,/g, '');
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function valueFromRow(row: Record<string, unknown>, keys: string[]): unknown {
  const normalizedKeys = keys.map((key) => normalizeText(key));
  for (const [rawKey, value] of Object.entries(row)) {
    const normalizedKey = normalizeText(rawKey);
    if (normalizedKeys.some((key) => normalizedKey === key)) return value;
  }
  for (const [rawKey, value] of Object.entries(row)) {
    const normalizedKey = normalizeText(rawKey);
    if (normalizedKeys.some((key) => key.length >= 4 && normalizedKey.includes(key))) return value;
  }
  return '';
}

function textFromRow(row: Record<string, unknown>, keys: string[], fallback = ''): string {
  const value = String(valueFromRow(row, keys) || '').trim();
  return value || fallback;
}

function numberFromRow(row: Record<string, unknown>, keys: string[]): number {
  return toNumber(valueFromRow(row, keys));
}

function normalizeEventName(value: unknown): string {
  return normalizeText(value).replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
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

function metricFromActions(row: Record<string, unknown>, actionHints: string[]): number {
  const hints = actionHints.map((hint) => normalizeText(hint));
  const actionList = parseActionList(valueFromRow(row, ['actions', 'acoes', 'acoes_json']));
  return actionList.reduce((sum, action) => {
    const actionType = normalizeText(action.action_type);
    return hints.some((hint) => actionType.includes(hint)) ? sum + toNumber(action.value) : sum;
  }, 0);
}

function normalizeStatus(value: unknown): string {
  return normalizeText(value).replace(/\s+/g, '_');
}

function campaignStatusKey(row: Pick<NormalizedMetaRow, 'status' | 'effectiveStatus' | 'configuredStatus'>): string {
  return row.effectiveStatus || row.status || row.configuredStatus || '';
}

function isCampaignActive(row: Pick<NormalizedMetaRow, 'status' | 'effectiveStatus' | 'configuredStatus'>): boolean {
  const effective = campaignStatusKey(row);
  return ACTIVE_STATUSES.has(effective);
}

export function normalizeMetaRow(row: Record<string, unknown>): NormalizedMetaRow {
  const impressions = numberFromRow(row, ['impressions', 'impressoes', 'impressoes']);
  const clicks = numberFromRow(row, ['clicks', 'cliques']);
  const directCtr = numberFromRow(row, ['ctr']);
  const lpViews = Math.max(
    numberFromRow(row, ['landing_page_views', 'landing_page_view', 'views_lp', 'viz_lp', 'visualizacoes_lp']),
    metricFromActions(row, ['landing_page_view'])
  );
  const leads = Math.max(
    numberFromRow(row, ['leads_meta', 'leads', 'lead', 'resultados']),
    metricFromActions(row, ['lead', 'onsite_conversion.lead_grouped'])
  );

  return {
    dateStart: textFromRow(row, ['data_inicio', 'date_start', 'start_date', 'data']),
    createdAt: textFromRow(row, ['criado_em', 'created_time', 'created_at', 'campaign_created_time']),
    updatedAt: textFromRow(row, ['updated_at', 'data_atualizacao', 'updated_time']),
    account: textFromRow(row, ['account_name', 'conta_nome'], 'Nao informado'),
    campaignId: textFromRow(row, ['campaign_id', 'campanha_id', 'id_campanha']),
    campaign: textFromRow(row, ['campaign_name', 'campanha_nome', 'campanha', 'campaign'], 'Nao informado'),
    adset: textFromRow(row, ['adset_name', 'conjunto_nome', 'conjunto_anuncios', 'conjunto_de_anuncios', 'adset'], 'Nao informado'),
    ad: textFromRow(row, ['ad_name', 'anuncio_nome', 'anuncio'], ''),
    status: normalizeStatus(valueFromRow(row, ['campanha_status', 'campaign_status', 'status'])),
    effectiveStatus: normalizeStatus(valueFromRow(row, ['campanha_effective_status', 'campaign_effective_status', 'effective_status'])),
    configuredStatus: normalizeStatus(valueFromRow(row, ['campanha_configured_status', 'campaign_configured_status', 'configured_status'])),
    impressions,
    clicks,
    ctr: directCtr > 0 ? directCtr : (impressions > 0 ? (clicks / impressions) * 100 : 0),
    lpViews,
    leads,
    spend: numberFromRow(row, ['spend', 'gasto', 'investimento']),
  };
}

function applyCampaignStatus(
  rows: NormalizedMetaRow[],
  campaignStatusRows: Record<string, unknown>[] = []
): NormalizedMetaRow[] {
  if (campaignStatusRows.length === 0) return rows;

  const byId = new Map<string, Pick<NormalizedMetaRow, 'status' | 'effectiveStatus' | 'configuredStatus' | 'createdAt' | 'updatedAt'>>();
  campaignStatusRows.forEach((row) => {
    const id = textFromRow(row, ['campaign_id', 'campanha_id', 'id']);
    if (!id) return;
    byId.set(id, {
      status: normalizeStatus(valueFromRow(row, ['campanha_status', 'campaign_status', 'status'])),
      effectiveStatus: normalizeStatus(valueFromRow(row, ['campanha_effective_status', 'campaign_effective_status', 'effective_status'])),
      configuredStatus: normalizeStatus(valueFromRow(row, ['campanha_configured_status', 'campaign_configured_status', 'configured_status'])),
      createdAt: textFromRow(row, ['criado_em', 'created_time', 'created_at', 'campaign_created_time']),
      updatedAt: textFromRow(row, ['updated_at', 'data_atualizacao', 'updated_time']),
    });
  });

  return rows.map((row) => {
    const status = byId.get(row.campaignId);
    if (!status) return row;
    return {
      ...row,
      status: status.status || row.status,
      effectiveStatus: status.effectiveStatus || row.effectiveStatus,
      configuredStatus: status.configuredStatus || row.configuredStatus,
      createdAt: status.createdAt || row.createdAt,
      updatedAt: status.updatedAt || row.updatedAt,
    };
  });
}

function normalizeCampaignStatusRow(row: Record<string, unknown>): NormalizedMetaRow {
  return {
    dateStart: textFromRow(row, ['data_inicio', 'date_start', 'start_date', 'updated_at']),
    createdAt: textFromRow(row, ['criado_em', 'created_time', 'created_at', 'campaign_created_time']),
    updatedAt: textFromRow(row, ['updated_at', 'data_atualizacao', 'updated_time']),
    account: textFromRow(row, ['account_name', 'conta_nome'], 'Nao informado'),
    campaignId: textFromRow(row, ['campaign_id', 'campanha_id', 'id']),
    campaign: textFromRow(row, ['campaign_name', 'campanha_nome', 'name', 'campanha'], 'Nao informado'),
    adset: '',
    ad: '',
    status: normalizeStatus(valueFromRow(row, ['campanha_status', 'campaign_status', 'status'])),
    effectiveStatus: normalizeStatus(valueFromRow(row, ['campanha_effective_status', 'campaign_effective_status', 'effective_status'])),
    configuredStatus: normalizeStatus(valueFromRow(row, ['campanha_configured_status', 'campaign_configured_status', 'configured_status'])),
    impressions: 0,
    clicks: 0,
    ctr: 0,
    lpViews: 0,
    leads: 0,
    spend: 0,
  };
}

function projectTokens(project: MarketingProject): string[] {
  return Array.from(new Set([
    ...(project.campaignKeys || []),
    ...(project.campaignMatchers || []),
    ...(project.adsetMatchers || []),
    ...(project.labelMatchers || []),
  ].map(normalizeMarketingProjectKey).filter(Boolean)));
}

function valuesMatchProjectTokens(values: unknown[], project: MarketingProject): boolean {
  const tokens = projectTokens(project);
  if (tokens.length === 0) return false;
  const valueKeys = values.map(normalizeMarketingProjectKey).filter(Boolean);
  return tokens.some((token) =>
    valueKeys.some((value) => value === token || value.includes(token))
  );
}

function campaignOfLead(lead: Record<string, unknown>): string {
  return textFromRow(lead, ['campanha_de_origem', 'campaign_name', 'campanha', 'utm_campaign', 'origem']);
}

function adsetOfLead(lead: Record<string, unknown>): string {
  return textFromRow(lead, ['conjunto_anuncios', 'conjunto_de_anuncios', 'adset_name', 'utm_content']);
}

function courseOfLead(lead: Record<string, unknown>): string {
  return textFromRow(lead, ['curso_final', 'curso_interesse', 'curso', 'produto']);
}

function labelsOfLead(lead: Record<string, unknown>): string {
  return textFromRow(lead, ['etiquetas', 'labels', 'curso_etiqueta', 'tags']);
}

function originOfLead(lead: Record<string, unknown>): string {
  return textFromRow(lead, ['origem_lead', 'origem', 'campanha_de_origem', 'utm_source']);
}

function observationOfLead(lead: Record<string, unknown>): string {
  return textFromRow(lead, ['observacao_inicial', 'observacao', 'observacoes', 'opniao_sobre_o_lead']);
}

function cityOfLead(lead: Record<string, unknown>): string {
  const city = textFromRow(lead, ['cidade_lead', 'cidade_atual', 'cidade', 'municipio'], '');
  const normalized = normalizeText(city);
  if (!normalized) return '';
  if (normalized === 'POA') return 'Porto Alegre';
  if (normalized === 'SP') return 'Sao Paulo';
  if (normalized === 'SM') return 'Santa Maria';
  return city;
}

function parseDate(value: unknown): Date | null {
  const text = String(value || '').trim();
  if (!text) return null;
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

function isWithinLastDays(value: unknown, days: number): boolean {
  const date = parseDate(value);
  if (!date) return false;
  const now = new Date();
  const oldestAllowed = new Date(now);
  oldestAllowed.setDate(now.getDate() - days);
  return date >= oldestAllowed && date <= now;
}

function campaignCountsInMarketingMetrics(row: NormalizedMetaRow): boolean {
  if (isCampaignActive(row)) return true;
  const referenceDate = row.createdAt || row.dateStart || row.updatedAt;
  return isWithinLastDays(referenceDate, RECENT_INACTIVE_CAMPAIGN_DAYS);
}

function isInsideProjectDateWindow(value: unknown, project: MarketingProject): boolean {
  if (!project.dateStart && !project.dateEnd) return true;
  const date = parseDate(value);
  if (!date) return false;
  if (project.dateStart) {
    const start = parseDate(`${project.dateStart}T00:00:00`);
    if (start && date < start) return false;
  }
  if (project.dateEnd) {
    const end = parseDate(`${project.dateEnd}T23:59:59`);
    if (end && date > end) return false;
  }
  return true;
}

function metaSearchText(row: NormalizedMetaRow): string {
  return `${row.account} ${row.campaign} ${row.adset} ${row.ad}`;
}

function pixelSearchText(row: NormalizedMetaPixelEvent): string {
  return `${row.pixelName} ${row.accountName} ${row.accountId}`;
}

function leadSearchText(lead: Record<string, unknown>): string {
  return [
    labelsOfLead(lead),
    courseOfLead(lead),
    campaignOfLead(lead),
    adsetOfLead(lead),
    originOfLead(lead),
    observationOfLead(lead),
    String(lead.pipe || ''),
  ].join(' ');
}

function isStartdayLead(lead: Record<string, unknown>): boolean {
  return textIncludesAny(labelsOfLead(lead), STARTDAY_HINTS);
}

function isStartdayRelatedLead(lead: Record<string, unknown>): boolean {
  return (
    isStartdayLead(lead) ||
    textIncludesAny(campaignOfLead(lead), STARTDAY_HINTS) ||
    textIncludesAny(adsetOfLead(lead), STARTDAY_HINTS) ||
    textIncludesAny(observationOfLead(lead), STARTDAY_HINTS)
  );
}

function leadCameFromConfirmedStartdayLP(lead: Record<string, unknown>): boolean {
  return textIncludesAny(observationOfLead(lead), STARTDAY_LP_HINTS);
}

function isVestibularPipeLead(lead: Record<string, unknown>): boolean {
  return normalizeText(String(lead.pipe || '')).includes('VESTIBULAR');
}

function metaMatchesProject(row: NormalizedMetaRow, project: MarketingProject): boolean {
  if (valuesMatchProjectTokens([row.campaignId, row.campaign, row.adset, row.ad], project)) return true;

  const text = metaSearchText(row);

  if (project.id === 'startday') {
    return textIncludesAny(text, STARTDAY_HINTS);
  }

  if (project.id === 'vestibular') {
    const isGraduacaoAccount = textIncludesAny(row.account, ['GRADUACAO', 'GRADUACAO']);
    return !textIncludesAny(text, STARTDAY_HINTS) && (
      textIncludesAny(text, VESTIBULAR_HINTS) ||
      (isGraduacaoAccount && textIncludesAny(text, ['FASE 1', 'ETAPA 1', 'TOPO DE FUNIL']))
    );
  }

  if (project.id === 'mba-business') {
    return textIncludesAny(text, MBA_HINTS);
  }

  return (
    textIncludesAny(row.campaign, project.campaignMatchers) ||
    textIncludesAny(row.adset, project.adsetMatchers)
  );
}

function pixelMatchesProject(row: NormalizedMetaPixelEvent, project: MarketingProject): boolean {
  if (valuesMatchProjectTokens([row.pixelName, row.accountName, row.accountId, row.pixelId], project)) return true;

  const text = pixelSearchText(row);

  if (project.id === 'startday') {
    return textIncludesAny(text, STARTDAY_HINTS);
  }

  if (project.id === 'vestibular') {
    return textIncludesAny(text, VESTIBULAR_HINTS);
  }

  if (project.id === 'mba-business') {
    return textIncludesAny(text, MBA_HINTS);
  }

  return (
    textIncludesAny(text, project.campaignMatchers) ||
    textIncludesAny(text, project.adsetMatchers) ||
    textIncludesAny(text, project.labelMatchers) ||
    textIncludesAny(text, project.courseMatchers)
  );
}

function leadMatchesProject(lead: Record<string, unknown>, project: MarketingProject): boolean {
  if ((project.id === 'startday' || project.id === 'vestibular') && !isVestibularPipeLead(lead)) return false;
  if (project.id === 'mba-business' && isVestibularPipeLead(lead)) return false;

  if (
    valuesMatchProjectTokens([
      campaignOfLead(lead),
      adsetOfLead(lead),
      originOfLead(lead),
      labelsOfLead(lead),
      courseOfLead(lead),
    ], project)
  ) {
    return true;
  }

  const text = leadSearchText(lead);

  if (project.id === 'startday') {
    return isVestibularPipeLead(lead) && textIncludesAny(text, STARTDAY_HINTS);
  }

  if (project.includeVestibularWithoutStartday) {
    return isVestibularPipeLead(lead) && !isStartdayRelatedLead(lead);
  }

  if (project.id === 'mba-business') {
    return !isVestibularPipeLead(lead) && textIncludesAny(text, MBA_HINTS);
  }

  return (
    textIncludesAny(labelsOfLead(lead), project.labelMatchers) ||
    textIncludesAny(courseOfLead(lead), project.courseMatchers) ||
    textIncludesAny(campaignOfLead(lead), project.campaignMatchers) ||
    textIncludesAny(adsetOfLead(lead), project.adsetMatchers) ||
    textIncludesAny(originOfLead(lead), project.campaignMatchers)
  );
}

function leadLooksLikeLandingPage(lead: Record<string, unknown>): boolean {
  return textIncludesAny(originOfLead(lead), ['LANDING PAGE']);
}

function aggregateCampaigns(
  rows: NormalizedMetaRow[],
  campaignStatusRows: NormalizedMetaRow[] = []
): MarketingCampaignMetric[] {
  const grouped = campaignStatusRows.reduce<Record<string, MarketingCampaignMetric>>((acc, row) => {
    const key = row.campaignId || row.campaign;
    if (!key) return acc;
    if (!acc[key]) {
      acc[key] = {
        id: key,
        name: row.campaign,
        status: row.status,
        effectiveStatus: row.effectiveStatus,
        configuredStatus: row.configuredStatus,
        isActive: isCampaignActive(row),
        impressions: 0,
        clicks: 0,
        ctr: 0,
        lpViews: 0,
        leads: 0,
        spend: 0,
      };
    }

    acc[key].status = row.status || acc[key].status;
    acc[key].effectiveStatus = row.effectiveStatus || acc[key].effectiveStatus;
    acc[key].configuredStatus = row.configuredStatus || acc[key].configuredStatus;
    acc[key].isActive = isCampaignActive(row);
    return acc;
  }, {});

  rows.forEach((row) => {
    const key = row.campaignId || row.campaign;
    if (!key) return;
    if (!grouped[key]) {
      grouped[key] = {
        id: key,
        name: row.campaign,
        status: row.status,
        effectiveStatus: row.effectiveStatus,
        configuredStatus: row.configuredStatus,
        isActive: isCampaignActive(row),
        impressions: 0,
        clicks: 0,
        ctr: 0,
        lpViews: 0,
        leads: 0,
        spend: 0,
      };
    }

    grouped[key].name = grouped[key].name || row.campaign;
    grouped[key].status ||= row.status;
    grouped[key].effectiveStatus ||= row.effectiveStatus;
    grouped[key].configuredStatus ||= row.configuredStatus;
    grouped[key].isActive = grouped[key].isActive || isCampaignActive(row);
    grouped[key].impressions += row.impressions;
    grouped[key].clicks += row.clicks;
    grouped[key].lpViews += row.lpViews;
    grouped[key].leads += row.leads;
    grouped[key].spend += row.spend;
  });

  return Object.values(grouped)
    .map((row) => ({
      ...row,
      ctr: row.impressions > 0 ? (row.clicks / row.impressions) * 100 : 0,
    }))
    .sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      return b.spend - a.spend || b.impressions - a.impressions;
    });
}

function aggregateCities(leads: Record<string, unknown>[]): MarketingCityMetric[] {
  const grouped = leads.reduce<Record<string, { leads: number; sales: number }>>((acc, lead) => {
    const city = cityOfLead(lead);
    if (!city || !getCityCoords(city)) return acc;
    if (!acc[city]) acc[city] = { leads: 0, sales: 0 };
    acc[city].leads += 1;
    if (isEnrolled(lead)) acc[city].sales += 1;
    return acc;
  }, {});

  return Object.entries(grouped)
    .map(([city, values]) => ({
      city,
      leads: values.leads,
      sales: values.sales,
      conversion: values.leads > 0 ? (values.sales / values.leads) * 100 : 0,
    }))
    .sort((a, b) => b.leads - a.leads)
    .slice(0, 12);
}

export function normalizeMetaPixelEvent(row: Record<string, unknown>): NormalizedMetaPixelEvent {
  return {
    pixelId: textFromRow(row, ['pixelId', 'pixel_id', 'id_pixel'], ''),
    pixelName: textFromRow(row, ['pixelName', 'pixel_name', 'nome_pixel'], 'Pixel sem nome'),
    accountId: textFromRow(row, ['accountId', 'account_id', 'conta_id'], ''),
    accountName: textFromRow(row, ['accountName', 'account_name', 'conta_nome'], 'Nao informado'),
    eventName: textFromRow(row, ['eventName', 'event_name', 'event', 'action_type'], ''),
    count: numberFromRow(row, ['count', 'value', 'total']),
    dateStart: textFromRow(row, ['dateStart', 'date_start', 'data_inicio'], ''),
    dateEnd: textFromRow(row, ['dateEnd', 'date_end', 'data_fim'], ''),
    lastFiredTime: textFromRow(row, ['lastFiredTime', 'last_fired_time', 'ultimo_disparo'], ''),
  };
}

function isPixelLeadEvent(row: NormalizedMetaPixelEvent): boolean {
  const eventName = normalizeEventName(row.eventName);
  return eventName === 'LEAD' || eventName.endsWith('_LEAD') || eventName.includes('LEAD_GROUPED');
}

function isPixelPageViewEvent(row: NormalizedMetaPixelEvent): boolean {
  return normalizeEventName(row.eventName) === 'PAGEVIEW' || normalizeEventName(row.eventName) === 'PAGE_VIEW';
}

function isPixelViewContentEvent(row: NormalizedMetaPixelEvent): boolean {
  return normalizeEventName(row.eventName) === 'VIEWCONTENT' || normalizeEventName(row.eventName) === 'VIEW_CONTENT';
}

function buildTrackingReliability(input: {
  metaLeads: number;
  pixelLeads: number;
  pipefyCadastros: number;
  pixelPageViews: number;
  lastFiredTime: string;
}): MarketingTrackingReliability {
  const { metaLeads, pixelLeads, pipefyCadastros, pixelPageViews, lastFiredTime } = input;
  if (pixelLeads === 0 && pipefyCadastros === 0) {
    return { status: 'empty', label: 'Sem lead no periodo', gapPct: null, metaLeads, pixelLeads, pipefyCadastros, pixelPageViews, lastFiredTime };
  }

  const gapPct = (Math.abs(pixelLeads - pipefyCadastros) / Math.max(pixelLeads, pipefyCadastros, 1)) * 100;
  const status = gapPct <= 15 ? 'green' : gapPct <= 35 ? 'yellow' : 'red';
  const label = status === 'green'
    ? 'Tracking coerente'
    : status === 'yellow'
      ? 'Divergencia moderada'
      : 'Divergencia alta';

  return { status, label, gapPct, metaLeads, pixelLeads, pipefyCadastros, pixelPageViews, lastFiredTime };
}

export function getMarketingProjectMetrics(
  metaAds: Record<string, unknown>[],
  leads: Record<string, unknown>[],
  metaCampaigns: Record<string, unknown>[] = [],
  projects: MarketingProject[] = MARKETING_PROJECTS,
  metaPixelEvents: Record<string, unknown>[] = []
): MarketingProjectMetrics[] {
  const normalizedMetaRows = applyCampaignStatus(metaAds.map(normalizeMetaRow), metaCampaigns);
  const normalizedCampaignRows = metaCampaigns.map(normalizeCampaignStatusRow);
  const normalizedPixelEvents = metaPixelEvents.map(normalizeMetaPixelEvent).filter((row) => row.eventName && row.count > 0);

  return projects.filter((project) => project.active !== false).map((project) => {
    const projectMetaRows = normalizedMetaRows.filter((row) =>
      campaignCountsInMarketingMetrics(row) && metaMatchesProject(row, project) && isInsideProjectDateWindow(row.dateStart, project)
    );
    const projectCampaignRows = normalizedCampaignRows.filter((row) => campaignCountsInMarketingMetrics(row) && metaMatchesProject(row, project));
    const projectLeads = leads.filter((lead) =>
      leadMatchesProject(lead, project) && isInsideProjectDateWindow(valueFromRow(lead, ['data_criacao', 'created_at', 'created']), project)
    );
    const projectPixelEvents = normalizedPixelEvents.filter((row) =>
      pixelMatchesProject(row, project) && isInsideProjectDateWindow(row.dateEnd || row.dateStart || row.lastFiredTime, project)
    );
    const impressions = projectMetaRows.reduce((sum, row) => sum + row.impressions, 0);
    const clicks = projectMetaRows.reduce((sum, row) => sum + row.clicks, 0);
    const lpViews = projectMetaRows.reduce((sum, row) => sum + row.lpViews, 0);
    const spend = projectMetaRows.reduce((sum, row) => sum + row.spend, 0);
    const pixelPageViews = projectPixelEvents.filter(isPixelPageViewEvent).reduce((sum, row) => sum + row.count, 0);
    const pixelViewContent = projectPixelEvents.filter(isPixelViewContentEvent).reduce((sum, row) => sum + row.count, 0);
    const pixelLeads = projectPixelEvents.filter(isPixelLeadEvent).reduce((sum, row) => sum + row.count, 0);
    const lpLeads = projectLeads.filter(leadLooksLikeLandingPage);
    const cadastrosStartdayLP = projectLeads.filter(leadCameFromConfirmedStartdayLP).length;
    const cadastrosLP = lpLeads.length;
    const inscricoes = lpLeads.filter((lead) => isEnrolled(lead)).length;
    const lastFiredTime = projectPixelEvents
      .map((row) => row.lastFiredTime)
      .filter(Boolean)
      .sort()
      .at(-1) || '';

    return {
      project,
      metaRows: projectMetaRows,
      leads: projectLeads,
      pixelEvents: projectPixelEvents,
      totals: {
        impressions,
        clicks,
        ctr: impressions > 0 ? (clicks / impressions) * 100 : 0,
        lpViews,
        pixelPageViews,
        pixelViewContent,
        pixelLeads,
        cadastrosLP,
        cadastrosStartdayLP,
        inscricoes,
        spend,
      },
      trackingReliability: buildTrackingReliability({
        metaLeads: projectMetaRows.reduce((sum, row) => sum + row.leads, 0),
        pixelLeads,
        pipefyCadastros: cadastrosLP,
        pixelPageViews,
        lastFiredTime,
      }),
      campaigns: aggregateCampaigns(projectMetaRows, projectCampaignRows),
      cities: aggregateCities(lpLeads),
    };
  });
}

export function getVisibleMarketingProjects(metrics: MarketingProjectMetrics[]): MarketingProjectMetrics[] {
  const withData = metrics.filter((item) => item.metaRows.length > 0 || item.leads.length > 0 || item.pixelEvents.length > 0);
  return withData.length > 0 ? withData : metrics;
}
