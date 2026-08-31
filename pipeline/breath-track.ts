/**
 * Turn a real breathing recording into the ad's breath bed.
 *
 * Two jobs. First, build a track the right length: the source is looped a whole
 * number of breaths at a time and crossfaded, so the rhythm never jumps at the
 * seam. Second, measure that rhythm, so the animation can breathe with the
 * recording instead of alongside it - a doll visibly out of step with the
 * breath you can hear is worse than no breath at all.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const RATE = 22050;

export interface BreathTrack {
  /** public/-relative path of the rendered bed. */
  file: string;
  /** Measured cycle length, or null when no clear rhythm was found. */
  periodMs: number | null;
  /** Offset of the first inhale within the track. */
  phaseMs: number;
}

/**
 * Decode anything ffmpeg can read into mono 16-bit PCM at a known rate.
 *
 * `tempo` retimes the recording on the way in, pitch preserved (atempo, valid
 * 0.5-2.0). Found recordings are rarely at the pace an ad wants: the only
 * public-domain human breathing available measured 18.9 breaths per minute,
 * which is exertion, and 0.611 brings it to 11.5 - inside the calm-sleep range.
 */
const decodeMono = (
  input: string,
  workDir: string,
  projectRoot: string,
  tempo?: number,
): Float32Array => {
  mkdirSync(workDir, { recursive: true });
  const wav = path.join(workDir, 'breath-src.wav');
  if (tempo !== undefined && (tempo < 0.5 || tempo > 2)) {
    throw new Error(`--breath-tempo must be between 0.5 and 2 (atempo's range), got ${tempo}`);
  }
  execFileSync(
    'npx',
    ['remotion', 'ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', input,
     ...(tempo && tempo !== 1 ? ['-filter:a', `atempo=${tempo}`] : []),
     '-ac', '1', '-ar', String(RATE), '-acodec', 'pcm_s16le', wav],
    { cwd: projectRoot, stdio: 'pipe' },
  );

  const buf = readFileSync(wav);
  // Walk the chunk list rather than assuming a 44-byte header; recordings from
  // phones routinely carry LIST/fact chunks before the data.
  let pos = 12;
  while (pos + 8 <= buf.length) {
    const id = buf.toString('ascii', pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    if (id === 'data') {
      const n = Math.floor(size / 2);
      const out = new Float32Array(n);
      for (let i = 0; i < n; i++) out[i] = buf.readInt16LE(pos + 8 + i * 2) / 32768;
      return out;
    }
    pos += 8 + size + (size % 2);
  }
  throw new Error(`No data chunk in decoded audio for ${input}`);
};

const HOP = Math.round(RATE * 0.02); // 20ms

/** Smoothed RMS envelope, one value per hop, normalised to roughly 0..1. */
const envelope = (pcm: Float32Array): Float32Array => {
  const frames = Math.floor(pcm.length / HOP);
  const rms = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    for (let i = f * HOP; i < (f + 1) * HOP; i++) sum += pcm[i] * pcm[i];
    rms[f] = Math.sqrt(sum / HOP);
  }

  // ~150ms moving average: breath is a slow gesture, and the raw RMS of
  // turbulent noise is far too jittery to find a period in.
  const half = Math.round(0.15 / 0.02 / 2);
  const smooth = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    let n = 0;
    for (let k = Math.max(0, f - half); k <= Math.min(frames - 1, f + half); k++) {
      sum += rms[k];
      n++;
    }
    smooth[f] = sum / n;
  }

  const sorted = [...smooth].sort((a, b) => a - b);
  const lo = sorted[Math.floor(sorted.length * 0.1)];
  const hi = sorted[Math.floor(sorted.length * 0.9)];
  const span = Math.max(1e-6, hi - lo);
  for (let f = 0; f < frames; f++) {
    smooth[f] = Math.max(0, Math.min(1, (smooth[f] - lo) / span));
  }
  return smooth;
};

/**
 * Period by autocorrelation over plausible breath rates (2-9s per cycle), and
 * phase from the quietest point of a cycle - the pause between breaths.
 */
const findRhythm = (env: Float32Array): { periodMs: number | null; phaseMs: number } => {
  const minLag = Math.round(2.0 / 0.02);
  const maxLag = Math.min(Math.round(9.0 / 0.02), Math.floor(env.length / 2));
  if (maxLag <= minLag) return { periodMs: null, phaseMs: 0 };

  const mean = env.reduce((a, b) => a + b, 0) / env.length;
  const centred = Float32Array.from(env, (v) => v - mean);

  let best = { lag: 0, score: -Infinity };
  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    for (let i = 0; i + lag < centred.length; i++) sum += centred[i] * centred[i + lag];
    const score = sum / (centred.length - lag);
    if (score > best.score) best = { lag, score };
  }

  // A flat or noisy envelope produces a weak peak; better to admit no rhythm
  // than to lock the animation to a number that means nothing.
  const variance = centred.reduce((a, v) => a + v * v, 0) / centred.length;
  if (best.score < variance * 0.25) return { periodMs: null, phaseMs: 0 };

  // Within the first cycle, the quietest hop is the gap between breaths, so the
  // next inhale starts just after it.
  let quietest = 0;
  for (let f = 1; f < Math.min(best.lag, env.length); f++) {
    if (env[f] < env[quietest]) quietest = f;
  }

  return { periodMs: best.lag * 20, phaseMs: (quietest + 1) * 20 };
};

/** Loop to length on whole breaths, crossfading the seam. */
const buildBed = (pcm: Float32Array, periodMs: number | null, seconds: number): Float32Array => {
  const total = Math.ceil(seconds * RATE);
  const fade = Math.round(0.2 * RATE);

  // Trim the source to a whole number of cycles so the rhythm carries over the
  // loop point instead of stuttering.
  let usable = pcm.length;
  if (periodMs) {
    const cycle = Math.round((periodMs / 1000) * RATE);
    const cycles = Math.floor((pcm.length - fade) / cycle);
    if (cycles >= 1) usable = cycles * cycle + fade;
  }
  usable = Math.min(usable, pcm.length);

  const out = new Float32Array(total);
  const step = Math.max(1, usable - fade);
  for (let start = 0; start < total; start += step) {
    for (let i = 0; i < usable && start + i < total; i++) {
      const w = start === 0 ? (i < fade ? 1 : 1) : i < fade ? i / fade : 1;
      const tail = i > usable - fade ? (usable - i) / fade : 1;
      out[start + i] += pcm[i] * w * tail;
    }
  }
  return out;
};

const writeStereoWav = (file: string, mono: Float32Array, target = 0.72) => {
  let peak = 0;
  for (const v of mono) peak = Math.max(peak, Math.abs(v));
  const gain = peak > 0 ? target / peak : 1;

  const frames = mono.length;
  const dataBytes = frames * 4;
  const out = Buffer.alloc(44 + dataBytes);
  out.write('RIFF', 0);
  out.writeUInt32LE(36 + dataBytes, 4);
  out.write('WAVE', 8);
  out.write('fmt ', 12);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(2, 22);
  out.writeUInt32LE(RATE, 24);
  out.writeUInt32LE(RATE * 4, 28);
  out.writeUInt16LE(4, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36);
  out.writeUInt32LE(dataBytes, 40);

  const edge = Math.round(0.4 * RATE);
  for (let i = 0; i < frames; i++) {
    let g = gain;
    if (i < edge) g *= i / edge;
    if (frames - i < edge) g *= (frames - i) / edge;
    const v = Math.max(-1, Math.min(1, Math.tanh(mono[i] * g)));
    const s = Math.round(v * 32700);
    out.writeInt16LE(s, 44 + i * 4);
    out.writeInt16LE(s, 44 + i * 4 + 2);
  }
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, out);
};

export const prepareBreathTrack = (
  input: string,
  projectRoot: string,
  seconds: number,
  tempo?: number,
): BreathTrack => {
  const pcm = decodeMono(input, path.join(projectRoot, '.breath-work'), projectRoot, tempo);
  const env = envelope(pcm);
  const { periodMs, phaseMs } = findRhythm(env);
  const bed = buildBed(pcm, periodMs, seconds);
  writeStereoWav(path.join(projectRoot, 'public/audio/breath.wav'), bed);
  return { file: 'audio/breath.wav', periodMs, phaseMs };
};
