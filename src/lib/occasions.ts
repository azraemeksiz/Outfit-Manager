import type { Item } from './types';

/**
 * Occasions. The stored values are the tag names; the app shows friendly labels.
 * They are the item tags (where a piece MAY be worn); the page picks a look (looks.ts) that filters on one of them.
 * Going out also accepts Party and Casual pieces; Work/School accepts only Work and Formal (plan v4 / S1).
 */
export const OCCASIONS = ['Casual', 'Work', 'Out', 'Party', 'Formal', 'Sport', 'Indoor'] as const;

const LABELS: Record<string, string> = {
  Casual: 'Casual',
  Work: 'Work/School',
  Out: 'Going out',
  Party: 'Party',
  Formal: 'Formal',
  Sport: 'Sport',
  Indoor: 'Indoor'
};

/** Label of an occasion value; the empty value means no occasion was chosen. */
export function occasionLabel(occasion: string): string {
  return occasion ? (LABELS[occasion] ?? occasion) : 'Any';
}

/** The tags a piece may carry to suit an occasion (the occasion's own tag first). */
const ACCEPTS: Record<string, string[]> = {
  Casual: ['Casual'],
  // Plan v4 / S1: no longer Casual (casual shorts and tank tops came up for work and school).
  Work: ['Work', 'Formal'],
  Out: ['Out', 'Party', 'Casual'],
  Party: ['Party'],
  Formal: ['Formal'],
  Sport: ['Sport'],
  Indoor: ['Indoor']
};

export type OccasionMatch = 'exact' | 'compatible' | 'untagged' | 'none';

/**
 * How a piece's occasion tags relate to an occasion: its own tag (exact), a tag that suits it (compatible),
 * no tags at all (untagged: fits anywhere, never banned), or tags for other occasions only (none).
 */
export function occasionMatch(item: Pick<Item, 'occasions'>, occasion: string): OccasionMatch {
  const tags = item.occasions ?? [];
  if (!tags.length) return 'untagged';
  if (tags.includes(occasion)) return 'exact';
  const accepts = ACCEPTS[occasion] ?? [occasion];
  return tags.some((t) => accepts.includes(t)) ? 'compatible' : 'none';
}

const onlyTagged = (item: Pick<Item, 'occasions'>, tag: string) => {
  const tags = item.occasions ?? [];
  return tags.length > 0 && tags.every((t) => t === tag);
};

/** A sport-only piece and a formal-only piece never belong to the same outfit. */
export function occasionClash(items: Pick<Item, 'occasions'>[]): boolean {
  return items.some((i) => onlyTagged(i, 'Sport')) && items.some((i) => onlyTagged(i, 'Formal'));
}
