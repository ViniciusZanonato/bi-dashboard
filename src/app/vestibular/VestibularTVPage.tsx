'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import { useDashboardData } from '@/hooks/useDashboardData';
import AmfLogo from '@/components/ui/AmfLogo';
import PublicTVFrame from '@/components/tv/PublicTVFrame';
import KPIRow from '@/components/dashboard/KPIRow';
import { TV } from '@/lib/tv-scale';
import { resolveVestibularMeta } from '@/lib/dashboard/vestibular-meta';

const FunnelChart = dynamic(() => import('@/components/dashboard/FunnelChart'), { ssr: false });
const SellerTable = dynamic(() => import('@/components/dashboard/SellerTable'), { ssr: false });
const DailyRhythmPanel = dynamic(() => import('@/components/dashboard/DailyRhythm'), { ssr: false });
const CityChart = dynamic(() => import('@/components/dashboard/CityChart'), { ssr: false });
const LossReasonsChart = dynamic(() => import('@/components/dashboard/LossReasonsChart'), { ssr: false });
const SegmentConversionTable = dynamic(() => import('@/components/dashboard/SegmentConversionTable'), { ssr: false });
const LeadTrendChart = dynamic(() => import('@/components/dashboard/LeadTrendChart'), { ssr: false });
const CampaignChart = dynamic(() => import('@/components/dashboard/CampaignChart'), { ssr: false });

const SLIDE_COUNT = 4;
const SLIDE_MS = 20_000;

function TVStatusText({ isTV, children }: { isTV: boolean; children: React.ReactNode }) {
  return (
    <span
      className="text-on-surface-tertiary tracking-[0.15em] font-medium uppercase"
      style={{ fontSize: `${TV.eyebrow(isTV)}rem` }}
    >
      {children}
    </span>
  );
}

export default function VestibularTVPage() {
  const {
    data,
    isLoading,
    isRefetching,
    error,
    lastUpdated,
    setor,
    setSetor,
    refetch,
  } = useDashboardData({ scope: 'tv', initialSetor: 'vestibular' });
  const [slideIndex, setSlideIndex] = useState(0);

  useEffect(() => {
    if (setor !== 'vestibular') setSetor('vestibular');
  }, [setor, setSetor]);

  useEffect(() => {
    const timer = setInterval(() => {
      setSlideIndex((current) => (current + 1) % SLIDE_COUNT);
    }, SLIDE_MS);

    return () => clearInterval(timer);
  }, []);

  if (isLoading || setor !== 'vestibular') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-6 bg-background">
        <AmfLogo />
        <div className="flex flex-col items-center gap-3">
          <Loader2 size={28} className="animate-spin text-gold" />
          <p className="text-[0.82rem] text-on-surface-secondary tracking-widest uppercase">
            Carregando Processo Seletivo...
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-6 p-8 bg-background">
        <AmfLogo />
        <div className="flex flex-col items-center gap-4 max-w-md text-center">
          <AlertCircle size={32} className="text-red" />
          <h2 className="font-sans text-2xl text-on-surface font-black uppercase">Erro ao carregar dados</h2>
          <p className="text-[0.82rem] text-on-surface-secondary">{error}</p>
          <button
            onClick={refetch}
            className="flex items-center gap-2 mt-2 px-5 py-2 rounded-lg border border-border bg-surface-variant text-on-surface transition-all hover:bg-surface-hover"
            type="button"
          >
            <RefreshCw size={13} />
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const vestibularMeta = resolveVestibularMeta(data.config);
  const totalMeta = data.segmentConversion.reduce((sum, segment) => sum + segment.meta, 0)
    || vestibularMeta.total;

  return (
    <PublicTVFrame
      title="Dashboard Vestibular"
      slideIndex={slideIndex}
      slideCount={SLIDE_COUNT}
      lastUpdated={lastUpdated}
      isRefetching={isRefetching}
      onRefetch={refetch}
      footerLeft={({ isTV }: { isTV: boolean }) => (
        <TVStatusText isTV={isTV}>Vestibular · Dados Pipefy · Atualização em tempo real</TVStatusText>
      )}
      footerRight={({ isTV }: { isTV: boolean }) => (
        <TVStatusText isTV={isTV}>Slide {slideIndex + 1}/{SLIDE_COUNT}</TVStatusText>
      )}
    >
      {({ isTV }) => {
        const panelGap = TV.md(isTV);

        return (
          <div className="h-full flex flex-col overflow-hidden" style={{ gap: `${panelGap}px` }} key={slideIndex}>
            <div className="shrink-0">
              <KPIRow kpis={data.kpis} isTV setor="vestibular" metaTotal={vestibularMeta.total} />
            </div>

            {slideIndex === 0 && (
              <div className="flex-1 min-h-0 grid grid-cols-5" style={{ gap: `${panelGap}px` }}>
                <div className="col-span-3 h-full overflow-hidden">
                  <FunnelChart funnel={data.funnel} isTV setor="vestibular" />
                </div>
                <div className="col-span-2 h-full">
                  <LossReasonsChart reasons={data.lossReasons} isTV />
                </div>
              </div>
            )}

            {slideIndex === 1 && (
              <div className="flex-1 min-h-0 grid grid-cols-12" style={{ gap: `${panelGap}px` }}>
                <div className="col-span-5 h-full">
                  <SellerTable sellers={data.sellers} isTV setor="vestibular" />
                </div>
                <div className="col-span-3 h-full">
                  <DailyRhythmPanel rhythm={data.dailyRhythm} isTV setor="vestibular" />
                </div>
                <div className="col-span-4 h-full">
                  <SegmentConversionTable data={data.segmentConversion} totalMeta={totalMeta} isTV />
                </div>
              </div>
            )}

            {slideIndex === 2 && (
              <div className="flex-1 min-h-0">
                <CityChart cities={data.cities} isTV />
              </div>
            )}

            {slideIndex === 3 && (
              <div className="flex-1 min-h-0 grid grid-cols-2" style={{ gap: `${panelGap}px` }}>
                <div className="h-full">
                  <LeadTrendChart trend={data.leadTrend} isTV />
                </div>
                <div className="h-full">
                  <CampaignChart campaigns={data.campaigns} isTV />
                </div>
              </div>
            )}
          </div>
        );
      }}
    </PublicTVFrame>
  );
}
