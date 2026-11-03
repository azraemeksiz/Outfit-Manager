import { itemColors } from './colorHarmony';
import type { Item } from './types';

/**
 * How loud the prints of an outfit are. A patterned piece weighs 1 (shoes 0.5); a patterned piece
 * with three or more colours in its photo (animal print, camouflage, tie-dye) is louder: +0.5.
 * Counting only the flag treated one polka-dot top and a leopard coat the same.
 * The colour count is a rough proxy until pieces carry a real print type.
 */
export const LOUD_COLOR_COUNT = 3;
export const LOUD_EXTRA = 0.5;
export const SHOES_WEIGHT = 0.5;

export function patternLoad(items: Item[]): number {
  let load = 0;
  for (const item of items) {
    if (!item.is_patterned) continue;
    load += item.category === 'shoes' ? SHOES_WEIGHT : 1;
    if (itemColors(item).length >= LOUD_COLOR_COUNT) load += LOUD_EXTRA;
  }
  return load;
}
