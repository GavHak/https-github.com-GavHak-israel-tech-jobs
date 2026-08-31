/** Input schema for a hand-authored product brief (`product.json`). */
import { readFileSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { z } from 'zod';

export const reviewSchema = z.object({
  author: z.string(),
  rating: z.number().min(0).max(5).default(5),
  text: z.string(),
});

export const productBriefSchema = z.object({
  handle: z.string().optional(),
  title: z.string(),
  brand: z.string().optional(),
  tagline: z.string().optional(),
  description: z.string().optional(),
  lang: z.enum(['he', 'en']).optional(),
  currency: z.string().default('USD'),
  price: z.number().nonnegative(),
  compareAtPrice: z.number().nonnegative().optional(),
  rating: z.number().min(0).max(5).optional(),
  reviewCount: z.number().int().nonnegative().optional(),
  reviews: z.array(reviewSchema).default([]),
  features: z.array(z.string()).default([]),
  badges: z.array(z.string()).default([]),
  promoCode: z.string().optional(),
  promoPercent: z.number().min(1).max(95).optional(),
  freeShipping: z.boolean().default(false),
  shippingLine: z.string().optional(),
  ctaLabel: z.string().optional(),
  ctaUrl: z.string().optional(),
  /** Local paths (relative to the brief) or absolute URLs. */
  images: z.array(z.string()).default([]),
  accent: z.string().optional(),
  /** Creative direction overrides for the copywriter. */
  pain: z.string().optional(),
  benefit: z.string().optional(),
  lines: z
    .object({
      hook: z.string().optional(),
      solution: z.string().optional(),
      proof: z.string().optional(),
      offer: z.string().optional(),
    })
    .optional(),
  durationMs: z.number().int().min(12000).max(45000).optional(),
});

export type ProductBrief = z.infer<typeof productBriefSchema>;

export const loadBrief = (file: string): ProductBrief => {
  const brief = productBriefSchema.parse(JSON.parse(readFileSync(file, 'utf8')));
  const base = dirname(resolve(file));
  return {
    ...brief,
    images: brief.images.map((src) =>
      /^https?:\/\//i.test(src) || isAbsolute(src) ? src : resolve(base, src),
    ),
  };
};
