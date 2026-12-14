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
  it('Smart never shows shorts or a tank, even in summer; trousers and a T-shirt are fine', () => {
    const items = [
      piece('top', 'tank', { occasions: ['Casual'] }),
      piece('top', 'tshirt', { occasions: ['Casual'] }),
      piece('bottom', 'shorts', { occasions: ['Casual', 'Work'] }),
      piece('bottom', 'trousers', { occasions: ['Casual'] })
    ];
    const used = usedTypes(items, ctx('smart', 28));
    expect(used.has('tank')).toBe(false);
    expect(used.has('shorts')).toBe(false);
    expect(used.has('tshirt')).toBe(true);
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

  it('Indoor never adds a coat (as before)', () => {
    const items = [piece('top', 'hoodie'), piece('bottom', 'sweatpants'), piece('outerwear', 'cardigan')];
    for (const s of suggest(items, ctx('indoor', 5))) expect(s.items.some((i) => i.category === 'outerwear')).toBe(false);
  });
});

describe('the look points (20) come from the types', () => {
  it('trousers + shirt + loafers get the full 20 in Smart; jeans + T-shirt + sneakers get 12', () => {
    const c = ctx('smart');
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
    const minimal = computeScore(ctx('minimal'), top, bottom, null, shoes);
    expect(street.occasion).toBe(20);
    expect(minimal.occasion).toBe(12);
  });
});

describe('shoes and outerwear follow the look too (not only top and bottom)', () => {
  // Same colour everywhere, so only the look can make the difference.
  const base = [piece('top', 'hoodie', { fit: 'loose' }), piece('bottom', 'jeans', { fit: 'loose' })];

  it('Streetwear picks sneakers over loafers, Smart picks loafers over sneakers', () => {
    const sneakers = piece('shoes', 'sneakers');
    const loafers = piece('shoes', 'loafers');
    const shoesIn = (look: LookId, top: Item) =>
      suggest([top, base[1], sneakers, loafers], ctx(look))[0].items.find((i) => i.category === 'shoes')?.type;
    expect(shoesIn('streetwear', base[0])).toBe('sneakers');
    expect(shoesIn('smart', piece('top', 'shirt', { fit: 'regular' }))).toBe('loafers');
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

  it('Streetwear: loose beats regular, regular beats slim', () => {
    const c = ctx('streetwear');
    const s = (fit: string) => computeScore(c, outfit(fit)[0], outfit(fit)[1], null, null).silhouette;
    expect(s('loose')).toBeGreaterThan(s('regular'));
    expect(s('regular')).toBeGreaterThan(s('slim'));
  });

  it('Going out and Formal now have fit points too (they have no style of their own)', () => {
    for (const look of ['out', 'formal'] as const) {
      const r = computeScore(ctx(look), piece('top', 'shirt', { fit: 'slim' }), piece('bottom', 'trousers', { fit: 'slim' }), null, null);
      expect(r.max.silhouette, look).toBe(15);
    }
  });

  it('Indoor has no fit points; Sport gives every fit the same', () => {
    const indoor = computeScore(ctx('indoor'), piece('top', 'hoodie', { fit: 'slim' }), piece('bottom', 'sweatpants', { fit: 'loose' }), null, null);
    expect(indoor.max.silhouette).toBe(0);
    const sport = (fit: string) =>
      computeScore(ctx('sport'), piece('top', 'tshirt', { fit }), piece('bottom', 'shorts', { fit }), null, null).silhouette;
    expect(sport('slim')).toBe(sport('loose'));
  });
});

describe('looks give clearly different lists (one typed closet, same colour everywhere)', () => {
  const fits: Record<string, string> = { hoodie: 'loose', sweatpants: 'loose', shirt: 'slim', leggings: 'slim', tank: 'slim', longsleeve: 'slim' };
  // A dry day, so the raincoat stays out; it is left out before the ids are given, because the daily rotation
  // depends on the ids and the test should not change when a type is added.
  const closet = (Object.entries(GARMENT_TYPES) as [string, { id: string }[]][]).flatMap(([category, list]) =>
    list.filter((t) => t.id !== 'raincoat').map((t) => piece(category, t.id, { fit: category === 'shoes' ? null : (fits[t.id] ?? 'regular') }))
  );
  const top5 = (look: LookId) =>
    new Set(
      generateOutfitCombinations(filterItems(closet, ctx(look, 18)), ctx(look, 18), 5).map((s) =>
        s.items.map((i) => i.type).join('+')
      )
    );
  const shared = (a: LookId, b: LookId) => [...top5(a)].filter((x) => top5(b).has(x)).length;

  it('Smart vs Everyday, Smart vs Formal and Everyday vs Streetwear share at most 1 of their top 5', () => {
    expect(shared('smart', 'everyday')).toBeLessThanOrEqual(1);
    expect(shared('smart', 'formal')).toBeLessThanOrEqual(1);
    expect(shared('everyday', 'streetwear')).toBeLessThanOrEqual(1);
  });
});

describe('empty result', () => {
  it('explains that the pieces do not suit the look', () => {
    const items = [piece('top', 'tank'), piece('bottom', 'shorts')];
    const c = ctx('smart');
    expect(suggest(items, c)).toEqual([]);
    const d = diagnoseEmpty(items, c);
    expect(d.reason).toBe('occasion');
    expect(d.message).toContain('Smart');
  });
});
