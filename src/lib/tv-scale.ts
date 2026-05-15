/**
 * TV Scale System for Bi_SITE Dashboard
 * 
 * Provides responsive typography and spacing scales for TV/fullscreen displays.
 * 
 * TV sizes are calibrated from a 4K reference and can be adjusted per TV
 * with ?tvScale=0.75 when the browser forces a fixed zoom.
 * 
 * Usage:
 *   const fontSize = TV.dataValue(isTV) // 2.2rem (desktop) or 5.5rem (TV)
 *   const padding = TV.lg(isTV)         // 24px (desktop) or 60px (TV)
 */

const TV_SCALE_KEY = 'amf:tv-scale:v1';
const TV_REFERENCE_WIDTH = 3840;
const TV_REFERENCE_HEIGHT = 2160;
const TV_CANVAS_WIDTH = 1920;
const TV_CANVAS_HEIGHT = 1080;

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(min, Math.min(value, max));
}

function readManualScale(): number {
  if (typeof window === 'undefined') return 1;

  const params = new URLSearchParams(window.location.search);
  const urlScale = params.get('tvScale') ?? params.get('scale');
  const storedScale = window.localStorage.getItem(TV_SCALE_KEY);
  const rawScale = urlScale ?? storedScale;

  if (!rawScale) return 1;

  const scale = clamp(Number(rawScale), 0.45, 1.25);
  if (urlScale) window.localStorage.setItem(TV_SCALE_KEY, String(scale));
  return scale;
}

function readFitMode(): 'none' | 'contain' {
  if (typeof window === 'undefined') return 'none';
  const params = new URLSearchParams(window.location.search);
  return params.get('fit') === 'contain' ? 'contain' : 'none';
}

export const TV = {
  // ============================================
  // DYNAMIC SCALE CALCULATION
  // ============================================

  /**
   * Calculates a dynamic scale factor based on viewport size and manual
   * calibration. Use ?tvScale=0.75 for TVs with forced browser zoom.
   */
  getDynamicScale: (isTV: boolean): number => {
    if (!isTV || typeof window === 'undefined') return 1;
    const widthScale = window.innerWidth / TV_REFERENCE_WIDTH;
    const heightScale = window.innerHeight / TV_REFERENCE_HEIGHT;
    const viewportScale = readFitMode() === 'contain'
      ? Math.min(widthScale, heightScale)
      : widthScale;
    return clamp(viewportScale * readManualScale(), 0.2, 1.5);
  },

  getManualScale: (): number => readManualScale(),

  getViewportFitScale: (): number => {
    if (typeof window === 'undefined') return 1;
    const widthScale = window.innerWidth / TV_CANVAS_WIDTH;
    const heightScale = window.innerHeight / TV_CANVAS_HEIGHT;
    return clamp(Math.min(widthScale, heightScale), 0.35, 1.25);
  },

  // ============================================
  // TYPOGRAPHY SCALE (in rem)
  // ============================================

  eyebrow: (isTV: boolean): number => (isTV ? 1.18 * TV.getDynamicScale(isTV) : 0.78),
  dataLabel: (isTV: boolean): number => (isTV ? 1.32 * TV.getDynamicScale(isTV) : 0.80),
  body: (isTV: boolean): number => (isTV ? 1.72 * TV.getDynamicScale(isTV) : 0.95),
  subtitle: (isTV: boolean): number => (isTV ? 1.46 * TV.getDynamicScale(isTV) : 0.90),
  title: (isTV: boolean): number => (isTV ? 1.95 * TV.getDynamicScale(isTV) : 1.1),
  headline: (isTV: boolean): number => (isTV ? 2.86 * TV.getDynamicScale(isTV) : 1.6),
  dataValue: (isTV: boolean): number => (isTV ? 4.35 * TV.getDynamicScale(isTV) : 2.4),

  // ============================================
  // SPACING SCALE (in pixels)
  // ============================================

  xs: (isTV: boolean): number => (isTV ? Math.round(8 * TV.getDynamicScale(isTV)) : 4),
  sm: (isTV: boolean): number => (isTV ? Math.round(14 * TV.getDynamicScale(isTV)) : 8),
  md: (isTV: boolean): number => (isTV ? Math.round(26 * TV.getDynamicScale(isTV)) : 16),
  lg: (isTV: boolean): number => (isTV ? Math.round(38 * TV.getDynamicScale(isTV)) : 24),
  xl: (isTV: boolean): number => (isTV ? Math.round(52 * TV.getDynamicScale(isTV)) : 32),

  // ============================================
  // COMPONENT-SPECIFIC SCALES
  // ============================================

  chartHeight: (isTV: boolean): number => (isTV ? Math.round(1000 * TV.getDynamicScale(isTV)) : 450),
  chartPadding: (isTV: boolean): number => (isTV ? Math.round(28 * TV.getDynamicScale(isTV)) : 20),
  chartLabelSize: (isTV: boolean): number => (isTV ? 1.56 * TV.getDynamicScale(isTV) : 0.95),
  chartTickSize: (isTV: boolean): number => (isTV ? Math.round(18 * TV.getDynamicScale(isTV)) : 10),
  tableHeaderSize: (isTV: boolean): number => (isTV ? 1.08 * TV.getDynamicScale(isTV) : 0.82),
  tableCellSize: (isTV: boolean): number => (isTV ? 1.02 * TV.getDynamicScale(isTV) : 0.88),
  tableDataSize: (isTV: boolean): number => (isTV ? 1.58 * TV.getDynamicScale(isTV) : 0.95),
  tableRowPadding: (isTV: boolean): number => (isTV ? Math.round(13 * TV.getDynamicScale(isTV)) : 8),
  tableHeaderPadding: (isTV: boolean): number => (isTV ? Math.round(10 * TV.getDynamicScale(isTV)) : 8),

  // ============================================
  // UTILITY FUNCTIONS
  // ============================================

  remToPx: (rem: number): number => rem * 16,
  pxToRem: (px: number): number => px / 16,
  responsive: (desktopValue: number, tvValue: number, isTV: boolean): number =>
    isTV ? tvValue * TV.getDynamicScale(isTV) : desktopValue,

  /**
   * Shorthand for responsive scaling. 
   * Returns tvValue * scale if isTV, else desktopValue.
   */
  v: (desktopValue: number, tvValue: number, isTV: boolean): number => 
    isTV ? tvValue * TV.getDynamicScale(isTV) : desktopValue,
};

/**
 * Context provider type for TV mode
 */
export interface TVContextType {
  isTV: boolean;
  innerWidth: number;
  innerHeight: number;
  breakpoint: number;
  isTVParam: boolean;
  tvScale: number;
  fitMode: 'none' | 'contain';
}

export default TV;
