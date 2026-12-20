import { describe, expect, it } from 'vitest';
import { GARMENT_TYPES, typesFor } from './garmentTypes';
import { LOOKS, getLook, isPushedBack, lookContext } from './looks';
import type { LookId } from './looks';
import { typesClash } from './pairRules';
import { filterItems, generateOutfitCombinations } from './recommender';
import type { RecommenderContext } from './recommender';
import { scoreTypes } from './typeGuess';
import type { Item } from './types';

/** The table of what goes with what, agreed with the author on 2026-12-20. */
const t = (type: string, fit = 'regular') => ({ id: 1, name: type, category: 'top', type, fit }) as Item;
const ALL = LOOKS.map((l) => l.id);
const clash = (a: string, b: string, look: LookId) => typesClash([t(a), t(b)], look);

describe('never together, in every look', () => {
  it.each([
    ['leggings', ['loafers', 'sandals', 'shirt', 'dressy-top']],
    ['cargo', ['blouse', 'sleeveless-blouse', 'loafers', 'flats', 'heels']],
    ['tailored-skirt', ['tshirt', 'sneakers', 'sandals']],
    ['party-skirt', ['polo']]
  ] as [string, string[]][])('%s', (a, others) => {
    for (const b of others) for (const l of ALL) expect(clash(a, b, l), `${a} + ${b} in ${l}`).toBe(true);
  });
  it('but leggings with a polo or ballet flats, and a pencil skirt with a tank, a shirt or loafers are fine', () => {
    for (const [a, b] of [['leggings', 'polo'], ['leggings', 'flats'], ['tailored-skirt', 'tank'], ['tailored-skirt', 'shirt'], ['tailored-skirt', 'loafers']]) expect(clash(a, b, 'maximalist'), `${a} + ${b}`).toBe(false);
  });
});

describe('only in some looks', () => {
  it('sweatpants with a polo: Streetwear, not Everyday', () => {
    expect(clash('sweatpants', 'polo', 'streetwear')).toBe(false);
    expect(clash('sweatpants', 'polo', 'everyday')).toBe(true);
  });
  it('Maximalist: no party top with suit trousers, no heels under a puffer (user report 2026-12-20); Night out takes both', () => {
    for (const [a, b] of [['dressy-top', 'trousers'], ['halter', 'trousers'], ['puffer', 'heels']]) {
      const [x, y] = [a, b];
      expect(clash(x, y, 'maximalist'), `${a} + ${b}`).toBe(true);
      expect(clash(x, y, 'out'), `${a} + ${b}`).toBe(false);
    }
    for (const b of ['jeans', 'skirt', 'party-skirt', 'casual-trousers']) expect(clash('dressy-top', b, 'maximalist'), b).toBe(false);
  });
  it('slippers: with shorts or leggings, not with jeans, a skirt or a shirt', () => {
    for (const x of ['jeans', 'casual-trousers', 'skirt', 'shirt', 'smart-dress']) expect(clash('slippers', x, 'everyday'), x).toBe(true);
    for (const x of ['shorts', 'leggings', 'casual-dress', 'tshirt']) expect(clash('slippers', x, 'everyday'), x).toBe(false);
  });
  it('a loose T-shirt with a party skirt: Streetwear only, a closer one elsewhere', () => {
    const pair = (fit: string, l: LookId) => typesClash([t('tshirt', fit), t('party-skirt')], l);
    expect(pair('loose', 'streetwear')).toBe(false);
    expect(pair('regular', 'streetwear')).toBe(true);
    for (const l of ['out', 'maximalist'] as const) {
      expect(pair('loose', l), l).toBe(true);
      expect(pair('regular', l), l).toBe(false);
    }
    expect(clash('party-skirt', 'tank', 'streetwear')).toBe(true);
  });
  it('Maximalist has no leggings or sweatpants; sport shorts take no dressy tops or shoes, denim shorts do', () => {
    expect(getLook('maximalist').exclude).toEqual(expect.arrayContaining(['leggings', 'sweatpants']));
    for (const x of ['blouse', 'sleeveless-blouse', 'halter', 'loafers', 'flats']) {
      expect(clash('shorts', x, 'maximalist'), x).toBe(true);
      expect(clash('denim-shorts', x, 'maximalist'), x).toBe(false);
    }
  });
  it('a smart dress with sneakers stays possible in Everyday', () => expect(clash('smart-dress', 'sneakers', 'everyday')).toBe(false));
  it('Streetwear shows shirts last, loose ones too', () => {
    for (const fit of ['regular', 'loose']) expect(isPushedBack(t('shirt', fit), getLook('streetwear')), fit).toBe(true);
  });
});

describe('the skort', () => {
  it('is picked by hand: the photo model never suggests it', () => {
    expect(typesFor('bottom').some((x) => x.id === 'skort')).toBe(true);
    expect(scoreTypes(Array(512).fill(0.04), 'bottom').some((x) => x.id === 'skort')).toBe(false);
  });
  it('comes up in Everyday, Sport, Streetwear and Maximalist, not in Formal, and not in the cold', () => {
    const piece = (id: number, category: string, type: string, color: string, over = {}): Item => ({ id, name: type, category, type, selected_color: color, colors: [color], fit: category === 'shoes' ? null : 'loose', seasons: [], status: 'Clean', occasions: [], is_patterned: false, ...over });
    const run = (look: LookId, temperature: number) => {
      const bold = look === 'maximalist' ? { is_patterned: true } : {};
      const items = [piece(1, 'top', 'tshirt', look === 'maximalist' ? '#d62828' : '#f5f5f5', bold), piece(2, 'bottom', 'skort', '#111111', bold), piece(3, 'shoes', 'sneakers', '#f5f5f5')];
      const c: RecommenderContext = { ...lookContext(look), temperature, coldThreshold: 11, heatThreshold: 25, userProfile: { patternAffinity: 0.5, colorAffinities: [] }, wornHistory: [], now: new Date('2026-12-20T12:00:00').getTime() };
      return generateOutfitCombinations(filterItems(items, c), c).length;
    };
    for (const l of ['everyday', 'sport', 'streetwear', 'maximalist'] as const) expect(run(l, 28), l).toBe(1);
    expect(run('formal', 28)).toBe(0);
    expect(run('everyday', 5)).toBe(0);
  });
});

it('every type but the hand-picked ones has a text for the photo model', () => {
  const hand = Object.values(GARMENT_TYPES).flatMap((l) => l ?? []).filter((x) => x.pickedByHand).map((x) => x.id);
  expect(hand).toEqual(['skort']);
});

describe('Maximalist in the cold', () => {
  const piece = (id: number, category: string, type: string, color: string, over = {}): Item => ({ id, name: type, category, type, selected_color: color, colors: [color], fit: category === 'shoes' ? null : 'regular', seasons: ['all-season'], status: 'Clean', occasions: [], is_patterned: false, ...over });
  const run = (items: Item[], temperature: number, look: LookId = 'maximalist') => {
    const c: RecommenderContext = { ...lookContext(look), temperature, coldThreshold: 11, heatThreshold: 25, userProfile: { patternAffinity: 0.5, colorAffinities: [] }, wornHistory: [], now: new Date('2026-12-20T12:00:00').getTime() };
    return generateOutfitCombinations(filterItems(items, c), c);
  };
  const coat = () => piece(9, 'outerwear', 'puffer', '#f28c28', { is_patterned: true });
  it('a party top stays at home, unless it is tagged for winter', () => {
    const items = (over = {}) => [piece(1, 'top', 'dressy-top', '#e02030', { is_patterned: true, ...over }), piece(2, 'bottom', 'jeans', '#4a6fa5', { is_patterned: true }), coat()];
    expect(run(items(), 5)).toHaveLength(0);
    expect(run(items(), 20)).toHaveLength(1);
    expect(run(items({ seasons: ['winter'] }), 5)).toHaveLength(1);
    const calm = [piece(1, 'top', 'dressy-top', '#e02030'), piece(2, 'bottom', 'jeans', '#111111'), piece(3, 'outerwear', 'coat', '#111111')];
    expect(run(calm, 5, 'out')).toHaveLength(1);
  });
  it('a loud coat does not stand in for a plain bottom: the daring top and bottom come first', () => {
    const items = [piece(1, 'top', 'knit', '#e02030', { is_patterned: true }), piece(2, 'bottom', 'casual-trousers', '#d9c3a0'), piece(3, 'bottom', 'casual-trousers', '#e61f2c', { last_worn_date: '2026-12-18' }), coat()];
    expect(run(items, 5)[0].items.map((i) => i.id)).toContain(3);
  });
});

describe('hot days (user report 2026-12-20)', () => {
  let id = 100;
  const piece = (category: string, type: string, color: string, over = {}): Item => ({ id: id++, name: type, category, type, selected_color: color, colors: [color], fit: category === 'shoes' ? null : 'regular', seasons: ['all-season'], status: 'Clean', occasions: [], is_patterned: false, ...over });
  const run = (items: Item[], look: LookId, temperature = 30) => {
    const c: RecommenderContext = { ...lookContext(look), temperature, coldThreshold: 11, heatThreshold: 25, userProfile: { patternAffinity: 0.5, colorAffinities: [] }, wornHistory: [], now: new Date('2026-12-20T12:00:00').getTime() };
    return generateOutfitCombinations(filterItems(items, c), c);
  };
  const bottoms = (list: ReturnType<typeof run>) => list.map((s) => s.items.find((i) => i.category === 'bottom')!.id);
  it('Formal still has the trousers of spring and winter, after the summer ones; a winter-only pair stays out', () => {
    const cold = piece('bottom', 'trousers', '#1b2a4a', { seasons: ['winter', 'spring-fall'] }), summer = piece('bottom', 'trousers', '#111111'), wool = piece('bottom', 'trousers', '#808080', { seasons: ['winter'] });
    const rest = [piece('top', 'shirt', '#f5f5f5'), piece('shoes', 'loafers', '#111111')];
    expect(bottoms(run([cold, ...rest], 'formal'))).toEqual([cold.id]);
    expect(bottoms(run([cold, summer, ...rest], 'formal'))).toEqual([summer.id, cold.id]);
    expect(run([wool, ...rest], 'formal')).toHaveLength(0);
    expect(run([cold, ...rest], 'everyday')).toHaveLength(0);
  });
  it('Sport: shorts before long sweatpants', () => {
    const long = piece('bottom', 'sweatpants', '#111111'), shorts = piece('bottom', 'shorts', '#2f6fd6', { last_worn_date: '2026-12-18' });
    expect(bottoms(run([long, shorts, piece('top', 'tshirt', '#f5f5f5'), piece('shoes', 'sneakers', '#f5f5f5')], 'sport'))).toEqual([shorts.id, long.id]);
  });
  it('Streetwear: a loose or printed T-shirt before a plain fitted one, also over a skirt', () => {
    const plain = piece('top', 'tshirt', '#f5f5f5'), loose = piece('top', 'tshirt', '#111111', { fit: 'loose' }), printed = piece('top', 'tshirt', '#808080', { is_patterned: true });
    const list = run([plain, loose, printed, piece('bottom', 'denim-shorts', '#4a6fa5', { fit: 'loose' }), piece('shoes', 'sneakers', '#f5f5f5')], 'streetwear');
    expect(list).toHaveLength(3);
    expect(list[2].items[0].id).toBe(plain.id);
    expect(run([loose, piece('bottom', 'skirt', '#111111'), piece('shoes', 'sneakers', '#f5f5f5')], 'streetwear')[0].scoreBreakdown.silhouette).toBeGreaterThan(8);
  });
});
