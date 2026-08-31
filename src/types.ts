export type Lang = 'he' | 'en';

export type FormatId = 'feed' | 'square' | 'story';

export interface FormatSpec {
  id: FormatId;
  /** Human label used in filenames, e.g. "4x5". */
  slug: string;
  width: number;
  height: number;
  /**
   * Meta placement safe zones, expressed as a fraction of the height/width.
   * Nothing critical (CTA, price, captions) may be laid out inside these.
   * Sources: Meta Ads Manager placement guidelines for Feed vs Stories/Reels.
   */
  safe: { top: number; bottom: number; left: number; right: number };
}

export interface Review {
  author: string;
  rating: number;
  text: string;
}

export interface Product {
  handle: string;
  title: string;
  brand?: string;
  tagline?: string;
  description?: string;
  currency: string;
  currencySymbol: string;
  price: number;
  compareAtPrice?: number;
  rating?: number;
  reviewCount?: number;
  reviews: Review[];
  /** Short benefit bullets, 2-5 words each. */
  features: string[];
  /** Floating overlay badges, e.g. "Best Seller". */
  badges: string[];
  /**
   * Whether to stack the feature pills over the product in act two. Turn this
   * off for source imagery that already has marketing copy baked in; the
   * features still drive the on-screen copy either way.
   */
  showFeaturePills: boolean;
  /** Short benefit labels annotated onto the product in the offer act. */
  callouts: string[];
  promoCode?: string;
  promoPercent?: number;
  freeShipping?: boolean;
  /**
   * Exact shipping wording. Some stores hold an approved string that must not
   * be paraphrased; when set it replaces the generated one verbatim.
   */
  shippingLine?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  /** staticFile()-relative paths under public/. */
  images: string[];
  /** staticFile()-relative blurred backdrop, one per image. */
  backdrops: string[];
  /** True where the background was knocked out; false for untouched photos. */
  cutouts: boolean[];
  accent: string;
  accentDark: string;
  lang: Lang;
  sourceUrl?: string;
}

export interface Caption {
  text: string;
  fromMs: number;
  toMs: number;
  emphasis?: boolean;
}

export type SceneId = 'hook' | 'solution' | 'proof' | 'offer';

export type KenBurns = {
  fromScale: number;
  toScale: number;
  fromX: number;
  toX: number;
  fromY: number;
  toY: number;
};

/** What fills the frame behind a scene's copy. */
export type SceneVisual = 'product' | 'breathing';

export interface Scene {
  id: SceneId;
  /** Defaults to 'product'. */
  visual?: SceneVisual;
  fromMs: number;
  durationMs: number;
  headline: string;
  subline?: string;
  /** Index into product.images. */
  imageIndex: number;
  kenBurns: KenBurns;
  captions: Caption[];
  /** Transition sound cue at the start of the scene. */
  sfx?: 'whoosh' | 'pop' | 'impact';
}

export interface DuckWindow {
  fromMs: number;
  toMs: number;
  /** 0..1 multiplier applied to the music bed. */
  gain: number;
}

export interface Storyboard {
  version: 1;
  generatedAt: string;
  lang: Lang;
  dir: 'ltr' | 'rtl';
  fps: number;
  durationMs: number;
  product: Product;
  scenes: Scene[];
  audio: {
    music: string;
    musicGain: number;
    voiceover?: string;
    /** Ambient sleeping breath, in step with the animation's breath cycle. */
    breath?: string;
    breathGain: number;
    /**
     * Rhythm of the breath bed, when it came from a recording. The animation
     * retimes itself to this so the doll breathes with what you hear.
     */
    breathTiming?: { periodMs?: number; phaseMs?: number; cycles?: number[] };
    duckWindows: DuckWindow[];
    sfx: { whoosh: string; pop: string; impact: string };
  };
}

export const FORMATS: Record<FormatId, FormatSpec> = {
  feed: {
    id: 'feed',
    slug: '4x5',
    width: 1080,
    height: 1350,
    // Feed: profile row overlays the top, headline/CTA card sits under the video.
    safe: { top: 0.06, bottom: 0.1, left: 0.06, right: 0.06 },
  },
  square: {
    id: 'square',
    slug: '1x1',
    width: 1080,
    height: 1080,
    safe: { top: 0.06, bottom: 0.09, left: 0.06, right: 0.06 },
  },
  story: {
    id: 'story',
    slug: '9x16',
    width: 1080,
    height: 1920,
    // Stories/Reels: 14% avatar+name strip on top, 20% CTA/interaction strip at the bottom.
    safe: { top: 0.14, bottom: 0.2, left: 0.06, right: 0.06 },
  },
};
