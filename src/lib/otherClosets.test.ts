import { describe, expect, it } from 'vitest';
import { LOOKS, lookContext } from './looks';
import type { LookId } from './looks';
import { INCOMPLETE_OUTFIT_CAP, diagnoseEmpty, filterItems, generateOutfitCombinations } from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item } from './types';

/** Closets unlike the author's (review of 2026-12-19): small, a man's, without a coat, with one loud piece. */
let nextId = 1;
const BLACK = '#111111', WHITE = '#f5f5f5', GREY = '#808080', NAVY = '#1b2a4a', RED = '#c8102e';
const piece = (category: string, type: string, color = BLACK, over: Partial<Item> = {}): Item => ({
  id: nextId++, name: type, category, type, selected_color: color, colors: [color], fit: category === 'shoes' ? null : 'regular',
  seasons: [], status: 'Clean', occasions: [], is_patterned: false, ...over
});
const ctx = (look: LookId, temperature: number, over: Partial<RecommenderContext> = {}): RecommenderContext => ({
  ...lookContext(look), temperature, coldThreshold: 11, heatThreshold: 25, lightOuterwearMax: 18,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] }, wornHistory: [], now: new Date('2026-12-19T12:00:00').getTime(), ...over
});
const run = (items: Item[], look: LookId, t: number, over: Partial<RecommenderContext> = {}) => generateOutfitCombinations(filterItems(items, ctx(look, t, over)), ctx(look, t, over));
const types = (list: ReturnType<typeof run>) => list.map((s) => s.items.map((i) => i.type).join('+'));

describe('a piece more never costs an outfit', () => {
  it('a pink blazer that fights with a red top is left at home; the outfit stays', () => {
    const base = [piece('top', 'dressy-top', RED), piece('bottom', 'jeans'), piece('shoes', 'heels')];
    expect(run(base, 'out', 18)).toHaveLength(1);
    const list = run([...base, piece('outerwear', 'blazer', '#e85d9a')], 'out', 18);
    expect(types(list)).toEqual(['dressy-top+jeans+heels']);
    expect(list[0].jacketMissing).toBe(true);
  });
  it('a yellow raincoat does not remove the outfits it clashes with', () => {
    const base = [RED, '#2a9d3f', '#2f6fd6'].map((c) => piece('top', 'tshirt', c)).concat([piece('bottom', 'jeans'), piece('outerwear', 'denim-jacket', '#4a6fa5'), piece('shoes', 'sneakers', WHITE)]);
    const before = run(base, 'everyday', 17, { rain: true }).length;
    expect(run([...base, piece('outerwear', 'raincoat', '#f2c41c')], 'everyday', 17, { rain: true }).length).toBeGreaterThanOrEqual(before);
  });
});

describe('Everyday takes ordinary clothes', () => {
  it('a hoodie with leggings, a white tank or shirt with a skirt or shorts', () => {
    const s = piece('shoes', 'sneakers', WHITE);
    expect(run([piece('top', 'hoodie', GREY), piece('bottom', 'leggings'), s], 'everyday', 20)).toHaveLength(1);
    for (const top of ['tank', 'shirt']) for (const bottom of ['skirt', 'denim-shorts'])
      expect(run([piece('top', top, WHITE), piece('bottom', bottom), s], 'everyday', 30), `${top} ${bottom}`).toHaveLength(1);
  });
  it('but not a whole tracksuit', () => {
    for (const top of ['hoodie', 'sweatshirt']) expect(run([piece('top', top), piece('bottom', 'sweatpants'), piece('shoes', 'sneakers')], 'everyday', 20), top).toHaveLength(0);
  });
});

describe('a man with a small closet', () => {
  const closet = () => [
    piece('top', 'knit'), piece('top', 'knit', NAVY), piece('top', 'shirt', WHITE), piece('top', 'tshirt', GREY), piece('top', 'hoodie', GREY),
    piece('bottom', 'trousers'), piece('bottom', 'jeans', '#1f2a44'), piece('bottom', 'casual-trousers', '#d9c3a0'), piece('bottom', 'sweatpants', GREY),
    piece('outerwear', 'coat'), piece('outerwear', 'leather-jacket'), piece('outerwear', 'blazer', NAVY), piece('shoes', 'boots'), piece('shoes', 'sneakers', WHITE), piece('shoes', 'loafers')
  ];
  it('gets outfits in every look, in the cold and on a mild day', () => {
    for (const l of LOOKS.filter((x) => x.id !== 'maximalist')) for (const t of [5, 15]) expect(run(closet(), l.id, t).length, `${l.id} ${t}`).toBeGreaterThan(0);
  });
  it('Night out: a plain dark sweater with dark trousers counts, with jeans or in a bright colour it does not', () => {
    const rest = () => [piece('outerwear', 'coat'), piece('shoes', 'boots')];
    for (const bottom of ['trousers', 'casual-trousers']) expect(run([piece('top', 'knit'), piece('bottom', bottom), ...rest()], 'out', 5), bottom).toHaveLength(1);
    expect(run([piece('top', 'knit'), piece('bottom', 'jeans', '#1f2a44'), ...rest()], 'out', 5)).toHaveLength(0);
    expect(run([piece('top', 'knit', '#f7b6c8'), piece('bottom', 'trousers'), ...rest()], 'out', 5)).toHaveLength(0);
  });
});

describe('weather', () => {
  it('without a coat in the cold an outfit is incomplete, like one without shoes', () => {
    const base = [piece('top', 'shirt', WHITE), piece('bottom', 'trousers'), piece('shoes', 'loafers')];
    const bare = run(base, 'formal', 0)[0];
    expect(bare.outerwearMissing).toBe(true);
    expect(bare.score).toBeLessThanOrEqual(INCOMPLETE_OUTFIT_CAP);
    expect(run([...base, piece('outerwear', 'coat')], 'formal', 0)[0].score).toBeGreaterThan(INCOMPLETE_OUTFIT_CAP);
  });
  it('Formal in the cold: a pencil skirt or a smart dress under a long coat, with tights', () => {
    const rest = [piece('outerwear', 'coat'), piece('shoes', 'heels')];
    for (const items of [[piece('top', 'shirt', WHITE), piece('bottom', 'tailored-skirt')], [piece('dress', 'smart-dress')]]) {
      const list = run([...items, ...rest], 'formal', 5);
      expect(list).toHaveLength(1);
      expect(list[0].tightsHint).toBe(true);
      expect(run([...items, rest[1]], 'formal', 5)).toHaveLength(0);
    }
  });
  it('a crop top tagged Winter goes under the coat; without the tag it stays at home', () => {
    const rest = [piece('bottom', 'jeans'), piece('outerwear', 'puffer'), piece('shoes', 'boots')];
    const list = run([piece('top', 'tank', WHITE, { seasons: ['winter'] }), ...rest], 'everyday', 3);
    expect(types(list)).toEqual(['tank+jeans+puffer+boots']);
    expect(run([piece('top', 'tank', WHITE), ...rest], 'everyday', 3)).toHaveLength(0);
  });
  it('in the rain closed shoes come before sandals and ballet flats', () => {
    const base = [piece('dress', 'smart-dress'), piece('shoes', 'flats'), piece('shoes', 'sandals'), piece('shoes', 'loafers', '#5a3a22')];
    expect(types(run(base, 'formal', 20, { rain: true }))).toEqual(['smart-dress+loafers']);
  });
});

describe('Night out and Streetwear', () => {
  it('a tank with suit trousers works under a blazer', () => {
    expect(run([piece('top', 'tank'), piece('bottom', 'trousers'), piece('outerwear', 'blazer'), piece('shoes', 'heels')], 'out', 16)).toHaveLength(1);
  });
  it('Night out: a printed top never comes with leopard trousers, but each works with a plain piece', () => {
    const leopard = () => piece('bottom', 'casual-trousers', '#b08050', { colors: ['#b08050', '#3a2a1a'], is_patterned: true, fit: 'loose' });
    const printed = (colors: string[]) => piece('top', 'dressy-top', colors[0], { colors, is_patterned: true });
    for (const colors of [['#e02030', '#e07030', '#6030a0'], [BLACK, WHITE]]) {
      expect(run([printed(colors), leopard(), piece('shoes', 'heels')], 'out', 20)).toHaveLength(0);
      expect(run([printed(colors), piece('bottom', 'trousers'), piece('shoes', 'heels')], 'out', 20)).toHaveLength(1);
    }
    expect(run([piece('top', 'dressy-top'), leopard(), piece('shoes', 'heels')], 'out', 20)).toHaveLength(1);
  });
  it('Streetwear: only a loose bottom earns the fit points, the most under a loose top', () => {
    const s = piece('shoes', 'sneakers');
    const points = (topFit: Item['fit'], type: string, fit: Item['fit']) => run([piece('top', 'hoodie', BLACK, { fit: topFit }), piece('bottom', type, BLACK, { fit }), s], 'streetwear', 20)[0].scoreBreakdown;
    for (const type of ['jeans', 'cargo', 'sweatpants', 'casual-trousers']) {
      for (const top of ['slim', 'regular', 'loose'] as const) {
        const loose = points(top, type, 'loose');
        expect(loose.silhouette, type).toBe(top === 'loose' ? loose.max.silhouette : Math.round(loose.max.silhouette * 0.8));
        for (const fit of ['slim', 'regular'] as const) {
          expect(points(top, type, fit).silhouette, `${type} ${fit}`).toBe(0);
          expect(points(top, type, fit).occasion, `${type} ${fit}`).toBeLessThan(loose.occasion);
        }
      }
    }
  });
});

describe('the empty list tells the truth', () => {
  it('the right types in the wrong colours: says it is the colours', () => {
    const items = [piece('top', 'shirt', '#e85d9a'), piece('bottom', 'trousers', '#f28c28')];
    expect(diagnoseEmpty(items, ctx('formal', 20)).message).toMatch(/colours/);
  });
  it('never asks for a piece the closet has', () => {
    const items = [piece('top', 'knit'), piece('bottom', 'jeans'), piece('outerwear', 'leather-jacket'), piece('outerwear', 'coat')];
    expect(diagnoseEmpty(items, ctx('out', 5)).message).not.toMatch(/leather jacket/);
  });
  it('a dress too bare for the cold and no bottom for the look: names both, not the season tags', () => {
    const items = [piece('top', 'shirt'), piece('bottom', 'jeans'), piece('dress', 'casual-dress')];
    const m = diagnoseEmpty([...items, piece('dress', 'smart-dress')], ctx('formal', 5)).message;
    expect(m).not.toMatch(/different season/);
    expect(m).toMatch(/coat/);
  });
  it('Sport and Maximalist name what to add', () => {
    const items = [piece('top', 'shirt'), piece('bottom', 'jeans')];
    expect(diagnoseEmpty(items, ctx('sport', 20)).message).toMatch(/sweatpants/);
    expect(diagnoseEmpty(items, ctx('maximalist', 20)).message).toMatch(/colour/);
  });
});
