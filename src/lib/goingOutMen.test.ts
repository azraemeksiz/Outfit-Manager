import { describe, expect, it } from 'vitest';
import { lookContext } from './looks';
import { filterItems, generateOutfitCombinations } from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item } from './types';

/**
 * Going out for a man's wardrobe (user report 2026-12-14): an outfit must hold a piece the look likes, and the list
 * held only shirts. Now a fine knit counts too (a leather jacket already did); shorts stay allowed.
 */
let nextId = 1;
const piece = (category: string, type: string, color: string, over: Partial<Item> = {}): Item => ({
  id: nextId++, name: `${type} ${color}`, category, type, selected_color: color, colors: [color],
  fit: category === 'shoes' ? null : 'regular', seasons: ['all-season'], status: 'Clean', occasions: [], is_patterned: false, ...over
});
const ctx = (temperature: number): RecommenderContext => ({
  ...lookContext('out'), temperature, coldThreshold: 10, heatThreshold: 25, lightOuterwearMax: 18,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] }, wornHistory: []
});
const run = (items: Item[], t = 20) => generateOutfitCombinations(filterItems(items, ctx(t)), ctx(t));

describe('Going out for a man', () => {
  const closet = [
    piece('top', 'tshirt', '#f5f5f5'), piece('top', 'knit', '#1b2a4a'), piece('top', 'shirt', '#9cc3e6'),
    piece('bottom', 'jeans', '#1f2a44'), piece('bottom', 'casual-trousers', '#d9c3a0'),
    piece('shoes', 'loafers', '#5a3a22'), piece('shoes', 'sneakers', '#f5f5f5')
  ];
  it('a fine knit outfit comes, not only shirts', () => {
    const tops = new Set(run(closet).flatMap((s) => s.items.filter((i) => i.category === 'top').map((i) => i.type)));
    expect(tops.has('knit')).toBe(true);
    expect(tops.has('shirt')).toBe(true);
  });
  it('a T-shirt with jeans comes under a leather jacket', () => {
    const list = run([piece('top', 'tshirt', '#111111'), piece('bottom', 'jeans', '#1f2a44'),
      piece('outerwear', 'leather-jacket', '#111111', { seasons: ['spring-fall'] }), piece('shoes', 'boots', '#111111')], 15);
    expect(list.length).toBeGreaterThan(0);
  });
  it('shorts stay allowed on a hot evening', () => {
    const list = run([piece('top', 'shirt', '#f5f5f5'), piece('bottom', 'shorts', '#d9c3a0', { seasons: ['summer'] }), piece('shoes', 'loafers', '#5a3a22')], 28);
    expect(list.some((s) => s.items.some((i) => i.type === 'shorts'))).toBe(true);
  });
});

describe('Going out stays dressy (check agent 2026-12-14)', () => {
  it('a T-shirt with chinos and sneakers alone is not a going-out outfit', () => {
    expect(run([piece('top', 'tshirt', '#f5f5f5'), piece('bottom', 'casual-trousers', '#d9c3a0'), piece('shoes', 'sneakers', '#f5f5f5')])).toHaveLength(0);
  });
  it('a dress takes heels, not loafers', () => {
    const list = run([piece('dress', 'smart-dress', '#111111'), piece('shoes', 'loafers', '#5a3a22'), piece('shoes', 'heels', '#111111')]);
    expect(list[0].items.find((i) => i.category === 'shoes')?.type).toBe('heels');
  });
});
