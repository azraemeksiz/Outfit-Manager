import { classifyColor, itemColors } from './colorHarmony';
import { labOf } from './colorLab';
import type { LookId } from './looks';
import type { Item } from './types';

/**
 * The colour character of each look. A colour family is liked, neutral or pushed back; nothing is banned.
 * Based on dress-code and styling guides (weak sources, see docs/archive/SOURCES.md): design decisions for the user test to check.
 * Later, what a user likes can move these starting values.
 */
export const COLOR_FAMILIES = [
  'black', 'white', 'grey', 'navy', 'beige', 'brown', 'denim', 'olive', // the neutral and near-neutral base
  'red', // a saturated red has a role of its own (going out, sport)
  'bright', // saturated mid-tones
  'deep', // dark saturated tones: burgundy, emerald, sapphire
  'pastel', // light tints
  'muted' // dusty, low-saturation colours
] as const;
export type ColorFamily = (typeof COLOR_FAMILIES)[number];

const between = (x: number, lo: number, hi: number) => x >= lo && x <= hi;

/** Family of a colour; null when the colour cannot be read. Uses the same limits as the neutral test in colorHarmony.ts. */
export function colorFamily(hex: string): ColorFamily | null {
  const c = classifyColor(hex);
  if (!c) return null;
  const { h, s, l } = c;
  if (l < 12) return 'black';
  if (l > 93) return 'white';
  if (s < 12) return l < 25 ? 'black' : l > 85 ? 'white' : 'grey';
  if (between(h, 200, 260) && l < 28) return 'navy';
  if (between(h, 20, 55) && s <= 50 && l >= 50) return 'beige';
  if (between(h, 10, 45) && l < 35 && s <= 70) return 'brown';
  if (between(h, 195, 230) && between(s, 25, 65) && between(l, 30, 60)) return 'denim';
  if (between(h, 45, 100) && s <= 45 && between(l, 20, 60)) return 'olive';
  if (l >= 72) return 'pastel';
  if (l < 30) return 'deep';
  if (s < 40) return 'muted';
  return h >= 345 || h < 15 ? 'red' : 'bright';
}

export interface LookColors {
  loves: ColorFamily[];
  avoids: ColorFamily[];
}

export const LOOK_COLORS: Record<LookId, LookColors> = {
  everyday: { loves: ['black', 'white', 'grey', 'navy', 'denim', 'beige', 'brown', 'olive', 'muted', 'pastel'], avoids: [] },
  smart: { loves: ['navy', 'grey', 'beige', 'white', 'black', 'brown', 'olive', 'deep', 'muted'], avoids: ['bright', 'red'] },
  out: { loves: ['black', 'deep', 'red'], avoids: ['pastel'] },
  formal: { loves: ['black', 'navy', 'grey', 'white', 'deep'], avoids: ['bright', 'pastel', 'denim'] },
  sport: { loves: ['black', 'white', 'grey', 'navy', 'bright', 'red'], avoids: [] },
  indoor: { loves: ['beige', 'grey', 'white', 'navy', 'olive', 'muted', 'pastel'], avoids: ['bright', 'red'] },
  streetwear: { loves: ['black', 'white', 'grey', 'olive', 'brown', 'beige', 'bright', 'red'], avoids: ['pastel'] },
  minimal: { loves: ['black', 'white', 'grey', 'beige', 'navy'], avoids: ['bright', 'red'] },
  maximalist: { loves: ['bright', 'red', 'deep', 'pastel'], avoids: [] }
};

/** A main piece (not the shoes) in a saturated colour: Minimal keeps these quiet. */
export function hasLoudMainPiece(items: Item[]): boolean {
  return items.some((item) => {
    if (item.category === 'shoes') return false;
    const main = itemColors(item)[0];
    const family = main ? colorFamily(main) : null;
    return family === 'bright' || family === 'red';
  });
}

const COLOURFUL: (ColorFamily | null)[] = ['bright', 'red', 'deep', 'pastel', 'muted'];
const mainPieces = (items: Item[]) => items.filter((i) => i.category !== 'shoes');

/** Lightness from which a saturated colour shouts; darker green or blue tones stay calm enough to pair. */
const VIVID_FROM_LIGHTNESS = 40;

/** A piece that draws the eye: a vivid solid colour, or a print with colour in it. */
export function isStatementPiece(item: Item): boolean {
  const hexes = itemColors(item);
  const families = hexes.map(colorFamily);
  if (item.is_patterned || families.length >= 2) return families.some((f) => COLOURFUL.includes(f));
  const lightness = hexes[0] ? (classifyColor(hexes[0])?.l ?? 0) : 0;
  return (families[0] === 'bright' || families[0] === 'red') && lightness >= VIVID_FROM_LIGHTNESS;
}

const NEUTRAL_NAMES = new Set<string>(['black', 'white', 'grey', 'navy', 'beige', 'brown', 'denim', 'olive']);

/**
 * A plain colour name: neutrals by name, every other colour by its hue (a pastel pink and a hot pink are both pink).
 * Finer than the colour families above, where yellow, green and blue are all "bright".
 */
export function colourName(hex: string): string | null {
  const family = colorFamily(hex);
  if (!family) return null;
  if (NEUTRAL_NAMES.has(family)) return family;
  const c = classifyColor(hex);
  if (!c) return null;
  const { h, l } = c;
  if (h >= 345 || h < 15) return l >= 70 ? 'pink' : 'red';
  if (h < 40) return 'orange';
  if (h < 70) return 'yellow';
  if (h < 170) return 'green';
  if (h < 260) return 'blue';
  if (h < 300) return 'purple';
  return 'pink';
}

const isNeutralName = (name: string | null) => name === null || NEUTRAL_NAMES.has(name);
const mainColour = (item: Item) => {
  const hex = itemColors(item)[0];
  return hex ? colourName(hex) : null;
};

/** The different non-neutral colours of an outfit's main pieces (shoes left out). */
export function outfitColourNames(items: Item[]): string[] {
  return [...new Set(mainPieces(items).map(mainColour).filter((n): n is string => !isNeutralName(n)))];
}

/**
 * Two shades of one colour where one of them is bright (burgundy with a bright red): bold tonal dressing,
 * fine for going out, too loud for a calm look.
 */
export function hasVividSameHue(items: Item[]): boolean {
  const pieces = mainPieces(items).map((i) => ({ name: mainColour(i), loud: hasLoudMainPiece([i]) }));
  return pieces.some((a, i) => a.loud && !isNeutralName(a.name) && pieces.some((b, j) => j !== i && b.name === a.name));
}

/** One statement piece carries an outfit; two compete with each other. */
export function hasTwoStatementPieces(items: Item[]): boolean {
  return mainPieces(items).filter(isStatementPiece).length >= 2;
}

/** A warm colour that beige cannot lift: yellow and orange tones, or a light warm tint such as pink. */
function washesOutWithBeige(hex: string): boolean {
  const c = classifyColor(hex);
  if (!c || c.kind !== 'chromatic' || !(c.h >= 330 || c.h <= 70)) return false;
  return between(c.h, 20, 70) || c.l >= 55;
}

/** Beige next to a light or yellow warm colour: too little contrast, the two wash each other out. */
export function hasWashedOutPair(items: Item[]): boolean {
  const mains = mainPieces(items).map((i) => itemColors(i)[0]).filter((c): c is string => !!c);
  return mains.some((c) => colorFamily(c) === 'beige') && mains.some(washesOutWithBeige);
}

const LOVED = 1;
const NEUTRAL = 0.6;
const PUSHED_BACK = 0.2;
const SHOES_WEIGHT = 0.5;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/**
 * 0..1: how typical a colour is of its family, from its CIELAB lightness and chroma. A neutral is always typical;
 * a signal red is a typical "red", a soft brick red barely. Used so a look likes or pushes back a colour by degree.
 */
export function familyStrength(hex: string, family: ColorFamily): number {
  const lab = labOf(hex);
  if (!lab) return 1;
  switch (family) {
    case 'bright':
    case 'red':
      return clamp01((lab.C - 30) / 50);
    case 'pastel':
      return clamp01((lab.L - 70) / 20);
    case 'deep':
      return clamp01((45 - lab.L) / 25) * clamp01(lab.C / 30);
    case 'muted':
      return clamp01((40 - lab.C) / 30);
    default:
      return 1;
  }
}

/**
 * 0..1: how well the outfit's colours suit the look. Every piece weighs 1 (shoes 0.5), split among its colours.
 * A liked or pushed-back colour counts by how typical it is: at least half way, fully when typical.
 */
export function lookColorScore(items: Item[], look: LookId): number {
  const table = LOOK_COLORS[look];
  let total = 0;
  let sum = 0;
  for (const item of items) {
    const hexes = itemColors(item);
    const families = hexes.map((hex) => [hex, colorFamily(hex)] as const).filter((x): x is readonly [string, ColorFamily] => x[1] !== null);
    if (!families.length) continue;
    const each = (item.category === 'shoes' ? SHOES_WEIGHT : 1) / families.length;
    for (const [hex, f] of families) {
      const degree = 0.5 + 0.5 * familyStrength(hex, f);
      const value = table.loves.includes(f)
        ? NEUTRAL + (LOVED - NEUTRAL) * degree
        : table.avoids.includes(f)
          ? NEUTRAL - (NEUTRAL - PUSHED_BACK) * degree
          : NEUTRAL;
      total += each;
      sum += each * value;
    }
  }
  return total ? sum / total : NEUTRAL;
}
