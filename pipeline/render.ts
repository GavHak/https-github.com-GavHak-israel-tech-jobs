/** Remotion bundling + MP4 rendering for every requested aspect ratio. */
import { existsSync } from 'node:fs';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import { FORMATS, type FormatId, type Storyboard } from '../src/types';

const CHROME_CANDIDATES = [
  process.env.REMOTION_BROWSER_EXECUTABLE,
  '/opt/pw-browsers/chromium_headless_shell-1194/chrome-linux/headless_shell',
  '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
].filter(Boolean) as string[];

/** Reuse a preinstalled Chromium when present instead of downloading one. */
const findBrowser = (): string | null => CHROME_CANDIDATES.find((p) => existsSync(p)) ?? null;

export interface RenderOptions {
  root: string;
  storyboard: Storyboard;
  formats: FormatId[];
  outDir: string;
  showSafeZones?: boolean;
  crf?: number;
  concurrency?: number;
  onProgress?: (format: FormatId, progress: number) => void;
}

export const renderAds = async (opts: RenderOptions): Promise<string[]> => {
  const { root, storyboard, formats, outDir } = opts;
  mkdirSync(outDir, { recursive: true });

  const browserExecutable = findBrowser();
  console.log(`  bundling Remotion project…`);
  const serveUrl = await bundle({
    entryPoint: path.join(root, 'src/index.ts'),
    publicDir: path.join(root, 'public'),
    onProgress: () => undefined,
  });

  const written: string[] = [];
  for (const format of formats) {
    const spec = FORMATS[format];
    const inputProps = { storyboard, format, showSafeZones: opts.showSafeZones ?? false };
    const composition = await selectComposition({
      serveUrl,
      id: `Ad-${spec.slug}`,
      inputProps,
      browserExecutable: browserExecutable ?? undefined,
      chromiumOptions: { gl: 'swangle' },
    });

    const outputLocation = path.join(
      outDir,
      `ad_${storyboard.product.handle}_${spec.slug}.mp4`,
    );

    let last = -1;
    await renderMedia({
      composition,
      serveUrl,
      codec: 'h264',
      // yuv420p + bt709 is what Meta's transcoder expects; without the explicit
      // colour space the JPEG frames tag as full-range and shift on playback.
      pixelFormat: 'yuv420p',
      colorSpace: 'bt709',
      crf: opts.crf ?? 20,
      audioCodec: 'aac',
      audioBitrate: '192k',
      outputLocation,
      inputProps,
      browserExecutable: browserExecutable ?? undefined,
      chromiumOptions: { gl: 'swangle' },
      concurrency: opts.concurrency,
      onProgress: ({ progress }) => {
        const pct = Math.round(progress * 100);
        if (pct !== last && pct % 5 === 0) {
          last = pct;
          opts.onProgress?.(format, progress);
        }
      },
    });

    written.push(outputLocation);
  }

  return written;
};
