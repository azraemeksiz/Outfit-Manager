import { describe, expect, it } from 'vitest';
import { lookContext } from './looks';
import { diagnoseEmpty, filterItems, generateOutfitCombinations } from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item } from './types';

/** User remark 2026-12-19: Streetwear sometimes looks like Everyday. Every outfit needs a street piece or a loose one. */
let nextId = 1;
const piece = (category: string, type: string, fit: string | null = 'regular', color = '#111111'): Item => ({
  id: nextId++, name: type, category, type, selected_color: color, colors: [color], fit: category === 'shoes' ? null : fit,
  seasons: [], status: 'Clean', occasions: [], is_patterned: false
});
const ctx: RecommenderContext = {
  ...lookContext('streetwear'), temperature: 20, coldThreshold: 11, heatThreshold: 25, lightOuterwearMax: 17,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] }, wornHistory: [], now: new Date('2026-12-19T12:00:00').getTime()
};
const count = (...items: Item[]) => generateOutfitCombinations(filterItems([...items, piece('shoes', 'sneakers')], ctx), ctx).length;

describe('Streetwear is not Everyday', () => {
  it('regular basics with regular jeans are Everyday, whatever their colour', () => {
    for (const top of ['tshirt', 'longsleeve', 'tank']) for (const color of ['#111111', '#d62828'])
      expect(count(piece('top', top, 'regular', color), piece('bottom', 'jeans')), `${top} ${color}`).toBe(0);
  });
  it('one loose piece makes it, on top or below', () => {
    expect(count(piece('top', 'tshirt', 'loose'), piece('bottom', 'jeans'))).toBe(1);
    expect(count(piece('top', 'tank', 'slim'), piece('bottom', 'jeans', 'loose'))).toBe(1);
    expect(count(piece('top', 'shirt', 'regular'), piece('bottom', 'jeans', 'loose'))).toBe(1);
  });
  it('so does a street piece in any fit', () => {
    for (const top of ['hoodie', 'sweatshirt']) expect(count(piece('top', top), piece('bottom', 'jeans')), top).toBe(1);
    for (const bottom of ['cargo', 'sweatpants', 'denim-shorts']) expect(count(piece('top', 'tshirt'), piece('bottom', bottom)), bottom).toBe(1);
  });
  it('an empty list says what to add', () => {
    expect(diagnoseEmpty([piece('top', 'tshirt'), piece('bottom', 'jeans')], ctx).message).toMatch(/loose/);
  });
});
