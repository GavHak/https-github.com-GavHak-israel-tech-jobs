import { copyFor } from './copy';
import type { Caption, DuckWindow, KenBurns, Product, Scene, SceneVisual, Storyboard } from './types';

export interface StoryboardOptions {
  fps?: number;
  /** Target total runtime. Meta direct-response sweet spot is 15-30s. */
  durationMs?: number;
  voiceover?: string;
  /** Optional hand-written voice/caption lines, keyed by scene. */
  lines?: Partial<Record<Scene['id'], string>>;
  pain?: string;
  benefit?: string;
  /**
   * 'breathing' plays the animated demonstration through the first three acts
   * and keeps the real product shot for the offer, where the buyer needs to
   * see the thing they are paying for.
   */
  hero?: 'product' | 'breathing';
  /** Supplied when the breath bed is a real recording rather than synthesised. */
  breathTiming?: { periodMs?: number; phaseMs?: number; cycles?: number[] };
  /** Overrides the synthesised bed's public path. */
  breathFile?: string;
}

/** Relative weight of each act in the Meta direct-response formula. */
const ACT_WEIGHTS: Record<Scene['id'], number> = {
  hook: 0.13,
  solution: 0.3,
  proof: 0.36,
  offer: 0.21,
};

/**
 * When the product carries no rating, review count or reviews, act three has
 * nothing to say. Rather than hold an empty frame for a third of the ad, the
 * time goes to the product and the offer.
 */
const ACT_WEIGHTS_NO_PROOF: Record<Scene['id'], number> = {
  hook: 0.13,
  solution: 0.42,
  proof: 0.2,
  offer: 0.25,
};

export const hasSocialProof = (p: Product): boolean =>
  Boolean(p.rating || p.reviewCount || p.reviews.length);

const KEN_BURNS: Record<Scene['id'], KenBurns> = {
  // Punch-in from a slightly offset frame: motion inside the first 2 seconds.
  hook: { fromScale: 1.18, toScale: 1.03, fromX: -3, toX: 1, fromY: 2, toY: -1 },
  solution: { fromScale: 1.02, toScale: 1.16, fromX: 2, toX: -2, fromY: -1, toY: 2 },
  proof: { fromScale: 1.14, toScale: 1.02, fromX: -2, toX: 2, fromY: 1, toY: -2 },
  offer: { fromScale: 1.06, toScale: 1.14, fromX: 0, toX: 0, fromY: 1, toY: -1 },
};

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

const roundToFrame = (ms: number, fps: number) => Math.round((ms / 1000) * fps) * (1000 / fps);

const MAX_WORDS_PER_CHUNK = 4;

/**
 * Below this a chunk flashes past before it can be read. When a line has more
 * chunks than the act has room for, the tail is dropped rather than speeding
 * every chunk up - the act's headline still carries the message.
 */
const MIN_CHUNK_MS = 620;

/** "-", "|", "\u2013" and friends carry nothing as a caption of their own. */
const isSeparator = (w: string) => /^[-|\u2013\u2014/\\.,;:\u00b7]+$/.test(w);

/**
 * Split a line into readable chunks.
 *
 * Clause boundaries come first, because a caption that cuts a phrase in half
 * ("24 hours" -> "24" / "hours") reads as broken, and in Hebrew the fragment
 * also flips direction on screen. Only clauses longer than four words are
 * subdivided, and then as evenly as possible.
 */
const splitIntoChunks = (line: string): string[] => {
  const clauses = line
    .split(/(?<=[.!?,;:·|])\s+/)
    .map((c) => c.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const clause of clauses) {
    const words = clause.split(/\s+/).filter(Boolean).filter((w) => !isSeparator(w));
    if (!words.length) continue;
    if (words.length <= MAX_WORDS_PER_CHUNK) {
      chunks.push(words.join(' '));
      continue;
    }
    const parts = Math.ceil(words.length / MAX_WORDS_PER_CHUNK);
    const per = Math.ceil(words.length / parts);
    for (let i = 0; i < words.length; i += per) {
      chunks.push(words.slice(i, i + per).join(' '));
    }
  }
  return chunks;
};

/**
 * Kinetic subtitles: one readable phrase at a time so a silent-feed viewer can
 * take each beat in. Chunks fill the scene minus a lead-in and a tail, and hold
 * for a time proportional to their length rather than an equal slice.
 */
const chunkCaptions = (
  line: string,
  sceneFromMs: number,
  sceneDurationMs: number,
  fps: number,
): Caption[] => {
  const all = splitIntoChunks(line);
  if (!all.length) return [];

  const leadIn = Math.min(260, sceneDurationMs * 0.1);
  const tail = Math.min(320, sceneDurationMs * 0.12);
  const usable = sceneDurationMs - leadIn - tail;

  // Weighting is by character count, so a short chunk can still fall under the
  // floor even when the average clears it. Drop from the tail until none does.
  const weigh = (c: string) => Math.max(6, c.length);
  let chunks = all;
  let weights = chunks.map(weigh);
  let totalWeight = weights.reduce((a, b) => a + b, 0);
  while (
    chunks.length > 1 &&
    Math.min(...weights.map((w) => (usable * w) / totalWeight)) < MIN_CHUNK_MS
  ) {
    chunks = chunks.slice(0, -1);
    weights = chunks.map(weigh);
    totalWeight = weights.reduce((a, b) => a + b, 0);
  }

  let cursor = sceneFromMs + leadIn;
  return chunks.map((text, i) => {
    const slot = (usable * weights[i]) / totalWeight;
    const from = cursor;
    cursor += slot;
    return {
      text,
      fromMs: roundToFrame(from, fps),
      // Hold slightly past the slot so there is no dead frame between chunks.
      toMs: roundToFrame(from + slot + 60, fps),
      emphasis: /[!?]$/.test(text) || /\d/.test(text),
    };
  });
};

/**
 * Blend the formula's shape with how much copy each act actually has to
 * deliver. Hand-written copy is rarely balanced the way the default weights
 * assume - a two-question hook needs more than 13% of the runtime, and giving
 * it less just means captions get dropped for want of room.
 */
const actWeights = (
  product: Product,
  lines: Record<Scene['id'], string>,
): Record<Scene['id'], number> => {
  const base = hasSocialProof(product) ? ACT_WEIGHTS : ACT_WEIGHTS_NO_PROOF;
  const ids = Object.keys(base) as Scene['id'][];

  const lengths = ids.map((id) => Math.max(14, lines[id].length));
  const totalLength = lengths.reduce((a, b) => a + b, 0);

  // Half structure, half copy, then clamp so no act collapses or takes over.
  const blended = ids.map((id, i) => 0.5 * base[id] + 0.5 * (lengths[i] / totalLength));
  const clamped = blended.map((w) => clamp(w, 0.1, 0.45));
  const total = clamped.reduce((a, b) => a + b, 0);

  return Object.fromEntries(ids.map((id, i) => [id, clamped[i] / total])) as Record<
    Scene['id'],
    number
  >;
};

export const discountPercent = (product: Product): number | undefined => {
  if (product.promoPercent) return Math.round(product.promoPercent);
  if (!product.compareAtPrice || product.compareAtPrice <= product.price) return undefined;
  return Math.round((1 - product.price / product.compareAtPrice) * 100);
};

export const buildStoryboard = (product: Product, opts: StoryboardOptions = {}): Storyboard => {
  const fps = opts.fps ?? 60;
  const durationMs = roundToFrame(clamp(opts.durationMs ?? 24000, 12000, 45000), fps);
  const t = copyFor(product.lang);

  const pain = opts.pain ?? t.defaultPain;
  const benefit = opts.benefit ?? product.tagline ?? product.features[0] ?? t.defaultBenefit;
  const percent = discountPercent(product);
  const topReview = product.reviews[0];

  const headlines: Record<Scene['id'], { headline: string; subline?: string }> = {
    hook: { headline: t.hook(pain), subline: t.hookBenefit(benefit) },
    solution: { headline: t.solutionKicker(product.title), subline: t.solutionSub(benefit) },
    proof: {
      // No count, no badge, no headline. Falling back to "best seller" asserts
      // a rank nothing in the product data supports - the same fabrication as
      // defaulting the star row to five. The act's captions carry it instead.
      headline: product.reviewCount
        ? t.proofKicker(product.reviewCount)
        : product.badges[0] ?? '',
      subline: topReview ? `"${topReview.text}"` : product.features[1],
    },
    offer: {
      headline: percent ? t.offerKicker(percent) : t.offerFallback,
      subline: product.freeShipping ? product.shippingLine ?? t.freeShipping : t.limited,
    },
  };

  const defaultLines: Record<Scene['id'], string> = {
    hook: headlines.hook.headline,
    solution: `${headlines.solution.headline}. ${benefit}.`,
    // The act shrinks when there is no proof data, so it gets one line, not three.
    proof:
      product.features.slice(0, hasSocialProof(product) ? 3 : 1).join('. ') ||
      headlines.proof.headline,
    offer: [headlines.offer.headline, product.promoCode ? `${t.promoLabel} ${product.promoCode}` : '', t.cta]
      .filter(Boolean)
      .join('. '),
  };

  const ids: Scene['id'][] = ['hook', 'solution', 'proof', 'offer'];
  const lines = Object.fromEntries(
    ids.map((id) => [id, opts.lines?.[id] ?? defaultLines[id]]),
  ) as Record<Scene['id'], string>;
  const weights = actWeights(product, lines);
  const scenes: Scene[] = [];
  let cursor = 0;

  ids.forEach((id, i) => {
    const isLast = i === ids.length - 1;
    const raw = durationMs * weights[id];
    const sceneDuration = isLast ? durationMs - cursor : roundToFrame(raw, fps);
    const line = lines[id];

    const visual: SceneVisual = opts.hero === 'breathing' && id !== 'offer' ? 'breathing' : 'product';

    scenes.push({
      id,
      visual,
      fromMs: cursor,
      durationMs: sceneDuration,
      headline: headlines[id].headline,
      subline: headlines[id].subline,
      // Cycle through the available product shots so every scene shows a new angle.
      imageIndex: product.images.length ? i % product.images.length : 0,
      kenBurns: KEN_BURNS[id],
      captions: chunkCaptions(line, cursor, sceneDuration, fps),
      sfx: id === 'hook' ? 'impact' : id === 'offer' ? 'pop' : 'whoosh',
    });
    cursor += sceneDuration;
  });

  // Sidechain-style ducking: the bed drops under every caption run, then recovers.
  const duckWindows: DuckWindow[] = scenes.flatMap((scene) => {
    const first = scene.captions[0];
    const last = scene.captions[scene.captions.length - 1];
    if (!first || !last) return [];
    return [{ fromMs: first.fromMs - 120, toMs: last.toMs + 180, gain: scene.id === 'offer' ? 0.5 : 0.62 }];
  });

  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    lang: product.lang,
    dir: product.lang === 'he' ? 'rtl' : 'ltr',
    fps,
    durationMs,
    product,
    scenes,
    audio: {
      music: 'audio/music.wav',
      musicGain: 0.5,
      voiceover: opts.voiceover,
      // Only with the animation: breath you hear without breath you see is a
      // sound effect looking for a picture.
      breath: opts.hero === 'breathing' ? opts.breathFile ?? 'audio/breath.wav' : undefined,
      breathGain: 0.6,
      breathTiming: opts.hero === 'breathing' ? opts.breathTiming : undefined,
      duckWindows,
      sfx: { whoosh: 'audio/whoosh.wav', pop: 'audio/pop.wav', impact: 'audio/impact.wav' },
    },
  };
};
