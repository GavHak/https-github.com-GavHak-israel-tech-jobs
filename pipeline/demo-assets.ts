#!/usr/bin/env tsx
/**
 * Renders the bundled demo product's studio shots.
 *
 * The shots are drawn as vectors on a studio-white sweep rather than shipped as
 * binaries, so the repo stays free of third-party imagery and the background
 * knockout in `assets.ts` gets exercised on every demo run.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../products/demo/images');
const S = 1400;

const body = (id: string, top: string, mid: string, bottom: string) => `
  <linearGradient id="body-${id}" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0%" stop-color="${bottom}"/>
    <stop offset="26%" stop-color="${mid}"/>
    <stop offset="52%" stop-color="${top}"/>
    <stop offset="78%" stop-color="${mid}"/>
    <stop offset="100%" stop-color="${bottom}"/>
  </linearGradient>`;

interface BottleOpts {
  id: string;
  top: string;
  mid: string;
  bottom: string;
  rotate?: number;
  scale?: number;
  x?: number;
  y?: number;
  label?: string;
}

const bottle = ({ id, top, mid, bottom, rotate = 0, scale = 1, x = 0, y = 0, label = 'AQUAVIA' }: BottleOpts) => `
  <g transform="translate(${S / 2 + x} ${S / 2 + y}) rotate(${rotate}) scale(${scale}) translate(${-S / 2} ${-S / 2})">
    <rect x="${S / 2 - 92}" y="196" width="184" height="118" rx="54" fill="#20303c"/>
    <rect x="${S / 2 - 92}" y="196" width="184" height="118" rx="54" fill="url(#cap-${id})"/>
    ${Array.from({ length: 9 }, (_, i) => `<rect x="${S / 2 - 74 + i * 18}" y="214" width="5" height="82" rx="2.5" fill="#0e1a22" opacity="0.35"/>`).join('')}
    <rect x="${S / 2 - 108}" y="300" width="216" height="34" rx="16" fill="#16242e"/>
    <rect x="${S / 2 - 176}" y="322" width="352" height="820" rx="128" fill="url(#body-${id})"/>
    <rect x="${S / 2 - 176}" y="322" width="352" height="820" rx="128" fill="url(#shade)"/>
    <rect x="${S / 2 - 126}" y="368" width="46" height="700" rx="23" fill="#ffffff" opacity="0.30"/>
    <rect x="${S / 2 + 92}" y="392" width="20" height="640" rx="10" fill="#ffffff" opacity="0.13"/>
    <text x="${S / 2}" y="770" text-anchor="middle" font-family="DejaVu Sans, sans-serif"
          font-size="46" font-weight="700" letter-spacing="10" fill="#ffffff" opacity="0.9">${label}</text>
    <text x="${S / 2}" y="826" text-anchor="middle" font-family="DejaVu Sans, sans-serif"
          font-size="26" letter-spacing="6" fill="#ffffff" opacity="0.6">750 ML</text>
  </g>`;

const scene = (inner: string, defs = '') => `
<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">
  <defs>
    <linearGradient id="sweep" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="72%" stop-color="#ffffff"/>
      <stop offset="100%" stop-color="#f4f5f7"/>
    </linearGradient>
    <linearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.16"/>
      <stop offset="55%" stop-color="#000000" stop-opacity="0"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.22"/>
    </linearGradient>
    <linearGradient id="cap-a" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#16242e"/><stop offset="50%" stop-color="#3a5163"/><stop offset="100%" stop-color="#16242e"/>
    </linearGradient>
    <linearGradient id="cap-b" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#2a1c2e"/><stop offset="50%" stop-color="#5c4260"/><stop offset="100%" stop-color="#2a1c2e"/>
    </linearGradient>
    ${body('a', '#3fd6c8', '#17a6a0', '#0b6d72')}
    ${body('b', '#ff8f6b', '#e2543f', '#8c2a26')}
    ${defs}
  </defs>
  <rect width="${S}" height="${S}" fill="url(#sweep)"/>
  ${inner}
</svg>`;

const SHOTS: Record<string, string> = {
  // 1. Straight-on hero
  '01-hero.png': scene(bottle({ id: 'a', top: '#3fd6c8', mid: '#17a6a0', bottom: '#0b6d72' })),

  // 2. Three-quarter turn
  '02-angle.png': scene(
    bottle({ id: 'a', top: '#3fd6c8', mid: '#17a6a0', bottom: '#0b6d72', rotate: -11, scale: 0.96, x: 20 }),
  ),

  // 3. Cap detail, cropped in
  '03-detail.png': scene(
    bottle({ id: 'a', top: '#3fd6c8', mid: '#17a6a0', bottom: '#0b6d72', scale: 1.45, y: 330 }),
  ),

  // 4. Colourway pair
  '04-duo.png': scene(
    bottle({ id: 'b', top: '#ff8f6b', mid: '#e2543f', bottom: '#8c2a26', scale: 0.74, x: -215, rotate: -6 }) +
      bottle({ id: 'a', top: '#3fd6c8', mid: '#17a6a0', bottom: '#0b6d72', scale: 0.8, x: 175, rotate: 5 }),
  ),
};

const run = async () => {
  mkdirSync(OUT, { recursive: true });
  for (const [name, svg] of Object.entries(SHOTS)) {
    const png = await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
    writeFileSync(path.join(OUT, name), png);
    console.log(`  ${name}`);
  }
};

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
