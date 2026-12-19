import { GARMENT_TYPES } from './garmentTypes';
import { isStatementPiece } from './lookColors';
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
 * - `indoor`: no coat and no weather filter (the old Indoor occasion).
 * Item occasion tags are no longer used. All lists and numbers are starting hypotheses (DECISIONS.md),
 * based on dress-code guidance where it exists and checked by the user test.
 */
export type LookId =
  | 'everyday'
  | 'smart'
  | 'out'
  | 'formal'
  | 'sport'
  | 'indoor'
  | 'streetwear'
  | 'minimal'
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
  /** Types put at the back: used only when nothing else suits (Smart: sneakers). */
  pushedBack?: string[];
  /** Outer layers it likes between the coat threshold and the light jacket limit (spring, autumn). */
  jackets?: string[];
  /** Outer layers it likes below the coat threshold (a long coat, a puffer). */
  coats?: string[];
  /** Warm coats put at the back in the cold (Going out: a puffer when a long coat exists). */
  coatsPushedBack?: string[];
  /** Keeps its own shoes in the cold (Formal: heels or loafers, boots are not pushed to the front). */
  keepsShoesInCold?: boolean;
  /** Only plain pieces: anything patterned is out of the look. */
  plainOnly?: boolean;
  /** At most one colour (and tones of it) next to neutrals. */
  oneColour?: boolean;
  /** A piece that draws the eye is favoured whatever its type. */
  favorsStatement?: boolean;
  silhouette?: Record<SilhouetteType, number>;
  indoor?: boolean;
}

const ALL_TYPES = Object.values(GARMENT_TYPES).flatMap((list) => list ?? []);
const casualTypes = ALL_TYPES.filter((t) => t.formality === 1).map((t) => t.id);
const allTypesExcept = (keep: string[]) => ALL_TYPES.map((t) => t.id).filter((id) => !keep.includes(id));

const SPORT_TYPES = ['tshirt', 'longsleeve', 'tank', 'halter', 'hoodie', 'sweatshirt', 'sweatpants', 'shorts', 'leggings', 'sneakers', 'puffer', 'light-jacket', 'raincoat'];
/** What people wear at home: comfortable pieces and slippers (or no shoes at all). */
const HOME_TYPES = ['tshirt', 'longsleeve', 'tank', 'knit', 'hoodie', 'sweatshirt', 'sweatpants', 'shorts', 'denim-shorts', 'leggings', 'casual-dress', 'cardigan', 'slippers'];

export const LOOKS: Look[] = [
  {
    id: 'everyday',
    label: 'Everyday',
    emoji: '☀️',
    style: 'everyday',
    // tailored (formal) trousers and blazers are not for Everyday; casual trousers and casual jackets are fine
    exclude: ['evening-dress', 'trousers', 'tailored-skirt', 'blazer', 'dressy-top', 'party-skirt'],
    // heels stay neutral: some wear them with jeans
    favored: ['tshirt', 'longsleeve', 'polo', 'knit', 'jeans', 'casual-trousers', 'sneakers', 'casual-dress'],
    jackets: ['denim-jacket', 'cardigan', 'light-jacket'],
    coats: ['puffer', 'coat']
  },
  {
    // Semi-formal (was Work/School): neater than Everyday, not Formal. A plain T-shirt, jeans or sneakers can
    // still appear (neutral), which Formal never allows.
    id: 'smart',
    label: 'Smart',
    emoji: '👔',
    style: 'smart',
    exclude: ['tank', 'halter', 'shorts', 'denim-shorts', 'sweatpants', 'cargo', 'leggings', 'sandals', 'slippers', 'hoodie', 'sweatshirt', 'party-skirt', 'evening-dress'],
    favored: ['trousers', 'casual-trousers', 'shirt', 'sleeveless-blouse', 'polo', 'knit', 'tailored-skirt', 'smart-dress', 'loafers', 'flats'],
    pushedBack: ['sneakers'],
    jackets: ['blazer', 'cardigan', 'trench'],
    coats: ['coat']
  },
  {
    // Dinner, friends, a party. An evening dress is too much here: weddings and galas are Formal.
    id: 'out',
    label: 'Going out',
    emoji: '✨',
    style: null,
    exclude: ['sweatpants', 'cargo', 'slippers', 'evening-dress', 'hoodie', 'sweatshirt', 'leggings'],
    // a fine knit for a man's going-out outfit (2026-12-14); not chinos or loafers: they let a T-shirt with chinos
    // in and took the place of heels (check agent); shorts stay allowed
    favored: ['dressy-top', 'halter', 'sleeveless-blouse', 'party-skirt', 'skirt', 'smart-dress', 'heels', 'boots', 'shirt', 'knit'],
    jackets: ['leather-jacket', 'blazer'],
    coats: ['coat'],
    coatsPushedBack: ['puffer'],
    silhouette: { fitted: 1, regular: 0.9, contrast: 0.95, relaxed: 0.75, oversized: 0.6 }
  },
  {
    // Only formal pieces: every casual type and boots are out. A big blazer or wide trousers are fine,
    // especially over or under a fitted piece. Colours: the formal style (neutral base, one fitting accent).
    id: 'formal',
    label: 'Formal',
    emoji: '🎩',
    style: 'formal',
    exclude: [...casualTypes, 'casual-trousers', 'cardigan', 'polo', 'party-skirt'],
    favored: ['evening-dress', 'smart-dress', 'heels', 'trousers', 'tailored-skirt', 'shirt', 'sleeveless-blouse', 'loafers'],
    jackets: ['blazer'],
    coats: ['coat'],
    keepsShoesInCold: true,
    silhouette: { fitted: 1, regular: 1, contrast: 1, relaxed: 0.85, oversized: 0.7 }
  },
  {
    id: 'sport',
    label: 'Sport',
    emoji: '👟',
    style: 'sporty',
    exclude: allTypesExcept(SPORT_TYPES),
    favored: ['tshirt', 'tank', 'hoodie', 'sweatshirt', 'sweatpants', 'shorts', 'leggings', 'sneakers'],
    jackets: ['light-jacket'],
    coats: ['puffer'],
    // fit does not matter
    silhouette: { fitted: 1, regular: 1, contrast: 1, relaxed: 1, oversized: 1 }
  },
  {
    // Fit does not matter at home: no fit criterion at all (no style, no silhouette table).
    id: 'indoor',
    label: 'Indoor',
    emoji: '🏠',
    style: null,
    indoor: true,
    exclude: allTypesExcept(HOME_TYPES),
    favored: ['sweatpants', 'hoodie', 'sweatshirt', 'tshirt', 'longsleeve', 'leggings', 'slippers', 'cardigan']
  },
  {
    // Street style: loose T-shirts and trousers, sweatpants, crop tops, jackets and statement pieces.
    // Loose first; regular still has a place; slim on slim hardly. No tailoring, no leggings.
    id: 'streetwear',
    label: 'Streetwear',
    emoji: '🧢',
    style: 'streetwear',
    // no long wool coat: in the cold a puffer
    exclude: ['heels', 'flats', 'evening-dress', 'smart-dress', 'leggings', 'trousers', 'tailored-skirt', 'party-skirt', 'blazer', 'loafers', 'coat'],
    favored: ['hoodie', 'sweatshirt', 'sweatpants', 'cargo', 'tank', 'denim-shorts', 'sneakers'],
    jackets: ['denim-jacket', 'leather-jacket', 'light-jacket'],
    coats: ['puffer'],
    favoredWhenLoose: ['tshirt', 'jeans', 'casual-trousers'],
    favorsStatement: true,
    silhouette: { oversized: 1, relaxed: 0.95, contrast: 0.9, regular: 0.7, fitted: 0.2 }
  },
  {
    id: 'minimal',
    label: 'Minimal',
    emoji: '🤍',
    style: 'minimal',
    plainOnly: true,
    oneColour: true,
    // clean basics: nothing sporty or homey
    exclude: ['evening-dress', 'sweatpants', 'leggings', 'hoodie', 'sweatshirt', 'party-skirt', 'slippers'],
    favored: ['knit', 'trousers', 'casual-trousers', 'tshirt', 'loafers'],
    jackets: ['trench', 'cardigan', 'blazer'],
    coats: ['coat']
  },
  {
    // No type preference: the colour and print knobs make it loud.
    id: 'maximalist',
    label: 'Maximalist',
    emoji: '🌈',
    style: 'maximalist',
    exclude: ['evening-dress'],
    favored: []
  }
];

export const DEFAULT_LOOK: LookId = 'everyday';

export function getLook(id: LookId): Look {
  return LOOKS.find((l) => l.id === id) ?? LOOKS.find((l) => l.id === DEFAULT_LOOK)!;
}

/** What the recommender needs from a look. "Indoor" keeps the old meaning: no coat, no weather filter. */
export function lookContext(id: LookId): { look: LookId; occasion: string; style: StyleId | null } {
  const l = getLook(id);
  return { look: l.id, occasion: l.indoor ? 'Indoor' : '', style: l.style };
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

export function isFavored(p: Item, look: Look, zone: WeatherZone = null): boolean {
  if (p.category === 'outerwear') {
    const liked = zone === 'cold' ? look.coats : look.jackets;
    return !!p.type && !!liked?.includes(p.type);
  }
  // In the cold boots are the shoes to wear, in every look that allows them.
  if (zone === 'cold' && p.type === 'boots' && bootsAllowed(look)) return true;
  if (p.type && look.favored.includes(p.type)) return true;
  if (p.type && p.fit === 'loose' && look.favoredWhenLoose?.includes(p.type)) return true;
  return !!look.favorsStatement && isStatementPiece(p);
}

/** Look points from the types (0..1): average over the pieces; a look without favoured types gives 1. */
export function lookTypeScore(pieces: Item[], look: Look, zone: WeatherZone = null): number {
  if (!look.favored.length || !pieces.length) return 1;
  const sum = pieces.reduce((s, p) => s + (isFavored(p, look, zone) ? FAVORED_SCORE : NEUTRAL_SCORE), 0);
  return sum / pieces.length;
}

/** True when the look never shows this piece (by its type; an old piece without a type always passes). */
export function excludedByLook(item: Item, look: Look): boolean {
  if (look.plainOnly && item.is_patterned) return true;
  // A piece without a type cannot be judged by a look: it waits until the user sets one (Review your pieces).
  if (!item.type && (GARMENT_TYPES[item.category as keyof typeof GARMENT_TYPES]?.length ?? 0) > 0) return true;
  return !!item.type && look.exclude.includes(item.type);
}
