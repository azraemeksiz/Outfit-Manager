import { describe, expect, it } from 'vitest';
import { lookContext } from './looks';
import type { LookId } from './looks';
import { filterItems, generateOutfitCombinations } from './recommender';
import type { RecommenderContext } from './recommender';
import type { CalendarEntry, Item } from './types';

/** User request 2026-12-19: with few clothes the same trousers and sweater still make different outfits, day after day. */
let nextId = 1;
const BLACK = '#151515', WHITE = '#f5f5f5', GREY = '#8a8a8a';
const piece = (category: string, type: string, color: string, over: Partial<Item> = {}): Item => ({
  id: nextId++, name: `${type} ${color}`, category, type, selected_color: color, colors: [color], fit: category === 'shoes' ? null : 'regular',
  seasons: [], status: 'Clean', occasions: [], is_patterned: false, ...over
});
const DAY = 86400000;
const START = new Date('2026-12-01T09:00:00').getTime();
const ctx = (look: LookId, temperature: number, over: Partial<RecommenderContext> = {}): RecommenderContext => ({
  ...lookContext(look), temperature, coldThreshold: 11, heatThreshold: 25, lightOuterwearMax: 18,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] }, wornHistory: [], now: START, ...over
});
const run = (items: Item[], c: RecommenderContext) => generateOutfitCombinations(filterItems(items, c), c);
const core = (items: Item[]) => items.filter((i) => ['top', 'bottom', 'dress'].includes(i.category));
const loose = { fit: 'loose' as const };

describe('day after day', () => {
  // two hoodies, a long-sleeve top, two jeans and sweatpants: the closet where one outfit led four days in a row
  const student = () => [
    piece('top', 'tshirt', BLACK, loose), piece('top', 'tshirt', WHITE), piece('top', 'hoodie', GREY, loose), piece('top', 'hoodie', BLACK, loose), piece('top', 'longsleeve', WHITE, { fit: 'slim' }),
    piece('bottom', 'jeans', '#4a6a95'), piece('bottom', 'jeans', BLACK, loose), piece('bottom', 'sweatpants', GREY, loose),
    piece('outerwear', 'puffer', BLACK), piece('shoes', 'sneakers', WHITE), piece('shoes', 'boots', BLACK)
  ];
  const wear = (items: Item[], days: number) => {
    let wornHistory: CalendarEntry[] = [];
    const keys: string[] = [];
    for (let d = 0; d < days; d++) {
      const now = START + d * DAY;
      const first = run(items, ctx('everyday', 8, { now, wornHistory }))[0];
      keys.push(core(first.items).map((i) => i.id).join('-'));
      const date = `2026-12-${String(d + 1).padStart(2, '0')}`;
      wornHistory = [...wornHistory, { date, is_worn: true, outfits: { item_list: first.items } } as unknown as CalendarEntry];
    }
    return keys;
  };
  it('the outfit worn yesterday does not lead again, and any four days bring four different outfits', () => {
    const keys = wear(student(), 14);
    keys.forEach((k, i) => i && expect(k, `day ${i + 1}`).not.toBe(keys[i - 1]));
    for (let i = 0; i + 4 <= keys.length; i++) expect(new Set(keys.slice(i, i + 4)).size, `days ${i + 1}-${i + 4}`).toBe(4);
  });
  it('it stays in the list with its real score: wearing an outfit does not ban it', () => {
    const items = [piece('top', 'knit', BLACK), piece('bottom', 'jeans', GREY), piece('shoes', 'sneakers', WHITE)];
    const wornHistory = [{ date: '2026-11-30', is_worn: true, outfits: { item_list: items } } as unknown as CalendarEntry];
    expect(run(items, ctx('everyday', 18, { wornHistory }))).toHaveLength(1);
  });
});

describe('a full list from few pieces', () => {
  it('six tops and two pairs of trousers make ten different outfits', () => {
    const items = [...[BLACK, WHITE, GREY].flatMap((c) => [piece('top', 'knit', c), piece('top', 'tshirt', c)]), piece('bottom', 'jeans', '#4a6a95'), piece('bottom', 'jeans', BLACK), piece('shoes', 'sneakers', WHITE)];
    const list = run(items, ctx('everyday', 19));
    expect(list).toHaveLength(10);
    expect(new Set(list.map((s) => core(s.items).map((i) => i.id).join('-'))).size).toBe(10);
  });
});

describe('Streetwear', () => {
  it('loose on loose leads, then a loose bottom with another top, then the rest', () => {
    const items = [piece('top', 'hoodie', BLACK, loose), piece('top', 'hoodie', BLACK), piece('bottom', 'jeans', GREY, loose), piece('bottom', 'jeans', GREY), piece('shoes', 'sneakers', WHITE)];
    const list = run(items, ctx('streetwear', 15));
    const fits = list.map((s) => core(s.items).map((i) => i.fit).join('+'));
    expect(fits.slice(0, 2)).toEqual(['loose+loose', 'regular+loose']);
    expect(list[0].score).toBeGreaterThan(list[1].score);
    expect(list[1].score).toBeGreaterThan(list[2].score);
  });
});

describe('Formal: a plain sweater', () => {
  const rest = () => [piece('bottom', 'casual-trousers', '#c9b48f'), piece('shoes', 'loafers', BLACK)];
  it('black, white and grey go with chinos at any temperature and with any coat', () => {
    for (const c of [BLACK, WHITE, GREY]) {
      expect(run([piece('top', 'knit', c), ...rest()], ctx('formal', 19)), c).toHaveLength(1);
      expect(run([piece('top', 'knit', c), ...rest(), piece('outerwear', 'coat', BLACK)], ctx('formal', 5)), c).toHaveLength(1);
    }
  });
  it('a pink, bright blue or printed one does not, and a shirt still comes first', () => {
    for (const k of [piece('top', 'knit', '#f2a7bd'), piece('top', 'knit', '#2f6fd6'), piece('top', 'knit', GREY, { is_patterned: true })]) expect(run([k, ...rest()], ctx('formal', 19))).toHaveLength(0);
    const list = run([piece('top', 'knit', BLACK), piece('top', 'shirt', WHITE), ...rest()], ctx('formal', 19));
    expect(list.map((s) => s.items[0].type)).toEqual(['shirt', 'knit']);
  });
});
