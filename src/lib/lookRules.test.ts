import { describe, expect, it } from 'vitest';
import { GARMENT_TYPES } from './garmentTypes';
import { lookContext } from './looks';
import type { LookId } from './looks';
import { computeScore, diagnoseEmpty, filterItems, generateOutfitCombinations } from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item } from './types';

/** Plan v4 / S2: the recommender with a look: types filter and score, item occasion tags are ignored. */
let nextId = 1;
const piece = (category: string, type: string | null, over: Partial<Item> = {}): Item => ({
  id: nextId++,
  name: type ?? category,
  category,
  type,
  status: 'Clean',
  seasons: ['all-season'],
  occasions: [],
  is_patterned: false,
  selected_color: '#808080',
  ...over
});

const ctx = (look: LookId, temperature = 20): RecommenderContext => ({
  ...lookContext(look),
  temperature,
  coldThreshold: 15,
  heatThreshold: 25,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] },
  wornHistory: [],
  now: new Date('2026-04-15T12:00:00').getTime()
});

const suggest = (items: Item[], c: RecommenderContext) => generateOutfitCombinations(filterItems(items, c), c, 20);
const usedTypes = (items: Item[], c: RecommenderContext) =>
  new Set(suggest(items, c).flatMap((s) => s.items.map((i) => i.type)));

describe('types filter the look, tags do not', () => {
  it('Formal never shows shorts or a tank, even in summer; trousers and a blouse are fine', () => {
    const items = [
      piece('top', 'tank', { occasions: ['Casual'] }),
      piece('top', 'shirt', { occasions: ['Casual'] }),
      piece('bottom', 'shorts', { occasions: ['Casual', 'Work'] }),
      piece('bottom', 'trousers', { occasions: ['Casual'] })
    ];
    const used = usedTypes(items, ctx('formal', 28));
    expect(used.has('tank')).toBe(false);
    expect(used.has('shorts')).toBe(false);
    expect(used.has('shirt')).toBe(true);
    expect(used.has('trousers')).toBe(true);
  });

  it('Formal never shows boots or casual pieces', () => {
    const items = [
      piece('top', 'shirt'),
      piece('top', 'tshirt'),
      piece('bottom', 'trousers'),
      piece('bottom', 'jeans'),
      piece('shoes', 'boots'),
      piece('shoes', 'loafers')
    ];
    const used = usedTypes(items, ctx('formal', 10));
    for (const t of ['boots', 'tshirt', 'jeans']) expect(used.has(t), t).toBe(false);
    for (const t of ['shirt', 'trousers', 'loafers']) expect(used.has(t), t).toBe(true);
  });

  it('an old piece without a type waits until it gets one (decision of 2026-11-21)', () => {
    const items = [piece('top', null), piece('bottom', 'trousers')];
    expect(suggest(items, ctx('formal')).length).toBe(0);
  });

});

describe('the look points (20) come from the types', () => {
  it('trousers + shirt + loafers get the full 20 in Formal; jeans + T-shirt + sneakers get 12', () => {
    const c = ctx('formal');
    const good = computeScore(c, piece('top', 'shirt'), piece('bottom', 'trousers'), null, piece('shoes', 'loafers'));
    const plain = computeScore(c, piece('top', 'tshirt'), piece('bottom', 'jeans'), null, piece('shoes', 'sneakers'));
    expect(good.max.occasion).toBe(20);
    expect(good.occasion).toBe(20);
    expect(plain.occasion).toBe(12);
  });

  it('the same outfit gets different look points in different looks', () => {
    const top = piece('top', 'hoodie', { fit: 'loose' });
    const bottom = piece('bottom', 'sweatpants', { fit: 'loose' });
    const shoes = piece('shoes', 'sneakers');
    const street = computeScore(ctx('streetwear'), top, bottom, null, shoes);
    const formal = computeScore(ctx('formal'), top, bottom, null, shoes);
    expect(street.occasion).toBe(20);
    expect(formal.occasion).toBe(12);
  });
});

describe('shoes and outerwear follow the look too (not only top and bottom)', () => {
  // Same colour everywhere, so only the look can make the difference.
  const base = [piece('top', 'hoodie', { fit: 'loose' }), piece('bottom', 'jeans', { fit: 'loose' })];

  it('Streetwear picks sneakers over loafers, Formal picks loafers over sneakers', () => {
    const sneakers = piece('shoes', 'sneakers');
    const loafers = piece('shoes', 'loafers');
    const shoesIn = (look: LookId, top: Item, bottom = base[1]) =>
      suggest([top, bottom, sneakers, loafers], ctx(look))[0].items.find((i) => i.category === 'shoes')?.type;
    expect(shoesIn('streetwear', base[0])).toBe('sneakers');
    expect(shoesIn('formal', piece('top', 'shirt', { fit: 'regular' }), piece('bottom', 'trousers'))).toBe('loafers');
  });

  it('Streetwear picks a leather jacket over a blazer in the cool range', () => {
    const blazer = piece('outerwear', 'blazer', { seasons: ['spring-fall'] });
    const leather = piece('outerwear', 'leather-jacket', { seasons: ['spring-fall'] });
    // a T-shirt: a hoodie is warm enough alone in the cool range (since 2026-12-14 judged by its type)
    const res = suggest([piece('top', 'tshirt', { fit: 'loose' }), base[1], blazer, leather], ctx('streetwear', 17));
    expect(res[0].items.find((i) => i.category === 'outerwear')?.type).toBe('leather-jacket');
  });
});

describe('fit per look (silhouette points)', () => {
  const outfit = (fit: string) => [piece('top', 'tshirt', { fit }), piece('bottom', 'jeans', { fit })] as const;

  it('Streetwear: only a loose bottom earns fit points', () => {
    const c = ctx('streetwear');
    const s = (fit: string) => computeScore(c, outfit(fit)[0], outfit(fit)[1], null, null).silhouette;
    expect([s('loose'), s('regular'), s('slim')]).toEqual([15, 0, 0]);
  });

  it('Night out and Formal have fit points too (they have no style of their own)', () => {
    for (const look of ['out', 'formal'] as const) {
      const r = computeScore(ctx(look), piece('top', 'shirt', { fit: 'slim' }), piece('bottom', 'trousers', { fit: 'slim' }), null, null);
      expect(r.max.silhouette, look).toBe(15);
    }
  });

  it('Sport gives every fit the same', () => {
    const sport = (fit: string) =>
      computeScore(ctx('sport'), piece('top', 'tshirt', { fit }), piece('bottom', 'shorts', { fit }), null, null).silhouette;
    expect(sport('slim')).toBe(sport('loose'));
  });
});

describe('looks give clearly different lists (one typed closet, same colour everywhere)', () => {
  const fits: Record<string, string> = { hoodie: 'loose', sweatpants: 'loose', shirt: 'slim', leggings: 'slim', tank: 'slim', longsleeve: 'slim' };
  // A dry day, so the raincoat stays out.
  // The order of equal outfits turns with the date (daily rotation), so the overlap is judged over two weeks.
  const closet = (Object.entries(GARMENT_TYPES) as [string, { id: string }[]][]).flatMap(([category, list]) =>
    list.filter((t) => t.id !== 'raincoat').map((t) => piece(category, t.id, { fit: category === 'shoes' ? null : (fits[t.id] ?? 'regular') }))
  );
  const DAYS = 14;
  const top5 = (look: LookId, day: number) => {
    const c = { ...ctx(look, 18), now: new Date('2026-04-15T12:00:00').getTime() + day * 86400000 };
    return new Set(generateOutfitCombinations(filterItems(closet, c), c, 5).map((s) => s.items.map((i) => i.type).join('+')));
  };
  const shared = (a: LookId, b: LookId) => {
    let total = 0;
    for (let d = 0; d < DAYS; d++) {
      const other = top5(b, d);
      total += [...top5(a, d)].filter((x) => other.has(x)).length;
    }
    return total / DAYS;
  };

  it('on average two looks share fewer than 2 of their top 5', () => {
    const pairs: [LookId, LookId][] = [['formal', 'everyday'], ['formal', 'out'], ['everyday', 'out'], ['everyday', 'streetwear'], ['everyday', 'sport'], ['sport', 'streetwear']];
    for (const [a, b] of pairs) expect(shared(a, b), `${a} / ${b}`).toBeLessThan(2);
  });
});

describe('empty result', () => {
  it('explains that the pieces do not suit the look', () => {
    const items = [piece('top', 'tank'), piece('bottom', 'shorts')];
    const c = ctx('formal');
    expect(suggest(items, c)).toEqual([]);
    const d = diagnoseEmpty(items, c);
    expect(d.reason).toBe('occasion');
    expect(d.message).toContain('Formal');
  });
});
