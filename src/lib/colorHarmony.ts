import type { Item } from './types';

/**
 * Outfit-level colour scoring. One model for every piece of the outfit:
 * 1. each piece contributes its colours (main colour + the rest of its palette, up to 3),
 * 2. colours are split into neutrals (incl. near-neutrals: navy, beige, brown, denim) and chromatic ones,
 * 3. the chromatic hues decide the outfit's harmony type,
 * 4. a score table maps the type to a 0..1 score.
 *
 * The score table is a parameter so later stages can pass a per-style table.
 */

export type HarmonyType =
  | 'neutral' // only neutrals
  | 'accent' // neutrals + exactly one chromatic colour
  | 'monochrome' // two or more chromatic colours of the same hue family
  | 'analogous' // hues within 60 degrees of each other
  | 'complementary' // two hue families far apart (>= 90 degrees), at least one of them dark, muted or light
  | 'complementary-loud' // the same, but both bright (bright red + bright green)
  | 'mixed' // two hue families in between (60..90 degrees)
  | 'clash'; // three or more unrelated hue families

/**
 * Baseline when no style is selected: harmonious types are close, clashing is clearly worse.
 * Plan v4 (Schloss & Palmer 2011; fashion styling practice): opposite colours work when one of them is dark,
 * muted or light (burgundy + emerald, yellow + lilac); two bright opposites (bright red + bright green) do not.
 */
export const DEFAULT_HARMONY_SCORES: Record<HarmonyType, number> = {
  neutral: 0.9,
  accent: 0.9,
  monochrome: 0.85,
  analogous: 0.85,
  complementary: 0.8,
  'complementary-loud': 0.35,
  mixed: 0.6,
  clash: 0.35
};

/** Hues closer than this (degrees) belong to the same family. */
const SAME_FAMILY_DEG = 20;
/** Hue span (degrees) that still counts as analogous. */
const ANALOGOUS_SPAN_DEG = 60;
/** Cool hues read as closer to each other than warm ones (Schloss & Palmer 2011): green + blue counts as analogous. */
const COOL_ANALOGOUS_SPAN_DEG = 90;
const isCoolHue = (h: number) => h >= 90 && h <= 270;
/**
 * Distance (degrees) from which two families count as opposite. 90 and not 180: on this (RGB-based HSL) wheel
 * red and green are about 120 degrees apart, although people call them opposite colours.
 */
const COMPLEMENTARY_DEG = 90;

export interface ParsedColor {
  h: number;
  s: number;
  l: number;
  kind: 'neutral' | 'chromatic';
}

function parseHex(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(hex.trim());
  if (!m) return null;
  let v = m[1];
  if (v.length === 3) v = v.split('').map((c) => c + c).join('');
  if (v.length === 8) v = v.slice(0, 6); // #rrggbbaa: the alpha channel is ignored
  return [parseInt(v.slice(0, 2), 16) / 255, parseInt(v.slice(2, 4), 16) / 255, parseInt(v.slice(4, 6), 16) / 255];
}

export function hexToHsl(hex: string): [number, number, number] | null {
  const rgb = parseHex(hex);
  if (!rgb) return null;
  const [r, g, b] = rgb;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return [h * 360, s * 100, l * 100];
}

const between = (x: number, lo: number, hi: number) => x >= lo && x <= hi;

const classifyCache = new Map<string, ParsedColor | null>();
const CLASSIFY_CACHE_LIMIT = 5000;

/** Neutral = achromatic (black/white/grey) or a near-neutral that works like one. Results are cached per hex string. */
export function classifyColor(hex: string): ParsedColor | null {
  if (classifyCache.has(hex)) return classifyCache.get(hex) ?? null;
  const result = classifyColorUncached(hex);
  if (classifyCache.size >= CLASSIFY_CACHE_LIMIT) classifyCache.clear();
  classifyCache.set(hex, result);
  return result;
}

function classifyColorUncached(hex: string): ParsedColor | null {
  const hsl = hexToHsl(hex);
  if (!hsl) return null;
  const [h, s, l] = hsl;

  const achromatic = s < 12 || l < 12 || l > 93;
  const navy = between(h, 200, 260) && l < 28;
  const beige = between(h, 20, 55) && s <= 50 && l >= 50; // beige, camel
  const brown = between(h, 10, 45) && l < 35 && s <= 70;
  const denim = between(h, 195, 230) && between(s, 25, 65) && between(l, 30, 60);
  const olive = between(h, 45, 100) && s <= 45 && between(l, 20, 60); // olive, khaki, army green

  return { h, s, l, kind: achromatic || navy || beige || brown || denim || olive ? 'neutral' : 'chromatic' };
}

const circDist = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d);
};

/** Groups hues into families: neighbours closer than SAME_FAMILY_DEG are one family (wraps around 360). */
function hueFamilies(hues: number[]): number[][] {
  const sorted = [...hues].sort((a, b) => a - b);
  const groups: number[][] = [[sorted[0]]];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] - sorted[i - 1] <= SAME_FAMILY_DEG) groups[groups.length - 1].push(sorted[i]);
    else groups.push([sorted[i]]);
  }
  if (groups.length > 1) {
    const first = groups[0];
    const last = groups[groups.length - 1];
    if (first[0] + 360 - last[last.length - 1] <= SAME_FAMILY_DEG) {
      groups[0] = [...last, ...first];
      groups.pop();
    }
  }
  return groups;
}

/** Smallest arc (degrees) that contains every hue. */
function hueSpan(hues: number[]): number {
  const sorted = [...hues].sort((a, b) => a - b);
  let largestGap = sorted[0] + 360 - sorted[sorted.length - 1];
  for (let i = 1; i < sorted.length; i++) largestGap = Math.max(largestGap, sorted[i] - sorted[i - 1]);
  return 360 - largestGap;
}

function familyCenter(group: number[]): number {
  const x = group.reduce((a, h) => a + Math.cos((h * Math.PI) / 180), 0);
  const y = group.reduce((a, h) => a + Math.sin((h * Math.PI) / 180), 0);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Harmony type for a set of hex colours, or null when none of them is a usable colour. */
export function classifyHarmony(hexes: string[]): HarmonyType | null {
  const colors = hexes.map(classifyColor).filter((c): c is ParsedColor => c !== null);
  if (!colors.length) return null;

  const chromatic = colors.filter((c) => c.kind === 'chromatic');
  if (!chromatic.length) return 'neutral';

  const hues = chromatic.map((c) => c.h);
  const families = hueFamilies(hues);

  if (families.length === 1) return chromatic.length === 1 ? 'accent' : 'monochrome';
  const analogousSpan = hues.every(isCoolHue) ? COOL_ANALOGOUS_SPAN_DEG : ANALOGOUS_SPAN_DEG;
  if (hueSpan(hues) <= analogousSpan) return 'analogous';
  if (families.length >= 3) return 'clash';
  const [a, b] = families.map(familyCenter);
  if (circDist(a, b) < COMPLEMENTARY_DEG) return 'mixed';
  // Loud only when both families have a bright colour; a dark, muted or light side softens the pair.
  const familyOf = (h: number) => (circDist(h, a) <= circDist(h, b) ? 0 : 1);
  const brightIn = [false, false];
  for (const c of chromatic) if (isBrightColor(c)) brightIn[familyOf(c.h)] = true;
  return brightIn[0] && brightIn[1] ? 'complementary-loud' : 'complementary';
}

/** Bright = neither soft (light or muted) nor dark: a saturated mid-tone. */
export function isBrightColor(c: ParsedColor): boolean {
  return !isSoftColor(c) && c.l >= 30;
}

/** Character of the chromatic colours: soft (pastel/muted), vivid (saturated mid-tones), a mix, or none (all neutral). */
export type ToneType = 'none' | 'soft' | 'vivid' | 'mixed';

/** Share of the colour score that comes from the tone table (only when a style provides one). */
export const TONE_WEIGHT = 0.35;

/** A chromatic colour is soft when it is light (pastel) or low in saturation (muted). */
export function isSoftColor(c: ParsedColor): boolean {
  return c.l >= 72 || c.s < 40;
}

export function classifyTone(hexes: string[]): ToneType {
  const chromatic = hexes
    .map(classifyColor)
    .filter((c): c is ParsedColor => c !== null && c.kind === 'chromatic');
  if (!chromatic.length) return 'none';
  const soft = chromatic.filter(isSoftColor).length;
  if (soft === chromatic.length) return 'soft';
  if (soft === 0) return 'vivid';
  return 'mixed';
}

export interface OutfitColorResult {
  score: number;
  harmony: HarmonyType | null;
  tone: ToneType | null;
}

/** A piece contributes at most this many colours to the outfit. */
export const MAX_COLORS_PER_ITEM = 4;

/**
 * The colours a piece contributes: all the colours found in its photo (the biggest first),
 * without duplicates, at most MAX_COLORS_PER_ITEM. Shades of one colour are already merged
 * when the colours are detected, so a plain piece has one colour and a printed one has several.
 */
export function itemColors(item: Item): string[] {
  const all = [item.selected_color, ...(item.colors ?? [])].filter((c): c is string => !!c);
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const c of all) {
    const key = c.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(c);
  }
  return unique.slice(0, MAX_COLORS_PER_ITEM);
}

/** A piece whose own chromatic colours span this many hue families is a statement piece. */
const STATEMENT_FAMILIES = 3;

/**
 * A multi-coloured piece (colour-block hoodie, loud print): its own colours already span three or more
 * unrelated hue families. Near-neutrals (camouflage greens/browns, denim) never count as a family.
 */
export function isStatementPiece(item: Item): boolean {
  const hues = itemColors(item)
    .map(classifyColor)
    .filter((c): c is ParsedColor => c !== null && c.kind === 'chromatic')
    .map((c) => c.h);
  return hues.length >= STATEMENT_FAMILIES && hueFamilies(hues).length >= STATEMENT_FAMILIES;
}

const chromaticHues = (hexes: string[]): number[] =>
  hexes
    .map(classifyColor)
    .filter((c): c is ParsedColor => c !== null && c.kind === 'chromatic')
    .map((c) => c.h);

/**
 * One statement piece with the rest of the outfit: calm ('accent') when the other pieces are neutral or
 * pick up a colour of the print (same hue family), a clash when one of them brings a colour the print lacks.
 */
function statementHarmony(statement: Item, others: Item[]): HarmonyType {
  const printHues = chromaticHues(itemColors(statement));
  const otherHues = chromaticHues(others.flatMap(itemColors));
  const pickedUp = otherHues.every((h) => printHues.some((p) => circDist(h, p) <= SAME_FAMILY_DEG));
  return pickedUp ? 'accent' : 'clash';
}

/** Share of the universal colour score that comes from light-dark contrast (plan v4). */
export const LIGHTNESS_WEIGHT = 0.25;
/** Lightness difference (0..1) from which the contrast counts in full. */
const FULL_CONTRAST = 0.6;
/** Taken off when two different warm colours meet (red + yellow, pink + orange): warm pairs are liked less than cool ones. */
export const WARM_PENALTY = 0.25;
/** Added when all the colours of the outfit are cool (green + blue). */
export const COOL_BONUS = 0.08;

const isWarmHue = (h: number) => h >= 330 || h <= 70;

/** Warm and clearly coloured: not a dark or washed-out tone. */
const warmColorsOf = (hexes: string[]) =>
  hexes
    .map(classifyColor)
    .filter((c): c is ParsedColor => c !== null && c.kind === 'chromatic' && isWarmHue(c.h) && c.s >= 40 && c.l >= 30);

/** Two different warm colours (one colour worn twice is one colour), at least one of them bright. */
const isWarmPair = (warm: ParsedColor[]) => warm.some(isBrightColor) && hueFamilies(warm.map((c) => c.h)).length >= 2;

function warmPenalty(hexes: string[]): number {
  const warm = warmColorsOf(hexes);
  return warm.length && isWarmPair(warm) ? WARM_PENALTY : 0;
}

function coolBonus(hexes: string[]): number {
  const hues = chromaticHues(hexes);
  return hues.length >= 2 && hues.every(isCoolHue) ? COOL_BONUS : 0;
}

/**
 * Two different warm colours as the main colours of the pieces (pink top, orange shoes). A print's own colours
 * do not count: calm looks use this to mark such an outfit off-style.
 */
export function hasWarmPair(items: Item[]): boolean {
  const warm = warmColorsOf(items.map((i) => itemColors(i)[0]).filter((c): c is string => !!c));
  return warm.length >= 2 && isWarmPair(warm);
}

/**
 * Light-dark contrast between the pieces (0.5..1): each piece by its main colour; no contrast keeps half,
 * a difference of FULL_CONTRAST or more is full. With fewer than two coloured pieces: 0.75 (unknown).
 */
export function lightnessContrast(items: Item[]): number {
  const ls = items
    .map((i) => itemColors(i)[0])
    .map((hex) => (hex ? classifyColor(hex) : null))
    .filter((c): c is ParsedColor => c !== null)
    .map((c) => c.l / 100);
  if (ls.length < 2) return 0.75;
  const diff = Math.max(...ls) - Math.min(...ls);
  return 0.5 + 0.5 * Math.min(1, diff / FULL_CONTRAST);
}

/**
 * Scores the colour harmony of all pieces together (0..1).
 * All colours of every piece count. One multi-coloured statement piece does not turn the outfit into a clash
 * by itself: the others must be neutral or pick up one of its colours. Two statement pieces are a clash.
 * No usable colour -> neutral 0.5 with harmony null.
 * `options` let a style soften the universal rules (colorStyle.ts): a smaller warm-colour penalty, no penalty for two
 * bright opposites, or a liking for colours of similar lightness instead of light-dark contrast.
 */
export function scoreOutfitColor(
  items: Item[],
  scores: Partial<Record<HarmonyType, number>> = {},
  toneScores?: Partial<Record<ToneType, number>>,
  options: { warmScale?: number; forgiveLoudOpposites?: boolean; similarLightness?: boolean } = {}
): OutfitColorResult {
  const { warmScale = 1, forgiveLoudOpposites = false, similarLightness = false } = options;
  const statements = items.filter(isStatementPiece);
  const hexes = items.flatMap(itemColors);
  const harmony =
    statements.length >= 2
      ? 'clash'
      : statements.length === 1
        ? statementHarmony(statements[0], items.filter((i) => i !== statements[0]))
        : classifyHarmony(hexes);
  if (!harmony) return { score: 0.5, harmony: null, tone: null };
  const tone = classifyTone(hexes);
  const scoredAs = forgiveLoudOpposites && harmony === 'complementary-loud' ? 'complementary' : harmony;
  const typeScore = (scores[scoredAs] ?? DEFAULT_HARMONY_SCORES[scoredAs]) - warmScale * warmPenalty(hexes) + coolBonus(hexes);
  // Light-dark contrast between the pieces is part of the universal colour score; a loud style turns it around.
  const contrast = lightnessContrast(items);
  const lightness = similarLightness ? 1.5 - contrast : contrast;
  const harmonyScore = typeScore * (1 - LIGHTNESS_WEIGHT) + lightness * LIGHTNESS_WEIGHT;
  const toneScore = toneScores?.[tone];
  const score = toneScore === undefined ? harmonyScore : harmonyScore * (1 - TONE_WEIGHT) + toneScore * TONE_WEIGHT;
  return { score, harmony, tone };
}
