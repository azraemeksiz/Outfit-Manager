import { DEFAULT_HARMONY_SCORES, LIGHTNESS_WEIGHT, classifyColor, isBrightColor, itemColors, scoreOutfitColor } from './colorHarmony';
import type { OutfitColorResult } from './colorHarmony';
import type { Item } from './types';

/**
 * Colour in two layers.
 *
 * 1. Universal rules, the same for every style: the harmony type of all the colours (neutral, one accent,
 *    monochrome, analogous, complementary, mixed, clash) scored with the default table.
 * 2. The style's palette, three knobs:
 *    - neutralMin / neutralMax: how much of the outfit should be neutral (Minimal mostly, Maximalist little),
 *    - vivid: how well vivid (not muted) colour is liked, 1 = no problem,
 *    - clash: how much of a harmony problem is forgiven (Maximalist a lot, Minimal none).
 *
 * The numbers are starting values, to be checked with the user test.
 */
export interface PaletteProfile {
  neutralMin: number;
  neutralMax: number;
  vivid: number;
  clash: number;
  /** A calm style: two different warm colours together (pink + orange) are a clear miss. */
  calm?: boolean;
  /** A quiet style: a main piece in a saturated colour (a vivid red trouser) is a clear miss. */
  quietPieces?: boolean;
  /** A loud style: an outfit with no colour at all is a clear miss; odd colours together are the point. */
  loud?: boolean;
}

/** Shares of the layers in the colour score. */
export const HARMONY_WEIGHT = 0.4;
export const NEUTRAL_WEIGHT = 0.45;
export const TONE_WEIGHT_PALETTE = 0.15;

/** Lowest score of the neutral-share fit: a style never bans an outfit. */
const NEUTRAL_FIT_FLOOR = 0.1;
const SHOES_WEIGHT = 0.5;

export interface ColorShares {
  /** Share of the outfit's colour that is neutral (null: no usable colour). */
  neutral: number | null;
  /** Share of the chromatic part that is vivid, not muted (null: nothing chromatic). */
  vivid: number | null;
}

/**
 * Every piece weighs 1 (shoes 0.5), split equally among its colours (a print has several).
 */
export function colorShares(items: Item[]): ColorShares {
  let total = 0;
  let neutral = 0;
  let chromatic = 0;
  let vivid = 0;
  for (const item of items) {
    const colors = itemColors(item)
      .map(classifyColor)
      .filter((c) => c !== null);
    if (!colors.length) continue;
    const each = (item.category === 'shoes' ? SHOES_WEIGHT : 1) / colors.length;
    for (const c of colors) {
      total += each;
      if (c.kind === 'neutral') {
        neutral += each;
      } else {
        chromatic += each;
        if (isBrightColor(c)) vivid += each;
      }
    }
  }
  return { neutral: total ? neutral / total : null, vivid: chromatic ? vivid / chromatic : null };
}

function neutralFit(share: number, p: PaletteProfile): number {
  if (share < p.neutralMin) return Math.max(NEUTRAL_FIT_FLOOR, 1 - (p.neutralMin - share) / p.neutralMin);
  if (share > p.neutralMax) return Math.max(NEUTRAL_FIT_FLOOR, 1 - (share - p.neutralMax) / (1 - p.neutralMax));
  return 1;
}

/** Colour score (0..1) of an outfit for a style palette; without a palette only the universal layer counts. */
export function scoreOutfitColorForPalette(items: Item[], palette?: PaletteProfile | null): OutfitColorResult {
  if (!palette) return scoreOutfitColor(items);
  // Two warm colours and two bright opposites are only held against calm styles (Smart, Formal, Minimal).
  // The reference palettes (Wada) do not avoid them, so the other looks leave them to the user's taste.
  const base = scoreOutfitColor(items, {}, undefined, {
    warmScale: palette.calm ? 1 - 0.5 * palette.vivid : 0,
    forgiveLoudOpposites: !palette.calm,
    similarLightness: !!palette.loud
  });
  if (base.harmony === null) return base;

  const shares = colorShares(items);
  // 1 = the best the default table gives; a style forgives part of what is missing.
  const best = DEFAULT_HARMONY_SCORES.neutral * (1 - LIGHTNESS_WEIGHT) + LIGHTNESS_WEIGHT;
  const universal = Math.min(1, base.score / best);
  const harmony = universal + (1 - universal) * palette.clash;
  const neutral = neutralFit(shares.neutral ?? 1, palette);
  const tone = shares.vivid === null ? 1 : 1 - (1 - palette.vivid) * shares.vivid;

  return {
    score: HARMONY_WEIGHT * harmony + NEUTRAL_WEIGHT * neutral + TONE_WEIGHT_PALETTE * tone,
    harmony: base.harmony,
    tone: base.tone
  };
}
