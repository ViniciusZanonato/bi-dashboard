'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

/**
 * TV Mode Context
 * Provides isTV state to all child components
 * 
 * Usage:
 *   export default function RootLayout() {
 *     return (
 *       <html>
 *         <body>
 *           <TVProvider>
 *             <YourApp />
 *           </TVProvider>
 *         </body>
 *       </html>
 *     )
 *   }
 * 
 *   In components:
 *     const { isTV } = useTV()
 */

interface TVContextType {
  isTV: boolean;
  innerWidth: number;
  innerHeight: number;
  breakpoint: number;
  isTVParam: boolean;
  tvScale: number;
  fitMode: 'none' | 'contain';
}

const TVContext = createContext<TVContextType | undefined>(undefined);

const TV_BREAKPOINT = 1900; // pixels
const TV_SCALE_KEY = 'amf:tv-scale:v1';
const TV_FIT_KEY = 'amf:tv-fit:v1';
type TVFitMode = 'none' | 'contain';

interface TVParams {
  isTVParam: boolean;
  tvScale: number;
  fitMode: TVFitMode;
}

function clampScale(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(0.45, Math.min(value, 1.25));
}

function getTVParams(): TVParams {
  if (typeof window === 'undefined') {
    return { isTVParam: false, tvScale: 1, fitMode: 'none' as const };
  }

  const params = new URLSearchParams(window.location.search);
  const tvParam = params.get('tv');
  const isTVParam = tvParam === 'true' || tvParam === '1';
  const urlScale = params.get('tvScale') ?? params.get('scale');
  const storedScale = window.localStorage.getItem(TV_SCALE_KEY);
  const scale = urlScale ?? storedScale;
  const fit = params.get('fit') ?? window.localStorage.getItem(TV_FIT_KEY);
  const fitMode = fit === 'contain' ? 'contain' : 'none';

  if (urlScale) window.localStorage.setItem(TV_SCALE_KEY, String(clampScale(Number(urlScale))));
  if (fit === 'contain') window.localStorage.setItem(TV_FIT_KEY, fit);

  return {
    isTVParam,
    tvScale: scale ? clampScale(Number(scale)) : 1,
    fitMode,
  };
}

export function TVProvider({ children }: { children: React.ReactNode }) {
  const [isTV, setIsTV] = useState(false);
  const [innerWidth, setInnerWidth] = useState(typeof window !== 'undefined' ? window.innerWidth : 0);
  const [innerHeight, setInnerHeight] = useState(typeof window !== 'undefined' ? window.innerHeight : 0);
  const [isTVParam, setIsTVParam] = useState(false);
  const [tvScale, setTVScale] = useState(1);
  const [fitMode, setFitMode] = useState<'none' | 'contain'>('none');

  useEffect(() => {
    // Initial check
    const checkTV = () => {
      if (typeof window !== 'undefined') {
        const width = window.innerWidth;
        const height = window.innerHeight;
        const params = getTVParams();
        setInnerWidth(width);
        setInnerHeight(height);
        setIsTVParam(params.isTVParam);
        setTVScale(params.tvScale);
        setFitMode(params.fitMode);
        setIsTV(params.isTVParam || width >= TV_BREAKPOINT);
      }
    };

    checkTV();

    // Listen for resize
    const handleResize = () => {
      checkTV();
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('popstate', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('popstate', handleResize);
    };
  }, []);

  return (
    <TVContext.Provider value={{ isTV, innerWidth, innerHeight, breakpoint: TV_BREAKPOINT, isTVParam, tvScale, fitMode }}>
      {children}
    </TVContext.Provider>
  );
}

/**
 * Hook to access TV mode context
 * Returns { isTV: boolean, breakpoint: number }
 * 
 * Usage:
 *   const { isTV } = useTV()
 *   const fontSize = TV.dataValue(isTV)
 */
export function useTV(): TVContextType {
  const context = useContext(TVContext);
  if (!context) {
    throw new Error('useTV must be used within <TVProvider>');
  }
  return context;
}

/**
 * Hook for simple TV detection without context
 * Falls back to direct window check if context not available
 * 
 * Usage:
 *   const isTV = useTVDetect()
 */
export function useTVDetect(): boolean {
  const context = useContext(TVContext);
  if (context) {
    return context.isTV;
  }

  // Fallback to direct check
  if (typeof window !== 'undefined') {
    return window.innerWidth >= TV_BREAKPOINT;
  }

  return false;
}
