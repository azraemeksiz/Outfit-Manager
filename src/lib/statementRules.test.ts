import { describe, expect, it } from 'vitest';
import { hasTwoStatementPieces, hasWashedOutPair } from './lookColors';
import { lookContext } from './looks';
import type { LookId } from './looks';
import { computeScore, filterItems, generateOutfitCombinations } from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item } from './types';

/**
 * Found while testing with real outfits: a vivid red trouser with a pink print scored higher than the same trouser
 * with a white T-shirt, and pink or yellow with beige counted as "a neutral with one accent".
 * 1. One statement piece per outfit (not in Maximalist, where that is the point).
 * 2. Beige does not lift a light or yellow warm colour: the two wash each other out.
 */
let nextId = 1;
const piece = (category: string, type: string, colors: string[], over: Partial<Item> = {}): Item => ({
  id: nextId++,
  name: type,
  category,
  type,
  selected_color: colors[0],
  colors,
  fit: category === 'shoes' ? null : 'regular',
  seasons: ['all-season'],
  status: 'Clean',
  occasions: [],
  is_patterned: colors.length > 1,
  ...over
});
const RED = '#d62828';
const PINK = '#f08cb0';
const HOT_PINK = '#e75480';
const YELLOW = '#f2c41c';
const ORANGE = '#f28c28';
const BEIGE = '#d9c3a0';
const WHITE = '#f5f5f5';
const BLACK = '#111111';
const NAVY = '#1a2a4a';
const LIGHT_BLUE = '#8fb8de';

const top = (colors: string[], type = 'knit') => piece('top', type, colors);
const bottom = (colors: string[], type = 'trousers') => piece('bottom', type, colors);
const shoes = () => piece('shoes', 'heels', [BLACK]);
const ctx = (look: LookId): RecommenderContext => ({
  ...lookContext(look),
  temperature: 22,
  coldThreshold: 15,
  heatThreshold: 25,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] },
  wornHistory: [],
  now: new Date('2026-04-15T12:00:00').getTime()
});
const score = (look: LookId, t: Item, b: Item) => computeScore(ctx(look), t, b, null, shoes());

describe('one statement piece per outfit', () => {
  it('a vivid piece with a colourful print, or two vivid pieces, is too much', () => {
    expect(hasTwoStatementPieces([top([HOT_PINK, RED, WHITE]), bottom([RED])])).toBe(true);
    expect(hasTwoStatementPieces([top([YELLOW]), bottom([RED])])).toBe(true);
    expect(hasTwoStatementPieces([top([PINK, WHITE]), bottom([YELLOW, WHITE])])).toBe(true);
  });

  it('one statement piece with calm pieces is fine', () => {
    expect(hasTwoStatementPieces([top([WHITE]), bottom([RED])])).toBe(false);
    expect(hasTwoStatementPieces([top([HOT_PINK, WHITE]), bottom([BLACK])])).toBe(false);
    // a black and white print is no statement in colour
    expect(hasTwoStatementPieces([top([BLACK, WHITE]), bottom([RED])])).toBe(false);
    // darker green with darker blue is calm enough
    expect(hasTwoStatementPieces([top(['#2e8b57']), bottom(['#1f4e9c'])])).toBe(false);
    // bright shoes do not count
    expect(hasTwoStatementPieces([top([RED]), bottom([BLACK]), piece('shoes', 'sneakers', [YELLOW])])).toBe(false);
  });

  it('is off-style in Going out and ranks below the same trousers with a calm top', () => {
    const loud = score('out', top([HOT_PINK, RED, WHITE]), bottom([RED]));
    const calm = score('out', top([WHITE], 'tshirt'), bottom([RED]));
    expect(loud.offStyle).toBe(true);
    expect(loud.total).toBeLessThanOrEqual(69);
    expect(calm.offStyle).toBe(false);
    expect(calm.total).toBeGreaterThan(loud.total);
  });

  it('Maximalist is free to do it', () => {
    expect(score('maximalist', top([HOT_PINK, RED, WHITE]), bottom([RED])).offStyle).toBe(false);
  });
});

describe('beige with a light or yellow warm colour', () => {
  it('washes out', () => {
    expect(hasWashedOutPair([top([PINK]), bottom([BEIGE])])).toBe(true);
    expect(hasWashedOutPair([top([HOT_PINK]), bottom([BEIGE])])).toBe(true);
    expect(hasWashedOutPair([top([YELLOW, WHITE]), bottom([BEIGE])])).toBe(true);
    expect(hasWashedOutPair([top([ORANGE]), bottom([BEIGE])])).toBe(true);
  });

  it('works with white, dark, cool or deep red pieces', () => {
    for (const c of [WHITE, BLACK, NAVY, LIGHT_BLUE, RED]) expect(hasWashedOutPair([top([c]), bottom([BEIGE])]), c).toBe(false);
  });

  it('only the main pieces count: beige shoes do not make a pink top wrong', () => {
    expect(hasWashedOutPair([top([PINK]), bottom([BLACK]), piece('shoes', 'flats', [BEIGE])])).toBe(false);
  });

  it('is off-style in Formal and Everyday', () => {
    expect(score('formal', top([PINK]), bottom([BEIGE])).offStyle).toBe(true);
    expect(score('everyday', top([YELLOW, WHITE], 'tshirt'), bottom([BEIGE], 'casual-trousers')).offStyle).toBe(true);
    expect(score('formal', top([WHITE], 'shirt'), bottom([BEIGE])).offStyle).toBe(false);
  });
});

describe('Going out and Indoor have no style of their own', () => {
  it('a plain outfit is not scored below one with a print', () => {
    const plain = score('out', top([WHITE], 'tshirt'), bottom([BLACK]));
    const print = score('out', top([HOT_PINK, WHITE], 'tshirt'), bottom([BLACK]));
    expect(plain.pattern).toBeGreaterThanOrEqual(print.pattern);
  });
});

describe('in a list', () => {
  it('those outfits come after every good one', () => {
    const red = bottom([RED]);
    const print = top([HOT_PINK, RED, WHITE]);
    const closet = [print, top([WHITE], 'tshirt'), top([BLACK], 'tshirt'), red, bottom([BLACK]), shoes()];
    const list = generateOutfitCombinations(filterItems(closet, ctx('out')), ctx('out'), 6);
    const isLoud = (s: { items: Item[] }) => s.items.some((i) => i.id === red.id) && s.items.some((i) => i.id === print.id);
    // last, or not in the list at all (since a knit is liked by Going out there are enough good outfits)
    expect([-1, list.length - 1]).toContain(list.findIndex(isLoud));
  });
});
