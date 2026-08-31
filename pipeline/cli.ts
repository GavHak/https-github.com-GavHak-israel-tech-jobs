#!/usr/bin/env tsx
/**
 * ecommerce-video-craft
 *
 * URL / product.json / image folder  ->  storyboard  ->  Remotion  ->  MP4s
 *
 *   npm run ad -- --url https://shop.example.com/products/thing
 *   npm run ad -- --product products/demo/product.json
 *   npm run ad -- --dir ./shots --title "Thing" --price 199 --currency ILS
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderAllAudio, type Mood } from './audio';
import { prepareBreathTrack } from './breath-track';
import { installProxy } from './http';
import { prepareImages } from './assets';
import { ensureFonts } from './fonts';
import { loadBrief, type ProductBrief } from './product';
import { renderAds } from './render';
import { CURRENCY_SYMBOLS, detectLang, scrapeProduct, type ScrapedProduct, type Variant } from './scrape';
import { buildStoryboard } from '../src/storyboard';
import { FORMATS, type FormatId, type Lang, type Product } from '../src/types';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const parseArgs = (argv: string[]) => {
  const out: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const eq = a.indexOf('=');
    if (eq !== -1) {
      out[a.slice(2, eq)] = a.slice(eq + 1);
    } else if (argv[i + 1] && !argv[i + 1].startsWith('--')) {
      out[a.slice(2)] = argv[++i];
    } else {
      out[a.slice(2)] = true;
    }
  }
  return out;
};

const IMAGE_EXT = /\.(png|jpe?g|webp|avif)$/i;

const USAGE = `
ecommerce-video-craft — Facebook/Instagram direct-response video ads

Input (pick one)
  --url <store url>        Scrape a live product page (Shopify / JSON-LD / OG / SPA)
  --product <file.json>    Use a hand-written product brief
  --dir <folder>           Use a folder of product images (needs --title and --price)

Options
  --lang he|en             Ad language (default: auto-detected, else en)
  --formats feed,square,story    Aspect ratios to render (default: all three)
  --duration <seconds>     Target runtime, 12-45 (default: 24)
  --price <n>              Override the selling price
  --compare-at <n>         Override the was-price (drives the discount seal)
  --currency <ISO>         Override the currency code, e.g. ILS
  --promo <CODE>           Promo code badge in the offer scene
  --discount <percent>     Force the discount seal percentage
  --free-shipping          Show the free-shipping badge
  --shipping-line "<text>"   Exact shipping wording, used verbatim instead of
                           the generated one
  --cta "<label>"          Override the CTA button label
  --variants all|available|0,2|<id>   Which variants to advertise. With more than
                           one variant and no choice made, the pipeline lists
                           them and stops rather than picking for you
  --images 0,2,4           Pick which scraped images to use, by index
  --crop 0.5               Centre-crop source images (w[,h[,downward shift]]),
                           to cut away annotation arrows and edge text
  --callouts "a|b|c"       Annotate the product in the offer act with up to
                           three benefit labels and leader lines
  --no-cutout              Keep photo backgrounds instead of knocking them out
  --no-pills               Drop the benefit pills (for imagery that already has copy)
  --breath-file <file>     Use a real breathing recording as the bed instead of
                           the synthesised one; the animation retimes to it
  --breath-tempo <factor>  Retime the recording, pitch preserved (0.5-2.0).
                           A found recording is rarely at the pace you want.
  --mood calm|retail       Music bed; defaults to calm with --hero breathing
  --hero breathing         Play the animated breathing demonstration through the
                           first three acts, keeping the product shot for the offer
  --hook-line "<text>"     Exact copy for an act, overriding the generated line
  --solution-line "<text>"   (also --proof-line and --offer-line)
  --proof-line "<text>"
  --offer-line "<text>"
  --pain "<text>"          The problem the hook opens on
  --benefit "<text>"       The result the product delivers
  --voiceover <file>       Mix a VO track in and duck the music under it
  --out <dir>              Output directory (default: ./output)
  --safe-zones             Burn the Meta safe-zone guides in, for QA
  --crf <n>                x264 quality, lower is better (default: 20)
`;

const briefFromDir = (dir: string, args: Record<string, string | boolean>): ProductBrief => {
  const images = readdirSync(dir)
    .filter((f) => IMAGE_EXT.test(f))
    .sort()
    .map((f) => path.resolve(dir, f));
  if (!images.length) throw new Error(`No images found in ${dir}`);
  if (!args.title || !args.price) throw new Error('--dir also needs --title and --price');

  return {
    title: String(args.title),
    currency: String(args.currency ?? 'USD'),
    price: Number(args.price),
    compareAtPrice: args.compareAt ? Number(args.compareAt) : undefined,
    reviews: [],
    features: [],
    badges: [],
    freeShipping: false,
    images,
  } as ProductBrief;
};

/** Darken a #rrggbb accent for gradients and backdrops. */
const darken = (hex: string, factor = 0.42) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) =>
    Math.round(v * factor).toString(16).padStart(2, '0'),
  );
  return `#${ch.join('')}`;
};

/**
 * Accepts "all", "available", a list of indices, or a list of store variant
 * ids. Ids are matched first so a selection keeps meaning if the store
 * reorders its list.
 */
const selectVariants = (variants: Variant[], spec: string): Variant[] | null => {
  const trimmed = spec.trim().toLowerCase();
  if (trimmed === 'all') return variants;
  if (trimmed === 'available') {
    const inStock = variants.filter((v) => v.available);
    return inStock.length ? inStock : null;
  }

  const picked: Variant[] = [];
  for (const token of spec.split(',').map((t) => t.trim()).filter(Boolean)) {
    const byId = variants.find((v) => v.id === token);
    if (byId) {
      picked.push(byId);
      continue;
    }
    const i = Number(token);
    if (Number.isInteger(i) && i >= 0 && i < variants.length) picked.push(variants[i]);
  }
  return picked.length ? [...new Set(picked)] : null;
};

const printVariants = (scraped: ScrapedProduct, url: string) => {
  const label = scraped.variantLabel && scraped.variantLabel !== 'Title' ? scraped.variantLabel : 'variant';
  const symbol = CURRENCY_SYMBOLS[scraped.currency] ?? `${scraped.currency} `;
  const money = (n?: number) => (n == null ? '—' : `${symbol}${n % 1 === 0 ? n.toFixed(0) : n.toFixed(2)}`);

  console.log(`\n▸ this product has ${scraped.variants.length} variants (${label}). Nothing has been rendered.\n`);
  // Variant titles are frequently RTL, and a terminal reorders everything after
  // them on the line, so the name goes last where it cannot drag other columns.
  console.log(`   #  ${'price'.padStart(9)}  ${'was'.padStart(9)}  stock  photo  ${'id'.padEnd(16)}  ${label}`);
  scraped.variants.forEach((v, i) => {
    console.log(
      `  ${String(i).padStart(2)}  ${money(v.price).padStart(9)}  ${money(v.compareAtPrice).padStart(9)}  ` +
        `${(v.available ? 'yes' : 'no').padEnd(5)}  ${(v.imageUrl ? 'yes' : '-').padEnd(5)}  ` +
        `${v.id.padEnd(16)}  ${v.title}`,
    );
  });

  console.log(`
  Choose with --variants, then re-run:
    --variants all              every variant
    --variants available        only the ones in stock
    --variants 0,2              by the numbers above
    --variants ${scraped.variants[0].id}   by store id

  The cheapest in-stock choice sets the headline price, and each chosen
  variant's own photo leads the gallery, so --images indices refer to the
  chosen variants first.

    npm run ad -- --url '${url}' --variants <choice> ...
`);
};

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9֐-׿]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48) || 'product';

const main = async () => {
  const args = parseArgs(process.argv.slice(2));
  const proxy = installProxy();
  if (proxy) console.log(`▸ routing outbound requests through ${proxy}`);
  if (args.help || args.h || (!args.url && !args.product && !args.dir)) {
    console.log(USAGE);
    process.exit(args.help || args.h ? 0 : 1);
  }

  // ---- 1. Ingest --------------------------------------------------------
  let brief: ProductBrief;
  let sourceUrl: string | undefined;

  if (args.url) {
    sourceUrl = String(args.url);
    console.log(`▸ scraping ${sourceUrl}`);
    const scraped = await scrapeProduct(sourceUrl);
    console.log(`  found "${scraped.title}" via ${scraped.source} (${scraped.imageUrls.length} images)`);

    // A product with real choices to make is not one the pipeline should make
    // silently: list them and stop, unless the caller has already picked.
    let chosen = scraped.variants;
    if (scraped.variants.length > 1) {
      const picked = args.variants ? selectVariants(scraped.variants, String(args.variants)) : null;
      if (!picked) {
        printVariants(scraped, sourceUrl);
        return;
      }
      chosen = picked;
      console.log(
        `  variants: ${chosen.length} of ${scraped.variants.length} selected — ` +
          chosen.map((v) => v.title).join(', '),
      );
    }

    // Cheapest in-stock choice sets the headline price, and each chosen
    // variant's own shot leads the gallery so the ad can show the range.
    const priced = chosen.filter((v) => v.price != null);
    const lead = priced.filter((v) => v.available).sort((a, b) => a.price! - b.price!)[0]
      ?? priced.sort((a, b) => a.price! - b.price!)[0];
    const variantImages = chosen.map((v) => v.imageUrl).filter(Boolean) as string[];
    const images = [...new Set([...variantImages, ...scraped.imageUrls])];

    brief = {
      handle: scraped.handle,
      title: scraped.title,
      brand: scraped.brand,
      description: scraped.description,
      lang: detectLang(scraped),
      currency: scraped.currency,
      price: lead?.price ?? scraped.price ?? 0,
      compareAtPrice: lead?.compareAtPrice ?? scraped.compareAtPrice,
      rating: scraped.rating,
      reviewCount: scraped.reviewCount,
      reviews: scraped.reviews,
      features: scraped.features,
      badges: [],
      freeShipping: false,
      images,
    } as ProductBrief;
    console.log(images.map((u, i) => `    [${i}] ${u.split('/').pop()?.split('?')[0]}`).join('\n'));
  } else if (args.product) {
    brief = loadBrief(String(args.product));
    console.log(`▸ brief: ${brief.title}`);
  } else {
    brief = briefFromDir(String(args.dir), args);
    console.log(`▸ folder: ${brief.images.length} images`);
  }

  // CLI overrides win over whatever the ingest produced.
  if (args.price) brief.price = Number(args.price);
  if (args['compare-at']) brief.compareAtPrice = Number(args['compare-at']);
  if (args.currency) brief.currency = String(args.currency);
  if (args.promo) brief.promoCode = String(args.promo);
  if (args.discount) brief.promoPercent = Number(args.discount);
  if (args['free-shipping']) brief.freeShipping = true;
  if (args['shipping-line']) {
    brief.shippingLine = String(args['shipping-line']);
    brief.freeShipping = true;
  }
  if (args.cta) brief.ctaLabel = String(args.cta);
  // Storefront galleries are often mostly marketing infographics; --images
  // picks the shots worth putting on screen, by their index in the listing.
  if (args.images) {
    const picked = String(args.images)
      .split(',')
      .map((n) => Number(n.trim()))
      .filter((n) => Number.isInteger(n) && n >= 0 && n < brief.images.length)
      .map((n) => brief.images[n]);
    if (!picked.length) throw new Error(`--images matched none of the ${brief.images.length} available images`);
    brief.images = picked;
  }
  // Four is what the four-act structure can show; anything past that would be
  // silently dropped, which is worth saying out loud when variants were chosen.
  const MAX_SHOTS = 4;
  if (brief.images.length > MAX_SHOTS) {
    console.log(
      `  using the first ${MAX_SHOTS} of ${brief.images.length} images — ` +
        `pick others with --images, one per act`,
    );
    brief.images = brief.images.slice(0, MAX_SHOTS);
  }
  // Storefront images are often finished marketing graphics with copy baked
  // in; --no-pills keeps the overlays to price, offer and CTA so the frame is
  // not text over text.
  const lineFlags = ['hook', 'solution', 'proof', 'offer'] as const;
  for (const id of lineFlags) {
    const v = args[`${id}-line`];
    if (typeof v === 'string') brief.lines = { ...brief.lines, [id]: v };
  }
  if (args.pain) brief.pain = String(args.pain);
  if (args.benefit) brief.benefit = String(args.benefit);
  if (!brief.price) {
    throw new Error(
      'No price on this product. Set "price" in the brief or pass --price <n> ' +
        '(and --compare-at <n> if you want the discount seal).',
    );
  }
  const lang: Lang = (args.lang as Lang) ?? brief.lang ?? 'en';
  // Always slugify: a scraped Shopify handle can carry a trademark glyph or
  // other characters that make an awkward filename downstream.
  const handle = slugify(brief.handle ?? brief.title);

  // ---- 2. Assets --------------------------------------------------------
  console.log('▸ preparing assets');
  await ensureFonts(path.join(ROOT, 'public/fonts'));
  const assetDir = path.join(ROOT, 'public/products', handle);
  // --crop 0.5 or --crop 0.46,0.54 or --crop 0.46,0.54,0.04 (w, h, downward shift)
  const cropParts = args.crop ? String(args.crop).split(',').map(Number) : null;
  const crop =
    cropParts && cropParts.every((n) => Number.isFinite(n) && n > 0 && n <= 1)
      ? { width: cropParts[0], height: cropParts[1] ?? cropParts[0], offsetY: cropParts[2] ?? 0 }
      : undefined;

  const { shots, backdrops, cutouts, accent, accentDark } = await prepareImages(
    brief.images,
    assetDir,
    `products/${handle}`,
    crop,
    Boolean(args['no-cutout']),
  );
  console.log(`  ${shots.length} shots · accent ${brief.accent ?? accent}`);

  // ---- 3. Storyboard ----------------------------------------------------
  const currency = brief.currency.toUpperCase();
  const product: Product = {
    handle,
    title: brief.title,
    brand: brief.brand,
    tagline: brief.tagline,
    description: brief.description,
    currency,
    currencySymbol: CURRENCY_SYMBOLS[currency] ?? `${currency} `,
    price: brief.price,
    compareAtPrice: brief.compareAtPrice,
    rating: brief.rating,
    reviewCount: brief.reviewCount,
    reviews: brief.reviews,
    features: brief.features,
    badges: brief.badges,
    showFeaturePills: !args['no-pills'],
    callouts: args.callouts
      ? String(args.callouts).split('|').map((c) => c.trim()).filter(Boolean).slice(0, 3)
      : [],
    promoCode: brief.promoCode,
    promoPercent: brief.promoPercent,
    freeShipping: brief.freeShipping,
    shippingLine: brief.shippingLine,
    ctaLabel: brief.ctaLabel,
    ctaUrl: brief.ctaUrl,
    images: shots,
    backdrops,
    cutouts,
    accent: brief.accent ?? accent,
    accentDark: brief.accent ? darken(brief.accent) : accentDark,
    lang,
    sourceUrl,
  };

  let voiceover: string | undefined;
  if (args.voiceover) {
    const src = String(args.voiceover);
    mkdirSync(path.join(ROOT, 'public/audio'), { recursive: true });
    const dest = `audio/vo${path.extname(src) || '.mp3'}`;
    copyFileSync(src, path.join(ROOT, 'public', dest));
    voiceover = dest;
  }

  const hero = args.hero === 'breathing' ? ('breathing' as const) : ('product' as const);
  // A real recording replaces the synthesised bed, and its measured rhythm
  // retimes the animation so picture and sound breathe together.
  let breathTiming: { periodMs: number; phaseMs: number } | undefined;
  if (args['breath-file']) {
    if (hero !== 'breathing') throw new Error('--breath-file only applies with --hero breathing');
    const seconds = (args.duration ? Number(args.duration) : (brief.durationMs ?? 24000) / 1000) + 0.5;
    const tempo = args['breath-tempo'] ? Number(args['breath-tempo']) : undefined;
    const track = prepareBreathTrack(String(args['breath-file']), ROOT, seconds, tempo);
    if (track.periodMs) {
      breathTiming = { periodMs: track.periodMs, phaseMs: track.phaseMs };
      console.log(`  breath: ${(track.periodMs / 1000).toFixed(1)}s per cycle, from the recording`);
    } else {
      console.log('  breath: no clear rhythm found in the recording; animation keeps its own cycle');
    }
  }

  const storyboard = buildStoryboard(product, {
    hero,
    breathTiming,
    durationMs: args.duration ? Number(args.duration) * 1000 : brief.durationMs,
    voiceover,
    lines: brief.lines,
    pain: brief.pain,
    benefit: brief.benefit,
  });
  console.log(
    `▸ storyboard: ${(storyboard.durationMs / 1000).toFixed(1)}s @ ${storyboard.fps}fps · ` +
      storyboard.scenes.map((s) => `${s.id} ${(s.durationMs / 1000).toFixed(1)}s`).join(' · '),
  );

  // ---- 4. Audio ---------------------------------------------------------
  console.log('▸ rendering audio bed');
  // The animated demonstration is a calm-product pitch; an upbeat retail bed
  // under it works against the message, so it flips the default.
  const mood: Mood = args.mood === 'calm' || args.mood === 'retail' ? args.mood : hero === 'breathing' ? 'calm' : 'retail';
  console.log(`  mood: ${mood}`);
  const bed = renderAllAudio(
    path.join(ROOT, 'public/audio'),
    storyboard.durationMs / 1000 + 0.5,
    storyboard.scenes.map((s) => s.fromMs / storyboard.durationMs),
    mood,
    hero === 'breathing' && !args['breath-file'],
  );

  // The synthesised bed varies each breath, so the animation follows its actual
  // cycle boundaries rather than an average. Assigned after the fact because
  // the bed needs the storyboard's final duration to exist at all.
  if (bed) {
    storyboard.audio.breathTiming = { cycles: bed.cycles };
  }

  // ---- 5. Persist the storyboard ---------------------------------------
  const outDir = path.resolve(String(args.out ?? path.join(ROOT, 'output')));
  mkdirSync(outDir, { recursive: true });
  const json = JSON.stringify(storyboard, null, 2);
  writeFileSync(path.join(ROOT, 'public/storyboard.json'), json);
  writeFileSync(path.join(outDir, `storyboard_${handle}.json`), json);

  // ---- 6. Render --------------------------------------------------------
  const formats = String(args.formats ?? 'feed,square,story')
    .split(',')
    .map((f) => f.trim())
    .filter((f): f is FormatId => f in FORMATS);

  console.log(`▸ rendering ${formats.map((f) => FORMATS[f].slug).join(', ')}`);
  const files = await renderAds({
    root: ROOT,
    storyboard,
    formats,
    outDir,
    showSafeZones: Boolean(args['safe-zones']),
    crf: args.crf ? Number(args.crf) : undefined,
    onProgress: (format, p) =>
      process.stdout.write(`\r  ${FORMATS[format].slug}: ${Math.round(p * 100)}%   `),
  });

  console.log('\n▸ done');
  for (const f of files) console.log(`  ${path.relative(process.cwd(), f)}`);
};

main().catch((err) => {
  console.error(`\n✖ ${err instanceof Error ? err.message : err}`);
  if (existsSync(path.join(ROOT, '.debug'))) console.error(err);
  process.exit(1);
});
