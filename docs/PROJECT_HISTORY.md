# Project history and decision record

Written so a session with no memory of the work can pick it up. `README.md`
says what the pipeline does; `CLAUDE.md` says how to run it here. This document
says **why it is the way it is** — including the things that were tried and
abandoned, which is the part that is expensive to rediscover.

Everything below is drawn from the repository and from what the store actually
returned. Where a number appears, it was measured.

---

## 1. Origin

The repository was empty. So was `GavHak/video`, which the opening message
linked. The brief was the `ecommerce-video-craft` skill: take a product and
produce Meta direct-response video ads.

No product was supplied at first. Rather than block, the pipeline was built
end-to-end against a **fictional demo product** — "AQUAVIA", an insulated
bottle whose studio shots are drawn as vectors by `pipeline/demo-assets.ts`.
That choice was deliberate on two counts: the repository carries no
third-party imagery, and the background-knockout path gets exercised on every
demo run. The demo's reviews and ratings are invented, which is fine for a
pipeline proof and is why the demo renders must never ship as real ads.

Then the real work arrived, in this order:

| # | Client asked for | What actually happened |
|---|---|---|
| 1 | Ad for an AliExpress URL | Domain blocked by the environment's egress policy |
| 2 | Ad for `furrybuddyil.com` | Also blocked |
| 3 | (client opened network access) | Three separate failures before a single byte of product data arrived — §5.1 |
| 4 | An animated child hugging the doll, doll visibly breathing | `BreathingScene`, `--hero breathing` |
| 5 | Breath sounds, an annotated final frame, new hook copy | breath bed, `BenefitCallouts`, per-act copy flags |
| 6 | Soften an unverifiable claim | copy change only |
| 7 | Replace synthetic breathing with real | Could not — every audio library is blocked. Built `--breath-file` for when a recording exists, and attacked what made the synthesis sound fake |

## 2. The product

Scraped live on 2026-08-30 from
`furrybuddyil.com/products/furrbuddy™-the-relief-doll` (Shopify).

| Field | Value | Source |
|---|---|---|
| Title | FurryBuddy - בובה נושמת קואלה | Shopify `.js` |
| Price | ₪179.90 | Shopify `.js` |
| Was | ₪359.90 → **50% off** | Shopify `.js` |
| Free shipping | yes | `משלוח חינם עד הבית` found in the page HTML |
| Rating / reviews | **none** | no review widget on the page — checked for judge.me, loox, stamped, yotpo, okendo and `aggregateRating` |
| Gallery | 5 images, **all Hebrew marketing infographics** | see below |

The gallery is the single fact that shaped most of the creative decisions.
There is no clean product photograph anywhere on the page:

```
[0] koala on a podium, annotation arrows + text   <- least bad; the ad crops this
[1] "VS" comparison table                         <- unusable
[2] bold headline + arrows
[3] screenshot of a customer review               <- unusable
[4] koala with night-light insets
```

The client later clarified that the store is **not theirs** and that only the
doll itself was to be taken from it — which retroactively justified ignoring
the store's design entirely.

A reference video was also supplied: a raw warehouse clip, a hand pressing the
doll's belly, an amber spiral lighting up and pulsing. Unusable as footage,
but it is what established what the product actually *does*, and the animation
is modelled on it.

## 3. Architecture

```
URL / product.json / image folder
   │
   ├─ pipeline/http.ts        proxy-aware fetch  (install FIRST, §5.1)
   ├─ pipeline/scrape.ts      Shopify .js → JSON-LD → OpenGraph → Playwright
   ├─ pipeline/assets.ts      crop → knockout → backdrop → accent palette
   ├─ pipeline/fonts.ts       self-host Heebo
   ├─ src/storyboard.ts       four acts, weights, caption timing
   ├─ pipeline/audio.ts       music bed, SFX, synthesised breath
   ├─ pipeline/breath-track.ts  a real breathing recording, analysed
   └─ pipeline/render.ts      Remotion → h264/AAC MP4
```

The storyboard is the contract. `pipeline/` produces one; `src/` renders it and
knows nothing about scraping. A storyboard is written to `public/storyboard.json`
and to `output/`, so any render is reproducible and inspectable, and
`npm run studio` opens the last one.

### The four acts

Meta direct-response structure, weights as a fraction of runtime:

| Act | Base | Without social proof | Job |
|---|---|---|---|
| Hook | 13% | 13% | Stop the scroll |
| Solution | 30% | 42% | Name the product |
| Proof | 36% | 20% | Rating, reviews, one review card |
| Offer | 21% | 25% | Discount, price, code, shipping, CTA |

Those are a starting point, not the answer — see §4.4.

### Scene visuals

Each scene declares `visual: 'product' | 'breathing'`. `SceneBackdrop` makes the
choice once for all four acts. `--hero breathing` puts the animation behind the
first three and keeps the real product shot for the offer, because at the point
of sale the buyer should see the thing they are paying for.

## 4. Decisions, and why

### 4.1 Synthesised audio instead of licensed music

`pipeline/audio.ts` writes WAV straight from PCM maths. No licensed files, no
system ffmpeg, nothing to attribute. Two moods: `retail` (124bpm, pad, plucks,
kick, hats, energy stepping up per act) and `calm` (66bpm, slow pad, sparse
music-box, no drums).

`--hero breathing` flips the default to `calm`. An upbeat retail track under a
sleep-and-anxiety product actively argues against the pitch; that is a
creative error the pipeline should not make by default.

### 4.2 Heebo, self-hosted, full TTF

One family for both languages, so a Hebrew and an English cut of the same
campaign look like one campaign. Fetched to `public/fonts/` on first run and
held with `delayRender` until `document.fonts` resolves, so no frame is ever
captured in a fallback face.

The endpoint is asked with a **bare `Mozilla/5.0`** on purpose. A modern UA
gets woff2 *subsets* split by script — taking the first one per weight would
have silently shipped a font containing either the Hebrew or the Latin half,
never both. A bare UA returns one complete TTF per weight. The fetch asserts
the magic bytes and a minimum size so a subset or an HTML error page cannot
slip through.

### 4.3 The animation

`src/components/BreathingScene.tsx`: a child holding the koala at night,
drawn in SVG. No video-generation model is available here, and the client
explicitly accepted animation ("אפילו ילד באנימציה").

**The load-bearing rule: everything is driven by one `breath` value in [0,1]**
— the glow's opacity and radius, the belly's scale, the light thrown on the
child's face and cheeks, the shoulders, the guide rings. Anything left off that
value reads as animation rather than breathing. The curve eases at both turns
and is computed from absolute time, so it does not restart at every cut.

Layout notes that were arrived at by rendering stills and looking at them:
the figure is lifted 130px to clear the copy in the lower third; the bottom
scrim drops from ~0.85 to ~0.52 over the animation, because at full strength it
dimmed the exact glow the ad is selling; the moon sits top-left to clear the
brand chip.

### 4.4 Act timing follows the copy

Hand-written copy is never balanced the way the default weights assume. The
client's hook is two questions; at 13% of the runtime its captions would have
been dropped by the pacing floor. Act weights are now blended half-and-half
with each act's copy length and clamped to 10–45%. The client's copy at 26s
yields 5.0 / 9.9 / 5.3 / 5.8 seconds.

### 4.5 Captions

Clause boundaries first, then subdivide only clauses longer than four words. A
caption that cuts a phrase in half reads as broken, and in Hebrew the fragment
also flips direction on screen — an early cut produced `קור 24` from
"24 שעות קור".

No chunk is ever shown for less than 620ms. Weighting hold time by length means
a short chunk can fall under that even when the average is fine, so chunks are
dropped from the tail until every one clears the floor. Lone separators
(`-`, `|`) never become captions of their own.

### 4.6 Honest degradation

- No rating → **no star row**. Defaulting to five stars for a product with no
  rating is fabricated social proof.
- No rating, count or reviews → the proof act shrinks to 20% and hands its time
  to the product and the offer, instead of holding a near-empty frame for a
  third of the ad.
- `--breath-file` with no detectable rhythm → says so and leaves the animation
  on its own cycle, rather than locking to a meaningless number.

### 4.7 Variants stop the pipeline

Asked for by the client: when a product has variants, show them and let the
client decide. So a scraped product with more than one variant and no
`--variants` prints the table and exits without rendering.

That is a deliberate break from the pipeline being non-interactive. The
alternative — quietly advertising whichever variant Shopify happens to list
first — is a decision about what is being sold, and that is the client's.
Automation keeps working by passing `--variants all`.

`Default Title` is Shopify's placeholder for a product with no options and is
filtered out, otherwise every simple product would trip the gate. The relief
doll itself has exactly one such variant; the store's `furrybuddy-breathing-doll`
has nine real ones (koala, rabbit, elephant, sloth, bunny, stitch, hello kitty,
otter, pink stitch), which is what this was tested against.

Only four images can reach the screen — one per act — so when a selection
produces more, the count is reported rather than silently truncated.

### 4.8 Explicit flags over cleverness

`--images`, `--crop`, `--no-cutout`, `--no-pills`, `--callouts` all exist
because the store's imagery is marketing graphics. An attempt to *detect* this
automatically failed — see §5.5 — and the flags are the honest replacement.

## 5. Bugs, and their root causes

The interesting half of the history. Each of these produced output that looked
plausible until it was examined.

### 5.1 Three failures stood between "network opened" and any product data

The client opened outbound access, and the scrape still returned 403. In order:

1. **Node's global `fetch` ignores `HTTP_PROXY`/`HTTPS_PROXY`.** curl worked;
   Node did not. The 403 came from the egress proxy — `Host not in allowlist` —
   and read exactly like the store blocking a bot. Fixed with undici's
   `EnvHttpProxyAgent` in `pipeline/http.ts`.
2. **Shopify 403s a bare User-Agent.** A request claiming to be Chrome while
   sending none of the headers Chrome always sends is refused. Fixed with a
   full header set.
3. **Image CDNs reject bare-UA hotlinking** the same way. Same fix.

Diagnosis only became possible after printing the *response body* of the 403
instead of its status.

### 5.2 sharp applies operations in pipeline order, not call order

Three separate corruptions in the knockout, all from the same library
misunderstanding:

- `ensureAlpha()` before `joinChannel()` yields a **5-channel** buffer that
  decodes as garbage. `joinChannel` appends the alpha itself.
- `blur()` on a 1-channel raw buffer returns **3 channels** — sharp promotes it
  to sRGB. Needs `.toColourspace('b-w')`.
- `trim()` and `resize()` run **before** `joinChannel` no matter how the calls
  are chained, which cropped the colour channels away from their alpha. Fixed
  by encoding to PNG in between, pinning them together first.

Symptom in every case: a bottle rendered as coloured static, or a silhouette
offset from its own photograph.

### 5.3 The knockout's uniformity guard used the mean

It rejected a background if the *mean* distance of border samples from the
median colour exceeded a threshold. A studio photo with a few white annotation
arrows touching the frame edge scored 30.5 against a limit of 26 — rejected,
despite half its border being *exactly* the backdrop colour.

The 75th percentile was tried next and also failed: 35% of that border is
arrows. What works is asking **what fraction of the border sits on one flat
colour** (≥55%). A lifestyle photo still fails it.

### 5.4 The knockout's fill tolerance ate the subject

The fill propagated through anything within 118 of the background, with a soft
alpha ramp between 40 and 118 intended to fade cast shadows. Pale grey fur on a
peach sweep is about 66 away — inside the ramp. The doll came back moth-eaten
and semi-transparent.

The fill now travels only through unambiguous background (≤40) and edge
softness comes from feathering the finished mask. Foreground islands smaller
than 15% of the largest blob are dropped, which removes arrow heads and similar
edge furniture.

### 5.5 A detection heuristic built on an invalid signal

To stop overlaying benefit pills on imagery that already had text, the code
keyed off "did the background knockout succeed" — reasoning that a clean
product shot knocks out and a marketing graphic does not.

It is not a valid signal. The store's graphics sit on a **flat peach
background**, so the knockout succeeds and returns a cutout that still contains
every word of their copy. Reverted, and replaced with `--no-pills`.

There is no reliable way to detect baked-in text here without OCR, which is not
available. A busyness metric (mean gradient magnitude) was measured on the
gallery and correctly demoted the review screenshot, but ranked the comparison
table *second best* — so it was not shipped. Shipping a heuristic that is
visibly wrong on the case at hand is worse than an explicit flag.

### 5.6 Breath jitter that did not jitter

Cycle lengths were meant to vary ±15%; measured spread was 2.5%. Cause: taking
every third draw from a plain LCG (the other two feed gain and brightness)
clusters badly — precisely the regularity the jitter exists to remove. Replaced
with mulberry32; cycles now span 4.73–5.88s.

### 5.7 Sound and picture drifting apart

The moment the breath bed became irregular, the animation was still on a fixed
5.2s cycle — they would have separated within two breaths, which is worse than
no breath sound at all. The bed now returns its actual cycle boundaries, the
storyboard carries them, and `breathAt()` accepts either an explicit boundary
list or a period/phase pair. Verified by rendering the computed peak and trough
of a 5.88s cycle and confirming the belly is expanded and contracted in the
right frames.

### 5.8 Smaller ones

- A trademark glyph in a scraped Shopify handle reached the output filename.
  Handles now always go through the slugifier.
- Google Fonts subsetting — §4.2.
- Feature extraction capped bullets at 48 characters, which dropped every
  emoji-led line the store writes. Raised to 64.
- Background renders launched with `nohup … &` are killed when the shell exits;
  the harness's own background mechanism must be used.

## 6. State as of the last commit

**Delivered**: `output/ad_furrbuddy-the-relief-doll_4x5.mp4` — 26.05s,
1080x1350, 60fps, h264 + AAC 48kHz, mix peaking at −7.4 dBFS with no clipped
samples. Animation for the first three acts, annotated real product photo for
the offer, live pricing from the store.

Also `output/ad_aquavia-750_{4x5,1x1,9x16}.mp4` — the fictional demo. **Do not
ship these**; the reviews and ratings in them are invented.

## 7. Open items

1. **A real breathing recording.** `--breath-file` is built and verified
   end-to-end (a file with a known 5.2s cycle was measured at 5200ms), but no
   audio library is reachable from this environment and none exists on npm.
   Needs either a recording from the client — 30 seconds on a phone is enough —
   or `cdn.pixabay.com` added to the allowlist. Until then the bed is
   synthesised, and the client has been told so plainly.
2. **Only 4:5 is rendered for FurryBuddy.** 1:1 and 9:16 are one flag away
   (`--formats feed,square,story`) and about 12 minutes each.
3. **The offer frame's photo is a crop of a store image**, so its resolution is
   limited. A supplied product photo would sharpen it considerably.
4. **"אלפי הורים כבר גילו את זה"** is the client's claim, softened at their
   instruction from "עשרות אלפי ילדים" after it was flagged as unverifiable.
   Nothing in the store substantiates either number. Meta can reject
   unsubstantiated numeric claims.
5. **`GavHak/video`** — the repository linked in the opening message — is still
   empty and was never used. All work lives here.

## 8. Things deliberately not done

- **No PR was opened.** Nothing in the brief asked for one.
- **No ad was generated for a third-party brand.** The AliExpress product was
  never reachable, and once the FurryBuddy store turned out not to belong to
  the client, only the doll itself was used.
- **No product facts were invented.** Where the store is silent — ratings,
  review text, review counts — the ad says nothing rather than something.
