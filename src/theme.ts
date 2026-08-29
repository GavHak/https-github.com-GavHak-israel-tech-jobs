import type { FormatSpec, Lang } from './types';

export const FONT_FAMILY = 'Heebo, "Noto Sans Hebrew", "DejaVu Sans", system-ui, sans-serif';

export interface Layout {
  /** Safe-zone insets in px for this format. */
  safeTop: number;
  safeBottom: number;
  safeX: number;
  /** Base unit: everything scales off the 1080px design width. */
  u: number;
  headline: number;
  subline: number;
  caption: number;
  badge: number;
  price: number;
  compare: number;
  cta: number;
  star: number;
  gap: number;
}

export const layoutFor = (f: FormatSpec): Layout => {
  const u = f.width / 1080;
  // Stories have far more vertical room; feed formats need tighter type.
  const tall = f.height / f.width > 1.4;
  return {
    safeTop: f.height * f.safe.top,
    safeBottom: f.height * f.safe.bottom,
    safeX: f.width * f.safe.left,
    u,
    headline: (tall ? 88 : 80) * u,
    subline: (tall ? 42 : 38) * u,
    caption: (tall ? 56 : 52) * u,
    badge: 30 * u,
    price: (tall ? 116 : 104) * u,
    compare: (tall ? 52 : 48) * u,
    cta: (tall ? 52 : 48) * u,
    star: (tall ? 54 : 48) * u,
    gap: 24 * u,
  };
};

export interface Palette {
  accent: string;
  accentDark: string;
  ink: string;
  paper: string;
  /** High-contrast scrim behind text laid over imagery. */
  scrim: string;
  gold: string;
  danger: string;
}

export const paletteFor = (accent: string, accentDark: string): Palette => ({
  accent,
  accentDark,
  ink: '#0b0d12',
  paper: '#ffffff',
  scrim: 'rgba(6,8,14,0.55)',
  gold: '#ffc531',
  danger: '#ff3b57',
});

export const textAlignFor = (lang: Lang) => (lang === 'he' ? ('right' as const) : ('left' as const));
export const dirFor = (lang: Lang) => (lang === 'he' ? ('rtl' as const) : ('ltr' as const));

/** Heavy text over photography needs a shadow, not just a colour. */
export const textShadow = '0 4px 28px rgba(0,0,0,0.55), 0 1px 3px rgba(0,0,0,0.6)';
