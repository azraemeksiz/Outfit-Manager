import type { Item } from './types';

/**
 * Old occasion tags (Casual, Work, Sport, Formal, ...) stay on pieces in the database. Looks decide by garment type
 * (looks.ts); the only rule that still reads the tags keeps a sport-only and a formal-only piece apart.
 */
const onlyTagged = (item: Pick<Item, 'occasions'>, tag: string) => {
  const tags = item.occasions ?? [];
  return tags.length > 0 && tags.every((t) => t === tag);
};

/** A sport-only piece and a formal-only piece never belong to the same outfit. */
export function occasionClash(items: Pick<Item, 'occasions'>[]): boolean {
  return items.some((i) => onlyTagged(i, 'Sport')) && items.some((i) => onlyTagged(i, 'Formal'));
}
