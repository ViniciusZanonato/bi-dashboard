'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useData } from '@/contexts/DataContext';
import { TV } from '@/lib/tv-scale';
import { getMarketingProjectMetrics, getVisibleMarketingProjects } from '@/lib/marketing/metrics';
import { MarketingKpiCard } from '@/components/dashboard-marketing/MarketingKpiCard';
import { ProjectBrandCard } from '@/components/dashboard-marketing/ProjectBrandCard';
import { CampaignList } from '@/components/dashboard-marketing/CampaignList';
import { MarketingHeatmap } from '@/components/dashboard-marketing/MarketingHeatmap';
import PublicTVFrame from '@/components/tv/PublicTVFrame';

const REFRESH_MS = 5 * 60 * 1000;

const fmtInt = (value: number) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }).format(value);
const fmtPct = (value: number, digits = 2) => `${value.toFixed(digits)}%`;

function getMarketingThemeClass(sector?: string) {
  return sector?.toLowerCase().includes('extensao')
    ? 'marketing-theme-extensao'
    : 'marketing-theme-vestibular';
}

function getProjectIntervalMs(): number {
  if (typeof window === 'undefined') return 30_000;
  const params = new URLSearchParams(window.location.search);
  const seconds = Number(params.get('projectInterval') || '30');
  if (!Number.isFinite(seconds)) return 30_000;
  return Math.max(8, seconds) * 1000;
}

function StatusDot({ active, label, isTV }: { active: boolean; label: string; isTV: boolean }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        color: 'var(--ink-3)',
        fontFamily: 'var(--font-mono)',
        fontSize: `${TV.eyebrow(isTV)}rem`,
      }}
    >
      <span
        style={{
          width: TV.v(6, 12, isTV),
          height: TV.v(6, 12, isTV),
          borderRadius: 999,
          background: active ? 'var(--pos)' : 'var(--warn)',
          display: 'inline-block',
        }}
      />
      {label}
    </span>
  );
}

export default function MarketingTVPage() {
  const { metaAds, metaCampaigns, metaPixelEvents, leads, leadsVestibular, metaSource, isLoading, refreshData, tvSettings } = useData();
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const [projectIndex, setProjectIndex] = useState(0);
  const refreshRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const run = async () => {
      await refreshData();
      setLastRefresh(new Date());
    };
    void run();
    refreshRef.current = setInterval(run, REFRESH_MS);
    return () => {
      if (refreshRef.current) clearInterval(refreshRef.current);
    };
  }, [refreshData]);

  const projectMetrics = useMemo(() => {
    const allLeads = [...(leads as Record<string, unknown>[]), ...(leadsVestibular as Record<string, unknown>[])];
    const excludedProjects = new Set((tvSettings?.excludedKeys ?? []).map(String));
    const configuredProjects = tvSettings?.marketingProjects?.length ? tvSettings.marketingProjects : undefined;
    const metrics = getMarketingProjectMetrics(
      metaAds as Record<string, unknown>[],
      allLeads,
      metaCampaigns as Record<string, unknown>[],
      configuredProjects,
      metaPixelEvents as Record<string, unknown>[]
    );
    const enabledMetrics = metrics.filter((metric) => !excludedProjects.has(metric.project.id));
    return configuredProjects ? enabledMetrics : getVisibleMarketingProjects(enabledMetrics);
  }, [leads, leadsVestibular, metaAds, metaCampaigns, metaPixelEvents, tvSettings?.excludedKeys, tvSettings?.marketingProjects]);

  useEffect(() => {
    if (projectMetrics.length <= 1) return;
    const interval = setInterval(() => {
      setProjectIndex((current) => (current + 1) % projectMetrics.length);
    }, getProjectIntervalMs());
    return () => clearInterval(interval);
  }, [projectMetrics.length]);

  useEffect(() => {
    if (projectIndex >= projectMetrics.length) setProjectIndex(0);
  }, [projectIndex, projectMetrics.length]);

  const active = projectMetrics[projectIndex] ?? projectMetrics[0];
  const hasMetaData = active ? active.metaRows.length > 0 : false;
  const hasLeadData = active ? active.leads.length > 0 : false;
  const metaLabel = metaSource === 'meta_api' ? 'Meta API' : 'Supabase';
  const marketingThemeClass = getMarketingThemeClass(active?.project.sector);
  const cadastrosLpSub = active?.project.id === 'startday'
    ? 'Origem Landing Page'
    : `Pixel Lead ${fmtInt(active?.totals.pixelLeads ?? 0)} · ${active?.trackingReliability.gapPct === null ? active?.trackingReliability.label : `gap ${fmtPct(active?.trackingReliability.gapPct ?? 0, 1)}`}`;

  if (isLoading && metaAds.length === 0 && leads.length === 0 && leadsVestibular.length === 0) {
    return (
      <div className="amf-scope marketing-theme-vestibular" style={{ width: '100vw', height: '100vh', display: 'grid', placeItems: 'center', background: 'var(--bg-0)' }}>
        <div className="animate-spin" style={{ width: 40, height: 40, border: '3px solid var(--brand)', borderTopColor: 'transparent', borderRadius: '50%' }} />
      </div>
    );
  }

  if (!active) {
    return (
      <div className="amf-scope marketing-theme-vestibular" style={{ width: '100vw', height: '100vh', display: 'grid', placeItems: 'center', background: 'var(--bg-0)', color: 'var(--ink-1)' }}>
        <div style={{ textAlign: 'center' }}>
          <h1 style={{ margin: 0, fontSize: '2rem', color: 'var(--ink-0)' }}>Nenhum projeto habilitado</h1>
          <p style={{ marginTop: 12, fontFamily: 'var(--font-mono)', color: 'var(--ink-3)', textTransform: 'uppercase', letterSpacing: '0.12em' }}>
            Ajuste a aba TV nas configurações
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={`amf-scope ${marketingThemeClass}`}>
      <PublicTVFrame
        title="Marketing por Projeto"
        eyebrow={`Projeto ${projectIndex + 1}/${projectMetrics.length} · ${active.project.name}`}
        lastUpdated={lastRefresh}
        isRefetching={isLoading}
        onRefetch={refreshData}
        footerLeft={({ isTV }) => (
          <div style={{ display: 'flex', gap: TV.sm(isTV), flexWrap: 'wrap' }}>
            <StatusDot active={metaAds.length > 0} label={`Meta Ads · ${metaLabel}`} isTV={isTV} />
            <StatusDot active={metaPixelEvents.length > 0} label={`Pixel · ${fmtInt(metaPixelEvents.length)} eventos`} isTV={isTV} />
            <StatusDot active={leadsVestibular.length > 0} label={`Vestibular · ${fmtInt(leadsVestibular.length)} leads`} isTV={isTV} />
            <StatusDot active={leads.length > 0} label={`Extensao · ${fmtInt(leads.length)} leads`} isTV={isTV} />
          </div>
        )}
        footerRight={({ isTV }) => (
          <span style={{ color: 'var(--ink-3)', fontFamily: 'var(--font-mono)', fontSize: `${TV.eyebrow(isTV)}rem` }}>
            Tempo real {lastRefresh ? `· ${lastRefresh.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''}
          </span>
        )}
      >
        {({ isTV }) => {
          const gap = TV.sm(isTV);
          const columnWidth = isTV ? 'minmax(300px, 0.31fr) minmax(0, 0.69fr)' : 'minmax(280px, 0.33fr) minmax(0, 0.67fr)';
          const rowHeights = isTV ? 'minmax(220px, 0.3fr) minmax(0, 0.7fr)' : 'minmax(200px, 0.32fr) minmax(0, 0.68fr)';

          return (
            <div
              key={active.project.id}
              style={{
                height: '100%',
                minHeight: 0,
                display: 'grid',
                gridTemplateColumns: columnWidth,
                gridTemplateRows: rowHeights,
                gap,
              }}
            >
              <div style={{ display: 'grid', gridTemplateRows: 'repeat(5, minmax(0, 1fr))', gap, minHeight: 0, gridRow: '1 / span 2' }}>
                <MarketingKpiCard
                  label="Impressões"
                  value={hasMetaData ? fmtInt(active.totals.impressions) : '-'}
                  sub={`${metaLabel} · campanha/conjunto`}
                  isTV={isTV}
                  unavailable={!hasMetaData}
                />
                <MarketingKpiCard
                  label="CTR"
                  value={hasMetaData ? fmtPct(active.totals.ctr) : '-'}
                  sub={`${fmtInt(active.totals.clicks)} cliques`}
                  isTV={isTV}
                  accentColor="var(--pos)"
                  unavailable={!hasMetaData}
                />
                <MarketingKpiCard
                  label="VIZ na LP"
                  value={hasMetaData || active.totals.pixelPageViews > 0 ? fmtInt(Math.max(active.totals.lpViews, active.totals.pixelPageViews)) : '-'}
                  sub={active.totals.pixelPageViews > 0 ? 'Pixel PageView' : 'landing_page_view'}
                  isTV={isTV}
                  accentColor="var(--info)"
                  unavailable={!hasMetaData && active.totals.pixelPageViews === 0}
                />
                <MarketingKpiCard
                  label="Cadastros na LP"
                  value={hasLeadData ? fmtInt(active.totals.cadastrosLP) : '-'}
                  sub={cadastrosLpSub}
                  isTV={isTV}
                  accentColor="var(--pos)"
                  unavailable={!hasLeadData}
                />
                <MarketingKpiCard
                  label="Inscrições"
                  value={hasLeadData ? fmtInt(active.totals.inscricoes) : '-'}
                  sub={`${hasLeadData ? fmtPct((active.totals.inscricoes / Math.max(active.totals.cadastrosLP, 1)) * 100, 1) : '0%'} conversão`}
                  isTV={isTV}
                  accentColor="var(--pos)"
                  unavailable={!hasLeadData}
                />
              </div>

              <div style={{ minHeight: 0, gridColumn: 2, gridRow: 1 }}>
                <ProjectBrandCard
                  project={active.project}
                  isTV={isTV}
                  leadCount={active.totals.cadastrosLP}
                  metaRowCount={active.metaRows.length}
                  countLabel="cadastros LP"
                />
              </div>

              <div
                style={{
                  minHeight: 0,
                  gridColumn: 2,
                  gridRow: 2,
                  display: 'grid',
                  gridTemplateColumns: 'minmax(0, 0.94fr) minmax(0, 1.06fr)',
                  gap,
                }}
              >
                <div style={{ minHeight: 0, minWidth: 0 }}>
                  <CampaignList campaigns={active.campaigns} isTV={isTV} />
                </div>
                <div style={{ minHeight: 0, minWidth: 0 }}>
                  <MarketingHeatmap cities={active.cities} isTV={isTV} />
                </div>
              </div>
            </div>
          );
        }}
      </PublicTVFrame>
    </div>
  );
}
