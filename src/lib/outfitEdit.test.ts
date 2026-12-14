import { describe, expect, it } from 'vitest';
import { rankReplacements } from './recommender';
import type { Item } from './types';

/**
 * Editing a saved outfit (2026-12-14): the user taps a piece and gets the other pieces of the same kind from the
 * wardrobe, best match first (colours, print, fit with the rest), without pieces that never go with the rest.
 */
let nextId = 1;
const piece = (category: string, type: string, color = '#808080', over: Partial<Item> = {}): Item => ({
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

describe('replacing a piece of a saved outfit', () => {
  const tee = piece('top', 'tshirt', '#f5f5f5');
  const jeans = piece('bottom', 'jeans', '#1b2a4a');
  const denim = piece('outerwear', 'denim-jacket', '#4a6fa5');
  const sneakers = piece('shoes', 'sneakers', '#f5f5f5');
  const outfit = [tee, jeans, denim, sneakers];

  it('offers only pieces of the same kind that are not in the outfit', () => {
    const beige = piece('outerwear', 'trench', '#d9c3a0');
    const black = piece('outerwear', 'leather-jacket', '#111111');
    const shirt = piece('top', 'shirt', '#ffffff');
    const list = rankReplacements(outfit, denim.id, [...outfit, beige, black, shirt]);
    expect(list.map((r) => r.item.id).sort()).toEqual([beige.id, black.id].sort());
  });

  it('the best match comes first', () => {
    const navyKnit = piece('top', 'knit', '#1b2a4a');
    const loud = piece('top', 'tshirt', '#ff00aa', { is_patterned: true, colors: ['#ff00aa', '#00ff44', '#ffee00'] });
    const list = rankReplacements(outfit, tee.id, [...outfit, loud, navyKnit]);
    expect(list[0].item.id).toBe(navyKnit.id);
  });

  it('pieces that never go with the rest are left out (heels with sweatpants)', () => {
    const sweat = piece('bottom', 'sweatpants', '#808080');
    const heels = piece('shoes', 'heels', '#111111');
    const boots = piece('shoes', 'boots', '#111111');
    const list = rankReplacements([tee, sweat, sneakers], sneakers.id, [tee, sweat, sneakers, heels, boots]);
    expect(list.map((r) => r.item.id)).toEqual([boots.id]);
  });

  it('pieces in the laundry are offered last and marked', () => {
    const dirty = piece('outerwear', 'cardigan', '#d9c3a0', { status: 'Dirty' });
    const clean = piece('outerwear', 'cardigan', '#808080');
    const list = rankReplacements(outfit, denim.id, [...outfit, dirty, clean]);
    expect(list[list.length - 1]).toMatchObject({ item: { id: dirty.id }, inLaundry: true });
  });
});
