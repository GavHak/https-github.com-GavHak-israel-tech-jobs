/**
 * The breathing cycle, shared by the animation and the audio bed.
 *
 * Both have to run off the same numbers: if the breath you hear and the breath
 * you see drift even slightly apart, the effect stops reading as breathing.
 */
export const INHALE_MS = 2200;
export const EXHALE_MS = 3000;
export const CYCLE_MS = INHALE_MS + EXHALE_MS;

/** Inhale's share of a cycle; a real breath out runs longer than a breath in. */
export const INHALE_SHARE = INHALE_MS / CYCLE_MS;

export interface BreathTiming {
  /** Full cycle length. Defaults to the synthesised 5.2s. */
  periodMs?: number;
  /** Where the first inhale starts, for locking to a recording. */
  phaseMs?: number;
}

/** Position within the current cycle, 0 at the start of an inhale. */
export const cyclePos = (ms: number, timing: BreathTiming = {}): number => {
  const period = timing.periodMs ?? CYCLE_MS;
  const t = ms - (timing.phaseMs ?? 0);
  return ((t % period) + period) % period;
};

/**
 * Smooth 0 -> 1 -> 0 over one breath, easing at both turns like real breath.
 *
 * The shape is fixed; only its period and phase move, so a recording's rhythm
 * can drive the animation without the picture inheriting the recording's noise.
 */
export const breathAt = (ms: number, timing: BreathTiming = {}): number => {
  const period = timing.periodMs ?? CYCLE_MS;
  const inhale = period * INHALE_SHARE;
  const t = cyclePos(ms, timing);
  const p = t < inhale ? t / inhale : 1 - (t - inhale) / (period - inhale);
  return 0.5 - 0.5 * Math.cos(Math.PI * p);
};
