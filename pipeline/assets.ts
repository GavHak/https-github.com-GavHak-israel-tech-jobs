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
  // What matters is how much of the border is one flat colour, not the average
  // distance from it. A studio shot with annotation arrows touching the edge has
  // a mean well above any sane threshold while most of its border is still
  // exactly the backdrop; a lifestyle photo has almost none of its border on a
  // single colour, so it fails this and is left alone.
  const flat = border.filter((p) => dist(p, bg) <= 26).length / border.length;
  if (flat < 0.55) return null;

  /**
   * The fill only travels through pixels that are unambiguously the backdrop.
   * A wider tolerance eats into any subject whose own colour sits near the
   * background - pale grey fur on a peach sweep is within 70 of it - and the
   * subject comes back moth-eaten. Edge softness comes from feathering the
   * finished mask instead.
   */
  const TOL_SOLID = 40;
  const mask = new Uint8Array(w * h); // 1 = part of the connected backdrop
  const stack: number[] = [];
  const push = (x: number, y: number) => {
    const i = y * w + x;
    if (mask[i]) return;
    const o = i * ch;
    if (dist([data[o], data[o + 1], data[o + 2]], bg) > TOL_SOLID) return;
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

  // Anything the fill could not reach is foreground - including edge furniture
  // like arrow heads, which survive as islands. Keep only blobs comparable in
  // size to the biggest one, which is the product.
  const label = new Int32Array(w * h).fill(-1);
  const areas: number[] = [];
  const queue = new Int32Array(w * h);
  for (let start = 0; start < mask.length; start++) {
    if (mask[start] || label[start] !== -1) continue;
    const id = areas.length;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    label[start] = id;
    let area = 0;
    while (head < tail) {
      const i = queue[head++];
      area++;
      const x = i % w;
      const y = (i / w) | 0;
      const visit = (j: number) => {
        if (!mask[j] && label[j] === -1) {
          label[j] = id;
          queue[tail++] = j;
        }
      };
      if (x > 0) visit(i - 1);
      if (x < w - 1) visit(i + 1);
      if (y > 0) visit(i - w);
      if (y < h - 1) visit(i + w);
    }
    areas.push(area);
  }
  const biggest = areas.length ? Math.max(...areas) : 0;
  const keep = areas.map((a) => a >= biggest * 0.15);

  const alpha = Buffer.alloc(w * h);
  for (let i = 0; i < mask.length; i++) {
    alpha[i] = mask[i] ? 0 : keep[label[i]] ? 255 : 0;
  }
  // 1px feather so the cutout edge does not alias against the new backdrop.
  // toColourspace('b-w') is required: sharp otherwise promotes the single
  // channel to sRGB and hands back a 3-channel buffer.
  const softAlpha = await sharp(alpha, { raw: { width: w, height: h, channels: 1 } })
    .blur(1.6)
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

/**
 * Pull a vivid, dark-enough accent out of the hero shot for the UI overlays.
 *
 * By population, not by a single winning pixel. Scoring pixels individually and
 * taking the argmax hands the whole palette to one colour-fringe artefact from
 * the downsample - a grey koala on white returned pure green that way. Colours
 * are bucketed, the heaviest saturated bucket wins, and its members are
 * averaged, so the accent is a colour the product actually has a lot of.
 */
const paletteFrom = async (input: Buffer): Promise<{ accent: string; accentDark: string }> => {
  const { data, info } = await sharp(input)
    .resize(96, 96, { fit: 'inside' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const buckets = new Map<number, { n: number; r: number; g: number; b: number; sat: number }>();
  for (let i = 0; i < info.width * info.height; i++) {
    const o = i * 4;
    // Transparent areas of a cutout are not part of the product.
    if (data[o + 3] < 200) continue;

    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max === 0 ? 0 : (max - min) / max;
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    // Backdrop whites, shadows and near-greys make poor accents.
    if (sat < 0.18 || lum < 0.12 || lum > 0.88) continue;

    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const cur = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0, sat: 0 };
    cur.n++;
    cur.r += r;
    cur.g += g;
    cur.b += b;
    cur.sat += sat;
    buckets.set(key, cur);
  }

  // A population floor first, then the most saturated bucket above it. Ranking
  // by population alone returns the largest area, which on a plush toy is the
  // fur - correct but inert; the accent should be the colour the product leads
  // with. The floor is what keeps a downsample artefact from winning.
  const all = [...buckets.values()];
  const total = all.reduce((sum, b) => sum + b.n, 0);
  const floor = total * 0.01;
  const eligible = all.filter((b) => b.n >= floor);
  const pool = eligible.length ? eligible : all;
  const best = pool.reduce<typeof all[number] | null>(
    (top, b) => (top === null || b.sat / b.n > top.sat / top.n ? b : top),
    null,
  );

  const rgb = best
    ? [best.r / best.n, best.g / best.n, best.b / best.n]
    : [37, 99, 235]; // a neutral brand blue, when nothing in the shot qualifies

  return {
    accent: toHex(rgb[0], rgb[1], rgb[2]),
    accentDark: toHex(rgb[0] * 0.42, rgb[1] * 0.42, rgb[2] * 0.46),
  };
};

/**
 * Centre-crop as a fraction of each side. Storefront images routinely carry
 * annotation arrows and text furniture around the edges; cropping in leaves the
 * product itself, which then knocks out cleanly.
 */
export interface CropSpec {
  width: number;
  height: number;
  /** Fraction of the frame to shift the crop down, for off-centre subjects. */
  offsetY?: number;
}

const applyCrop = async (buf: Buffer, crop: CropSpec): Promise<Buffer> => {
  const { width: w = 0, height: h = 0 } = await sharp(buf).metadata();
  if (!w || !h) return buf;
  const cw = Math.round(w * crop.width);
  const chh = Math.round(h * crop.height);
  const left = Math.max(0, Math.min(w - cw, Math.round((w - cw) / 2)));
  const top = Math.max(0, Math.min(h - chh, Math.round((h - chh) / 2 + h * (crop.offsetY ?? 0))));
  return sharp(buf).extract({ left, top, width: cw, height: chh }).png().toBuffer();
};

export const prepareImages = async (
  sources: string[],
  outDir: string,
  publicPrefix: string,
  crop?: CropSpec,
  /** Skip background removal and keep each photo as shot. */
  keepBackground = false,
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
      if (crop) raw = await applyCrop(raw, crop);
    } catch (err) {
      console.warn(`  ! skipping ${basename(src)}: ${(err as Error).message}`);
      continue;
    }

    const cut = keepBackground ? null : await knockout(raw).catch(() => null);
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
