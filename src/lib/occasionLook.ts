import { colorShares } from './colorStyle';
import { patternLoad } from './patternLoad';
import { classifySilhouette } from './silhouette';
import type { Item } from './types';

/**
 * The "look" of an occasion. Tags say where a piece may be worn; the look says what the whole outfit
 * should feel like, so Work/School and Going out do not give the same list.
 *
 * - Work/School: calm and neat. Vivid colour, extra print, a very loose cut and sport-only pieces cost.
 * - Going out: a little more daring. One accent colour is best (flat all-neutral is fine, all-loud is not).
 * - Every other occasion: no look (1), it is decided by the tags alone.
 *
 * Starting values, to be checked with the user test. Result 0..1.
 */
const clamp = (v: number) => Math.max(0, Math.min(1, v));

const sportOnly = (i: Item) => (i.occasions ?? []).length > 0 && (i.occasions ?? []).every((t) => t === 'Sport');

/** Amount of vivid chromatic colour in the outfit (0..1). */
function vividAmount(items: Item[]): number {
  const s = colorShares(items);
  return (1 - (s.neutral ?? 1)) * (s.vivid ?? 0);
}

export function occasionLook(items: Item[], occasion: string): number {
  if (occasion !== 'Work' && occasion !== 'Out') return 1;
  if (!items.length) return 0.5;

  const top = items.find((i) => i.category === 'top') ?? null;
  const bottom = items.find((i) => i.category === 'bottom') ?? null;
  const sil = classifySilhouette(top, bottom);
  const vivid = vividAmount(items);
  const load = patternLoad(items);
  const sportPieces = items.filter(sportOnly).length;

  let look: number;
  if (occasion === 'Work') {
    look = 1 - 1.2 * vivid - 0.25 * Math.max(0, load - 1);
    if (sil === 'oversized') look -= 0.25;
    else if (sil === 'relaxed') look -= 0.1;
  } else {
    // peak at a quarter of the outfit being vivid (one accent piece); flat neutral still 0.6
    const accent = clamp(1 - Math.abs(vivid - 0.25) / 0.25);
    look = 0.6 + 0.4 * accent - 0.25 * Math.max(0, load - 1);
    if (sil === 'oversized') look -= 0.2;
  }
  look -= 0.4 * sportPieces;
  return clamp(look);
}
