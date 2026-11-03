import { describe, expect, it } from 'vitest';
import { classifyColor, scoreOutfitColor } from './colorHarmony';
import { colorShares, scoreOutfitColorForPalette } from './colorStyle';
import type { PaletteProfile } from './colorStyle';
import { STYLES, getStyle } from './styles';
import type { StyleId } from './styles';
import type { Item } from './types';

/**
 * Stage v3 / S3: colour in two layers.
 * 1. Universal rules (every style): the usual harmony types, at most about three colour families.
 * 2. Style palette: how much of the outfit is neutral, how vivid the colour may be, how much clash is forgiven.
 */

let nextId = 1;
const piece = (category: string, color: string | null, over: Partial<Item> = {}): Item => ({
  id: nextId++,
  name: `${category}-${nextId}`,
  category,
  selected_color: color,
  ...over
});

const palette = (id: StyleId): PaletteProfile => getStyle(id)!.palette;
const score = (id: StyleId, items: Item[]) => scoreOutfitColorForPalette(items, palette(id)).score;

const BLACK = '#101010';
const WHITE = '#f5f5f5';
const BEIGE = '#d2b48c';
const MINT = '#a8c5b5'; // muted accent
const RED = '#d62828'; // vivid accent
const BLUE = '#2828d6';
const GREEN = '#28d628';

describe('near-neutral colours (camel, olive, khaki)', () => {
  it.each([
    ['camel', '#b08d5b'],
    ['olive drab', '#5d6b3c'],
    ['khaki', '#8a8560'],
    ['beige', '#d2b48c']
  ])('%s counts as a neutral', (_name, hex) => {
    expect(classifyColor(hex)?.kind).toBe('neutral');
  });

  it.each([
    ['sage green sneakers', '#b5c99a'],
    ['bright orange', '#e8702a'],
    ['grass green', '#28a028'],
    ['red', '#d62828']
  ])('%s stays a colour', (_name, hex) => {
    expect(classifyColor(hex)?.kind).toBe('chromatic');
  });
});

describe('colorShares', () => {
  it('an all-neutral outfit is 100% neutral with no chromatic part', () => {
    const s = colorShares([piece('top', WHITE), piece('bottom', BLACK)]);
    expect(s.neutral).toBe(1);
    expect(s.vivid).toBeNull();
  });

  it('every piece weighs the same, shoes weigh half', () => {
    const s = colorShares([piece('top', RED), piece('bottom', BLACK), piece('shoes', WHITE)]);
    expect(s.neutral).toBeCloseTo(1.5 / 2.5, 5);
  });

  it('the colours of one piece share its weight', () => {
    const print = piece('top', RED, { colors: [RED, BLACK, WHITE, BEIGE] });
    const s = colorShares([print]);
    expect(s.neutral).toBeCloseTo(0.75, 5);
  });

  it('vivid is the share of the chromatic part that is not soft', () => {
    const s = colorShares([piece('top', RED), piece('bottom', MINT)]);
    expect(s.vivid).toBeCloseTo(0.5, 5);
  });

  it('pieces without a usable colour are ignored', () => {
    expect(colorShares([piece('top', null)]).neutral).toBeNull();
  });
});

describe('scoreOutfitColorForPalette', () => {
  it('without a palette it is the universal harmony score, unchanged', () => {
    const items = [piece('top', RED), piece('bottom', BLACK)];
    expect(scoreOutfitColorForPalette(items, null).score).toBe(scoreOutfitColor(items).score);
    expect(scoreOutfitColorForPalette(items, undefined).harmony).toBe(scoreOutfitColor(items).harmony);
  });

  it('no usable colour is neutral 0.5 with no harmony', () => {
    const r = scoreOutfitColorForPalette([piece('top', null)], palette('minimal'));
    expect(r.score).toBe(0.5);
    expect(r.harmony).toBeNull();
  });

  it('always between 0 and 1 and never 0: a style bans nothing', () => {
    const outfits = [
      [piece('top', RED), piece('bottom', GREEN), piece('shoes', BLUE)],
      [piece('top', BLACK), piece('bottom', WHITE)],
      [piece('top', MINT), piece('bottom', BEIGE), piece('outerwear', RED)]
    ];
    for (const style of STYLES) {
      for (const o of outfits) {
        const s = scoreOutfitColorForPalette(o, style.palette).score;
        expect(s, style.id).toBeGreaterThan(0);
        expect(s, style.id).toBeLessThanOrEqual(1);
      }
    }
  });

  describe('Minimal: mostly neutral, one muted accent', () => {
    const calm = [piece('top', WHITE), piece('bottom', BEIGE), piece('shoes', MINT)];
    const vividAccent = [piece('top', WHITE), piece('bottom', BEIGE), piece('shoes', RED)];
    const allNeutral = [piece('top', WHITE), piece('bottom', BLACK), piece('shoes', WHITE)];
    const loud = [piece('top', RED), piece('bottom', GREEN), piece('shoes', BLUE)];

    it('neutrals + one muted accent scores very high', () => {
      expect(score('minimal', calm)).toBeGreaterThanOrEqual(0.9);
    });

    it('all neutral is as good as the muted accent', () => {
      expect(score('minimal', allNeutral)).toBeGreaterThanOrEqual(0.9);
    });

    it('a vivid accent is allowed but clearly lower than a muted one', () => {
      expect(score('minimal', vividAccent)).toBeLessThan(score('minimal', calm));
      expect(score('minimal', vividAccent)).toBeGreaterThanOrEqual(0.6);
    });

    it('three unrelated vivid colours score low', () => {
      expect(score('minimal', loud)).toBeLessThanOrEqual(0.35);
    });
  });

  describe('Everyday: colour is welcome around a neutral base', () => {
    it('a red top with black jeans and white sneakers is fine', () => {
      const o = [piece('top', RED), piece('bottom', BLACK), piece('shoes', WHITE)];
      expect(score('girl-casual', o)).toBeGreaterThanOrEqual(0.75);
    });

    it('is more forgiving of colour than Minimal', () => {
      const o = [piece('top', RED), piece('bottom', BEIGE), piece('shoes', MINT)];
      expect(score('girl-casual', o)).toBeGreaterThan(score('minimal', o));
    });
  });

  describe('Streetwear: a neutral base with a vivid accent', () => {
    it('an all-black outfit with one vivid accent scores high', () => {
      const o = [piece('top', BLACK), piece('bottom', BLACK), piece('shoes', RED)];
      expect(score('streetwear', o)).toBeGreaterThanOrEqual(0.85);
    });
  });

  describe('Maximalist: colour is wanted, all-neutral is dull', () => {
    const colourful = [piece('top', RED), piece('bottom', GREEN), piece('shoes', BLUE)];
    const allNeutral = [piece('top', WHITE), piece('bottom', BLACK), piece('shoes', WHITE)];

    it('colourful beats all-neutral', () => {
      expect(score('maximalist', colourful)).toBeGreaterThan(score('maximalist', allNeutral));
      expect(score('maximalist', allNeutral)).toBeLessThanOrEqual(0.6);
    });

    it('a clash is forgiven far more than in Minimal', () => {
      expect(score('maximalist', colourful)).toBeGreaterThanOrEqual(0.7);
      expect(score('maximalist', colourful)).toBeGreaterThan(score('minimal', colourful) + 0.3);
    });
  });

  it('every style has a palette with sensible knobs', () => {
    for (const style of STYLES) {
      const { neutralMin, neutralMax, vivid, clash } = style.palette;
      expect(neutralMin, style.id).toBeGreaterThanOrEqual(0);
      expect(neutralMax, style.id).toBeLessThanOrEqual(1);
      expect(neutralMax, style.id).toBeGreaterThanOrEqual(neutralMin);
      expect(vivid, style.id).toBeGreaterThan(0);
      expect(vivid, style.id).toBeLessThanOrEqual(1);
      expect(clash, style.id).toBeGreaterThanOrEqual(0);
      expect(clash, style.id).toBeLessThan(1);
    }
  });
});
