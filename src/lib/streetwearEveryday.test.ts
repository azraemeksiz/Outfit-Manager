import { describe, expect, it } from 'vitest';
import { getLook, lookTypeScore } from './looks';
import type { Item } from './types';

/**
 * Everyday = what anyone would wear day to day. Streetwear = street style: loose T-shirts and trousers, sweatpants,
 * crop tops, jackets and statement pieces. The two must not favour the same things.
 */
let nextId = 1;
const piece = (category: string, type: string, over: Partial<Item> = {}): Item => ({
  id: nextId++, name: type, category, type, selected_color: '#808080', colors: ['#808080'], fit: 'regular', is_patterned: false, ...over
});
const street = getLook('streetwear');
const everyday = getLook('everyday');
const score = (p: Item, look = street) => lookTypeScore([p], look);

describe('Streetwear', () => {
  it('favours loose sweatpants, hoodies, crop tops and jackets', () => {
    for (const [c, t] of [['top', 'hoodie'], ['top', 'tank'], ['outerwear', 'leather-jacket'], ['outerwear', 'denim-jacket'], ['shoes', 'sneakers']]) {
      expect(score(piece(c, t)), t).toBe(1);
    }
    expect(score(piece('bottom', 'sweatpants', { fit: 'loose' }))).toBe(1);
    expect(score(piece('bottom', 'sweatpants', { fit: 'regular' }))).toBeCloseTo(0.6, 6);
    // in the cold: a puffer (never a long coat)
    expect(lookTypeScore([piece('outerwear', 'puffer')], street, 'cold')).toBe(1);
  });

  it('favours a T-shirt or jeans only when they are loose', () => {
    expect(score(piece('top', 'tshirt', { fit: 'loose' }))).toBe(1);
    expect(score(piece('bottom', 'jeans', { fit: 'loose' }))).toBe(1);
    expect(score(piece('bottom', 'casual-trousers', { fit: 'loose' }))).toBe(1);
    expect(score(piece('top', 'tshirt', { fit: 'regular' }))).toBeCloseTo(0.6, 6);
    expect(score(piece('bottom', 'jeans', { fit: 'slim' }))).toBeCloseTo(0.6, 6);
  });

  it('favours a statement piece of any type', () => {
    expect(score(piece('top', 'shirt', { selected_color: '#d62828', colors: ['#d62828'] }))).toBe(1);
    expect(score(piece('top', 'shirt', { is_patterned: true, selected_color: '#d62828', colors: ['#d62828', '#f2c41c'] }))).toBe(1);
    expect(score(piece('top', 'shirt'))).toBeCloseTo(0.6, 6);
  });

  it('leaves out tailored pieces', () => {
    for (const t of ['trousers', 'blazer', 'loafers']) expect(street.exclude, t).toContain(t);
  });
});

describe('Everyday', () => {
  it('favours the plain everyday pieces, whatever the fit', () => {
    for (const [c, t] of [['top', 'tshirt'], ['top', 'longsleeve'], ['top', 'knit'], ['bottom', 'jeans'], ['bottom', 'casual-trousers'], ['dress', 'casual-dress'], ['outerwear', 'cardigan'], ['shoes', 'sneakers']]) {
      expect(score(piece(c, t), everyday), t).toBe(1);
    }
  });

  it('leaves the street pieces neutral', () => {
    for (const [c, t] of [['top', 'hoodie'], ['bottom', 'sweatpants'], ['outerwear', 'leather-jacket']]) {
      expect(score(piece(c, t), everyday), t).toBeCloseTo(0.6, 6);
    }
  });
});

it('the two looks share only sneakers as an unconditional favourite', () => {
  expect(everyday.favored.filter((t) => street.favored.includes(t))).toEqual(['sneakers']);
});
