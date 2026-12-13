import { describe, expect, it } from 'vitest';
import { scoreOutfitColorForPalette } from './colorStyle';
import { COLOR_FAMILIES, LOOK_COLORS, colorFamily, lookColorScore } from './lookColors';
import { LOOKS, lookContext } from './looks';
import type { LookId } from './looks';
import { computeScore, filterItems, generateOutfitCombinations } from './recommender';
import type { RecommenderContext } from './recommender';
import { getStyle } from './styles';
import type { Item } from './types';

/**
 * Every look has its own colour character: a colour family is liked, neutral or pushed back, never banned.
 * The tables are design decisions based on dress-code and styling guides (weak sources), to be checked by the user test.
 */
let nextId = 1;
const piece = (color: string | string[], category = 'top'): Item => {
  const colors = Array.isArray(color) ? color : [color];
  return { id: nextId++, name: colors[0], category, selected_color: colors[0], colors, fit: 'regular', seasons: ['all-season'], is_patterned: false };
};

const BLACK = '#111111';
const WHITE = '#f5f5f5';
const GREY = '#808080';
const NAVY = '#1a2a4a';
const BEIGE = '#d9c3a0';
const BROWN = '#5a3a22';
const DENIM = '#4a6fa5';
const OLIVE = '#6b6b3a';
const BURGUNDY = '#7a1022';
const RED = '#d62828';
const YELLOW = '#f2c41c';
const LILAC = '#c8a2d8';
const DUSTY = '#9a6a8f';

describe('colour families', () => {
  it.each([
    [BLACK, 'black'], [WHITE, 'white'], [GREY, 'grey'], [NAVY, 'navy'], [BEIGE, 'beige'], [BROWN, 'brown'], [DENIM, 'denim'],
    [OLIVE, 'olive'], [BURGUNDY, 'deep'], [RED, 'red'], [YELLOW, 'bright'], [LILAC, 'pastel'], [DUSTY, 'muted']
  ])('%s is %s', (hex, family) => {
    expect(colorFamily(hex)).toBe(family);
  });

  it('every look has a table of known families, and no family is both liked and pushed back', () => {
    for (const l of LOOKS) {
      const t = LOOK_COLORS[l.id];
      expect(t, l.id).toBeTruthy();
      for (const f of [...t.loves, ...t.avoids]) expect(COLOR_FAMILIES, `${l.id}: ${f}`).toContain(f);
      for (const f of t.loves) expect(t.avoids, `${l.id}: ${f}`).not.toContain(f);
    }
  });
});

describe('look colour score (liked 1, neutral 0.6, pushed back 0.2; a colour counts by how typical it is)', () => {
  it('uses the three levels for typical colours', () => {
    expect(lookColorScore([piece(NAVY)], 'smart')).toBe(1);
    expect(lookColorScore([piece(DENIM)], 'smart')).toBeCloseTo(0.6, 6);
    expect(lookColorScore([piece(YELLOW)], 'smart')).toBeCloseTo(0.2, 1);
  });

  it('shoes weigh half a piece, and a print is split among its colours', () => {
    expect(lookColorScore([piece(NAVY), piece(YELLOW, 'shoes')], 'smart')).toBeCloseTo((1 + 0.5 * 0.2) / 1.5, 2);
    expect(lookColorScore([piece([NAVY, YELLOW])], 'smart')).toBeCloseTo(0.6, 2);
  });

  it('is neutral without a usable colour', () => {
    expect(lookColorScore([], 'smart')).toBeCloseTo(0.6, 6);
  });

  const prefers = (look: LookId, a: string, b: string) => expect(lookColorScore([piece(a)], look), `${look}: ${a} over ${b}`).toBeGreaterThan(lookColorScore([piece(b)], look));

  it('gives each look its own character', () => {
    prefers('everyday', DENIM, YELLOW);
    prefers('smart', BURGUNDY, YELLOW);
    prefers('out', BURGUNDY, LILAC);
    prefers('out', RED, LILAC);
    prefers('formal', NAVY, YELLOW);
    prefers('sport', YELLOW, BROWN);
    prefers('indoor', LILAC, YELLOW);
    prefers('streetwear', YELLOW, LILAC);
    prefers('minimal', BEIGE, RED);
    prefers('maximalist', YELLOW, BLACK);
  });
});

describe('in the outfit score', () => {
  const ctx = (look: LookId): RecommenderContext => ({
    ...lookContext(look),
    temperature: 20,
    coldThreshold: 15,
    heatThreshold: 25,
    userProfile: { patternAffinity: 0.5, colorAffinities: [] },
    wornHistory: [],
    now: new Date('2026-04-15T12:00:00').getTime()
  });
  const colourPoints = (look: LookId, a: string, b: string) =>
    computeScore(ctx(look), piece(a), piece(b, 'bottom'), null, piece(BLACK, 'shoes')).color;

  it('the same burgundy and navy outfit earns more colour points in Smart than in Maximalist', () => {
    expect(colourPoints('smart', BURGUNDY, NAVY)).toBeGreaterThan(colourPoints('maximalist', BURGUNDY, NAVY));
  });

  it('bright colours earn more in Sport and Maximalist than in Minimal', () => {
    expect(colourPoints('sport', YELLOW, BLACK)).toBeGreaterThan(colourPoints('minimal', YELLOW, BLACK));
    expect(colourPoints('maximalist', YELLOW, RED)).toBeGreaterThan(colourPoints('minimal', YELLOW, RED));
  });

  it('nothing is banned: a pushed-back colour still gets points', () => {
    expect(colourPoints('formal', YELLOW, RED)).toBeGreaterThan(0);
  });

  it('two bright opposites and two warm colours are only held against the calm looks', () => {
    const opposite = (id: 'everyday' | 'streetwear' | 'smart' | 'minimal') =>
      scoreOutfitColorForPalette([piece(RED), piece('#28c040', 'bottom')], getStyle(id)!.palette).harmony;
    expect(opposite('everyday')).toBe('complementary-loud');
    const loud = [piece(RED), piece('#28c040', 'bottom'), piece(BLACK, 'shoes')];
    const soft = [piece(BURGUNDY), piece('#1f9e5c', 'bottom'), piece(BLACK, 'shoes')];
    const gap = (id: 'everyday' | 'streetwear' | 'smart' | 'minimal') =>
      scoreOutfitColorForPalette(soft, getStyle(id)!.palette).score - scoreOutfitColorForPalette(loud, getStyle(id)!.palette).score;
    expect(gap('smart')).toBeGreaterThan(gap('everyday'));
    expect(gap('minimal')).toBeGreaterThan(gap('streetwear'));
  });

  describe('Minimal keeps its main pieces quiet', () => {
    const outfit = (look: LookId, top: string, bottom: string, shoes = BLACK) =>
      computeScore(ctx(look), piece(top), piece(bottom, 'bottom'), null, piece(shoes, 'shoes'));

    it('a vivid red or bright main piece is off-style in Minimal', () => {
      for (const [top, bottom] of [[WHITE, RED], [YELLOW, BLACK]]) {
        const r = outfit('minimal', top, bottom);
        expect(r.offStyle, `${top} ${bottom}`).toBe(true);
        expect(r.total).toBeLessThanOrEqual(69);
      }
    });

    it('dark burgundy or a bright pair of shoes stays possible', () => {
      expect(outfit('minimal', WHITE, BURGUNDY).offStyle).toBe(false);
      expect(outfit('minimal', WHITE, BLACK, RED).offStyle).toBe(false);
    });

    it('only Minimal is this strict', () => {
      expect(outfit('smart', WHITE, RED).offStyle).toBe(false);
      expect(outfit('everyday', WHITE, RED).offStyle).toBe(false);
    });

    it('a list shows off-style outfits only after every good one', () => {
      const typed = (color: string, category: string, type: string) => ({ ...piece(color, category), type });
      const red = typed(RED, 'bottom', 'trousers');
      const closet = [
        typed(WHITE, 'top', 'tshirt'), typed(BLACK, 'top', 'tshirt'), typed(GREY, 'top', 'tshirt'),
        typed(BLACK, 'bottom', 'trousers'), typed(BEIGE, 'bottom', 'trousers'), red
      ];
      const c = ctx('minimal');
      const usesRed = (s: { items: Item[] }) => s.items.some((i) => i.id === red.id);
      expect(generateOutfitCombinations(filterItems(closet, c), c, 6).some(usesRed)).toBe(false);
      const all = generateOutfitCombinations(filterItems(closet, c), c, 9);
      expect(all.slice(0, 6).some(usesRed)).toBe(false);
      expect(all.slice(6).every(usesRed)).toBe(true);
    });
  });

  it('Maximalist likes colours of similar lightness; every other look likes light-dark contrast', () => {
    const similar = [piece('#d62828'), piece('#1f9e5c', 'bottom')];
    const contrast = [piece('#f7c6d0'), piece('#3a0f4a', 'bottom')];
    const score = (id: 'maximalist' | 'everyday', items: Item[]) => scoreOutfitColorForPalette(items, getStyle(id)!.palette).score;
    expect(score('maximalist', similar) - score('maximalist', contrast)).toBeGreaterThan(score('everyday', similar) - score('everyday', contrast));
  });
});
