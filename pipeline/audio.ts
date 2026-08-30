/**
 * Dependency-free audio bed generator.
 *
 * Renders the music bed and the transition SFX as 16-bit stereo WAV straight
 * from PCM maths, so the pipeline needs no licensed music files and no system
 * ffmpeg. Everything is normalised and soft-clipped, so nothing clips.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { CYCLE_MS, EXHALE_MS, INHALE_MS, cyclePos } from '../src/breath';

const SAMPLE_RATE = 44100;

type Stereo = { l: Float32Array; r: Float32Array };

const makeBuffer = (seconds: number): Stereo => {
  const n = Math.ceil(seconds * SAMPLE_RATE);
  return { l: new Float32Array(n), r: new Float32Array(n) };
};

const writeWav = (file: string, buf: Stereo) => {
  const frames = buf.l.length;
  const dataBytes = frames * 2 /* channels */ * 2 /* bytes */;
  const out = Buffer.alloc(44 + dataBytes);

  out.write('RIFF', 0);
  out.writeUInt32LE(36 + dataBytes, 4);
  out.write('WAVE', 8);
  out.write('fmt ', 12);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20); // PCM
  out.writeUInt16LE(2, 22); // stereo
  out.writeUInt32LE(SAMPLE_RATE, 24);
  out.writeUInt32LE(SAMPLE_RATE * 4, 28);
  out.writeUInt16LE(4, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36);
  out.writeUInt32LE(dataBytes, 40);

  for (let i = 0; i < frames; i++) {
    // tanh soft-clip keeps transients musical instead of square-edged.
    const l = Math.tanh(buf.l[i]);
    const r = Math.tanh(buf.r[i]);
    out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, l)) * 32700), 44 + i * 4);
    out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, r)) * 32700), 44 + i * 4 + 2);
  }

  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, out);
};

const normalise = (buf: Stereo, target = 0.86) => {
  let peak = 0;
  for (let i = 0; i < buf.l.length; i++) {
    peak = Math.max(peak, Math.abs(buf.l[i]), Math.abs(buf.r[i]));
  }
  if (peak === 0) return;
  const g = target / peak;
  for (let i = 0; i < buf.l.length; i++) {
    buf.l[i] *= g;
    buf.r[i] *= g;
  }
};

const add = (buf: Stereo, index: number, l: number, r: number) => {
  if (index < 0 || index >= buf.l.length) return;
  buf.l[index] += l;
  buf.r[index] += r;
};

const noteHz = (semitonesFromA4: number) => 440 * Math.pow(2, semitonesFromA4 / 12);

/** Saw approximated by a short harmonic series - cheap and free of aliasing spikes. */
const saw = (phase: number, harmonics = 8) => {
  let v = 0;
  for (let h = 1; h <= harmonics; h++) v += Math.sin(2 * Math.PI * phase * h) / h;
  return v * 0.55;
};

// C major I - V - vi - IV, the standard bright retail progression.
const PROGRESSION: number[][] = [
  [3, 7, 12], // C  (C4 E4 G4 relative to A3=0)
  [-2, 2, 7], // G
  [0, 3, 7], //  Am
  [-4, 0, 3], // F
];

export type Mood = 'retail' | 'calm';

export interface MusicOptions {
  durationSeconds: number;
  bpm?: number;
  /** Fractions of the track (0..1) where a new act starts, used for energy steps. */
  sectionStarts?: number[];
  /**
   * 'retail' is the bright, driving bed most e-commerce ads want. 'calm' drops
   * the drums for a slow pad and a music-box figure - an upbeat house track
   * under a sleep or relaxation product actively works against the pitch.
   */
  mood?: Mood;
}

/** Slow pad, sparse music-box figure, no drums. */
const renderCalmMusic = (file: string, opts: MusicOptions) => {
  const bpm = opts.bpm ?? 66;
  const beat = 60 / bpm;
  const bar = beat * 4;
  const total = opts.durationSeconds;
  const buf = makeBuffer(total + 0.8);
  const n = buf.l.length;

  // Am - F - C - G, two bars each, so harmony moves about every seven seconds.
  const progression: number[][] = [
    [0, 3, 7],
    [-4, 0, 3],
    [3, 7, 12],
    [-2, 2, 7],
  ];

  let lpL = 0;
  let lpR = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const chord = progression[Math.floor(t / (bar * 2)) % progression.length];
    // A slow swell inside each chord, so the bed feels like it is breathing.
    const swell = 0.72 + 0.28 * (0.5 - 0.5 * Math.cos((2 * Math.PI * (t % (bar * 2))) / (bar * 2)));

    let pad = 0;
    for (const semi of chord) {
      const f = noteHz(semi - 12);
      pad += saw(f * t, 4) + saw(f * 1.003 * t, 4) * 0.8;
    }
    pad *= 0.03 * swell;

    lpL += 0.045 * (pad - lpL);
    lpR += 0.045 * (pad * 0.96 - lpR);

    const sub = Math.sin(2 * Math.PI * noteHz(chord[0] - 24) * t) * 0.13 * swell;
    add(buf, i, lpL + sub, lpR + sub);
  }

  // Music box: one note per beat, skipping beats so it never feels metrical.
  for (let step = 0; step * beat < total; step++) {
    if (step % 3 === 2) continue;
    const t0 = step * beat;
    const chord = progression[Math.floor(t0 / (bar * 2)) % progression.length];
    const f = noteHz(chord[step % chord.length] + 12);
    const start = Math.floor(t0 * SAMPLE_RATE);
    const len = Math.floor(beat * 2.4 * SAMPLE_RATE);
    const pan = step % 2 === 0 ? 1 : 0.7;
    for (let k = 0; k < len; k++) {
      const tt = k / SAMPLE_RATE;
      const env = Math.exp(-tt * 4.2);
      const v = (Math.sin(2 * Math.PI * f * tt) * 0.72 + Math.sin(4 * Math.PI * f * tt) * 0.2) * env * 0.13;
      add(buf, start + k, v * pan, v * (1.7 - pan));
    }
  }

  const fadeIn = Math.floor(1.2 * SAMPLE_RATE);
  const fadeOut = Math.floor(1.8 * SAMPLE_RATE);
  for (let i = 0; i < n; i++) {
    let g = 1;
    if (i < fadeIn) g *= i / fadeIn;
    const fromEnd = n - i;
    if (fromEnd < fadeOut) g *= fromEnd / fadeOut;
    buf.l[i] *= g;
    buf.r[i] *= g;
  }

  normalise(buf, 0.78);
  writeWav(file, buf);
};

export const renderMusic = (file: string, opts: MusicOptions) => {
  if (opts.mood === 'calm') return renderCalmMusic(file, opts);
  const bpm = opts.bpm ?? 124;
  const beat = 60 / bpm;
  const bar = beat * 4;
  const total = opts.durationSeconds;
  const buf = makeBuffer(total + 0.6);
  const n = buf.l.length;

  const sections = opts.sectionStarts ?? [0, 0.13, 0.43, 0.79];
  /** Energy ramps up act by act; the offer act is the loudest. */
  const energyAt = (tNorm: number) => {
    let level = 0.55;
    sections.forEach((s, i) => {
      if (tNorm >= s) level = [0.55, 0.78, 0.95, 1.0][Math.min(i, 3)];
    });
    return level;
  };

  // --- Pad + arpeggio -----------------------------------------------------
  let padLp = { l: 0, r: 0 };
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const tNorm = Math.min(1, t / total);
    const energy = energyAt(tNorm);
    const chord = PROGRESSION[Math.floor(t / bar) % PROGRESSION.length];

    let pad = 0;
    for (const semi of chord) {
      const f = noteHz(semi - 12);
      // Two slightly detuned voices give the bed width without a chorus unit.
      pad += saw(f * t, 6) + saw(f * 1.004 * t, 6);
    }
    pad *= 0.035 * energy;

    // One-pole lowpass that opens as energy rises.
    const cutoff = 0.06 + 0.16 * energy;
    padLp.l += cutoff * (pad - padLp.l);
    padLp.r += cutoff * (pad * 0.97 - padLp.r);

    // Sub bass on the chord root.
    const root = noteHz(chord[0] - 24);
    const sub = Math.sin(2 * Math.PI * root * t) * 0.16 * energy;

    add(buf, i, padLp.l + sub, padLp.r + sub);
  }

  // --- Plucked eighth-note arpeggio ---------------------------------------
  const eighth = beat / 2;
  for (let step = 0; step * eighth < total; step++) {
    const t0 = step * eighth;
    const tNorm = t0 / total;
    const energy = energyAt(tNorm);
    if (energy < 0.7 && step % 2 === 1) continue; // sparser in the hook

    const chord = PROGRESSION[Math.floor(t0 / bar) % PROGRESSION.length];
    const semi = chord[step % chord.length] + (step % 8 >= 4 ? 12 : 0);
    const f = noteHz(semi);
    const start = Math.floor(t0 * SAMPLE_RATE);
    const len = Math.floor(eighth * 1.6 * SAMPLE_RATE);
    const panR = step % 2 === 0 ? 1 : 0.72;
    const panL = step % 2 === 0 ? 0.72 : 1;

    for (let k = 0; k < len; k++) {
      const tt = k / SAMPLE_RATE;
      const env = Math.exp(-tt * 11);
      const v = (Math.sin(2 * Math.PI * f * tt) * 0.7 + Math.sin(4 * Math.PI * f * tt) * 0.3) * env * 0.16 * energy;
      add(buf, start + k, v * panL, v * panR);
    }
  }

  // --- Kick + hats ---------------------------------------------------------
  for (let b = 0; b * beat < total; b++) {
    const t0 = b * beat;
    const energy = energyAt(t0 / total);
    const start = Math.floor(t0 * SAMPLE_RATE);
    const len = Math.floor(0.24 * SAMPLE_RATE);
    for (let k = 0; k < len; k++) {
      const tt = k / SAMPLE_RATE;
      const f = 120 * Math.exp(-tt * 26) + 46;
      const env = Math.exp(-tt * 16);
      const v = Math.sin(2 * Math.PI * f * tt) * env * 0.5 * energy;
      add(buf, start + k, v, v);
    }

    if (energy < 0.7) continue;
    const hatStart = Math.floor((t0 + beat / 2) * SAMPLE_RATE);
    const hatLen = Math.floor(0.06 * SAMPLE_RATE);
    for (let k = 0; k < hatLen; k++) {
      const env = Math.exp(-(k / SAMPLE_RATE) * 90);
      const v = (Math.random() * 2 - 1) * env * 0.07 * energy;
      add(buf, hatStart + k, v * 0.8, v);
    }
  }

  // --- Master fades --------------------------------------------------------
  const fadeIn = Math.floor(0.35 * SAMPLE_RATE);
  const fadeOut = Math.floor(1.1 * SAMPLE_RATE);
  for (let i = 0; i < n; i++) {
    let g = 1;
    if (i < fadeIn) g *= i / fadeIn;
    const fromEnd = n - i;
    if (fromEnd < fadeOut) g *= fromEnd / fadeOut;
    buf.l[i] *= g;
    buf.r[i] *= g;
  }

  normalise(buf, 0.82);
  writeWav(file, buf);
};

export const renderWhoosh = (file: string) => {
  const buf = makeBuffer(0.55);
  const n = buf.l.length;
  let lp = 0;
  let hp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const p = i / n;
    const env = Math.sin(Math.PI * p) ** 1.6;
    const noise = Math.random() * 2 - 1;
    // Band sweeps upward, then the pan follows it across the stereo field.
    const cut = 0.02 + 0.35 * p;
    lp += cut * (noise - lp);
    hp = lp - hp * 0.5;
    const v = hp * env * 0.5;
    add(buf, i, v * (1 - p * 0.6), v * (0.4 + p * 0.6));
    void t;
  }
  normalise(buf, 0.6);
  writeWav(file, buf);
};

export const renderPop = (file: string) => {
  const buf = makeBuffer(0.3);
  const n = buf.l.length;
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.exp(-t * 28);
    const f = 520 + 900 * (1 - Math.exp(-t * 40));
    const v = (Math.sin(2 * Math.PI * f * t) * 0.8 + (Math.random() * 2 - 1) * 0.1 * Math.exp(-t * 120)) * env * 0.6;
    add(buf, i, v, v);
  }
  normalise(buf, 0.62);
  writeWav(file, buf);
};

export const renderImpact = (file: string) => {
  const buf = makeBuffer(0.9);
  const n = buf.l.length;
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const boom = Math.sin(2 * Math.PI * (150 * Math.exp(-t * 9) + 42) * t) * Math.exp(-t * 5);
    const crack = (Math.random() * 2 - 1) * Math.exp(-t * 55) * 0.35;
    const v = (boom * 0.8 + crack) * 0.7;
    add(buf, i, v, v * 0.98);
  }
  normalise(buf, 0.72);
  writeWav(file, buf);
};

/** Two-pole resonator - one formant of the airway. */
const resonator = (freqHz: number, bandwidthHz: number) => {
  const r = Math.exp((-Math.PI * bandwidthHz) / SAMPLE_RATE);
  const theta = (2 * Math.PI * freqHz) / SAMPLE_RATE;
  const b1 = 2 * r * Math.cos(theta);
  const b2 = -r * r;
  const a0 = (1 - r) * Math.sqrt(1 - 2 * r * Math.cos(2 * theta) + r * r);
  let y1 = 0;
  let y2 = 0;
  return (x: number) => {
    const y = a0 * x + b1 * y1 + b2 * y2;
    y2 = y1;
    y1 = y;
    return y;
  };
};

/**
 * Deterministic jitter, so a re-render produces the same breathing.
 *
 * mulberry32 rather than a plain LCG: taking every third draw off an LCG for
 * the cycle lengths gave a visibly clustered spread, which is exactly the
 * regularity this is here to avoid.
 */
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export interface BreathBed {
  /** Start time of every cycle, for the animation to follow. */
  cycles: number[];
}

/**
 * Soft sleeping breath.
 *
 * Noise through three airway formants rather than one band: a low chest
 * resonance, a mid, and the airflow hiss on top, mixed differently for the
 * inhale (brighter, shorter) and the exhale (darker, longer, with a pause
 * before it). Every cycle varies a little in length, loudness and brightness,
 * because a breath that repeats identically is the clearest tell that nobody
 * is breathing. The cycle boundaries come back out so the picture can follow
 * the same irregular rhythm.
 */
export const renderBreathBed = (file: string, durationSeconds: number): BreathBed => {
  const buf = makeBuffer(durationSeconds + 0.5);
  const n = buf.l.length;
  const rand = seeded(20240830);

  // Plan the breaths first: length, loudness and brightness per cycle.
  const cycles: number[] = [];
  const plan: { start: number; period: number; gain: number; bright: number }[] = [];
  let t = 0;
  const limit = durationSeconds * 1000 + 8000;
  while (t < limit) {
    // Relaxed breathing wanders by more than a few percent cycle to cycle.
    const period = CYCLE_MS * (0.85 + rand() * 0.3);
    cycles.push(t);
    plan.push({ start: t, period, gain: 0.82 + rand() * 0.36, bright: 0.78 + rand() * 0.44 });
    t += period;
  }
  cycles.push(t);

  const low = resonator(430, 240);
  const mid = resonator(1180, 620);
  const air = resonator(2700, 1500);

  let idx = 0;
  for (let i = 0; i < n; i++) {
    const ms = (i / SAMPLE_RATE) * 1000;
    while (idx < plan.length - 1 && ms >= plan[idx + 1].start) idx++;
    const c = plan[idx];
    const local = ms - c.start;
    const inhaleMs = c.period * (INHALE_MS / CYCLE_MS);

    let env: number;
    let airMix: number;
    let lowMix: number;
    if (local < inhaleMs) {
      const p = local / inhaleMs;
      env = Math.sin(Math.PI * p) ** 1.7 * 0.5;
      airMix = 0.55 + 0.25 * p; // draws brighter as it fills
      lowMix = 0.5;
    } else {
      const p = (local - inhaleMs) / (c.period - inhaleMs);
      // A beat of silence, then a long darker release.
      const shaped = p < 0.14 ? 0 : (p - 0.14) / 0.86;
      env = Math.sin(Math.PI * shaped) ** 1.2 * Math.exp(-shaped * 0.6) * 0.66;
      airMix = 0.3 - 0.14 * shaped;
      lowMix = 0.78 + 0.18 * shaped;
    }
    env *= c.gain;

    const noise = Math.random() * 2 - 1;
    const v =
      (low(noise) * lowMix + mid(noise) * 0.42 + air(noise) * airMix * c.bright) * env * 0.5;

    // A hair of stereo width, so it sits around the viewer rather than in a dot.
    add(buf, i, v * 0.92, v * 1.0);
  }

  const fade = Math.floor(0.7 * SAMPLE_RATE);
  for (let i = 0; i < n; i++) {
    let g = 1;
    if (i < fade) g *= i / fade;
    const fromEnd = n - i;
    if (fromEnd < fade) g *= fromEnd / fade;
    buf.l[i] *= g;
    buf.r[i] *= g;
  }

  normalise(buf, 0.66);
  writeWav(file, buf);
  return { cycles };
};

export const renderAllAudio = (
  dir: string,
  durationSeconds: number,
  sectionStarts?: number[],
  mood: Mood = 'retail',
  breath = false,
): BreathBed | null => {
  renderMusic(`${dir}/music.wav`, { durationSeconds, sectionStarts, mood });
  renderWhoosh(`${dir}/whoosh.wav`);
  renderPop(`${dir}/pop.wav`);
  renderImpact(`${dir}/impact.wav`);
  return breath ? renderBreathBed(`${dir}/breath.wav`, durationSeconds) : null;
};
