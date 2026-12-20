import type { LookId } from './looks';
import type { Item } from './types';

/**
 * Garment types that never share an outfit, in any look. Colour and fit cannot see these mismatches
 * (sweatpants with heels, an evening dress with sneakers). The list is a design decision, to be checked
 * with the user test. Adding a rule = adding one row.
 */
const NEVER_TOGETHER: [string, string[]][] = [
  ['sweatpants', ['blazer', 'coat', 'heels', 'loafers', 'flats', 'sandals', 'shirt', 'blouse', 'sleeveless-blouse']],
  ['leggings', ['blazer', 'shirt', 'blouse', 'sleeveless-blouse', 'heels']],
  ['shorts', ['coat', 'puffer', 'boots']],
  ['trousers', ['hoodie', 'sandals', 'slippers']],
  // An evening dress only takes dressy shoes: heels, loafers or flats.
  ['evening-dress', ['sneakers', 'sandals', 'slippers', 'boots', 'puffer', 'denim-jacket']],
  ['tank', ['coat', 'puffer']],
  // a halter top is dressier than a tank: tailored trousers and a long coat are fine
  ['halter', ['puffer', 'sweatpants', 'leggings', 'cargo']],
  // dressy pieces next to sportswear
  ['dressy-top', ['sweatpants', 'leggings', 'cargo']],
  ['party-skirt', ['hoodie']],
  // Sandals are for warm days: not with a coat, and not with a sweater or hoodie either.
  ['sandals', ['coat', 'puffer', 'knit', 'hoodie']],
  ['slippers', ['coat', 'puffer']],
  ['hoodie', ['blazer', 'heels']]
];

/** Types that follow every pair rule of another type. */
const SAME_RULES: Record<string, string> = { 'denim-shorts': 'shorts', sweatshirt: 'hoodie' };
const ruleType = (type: string | null | undefined) => (type ? (SAME_RULES[type] ?? type) : null);

const isPair = (a: string, b: string, x: string, y: string) => (a === x && b === y) || (a === y && b === x);

/** Shorts with a blazer look good when they are not summer-only; Maximalist also takes shorts with heels. */
function shortsClash(other: string, shorts: Item, look: LookId | null | undefined, seasonsOf: (i: Item) => string[]): boolean {
  if (look === 'maximalist') return false;
  if (other === 'heels') return true;
  const seasons = seasonsOf(shorts);
  return !seasons.includes('spring-fall') && !seasons.includes('all-season');
}

/** True when two pieces of the outfit never go together. Pieces without a type are never judged. */
export function typesClash(
  items: Item[],
  look?: LookId | null,
  seasonsOf: (i: Item) => string[] = (i) => (i.seasons ?? []) as string[]
): boolean {
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = ruleType(items[i].type);
      const b = ruleType(items[j].type);
      if (!a || !b) continue;
      // a tank or crop top tagged for winter is worn with a layer, so it does go under a coat
      const tank = a === 'tank' ? items[i] : b === 'tank' ? items[j] : null;
      if (tank && ['coat', 'puffer'].some((c) => isPair(a, b, 'tank', c)) && seasonsOf(tank).includes('winter')) continue;
      if (NEVER_TOGETHER.some(([x, others]) => others.some((y) => isPair(a, b, x, y)))) return true;
      for (const other of ['heels', 'blazer']) {
        if (isPair(a, b, 'shorts', other) && shortsClash(other, a === 'shorts' ? items[i] : items[j], look, seasonsOf)) return true;
      }
    }
  }
  return false;
}
