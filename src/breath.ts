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
  /**
   * Explicit start time of every cycle. Nobody breathes to a metronome, so the
   * bed varies each breath slightly; this is how the picture follows it exactly
   * rather than averaging it into a fixed period.
   */
  cycles?: number[];
};

/** The cycle containing `ms`: its start and its length. */
const cycleAt = (ms: number, timing: BreathTiming): { start: number; period: number } => {
  const { cycles } = timing;
  if (cycles && cycles.length > 1) {
    // Binary search for the last boundary at or before ms.
    let lo = 0;
    let hi = cycles.length - 1;
    if (ms <= cycles[0]) return { start: cycles[0], period: cycles[1] - cycles[0] };
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (cycles[mid] <= ms) lo = mid;
      else hi = mid - 1;
    }
    const i = Math.min(lo, cycles.length - 2);
    return { start: cycles[i], period: cycles[i + 1] - cycles[i] };
  }

  const period = timing.periodMs ?? CYCLE_MS;
  const phase = timing.phaseMs ?? 0;
  const n = Math.floor((ms - phase) / period);
  return { start: phase + n * period, period };
};

/** Position within the current cycle, 0 at the start of an inhale. */
export const cyclePos = (ms: number, timing: BreathTiming = {}): number => {
  const { start, period } = cycleAt(ms, timing);
  const t = ms - start;
  return ((t % period) + period) % period;
};

/**
 * Smooth 0 -> 1 -> 0 over one breath, easing at both turns like real breath.
 *
 * The shape is fixed; only its period and phase move, so a recording's rhythm
 * can drive the animation without the picture inheriting the recording's noise.
 */
export const breathAt = (ms: number, timing: BreathTiming = {}): number => {
  const { period } = cycleAt(ms, timing);
  const inhale = period * INHALE_SHARE;
  const t = cyclePos(ms, timing);
  const p = t < inhale ? t / inhale : 1 - (t - inhale) / (period - inhale);
  return 0.5 - 0.5 * Math.cos(Math.PI * p);
};
