import { describe, expect, it } from 'vitest';
import { filterItems, generateOutfitCombinations, isWarmTop } from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item } from './types';

let nextId = 1;
const item = (over: Partial<Item> & Pick<Item, 'category'>): Item => ({
  id: nextId++,
  name: `${over.category}-${nextId}`,
  status: 'Clean',
  seasons: ['all-season'],
  occasions: [],
  is_patterned: false,
  selected_color: '#808080',
  ...over
});

// Cold threshold 15, heat 25: a light jacket is added from 15 to 20 degrees, a coat below 15.
const ctxAt = (temperature: number): RecommenderContext => ({
  occasion: '',
  temperature,
  coldThreshold: 15,
  heatThreshold: 25,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] },
  wornHistory: [],
  now: new Date('2026-04-15T12:00:00').getTime()
});

const suggest = (items: Item[], ctx: RecommenderContext) =>
  generateOutfitCombinations(filterItems(items, ctx), ctx);

const hasOuterwear = (s: { items: Item[] }) => s.items.some((i) => i.category === 'outerwear');
const usesTop = (s: { items: Item[] }, top: Item) => s.items.some((i) => i.id === top.id);

describe('a warm top and a light jacket', () => {
  const tee = item({ category: 'top', seasons: ['summer', 'spring-fall'] });
  const knit = item({ category: 'top', seasons: ['winter', 'spring-fall'] });
  const jeans = item({ category: 'bottom' });
  const jacket = item({ category: 'outerwear', seasons: ['spring-fall'] });
  const closet = [tee, knit, jeans, jacket];

  it('adds the light jacket to a light top (t-shirt) in spring', () => {
    const withTee = suggest(closet, ctxAt(17)).filter((s) => usesTop(s, tee));
    expect(withTee.length).toBeGreaterThan(0);
    for (const s of withTee) expect(hasOuterwear(s)).toBe(true);
  });

  it('leaves the jacket off a warm top (sweater) in the same weather', () => {
    const withKnit = suggest(closet, ctxAt(17)).filter((s) => usesTop(s, knit));
    expect(withKnit.length).toBeGreaterThan(0);
    for (const s of withKnit) expect(hasOuterwear(s)).toBe(false);
  });

  it('still wants a coat on a warm top when it is cold (below the cold threshold)', () => {
    const coat = item({ category: 'outerwear', seasons: ['winter'] });
    const result = suggest([knit, jeans, coat], ctxAt(8));
    expect(result.length).toBeGreaterThan(0);
    for (const s of result) expect(hasOuterwear(s)).toBe(true);
  });

  it('treats an untagged or all-season top as light (it gets the jacket)', () => {
    const plain = item({ category: 'top', seasons: ['all-season'] });
    const result = suggest([plain, jeans, jacket], ctxAt(17));
    expect(result.length).toBeGreaterThan(0);
    for (const s of result) expect(hasOuterwear(s)).toBe(true);
  });

  it('does not change dresses: they keep the light jacket', () => {
    const dress = item({ category: 'dress' });
    const result = suggest([dress, jacket], ctxAt(17));
    expect(result.length).toBeGreaterThan(0);
    for (const s of result) expect(hasOuterwear(s)).toBe(true);
  });
});

describe('isWarmTop', () => {
  it('is warm only for a top tagged winter without summer or all-season', () => {
    expect(isWarmTop(item({ category: 'top', seasons: ['winter'] }))).toBe(true);
    expect(isWarmTop(item({ category: 'top', seasons: ['winter', 'spring-fall'] }))).toBe(true);
    expect(isWarmTop(item({ category: 'top', seasons: ['spring-fall'] }))).toBe(false); // long-sleeve top
    expect(isWarmTop(item({ category: 'top', seasons: ['summer', 'spring-fall'] }))).toBe(false); // t-shirt
    expect(isWarmTop(item({ category: 'top', seasons: ['all-season'] }))).toBe(false);
    expect(isWarmTop(item({ category: 'top', seasons: [] }))).toBe(false);
    expect(isWarmTop(item({ category: 'top', seasons: ['winter', 'all-season'] }))).toBe(false);
  });
});
