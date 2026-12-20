import { describe, expect, it } from 'vitest';
import { LOOKS, lookContext } from './looks';
import type { LookId } from './looks';
import { diagnoseEmpty, filterItems, generateOutfitCombinations, swapPiece } from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item } from './types';

/**
 * Light and bare pieces when it is not warm (user question 2026-12-19). Cool: the look's jacket goes over them, and
 * without one the card says so. Cold: they stay out, except in Night out, where they go under a long coat.
 */
let nextId = 1;
const piece = (category: string, type: string, seasons: string[] = [], color = '#111111'): Item => ({
  id: nextId++, name: type, category, type, selected_color: color, colors: [color],
  fit: category === 'shoes' ? null : 'regular', seasons, status: 'Clean', occasions: [], is_patterned: false
});
const ctx = (look: LookId, temperature: number): RecommenderContext => ({
  ...lookContext(look), temperature, coldThreshold: 11, heatThreshold: 25, lightOuterwearMax: 17,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] }, wornHistory: [], now: new Date('2026-12-19T12:00:00').getTime()
});
const run = (items: Item[], look: LookId, t: number) => generateOutfitCombinations(filterItems(items, ctx(look, t)), ctx(look, t));
const types = (list: ReturnType<typeof run>) => list.map((s) => s.items.map((i) => i.type));
const boots = () => piece('shoes', 'boots', ['winter', 'spring-fall']);
const coat = () => piece('outerwear', 'coat', ['winter', 'spring-fall']);

describe('cold (below the coat threshold)', () => {
  it('Night out: a halter, satin or sleeveless top goes under a long coat, even when tagged for summer', () => {
    for (const top of ['halter', 'dressy-top', 'sleeveless-blouse'])
      expect(types(run([piece('top', top, ['summer']), piece('bottom', 'trousers'), coat(), boots()], 'out', 5)), top).toEqual([[top, 'trousers', 'coat', 'boots']]);
  });
  it('not without a long coat: no coat or only a puffer gives no outfit', () => {
    const base = () => [piece('top', 'halter', ['summer']), piece('bottom', 'trousers'), boots()];
    expect(run(base(), 'out', 5)).toHaveLength(0);
    expect(run([...base(), piece('outerwear', 'puffer', ['winter'])], 'out', 5)).toHaveLength(0);
  });
  it('without a long coat the empty list asks for one, not for another top', () => {
    const items = [piece('top', 'halter', ['summer']), piece('bottom', 'trousers'), boots()];
    expect(diagnoseEmpty(items, ctx('out', 5)).message).toMatch(/long coat/);
    expect(diagnoseEmpty([piece('top', 'tshirt'), piece('bottom', 'jeans')], ctx('out', 21)).message).not.toMatch(/long coat/);
  });
  it('a satin top without a season tag needs a coat too (a puffer will do), unless it is tagged for winter', () => {
    const rest = () => [piece('bottom', 'trousers'), boots()];
    expect(run([piece('top', 'dressy-top'), ...rest()], 'out', 5)).toHaveLength(0);
    expect(run([piece('top', 'dressy-top'), ...rest(), piece('outerwear', 'puffer', ['winter'])], 'out', 5)).toHaveLength(1);
    expect(run([piece('top', 'dressy-top', ['winter']), ...rest()], 'out', 5)).toHaveLength(1);
  });
  it('a party skirt goes with a covered top and tights, not with a bare top', () => {
    const list = run([piece('top', 'halter'), piece('top', 'longsleeve'), piece('bottom', 'party-skirt'), coat(), boots()], 'out', 5);
    expect(types(list)).toEqual([['longsleeve', 'party-skirt', 'coat', 'boots']]);
    expect(list[0].tightsHint).toBe(true);
  });
  it('a casual skirt or a smart dress goes out in winter too: long coat and tights', () => {
    const skirt = run([piece('top', 'halter'), piece('top', 'shirt'), piece('bottom', 'skirt', ['summer', 'spring-fall']), coat(), boots()], 'out', 5);
    expect(types(skirt)).toEqual([['shirt', 'skirt', 'coat', 'boots']]);
    const dress = run([piece('dress', 'smart-dress', ['summer']), coat(), boots()], 'out', 5);
    expect(types(dress)).toEqual([['smart-dress', 'coat', 'boots']]);
    for (const s of [...skirt, ...dress]) expect(s.tightsHint).toBe(true);
  });
  it('sweatpants, leggings, cargo trousers, hoodies and sweatshirts never appear in Night out, at any temperature', () => {
    const items = [piece('top', 'shirt'), piece('top', 'dressy-top'), piece('top', 'hoodie'), piece('top', 'sweatshirt'), piece('bottom', 'trousers'),
      ...['sweatpants', 'leggings', 'cargo'].map((t) => piece('bottom', t)), coat(), piece('outerwear', 'leather-jacket', ['spring-fall']), boots()];
    for (const t of [-5, 5, 13, 20, 30]) {
      const shown = types(run(items, 'out', t)).flat();
      expect(shown.length, `${t}`).toBeGreaterThan(0);
      for (const x of ['sweatpants', 'leggings', 'cargo', 'hoodie', 'sweatshirt']) expect(shown, `${t}`).not.toContain(x);
    }
  });
  it('in every other look bare tops stay out', () => {
    for (const l of LOOKS.filter((x) => x.id !== 'out')) for (const top of ['tank', 'halter', 'sleeveless-blouse'])
      expect(filterItems([piece('top', top)], ctx(l.id, 5)), `${l.id} ${top}`).toHaveLength(0);
  });
  it('a swap does not break it either', () => {
    const shirt = piece('top', 'shirt'), halter = piece('top', 'halter', ['summer']);
    const c = ctx('out', 5);
    const noCoat = [shirt, piece('bottom', 'trousers'), boots()];
    expect(swapPiece(run(noCoat, 'out', 5)[0], shirt.id, filterItems([...noCoat, halter], c), c)).toBeNull();
  });
});

describe('cool (light jacket weather)', () => {
  const cases: [LookId, string, string, string][] = [
    ['everyday', 'tank', 'jeans', 'denim-jacket'], ['formal', 'sleeveless-blouse', 'trousers', 'blazer'], ['out', 'dressy-top', 'trousers', 'leather-jacket'],
    ['sport', 'tank', 'leggings', 'light-jacket'], ['streetwear', 'tank', 'cargo', 'leather-jacket'], ['maximalist', 'tank', 'jeans', 'leather-jacket']
  ];
  it.each(cases)('%s: %s gets a jacket, and without one the card says so', (look, top, bottom, jacket) => {
    // Maximalist needs a print
    const base = [{ ...piece('top', top, [], look === 'maximalist' ? '#d62828' : '#111111'), is_patterned: look === 'maximalist' }, { ...piece('bottom', bottom), is_patterned: look === 'maximalist' }];
    const dressed = run([...base, piece('outerwear', jacket, ['spring-fall'])], look, 13);
    expect(types(dressed)[0]).toContain(jacket);
    expect(dressed[0].jacketMissing).toBeFalsy();
    expect(run(base, look, 13)[0].jacketMissing).toBe(true);
    expect(run(base, look, 21)[0].jacketMissing).toBeFalsy();
  });
  it('a halter top always has a jacket over it, a blazer or leather jacket first; on a warm day it needs none', () => {
    const base = [piece('top', 'halter', ['summer']), piece('bottom', 'trousers')];
    const others = ['denim-jacket', 'light-jacket', 'cardigan'].map((t) => piece('outerwear', t, ['spring-fall']));
    expect(run(base, 'out', 13)).toHaveLength(0);
    for (const j of ['blazer', 'leather-jacket']) expect(types(run([...base, ...others, piece('outerwear', j, ['spring-fall'])], 'out', 13))[0]).toContain(j);
    expect(run(base, 'out', 21)).toHaveLength(1);
  });
  it('the limits come from the settings of the user, not from fixed degrees', () => {
    const items = [piece('top', 'halter', ['summer']), piece('bottom', 'trousers'), piece('outerwear', 'blazer'), coat()];
    const outer = (cold: number, light: number) => {
      const c = { ...ctx('out', 13), coldThreshold: cold, lightOuterwearMax: light };
      return generateOutfitCombinations(filterItems(items, c), c)[0].items.find((i) => i.category === 'outerwear')?.type;
    };
    expect([outer(15, 20), outer(8, 16), outer(5, 10)]).toEqual(['coat', 'blazer', undefined]);
  });
  it('a sweater needs none', () => expect(run([piece('top', 'knit'), piece('bottom', 'jeans')], 'everyday', 13)[0].jacketMissing).toBeFalsy());
});
