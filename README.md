# ecommerce-video-craft

Turns a product — a live store URL, a JSON brief, or just a folder of photos —
into direct-response video ads for Meta (Facebook / Instagram), rendered as MP4
at 60fps in every placement aspect ratio.

```
URL / product.json / image folder
        │
        ├─ scrape        Shopify .js → JSON-LD → OpenGraph → headless browser
        ├─ assets        background knockout · blurred backdrop · accent palette
        ├─ storyboard    4-act direct-response script + kinetic caption timings
        ├─ audio         music bed, transition SFX, sidechain duck windows
        └─ render        Remotion → h264/AAC MP4, 4:5 · 1:1 · 9:16
```

Why it is the way it is — every decision, and every bug with its root cause —
is in [`docs/PROJECT_HISTORY.md`](docs/PROJECT_HISTORY.md). Environment
gotchas and the command that builds the current deliverable are in
[`CLAUDE.md`](CLAUDE.md).

## Quick start

```bash
npm install
npm run ad -- --product products/demo/product.json --lang he --duration 20 --formats feed
```

Output lands in `./output/` as `ad_<handle>_<ratio>.mp4`, alongside the
`storyboard_<handle>.json` that produced it.

## Inputs

Pick one:

| Flag | What it does |
| --- | --- |
| `--url <store url>` | Scrapes a live product page |
| `--product <file.json>` | Uses a hand-written brief (see `products/template/product.json`) |
| `--dir <folder>` | Uses a folder of images; also needs `--title` and `--price` |

### Scraping

`--url` tries four extractors and merges whatever each one finds, cheapest first:

1. **Shopify** — `<product-url>.js`, which returns title, variants, prices in
   minor units, and the full image list.
2. **JSON-LD** — any `schema.org/Product` node, including `aggregateRating`
   and embedded `review` entries.
3. **OpenGraph** — `og:title`, `og:image`, `product:price:amount`.
4. **Headless browser** — a real Chromium via `playwright-core`, for
   storefronts that ship an empty HTML shell and render client-side.

Requests go out with a full browser header set, not a lone User-Agent —
Shopify's bot protection answers 403 to anything that claims to be Chrome but
sends none of the headers Chrome always sends. Outbound traffic also honours
`HTTP_PROXY` / `HTTPS_PROXY` / `no_proxy`, which Node's global `fetch` ignores
by default; behind a proxy those requests otherwise fail with a 403 from the
proxy that reads like the store blocking you.

### Variants

A product with real choices to make is not one the pipeline should make for
you. When a scraped product has more than one variant and `--variants` was not
given, it prints the list — price, was-price, stock, whether the variant has
its own photo, and the store's id — and **stops without rendering**.

```
--variants all              every variant
--variants available        only the ones in stock
--variants 0,2              by the numbers in the printed list
--variants 43759978610741   by store id
```

Ids are matched before indices, so a selection keeps its meaning if the store
reorders its list. The cheapest in-stock choice sets the headline price, and
each chosen variant's own photo leads the gallery, so `--images` indices refer
to the chosen variants first. Shopify's placeholder `Default Title` variant is
not reported as a choice, because it isn't one.

Scraped galleries are frequently more marketing graphic than product shot. The
CLI prints the gallery with an index per image so you can pick with `--images`,
and `--no-pills` drops the benefit overlays for imagery that already carries
its own copy.

Language is auto-detected from the scraped text (Hebrew if it contains Hebrew
characters), and `--lang` overrides it.

## Options

```
--lang he|en             Ad language (RTL layout and Hebrew copy when `he`)
--formats feed,square,story    4:5, 1:1, 9:16 — default is all three
--duration <seconds>     12-45, default 24
--price <n>              Override the selling price
--compare-at <n>         Override the was-price (drives the discount seal)
--currency <ISO>         e.g. ILS, USD, EUR
--promo <CODE>           Promo code badge in the offer scene
--discount <percent>     Force the discount seal percentage
--free-shipping          Show the free-shipping badge
--cta "<label>"          Override the CTA button label
--pain "<text>"          The problem the hook opens on
--benefit "<text>"       The result the product delivers
--images 0,2,4           Pick which scraped images to use, by index
--no-pills               Drop the benefit pills (imagery that already has copy)
--voiceover <file>       Mix in a VO track; the music ducks under it
--out <dir>              Output directory, default ./output
--safe-zones             Burn the Meta safe-zone guides in, for QA
--crf <n>                x264 quality, lower is better, default 20
```

## Running it against your own store

Scrape the live page — this is the whole job when the store is reachable:

```bash
npm run ad -- \
  --url 'https://furrybuddyil.com/products/furrbuddy%E2%84%A2-the-relief-doll' \
  --lang he --duration 20 --formats feed --free-shipping
```

No network to the store? Drop the product photos in a folder and pass the
numbers directly — no brief file needed:

```bash
npm run ad -- --dir ./photos \
  --title "בובת קואלה נושמת" --price 149 --compare-at 199 --currency ILS \
  --lang he --duration 20 --formats feed --free-shipping --promo KOALA
```

For full control over copy, reviews and badges, write a brief instead — copy
`products/template/product.json` and pass it with `--product`.

## The creative formula

Four acts, sized as a fraction of the total runtime, following Meta's
direct-response structure:

| Act | Share | Job |
| --- | --- | --- |
| Hook | 13% | Stop the scroll — pain-point line, hard punch-in, accent wipe |
| Solution | 30% | Name the product, ladder up the benefit pills |
| Proof | 36% | Star rating, review count, one real review card |
| Offer | 21% | Discount seal, was/now price, promo code, shipping, CTA |

Copy is generated per language from the brief (`pain`, `benefit`, `features`,
`reviews`), and any act's line can be overridden verbatim via `lines` in the
brief.

Nothing is invented on the product's behalf: with no rating the star row is
omitted rather than defaulted to five, and with no rating, review count or
reviews at all the proof act shrinks to 20% and hands its time to the product
and the offer, so the ad never holds an empty frame.

## The animated demonstration

Some products are hard to sell with a still: what matters is what they *do*.
`--hero breathing` replaces the product stage through the first three acts with
a drawn scene — a child holding the doll while its belly breathes — and keeps
the real product shot for the offer, where the buyer needs to see the thing
they are paying for.

Everything visible in the scene is driven by a single `breath` value in [0,1]:
the glow's opacity and radius, the belly's scale, the light it throws on the
child's face, the child's shoulders, and the guide rings. If those drift apart
the effect reads as animation rather than breathing. The cycle is 2.2s in and
3.0s out, eased at both turns, and runs off absolute time so it does not
restart at each cut.

When the animation is in play the mix also carries an ambient sleeping breath,
synthesised from the same cycle constants the picture runs on
(`src/breath.ts`) — band-passed noise, quieter and brighter on the inhale,
longer and darker on the exhale. Breath you hear that does not match breath you
see reads as a sound effect looking for a picture, so the two share their
numbers rather than each keeping their own.

The synthesis runs noise through three airway formants - a low chest
resonance, a mid, and the airflow hiss - mixed differently for the inhale
(brighter, shorter) and the exhale (darker, longer, after a beat of silence).
Every cycle varies in length, loudness and brightness, because a breath that
repeats identically is the clearest tell that nobody is breathing. The bed
hands its cycle boundaries back to the storyboard so the animation follows the
same irregular rhythm rather than an average of it.

`--breath-file <recording>` swaps that synthesis for a real recording. The
track is looped to length a whole number of breaths at a time and crossfaded,
so the rhythm carries over the seam; its cycle is then measured by
autocorrelating the amplitude envelope, and the animation retimes itself to
that period and phase. A doll visibly out of step with the breath you can hear
is worse than no breath at all, so when no clear rhythm is found the pipeline
says so and leaves the animation on its own cycle rather than locking to a
number that means nothing.

`--hero breathing` also flips the music bed to `calm` — a slow pad and a sparse
music-box figure with no drums. Override either way with `--mood`.

Iterate on the animation on its own with the `Breathing` composition in
`npm run studio`.

## Annotating the product

`--callouts "a|b|c"` turns the offer act into a diagram: up to three benefit
labels with curved leader lines and a dot on the part each one describes,
drawing themselves on in turn so the eye is led to the product rather than to
the text. The product shot shrinks and rises to leave room.

Two levers usually go with it, because storefront photos are rarely clean:

- `--crop 0.35,0.46,0.015` centre-crops each source image (width, height, and a
  downward shift, all fractions) to cut away annotation arrows and edge text.
- `--no-cutout` keeps the photo background instead of knocking it out, which is
  what you want once the crop has left you a clean product on a flat sweep.

## Timing follows the copy

Act durations start from the formula's weights and are then blended with how
much copy each act has to deliver, so hand-written lines get the room they
need — a two-question hook is not going to fit in 13% of the runtime, and
giving it less just means captions get dropped. Each act stays within 10-45% of
the total.

Set the copy per act with `--hook-line`, `--solution-line`, `--proof-line` and
`--offer-line`.

## Safe zones

Every scene lays its content out inside per-placement insets, so nothing
critical falls under Meta's UI:

| Placement | Top | Bottom |
| --- | --- | --- |
| Feed 4:5 / 1:1 | 6% | 9-10% |
| Stories / Reels 9:16 | 14% | 20% |

Render with `--safe-zones` to burn the guides in and check by eye.

## Assets

Product images are fetched (or read from disk) and then:

- **Background knockout** — a flood fill from the frame border with a soft
  alpha ramp, so studio-white catalogue shots become transparent cutouts and
  their drop shadows fade out instead of surviving as grey blobs. A photo with
  a busy border is detected and left alone; it is then framed as a photo card
  in the composition rather than floated.
- **Backdrop** — the same shot blown up, blurred and enriched, so every frame
  is full-bleed and on-brand.
- **Accent palette** — the most saturated mid-tone in the hero shot drives the
  CTA, gradients and glows.

## Audio

No licensed music files and no system ffmpeg. `pipeline/audio.ts` synthesises
the bed from PCM maths — a I-V-vi-IV progression with a pad, plucked eighths,
kick and hats, with energy stepping up act by act — plus whoosh / pop / impact
transition hits. Everything is normalised and soft-clipped, so nothing peaks.

The bed ducks under every caption run with a 150ms attack and 260ms release,
which is also what carries a `--voiceover` track when one is supplied.

## Typography

Heebo, self-hosted into `public/fonts/` on first run. The full TTF per weight
is fetched deliberately rather than Google's woff2 subsets, because a subset
drops either the Hebrew or the Latin half of a bilingual campaign. Faces are
held with `delayRender` so no frame is captured in a fallback face.

## Editing by hand

```bash
npm run studio
```

opens Remotion Studio against `public/storyboard.json` — the last storyboard
the CLI generated — with all three compositions live.

## Requirements

- Node >= 18
- A Chromium for rendering. A preinstalled one is used when present
  (`REMOTION_BROWSER_EXECUTABLE`, or a Playwright browser); otherwise Remotion
  downloads its own.
- ffmpeg is **not** required — Remotion bundles its own.

Rendering a 20s 60fps ad at 1080x1350 takes roughly 9 minutes on a 4-core
container.
