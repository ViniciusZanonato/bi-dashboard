'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useData } from '@/contexts/DataContext';
import { KPICard } from '@/components/dashboard-bi/KPICard';
import { DashboardHeader } from '@/components/dashboard-bi/DashboardHeader';
import { DashboardFilterBar } from '@/components/dashboard';
import { allOptionIds, buildFilterOptions, currentSemesterStart, filterByDateRange, formatRangeLabel, toIsoDate } from '@/lib/dashboard/filters';
import { getMetaLeadTracking, type MetaLeadTrackingSource } from '@/lib/dashboard/meta-lead-tracking';


type MetaInsightRow = {
  dateStart: string; dateStop: string; dateMs: number;
  campaign: string; adset: string; ad: string; objective: string; platform: string; accountId: string; accountName: string;
  spend: number; impressions: number; reach: number; clicks: number; linkClicks: number;
  leads: number; purchases: number; purchaseValue: number;
  leadTrackingTrackedSpend: number; leadTrackingAvailable: boolean; leadTrackingSource: MetaLeadTrackingSource;
  cpc: number; cpm: number; ctr: number; frequency: number; costPerResult: number; roas: number;
};

type MetaPixelEventRow = {
  pixelId: string; pixelName: string; accountId: string; accountName: string;
  eventName: string; count: number; dateStart: string; dateEnd: string; dateMs: number; lastFiredTime: string;
};

const TREND_COLORS = ['#eb7e24', '#60a5fa', '#34d399', '#f472b6', '#a78bfa', '#fbbf24', '#fb7185', '#22d3ee', '#94a3b8'];

const norm = (v: unknown) => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();

const toNumber = (value: unknown) => {
  const raw = String(value ?? '').trim();
  if (!raw) return 0;
  const numeric = raw.replace(/[^\d,.-]/g, '');
  if (!numeric) return 0;
  const hasComma = numeric.includes(','), hasDot = numeric.includes('.');
  let n = numeric;
  if (hasComma && hasDot) n = numeric.lastIndexOf(',') > numeric.lastIndexOf('.') ? numeric.replace(/\./g, '').replace(',', '.') : numeric.replace(/,/g, '');
  else if (hasComma) n = numeric.replace(/\./g, '').replace(',', '.');
  else n = numeric.replace(/,/g, '');
  const p = Number(n);
  return Number.isFinite(p) ? p : 0;
};

const parseDate = (value: unknown) => {
  const text = String(value || '').trim();
  if (!text) return 0;
  const d = new Date(text);
  if (!Number.isNaN(d.getTime())) return d.getTime();
  const m = text.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:\s+(\d{1,2}):(\d{2}))?$/);
  if (!m) return 0;
  return new Date(Number(m[3].length === 2 ? `20${m[3]}` : m[3]), Number(m[2]) - 1, Number(m[1]), Number(m[4] || 0), Number(m[5] || 0)).getTime();
};

const valueFromRow = (row: Record<string, unknown>, keys: string[]) => {
  const normalizedKeys = keys.map(norm);
  for (const [rawKey, value] of Object.entries(row)) {
    if (normalizedKeys.some((match) => norm(rawKey) === match)) return value;
  }
  for (const [rawKey, value] of Object.entries(row)) {
    if (normalizedKeys.some((match) => match.length >= 4 && norm(rawKey).includes(match))) return value;
  }
  return '';
};

const numberFromRow = (row: Record<string, unknown>, keys: string[]) => toNumber(valueFromRow(row, keys));
const textFromRow = (row: Record<string, unknown>, keys: string[], fallback = 'Não informado') => {
  const v = String(valueFromRow(row, keys) || '').trim();
  return v || fallback;
};

const parseInsightList = (value: unknown) => {
  const text = String(value || '').trim();
  if (!text || text[0] !== '[') return [] as { action_type?: string; value?: unknown }[];
  try { const p = JSON.parse(text); return Array.isArray(p) ? p : []; } catch { return []; }
};

const metricFromActions = (row: Record<string, unknown>, listKeys: string[], actionTypeHints: string[]) => {
  const hints = actionTypeHints.map((h) => norm(h));
  return listKeys.reduce((acc, lk) => {
    const list = parseInsightList(valueFromRow(row, [lk]));
    return acc + list.reduce((sum, item) => {
      return hints.some((h) => norm(item.action_type || '').includes(h)) ? sum + toNumber(item.value) : sum;
    }, 0);
  }, 0);
};

const accountLabel = (row: Pick<MetaInsightRow, 'accountId' | 'accountName'>) => {
  if (row.accountName && row.accountName !== 'Não informado') return row.accountName;
  return row.accountId || 'Não informado';
};

const normalizeMetaRow = (row: Record<string, unknown>): MetaInsightRow => {
  const leadTracking = getMetaLeadTracking(row);
  const leads = leadTracking.leads;
  const directPurchases = numberFromRow(row, ['purchases', 'purchase', 'compras']);
  const purchasesFromActions = metricFromActions(row, ['actions', 'acoes_json'], ['purchase', 'omni_purchase']);
  const purchases = Math.max(directPurchases, purchasesFromActions);
  const purchaseValueDirect = numberFromRow(row, ['purchase_value', 'valor_compra', 'revenue']);
  const purchaseValueFromActions = metricFromActions(row, ['action_values', 'valores_acoes_json'], ['purchase', 'omni_purchase']);
  const purchaseValue = Math.max(purchaseValueDirect, purchaseValueFromActions);
  const spend = numberFromRow(row, ['spend', 'gasto', 'investimento', 'invest']);
  const impressions = numberFromRow(row, ['impressions', 'impressoes']);
  const reach = numberFromRow(row, ['reach', 'alcance']);
  const clicks = numberFromRow(row, ['clicks', 'cliques']);
  const linkClicks = Math.max(numberFromRow(row, ['inline_link_clicks', 'cliques_link', 'link_clicks']), metricFromActions(row, ['actions'], ['link_click']));
  const cpc = numberFromRow(row, ['cpc']);
  const cpm = numberFromRow(row, ['cpm']);
  const ctr = numberFromRow(row, ['ctr_percent', 'ctr']);
  const frequency = numberFromRow(row, ['frequency', 'frequencia']);
  const costPerResult = numberFromRow(row, ['cost_per_result', 'custo_por_resultado']);
  const roas = Math.max(numberFromRow(row, ['purchase_roas', 'roas']), spend > 0 ? purchaseValue / spend : 0);
  const dateStart = textFromRow(row, ['date_start', 'data_inicio'], '');
  const dateStop = textFromRow(row, ['date_stop', 'data_fim'], '');
  const accountId = String(row._account_id ?? row.conta_id ?? valueFromRow(row, ['account_id', 'conta_id']) ?? '').trim();
  return {
    dateStart, dateStop, dateMs: parseDate(dateStart || dateStop),
    campaign: textFromRow(row, ['campanha_nome', 'campaign_name', 'nome_campanha']),
    adset: textFromRow(row, ['conjunto_nome', 'adset_name', 'conjunto_anuncios', 'nome_conjunto']),
    ad: textFromRow(row, ['anuncio_nome', 'ad_name', 'nome_anuncio']),
    objective: textFromRow(row, ['objective', 'objetivo']),
    platform: textFromRow(row, ['publisher_platform', 'plataforma']),
    accountId,
    accountName: textFromRow(row, ['account_name', 'conta_nome'], accountId || 'Não informado'),
    spend, impressions, reach, clicks, linkClicks, leads, purchases, purchaseValue,
    leadTrackingTrackedSpend: leadTracking.isTracked ? spend : 0,
    leadTrackingAvailable: leadTracking.isTracked,
    leadTrackingSource: leadTracking.source,
    cpc, cpm, ctr, frequency, costPerResult, roas,
  };
};


const fmtCur = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
const fmtCompactCur = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', notation: 'compact', maximumFractionDigits: 1 }).format(v);
const fmtInt = (v: number) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }).format(v);
const fmtPct = (v: number) => `${v.toFixed(1)}%`;
const fmtRoas = (v: number) => (v > 0 ? `${v.toFixed(2)}x` : '—');

const fmtShortDate = (value: string) => {
  const ms = parseDate(value);
  if (!ms) return value;
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' }).format(new Date(ms));
};

const normalizePixelEvent = (row: Record<string, unknown>): MetaPixelEventRow => {
  const dateStart = textFromRow(row, ['dateStart', 'date_start', 'data_inicio'], '');
  const dateEnd = textFromRow(row, ['dateEnd', 'date_end', 'data_fim'], '');
  const lastFiredTime = textFromRow(row, ['lastFiredTime', 'last_fired_time'], '');
  return {
    pixelId: textFromRow(row, ['pixelId', 'pixel_id'], ''),
    pixelName: textFromRow(row, ['pixelName', 'pixel_name'], 'Pixel sem nome'),
    accountId: textFromRow(row, ['accountId', 'account_id', 'conta_id'], ''),
    accountName: textFromRow(row, ['accountName', 'account_name', 'conta_nome'], 'Não informado'),
    eventName: textFromRow(row, ['eventName', 'event_name', 'event'], ''),
    count: numberFromRow(row, ['count', 'value', 'total']),
    dateStart,
    dateEnd,
    dateMs: parseDate(dateEnd || dateStart || lastFiredTime),
    lastFiredTime,
  };
};

const isPixelEvent = (row: MetaPixelEventRow, names: string[]) => {
  const eventName = norm(row.eventName).replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return names.some((name) => eventName === name || eventName.endsWith(`_${name}`));
};

const trackingStatus = (pixelLeads: number, pipefyCadastros: number) => {
  if (pixelLeads === 0 && pipefyCadastros === 0) return { label: 'Sem lead no período', tone: 'var(--ink-3)', gapPct: null as number | null };
  const gapPct = (Math.abs(pixelLeads - pipefyCadastros) / Math.max(pixelLeads, pipefyCadastros, 1)) * 100;
  if (gapPct <= 15) return { label: 'Tracking coerente', tone: 'var(--pos)', gapPct };
  if (gapPct <= 35) return { label: 'Divergência moderada', tone: 'var(--warn)', gapPct };
  return { label: 'Divergência alta', tone: 'var(--neg)', gapPct };
};

const leadMetricLabel = (row: { leads: number; leadTrackingAvailable: boolean; cpl: number }) => {
  if (!row.leadTrackingAvailable) return 'tracking indisponível';
  if (row.leads > 0) return `CPL ${fmtCur(row.cpl)}`;
  return '0 leads rastreados';
};

const leadMetricCell = (row: { leads: number; leadTrackingAvailable: boolean; cpl: number }) => {
  if (!row.leadTrackingAvailable) return 'Indisp.';
  if (row.leads > 0) return fmtCur(row.cpl);
  return '—';
};

const leadCountCell = (row: { leads: number; leadTrackingAvailable: boolean }) =>
  row.leadTrackingAvailable ? fmtInt(row.leads) : 'Indisp.';

const MetricBars: React.FC<{ title: string; items: { name: string; value: number }[]; formatCurrency?: boolean }> = ({ title, items, formatCurrency: asCurrency }) => (
  <section className="panel p-6">
    <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink-0)', marginBottom: 16 }}>{title}</h2>
    <div className="space-y-2">
      {items.length > 0 ? items.map((item) => {
        const pct = Math.round((item.value / (items[0]?.value || 1)) * 100);
        return (
          <div key={item.name} className="space-y-1">
            <div className="flex justify-between text-xs gap-2">
              <span className="truncate" style={{ color: 'var(--ink-2)' }}>{item.name}</span>
              <span className="font-bold whitespace-nowrap" style={{ color: 'var(--brand)' }}>
                {asCurrency ? fmtCur(item.value) : fmtInt(item.value)}
              </span>
            </div>
            <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--line-2)' }}>
              <div className="h-full rounded-full" style={{ width: `${pct}%`, background: 'var(--brand)' }} />
            </div>
          </div>
        );
      }) : <p className="text-sm italic" style={{ color: 'var(--ink-3)' }}>Sem dados no período.</p>}
    </div>
  </section>
);

export default function DashboardMarketingPage() {
  const {
    leads,
    leadsVestibular,
    metaAds,
    metaAccounts,
    metaPixels,
    metaPixelEvents,
    metaSource,
    metaSyncError,
    metaPixelSyncError,
    config,
    isLoading,
    refreshData,
  } = useData();
  const [fromDate, setFromDate] = useState<string>(toIsoDate(currentSemesterStart()));
  const [toDate, setToDate] = useState<string>('');
  const [selectedCampanhas, setSelectedCampanhas] = useState<Set<string>>(new Set());
  const [selectedConjuntos, setSelectedConjuntos] = useState<Set<string>>(new Set());
  const [selectedPlataformas, setSelectedPlataformas] = useState<Set<string>>(new Set());
  const [selectedObjetivos, setSelectedObjetivos] = useState<Set<string>>(new Set());
  const [selectedContas, setSelectedContas] = useState<Set<string>>(new Set());
  const [openFilter, setOpenFilter] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeTrendCampaign, setActiveTrendCampaign] = useState<string | null>(null);

  const normalizedRows = useMemo(() =>
    metaAds.map((row) => normalizeMetaRow(row as Record<string, unknown>))
      .filter((row) => row.dateMs > 0 && (row.spend > 0 || row.impressions > 0 || row.clicks > 0 || row.leads > 0)),
    [metaAds]
  );

  const dateRows = useMemo(
    () => filterByDateRange(normalizedRows, fromDate, toDate, (row) => row.dateMs > 0 ? new Date(row.dateMs) : null),
    [normalizedRows, fromDate, toDate]
  );
  const campanhaOptions = useMemo(() => buildFilterOptions(dateRows, (row) => row.campaign), [dateRows]);
  const conjuntoOptions = useMemo(() => buildFilterOptions(dateRows, (row) => row.adset), [dateRows]);
  const plataformaOptions = useMemo(() => buildFilterOptions(dateRows, (row) => row.platform), [dateRows]);
  const objetivoOptions = useMemo(() => buildFilterOptions(dateRows, (row) => row.objective), [dateRows]);
  const contaOptions = useMemo(() => buildFilterOptions(dateRows, accountLabel), [dateRows]);

  useEffect(() => { if (selectedCampanhas.size === 0 && campanhaOptions.length > 0) setSelectedCampanhas(allOptionIds(campanhaOptions)); }, [campanhaOptions, selectedCampanhas.size]);
  useEffect(() => { if (selectedConjuntos.size === 0 && conjuntoOptions.length > 0) setSelectedConjuntos(allOptionIds(conjuntoOptions)); }, [conjuntoOptions, selectedConjuntos.size]);
  useEffect(() => { if (selectedPlataformas.size === 0 && plataformaOptions.length > 0) setSelectedPlataformas(allOptionIds(plataformaOptions)); }, [plataformaOptions, selectedPlataformas.size]);
  useEffect(() => { if (selectedObjetivos.size === 0 && objetivoOptions.length > 0) setSelectedObjetivos(allOptionIds(objetivoOptions)); }, [objetivoOptions, selectedObjetivos.size]);
  useEffect(() => { if (selectedContas.size === 0 && contaOptions.length > 0) setSelectedContas(allOptionIds(contaOptions)); }, [contaOptions, selectedContas.size]);

  const scopedRows = useMemo(() => {
    if (selectedCampanhas.size === 0 || selectedConjuntos.size === 0 || selectedPlataformas.size === 0 || selectedObjetivos.size === 0 || selectedContas.size === 0) return [];
    return dateRows.filter((row) =>
      selectedCampanhas.has(row.campaign) && selectedConjuntos.has(row.adset) && selectedPlataformas.has(row.platform) &&
      selectedObjetivos.has(row.objective) && selectedContas.has(accountLabel(row))
    );
  }, [dateRows, selectedCampanhas, selectedConjuntos, selectedPlataformas, selectedObjetivos, selectedContas]);
  const rangeLabel = formatRangeLabel(fromDate, toDate);

  const totals = useMemo(() => {
    const spend = scopedRows.reduce((a, r) => a + r.spend, 0);
    const impressions = scopedRows.reduce((a, r) => a + r.impressions, 0);
    const reach = scopedRows.reduce((a, r) => a + r.reach, 0);
    const clicks = scopedRows.reduce((a, r) => a + r.clicks, 0);
    const linkClicks = scopedRows.reduce((a, r) => a + r.linkClicks, 0);
    const leads = scopedRows.reduce((a, r) => a + r.leads, 0);
    const trackedLeadSpend = scopedRows.reduce((a, r) => a + r.leadTrackingTrackedSpend, 0);
    const trackedLeadRows = scopedRows.reduce((a, r) => a + (r.leadTrackingAvailable ? 1 : 0), 0);
    const purchases = scopedRows.reduce((a, r) => a + r.purchases, 0);
    const purchaseValue = scopedRows.reduce((a, r) => a + r.purchaseValue, 0);
    return {
      spend, impressions, reach, clicks, linkClicks, leads, trackedLeadSpend, trackedLeadRows, purchases, purchaseValue,
      ctr: impressions > 0 ? (clicks / impressions) * 100 : 0,
      linkCtr: impressions > 0 ? (linkClicks / impressions) * 100 : 0,
      cpc: clicks > 0 ? spend / clicks : 0,
      cpl: leads > 0 ? trackedLeadSpend / leads : 0,
      cpa: purchases > 0 ? spend / purchases : 0,
      cpm: impressions > 0 ? (spend / impressions) * 1000 : 0,
      frequency: reach > 0 ? impressions / reach : 0,
      roas: spend > 0 ? purchaseValue / spend : 0,
    };
  }, [scopedRows]);

  const hasTrackedLeadData = totals.trackedLeadRows > 0;
  const hasPurchaseData = totals.purchases > 0 || totals.purchaseValue > 0;
  const trackedLeadSpendShare = totals.spend > 0 ? (totals.trackedLeadSpend / totals.spend) * 100 : 0;

  const normalizedPixelEvents = useMemo(
    () => (metaPixelEvents as Record<string, unknown>[]).map(normalizePixelEvent).filter((row) => row.eventName && row.count > 0),
    [metaPixelEvents]
  );

  const scopedPixelEvents = useMemo(() => {
    const byDate = filterByDateRange(normalizedPixelEvents, fromDate, toDate, (row) => row.dateMs > 0 ? new Date(row.dateMs) : null);
    if (selectedContas.size === 0) return [];
    return byDate.filter((row) => selectedContas.has(row.accountName) || selectedContas.has(row.accountId));
  }, [fromDate, normalizedPixelEvents, selectedContas, toDate]);

  const pipefyLeadsInRange = useMemo(() => {
    const allLeads = [...(leads as Record<string, unknown>[]), ...(leadsVestibular as Record<string, unknown>[])];
    return filterByDateRange(allLeads, fromDate, toDate, (row) => {
      const dateMs = parseDate(valueFromRow(row, ['data_criacao', 'created_at', 'created', 'data']));
      return dateMs > 0 ? new Date(dateMs) : null;
    });
  }, [fromDate, leads, leadsVestibular, toDate]);

  const pixelSummary = useMemo(() => {
    const pixelLeads = scopedPixelEvents.filter((row) => isPixelEvent(row, ['LEAD'])).reduce((sum, row) => sum + row.count, 0);
    const pixelPageViews = scopedPixelEvents.filter((row) => isPixelEvent(row, ['PAGEVIEW', 'PAGE_VIEW'])).reduce((sum, row) => sum + row.count, 0);
    const pixelViewContent = scopedPixelEvents.filter((row) => isPixelEvent(row, ['VIEWCONTENT', 'VIEW_CONTENT'])).reduce((sum, row) => sum + row.count, 0);
    const lastFiredTime = scopedPixelEvents.map((row) => row.lastFiredTime).filter(Boolean).sort().at(-1) || '';
    const uniquePixels = new Set(scopedPixelEvents.map((row) => row.pixelId).filter(Boolean)).size;
    const status = trackingStatus(pixelLeads, pipefyLeadsInRange.length);
    return { pixelLeads, pixelPageViews, pixelViewContent, lastFiredTime, uniquePixels, status };
  }, [pipefyLeadsInRange.length, scopedPixelEvents]);

  const pixelEventBreakdown = useMemo(() => {
    const grouped = scopedPixelEvents.reduce<Record<string, { eventName: string; count: number }>>((acc, row) => {
      if (!acc[row.eventName]) acc[row.eventName] = { eventName: row.eventName, count: 0 };
      acc[row.eventName].count += row.count;
      return acc;
    }, {});
    return Object.values(grouped).sort((a, b) => b.count - a.count).slice(0, 8);
  }, [scopedPixelEvents]);

  const campaignPerformance = useMemo(() => {
    const grouped = scopedRows.reduce<Record<string, any>>((acc, row) => {
      if (!acc[row.campaign]) acc[row.campaign] = { campaign: row.campaign, spend: 0, impressions: 0, clicks: 0, leads: 0, trackedLeadSpend: 0, trackedLeadRows: 0, purchases: 0, purchaseValue: 0 };
      acc[row.campaign].spend += row.spend; acc[row.campaign].impressions += row.impressions;
      acc[row.campaign].clicks += row.clicks; acc[row.campaign].leads += row.leads;
      acc[row.campaign].trackedLeadSpend += row.leadTrackingTrackedSpend;
      acc[row.campaign].trackedLeadRows += row.leadTrackingAvailable ? 1 : 0;
      acc[row.campaign].purchases += row.purchases; acc[row.campaign].purchaseValue += row.purchaseValue;
      return acc;
    }, {});
    return Object.values(grouped).map((r) => ({
      ...r,
      leadTrackingAvailable: r.trackedLeadRows > 0,
      ctr: r.impressions > 0 ? (r.clicks / r.impressions) * 100 : 0,
      cpl: r.leads > 0 ? r.trackedLeadSpend / r.leads : 0,
      roas: r.spend > 0 ? r.purchaseValue / r.spend : 0,
    })).sort((a: any, b: any) => b.spend - a.spend).slice(0, 12);
  }, [scopedRows]);

  const adsetBreakdown = useMemo(() => {
    const grouped = scopedRows.reduce<Record<string, any>>((acc, row) => {
      const key = row.adset || 'Não informado';
      if (!acc[key]) acc[key] = { adset: key, spend: 0, impressions: 0, clicks: 0, leads: 0, trackedLeadSpend: 0, trackedLeadRows: 0, purchases: 0, purchaseValue: 0 };
      acc[key].spend += row.spend;
      acc[key].impressions += row.impressions;
      acc[key].clicks += row.clicks;
      acc[key].leads += row.leads;
      acc[key].trackedLeadSpend += row.leadTrackingTrackedSpend;
      acc[key].trackedLeadRows += row.leadTrackingAvailable ? 1 : 0;
      acc[key].purchases += row.purchases;
      acc[key].purchaseValue += row.purchaseValue;
      return acc;
    }, {});
    return Object.values(grouped).map((r) => ({
      ...r,
      leadTrackingAvailable: r.trackedLeadRows > 0,
      ctr: r.impressions > 0 ? (r.clicks / r.impressions) * 100 : 0,
      cpl: r.leads > 0 ? r.trackedLeadSpend / r.leads : 0,
      roas: r.spend > 0 ? r.purchaseValue / r.spend : 0,
    })).sort((a: any, b: any) => b.spend - a.spend).slice(0, 12);
  }, [scopedRows]);

  const objectiveBreakdown = useMemo(() => {
    const g = scopedRows.reduce<Record<string, number>>((acc, r) => { acc[r.objective] = (acc[r.objective] || 0) + r.spend; return acc; }, {});
    return Object.entries(g).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 8);
  }, [scopedRows]);

  const platformBreakdown = useMemo(() => {
    const g = scopedRows.reduce<Record<string, number>>((acc, r) => { acc[r.platform] = (acc[r.platform] || 0) + r.impressions; return acc; }, {});
    return Object.entries(g).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 8);
  }, [scopedRows]);

  const accountBreakdown = useMemo(() => {
    const grouped = scopedRows.reduce<Record<string, { name: string; spend: number; impressions: number; clicks: number; leads: number; trackedLeadSpend: number; trackedLeadRows: number; purchases: number; purchaseValue: number }>>((acc, row) => {
      const key = accountLabel(row);
      if (!acc[key]) acc[key] = { name: key, spend: 0, impressions: 0, clicks: 0, leads: 0, trackedLeadSpend: 0, trackedLeadRows: 0, purchases: 0, purchaseValue: 0 };
      acc[key].spend += row.spend;
      acc[key].impressions += row.impressions;
      acc[key].clicks += row.clicks;
      acc[key].leads += row.leads;
      acc[key].trackedLeadSpend += row.leadTrackingTrackedSpend;
      acc[key].trackedLeadRows += row.leadTrackingAvailable ? 1 : 0;
      acc[key].purchases += row.purchases;
      acc[key].purchaseValue += row.purchaseValue;
      return acc;
    }, {});
    return Object.values(grouped)
      .map((row) => ({
        ...row,
        leadTrackingAvailable: row.trackedLeadRows > 0,
        ctr: row.impressions > 0 ? (row.clicks / row.impressions) * 100 : 0,
        cpl: row.leads > 0 ? row.trackedLeadSpend / row.leads : 0,
        roas: row.spend > 0 ? row.purchaseValue / row.spend : 0,
      }))
      .sort((a, b) => b.spend - a.spend);
  }, [scopedRows]);

  const adBreakdown = useMemo(() => {
    const grouped = scopedRows.reduce<Record<string, { ad: string; campaign: string; spend: number; impressions: number; clicks: number; leads: number; trackedLeadSpend: number; trackedLeadRows: number; frequencyTotal: number; rows: number }>>((acc, row) => {
      const key = `${row.ad}__${row.campaign}`;
      if (!acc[key]) acc[key] = { ad: row.ad, campaign: row.campaign, spend: 0, impressions: 0, clicks: 0, leads: 0, trackedLeadSpend: 0, trackedLeadRows: 0, frequencyTotal: 0, rows: 0 };
      acc[key].spend += row.spend;
      acc[key].impressions += row.impressions;
      acc[key].clicks += row.clicks;
      acc[key].leads += row.leads;
      acc[key].trackedLeadSpend += row.leadTrackingTrackedSpend;
      acc[key].trackedLeadRows += row.leadTrackingAvailable ? 1 : 0;
      acc[key].frequencyTotal += row.frequency;
      acc[key].rows += 1;
      return acc;
    }, {});
    return Object.values(grouped)
      .map((row) => ({
        ...row,
        leadTrackingAvailable: row.trackedLeadRows > 0,
        frequency: row.rows > 0 ? row.frequencyTotal / row.rows : 0,
        ctr: row.impressions > 0 ? (row.clicks / row.impressions) * 100 : 0,
        cpl: row.leads > 0 ? row.trackedLeadSpend / row.leads : 0,
      }))
      .sort((a, b) => b.spend - a.spend)
      .slice(0, 12);
  }, [scopedRows]);

  const fatigueRows = useMemo(
    () => adBreakdown.filter((row) => row.frequency >= 3).slice(0, 5),
    [adBreakdown]
  );

  const campaignTrend = useMemo(() => {
    const campaignTotals = scopedRows.reduce<Record<string, number>>((acc, row) => {
      acc[row.campaign] = (acc[row.campaign] || 0) + row.spend;
      return acc;
    }, {});
    const sortedCampaigns = Object.entries(campaignTotals)
      .sort((a, b) => b[1] - a[1])
    const topCampaigns = sortedCampaigns.slice(0, 8);
    const series = topCampaigns.map(([name, total], index) => ({
      key: `campaign_${index}`,
      name,
      total,
      color: TREND_COLORS[index % TREND_COLORS.length],
    }));
    const hasOther = Object.keys(campaignTotals).length > series.length;
    if (hasOther) {
      const otherTotal = sortedCampaigns
        .slice(8)
        .reduce((sum, [, total]) => sum + total, 0);
      series.push({ key: 'campaign_other', name: 'Outras campanhas', total: otherTotal, color: TREND_COLORS.at(-1) || '#94a3b8' });
    }

    const campaignKeys = new Map(topCampaigns.map(([name], index) => [name, `campaign_${index}`]));
    const rowsByDate = scopedRows.reduce<Record<string, Record<string, number | string>>>((acc, row) => {
      const date = row.dateStart || row.dateStop || 'Sem data';
      const key = campaignKeys.get(row.campaign) || 'campaign_other';
      acc[date] ||= { date, ts: parseDate(date) };
      acc[date][key] = Number(acc[date][key] || 0) + row.spend;
      return acc;
    }, {});

    const rows = Object.values(rowsByDate)
      .map((row) => {
        series.forEach(({ key }) => { row[key] ||= 0; });
        return row;
      })
      .sort((a, b) => Number(a.ts) - Number(b.ts))
      .slice(-14);

    return { rows, series };
  }, [scopedRows]);

  const hasMetaCredentials = useMemo(() => {
    if (metaSource === 'meta_api' || metaAccounts.length > 0 || metaAds.length > 0) return true;
    if (!config || typeof config !== 'object') return false;
    const entries = Object.entries(config as Record<string, unknown>);
    const hasToken = entries.some(([k, v]) => norm(k).includes('META') && norm(k).includes('TOKEN') && String(v || '').trim().length > 0);
    const hasAccount = entries.some(([k, v]) => norm(k).includes('META') && norm(k).includes('ACCOUNT') && String(v || '').trim().length > 0);
    return hasToken && hasAccount;
  }, [config, metaAccounts.length, metaAds.length, metaSource]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refreshData();
    } finally {
      setIsRefreshing(false);
    }
  };

  const metaNotice = !hasMetaCredentials
    ? {
      title: 'Meta Ads não está conectado',
      description: 'Usando dados salvos quando disponíveis.',
      tone: 'warn' as const,
    }
    : metaSyncError
      ? {
        title: 'Falha ao sincronizar Meta Ads',
        description: metaSyncError,
        tone: 'danger' as const,
      }
      : normalizedRows.length === 0
        ? {
          title: 'Sem dados de Meta no período',
          description: 'Ajuste o período ou atualize os dados.',
          tone: 'warn' as const,
        }
        : null;

  if (isLoading) return (
    <div className="flex-1 flex items-center justify-center" style={{ background: 'var(--bg-0)' }}>
      <div className="animate-spin rounded-full h-10 w-10" style={{ border: '2px solid var(--line-2)', borderBottomColor: 'var(--brand)' }} />
    </div>
  );

  return (
    <div className="flex-1 overflow-auto px-6 pb-10" style={{ background: 'var(--bg-0)' }}>
      <DashboardHeader
        title="Marketing"
        subtitle={metaSource === 'meta_api'
          ? `Meta Ads Insights (API ativa, ${metaAccounts.length} conta(s)) · ${rangeLabel}`
          : `Meta Ads Insights (Supabase analytics_meta_insights) · ${rangeLabel}`}
        breadcrumb="SETORES / MARKETING"
        onRefresh={handleRefresh}
        isRefreshing={isRefreshing}
        actions={
          <DashboardFilterBar
            fromDate={fromDate}
            toDate={toDate}
            onDateChange={(from, to) => { setFromDate(from); setToDate(to); }}
            onSemester={() => { setFromDate(toIsoDate(currentSemesterStart())); setToDate(''); }}
            onAllDates={() => { setFromDate(''); setToDate(''); }}
            groups={[
              { key: 'campanha', label: 'Campanha', options: campanhaOptions, selectedIds: selectedCampanhas, onChange: setSelectedCampanhas, onSelectAll: () => setSelectedCampanhas(allOptionIds(campanhaOptions)), isOpen: openFilter === 'campanha', onToggle: () => setOpenFilter(openFilter === 'campanha' ? null : 'campanha') },
              { key: 'conjunto', label: 'Conjunto', options: conjuntoOptions, selectedIds: selectedConjuntos, onChange: setSelectedConjuntos, onSelectAll: () => setSelectedConjuntos(allOptionIds(conjuntoOptions)), isOpen: openFilter === 'conjunto', onToggle: () => setOpenFilter(openFilter === 'conjunto' ? null : 'conjunto') },
              { key: 'plataforma', label: 'Plataforma', options: plataformaOptions, selectedIds: selectedPlataformas, onChange: setSelectedPlataformas, onSelectAll: () => setSelectedPlataformas(allOptionIds(plataformaOptions)), isOpen: openFilter === 'plataforma', onToggle: () => setOpenFilter(openFilter === 'plataforma' ? null : 'plataforma') },
              { key: 'objetivo', label: 'Objetivo', options: objetivoOptions, selectedIds: selectedObjetivos, onChange: setSelectedObjetivos, onSelectAll: () => setSelectedObjetivos(allOptionIds(objetivoOptions)), isOpen: openFilter === 'objetivo', onToggle: () => setOpenFilter(openFilter === 'objetivo' ? null : 'objetivo') },
              { key: 'conta', label: 'Conta', options: contaOptions, selectedIds: selectedContas, onChange: setSelectedContas, onSelectAll: () => setSelectedContas(allOptionIds(contaOptions)), isOpen: openFilter === 'conta', onToggle: () => setOpenFilter(openFilter === 'conta' ? null : 'conta') },
            ]}
          />
        }
      />

      <div className="mt-8 space-y-8">
        {metaNotice && (
          <section
            className="panel p-5"
            style={{
              border: `1px solid ${metaNotice.tone === 'danger' ? 'color-mix(in oklab, var(--neg) 34%, var(--line))' : 'color-mix(in oklab, var(--warn) 34%, var(--line))'}`,
              background: metaNotice.tone === 'danger'
                ? 'linear-gradient(180deg, color-mix(in oklab, var(--neg) 10%, var(--bg-1)), var(--bg-1))'
                : 'linear-gradient(180deg, color-mix(in oklab, var(--warn) 10%, var(--bg-1)), var(--bg-1))',
            }}
          >
            <p style={{ margin: 0, fontSize: 13, fontWeight: 800, color: metaNotice.tone === 'danger' ? 'var(--neg)' : 'var(--warn)' }}>
              {metaNotice.title}
            </p>
            <p style={{ margin: '6px 0 0', fontSize: 13, lineHeight: 1.5, color: 'var(--ink-2)' }}>
              {metaNotice.description}
            </p>
          </section>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
          <KPICard title="Investimento" value={fmtCur(totals.spend)} isAccent />
          <KPICard title="Impressões" value={fmtInt(totals.impressions)} />
          <KPICard title="Alcance" value={fmtInt(totals.reach)} />
          <KPICard title="Cliques" value={fmtInt(totals.clicks)} />
          <KPICard title="CTR (todos cliques)" value={`${totals.ctr.toFixed(2)}%`} />
          <KPICard title="CTR (link)" value={`${totals.linkCtr.toFixed(2)}%`} />
          <KPICard title="CPC" value={fmtCur(totals.cpc)} />
          <KPICard title="CPM" value={fmtCur(totals.cpm)} />
          {hasTrackedLeadData ? (
            <>
              <KPICard
                title="Leads (Meta)"
                value={fmtInt(totals.leads)}
                subtitle={totals.leads > 0 ? `${fmtPct(trackedLeadSpendShare)} do investimento com tracking` : 'Tracking disponível, sem lead no período'}
                isAccent
              />
              <KPICard
                title="CPL"
                value={totals.leads > 0 ? fmtCur(totals.cpl) : '—'}
                subtitle={`${fmtCur(totals.trackedLeadSpend)} em mídia com lead rastreável`}
                isAccent
              />
            </>
          ) : (
            <KPICard title="Leads / CPL" value="—" subtitle="Tracking de lead indisponível no Supabase" />
          )}
          <KPICard
            title="Leads (Pixel)"
            value={scopedPixelEvents.length > 0 ? fmtInt(pixelSummary.pixelLeads) : '—'}
            subtitle={scopedPixelEvents.length > 0 ? `${pixelSummary.status.label}${pixelSummary.status.gapPct === null ? '' : ` · gap ${fmtPct(pixelSummary.status.gapPct)}`}` : 'Pixel sem evento no filtro'}
            trend={pixelSummary.status.tone === 'var(--neg)' ? 'down' : pixelSummary.status.tone === 'var(--pos)' ? 'up' : 'neutral'}
            trendValue={pipefyLeadsInRange.length > 0 ? `${fmtInt(pipefyLeadsInRange.length)} Pipefy` : undefined}
          />
          <KPICard
            title="PageViews (Pixel)"
            value={scopedPixelEvents.length > 0 ? fmtInt(pixelSummary.pixelPageViews) : '—'}
            subtitle={pixelSummary.lastFiredTime ? `Último disparo ${new Date(pixelSummary.lastFiredTime).toLocaleDateString('pt-BR')}` : `${pixelSummary.uniquePixels} pixel(s) no filtro`}
          />
          {hasPurchaseData ? (
            <>
              <KPICard title="Compras" value={fmtInt(totals.purchases)} />
              <KPICard title="CPA (Compra)" value={fmtCur(totals.cpa)} />
              <KPICard title="Receita (compra)" value={fmtCur(totals.purchaseValue)} />
              <KPICard title="ROAS" value={fmtRoas(totals.roas)} />
            </>
          ) : (
            <KPICard title="Compras / ROAS" value="—" subtitle="Sem dado rastreado no Supabase" />
          )}
          <KPICard
            title="Frequência média"
            value={totals.frequency.toFixed(2)}
            subtitle={fatigueRows.length > 0 ? `${fatigueRows.length} anúncio(s) acima de 3.0` : 'Sem fadiga crítica'}
            trend={fatigueRows.length > 0 ? 'down' : 'neutral'}
            trendValue={fatigueRows.length > 0 ? 'Atenção' : undefined}
          />
        </div>

        <section className="panel p-6" style={{ border: `1px solid color-mix(in oklab, ${pixelSummary.status.tone} 28%, var(--line))` }}>
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 mb-5">
            <div>
              <h2 style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink-0)', marginBottom: 8 }}>Tracking</h2>
              <span className="inline-flex rounded-lg px-2 py-1 text-[11px] font-semibold"
                style={{ color: pixelSummary.status.tone, border: `1px solid color-mix(in oklab, ${pixelSummary.status.tone} 35%, var(--line))`, background: 'var(--bg-3)' }}>
                {pixelSummary.status.label}
              </span>
              {metaPixelSyncError && <p className="text-xs mt-2" style={{ color: 'var(--neg)' }}>Erro Pixel</p>}
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 min-w-fit">
              <div>
                <p className="text-[10px] uppercase tracking-widest" style={{ color: 'var(--ink-3)' }}>Pixels</p>
                <p className="text-lg font-bold" style={{ color: 'var(--ink-0)' }}>{fmtInt(metaPixels.length || pixelSummary.uniquePixels)}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-widest" style={{ color: 'var(--ink-3)' }}>Pixel Lead</p>
                <p className="text-lg font-bold" style={{ color: 'var(--ink-0)' }}>{fmtInt(pixelSummary.pixelLeads)}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-widest" style={{ color: 'var(--ink-3)' }}>Pipefy</p>
                <p className="text-lg font-bold" style={{ color: 'var(--ink-0)' }}>{fmtInt(pipefyLeadsInRange.length)}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-widest" style={{ color: 'var(--ink-3)' }}>ViewContent</p>
                <p className="text-lg font-bold" style={{ color: 'var(--ink-0)' }}>{fmtInt(pixelSummary.pixelViewContent)}</p>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            {pixelEventBreakdown.length > 0 ? pixelEventBreakdown.map((row) => (
              <div key={row.eventName} className="rounded-xl p-3" style={{ border: '1px solid var(--line)', background: 'var(--bg-3)' }}>
                <p className="text-xs font-semibold truncate" style={{ color: 'var(--ink-0)' }}>{row.eventName}</p>
                <p className="text-lg font-bold mt-1" style={{ color: 'var(--brand)' }}>{fmtInt(row.count)}</p>
              </div>
            )) : (
              <p className="text-sm italic" style={{ color: 'var(--ink-3)' }}>Sem eventos de Pixel no filtro atual.</p>
            )}
          </div>
        </section>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <section className="panel p-6">
            <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink-0)', marginBottom: 16 }}>Contas Meta</h2>
            <div className="space-y-3">
              {accountBreakdown.length > 0 ? accountBreakdown.map((row) => (
                <div key={row.name} className="rounded-xl p-3" style={{ border: '1px solid var(--line)', background: 'var(--bg-3)' }}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold" style={{ color: 'var(--ink-0)' }}>{row.name}</p>
                      <p className="text-[11px] mt-1" style={{ color: 'var(--ink-3)' }}>
                        {fmtInt(row.impressions)} impressões · {fmtInt(row.clicks)} cliques · CTR {row.ctr.toFixed(2)}%
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold" style={{ color: 'var(--brand)' }}>{fmtCur(row.spend)}</p>
                      <p className="text-[11px]" style={{ color: 'var(--ink-3)' }}>
                        {leadMetricLabel(row)}
                      </p>
                    </div>
                  </div>
                </div>
              )) : (
                <p className="text-sm italic" style={{ color: 'var(--ink-3)' }}>Sem contas no período.</p>
              )}
            </div>
          </section>

          <section className="panel p-6 xl:col-span-2">
            <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink-0)', marginBottom: 16 }}>Campanhas com maior investimento</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="text-[10px] uppercase tracking-widest" style={{ borderBottom: '1px solid var(--line)', color: 'var(--ink-3)' }}>
                    <th className="pb-3">Campanha</th>
                    <th className="pb-3 text-right">Investimento</th>
                    <th className="pb-3 text-center">Impressões</th>
                    <th className="pb-3 text-center">Cliques</th>
                    <th className="pb-3 text-center">Leads</th>
                    <th className="pb-3 text-right">CTR</th>
                    <th className="pb-3 text-right">CPL</th>
                    <th className="pb-3 text-right">ROAS</th>
                  </tr>
                </thead>
                <tbody className="text-sm">
                  {campaignPerformance.length > 0 ? campaignPerformance.map((row: any) => (
                    <tr key={row.campaign} style={{ borderBottom: '1px solid var(--line)' }}>
                      <td className="py-3" style={{ color: 'var(--ink-1)' }}>{row.campaign}</td>
                      <td className="py-3 text-right font-semibold" style={{ color: 'var(--ink-0)' }}>{fmtCur(row.spend)}</td>
                      <td className="py-3 text-center" style={{ color: 'var(--ink-2)' }}>{fmtInt(row.impressions)}</td>
                      <td className="py-3 text-center" style={{ color: 'var(--ink-2)' }}>{fmtInt(row.clicks)}</td>
                      <td className="py-3 text-center" style={{ color: 'var(--ink-0)' }}>{leadCountCell(row)}</td>
                      <td className="py-3 text-right" style={{ color: 'var(--brand)' }}>{row.ctr.toFixed(2)}%</td>
                      <td className="py-3 text-right" style={{ color: 'var(--brand)' }}>{leadMetricCell(row)}</td>
                      <td className="py-3 text-right" style={{ color: 'var(--brand)' }}>{fmtRoas(row.roas)}</td>
                    </tr>
                  )) : (
                    <tr><td className="py-6 italic" colSpan={8} style={{ color: 'var(--ink-3)' }}>Sem dados de campanhas para o período.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

        </div>

        <section className="panel p-6">
          <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink-0)', marginBottom: 16 }}>Tendência diária de investimento</h2>
          <div style={{ height: 320 }}>
            {campaignTrend.rows.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={campaignTrend.rows} margin={{ top: 12, right: 18, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tickFormatter={fmtShortDate}
                    tick={{ fill: 'var(--ink-3)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(value) => fmtCompactCur(Number(value))}
                    tick={{ fill: 'var(--ink-3)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={62}
                  />
                  <Tooltip
                    formatter={(value, name) => [fmtCur(Number(value)), String(name)]}
                    labelFormatter={(label) => fmtShortDate(String(label))}
                    contentStyle={{ background: 'var(--bg-2)', border: '1px solid var(--line)', borderRadius: 6 }}
                    labelStyle={{ color: 'var(--ink-0)' }}
                    itemStyle={{ color: 'var(--ink-1)' }}
                  />
                  {campaignTrend.series.map((series) => {
                    const isActive = !activeTrendCampaign || activeTrendCampaign === series.key;
                    return (
                      <Line
                        key={series.key}
                        type="monotone"
                        dataKey={series.key}
                        name={series.name}
                        stroke={series.color}
                        strokeWidth={activeTrendCampaign === series.key ? 4 : 2.4}
                        strokeOpacity={isActive ? 1 : 0.18}
                        dot={false}
                        activeDot={{ r: activeTrendCampaign === series.key ? 6 : 4 }}
                        onMouseEnter={() => setActiveTrendCampaign(series.key)}
                        onMouseLeave={() => setActiveTrendCampaign(null)}
                      />
                    );
                  })}
                </LineChart>
              </ResponsiveContainer>
            ) : <p className="text-sm italic" style={{ color: 'var(--ink-3)' }}>Sem dados diários.</p>}
          </div>
          {campaignTrend.series.length > 0 && (
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-2">
              {campaignTrend.series.map((series) => {
                const isActive = !activeTrendCampaign || activeTrendCampaign === series.key;
                return (
                  <button
                    key={series.key}
                    type="button"
                    className="flex min-w-0 items-center gap-2 rounded-lg px-3 py-2 text-left transition-opacity"
                    style={{
                      opacity: isActive ? 1 : 0.35,
                      border: `1px solid ${activeTrendCampaign === series.key ? series.color : 'var(--line)'}`,
                      background: activeTrendCampaign === series.key ? 'var(--bg-2)' : 'var(--bg-3)',
                    }}
                    onMouseEnter={() => setActiveTrendCampaign(series.key)}
                    onMouseLeave={() => setActiveTrendCampaign(null)}
                    onFocus={() => setActiveTrendCampaign(series.key)}
                    onBlur={() => setActiveTrendCampaign(null)}
                    aria-label={`Destacar campanha ${series.name}`}
                  >
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: series.color }} />
                    <span className="min-w-0 flex-1 truncate text-xs font-semibold" style={{ color: 'var(--ink-1)' }}>
                      {series.name}
                    </span>
                    <span className="shrink-0 text-[11px] font-bold tabular-nums" style={{ color: series.color }}>
                      {fmtCompactCur(series.total)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="panel p-6">
          <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink-0)', marginBottom: 16 }}>Conjuntos de Anúncios</h2>
          {adsetBreakdown.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="text-[10px] uppercase tracking-widest" style={{ borderBottom: '1px solid var(--line)', color: 'var(--ink-3)' }}>
                    <th className="pb-3">Conjunto</th>
                    <th className="pb-3 text-right">Investimento</th>
                    <th className="pb-3 text-center">Impressões</th>
                    <th className="pb-3 text-center">Cliques</th>
                    <th className="pb-3 text-center">Leads</th>
                    <th className="pb-3 text-right">CTR</th>
                    <th className="pb-3 text-right">CPL</th>
                    <th className="pb-3 text-right">ROAS</th>
                  </tr>
                </thead>
                <tbody className="text-sm">
                  {adsetBreakdown.map((row: any) => (
                    <tr key={row.adset} style={{ borderBottom: '1px solid var(--line)' }}>
                      <td className="py-3" style={{ color: 'var(--ink-1)' }}>{row.adset}</td>
                      <td className="py-3 text-right font-semibold" style={{ color: 'var(--ink-0)' }}>{fmtCur(row.spend)}</td>
                      <td className="py-3 text-center" style={{ color: 'var(--ink-2)' }}>{fmtInt(row.impressions)}</td>
                      <td className="py-3 text-center" style={{ color: 'var(--ink-2)' }}>{fmtInt(row.clicks)}</td>
                      <td className="py-3 text-center" style={{ color: 'var(--ink-0)' }}>{leadCountCell(row)}</td>
                      <td className="py-3 text-right" style={{ color: 'var(--brand)' }}>{row.ctr.toFixed(2)}%</td>
                      <td className="py-3 text-right" style={{ color: 'var(--brand)' }}>{leadMetricCell(row)}</td>
                      <td className="py-3 text-right" style={{ color: 'var(--brand)' }}>{fmtRoas(row.roas)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm italic" style={{ color: 'var(--ink-3)' }}>Sem dados de conjunto.</p>
          )}
        </section>

        <section className="panel p-6">
          <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--ink-0)', marginBottom: 16 }}>Anúncios com maior investimento</h2>
          {adBreakdown.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="text-[10px] uppercase tracking-widest" style={{ borderBottom: '1px solid var(--line)', color: 'var(--ink-3)' }}>
                    <th className="pb-3">Anúncio</th>
                    <th className="pb-3">Campanha</th>
                    <th className="pb-3 text-right">Investimento</th>
                    <th className="pb-3 text-center">Impressões</th>
                    <th className="pb-3 text-center">Cliques</th>
                    <th className="pb-3 text-center">Freq.</th>
                    <th className="pb-3 text-right">CTR</th>
                    <th className="pb-3 text-right">CPL</th>
                  </tr>
                </thead>
                <tbody className="text-sm">
                  {adBreakdown.map((row) => (
                    <tr key={`${row.ad}-${row.campaign}`} style={{ borderBottom: '1px solid var(--line)' }}>
                      <td className="py-3" style={{ color: 'var(--ink-1)' }}>{row.ad}</td>
                      <td className="py-3 text-xs" style={{ color: 'var(--ink-3)' }}>{row.campaign}</td>
                      <td className="py-3 text-right font-semibold" style={{ color: 'var(--ink-0)' }}>{fmtCur(row.spend)}</td>
                      <td className="py-3 text-center" style={{ color: 'var(--ink-2)' }}>{fmtInt(row.impressions)}</td>
                      <td className="py-3 text-center" style={{ color: 'var(--ink-2)' }}>{fmtInt(row.clicks)}</td>
                      <td className="py-3 text-center" style={{ color: row.frequency >= 3 ? 'var(--warn)' : 'var(--ink-2)' }}>{row.frequency.toFixed(2)}</td>
                      <td className="py-3 text-right" style={{ color: 'var(--brand)' }}>{row.ctr.toFixed(2)}%</td>
                      <td className="py-3 text-right" style={{ color: 'var(--brand)' }}>{leadMetricCell(row)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm italic" style={{ color: 'var(--ink-3)' }}>Sem dados de anúncios no período.</p>
          )}
        </section>

        {fatigueRows.length > 0 && (
          <section className="panel p-6" style={{ border: '1px solid color-mix(in oklab, var(--warn) 28%, var(--line))' }}>
            <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--warn)', marginBottom: 12 }}>Alerta de fadiga de audiência</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
              {fatigueRows.map((row) => (
                <div key={`${row.ad}-${row.campaign}-fatigue`} className="rounded-xl p-3" style={{ background: 'var(--bg-3)', border: '1px solid var(--line)' }}>
                  <p className="text-xs font-semibold truncate" style={{ color: 'var(--ink-0)' }}>{row.ad}</p>
                  <p className="text-[11px] mt-1 truncate" style={{ color: 'var(--ink-3)' }}>{row.campaign}</p>
                  <p className="text-lg font-bold mt-2" style={{ color: 'var(--warn)' }}>{row.frequency.toFixed(2)}</p>
                  <p className="text-[10px] uppercase tracking-widest" style={{ color: 'var(--ink-3)' }}>frequência média</p>
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <MetricBars title="Investimento por objetivo" items={objectiveBreakdown} formatCurrency />
          <MetricBars title="Impressões por plataforma" items={platformBreakdown} />
          <MetricBars
            title="CPL por conjunto de anúncios"
            items={adsetBreakdown.filter((r: any) => r.leadTrackingAvailable && r.leads > 0).map((r: any) => ({ name: r.adset, value: r.cpl }))}
            formatCurrency
          />
        </div>

        {normalizedRows.length === 0 && (
          <section className="panel p-6" style={{ border: '1px solid oklch(0.72 0.13 80 / 0.2)' }}>
            <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--warn)', marginBottom: 8 }}>Sem dados em analytics_meta</h2>
          </section>
        )}
      </div>
    </div>
  );
}
