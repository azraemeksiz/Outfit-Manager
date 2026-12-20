import { GARMENT_TYPES } from './garmentTypes';
import { classifyColor, itemColors } from './colorHarmony';
import { labOf } from './colorLab';
import { NEUTRAL_NAMES, colorFamily, colourName, hasVividSameHue, isLoudCoat, isPlainDenim, isStatementPiece } from './lookColors';
import type { SilhouetteType } from './silhouette';
import { getStyle } from './styles';
import type { StyleId } from './styles';
import type { Item } from './types';

/**
 * A look is the one choice of the day (plan v4). Each look is a row of this table:
 * - `style`: colour, print and silhouette knobs (styles.ts); null = scored without a style,
 * - `exclude`: garment types that never appear in it (hard filter),
 * - `favored`: garment types that earn the full look points; every other type is neutral,
 * - `silhouette`: fit preference per outfit shape when it differs from the style's (or the look has no style),
 * - `needsOneOf`: every outfit holds at least one of these (Night out: an evening piece).
 * Item occasion tags are no longer used. All lists and numbers are starting hypotheses (DECISIONS.md),
 * based on dress-code guidance where it exists and checked by the user test.
 */
export type LookId =
  | 'everyday'
  | 'formal'
  | 'out'
  | 'sport'
  | 'streetwear'
  | 'maximalist';

export interface Look {
  id: LookId;
  label: string;
  emoji: string;
  style: StyleId | null;
  exclude: string[];
  favored: string[];
  /** Types favoured only in a loose fit (a loose T-shirt is street style, a regular one is not). */
  favoredWhenLoose?: string[];
  /** Types favoured only in a dark colour (Night out: dark jeans). */
  favoredWhenDark?: string[];
  /** Types that are enough for the look although it does not favour them (Formal: a plain calm sweater). */
  alsoEnough?: string[];
  /** Any allowed outfit suits the look, unless all its main pieces are from this list (Everyday: a tracksuit). */
  notOnly?: string[];
  /** Every outfit needs one of these types (not counting the shoes), or one of the second list in a dark colour. */
  needsOneOf?: string[];
  needsOneOfWhenDark?: string[];
  /** With needsOneOf: a loose top, bottom or dress of any type counts too (Streetwear). */
  looseCounts?: boolean;
  /** The fit points go to loose bottoms only, most of all under a loose top (Streetwear), instead of the silhouette table. */
  looseBottomOnly?: boolean;
  /** The best outfits come first, even when they share a piece; otherwise every piece has its turn first (Streetwear). */
  bestFirst?: boolean;
  /** With needsOneOf: a plain dark sweater counts with dark fabric trousers (Night out). */
  darkKnitCounts?: boolean;
  /** In the cold these may go under one of the look's coats, although they leave skin bare (Night out: a halter top). */
  underCoat?: string[];
  /** Types put at the back: used only when nothing else suits (Night out: sneakers, a sweater). */
  pushedBack?: string[];
  /** Types put at the back unless they are loose (Streetwear: a shirt or a sweater). */
  pushedBackUnlessLoose?: string[];
  /** The same, but a print counts as well as a loose fit (Streetwear: a printed T-shirt stands in for a graphic tee). */
  pushedBackUnlessLooseOrPrinted?: string[];
  /** Types put at the back unless they are dark (Night out: light jeans, beige trousers, a pale sweater). */
  pushedBackUnlessDark?: string[];
  /** Types that only come plain and in a neutral colour (Formal: a sweater, chinos). */
  plainNeutralOnly?: string[];
  /** Only daring outfits: a printed main piece, or two colourful ones; the coat and shoes do not count (Maximalist). */
  bold?: boolean;
  /** At most one printed piece (shoes aside): two prints are a miss, whatever their colours (Night out). */
  onePrint?: boolean;
  /** Types that only come plain, in any colour (Night out: a tank). */
  plainOnly?: string[];
  /** What to add to the closet when no outfit suits the look; ends the sentence "Add ...". */
  toAdd?: string;
  /** Outer layers it likes between the coat threshold and the light jacket limit (spring, autumn). */
  jackets?: string[];
  /** Outer layers it likes below the coat threshold (a long coat, a puffer). */
  coats?: string[];
  /** Warm coats put at the back in the cold (Night out: a puffer when a long coat exists). */
  coatsPushedBack?: string[];
  /** Keeps its own shoes in the cold (Formal: heels or loafers, boots are not pushed to the front). */
  keepsShoesInCold?: boolean;
  /** A piece that draws the eye is favoured whatever its type. */
  favorsStatement?: boolean;
  silhouette?: Record<SilhouetteType, number>;
}

const ALL_TYPES = Object.values(GARMENT_TYPES).flatMap((list) => list ?? []);
const casualTypes = ALL_TYPES.filter((t) => t.formality === 1).map((t) => t.id);
const allTypesExcept = (keep: string[]) => ALL_TYPES.map((t) => t.id).filter((id) => !keep.includes(id));

const SPORT_TYPES = ['tshirt', 'longsleeve', 'tank', 'hoodie', 'sweatshirt', 'sweatpants', 'shorts', 'skort', 'leggings', 'sneakers', 'puffer', 'light-jacket', 'raincoat'];

export const LOOKS: Look[] = [
  {
    id: 'everyday',
    label: 'Everyday',
    emoji: '☀️',
    style: 'everyday',
    // tailored (formal) trousers and blazers are not for Everyday; casual trousers and casual jackets are fine
    exclude: ['evening-dress', 'trousers', 'tailored-skirt', 'blazer', 'dressy-top', 'party-skirt'],
    // heels stay neutral: some wear them with jeans
    favored: ['tshirt', 'longsleeve', 'blouse', 'polo', 'knit', 'jeans', 'casual-trousers', 'sneakers', 'casual-dress'],
    // any allowed piece makes an everyday outfit, except a whole tracksuit
    notOnly: ['hoodie', 'sweatshirt', 'sweatpants', 'tank', 'halter'],
    jackets: ['denim-jacket', 'cardigan', 'light-jacket'],
    coats: ['puffer', 'coat']
  },
  {
    // What you wear to a presentation, an oral exam or an interview. Every casual type is out, and so are party and
    // gala pieces. Chinos are fine with a shirt. A big blazer or wide trousers are fine, especially with a fitted piece.
    id: 'formal',
    label: 'Formal',
    emoji: '🎩',
    style: 'formal',
    exclude: [...casualTypes, 'polo', 'blouse', 'dressy-top', 'party-skirt', 'evening-dress'],
    favored: ['shirt', 'sleeveless-blouse', 'trousers', 'tailored-skirt', 'smart-dress', 'loafers', 'flats', 'heels'],
    // a sweater only when there is no shirt or blouse left, and only a plain neutral one
    pushedBack: ['knit', 'cardigan'],
    // with chinos as well as with suit trousers, whatever the coat
    alsoEnough: ['knit'],
    // casual trousers: plain chinos, not printed everyday trousers
    plainNeutralOnly: ['knit', 'casual-trousers'],
    jackets: ['blazer', 'trench'],
    coats: ['coat'],
    underCoat: ['tailored-skirt', 'smart-dress'],
    keepsShoesInCold: true,
    silhouette: { fitted: 1, regular: 1, contrast: 1, relaxed: 0.85, oversized: 0.7 },
    toAdd: 'a shirt or blouse, and suit trousers, chinos or a pencil skirt'
  },
  {
    // A party, a birthday, a bar, a nice dinner. Coffee with friends is Everyday. Every outfit needs one evening piece.
    id: 'out',
    label: 'Night out',
    emoji: '✨',
    style: null,
    // a raincoat spoils the outfit: on a rainy evening the look's own jacket and an umbrella
    exclude: ['sweatpants', 'cargo', 'slippers', 'hoodie', 'sweatshirt', 'leggings', 'raincoat'],
    favored: ['dressy-top', 'halter', 'blouse', 'sleeveless-blouse', 'shirt', 'party-skirt', 'skirt', 'smart-dress', 'heels', 'boots'],
    favoredWhenDark: ['jeans', 'trousers', 'polo'],
    pushedBackUnlessDark: ['jeans', 'trousers', 'casual-trousers', 'knit'],
    needsOneOf: ['dressy-top', 'halter', 'blouse', 'sleeveless-blouse', 'shirt', 'party-skirt', 'skirt', 'smart-dress', 'evening-dress', 'leather-jacket', 'blazer'],
    needsOneOfWhenDark: ['polo'],
    darkKnitCounts: true,
    // a basic top is the quiet base under a blazer or leather jacket, or with a skirt: no prints, and a T-shirt only in a neutral colour
    plainNeutralOnly: ['tshirt'],
    plainOnly: ['longsleeve', 'tank'],
    onePrint: true,
    underCoat: ['halter', 'dressy-top', 'sleeveless-blouse', 'party-skirt', 'skirt', 'smart-dress'],
    pushedBack: ['tshirt', 'shorts', 'denim-shorts', 'sneakers', 'sandals', 'evening-dress', 'denim-jacket', 'cardigan', 'light-jacket'],
    jackets: ['leather-jacket', 'blazer'],
    coats: ['coat'],
    coatsPushedBack: ['puffer'],
    silhouette: { fitted: 1, regular: 0.9, contrast: 0.95, relaxed: 0.75, oversized: 0.6 },
    toAdd: 'a satin or lace top, a blouse or shirt, a skirt or a party skirt'
  },
  {
    id: 'sport',
    label: 'Sport',
    emoji: '👟',
    style: 'sporty',
    exclude: allTypesExcept(SPORT_TYPES),
    favored: ['tshirt', 'tank', 'hoodie', 'sweatshirt', 'sweatpants', 'shorts', 'skort', 'leggings', 'sneakers'],
    jackets: ['light-jacket'],
    coats: ['puffer'],
    toAdd: 'sports clothes: a T-shirt or hoodie, and sweatpants, leggings or shorts',
    // fit does not matter
    silhouette: { fitted: 1, regular: 1, contrast: 1, relaxed: 1, oversized: 1 }
  },
  {
    // Street style: loose T-shirts and trousers, sweatpants, crop tops, jackets and statement pieces.
    // Loose first; regular still has a place; slim on slim hardly. No tailoring, no leggings.
    id: 'streetwear',
    label: 'Streetwear',
    emoji: '🧢',
    style: 'streetwear',
    // no long wool coat: in the cold a puffer
    exclude: ['heels', 'flats', 'evening-dress', 'smart-dress', 'leggings', 'trousers', 'tailored-skirt', 'blazer', 'loafers', 'coat', 'dressy-top', 'blouse', 'sleeveless-blouse', 'halter', 'casual-dress', 'trench', 'slippers'],
    favored: ['hoodie', 'sweatshirt', 'tank', 'sneakers'],
    jackets: ['denim-jacket', 'leather-jacket', 'light-jacket'],
    coats: ['puffer'],
    // a bottom is liked only when it is loose
    favoredWhenLoose: ['tshirt', 'jeans', 'casual-trousers', 'sweatpants', 'cargo', 'denim-shorts', 'shorts', 'skirt', 'skort'],
    // a shirt is street style open over a T-shirt, which the app cannot show
    pushedBack: ['cardigan', 'sandals', 'shirt'],
    pushedBackUnlessLoose: ['knit', 'polo'],
    // a plain fitted T-shirt is Everyday; without hoodies it made the summer list look the same
    pushedBackUnlessLooseOrPrinted: ['tshirt', 'longsleeve'],
    favorsStatement: true,
    // regular basics with regular jeans are Everyday
    needsOneOf: ['hoodie', 'sweatshirt', 'sweatpants', 'cargo', 'denim-shorts'],
    looseCounts: true,
    toAdd: 'a hoodie, cargo trousers, or a loose T-shirt or jeans (set the fit to Loose)',
    // loose on loose gets all the fit points, a loose bottom with another top most of them; another bottom gets none
    looseBottomOnly: true,
    bestFirst: true
  },
  {
    // No type preference: the colour and print knobs make it loud.
    id: 'maximalist',
    label: 'Maximalist',
    emoji: '🌈',
    style: 'maximalist',
    // sportswear bottoms make a loud outfit look careless
    exclude: ['evening-dress', 'slippers', 'leggings', 'sweatpants'],
    favored: [],
    bold: true,
    bestFirst: true,
    toAdd: 'printed or brightly coloured pieces to wear together'
  }
];

export const DEFAULT_LOOK: LookId = 'everyday';

export function getLook(id: LookId): Look {
  return LOOKS.find((l) => l.id === id) ?? LOOKS.find((l) => l.id === DEFAULT_LOOK)!;
}

/** What the recommender needs from a look. */
export function lookContext(id: LookId): { look: LookId; occasion: string; style: StyleId | null } {
  const l = getLook(id);
  return { look: l.id, occasion: '', style: l.style };
}

/** Fit preference of a look: its own table, else its style's, else none (no fit criterion). */
export function lookSilhouette(id: LookId): Record<SilhouetteType, number> | null {
  const l = getLook(id);
  return l.silhouette ?? getStyle(l.style)?.silhouetteScores ?? null;
}

/** Score of a favoured type; every other type (and an old piece without a type) is neutral. */
export const FAVORED_SCORE = 1;
export const NEUTRAL_SCORE = 0.6;

/**
 * Where the day is: 'cold' below the coat threshold, 'light' in the light jacket range, null otherwise.
 * The outer layer a look likes depends on it, and so do the shoes (boots in the cold).
 */
export type WeatherZone = 'cold' | 'light' | null;

/** Shoes that leave the feet cold: put at the back below the coat threshold when the look allows boots. */
const COLD_WEATHER_PUSHED_BACK_SHOES = ['sneakers', 'loafers'];

const bootsAllowed = (look: Look) => !look.exclude.includes('boots') && !look.keepsShoesInCold;

/** Types used only when nothing else suits, for this look on this day. */
export function pushedBackTypes(look: Look, zone: WeatherZone = null): string[] {
  const extra =
    zone === 'cold'
      ? [...(look.coatsPushedBack ?? []), ...(bootsAllowed(look) ? COLD_WEATHER_PUSHED_BACK_SHOES : [])]
      : [];
  return [...(look.pushedBack ?? []), ...extra];
}

/** Types at the back that depend on the piece itself, not only on its type. */
export function isPushedBack(p: Item, look: Look, zone: WeatherZone = null): boolean {
  if (!p.type) return false;
  return (
    pushedBackTypes(look, zone).includes(p.type) ||
    (p.fit !== 'loose' && !!look.pushedBackUnlessLoose?.includes(p.type)) ||
    (p.fit !== 'loose' && !p.is_patterned && !!look.pushedBackUnlessLooseOrPrinted?.includes(p.type)) ||
    (!!look.pushedBackUnlessDark?.includes(p.type) && !isDark(p)) ||
    isLoudCoat(p, look.id)
  );
}

/** Lightness (CIELAB, 0..100) below which a colour counts as dark: black, navy, dark denim, burgundy. */
const DARK_BELOW = 35;
function isDark(p: Item): boolean {
  const lab = labOf(itemColors(p)[0] ?? '');
  return !!lab && lab.L < DARK_BELOW;
}

/** Chroma (CIELAB) from which a colour is a real colour here: an off-white with a hint of blue or a dusty brown is not. */
const VIVID_CHROMA = 25;
/** Lightness (CIELAB) below which a colour is too dark to be daring: burgundy is a calm colour. */
const VIVID_LIGHTNESS = 30;
/** The different vivid colours of a piece, by name (pink, orange, green ...). */
function vividColours(p: Item): string[] {
  const names = itemColors(p)
    .filter((hex) => {
      const lab = labOf(hex);
      return classifyColor(hex)?.kind === 'chromatic' && !!lab && lab.C >= VIVID_CHROMA && lab.L >= VIVID_LIGHTNESS;
    })
    .map(colourName)
    .filter((n): n is string => !!n);
  return [...new Set(names)];
}
/** How daring one piece is: 2 for a print in two vivid colours, 1 for any other print or a plain vivid colour, 0 for a plain neutral. */
const pieceBoldness = (p: Item) => (isPlainDenim(p) ? 0 : p.is_patterned ? (vividColours(p).length >= 2 ? 2 : 1) : vividColours(p).length ? 1 : 0);
export const isBoldPiece = (p: Item) => pieceBoldness(p) > 0;
/**
 * How daring an outfit is. A printed dress is a top and a bottom at once, so it counts 2. A coat only helps when there is
 * something daring under it; shoes never count.
 */
export function boldness(pieces: Item[]): number {
  const core = pieces
    .filter((p) => ['top', 'bottom', 'dress'].includes(p.category))
    .reduce((sum, p) => sum + (p.category === 'dress' && p.is_patterned ? 2 : pieceBoldness(p)), 0);
  return core ? core + pieces.filter((p) => p.category === 'outerwear' && isBoldPiece(p)).length : 0;
}
/** The real colours of a piece by name; neutrals and plain denim go with everything. */
const realColours = (p: Item) => (isPlainDenim(p) ? [] : [...new Set(itemColors(p).map(colourName).filter((n): n is string => !!n && !NEUTRAL_NAMES.has(n)))]);
/** More different colours than this look random, also in a daring outfit. */
const MAX_LINKED_COLOURS = 3;
/**
 * A daring mix looks meant when its pieces are linked: it is jumbled with more than three real colours, or when a print
 * shares no colour with another coloured piece. Shoes do not count.
 */
export function isJumbled(pieces: Item[]): boolean {
  const worn = pieces.filter((p) => p.category !== 'shoes').map((p) => ({ print: p.is_patterned, colours: realColours(p) })).filter((p) => p.colours.length);
  if (new Set(worn.flatMap((p) => p.colours)).size > MAX_LINKED_COLOURS) return true;
  return worn.some((a, i) => worn.slice(i + 1).some((b) => (a.print || b.print) && !a.colours.some((c) => b.colours.includes(c))));
}
/** The least a daring look asks for: two daring pieces (prints or vivid colours), or one print in several vivid colours. */
const BOLD_ENOUGH = 2;
/** Two shades of one colour, one of them bright (burgundy with a bright red), are daring too. */
export const isBoldEnough = (pieces: Item[], look: Look) =>
  !look.bold || boldness(pieces) >= BOLD_ENOUGH || hasVividSameHue(pieces.filter((p) => p.category !== 'outerwear'));

/** True when the outfit holds the piece the look asks for (looks without such a rule: always). */
export function hasNeededPiece(pieces: Item[], look: Look): boolean {
  if (!look.needsOneOf) return true;
  const dark = (types: string[]) => pieces.some((p) => !!p.type && types.includes(p.type) && !p.is_patterned && isDark(p));
  if (look.darkKnitCounts && dark(['knit']) && dark(['trousers', 'casual-trousers'])) return true;
  return pieces.some(
    (p) =>
      !!p.type &&
      p.category !== 'shoes' &&
      (look.needsOneOf!.includes(p.type) ||
        (!!look.needsOneOfWhenDark?.includes(p.type) && isDark(p)) ||
        (!!look.looseCounts && p.fit === 'loose' && p.category !== 'outerwear'))
  );
}

export function isFavored(p: Item, look: Look, zone: WeatherZone = null): boolean {
  if (p.category === 'outerwear') {
    const liked = zone === 'cold' ? look.coats : look.jackets;
    return !!p.type && !!liked?.includes(p.type);
  }
  // In the cold boots are the shoes to wear, in every look that allows them.
  if (zone === 'cold' && p.type === 'boots' && bootsAllowed(look)) return true;
  // ... and on a day without a jacket they are only one of the allowed shoes
  if (p.type && look.favored.includes(p.type) && !(p.type === 'boots' && zone === null)) return true;
  if (p.type && p.fit === 'loose' && look.favoredWhenLoose?.includes(p.type)) return true;
  if (p.type && look.favoredWhenDark?.includes(p.type) && isDark(p)) return true;
  return !!look.favorsStatement && isStatementPiece(p);
}

/** Look points from the types (0..1): average over the pieces; a look without favoured types gives 1. */
export function lookTypeScore(pieces: Item[], look: Look, zone: WeatherZone = null): number {
  if (!look.favored.length || !pieces.length) return 1;
  const sum = pieces.reduce((s, p) => s + (isFavored(p, look, zone) ? FAVORED_SCORE : NEUTRAL_SCORE), 0);
  return sum / pieces.length;
}

const CALM_NEUTRALS: (string | null)[] = ['black', 'white', 'grey', 'navy', 'beige'];
/** Chinos are also neat in brown and olive. */
const CALM_TROUSER_COLOURS: (string | null)[] = [...CALM_NEUTRALS, 'brown', 'olive'];
const isPlainNeutral = (item: Item) => {
  const calm = item.category === 'bottom' ? CALM_TROUSER_COLOURS : CALM_NEUTRALS;
  return !item.is_patterned && itemColors(item).every((hex) => calm.includes(colorFamily(hex)));
};

/** True when the look never shows this piece (by its type; an old piece without a type always passes). */
export function excludedByLook(item: Item, look: Look): boolean {
  // A piece without a type cannot be judged by a look: it waits until the user sets one (Review your pieces).
  if (!item.type && (GARMENT_TYPES[item.category as keyof typeof GARMENT_TYPES]?.length ?? 0) > 0) return true;
  if (item.type && item.is_patterned && look.plainOnly?.includes(item.type)) return true;
  if (item.type && look.plainNeutralOnly?.includes(item.type) && !isPlainNeutral(item)) return true;
  return !!item.type && look.exclude.includes(item.type);
}
