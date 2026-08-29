/**
 * Fetches the ad typeface into public/fonts once, so renders never depend on a
 * network round-trip and Hebrew never falls back to a system serif.
 *
 * Heebo is used for both languages: it ships a full Hebrew set plus a matching
 * Latin set, so an EN and a HE cut of the same ad look like the same campaign.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

const CSS_URL = 'https://fonts.googleapis.com/css2?family=Heebo:wght@400;500;700;800;900&display=swap';
/**
 * Deliberately a bare UA string: the css2 endpoint answers a modern browser
 * with per-script woff2 *subsets*, but answers an unrecognised agent with one
 * complete TTF per weight - which is what we want, since a subset would drop
 * either the Hebrew or the Latin half of a bilingual campaign.
 */
const UA = 'Mozilla/5.0';

export const FONT_WEIGHTS = [400, 500, 700, 800, 900] as const;

export const ensureFonts = async (fontDir: string): Promise<void> => {
  mkdirSync(fontDir, { recursive: true });
  const missing = FONT_WEIGHTS.filter((w) => !existsSync(`${fontDir}/heebo-${w}.ttf`));
  if (!missing.length) return;

  const css = await (await fetch(CSS_URL, { headers: { 'user-agent': UA } })).text();

  const faces = [...css.matchAll(/font-weight:\s*(\d+);[\s\S]*?src:\s*url\(([^)]+)\)/g)];
  for (const weight of missing) {
    const face = faces.find((f) => Number(f[1]) === weight);
    if (!face) throw new Error(`Google Fonts did not return Heebo ${weight}`);
    const res = await fetch(face[2], { headers: { 'user-agent': UA } });
    if (!res.ok) throw new Error(`${res.status} fetching Heebo ${weight}`);
    const buf = Buffer.from(await res.arrayBuffer());
    // Guard against the subset/HTML-error responses the endpoint can return.
    const magic = buf.subarray(0, 4).toString('hex');
    if (magic !== '00010000' && magic !== '74727565') {
      throw new Error(`Heebo ${weight} is not a TrueType file (magic ${magic})`);
    }
    if (buf.length < 20000) throw new Error(`Heebo ${weight} looks like a subset (${buf.length} bytes)`);
    writeFileSync(`${fontDir}/heebo-${weight}.ttf`, buf);
  }
};
