import { describe, expect, it } from 'vitest';
import { lookContext } from './looks';
import type { LookId } from './looks';
import { DAILY_ROTATION_POINTS, MAX_OUTFITS_PER_PIECE, computeScore, diagnoseEmpty, filterItems, generateOutfitCombinations, maxPointsFor } from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item, Suggestion } from './types';

/**
 * How a look builds its list: the look counts for 20 of 100 points, an outfit that does not suit the look is not shown,
 * one bottom appears in at most two outfits, and outfits with almost the same score take turns from day to day.
 */
let nextId = 1;
const piece = (category: string, type: string | null, color = '#808080', over: Partial<Item> = {}): Item => ({
  id: nextId++,
  name: `${type}-${nextId}`,
  category,
  type,
  selected_color: color,
  colors: [color],
  fit: category === 'shoes' ? null : 'regular',
  seasons: ['all-season'],
  status: 'Clean',
  occasions: [],
  is_patterned: false,
  ...over
});
const NOW = new Date('2026-04-15T12:00:00').getTime();
const DAY = 86400000;
const ctx = (look: LookId, now = NOW): RecommenderContext => ({
  ...lookContext(look),
  temperature: 22,
  coldThreshold: 15,
  heatThreshold: 25,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] },
  wornHistory: [],
  now
});
const suggest = (items: Item[], c: RecommenderContext, limit?: number) => generateOutfitCombinations(filterItems(items, c), c, limit);
const key = (s: Suggestion) => s.items.map((i) => i.id).join('-');

describe('points with a look', () => {
  it('the look counts 20; weather and freshness give up 5 each', () => {
    expect(maxPointsFor(ctx('everyday'))).toEqual({ weather: 10, color: 30, pattern: 15, silhouette: 15, history: 10, occasion: 20 });
  });

  it('Indoor has no fit criterion and still sums to 100', () => {
    const m = maxPointsFor(ctx('indoor'));
    expect(m.occasion).toBe(20);
    expect(m.silhouette).toBe(0);
    expect(Object.values(m).reduce((a, b) => a + b, 0)).toBe(100);
  });
});

describe('an outfit that does not suit the look is not shown', () => {
  const tee = () => piece('top', 'tshirt');
  const jeans = () => piece('bottom', 'jeans');
  const sneakers = () => piece('shoes', 'sneakers');

  it('needs at least one main piece the look likes; shoes alone are not enough', () => {
    expect(suggest([tee(), jeans(), sneakers()], ctx('smart'))).toEqual([]);
    expect(suggest([tee(), jeans(), piece('shoes', 'loafers')], ctx('smart'))).toEqual([]);
    expect(suggest([tee(), piece('bottom', 'trousers'), sneakers()], ctx('smart')).length).toBe(1);
  });

  it('Everyday does not take a hoodie with sweatpants; Streetwear does', () => {
    const items = [piece('top', 'hoodie'), piece('bottom', 'sweatpants'), sneakers()];
    expect(suggest(items, ctx('everyday'))).toEqual([]);
    expect(suggest(items, ctx('streetwear')).length).toBe(1);
  });

  it('a look without favourites takes any outfit that is not off-style', () => {
    expect(suggest([piece('top', 'tshirt', '#d62828'), jeans(), sneakers()], ctx('maximalist')).length).toBe(1);
  });

  it('an old piece without a type is left out until it gets one', () => {
    expect(suggest([piece('top', null), jeans(), sneakers()], ctx('smart')).length).toBe(0);
  });

  it('an off-style outfit is not shown, and the empty list says why', () => {
    const items = [piece('top', 'tshirt', '#f5f5f5'), piece('bottom', 'trousers', '#d62828'), piece('shoes', 'loafers', '#111111')];
    const c = ctx('minimal');
    expect(suggest(items, c)).toEqual([]);
    const d = diagnoseEmpty(items, c);
    expect(d.reason).toBe('look');
    expect(d.message).toContain('Minimal');
  });
});

describe('a piece repeats only when the list would stay short', () => {
  const tops = (n: number) => Array.from({ length: n }, () => piece('top', 'tshirt'));
  const bottoms = (n: number) => Array.from({ length: n }, () => piece('bottom', 'jeans'));
  const shoes = () => piece('shoes', 'sneakers');
  const count = (list: Suggestion[], p: Item) => list.filter((s) => s.items.some((i) => i.id === p.id)).length;

  it('with enough pieces nothing repeats', () => {
    const t = tops(12), b = bottoms(12);
    const list = suggest([...t, ...b, shoes()], ctx('everyday'));
    expect(list.length).toBe(10);
    for (const p of [...t, ...b]) expect(count(list, p), p.name).toBeLessThanOrEqual(1);
  });

  it('a medium wardrobe still fills the list, using a piece at most twice', () => {
    const t = tops(8), b = bottoms(6);
    const list = suggest([...t, ...b, shoes()], ctx('everyday'));
    expect(list.length).toBe(10);
    for (const p of [...t, ...b]) expect(count(list, p), p.name).toBeLessThanOrEqual(2);
  });

  it('few suitable pieces: a third use is allowed, never a fourth', () => {
    const t = tops(8), b = bottoms(2);
    const list = suggest([...t, ...b, shoes()], ctx('everyday'));
    expect(MAX_OUTFITS_PER_PIECE).toBe(3);
    expect(list.length).toBe(6);
    for (const p of b) expect(count(list, p), p.name).toBe(3);
  });

  it('the same holds for a top', () => {
    const t = tops(2), b = bottoms(8);
    const list = suggest([...t, ...b, shoes()], ctx('everyday'));
    expect(list.length).toBe(6);
    for (const p of t) expect(count(list, p), p.name).toBe(3);
  });

  it('outfits with fresh pieces come first, repeats at the end of the list', () => {
    const t = tops(4), b = bottoms(4);
    const list = suggest([...t, ...b, shoes()], ctx('everyday'));
    const first = list.slice(0, 4).flatMap((s) => s.items.filter((i) => i.category !== 'shoes').map((i) => i.id));
    expect(new Set(first).size).toBe(8);
  });

  it('the same bottom comes with a different top each time', () => {
    const t = tops(6), b = bottoms(2);
    const list = suggest([...t, ...b, shoes()], ctx('everyday'));
    const pairs = list.map((s) => s.items.filter((i) => i.category !== 'shoes').map((i) => i.id).join('-'));
    expect(new Set(pairs).size).toBe(list.length);
  });
});

describe('the list changes from day to day', () => {
  const closet = [
    ...Array.from({ length: 10 }, () => piece('top', 'tshirt')),
    ...Array.from({ length: 10 }, () => piece('bottom', 'jeans')),
    piece('shoes', 'sneakers')
  ];

  it('stays the same within a day', () => {
    const morning = suggest(closet, ctx('everyday', NOW)).map(key);
    const evening = suggest(closet, ctx('everyday', NOW + 3 * 3600000)).map(key);
    expect(evening).toEqual(morning);
  });

  it('is different on other days', () => {
    const lists = Array.from({ length: 5 }, (_, d) => JSON.stringify(suggest(closet, ctx('everyday', NOW + d * DAY)).map(key)));
    expect(new Set(lists).size).toBeGreaterThan(1);
  });

  it('only outfits of almost the same score take turns, and the shown score is the real one', () => {
    const items = [piece('top', 'tshirt', '#f5f5f5'), piece('top', 'tshirt', '#f2c41c'), piece('bottom', 'jeans'), piece('shoes', 'sneakers')];
    for (let d = 0; d < 7; d++) {
      const c = ctx('everyday', NOW + d * DAY);
      const all = suggest(items, c, 100);
      const best = Math.max(...all.map((s) => s.score));
      expect(all[0].score).toBeGreaterThan(best - DAILY_ROTATION_POINTS - 1);
      for (const s of all) {
        const [top, bottom, shoes] = [s.items.find((i) => i.category === 'top')!, s.items.find((i) => i.category === 'bottom')!, s.items.find((i) => i.category === 'shoes')!];
        expect(s.score).toBe(computeScore(c, top, bottom, null, shoes).total);
      }
    }
  });

  it('without a look nothing rotates', () => {
    const plain = (now: number): RecommenderContext => ({ ...ctx('everyday', now), look: null, style: null, occasion: '' });
    expect(suggest(closet, plain(NOW)).map(key)).toEqual(suggest(closet, plain(NOW + DAY)).map(key));
  });
});
