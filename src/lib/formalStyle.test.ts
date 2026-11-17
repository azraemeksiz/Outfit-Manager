import { describe, expect, it } from 'vitest';
import { scoreOutfitColorForPalette } from './colorStyle';
import { lookContext } from './looks';
import { getStyle, patternScoreForStyle } from './styles';
import type { Item } from './types';

/**
 * Plan v4: the Formal look gets its own colours. The author's rule: a neutral base (black, white, grey, navy, beige);
 * a vivid colour is fine when it goes with the rest (red with white or black), two loud colours together are not
 * (red with yellow). Little print.
 */
let nextId = 1;
const piece = (color: string, category = 'top', over: Partial<Item> = {}): Item => ({
  id: nextId++,
  name: color,
  category,
  selected_color: color,
  colors: [color],
  is_patterned: false,
  ...over
});
const colour = (items: Item[]) => scoreOutfitColorForPalette(items, getStyle('formal')!.palette).score;

const RED = '#d62828';
const YELLOW = '#f2c94c';
const WHITE = '#f5f5f5';
const BLACK = '#111111';
const GREY = '#808080';

describe('Formal colours', () => {
  it('the Formal look uses the formal style', () => {
    expect(lookContext('formal').style).toBe('formal');
  });

  it('an all-neutral outfit and neutrals with one red accent both score high', () => {
    expect(colour([piece(WHITE), piece(BLACK, 'bottom'), piece(BLACK, 'shoes')])).toBeGreaterThanOrEqual(0.85);
    expect(colour([piece(RED), piece(BLACK, 'bottom'), piece(BLACK, 'shoes')])).toBeGreaterThanOrEqual(0.8);
  });

  it('red with yellow scores clearly below red with white or black', () => {
    const redYellow = colour([piece(RED), piece(YELLOW, 'bottom'), piece(BLACK, 'shoes')]);
    const redWhite = colour([piece(RED), piece(WHITE, 'bottom'), piece(BLACK, 'shoes')]);
    expect(redWhite - redYellow).toBeGreaterThanOrEqual(0.1);
  });

  it('is stricter about colour than Everyday', () => {
    const loud = [piece(RED), piece(YELLOW, 'bottom'), piece(GREY, 'shoes')];
    expect(colour(loud)).toBeLessThan(scoreOutfitColorForPalette(loud, getStyle('everyday')!.palette).score);
  });

  it('tolerates little print: two patterned pieces cost more than in Everyday', () => {
    expect(patternScoreForStyle('formal', 2)).toBeLessThan(patternScoreForStyle('everyday', 2));
    expect(patternScoreForStyle('formal', 0)).toBe(1);
  });
});
