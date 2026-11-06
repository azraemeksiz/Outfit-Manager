import type { PaletteProfile } from './colorStyle';
import { occasionLabel } from './occasions';
import { SILHOUETTE_UNKNOWN_SCORE } from './silhouette';
import type { SilhouetteType } from './silhouette';

/**
 * Style profiles. A style never bans anything: it only changes how much each aspect is liked
 * (soft preference). Adding a style = adding one row to STYLES.
 *
 * Four aspects differ per style:
 * - palette: how neutral the outfit should be, how vivid colour may be, how much clash is forgiven,
 * - pattern: how much print is liked (see PatternProfile),
 * - silhouetteScores: how much each silhouette (from the fit tags) is liked.
 *
 * The numbers are starting values (0..1) chosen from the typical look of each style;
 * they are to be validated with the user test, not treated as ground truth.
 */

export type StyleId = 'minimal' | 'smart' | 'streetwear' | 'everyday' | 'sporty' | 'maximalist';

/**
 * Pattern tolerance of a style, as a function of the outfit's pattern load (see patternLoad):
 * - plain: score of an outfit without any print (a style that wants prints scores it lower),
 * - free: load that costs nothing (one patterned piece is fine in most styles),
 * - half: how far beyond `free` the score has fallen to a half.
 */
export interface PatternProfile {
  plain: number;
  free: number;
  half: number;
}

export interface StyleProfile {
  id: StyleId;
  label: string;
  emoji: string;
  palette: PaletteProfile;
  pattern: PatternProfile;
  silhouetteScores: Record<SilhouetteType, number>;
}

export const STYLES: StyleProfile[] = [
  {
    id: 'minimal',
    label: 'Minimal',
    emoji: '🤍',
    palette: { neutralMin: 0.8, neutralMax: 1, vivid: 0.35, clash: 0 },
    pattern: { plain: 1.0, free: 0.5, half: 1.0 },
    silhouetteScores: { regular: 1.0, fitted: 0.85, relaxed: 0.8, contrast: 0.65, oversized: 0.6 }
  },
  {
    // Neat but not formal: a shirt or a knit, chinos or trousers, loafers, a jacket. Calmer than Everyday,
    // looser than Minimal: a muted colour and one stripe or check are fine, a regular or fitted cut is liked,
    // a loose oversized look is not. A product label (no authoritative definition); starting values.
    id: 'smart',
    label: 'Smart',
    emoji: '👔',
    palette: { neutralMin: 0.75, neutralMax: 1, vivid: 0.4, clash: 0.05 },
    pattern: { plain: 1.0, free: 1.0, half: 1.0 },
    silhouetteScores: { regular: 1.0, fitted: 0.95, relaxed: 0.6, contrast: 0.6, oversized: 0.3 }
  },
  {
    id: 'streetwear',
    label: 'Streetwear',
    emoji: '🧢',
    palette: { neutralMin: 0.5, neutralMax: 1, vivid: 1, clash: 0.25 },
    pattern: { plain: 0.8, free: 1.5, half: 1.5 },
    silhouetteScores: { oversized: 1.0, relaxed: 0.95, contrast: 0.8, regular: 0.8, fitted: 0.4 }
  },
  {
    // What most people wear day to day: jeans or chinos, a tee, a knit or a hoodie, sneakers. A neutral base
    // with one or two colours, one patterned piece is fine, regular and relaxed cuts. A product label (no
    // authoritative definition exists); the numbers are starting values to be checked with the user test.
    id: 'everyday',
    label: 'Everyday',
    emoji: '☀️',
    palette: { neutralMin: 0.55, neutralMax: 1, vivid: 0.7, clash: 0.1 },
    pattern: { plain: 1.0, free: 1.0, half: 1.25 },
    silhouetteScores: { regular: 1.0, relaxed: 0.9, fitted: 0.8, contrast: 0.8, oversized: 0.65 }
  },
  {
    id: 'sporty',
    label: 'Sporty',
    emoji: '👟',
    palette: { neutralMin: 0.55, neutralMax: 1, vivid: 0.75, clash: 0.15 },
    pattern: { plain: 1.0, free: 0.5, half: 1.25 },
    silhouetteScores: { regular: 0.9, fitted: 0.85, relaxed: 0.85, oversized: 0.6, contrast: 0.6 }
  },
  {
    id: 'maximalist',
    label: 'Maximalist',
    emoji: '🌈',
    palette: { neutralMin: 0, neutralMax: 0.5, vivid: 1, clash: 0.85 },
    pattern: { plain: 0.4, free: 2.5, half: 2.5 },
    // Nearly flat: every silhouette is fine, looser pieces are only slightly ahead.
    silhouetteScores: { oversized: 0.95, contrast: 0.95, relaxed: 0.9, regular: 0.85, fitted: 0.8 }
  }
];

export function getStyle(id: StyleId | null | undefined): StyleProfile | null {
  return STYLES.find((s) => s.id === id) ?? null;
}

/** Palette of a style for the colour score; null (universal rules only) when no style is selected. */
export function paletteForStyle(id: StyleId | null | undefined): PaletteProfile | null {
  return getStyle(id)?.palette ?? null;
}

export type OccasionFit = 'good' | 'ok' | 'poor';

/**
 * How well a style usually suits an occasion. Only a hint for the UI: it never changes the score
 * and never hides an outfit (a style never bans anything). Missing entries mean 'ok'.
 */
const STYLE_OCCASION_FIT: Record<StyleId, Partial<Record<string, OccasionFit>>> = {
  minimal: { Casual: 'good', Work: 'good', Out: 'good', Sport: 'poor', Indoor: 'good', Party: 'ok', Formal: 'good' },
  smart: { Casual: 'good', Work: 'good', Out: 'good', Sport: 'poor', Indoor: 'ok', Party: 'ok', Formal: 'good' },
  streetwear: { Casual: 'good', Work: 'ok', Out: 'good', Sport: 'good', Indoor: 'good', Party: 'ok', Formal: 'poor' },
  everyday: { Casual: 'good', Work: 'good', Out: 'good', Sport: 'ok', Indoor: 'good', Party: 'ok', Formal: 'poor' },
  sporty: { Casual: 'good', Work: 'poor', Out: 'ok', Sport: 'good', Indoor: 'good', Party: 'poor', Formal: 'poor' },
  maximalist: { Casual: 'ok', Work: 'poor', Out: 'good', Sport: 'poor', Indoor: 'good', Party: 'good', Formal: 'poor' }
};

export function styleOccasionHint(
  id: StyleId | null | undefined,
  occasion: string
): { fit: OccasionFit; message: string } {
  const style = getStyle(id);
  const fit = (style && STYLE_OCCASION_FIT[style.id][occasion]) || 'ok';
  const message =
    style && fit === 'poor'
      ? `${style.label} does not usually suit ${occasionLabel(occasion)}. You still get the best matches, it only changes the order.`
      : '';
  return { fit, message };
}

/** Silhouette score under a style; neutral when the silhouette is unknown (a fit tag is missing). */
export function silhouetteScoreForStyle(id: StyleId, type: SilhouetteType | null): number {
  if (!type) return SILHOUETTE_UNKNOWN_SCORE;
  return getStyle(id)?.silhouetteScores[type] ?? SILHOUETTE_UNKNOWN_SCORE;
}

/**
 * Pattern score (0..1, never 0: a style bans nothing) of an outfit with the given pattern load.
 * A style that likes prints scores a plain outfit lower (`plain`), reaching 1 at a load of 1;
 * beyond `free` the score falls smoothly: 1 / (1 + (excess / half)^2).
 */
export function patternScoreForStyle(id: StyleId, load: number): number {
  const { plain, free, half } = getStyle(id)?.pattern ?? { plain: 1, free: 1e9, half: 1 };
  const l = Math.max(load, 0);
  const ramp = plain + (1 - plain) * Math.min(1, l);
  const excess = Math.max(0, l - free) / half;
  return ramp / (1 + excess * excess);
}
