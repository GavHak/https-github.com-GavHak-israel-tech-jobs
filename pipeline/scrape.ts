/**
 * Product extraction from a live store URL.
 *
 * Tries the cheapest reliable source first and stops as soon as it has enough:
 *   1. Shopify's public `<product-url>.js` endpoint
 *   2. schema.org JSON-LD `Product`
 *   3. OpenGraph / product meta tags
 *   4. Playwright render (SPA storefronts that ship an empty HTML shell)
 */
import type { Lang, Review } from '../src/types';

export interface Variant {
  /** Store's own id, so a selection survives a reorder of the list. */
  id: string;
  title: string;
  price?: number;
  compareAtPrice?: number;
  available: boolean;
  /** The variant's own shot, when the store has one. */
  imageUrl?: string;
}

export interface ScrapedProduct {
  handle: string;
  title: string;
  brand?: string;
  description?: string;
  currency: string;
  price?: number;
  compareAtPrice?: number;
  rating?: number;
  reviewCount?: number;
  reviews: Review[];
  features: string[];
  imageUrls: string[];
  /** Empty when the product has no real choices to make. */
  variants: Variant[];
  /** What the variants vary by, e.g. "Color". */
  variantLabel?: string;
  sourceUrl: string;
  source: 'shopify' | 'json-ld' | 'opengraph' | 'playwright';
}

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';

/**
 * A realistic browser header set, not just a User-Agent.
 *
 * Shopify's bot protection (and most storefront WAFs) answer 403 to a request
 * that claims to be Chrome but sends none of the headers Chrome always sends.
 * The Accept-Language is deliberately he-first so localised storefronts hand
 * back Hebrew copy and ILS pricing.
 */
const BROWSER_HEADERS: Record<string, string> = {
  'user-agent': UA,
  accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'accept-language': 'he-IL,he;q=0.9,en-US;q=0.8,en;q=0.7',
  'sec-ch-ua': '"Chromium";v="125", "Not.A/Brand";v="24"',
  'sec-ch-ua-mobile': '?0',
  'sec-ch-ua-platform': '"macOS"',
  'sec-fetch-dest': 'document',
  'sec-fetch-mode': 'navigate',
  'sec-fetch-site': 'none',
  'sec-fetch-user': '?1',
  'upgrade-insecure-requests': '1',
};

export const CURRENCY_SYMBOLS: Record<string, string> = {
  ILS: '₪',
  USD: '$',
  EUR: '€',
  GBP: '£',
  CAD: 'CA$',
  AUD: 'A$',
};

const stripHtml = (html: string) =>
  html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|li|div|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim();

/**
 * Storefront titles routinely carry stray leading glyphs - a trademark mark
 * typed before the name, a bullet, a dangling separator. Strip those without
 * touching the descriptive half of the title, which is often the better copy.
 */
const cleanTitle = (t: string) =>
  t
    .replace(/^[\s™®©•·|\-–—]+/, '')
    .replace(/[\s|\-–—]+$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

/** Short benefit bullets pulled out of a marketing description. */
const featuresFromText = (text: string): string[] =>
  text
    .split(/\n|(?<=[.!?])\s+|·|•|\|/)
    .map((s) => s.trim().replace(/^[-*–]\s*/, '').replace(/[.;,]+$/, ''))
    // Up to 64: emoji-led benefit lines ("✨ ...") routinely run past 48.
    .filter((s) => s.length >= 8 && s.length <= 64)
    // Drop lines that are only decoration once the words are taken out.
    .filter((s) => /[\p{L}\p{N}]{4,}/u.test(s))
    .slice(0, 5);

const absolutise = (url: string, base: string) => {
  try {
    return new URL(url.startsWith('//') ? `https:${url}` : url, base).toString();
  } catch {
    return null;
  }
};

const getText = async (url: string, asDocument = true): Promise<string> => {
  const headers = asDocument
    ? BROWSER_HEADERS
    : { ...BROWSER_HEADERS, accept: '*/*', 'sec-fetch-dest': 'empty', 'sec-fetch-mode': 'cors', 'sec-fetch-site': 'same-origin' };
  const res = await fetch(url, { headers, redirect: 'follow' });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  return res.text();
};

const metaContent = (html: string, keys: string[]): string | undefined => {
  for (const key of keys) {
    const re = new RegExp(
      `<meta[^>]+(?:property|name|itemprop)\\s*=\\s*["']${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["'][^>]*>`,
      'i',
    );
    const tag = html.match(re)?.[0];
    const content = tag?.match(/content\s*=\s*["']([^"']*)["']/i)?.[1];
    if (content) return content.trim();
  }
  return undefined;
};

const jsonLdBlocks = (html: string): unknown[] => {
  const out: unknown[] = [];
  const re = /<script[^>]+type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    try {
      out.push(JSON.parse(m[1].trim()));
    } catch {
      /* malformed JSON-LD is common in the wild - skip it */
    }
  }
  return out;
};

const findProductNode = (node: unknown, depth = 0): Record<string, any> | null => {
  if (!node || depth > 6) return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findProductNode(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (typeof node !== 'object') return null;
  const obj = node as Record<string, any>;
  const type = obj['@type'];
  const types = Array.isArray(type) ? type : [type];
  if (types.some((t) => typeof t === 'string' && /product/i.test(t))) return obj;
  for (const key of ['@graph', 'mainEntity', 'itemListElement', 'hasVariant']) {
    const found = findProductNode(obj[key], depth + 1);
    if (found) return found;
  }
  return null;
};

const asArray = <T,>(v: T | T[] | undefined): T[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

const handleFrom = (url: string, title: string) => {
  const slug = new URL(url).pathname.split('/').filter(Boolean).pop();
  const base = slug && slug !== 'products' ? slug : title;
  return base
    .toLowerCase()
    .replace(/\.[a-z]+$/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48) || 'product';
};

const fromShopify = async (url: string): Promise<ScrapedProduct | null> => {
  const u = new URL(url);
  if (!/\/products\//.test(u.pathname)) return null;
  const jsUrl = `${u.origin}${u.pathname.replace(/\/$/, '')}.js`;
  let data: any;
  try {
    data = JSON.parse(await getText(jsUrl, false));
  } catch {
    return null;
  }
  if (!data?.title || !Array.isArray(data.variants)) return null;

  const variant = data.variants.find((v: any) => v.available) ?? data.variants[0];
  const text = stripHtml(data.description ?? data.body_html ?? '');

  // Shopify gives a product with no options a single "Default Title" variant.
  // That is a placeholder, not a choice, so it is not reported as one.
  const raw: any[] = data.variants;
  const isPlaceholder = raw.length === 1 && raw[0]?.title === 'Default Title';
  const variants: Variant[] = isPlaceholder
    ? []
    : raw.map((v) => ({
        id: String(v.id),
        title: String(v.title ?? '').trim() || String(v.id),
        price: v.price != null ? v.price / 100 : undefined,
        compareAtPrice: v.compare_at_price ? v.compare_at_price / 100 : undefined,
        available: Boolean(v.available),
        imageUrl: v.featured_image?.src
          ? (absolutise(String(v.featured_image.src), url) ?? undefined)
          : undefined,
      }));
  return {
    handle: data.handle ?? handleFrom(url, data.title),
    title: cleanTitle(data.title),
    brand: data.vendor || undefined,
    description: text,
    // Shopify quotes money in minor units.
    currency: 'USD',
    price: variant?.price != null ? variant.price / 100 : undefined,
    compareAtPrice: variant?.compare_at_price ? variant.compare_at_price / 100 : undefined,
    reviews: [],
    features: featuresFromText(text),
    imageUrls: asArray<string>(data.images).map((i) => absolutise(i, url)).filter(Boolean) as string[],
    variants,
    variantLabel: asArray<any>(data.options)[0]?.name,
    sourceUrl: url,
    source: 'shopify',
  };
};

const fromJsonLd = (html: string, url: string): ScrapedProduct | null => {
  for (const block of jsonLdBlocks(html)) {
    const p = findProductNode(block);
    if (!p?.name) continue;

    const offer = asArray<any>(p.offers)[0] ?? {};
    const nested = asArray<any>(offer.offers)[0] ?? {};
    const priceRaw = offer.price ?? offer.lowPrice ?? nested.price;
    const rating = p.aggregateRating ?? {};
    const text = stripHtml(String(p.description ?? ''));

    const reviews: Review[] = asArray<any>(p.review)
      .map((r) => ({
        author: typeof r?.author === 'string' ? r.author : r?.author?.name ?? 'Verified buyer',
        rating: Number(r?.reviewRating?.ratingValue ?? rating.ratingValue ?? 5),
        text: stripHtml(String(r?.reviewBody ?? r?.description ?? '')).slice(0, 140),
      }))
      .filter((r) => r.text.length > 10)
      .slice(0, 3);

    return {
      handle: handleFrom(url, String(p.name)),
      title: cleanTitle(String(p.name)),
      brand: typeof p.brand === 'string' ? p.brand : p.brand?.name,
      description: text,
      currency: String(offer.priceCurrency ?? nested.priceCurrency ?? 'USD').toUpperCase(),
      price: priceRaw != null ? Number(priceRaw) : undefined,
      compareAtPrice: offer.highPrice != null ? Number(offer.highPrice) : undefined,
      rating: rating.ratingValue != null ? Number(rating.ratingValue) : undefined,
      reviewCount: rating.reviewCount ?? rating.ratingCount ? Number(rating.reviewCount ?? rating.ratingCount) : undefined,
      reviews,
      features: featuresFromText(text),
      variants: [],
      imageUrls: asArray<any>(p.image)
        .map((i) => (typeof i === 'string' ? i : i?.url))
        .filter(Boolean)
        .map((i: string) => absolutise(i, url))
        .filter(Boolean) as string[],
      sourceUrl: url,
      source: 'json-ld',
    };
  }
  return null;
};

const fromOpenGraph = (html: string, url: string): ScrapedProduct | null => {
  const title = metaContent(html, ['og:title', 'twitter:title']) ?? html.match(/<title[^>]*>([^<]+)</i)?.[1]?.trim();
  if (!title) return null;

  const description = metaContent(html, ['og:description', 'description', 'twitter:description']) ?? '';
  const price = metaContent(html, ['product:price:amount', 'og:price:amount', 'twitter:data1']);
  const currency = metaContent(html, ['product:price:currency', 'og:price:currency']) ?? 'USD';

  const images = new Set<string>();
  const re = /<meta[^>]+(?:property|name)\s*=\s*["'](?:og:image(?::secure_url)?|twitter:image)["'][^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const src = m[0].match(/content\s*=\s*["']([^"']+)["']/i)?.[1];
    const abs = src ? absolutise(src, url) : null;
    if (abs) images.add(abs);
  }

  return {
    handle: handleFrom(url, title),
    title: cleanTitle(title.replace(/\s*[|–-]\s*[^|–-]{0,40}$/, '')) || cleanTitle(title),
    brand: metaContent(html, ['og:site_name', 'product:brand']),
    description,
    currency: currency.toUpperCase(),
    price: price ? Number(String(price).replace(/[^0-9.]/g, '')) : undefined,
    reviews: [],
    features: featuresFromText(description),
    variants: [],
    imageUrls: [...images],
    sourceUrl: url,
    source: 'opengraph',
  };
};

/** Last resort: boot a real browser so client-rendered storefronts fill in. */
const fromPlaywright = async (url: string): Promise<ScrapedProduct | null> => {
  let chromium: any;
  try {
    ({ chromium } = await import('playwright-core'));
  } catch {
    return null;
  }
  const executablePath =
    process.env.CHROMIUM_PATH ?? '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
  let browser: any;
  try {
    browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] });
    const page = await browser.newPage({ userAgent: UA });
    await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 });
    const html: string = await page.content();
    const found = fromJsonLd(html, url) ?? fromOpenGraph(html, url);
    if (found) return { ...found, source: 'playwright' };
    return null;
  } catch {
    return null;
  } finally {
    await browser?.close?.();
  }
};

const merge = (base: ScrapedProduct, extra: ScrapedProduct | null): ScrapedProduct => {
  if (!extra) return base;
  return {
    ...base,
    brand: base.brand ?? extra.brand,
    description: base.description || extra.description,
    price: base.price ?? extra.price,
    compareAtPrice: base.compareAtPrice ?? extra.compareAtPrice,
    rating: base.rating ?? extra.rating,
    reviewCount: base.reviewCount ?? extra.reviewCount,
    reviews: base.reviews.length ? base.reviews : extra.reviews,
    features: base.features.length ? base.features : extra.features,
    imageUrls: base.imageUrls.length ? base.imageUrls : extra.imageUrls,
    variants: base.variants.length ? base.variants : extra.variants,
    variantLabel: base.variantLabel ?? extra.variantLabel,
    currency: base.currency === 'USD' && extra.currency !== 'USD' ? extra.currency : base.currency,
  };
};

export const scrapeProduct = async (url: string): Promise<ScrapedProduct> => {
  const shopify = await fromShopify(url).catch(() => null);

  let html = '';
  try {
    html = await getText(url);
  } catch (err) {
    if (shopify) return shopify;
    throw err;
  }

  const jsonLd = fromJsonLd(html, url);
  const og = fromOpenGraph(html, url);

  let result = shopify ?? jsonLd ?? og;
  if (result) {
    result = merge(result, jsonLd && result !== jsonLd ? jsonLd : null);
    result = merge(result, og && result !== og ? og : null);
  }

  if (!result || !result.imageUrls.length || result.price == null) {
    const rendered = await fromPlaywright(url);
    result = result ? merge(result, rendered) : rendered;
  }

  if (!result) throw new Error(`Could not extract a product from ${url}`);
  return result;
};

export const detectLang = (p: ScrapedProduct): Lang =>
  /[\u0590-\u05FF]/.test(`${p.title} ${p.description ?? ''}`) ? 'he' : 'en';
