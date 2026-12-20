import { describe, expect, it } from 'vitest';
import { lookContext } from './looks';
import { diagnoseEmpty, filterItems, generateOutfitCombinations } from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item } from './types';

/** User report 2026-12-19: Maximalist showed a black shirt with black trousers. It is for daring outfits, print on print. */
let nextId = 1;
const BLACK = '#151515', WHITE = '#f5f5f5', RED = '#d62828', GREEN = '#1f9d55', DENIM = '#4a6a95';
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
  it('a print is enough, also a black and white or a leopard one', () => {
    expect(run([piece('top', 'shirt', [BLACK, WHITE], true), piece('bottom', 'trousers', [BLACK]), redShoes()])).toHaveLength(1);
    expect(run([piece('top', 'tshirt', [WHITE]), leopard(), piece('shoes', 'sneakers', [WHITE])])).toHaveLength(1);
  });
  it('print on print leads, then a print with a colour, then a print with a neutral', () => {
    const tops = [loudTop()];
    const bottoms = [piece('bottom', 'trousers', [BLACK]), piece('bottom', 'trousers', [GREEN]), leopard()];
    const list = run([...tops, ...bottoms, redShoes()]);
    expect(list.map((s) => s.items[1].id)).toEqual([bottoms[2].id, bottoms[1].id, bottoms[0].id]);
    expect(list[0].score).toBeGreaterThan(list[2].score);
  });
  it('a colourful or printed dress counts alone, a black one does not', () => {
    expect(run([piece('dress', 'casual-dress', [RED]), redShoes()])).toHaveLength(1);
    expect(run([piece('dress', 'casual-dress', [BLACK]), redShoes()])).toHaveLength(0);
  });
  it('an empty list asks for a print', () => {
    expect(diagnoseEmpty([piece('top', 'shirt', [BLACK]), piece('bottom', 'trousers', [BLACK])], ctx(20)).message).toMatch(/printed/);
  });
});
