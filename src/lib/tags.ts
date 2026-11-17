import { typesFor } from './garmentTypes';
import { OCCASIONS } from './occasions';
import { normalizeSeasons } from './recommender';

/**
 * What a piece must carry. Season is required: a piece without one passes every weather filter, which is how
 * a winter coat ends up in a summer outfit. Plan v4: the look decides by garment TYPE, so a type is required
 * and the occasion tag is no longer asked for (old tags stay in the database, nothing reads them in a look).
 */

export const SEASON_TAGS = ['all-season', 'winter', 'summer', 'spring-fall'] as const;
export const OCCASION_TAGS = OCCASIONS;

export interface Taggable {
  seasons?: string[] | null;
  occasions?: string[] | null;
}

const SEASON_LABELS: Record<string, string> = {
  'all-season': 'All Season',
  winter: 'Winter',
  summer: 'Summer',
  'spring-fall': 'Spring/Fall'
};

export function seasonLabel(season: string): string {
  return SEASON_LABELS[season] ?? season;
}

/** Which required tags are missing (only the season now). Unknown values do not count; old spellings ("kis") do. */
export function missingTags(item: Taggable): 'seasons'[] {
  const seasons = item.seasons ?? [];
  return !seasons.length || !normalizeSeasons({ id: 0, name: '', category: '', seasons }).length ? ['seasons'] : [];
}

export const isTagged = (item: Taggable): boolean => missingTags(item).length === 0;

/** Message for the add/edit forms; null when a season is chosen. */
export function tagError(item: Taggable): string | null {
  return missingTags(item).length ? 'Pick at least one season.' : null;
}

/** Message for the forms; null when the category has no types (old accessories) or a type of it is chosen. */
export function typeError(category: string, type: string | null | undefined): string | null {
  const types = typesFor(category);
  if (!types.length) return null;
  return type && types.some((t) => t.id === type) ? null : 'Pick a type.';
}

/** Fit of a piece: how it sits on the body. Required where it shapes the silhouette (plan v4). */
export const FITS = ['slim', 'regular', 'loose'] as const;
const FIT_CATEGORIES = ['top', 'bottom', 'dress', 'outerwear'];

export const needsFit = (category: string): boolean => FIT_CATEGORIES.includes(category);

/** Message for the forms; null when no fit is needed or a known one is chosen. */
export function fitError(category: string, fit: string | null | undefined): string | null {
  if (!needsFit(category)) return null;
  return fit && (FITS as readonly string[]).includes(fit) ? null : 'Pick a fit (slim, regular or loose).';
}
