'use client';

import React, { useEffect, useState } from 'react';
import { Maximize, Minimize, RefreshCw } from 'lucide-react';
import AmfLogo from '@/components/ui/AmfLogo';
import { useTV } from '@/contexts/TVContext';
import { TV } from '@/lib/tv-scale';
import { cn } from '@/lib/utils';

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

interface PublicTVFrameProps {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  slideIndex?: number;
  slideCount?: number;
  lastUpdated?: Date | null;
  isRefetching?: boolean;
  onRefetch?: () => void;
  footerLeft?: React.ReactNode | ((context: { isTV: boolean; isFullscreen: boolean }) => React.ReactNode);
  footerRight?: React.ReactNode | ((context: { isTV: boolean; isFullscreen: boolean }) => React.ReactNode);
  className?: string;
  children: (context: { isTV: boolean; isFullscreen: boolean }) => React.ReactNode;
}

export function PublicTVFrame({
  title,
  subtitle = process.env.NEXT_PUBLIC_ORG_NAME ?? 'BI Dashboard',
  eyebrow,
  slideIndex,
  slideCount,
  lastUpdated,
  isRefetching = false,
  onRefetch,
  footerLeft,
  footerRight,
  className,
  children,
}: PublicTVFrameProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const { isTV: windowIsTV, isTVParam, fitMode } = useTV();
  const isTV = isFullscreen || isTVParam || windowIsTV;
  const shouldContain = isTVParam && fitMode === 'contain';
  const framePadding = TV.v(12, 24, isTV);
  const gap = TV.v(8, 16, isTV);
  const frameContext = { isTV, isFullscreen };
  const renderedFooterLeft = typeof footerLeft === 'function' ? footerLeft(frameContext) : footerLeft;
  const renderedFooterRight = typeof footerRight === 'function' ? footerRight(frameContext) : footerRight;

  useEffect(() => {
    const update = () => {
      const doc = document as FullscreenDocument;
      setIsFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement || doc.msFullscreenElement));
    };

    update();
    document.addEventListener('fullscreenchange', update);
    document.addEventListener('webkitfullscreenchange', update);
    document.addEventListener('msfullscreenchange', update);

    return () => {
      document.removeEventListener('fullscreenchange', update);
      document.removeEventListener('webkitfullscreenchange', update);
      document.removeEventListener('msfullscreenchange', update);
    };
  }, []);

  function toggleFullscreen() {
    const doc = document as FullscreenDocument;
    const elem = document.documentElement as FullscreenElement;

    if (doc.fullscreenElement || doc.webkitFullscreenElement || doc.msFullscreenElement) {
      const exit = doc.exitFullscreen || doc.webkitExitFullscreen || doc.msExitFullscreen;
      void exit?.call(doc);
      return;
    }

    const request = elem.requestFullscreen || elem.webkitRequestFullscreen || elem.msRequestFullscreen;
    void request?.call(elem);
  }

  const frameStyle: React.CSSProperties = shouldContain
    ? {
        width: 1920,
        height: 1080,
        transform: `scale(${TV.getViewportFitScale()})`,
        transformOrigin: 'center center',
        padding: framePadding,
      }
    : {
        width: '100vw',
        height: '100vh',
        padding: framePadding,
      };

  return (
    <div className={cn('h-screen w-screen overflow-hidden bg-background flex items-center justify-center', className)}>
      <main
        style={{
          ...frameStyle,
          boxSizing: 'border-box',
          display: 'grid',
          gridTemplateRows: 'auto minmax(0, 1fr) auto',
          gap,
          overflow: 'hidden',
          background: 'var(--color-background, var(--bg-0))',
        }}
      >
        <header
          className="flex items-center justify-between border border-border bg-surface shrink-0 transition-all duration-500"
          style={{
            padding: `${TV.v(10, 20, isTV)}px`,
            gap: `${TV.v(10, 20, isTV)}px`,
            borderRadius: `${TV.v(8, 12, isTV)}px`,
          }}
        >
          <div className="flex items-center" style={{ gap: `${TV.sm(isTV)}px` }}>
            <div className="origin-left">
              <AmfLogo />
            </div>
          </div>

          <div className="flex flex-col items-center text-center min-w-0">
            {eyebrow && (
              <span
                className="font-mono tracking-widest uppercase font-black"
                style={{ fontSize: `${TV.eyebrow(isTV)}rem`, color: 'var(--brand)' }}
              >
                {eyebrow}
              </span>
            )}
            <span
              className="font-sans text-on-surface tracking-tighter font-black uppercase leading-none"
              style={{ fontSize: `${TV.headline(isTV) * (isTV ? 0.88 : 1)}rem` }}
            >
              {title}
            </span>
            <span
              className="font-sans tracking-[0.18em] uppercase font-black"
              style={{ fontSize: `${TV.eyebrow(isTV) * 1.05}rem`, color: 'var(--ink-2)' }}
            >
              {subtitle}
            </span>
          </div>

          <div className="flex items-center" style={{ gap: `${TV.sm(isTV)}px` }}>
            {typeof slideIndex === 'number' && slideCount && slideCount > 1 && (
              <div className="flex items-center" style={{ gap: `${TV.xs(isTV)}px`, paddingInline: `${TV.sm(isTV)}px` }}>
                {Array.from({ length: slideCount }).map((_, idx) => (
                  <span
                    key={idx}
                    className={cn(
                      'h-4 rounded-full transition-all duration-700',
                      slideIndex === idx ? 'w-16 bg-gold opacity-100 shadow-[0_0_25px_oklch(85%_0.15_85)]' : 'w-4 bg-surface-variant opacity-50',
                    )}
                  />
                ))}
              </div>
            )}

            <div
              className="flex items-center rounded-full bg-surface-variant border border-white/10 shadow-inner"
              style={{ gap: `${TV.xs(isTV)}px`, padding: `${TV.xs(isTV)}px ${TV.sm(isTV)}px` }}
            >
              <span className={cn('w-4 h-4 rounded-full shadow-lg', isRefetching ? 'bg-warning animate-pulse-ring' : 'bg-green animate-pulse')} />
              <span className="font-black text-on-surface uppercase tracking-widest" style={{ fontSize: `${TV.eyebrow(isTV)}rem` }}>
                {isRefetching ? 'Sincronizando' : 'Ao vivo'}
              </span>
            </div>

            <div className="flex items-center" style={{ gap: `${TV.sm(isTV)}px` }}>
              {onRefetch && (
                <button
                  onClick={onRefetch}
                  disabled={isRefetching}
                  className="flex items-center justify-center border border-border-subtle bg-surface-variant text-on-surface transition-all hover:bg-surface-hover hover:scale-110 disabled:opacity-50 shadow-lg"
                  style={{ padding: `${TV.xs(isTV)}px`, borderRadius: `${TV.xs(isTV)}px` }}
                  title="Atualizar agora"
                  type="button"
                >
                  <RefreshCw size={Math.round(24 * TV.getDynamicScale(isTV))} className={isRefetching ? 'animate-spin' : ''} />
                </button>
              )}

              <button
                onClick={toggleFullscreen}
                className="flex items-center justify-center border border-border-subtle bg-surface-variant text-on-surface transition-all hover:bg-surface-hover hover:scale-110 group shadow-lg"
                style={{ padding: `${TV.xs(isTV)}px`, borderRadius: `${TV.xs(isTV)}px` }}
                title="Modo TV (Tela Cheia)"
                type="button"
              >
                {isFullscreen ? (
                  <Minimize size={Math.round(24 * TV.getDynamicScale(isTV))} />
                ) : (
                  <Maximize size={Math.round(24 * TV.getDynamicScale(isTV))} />
                )}
              </button>

              <div className="flex items-center rounded-2xl border border-border bg-surface shadow-2xl" style={{ gap: TV.xs(isTV), padding: `${TV.xs(isTV)}px ${TV.sm(isTV)}px` }}>
                <span className="text-on-surface font-mono font-black" style={{ fontSize: `${TV.subtitle(isTV)}rem` }}>
                  {lastUpdated ? lastUpdated.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '--:--'}
                </span>
              </div>
            </div>
          </div>
        </header>

        <section className="min-h-0 overflow-hidden animate-fade-in">
          {children(frameContext)}
        </section>

        <footer
          className="flex items-center justify-between border-t border-border"
          style={{ paddingTop: TV.xs(isTV), gap: TV.sm(isTV) }}
        >
          <div className="min-w-0">{renderedFooterLeft}</div>
          <div className="min-w-0 text-right">{renderedFooterRight}</div>
        </footer>
      </main>
    </div>
  );
}

export default PublicTVFrame;
