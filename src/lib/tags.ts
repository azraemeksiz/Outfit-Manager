import { normalizeSeasons } from './recommender';

/**
 * Season and occasion tags are required: a piece without them passes every weather and every occasion
 * filter, which is how a winter coat ends up in a summer outfit. One list of choices for every form.
 */

export const SEASON_TAGS = ['all-season', 'winter', 'summer', 'spring-fall'] as const;
export const OCCASION_TAGS = ['Formal', 'Casual', 'Sport', 'Party', 'Indoor'] as const;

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

/** Which required tags are missing. Unknown values do not count; old spellings (e.g. "kis") do. */
export function missingTags(item: Taggable): ('seasons' | 'occasions')[] {
  const missing: ('seasons' | 'occasions')[] = [];
  const seasons = item.seasons ?? [];
  if (!seasons.length || !normalizeSeasons({ id: 0, name: '', category: '', seasons }).length) missing.push('seasons');
  const occasions = item.occasions ?? [];
  if (!occasions.some((o) => (OCCASION_TAGS as readonly string[]).includes(o))) missing.push('occasions');
  return missing;
}

export const isTagged = (item: Taggable): boolean => missingTags(item).length === 0;

/** Message for the add/edit forms; null when both are chosen. */
export function tagError(item: Taggable): string | null {
  const missing = missingTags(item);
  if (missing.length === 2) return 'Pick at least one season and one occasion.';
  if (missing[0] === 'seasons') return 'Pick at least one season.';
  if (missing[0] === 'occasions') return 'Pick at least one occasion.';
  return null;
}
