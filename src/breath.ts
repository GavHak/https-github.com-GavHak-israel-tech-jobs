/**
 * The breathing cycle, shared by the animation and the audio bed.
 *
 * Both have to run off the same numbers: if the breath you hear and the breath
 * you see drift even slightly apart, the effect stops reading as breathing.
 */
export const INHALE_MS = 2200;
export const EXHALE_MS = 3000;
export const CYCLE_MS = INHALE_MS + EXHALE_MS;

/** Position within the current cycle, 0 at the start of an inhale. */
export const cyclePos = (ms: number): number => ((ms % CYCLE_MS) + CYCLE_MS) % CYCLE_MS;

/** Smooth 0 -> 1 -> 0 over one breath, easing at both turns like real breath. */
export const breathAt = (ms: number): number => {
  const t = cyclePos(ms);
  const p = t < INHALE_MS ? t / INHALE_MS : 1 - (t - INHALE_MS) / EXHALE_MS;
  return 0.5 - 0.5 * Math.cos(Math.PI * p);
};
