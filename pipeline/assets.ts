/**
 * Image preparation: fetch -> optional background knockout -> standardised
 * product plate + blurred branded backdrop + accent palette.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import sharp from 'sharp';

export interface PreparedImages {
  /** public/-relative product shots (transparent PNG when knockout succeeded). */
  shots: string[];
  /** public/-relative blurred backdrops, index-matched to `shots`. */
  backdrops: string[];
  /** Index-matched: true when the background was successfully knocked out. */
  cutouts: boolean[];
  accent: string;
  accentDark: string;
}

const SHOT_BOX = 1400;

const load = async (src: string): Promise<Buffer> => {
  if (/^https?:\/\//i.test(src)) {
    const res = await fetch(src, {
      headers: {
        'user-agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36',
        accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        'accept-language': 'he-IL,he;q=0.9,en;q=0.8',
        'sec-fetch-dest': 'image',
        'sec-fetch-mode': 'no-cors',
        'sec-fetch-site': 'cross-site',
      },
    });
    if (!res.ok) throw new Error(`${res.status} fetching ${src}`);
    return Buffer.from(await res.arrayBuffer());
  }
  return readFileSync(src);
};

const dist = (a: number[], b: number[]) =>
  Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);

/**
 * Flood-fill knockout for the studio-white / flat-colour backgrounds that most
 * e-commerce catalogues ship. Bails out when the border is not uniform, so a
 * lifestyle photo is left untouched rather than shredded.
 */
const knockout = async (input: Buffer): Promise<Buffer | null> => {
  const img = sharp(input).ensureAlpha().resize({
    width: SHOT_BOX,
    height: SHOT_BOX,
    fit: 'inside',
    withoutEnlargement: true,
  });
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h, channels: ch } = info;
  if (ch < 3) return null;

  const at = (x: number, y: number) => (y * w + x) * ch;
  const border: number[][] = [];
  const step = Math.max(1, Math.floor(Math.min(w, h) / 80));
  for (let x = 0; x < w; x += step) {
    border.push([data[at(x, 0)], data[at(x, 0) + 1], data[at(x, 0) + 2]]);
    border.push([data[at(x, h - 1)], data[at(x, h - 1) + 1], data[at(x, h - 1) + 2]]);
  }
  for (let y = 0; y < h; y += step) {
    border.push([data[at(0, y)], data[at(0, y) + 1], data[at(0, y) + 2]]);
    border.push([data[at(w - 1, y)], data[at(w - 1, y) + 1], data[at(w - 1, y) + 2]]);
  }

  const bg = [0, 1, 2].map((c) => {
    const vals = border.map((p) => p[c]).sort((a, b) => a - b);
    return vals[Math.floor(vals.length / 2)];
  });
  const spread = border.reduce((acc, p) => acc + dist(p, bg), 0) / border.length;
  if (spread > 26) return null; // busy/lifestyle background - leave it alone

  // Two thresholds: TOL_SOLID is "definitely backdrop", TOL_SOFT is the outer
  // edge of the connected region we are willing to treat as backdrop at all.
  // Everything between the two - anti-aliased edges and cast shadows - fades
  // out on a ramp instead of being punched to a hard hole.
  const TOL_SOLID = 40;
  const TOL_SOFT = 118;
  const mask = new Uint8Array(w * h); // 1 = part of the connected backdrop
  const stack: number[] = [];
  const push = (x: number, y: number) => {
    const i = y * w + x;
    if (mask[i]) return;
    const o = i * ch;
    if (dist([data[o], data[o + 1], data[o + 2]], bg) > TOL_SOFT) return;
    mask[i] = 1;
    stack.push(i);
  };
  for (let x = 0; x < w; x++) {
    push(x, 0);
    push(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    push(0, y);
    push(w - 1, y);
  }
  while (stack.length) {
    const i = stack.pop() as number;
    const x = i % w;
    const y = (i / w) | 0;
    if (x > 0) push(x - 1, y);
    if (x < w - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < h - 1) push(x, y + 1);
  }

  let removed = 0;
  for (let i = 0; i < mask.length; i++) removed += mask[i];
  const frac = removed / mask.length;
  if (frac < 0.04 || frac > 0.94) return null;

  const alpha = Buffer.alloc(w * h);
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) {
      alpha[i] = 255;
      continue;
    }
    const o = i * ch;
    const d = dist([data[o], data[o + 1], data[o + 2]], bg);
    const ramp = (d - TOL_SOLID) / (TOL_SOFT - TOL_SOLID);
    alpha[i] = Math.round(Math.max(0, Math.min(1, ramp)) * 255);
  }
  // 1px feather so the cutout edge does not alias against the new backdrop.
  // toColourspace('b-w') is required: sharp otherwise promotes the single
  // channel to sRGB and hands back a 3-channel buffer.
  const softAlpha = await sharp(alpha, { raw: { width: w, height: h, channels: 1 } })
    .blur(1.1)
    .toColourspace('b-w')
    .raw()
    .toBuffer();

  const rgb = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    const o = i * ch;
    rgb[i * 3] = data[o];
    rgb[i * 3 + 1] = data[o + 1];
    rgb[i * 3 + 2] = data[o + 2];
  }

  // Two passes on purpose. sharp runs trim/resize *before* joinChannel no
  // matter how the calls are chained, which would crop the colour channels
  // away from their alpha; encoding in between pins them together first.
  // (No ensureAlpha() either: joinChannel appends the 4th channel itself.)
  const composited = await sharp(rgb, { raw: { width: w, height: h, channels: 3 } })
    .joinChannel(softAlpha, { raw: { width: w, height: h, channels: 1 } })
    .png()
    .toBuffer();

  return sharp(composited)
    .trim({ threshold: 1 })
    .resize({ width: SHOT_BOX, height: SHOT_BOX, fit: 'inside', withoutEnlargement: true })
    .png({ compressionLevel: 9 })
    .toBuffer();
};

const toHex = (r: number, g: number, b: number) =>
  `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;

/** Pull a vivid, dark-enough accent out of the hero shot for the UI overlays. */
const paletteFrom = async (input: Buffer): Promise<{ accent: string; accentDark: string }> => {
  const { data, info } = await sharp(input)
    .resize(64, 64, { fit: 'inside' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  let best = { score: -1, r: 37, g: 99, b: 235 };
  for (let i = 0; i < info.width * info.height; i++) {
    const r = data[i * 3];
    const g = data[i * 3 + 1];
    const b = data[i * 3 + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max === 0 ? 0 : (max - min) / max;
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    // Favour saturated mid-tones: pale or near-black pixels make poor accents.
    const score = sat * 1.6 + (1 - Math.abs(lum - 0.48) * 2) * 0.8;
    if (score > best.score) best = { score, r, g, b };
  }

  if (best.score < 0.45) best = { score: 1, r: 37, g: 99, b: 235 };
  return {
    accent: toHex(best.r, best.g, best.b),
    accentDark: toHex(best.r * 0.42, best.g * 0.42, best.b * 0.46),
  };
};

export const prepareImages = async (
  sources: string[],
  outDir: string,
  publicPrefix: string,
): Promise<PreparedImages> => {
  mkdirSync(outDir, { recursive: true });
  const shots: string[] = [];
  const backdrops: string[] = [];
  const cutouts: boolean[] = [];
  let paletteSource: Buffer | null = null;

  for (const [i, src] of sources.entries()) {
    let raw: Buffer;
    try {
      raw = await load(src);
    } catch (err) {
      console.warn(`  ! skipping ${basename(src)}: ${(err as Error).message}`);
      continue;
    }

    const cut = await knockout(raw).catch(() => null);
    const shotName = `shot-${i}.png`;
    const shot =
      cut ??
      (await sharp(raw)
        .resize({ width: SHOT_BOX, height: SHOT_BOX, fit: 'inside', withoutEnlargement: true })
        .png({ compressionLevel: 9 })
        .toBuffer());
    writeFileSync(`${outDir}/${shotName}`, shot);

    // Backdrop: the same shot blown up, blurred and enriched, so the frame is
    // always full-bleed and on-brand even when the product is a cutout.
    const backdropName = `backdrop-${i}.jpg`;
    const backdrop = await sharp(raw)
      .resize(1080, 1920, { fit: 'cover', position: 'attention' })
      .blur(46)
      .modulate({ saturation: 1.35, brightness: 0.82 })
      .jpeg({ quality: 82 })
      .toBuffer();
    writeFileSync(`${outDir}/${backdropName}`, backdrop);

    paletteSource ??= cut ?? raw;
    shots.push(`${publicPrefix}/${shotName}`);
    backdrops.push(`${publicPrefix}/${backdropName}`);
    cutouts.push(cut !== null);
  }

  if (!shots.length) throw new Error('No usable product images were produced.');
  const palette = await paletteFrom(paletteSource as Buffer);
  return { shots, backdrops, cutouts, ...palette };
};
