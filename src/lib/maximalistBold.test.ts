import { describe, expect, it } from 'vitest';
import { lookContext } from './looks';
import { diagnoseEmpty, filterItems, generateOutfitCombinations } from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item } from './types';

/** User report 2026-12-19: Maximalist showed a black shirt with black trousers. It is for daring outfits, print on print. */
let nextId = 1;
const BLACK = '#151515', WHITE = '#f5f5f5', RED = '#d62828', GREEN = '#1f9d55', PINK = '#f27ab5', DENIM = '#4a6a95';
const piece = (category: string, type: string, colors: string[], printed = false): Item => ({
  id: nextId++, name: `${type} ${colors[0]}${printed ? ' print' : ''}`, category, type, selected_color: colors[0], colors, fit: category === 'shoes' ? null : 'regular',
  seasons: [], status: 'Clean', occasions: [], is_patterned: printed
});
const ctx = (temperature: number): RecommenderContext => ({
  ...lookContext('maximalist'), temperature, coldThreshold: 11, heatThreshold: 25, lightOuterwearMax: 18,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] }, wornHistory: [], now: new Date('2026-12-19T12:00:00').getTime()
});
const run = (items: Item[], t = 20) => generateOutfitCombinations(filterItems(items, ctx(t)), ctx(t));
const redShoes = () => piece('shoes', 'heels', [RED]);
const leopard = () => piece('bottom', 'casual-trousers', ['#b08050', '#3a2a1a'], true);
const loudTop = () => piece('top', 'shirt', ['#e02030', '#e58030', '#6030a0'], true);

describe('Maximalist is never plain', () => {
  it('a black shirt with black trousers stays out, whatever the shoes and the coat', () => {
    const plain = [piece('top', 'shirt', [BLACK]), piece('bottom', 'trousers', [BLACK])];
    expect(run([...plain, redShoes()])).toHaveLength(0);
    expect(run([...plain, redShoes(), piece('outerwear', 'puffer', ['#f28c28'])], 5)).toHaveLength(0);
  });
  it('one plain colour with a neutral is not enough; two colours are', () => {
    expect(run([piece('top', 'shirt', [RED]), piece('bottom', 'jeans', [DENIM]), redShoes()])).toHaveLength(0);
    expect(run([piece('top', 'shirt', [RED]), piece('bottom', 'trousers', [GREEN]), redShoes()])).toHaveLength(1);
  });
  // User report 2026-12-20: a brown-orange printed shirt with black, floral trousers with white, a pink sweater with white: all normal.
  it('one print or one colour with neutrals is a normal outfit, also when the white has a hint of blue', () => {
    const s = [redShoes(), piece('outerwear', 'puffer', [BLACK])];
    expect(run([piece('top', 'shirt', ['#cb8254', '#98532c', '#5f2d17'], true), piece('bottom', 'trousers', [BLACK]), ...s], 5)).toHaveLength(0);
    expect(run([piece('top', 'shirt', [WHITE]), piece('bottom', 'casual-trousers', ['#402020', '#c0c0a0', '#604020'], true), ...s], 5)).toHaveLength(0);
    for (const white of ['#e6e6f2', '#eceaf6']) expect(run([piece('top', 'knit', [PINK]), piece('bottom', 'sweatpants', [white]), ...s], 5), white).toHaveLength(0);
  });
  it('two daring pieces are enough: prints without colour, or a print with a colour', () => {
    expect(run([piece('top', 'shirt', [BLACK, WHITE], true), leopard(), redShoes()])).toHaveLength(1);
    expect(run([piece('top', 'knit', [PINK]), leopard(), redShoes()])).toHaveLength(1);
  });
  it('a pink and green flower jacket lifts one daring piece, not a plain outfit', () => {
    const jacket = () => piece('outerwear', 'puffer', ['#3a9a62', '#ee7fd8', '#e0207a'], true);
    const black = () => piece('bottom', 'trousers', [BLACK]);
    const list = run([piece('top', 'knit', [PINK]), black(), piece('outerwear', 'puffer', [BLACK]), jacket(), redShoes()], 5);
    expect(list).toHaveLength(1);
    expect(list[0].items.find((i) => i.category === 'outerwear')!.is_patterned).toBe(true);
    expect(run([piece('top', 'shirt', [BLACK]), black(), jacket(), redShoes()], 5)).toHaveLength(0);
  });
  it('sport or fabric shorts never come with a shirt, a party top or heels; denim shorts do (user report 2026-12-20)', () => {
    const list = (top: string, bottom: string, shoes: string) =>
      run([{ ...loudTop(), type: top }, { ...leopard(), type: bottom }, piece('shoes', shoes, [RED])], 28).map((s) => s.items.map((i) => i.type).join('+'));
    for (const top of ['shirt', 'dressy-top']) expect(list(top, 'shorts', 'sneakers'), top).toEqual([]);
    expect(list('dressy-top', 'denim-shorts', 'heels')).toEqual(['dressy-top+denim-shorts+heels']);
    expect(list('tank', 'shorts', 'heels')).toEqual(['tank+shorts']); // shown without shoes, the card says so
    expect(list('tank', 'shorts', 'sneakers')).toEqual(['tank+shorts+sneakers']);
    expect(list('shirt', 'denim-shorts', 'heels')).toEqual(['shirt+denim-shorts+heels']);
  });
  it('burgundy is too dark to be daring', () => {
    expect(run([piece('top', 'blouse', ['#5a141c']), leopard(), redShoes()])).toHaveLength(0);
  });
  it('a print in several vivid colours with a plain piece only fills the list', () => {
    const bottoms = [piece('bottom', 'trousers', [BLACK]), piece('bottom', 'trousers', [GREEN]), leopard()];
    const list = run([piece('top', 'knit', ['#e04060', '#e06020'], true), ...bottoms, redShoes()]);
    expect(list.map((s) => s.items[1].id)).toEqual([bottoms[2].id, bottoms[1].id, bottoms[0].id]);
  });
  it('linked colours come first: pink with a pink print before pink with an orange and green one (user report 2026-12-20)', () => {
    const top = piece('top', 'knit', [PINK]), pink = piece('bottom', 'trousers', [PINK]), mixed = piece('bottom', 'trousers', ['#f28c28', GREEN], true), linked = piece('bottom', 'trousers', [PINK, GREEN], true);
    const list = run([top, pink, mixed, linked, redShoes()]).map((s) => s.items[1].id);
    expect(list[0]).toBe(linked.id);
    expect(list).toHaveLength(3); // the jumbled one is only later, not gone
    expect(list[2]).toBe(mixed.id);
  });
  it('print on print leads; a green that the print does not have waits with the neutral', () => {
    const tops = [loudTop()];
    const bottoms = [piece('bottom', 'trousers', [BLACK]), piece('bottom', 'trousers', [GREEN]), leopard()];
    const list = run([...tops, ...bottoms, redShoes()]);
    expect(list).toHaveLength(3);
    expect(list[0].items[1].id).toBe(bottoms[2].id);
    expect(list[0].score).toBeGreaterThan(list[2].score);
  });
  it('a printed dress counts alone, a plain one does not', () => {
    expect(run([piece('dress', 'casual-dress', [RED, WHITE], true), redShoes()])).toHaveLength(1);
    expect(run([piece('dress', 'casual-dress', [RED]), redShoes()])).toHaveLength(0);
    expect(run([piece('dress', 'casual-dress', [BLACK]), redShoes()])).toHaveLength(0);
  });
  it('a colourful jacket is left for a calm one when it makes a daring outfit jumbled', () => {
    const items = [piece('top', 'shirt', ['#e02030', '#f28c28'], true), piece('bottom', 'trousers', [RED]), piece('outerwear', 'puffer', [GREEN, PINK], true), piece('outerwear', 'puffer', [BLACK]), redShoes()];
    expect(run(items, 5)[0].items.find((i) => i.category === 'outerwear')!.is_patterned).toBe(false);
  });
  it('light jeans are not a bright blue piece', () => {
    expect(run([piece('top', 'shirt', ['#b8d0ea']), piece('bottom', 'jeans', ['#8fb0d3']), redShoes()])).toHaveLength(0);
  });
  it('an empty list asks for a print', () => {
    expect(diagnoseEmpty([piece('top', 'shirt', [BLACK]), piece('bottom', 'trousers', [BLACK])], ctx(20)).message).toMatch(/printed/);
  });
});
