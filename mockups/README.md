# Mockups

Not part of the ad pipeline. Design proposals produced alongside it.

## `furrybuddy-hero.html`

A replacement for the `furrybuddyil.com` home page hero, which is currently a
1620×2880 portrait JPEG with all of its copy baked into the pixels.

Open the file directly — fonts and images are inlined, so it needs no network.

What it demonstrates:

- **Copy as text, not pixels.** The headline is an `<h1>`, so it reflows from
  390px to 1440px, is readable by search engines and screen readers, and can be
  changed without a designer.
- **Images at a sane weight.** The product shot is 37KB of WebP. The current
  home page ships a 4.1MB PNG screenshot, referenced eight times; the same
  photo as WebP at 1200px wide is 163KB, 96% smaller.
- **The page breathes with the product.** The glow behind the doll runs the
  product's real cadence — 2.2s in, 3.0s out — the same constants the video ad
  uses (`src/breath.ts`). Held static under `prefers-reduced-motion`.

The store is not the client's, so this is a proposal to look at and hand over,
not something that can be deployed from here.
