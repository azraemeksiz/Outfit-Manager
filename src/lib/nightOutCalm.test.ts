import { describe, expect, it } from 'vitest';
import { lookContext } from './looks';
import type { LookId } from './looks';
import { lookColorScore } from './lookColors';
import { filterItems, generateOutfitCombinations } from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item } from './types';

/** User report 2026-12-19: Night out led with a bright red coat over black trousers. A coat is the quiet part. */
let nextId = 1;
const RED = '#c8102e', BLACK = '#111111';
const piece = (category: string, type: string, color = BLACK): Item => ({
  id: nextId++, name: `${type} ${color}`, category, type, selected_color: color, colors: [color],
  fit: category === 'shoes' ? null : 'regular', seasons: [], status: 'Clean', occasions: [], is_patterned: false
});
const run = (items: Item[], look: LookId, temperature: number) => {
  const c: RecommenderContext = { ...lookContext(look), temperature, coldThreshold: 11, heatThreshold: 25, lightOuterwearMax: 17, userProfile: { patternAffinity: 0.5, colorAffinities: [] }, wornHistory: [], now: new Date('2026-12-19T12:00:00').getTime() };
  return generateOutfitCombinations(filterItems(items, c), c);
};
const outer = (list: ReturnType<typeof run>) => list.map((s) => s.items.find((i) => i.category === 'outerwear')?.name);
const closet = () => [
  ...['#111111', '#f5f5f5', '#6e1a2a', '#1b2a4a', '#808080'].map((c) => piece('top', 'shirt', c)),
  piece('bottom', 'trousers'), piece('bottom', 'trousers', '#1b2a4a'), piece('bottom', 'trousers', '#808080'), piece('shoes', 'loafers')
];

describe('Night out and Formal: the coat stays quiet', () => {
  for (const look of ['out', 'formal'] as const) {
    it(`${look}: no bright red coat or blazer while a calm one is there, in the whole list`, () => {
      for (const [type, t] of [['coat', 5], ['blazer', 14]] as const) {
        const list = run([...closet(), piece('outerwear', type, RED), piece('outerwear', type, BLACK)], look, t);
        expect(list.length).toBeGreaterThan(5);
        expect(new Set(outer(list)), type).toEqual(new Set([`${type} ${BLACK}`]));
      }
    });
    it(`${look}: when the red coat is the only one, it still comes: nobody goes out without a coat`, () => {
      const list = run([...closet(), piece('outerwear', 'coat', RED)], look, 5);
      expect(list.length).toBeGreaterThan(0);
      expect(outer(list).every((n) => n === `coat ${RED}`)).toBe(true);
    });
  }
  it('red earns look points on a top, not on a coat', () => {
    expect(lookColorScore([piece('top', 'dressy-top', RED)], 'out')).toBeGreaterThan(0.9);
    expect(lookColorScore([piece('outerwear', 'coat', RED)], 'out')).toBeLessThan(0.6);
    expect(lookColorScore([piece('outerwear', 'coat', RED)], 'maximalist')).toBeGreaterThan(0.9);
  });
});

it('Night out: light jeans are a last resort, dark jeans are not', () => {
  const list = run([...['#111111', '#6e1a2a', '#f5f5f5'].map((c) => piece('top', 'shirt', c)), piece('bottom', 'jeans', '#8fb0d6'), piece('bottom', 'jeans', '#1f2a44'), piece('bottom', 'party-skirt'), piece('shoes', 'boots')], 'out', 21);
  const bottoms = list.map((s) => s.items.find((i) => i.category === 'bottom')!.name);
  const light = bottoms.indexOf('jeans #8fb0d6');
  expect(light).toBeGreaterThan(Math.max(bottoms.lastIndexOf('jeans #1f2a44'), bottoms.lastIndexOf(`party-skirt ${BLACK}`)));
});

describe('Night out on a rainy 16 degrees (screenshot 2026-12-19: party top, beige trousers, see-through raincoat, heels)', () => {
  const rainy = (items: Item[]) => {
    const c: RecommenderContext = { ...lookContext('out'), rain: true, temperature: 16, coldThreshold: 11, heatThreshold: 25, lightOuterwearMax: 17, userProfile: { patternAffinity: 0.5, colorAffinities: [] }, wornHistory: [], now: new Date('2026-12-19T12:00:00').getTime() };
    return generateOutfitCombinations(filterItems(items, c), c);
  };
  const tops = () => ['#111111', '#6e1a2a', '#f5f5f5'].map((c) => piece('top', 'dressy-top', c));
  it('beige suit trousers come after dark trousers, dark jeans and skirts', () => {
    const list = rainy([...tops(), piece('bottom', 'trousers', '#d9c3a0'), piece('bottom', 'trousers'), piece('bottom', 'jeans', '#1f2a44'), piece('bottom', 'skirt'), piece('outerwear', 'leather-jacket'), piece('shoes', 'heels')]);
    const beige = list.map((s) => s.items.some((i) => i.name === 'trousers #d9c3a0'));
    expect(beige.slice(0, 9)).not.toContain(true);
  });
  it('no raincoat over evening clothes: the leather jacket comes', () => {
    const list = rainy([...tops(), piece('bottom', 'trousers'), piece('outerwear', 'raincoat', '#f5f5f5'), piece('outerwear', 'leather-jacket'), piece('shoes', 'heels')]);
    expect(new Set(outer(list))).toEqual(new Set([`leather-jacket ${BLACK}`]));
  });
});

describe('Night out: a blazer does not make an evening of any top (screenshot 2026-12-19: flower T-shirt, jeans, blazer, heels)', () => {
  const rest = () => [piece('bottom', 'jeans', '#1f2a44'), piece('outerwear', 'blazer'), piece('shoes', 'heels')];
  it('a printed T-shirt, tank or long-sleeve top never comes, nor a bright T-shirt', () => {
    for (const type of ['tshirt', 'tank', 'longsleeve']) {
      expect(run([{ ...piece('top', type, '#4fd1b5'), is_patterned: true }, ...rest()], 'out', 14), type).toHaveLength(0);
    }
    expect(run([piece('top', 'tshirt', '#4fd1b5'), ...rest()], 'out', 14)).toHaveLength(0);
  });
  it('a plain tank or long-sleeve top under a blazer is fine, in any colour, and not a last resort', () => {
    for (const type of ['tank', 'longsleeve']) for (const color of [BLACK, '#f5f5f5', '#6e1a2a', '#2f6fd6'])
      expect(run([piece('top', type, color), ...rest()], 'out', 14), `${type} ${color}`).toHaveLength(1);
    const list = run([piece('top', 'tank'), piece('top', 'tshirt'), ...rest()], 'out', 14);
    expect(list[0].items.some((i) => i.type === 'tank')).toBe(true);
  });
  it('a plain black T-shirt may, after every dressier top', () => {
    const list = run([piece('top', 'tshirt'), piece('top', 'dressy-top'), piece('top', 'shirt'), ...rest(), piece('bottom', 'skirt')], 'out', 14);
    const tee = list.map((s) => s.items.some((i) => i.type === 'tshirt'));
    expect(tee).toContain(true);
    expect(tee.indexOf(true)).toBeGreaterThan(tee.lastIndexOf(false));
  });
});
