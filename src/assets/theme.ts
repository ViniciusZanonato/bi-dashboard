/**
 * Design tokens — BI Comercial AMF
 * Paleta institucional: navy profundo + dourado acadêmico
 */

export const colors = {
  // Base (aligned with BI_APP)
  bgDeep:        '#0b0d10',
  bgPrimary:     '#0b0d10',
  bgCard:        '#161a1f',
  bgCardHover:   '#1c2128',
  bgSubtle:      '#111418',

  // Borders
  borderSubtle:  '#232830',
  border:        '#232830',
  borderStrong:  '#2d333d',

  // Text
  textPrimary:   '#f4f5f7',
  textSecondary: '#8a9099',
  textMuted:     '#5e646d',

  // Institutional accents
  gold:          '#c4aba6',
  goldLight:     '#ffe5e3',
  goldDim:       'rgba(196,171,166,0.18)',
  brand:         '#8b2420',
  brandSoft:     'rgba(139,36,32,0.14)',

  // Functional
  blue:          '#3b82f6',
  blueDim:       'rgba(59,130,246,0.12)',
  green:         '#2eb872',
  greenDim:      'rgba(46,184,114,0.12)',
  red:           '#e8404a',
  redDim:        'rgba(232,64,74,0.10)',
  yellow:        '#d4a020',
  yellowDim:     'rgba(212,160,32,0.10)',
  purple:        '#8b5cf6',
  purpleDim:     'rgba(139,92,246,0.12)',
  teal:          '#14b8a6',
  tealDim:       'rgba(20,184,166,0.12)',
} as const;

export const chartPalette = [
  colors.blue,
  colors.teal,
  colors.purple,
  colors.green,
  colors.gold,
  '#e85c7a',
  '#5c8ae8',
  '#e8a040',
] as const;

export const phaseColors = {
  sdr:     colors.blue,
  closer:  colors.purple,
  ganho:   colors.green,
  perdido: colors.textMuted,
  noShow:  colors.red,
} as const;

export const alertColors = {
  critical: { bg: colors.redDim,    border: 'rgba(232,64,74,0.25)',   text: '#f08080' },
  warning:  { bg: colors.yellowDim, border: 'rgba(212,160,32,0.25)',  text: '#d4b060' },
} as const;

export const kpiAccents = [
  { color: colors.blue,   dim: colors.blueDim   },
  { color: colors.purple, dim: colors.purpleDim },
  { color: colors.green,  dim: colors.greenDim  },
  { color: colors.gold,   dim: colors.goldDim   },
  { color: colors.teal,   dim: colors.tealDim   },
  { color: colors.blue,   dim: colors.blueDim   },
] as const;
