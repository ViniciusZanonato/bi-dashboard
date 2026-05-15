'use client';

import { useState, useEffect, useRef, useCallback, memo } from 'react';
import dynamic from 'next/dynamic';
import { DashboardData } from '@/types/dashboard';
import AmfLogo from '@/components/ui/AmfLogo';
import KPIRow from './KPIRow';
import { RefreshCw, Maximize, Minimize } from 'lucide-react';
import { useTV } from '@/contexts/TVContext';
import { TV } from '@/lib/tv-scale';
import { cn } from '@/lib/utils';
import { resolveVestibularMeta } from '@/lib/dashboard/vestibular-meta';

// Lazy loading components to improve initial performance
const FunnelChart = dynamic(() => import('./FunnelChart'), { ssr: false });
const SellerTable = dynamic(() => import('./SellerTable'), { ssr: false });
const CourseCycleCard = dynamic(() => import('./CourseCycleCard'), { ssr: false });
const DailyRhythmPanel = dynamic(() => import('./DailyRhythm'), { ssr: false });
const CityChart = dynamic(() => import('./CityChart'), { ssr: false });
const LeadOriginChart = dynamic(() => import('./LeadOriginChart'), { ssr: false });
const LossReasonsChart = dynamic(() => import('./LossReasonsChart'), { ssr: false });
const SegmentChart = dynamic(() => import('./SegmentChart'), { ssr: false });
const SegmentConversionTable = dynamic(() => import('./SegmentConversionTable'), { ssr: false });
const LeadTrendChart = dynamic(() => import('./LeadTrendChart'), { ssr: false });
const CampaignChart = dynamic(() => import('./CampaignChart'), { ssr: false });

interface FullscreenDocument extends Document {
  webkitFullscreenElement?: Element;
  msFullscreenElement?: Element;
  webkitExitFullscreen?: () => Promise<void>;
  msExitFullscreen?: () => Promise<void>;
}

interface FullscreenElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void>;
  msRequestFullscreen?: () => Promise<void>;
}

interface HeaderProps {
  isTV: boolean;
  isFullscreen: boolean;
  tvSlideIndex: number;
  toggleFullscreen: () => void;
  lastUpdated: Date | null;
  isRefetching: boolean;
  onRefetch: () => void;
  setor: 'extensao' | 'vestibular' | 'all';
}

const Header = memo(function Header({
  isTV,
  isFullscreen,
  tvSlideIndex,
  toggleFullscreen,
  lastUpdated,
  isRefetching,
  onRefetch,
  setor,
}: HeaderProps) {
  return (
  <header
    className="flex items-center justify-between px-8 py-8 rounded-2xl border border-border bg-surface sticky top-0 z-50 shrink-0 transition-all duration-500 shadow-2xl"
    style={{
      padding: isTV ? `${TV.md(isTV)}px` : undefined,
      borderRadius: isTV ? `${TV.sm(isTV)}px` : undefined,
    }}
  >
    <div className="flex items-center" style={{ gap: isTV ? `${TV.md(isTV)}px` : undefined }}>
      <div className={cn("origin-left", !isTV && "scale-125")}>
        <AmfLogo />
      </div>
    </div>

    <div className="hidden lg:flex flex-col items-center gap-2">
      <span 
        className="font-sans text-on-surface tracking-tighter font-black uppercase leading-none"
        style={{ fontSize: `${TV.headline(isTV)}rem` }}
      >
        {setor === 'vestibular' ? 'Dashboard Vestibular' : 'Central de Inteligência'}
      </span>
      <span 
        className="font-sans text-gold tracking-[0.4em] uppercase font-black"
        style={{ fontSize: `${TV.title(isTV)}rem` }}
      >
        {process.env.NEXT_PUBLIC_ORG_NAME ?? 'BI Dashboard'}
      </span>
    </div>

    <div className="flex items-center" style={{ gap: isTV ? `${TV.md(isTV)}px` : undefined }}>
      {isTV && (
        <div className="flex items-center" style={{ gap: `${TV.xs(isTV)}px`, paddingInline: `${TV.sm(isTV)}px` }}>
          {Array.from({ length: 4 }).map((_, idx) => (
            <span key={idx} 
              className={cn(
                "h-4 rounded-full transition-all duration-700",
                tvSlideIndex === idx ? "w-16 bg-gold opacity-100 shadow-[0_0_25px_oklch(85%_0.15_85)]" : "w-4 bg-surface-variant opacity-50"
              )} 
            />
          ))}
        </div>
      )}

      <div
        className="flex items-center rounded-full bg-surface-variant border border-white/10 shadow-inner"
        style={{
          gap: isTV ? `${TV.xs(isTV)}px` : undefined,
          padding: isTV ? `${TV.xs(isTV)}px ${TV.sm(isTV)}px` : undefined,
        }}
      >
        <span className={cn(
          "w-4 h-4 rounded-full shadow-lg",
          isRefetching ? "bg-warning animate-pulse-ring" : "bg-green animate-pulse"
        )} />
        <span className="font-black text-on-surface uppercase tracking-widest" style={{ fontSize: `${TV.subtitle(isTV)}rem` }}>
          {isRefetching ? 'Sincronizando' : 'Ao vivo'}
        </span>
      </div>
      
      <div className="flex items-center" style={{ gap: isTV ? `${TV.sm(isTV)}px` : undefined }}>
        <button onClick={onRefetch} disabled={isRefetching}
          className="flex items-center justify-center p-5 rounded-2xl border border-border-subtle bg-surface-variant text-on-surface transition-all hover:bg-surface-hover hover:scale-110 disabled:opacity-50 shadow-lg"
          style={{ padding: isTV ? `${TV.sm(isTV)}px` : undefined, borderRadius: isTV ? `${TV.xs(isTV)}px` : undefined }}
          title="Atualizar agora">
          <RefreshCw size={isTV ? Math.round(32 * TV.getDynamicScale(isTV)) : 28} className={isRefetching ? 'animate-spin' : ''} />
        </button>

        <button onClick={toggleFullscreen}
          className="flex items-center justify-center p-5 rounded-2xl border border-border-subtle bg-surface-variant text-on-surface transition-all hover:bg-surface-hover hover:scale-110 group shadow-lg"
          style={{ padding: isTV ? `${TV.sm(isTV)}px` : undefined, borderRadius: isTV ? `${TV.xs(isTV)}px` : undefined }}
          title="Modo TV (Tela Cheia)">
          {isFullscreen ? <Minimize size={isTV ? Math.round(32 * TV.getDynamicScale(isTV)) : 28} /> : <Maximize size={isTV ? Math.round(32 * TV.getDynamicScale(isTV)) : 28} />}
        </button>
        
        <div className="hidden sm:flex items-center gap-3 px-8 py-4 rounded-2xl border border-border bg-surface shadow-2xl">
          <span className="text-on-surface font-mono font-black" style={{ fontSize: `${TV.title(isTV)}rem` }}>
            {lastUpdated ? lastUpdated.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '--:--'}
          </span>
        </div>
      </div>
    </div>
  </header>
  );
});

Header.displayName = 'Header';

export default function DashboardShell({ 
  data,
  lastUpdated,
  isRefetching,
  onRefetch,
  setor,
}: { 
  data: DashboardData;
  lastUpdated: Date | null;
  isRefetching: boolean;
  onRefetch: () => void;
  setor: 'extensao' | 'vestibular' | 'all';
}) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [tvSlideIndex, setTvSlideIndex] = useState(0);
  const { isTV: windowIsTV, isTVParam, fitMode } = useTV();

  const isTV = isFullscreen || isTVParam || windowIsTV;
  const usesTVSlides = isFullscreen || isTVParam;
  const vestibularMeta = resolveVestibularMeta(data.config);
  const vestibularKpiProps = setor === 'vestibular' ? { metaTotal: vestibularMeta.total } : {};
  
  const contentRef = useRef<HTMLDivElement>(null);

  const cycleTime = 15000; 
  const tvCycleTime = 20000; 
  const intervalStep = 100;

  useEffect(() => {
    const handleFullscreenChange = () => {
      const doc = document as FullscreenDocument;
      const isFull = !!(doc.fullscreenElement || doc.webkitFullscreenElement || doc.msFullscreenElement);
      setIsFullscreen(isFull);
      if (!isFull) setTvSlideIndex(0); 
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    document.addEventListener('msfullscreenchange', handleFullscreenChange);
    
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
      document.removeEventListener('msfullscreenchange', handleFullscreenChange);
    };
  }, []);

  useEffect(() => {
    if (!isTV) return;

    const maxSlides = 4;

    const timer = setInterval(() => {
      setTvSlideIndex((prev) => (prev + 1) % maxSlides);
    }, tvCycleTime);

    return () => clearInterval(timer);
  }, [isTV, setor]);

  const prevSalesRef = useRef<number>(data.kpis.closedSales);

  useEffect(() => {
    if (setor !== 'extensao') return;

    if (data.kpis.closedSales > prevSalesRef.current) {
      const audio = new Audio('/sounds/cade-o-pix.mp3');
      audio.play().catch(e => console.error('Falha ao tocar áudio:', e));
    }
    prevSalesRef.current = data.kpis.closedSales;
  }, [data.kpis.closedSales, setor]);

  useEffect(() => {
    if (data.courses.length === 0) return;

    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          setCurrentIndex((current) => (current + 1) % data.courses.length);
          return 0;
        }
        return prev + (intervalStep / cycleTime) * 100;
      });
    }, intervalStep);

    return () => clearInterval(timer);
  }, [data.courses.length]);

  const toggleFullscreen = useCallback(() => {
    const doc = document as FullscreenDocument;
    const elem = document.documentElement as FullscreenElement;

    if (!doc.fullscreenElement && !doc.webkitFullscreenElement && !doc.msFullscreenElement) {
      const request = elem.requestFullscreen || elem.webkitRequestFullscreen || elem.msRequestFullscreen;
      if (request) {
        request.call(elem).catch((err: any) => console.error('Fullscreen error:', err));
      }
    } else {
      const exit = doc.exitFullscreen || doc.webkitExitFullscreen || doc.msExitFullscreen;
      if (exit) {
        exit.call(doc).catch((err: any) => console.error('Exit fullscreen error:', err));
      }
    }
  }, []);

  const currentCourse = data.courses[currentIndex];

  if (usesTVSlides) {
    const isVest = setor === 'vestibular';
    const totalMetaFromSegments = data.segmentConversion.reduce((sum, s) => sum + s.meta, 0);
    const totalMeta = totalMetaFromSegments || vestibularMeta.total;
    const shouldContain = fitMode === 'contain';
    const fitScale = shouldContain ? TV.getViewportFitScale() : 1;
    const tvGap = TV.sm(isTV);
    const tvPanelGap = TV.md(isTV);
    const tvFramePadding = TV.md(isTV);
    const frameStyle = shouldContain
      ? {
          width: 1920,
          height: 1080,
          transform: `scale(${fitScale})`,
          transformOrigin: 'center center',
          padding: `${tvFramePadding}px`,
        }
      : {
          width: '100vw',
          height: '100vh',
          padding: `${tvFramePadding}px`,
        };

    return (
      <div className="h-screen w-screen overflow-hidden bg-background flex items-center justify-center">
        <div className="flex flex-col overflow-hidden bg-background" style={frameStyle}>
          <Header 
            isTV={isTV}
            isFullscreen={isFullscreen}
            tvSlideIndex={tvSlideIndex}
            toggleFullscreen={toggleFullscreen}
            lastUpdated={lastUpdated}
            isRefetching={isRefetching}
            onRefetch={onRefetch}
            setor={setor}
          />
          
          <div 
            className={cn(
              "flex-1 mt-6 flex flex-col animate-fade-in overflow-hidden",
            )} 
            key={`${setor}-${tvSlideIndex}`}
            style={{ gap: `${tvPanelGap}px`, marginTop: `${tvGap}px` }}
          >

          {/* Slide 0: Funil + Motivos de Perda (idêntico para ambos os setores) */}
          {tvSlideIndex === 0 && (
            <>
              <div className="shrink-0">
                <KPIRow kpis={data.kpis} isTV setor={setor} {...vestibularKpiProps} />
              </div>
                <div 
                  className="flex-1 min-h-0 grid grid-cols-5"
                  style={{ gap: `${tvPanelGap}px` }}
                >
                <div className="col-span-3 h-full overflow-hidden">
                  <FunnelChart funnel={data.funnel} isTV setor={setor} />
                </div>
                <div className="col-span-2 h-full">
                  <LossReasonsChart reasons={data.lossReasons} isTV />
                </div>
              </div>
            </>
          )}

          {/* Slide 1: Vendedores + Ritmo Diário + Segmento */}
          {tvSlideIndex === 1 && (
            <>
              <div className="shrink-0">
                <KPIRow kpis={data.kpis} isTV setor={setor} {...vestibularKpiProps} />
              </div>
              <div 
                className="flex-1 min-h-0 grid grid-cols-12"
                style={{ gap: `${tvPanelGap}px` }}
              >
                <div className="col-span-5 h-full">
                  <SellerTable sellers={data.sellers} isTV setor={setor} />
                </div>
                <div className="col-span-3 h-full">
                  <DailyRhythmPanel rhythm={data.dailyRhythm} isTV setor={setor} />
                </div>
                <div className="col-span-4 h-full">
                  {isVest ? (
                    <SegmentConversionTable data={data.segmentConversion} totalMeta={totalMeta} isTV />
                  ) : (
                    <SegmentChart segments={data.segments} isTV />
                  )}
                </div>
              </div>
            </>
          )}

          {/* Slide 2: Cursos + Origem + Mapa (ext) | Mapa completo (vest) */}
          {tvSlideIndex === 2 && (
            <>
              <div className="shrink-0">
                <KPIRow kpis={data.kpis} isTV setor={setor} {...vestibularKpiProps} />
              </div>
              {isVest ? (
                <div className="flex-1 min-h-0">
                  <CityChart cities={data.cities} isTV />
                </div>
              ) : (
                <div 
                  className="flex-1 min-h-0 grid grid-cols-2"
                  style={{ gap: `${tvPanelGap}px` }}
                >
                  <div 
                    className="flex flex-col h-full"
                    style={{ gap: `${tvPanelGap}px` }}
                  >
                    <div className="flex-1 min-h-0">
                      <CourseCycleCard courses={data.courses} currentIndex={currentIndex} progress={progress} isTV />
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
            </>
          )}

          {/* Slide 3: Tendência de Leads + Campanhas (idêntico para ambos os setores) */}
          {tvSlideIndex === 3 && (
            <>
              <div className="shrink-0">
                <KPIRow kpis={data.kpis} isTV setor={setor} {...vestibularKpiProps} />
              </div>
              <div 
                className="flex-1 min-h-0 grid grid-cols-2"
                style={{ gap: `${tvPanelGap}px` }}
              >
                <div className="h-full">
                  <LeadTrendChart trend={data.leadTrend} isTV />
                </div>
                <div className="h-full">
                  <CampaignChart campaigns={data.campaigns} isTV />
                </div>
              </div>
            </>
          )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col p-6 xl:p-8 bg-background overflow-x-hidden">
      <Header
        isTV={isTV}
        isFullscreen={isFullscreen}
        tvSlideIndex={tvSlideIndex}
        toggleFullscreen={toggleFullscreen}
        lastUpdated={lastUpdated}
        isRefetching={isRefetching}
        onRefetch={onRefetch}
        setor={setor}
      />
      
      <div ref={contentRef} className="flex flex-col gap-6 mt-6">
        <KPIRow kpis={data.kpis} isTV={isTV} setor={setor} {...vestibularKpiProps} />

        <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
          <div className="xl:col-span-3">
            <FunnelChart funnel={data.funnel} isTV={isTV} setor={setor} />
          </div>
          <div className="xl:col-span-2">
            <LossReasonsChart reasons={data.lossReasons} isTV={isTV} />
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className={cn("min-h-[450px]", isTV ? "h-auto flex-1" : "h-[450px]")}>
            <LeadTrendChart trend={data.leadTrend} isTV={isTV} />
          </div>
          <div className={cn("min-h-[450px]", isTV ? "h-auto flex-1" : "h-[450px]")}>
            <CampaignChart campaigns={data.campaigns} isTV={isTV} />
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
          <div className="xl:col-span-3">
            <SellerTable sellers={data.sellers} isTV={isTV} setor={setor} />
          </div>
          <div className="xl:col-span-2">
            <DailyRhythmPanel rhythm={data.dailyRhythm} isTV={isTV} setor={setor} />
          </div>
        </div>

        {setor === 'vestibular' ? (
          <div className={cn("grid grid-cols-1 gap-6", isTV ? "min-h-[850px]" : "min-h-[420px]")}>
            <SegmentConversionTable 
              data={data.segmentConversion} 
              totalMeta={data.segmentConversion.reduce((sum, s) => sum + s.meta, 0) || vestibularMeta.total}
              isTV={isTV} 
            />
          </div>
        ) : (
          <div className={cn("grid grid-cols-1 xl:grid-cols-3 gap-6", isTV ? "min-h-[850px]" : "min-h-[600px]")}>
            <CourseCycleCard courses={data.courses} currentIndex={currentIndex} progress={progress} isTV={isTV} />
            <LeadOriginChart origins={currentCourse?.originStats || []} courseName={currentCourse?.displayName} isTV={isTV} />
            <SegmentChart segments={data.segments} isTV={isTV} />
          </div>
        )}

        <div className="grid grid-cols-1 gap-6">
          <CityChart cities={data.cities} isTV={isTV} />
        </div>
      </div>

      <footer className="flex items-center justify-center py-4 mt-8">
        <span className="text-[0.65rem] text-on-surface-tertiary tracking-[0.15em] font-medium uppercase">
          ANTONIO MENEGHETTI FACULDADE — DADOS PIPEFY — ATUALIZAÇÃO EM TEMPO REAL
        </span>
      </footer>
    </div>
  );
}
