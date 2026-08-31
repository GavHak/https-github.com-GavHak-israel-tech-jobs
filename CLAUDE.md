# CLAUDE.md

Operational context for this repository. For how the pipeline works, read
`README.md`. For why it is the way it is — every decision, every bug and its
root cause — read `docs/PROJECT_HISTORY.md` before changing anything
non-obvious.

## What this repo is

`ecommerce-video-craft`: a pipeline that turns a product — a live store URL, a
JSON brief, or a folder of photos — into direct-response video ads for Meta,
rendered as MP4 at 60fps in 4:5, 1:1 and 9:16.

It was built for one real client product, the **FurryBuddy breathing koala**
(`furrybuddyil.com`, Shopify, Hebrew, ILS), and everything in it that looks
over-engineered was forced by that product's actual data.

## The command that produces the current deliverable

```bash
npm install
export REMOTION_BROWSER_EXECUTABLE=/opt/pw-browsers/chromium_headless_shell-1194/chrome-linux/headless_shell

npm run ad -- \
  --url 'https://furrybuddyil.com/products/furrbuddy%E2%84%A2-the-relief-doll?variant=43719962820661&country=IL&currency=ILS' \
  --lang he --duration 26 --free-shipping --hero breathing \
  --images 0 --crop 0.35,0.46,0.015 --no-cutout --no-pills \
  --hook-line "הילד לא מצליח להירדם? ורוצה אתכם לידו כל הלילה?" \
  --solution-line "מעכשיו יש פתרון. הבובה נושמת, והילד נרדם מהר יותר וישן טוב יותר." \
  --proof-line "אלפי הורים כבר גילו את זה. עכשיו תורכם." \
  --offer-line "50% הנחה היום. משלוח חינם. קנו עכשיו." \
  --callouts "פרווה רכה לחיבוק|צלילי דופק מרגיעים|אור נשימה מנחה" \
  --formats feed
```

Every one of those flags exists for a reason recorded in the history document.
`products/furrybuddy/product.json` holds the same content as a brief, for when
the store is unreachable.

## Environment gotchas

These cost hours the first time. None of them are obvious from an error message.

- **Node's `fetch` ignores `HTTP_PROXY`/`HTTPS_PROXY`.** Behind an egress proxy
  every request fails with a 403 *from the proxy* that reads exactly like the
  store blocking you. `pipeline/http.ts` installs undici's env dispatcher; the
  CLI calls it first thing. Any new outbound call must go through global
  `fetch` after that, or it will silently bypass the proxy.
- **Storefronts 403 a bare User-Agent.** Requests carry a full browser header
  set (`BROWSER_HEADERS` in `pipeline/scrape.ts`), Hebrew-first
  `Accept-Language` so localised stores return ILS.
- **Outbound access is an allowlist** the repo owner controls in the Claude
  Code environment settings. At time of writing: the store, `cdn.shopify.com`,
  npm, Google Fonts. Audio and stock libraries are *not* reachable.
- **There is no system ffmpeg.** Remotion bundles one: `npx remotion ffmpeg`.
  That build has gaps — no `volumedetect` filter, and `%d` output patterns
  fail. Extract single frames with `-ss <t> -frames:v 1 -update 1`, and measure
  levels by decoding to PCM and doing the arithmetic in Node.
- **Chromium**: use the preinstalled headless shell via
  `REMOTION_BROWSER_EXECUTABLE` (see above) so Remotion does not download one.
  The Playwright MCP browser does not launch here — it looks for
  `/opt/google/chrome/chrome`.
- **Render cost**: roughly 9 minutes for 20s at 1080x1350, 12 for 26s. Start
  renders with the harness's own background mechanism. A `nohup … &` gets
  killed when the shell exits.

## Working style that fits this repo

- **Look at every frame you change.** `npx remotion still src/index.ts Ad-4x5
  out.png --frame=N --gl=swangle` takes seconds; a full render takes twelve
  minutes. Most of the bugs in the history were caught by rendering a still and
  looking at it, and none of them by reading the code.
- **Verify audio numerically.** Decode to PCM, print peak and RMS in dBFS and a
  clipped-sample count. "Sounds fine" is not available to you.
- **Never invent product facts.** No rating, review count, review text, price
  or claim goes on screen unless it came from the store or from the client. The
  pipeline is built to degrade honestly: no rating means no star row, and no
  social proof shrinks the proof act rather than filling it with something made
  up.
- The client writes and approves ad copy. Fix its grammar, flag unverifiable
  claims once, then use what they decide.
