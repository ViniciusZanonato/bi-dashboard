'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import { useDashboardData } from '@/hooks/useDashboardData';
import AmfLogo from '@/components/ui/AmfLogo';
import PublicTVFrame from '@/components/tv/PublicTVFrame';
import KPIRow from '@/components/dashboard/KPIRow';
import { TV } from '@/lib/tv-scale';

const FunnelChart = dynamic(() => import('@/components/dashboard/FunnelChart'), { ssr: false });
const SellerTable = dynamic(() => import('@/components/dashboard/SellerTable'), { ssr: false });
const CourseCycleCard = dynamic(() => import('@/components/dashboard/CourseCycleCard'), { ssr: false });
const DailyRhythmPanel = dynamic(() => import('@/components/dashboard/DailyRhythm'), { ssr: false });
const CityChart = dynamic(() => import('@/components/dashboard/CityChart'), { ssr: false });
const LeadOriginChart = dynamic(() => import('@/components/dashboard/LeadOriginChart'), { ssr: false });
const LossReasonsChart = dynamic(() => import('@/components/dashboard/LossReasonsChart'), { ssr: false });
const SegmentChart = dynamic(() => import('@/components/dashboard/SegmentChart'), { ssr: false });
const LeadTrendChart = dynamic(() => import('@/components/dashboard/LeadTrendChart'), { ssr: false });
const CampaignChart = dynamic(() => import('@/components/dashboard/CampaignChart'), { ssr: false });

const SLIDE_COUNT = 4;
const SLIDE_MS = 20_000;
const COURSE_MS = 15_000;
const COURSE_STEP_MS = 100;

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

export default function ExtensaoTVPage() {
  const {
    data,
    isLoading,
    isRefetching,
    error,
    lastUpdated,
    setor,
    setSetor,
    refetch,
  } = useDashboardData({ scope: 'tv', initialSetor: 'extensao' });
  const [slideIndex, setSlideIndex] = useState(0);
  const [courseIndex, setCourseIndex] = useState(0);
  const [courseProgress, setCourseProgress] = useState(0);
  const prevSalesRef = useRef<number | null>(null);
  const saleAudioRef = useRef<HTMLAudioElement | null>(null);
  const closedSales = data?.kpis.closedSales;

  useEffect(() => {
    if (setor !== 'extensao') setSetor('extensao');
  }, [setor, setSetor]);

  useEffect(() => {
    saleAudioRef.current = new Audio('/sounds/cade-o-pix.mp3');
    saleAudioRef.current.preload = 'auto';

    return () => {
      saleAudioRef.current?.pause();
      saleAudioRef.current = null;
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setSlideIndex((current) => (current + 1) % SLIDE_COUNT);
    }, SLIDE_MS);

    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!data?.courses.length) return;

    const timer = setInterval(() => {
      setCourseProgress((current) => {
        if (current >= 100) {
          setCourseIndex((index) => (index + 1) % data.courses.length);
          return 0;
        }

        return current + (COURSE_STEP_MS / COURSE_MS) * 100;
      });
    }, COURSE_STEP_MS);

    return () => clearInterval(timer);
  }, [data?.courses.length]);

  useEffect(() => {
    if (closedSales === undefined) return;

    if (prevSalesRef.current !== null && closedSales > prevSalesRef.current) {
      const audio = saleAudioRef.current ?? new Audio('/sounds/cade-o-pix.mp3');
      audio.currentTime = 0;
      audio.play().catch((err) => console.error('Falha ao tocar áudio:', err));
    }

    prevSalesRef.current = closedSales;
  }, [closedSales]);

  if (isLoading || setor !== 'extensao') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-6 bg-background">
        <AmfLogo />
        <div className="flex flex-col items-center gap-3">
          <Loader2 size={28} className="animate-spin text-gold" />
          <p className="text-[0.82rem] text-on-surface-secondary tracking-widest uppercase">
            Carregando Inteligência Comercial...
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

  const currentCourse = data.courses[courseIndex];

  return (
    <PublicTVFrame
      title="Central de Inteligência"
      slideIndex={slideIndex}
      slideCount={SLIDE_COUNT}
      lastUpdated={lastUpdated}
      isRefetching={isRefetching}
      onRefetch={refetch}
      footerLeft={({ isTV }: { isTV: boolean }) => (
        <TVStatusText isTV={isTV}>Extensão · Dados Pipefy · Atualização em tempo real</TVStatusText>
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
              <KPIRow kpis={data.kpis} isTV setor="extensao" />
            </div>

            {slideIndex === 0 && (
              <div className="flex-1 min-h-0 grid grid-cols-5" style={{ gap: `${panelGap}px` }}>
                <div className="col-span-3 h-full overflow-hidden">
                  <FunnelChart funnel={data.funnel} isTV setor="extensao" />
                </div>
                <div className="col-span-2 h-full">
                  <LossReasonsChart reasons={data.lossReasons} isTV />
                </div>
              </div>
            )}

            {slideIndex === 1 && (
              <div className="flex-1 min-h-0 grid grid-cols-12" style={{ gap: `${panelGap}px` }}>
                <div className="col-span-5 h-full">
                  <SellerTable sellers={data.sellers} isTV setor="extensao" />
                </div>
                <div className="col-span-3 h-full">
                  <DailyRhythmPanel rhythm={data.dailyRhythm} isTV setor="extensao" />
                </div>
                <div className="col-span-4 h-full">
                  <SegmentChart segments={data.segments} isTV />
                </div>
              </div>
            )}

            {slideIndex === 2 && (
              <div className="flex-1 min-h-0 grid grid-cols-2" style={{ gap: `${panelGap}px` }}>
                <div className="flex flex-col h-full" style={{ gap: `${panelGap}px` }}>
                  <div className="flex-1 min-h-0">
                    <CourseCycleCard courses={data.courses} currentIndex={courseIndex} progress={courseProgress} isTV />
                  </div>
                  <div className="flex-1 min-h-0">
                    <LeadOriginChart origins={currentCourse?.originStats || []} courseName={currentCourse?.displayName} isTV />
                  </div>
                </div>
                <div className="h-full">
                  <CityChart cities={data.cities} isTV />
                </div>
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
