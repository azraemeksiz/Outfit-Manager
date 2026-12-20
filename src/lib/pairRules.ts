import type { LookId } from './looks';
import type { Item } from './types';

/**
 * Garment types that never share an outfit, in any look. Colour and fit cannot see these mismatches
 * (sweatpants with heels, an evening dress with sneakers). The list is a design decision, to be checked
 * with the user test. Adding a rule = adding one row.
 */
const NEVER_TOGETHER: [string, string[]][] = [
  ['sweatpants', ['blazer', 'coat', 'heels', 'loafers', 'flats', 'sandals', 'shirt', 'blouse', 'sleeveless-blouse']],
  ['leggings', ['blazer', 'shirt', 'blouse', 'sleeveless-blouse', 'heels', 'loafers', 'sandals']],
  ['cargo', ['blouse', 'sleeveless-blouse', 'loafers', 'flats', 'heels']],
  // a pencil skirt is neat: a tank is fine in summer, a T-shirt and casual shoes are not
  ['tailored-skirt', ['tshirt', 'sneakers', 'sandals']],
  ['shorts', ['coat', 'puffer', 'boots']],
  ['trousers', ['hoodie', 'sandals', 'slippers']],
  // An evening dress only takes dressy shoes: heels, loafers or flats.
  ['evening-dress', ['sneakers', 'sandals', 'slippers', 'boots', 'puffer', 'denim-jacket']],
  ['tank', ['coat', 'puffer']],
  // a halter top is dressier than a tank: tailored trousers and a long coat are fine
  ['halter', ['puffer', 'sweatpants', 'leggings', 'cargo']],
  // dressy pieces next to sportswear
  ['dressy-top', ['sweatpants', 'leggings', 'cargo']],
  ['party-skirt', ['hoodie', 'polo']],
  // Sandals are for warm days: not with a coat, and not with a sweater or hoodie either.
  ['sandals', ['coat', 'puffer', 'knit', 'hoodie']],
  ['slippers', ['coat', 'puffer']],
  ['hoodie', ['blazer', 'heels']]
];

/** Pairs that only one look leaves out, by the exact type: denim shorts are not meant by 'shorts' here. */
const NEVER_TOGETHER_IN: Partial<Record<LookId, [string, string[]][]>> = {
  everyday: [
    ['sweatpants', ['polo']],
    // slippers are for shorts, sweatpants, leggings or a casual dress
    ['slippers', ['jeans', 'casual-trousers', 'cargo', 'skirt', 'skort', 'smart-dress', 'shirt', 'blouse', 'sleeveless-blouse']]
  ],
  // a party skirt is street style only with a loose T-shirt (see partySkirtClash)
  streetwear: [['party-skirt', ['longsleeve', 'tank', 'shirt', 'knit']]],
  // sport or fabric shorts look thrown together with dressy tops and shoes; denim shorts go with them
  maximalist: [
    ['shorts', ['shirt', 'blouse', 'sleeveless-blouse', 'dressy-top', 'halter', 'heels', 'loafers', 'flats']],
    // a party top belongs to a skirt, jeans or a loud bottom, not to suit trousers; heels do not go under a puffer
    ['trousers', ['dressy-top', 'halter']],
    ['puffer', ['heels']]
  ]
};

/** Types that follow every pair rule of another type. */
const SAME_RULES: Record<string, string> = { 'denim-shorts': 'shorts', sweatshirt: 'hoodie' };
const ruleType = (type: string | null | undefined) => (type ? (SAME_RULES[type] ?? type) : null);

const isPair = (a: string, b: string, x: string, y: string) => (a === x && b === y) || (a === y && b === x);

/** Shorts with a blazer look good when they are not summer-only; Maximalist also takes denim shorts with heels. */
function shortsClash(other: string, shorts: Item, look: LookId | null | undefined, seasonsOf: (i: Item) => string[]): boolean {
  if (look === 'maximalist') return false;
  if (other === 'heels') return true;
  const seasons = seasonsOf(shorts);
  return !seasons.includes('spring-fall') && !seasons.includes('all-season');
}

/** A loose T-shirt over a party skirt is street style; every other look wants the T-shirt closer to the body. */
const partySkirtClash = (tshirt: Item, look: LookId | null | undefined) => (look === 'streetwear') !== (tshirt.fit === 'loose');

/** True when two pieces of the outfit never go together. Pieces without a type are never judged. */
export function typesClash(
  items: Item[],
  look?: LookId | null,
  seasonsOf: (i: Item) => string[] = (i) => (i.seasons ?? []) as string[]
): boolean {
  const ofLook = (look && NEVER_TOGETHER_IN[look]) || [];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = ruleType(items[i].type);
      const b = ruleType(items[j].type);
      if (!a || !b) continue;
      // a tank or crop top tagged for winter is worn with a layer, so it does go under a coat
      const tank = a === 'tank' ? items[i] : b === 'tank' ? items[j] : null;
      if (tank && ['coat', 'puffer'].some((c) => isPair(a, b, 'tank', c)) && seasonsOf(tank).includes('winter')) continue;
      if (NEVER_TOGETHER.some(([x, others]) => others.some((y) => isPair(a, b, x, y)))) return true;
      if (ofLook.some(([x, others]) => others.some((y) => isPair(items[i].type!, items[j].type!, x, y)))) return true;
      if (isPair(a, b, 'tshirt', 'party-skirt') && partySkirtClash(a === 'tshirt' ? items[i] : items[j], look)) return true;
      for (const other of ['heels', 'blazer']) {
        if (isPair(a, b, 'shorts', other) && shortsClash(other, a === 'shorts' ? items[i] : items[j], look, seasonsOf)) return true;
      }
    }
  }
  return false;
}
