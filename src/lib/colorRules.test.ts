import { describe, expect, it } from 'vitest';
import { classifyHarmony, hasWarmPair, scoreOutfitColor } from './colorHarmony';
import { scoreOutfitColorForPalette } from './colorStyle';
import { lookContext } from './looks';
import type { LookId } from './looks';
import { computeScore } from './recommender';
import type { RecommenderContext } from './recommender';
import { getStyle } from './styles';
import type { StyleId } from './styles';
import type { Item } from './types';

/**
 * Plan v4 colour rules (sources: Schloss & Palmer 2011; O'Donovan et al. 2011, see docs/archive/SOURCES.md):
 * 1. Opposite colours are only a problem when BOTH are bright (bright red + bright green). When one of them is
 *    dark, muted or light (burgundy + emerald, yellow + lilac) the pair is fine. Maximalist forgives it anyway.
 * 2. Light-dark contrast between the pieces adds to the colour score.
 * 3. Two different warm colours together (red + yellow, pink + orange) score lower than cool ones (green + blue);
 *    calm looks (Smart, Formal, Minimal) treat such a pair as off-style.
 */
let nextId = 1;
const piece = (color: string, category = 'top'): Item => ({ id: nextId++, name: color, category, selected_color: color, colors: [color] });
const score = (colors: string[]) => scoreOutfitColor(colors.map((c, i) => piece(c, ['top', 'bottom', 'shoes'][i] ?? 'top'))).score;
const harmony = (colors: string[]) => classifyHarmony(colors);

const BRIGHT_RED = '#d62828';
const BRIGHT_GREEN = '#28c040';
const BURGUNDY = '#7a1022';
const EMERALD = '#1f9e5c';
const YELLOW = '#f2c41c';
const LILAC = '#c8a2d8';
const BLUE = '#1f6feb';
const CYAN = '#1fb6eb';
const BLACK = '#111111';
const WHITE = '#f5f5f5';
const GREY = '#808080';

describe('opposite colours: only two bright ones are a problem', () => {
  it('bright red + bright green is a loud opposite pair', () => {
    expect(harmony([BRIGHT_RED, BRIGHT_GREEN])).toBe('complementary-loud');
  });

  it('burgundy (dark) + emerald and yellow + lilac (light) stay ordinary opposites', () => {
    expect(harmony([BURGUNDY, EMERALD])).toBe('complementary');
    expect(harmony([YELLOW, LILAC])).toBe('complementary');
  });

  it('the loud pair scores clearly below the softened ones', () => {
    expect(score([BURGUNDY, EMERALD]) - score([BRIGHT_RED, BRIGHT_GREEN])).toBeGreaterThanOrEqual(0.2);
    expect(score([YELLOW, LILAC]) - score([BRIGHT_RED, BRIGHT_GREEN])).toBeGreaterThanOrEqual(0.2);
  });

  it('Maximalist forgives the loud pair, Minimal does not', () => {
    const loud = [piece(BRIGHT_RED), piece(BRIGHT_GREEN, 'bottom')];
    expect(scoreOutfitColorForPalette(loud, getStyle('maximalist')!.palette).score).toBeGreaterThanOrEqual(0.8);
    expect(scoreOutfitColorForPalette(loud, getStyle('minimal')!.palette).score).toBeLessThan(0.6);
  });
});

describe('light-dark contrast', () => {
  it('black + white scores above grey + grey (both all neutral)', () => {
    expect(score([BLACK, WHITE])).toBeGreaterThan(score([GREY, GREY]));
  });

  it('it is a small term: an all-neutral outfit without contrast still scores well', () => {
    expect(score([GREY, GREY])).toBeGreaterThanOrEqual(0.8);
  });
});

describe('colour audit of 2026-11-19', () => {
  const GREEN = '#2e8b57';
  const NAVY_BLUE = '#1f4e9c';
  const PINK = '#f08cb0';
  const ORANGE = '#f28c28';
  const outfit = (a: string, b: string) => [piece(a), piece(b, 'bottom'), piece(BLACK, 'shoes')];
  const inStyle = (id: StyleId, a: string, b: string) => scoreOutfitColorForPalette(outfit(a, b), getStyle(id)!.palette).score;
  const STYLES_TO_CHECK: StyleId[] = ['everyday', 'smart', 'formal', 'minimal', 'streetwear'];

  it('green + blue scores above red + yellow in every style', () => {
    for (const id of STYLES_TO_CHECK) expect(inStyle(id, GREEN, NAVY_BLUE), id).toBeGreaterThan(inStyle(id, BRIGHT_RED, YELLOW));
  });

  it('one colour worn twice is not "two warm colours"', () => {
    expect(hasWarmPair([piece(BRIGHT_RED), piece(BRIGHT_RED, 'bottom')])).toBe(false);
    expect(score([BRIGHT_RED, BRIGHT_RED])).toBeGreaterThan(score([BRIGHT_RED, YELLOW]));
  });

  it('finds two different warm colours on different pieces', () => {
    expect(hasWarmPair([piece(PINK), piece(ORANGE, 'bottom')])).toBe(true);
    expect(hasWarmPair([piece(BRIGHT_RED), piece(YELLOW, 'bottom')])).toBe(true);
    expect(hasWarmPair([piece(GREEN), piece(NAVY_BLUE, 'bottom')])).toBe(false);
    expect(hasWarmPair([piece(BRIGHT_RED), piece(WHITE, 'bottom')])).toBe(false);
  });

  it('a softened opposite pair clearly beats a loud one inside a calm style', () => {
    expect(inStyle('smart', BURGUNDY, EMERALD) - inStyle('smart', BRIGHT_RED, BRIGHT_GREEN)).toBeGreaterThanOrEqual(0.1);
  });

  describe('calm looks do not take two warm colours', () => {
    const ctx = (look: LookId): RecommenderContext => ({
      ...lookContext(look),
      temperature: 22,
      coldThreshold: 15,
      heatThreshold: 25,
      userProfile: { patternAffinity: 0.5, colorAffinities: [] },
      wornHistory: [],
      now: new Date('2026-04-15T12:00:00').getTime()
    });
    const total = (look: LookId, a: string, b: string) => computeScore(ctx(look), piece(a), piece(b, 'bottom'), null, piece(BLACK, 'shoes'));

    it('pink + orange is off-style in Smart, Formal and Minimal', () => {
      for (const look of ['smart', 'formal', 'minimal'] as LookId[]) {
        const r = total(look, PINK, ORANGE);
        expect(r.offStyle, look).toBe(true);
        expect(r.total, look).toBeLessThanOrEqual(69);
      }
    });

    it('green + blue and one warm accent stay fine in Smart', () => {
      expect(total('smart', GREEN, NAVY_BLUE).offStyle).toBe(false);
      expect(total('smart', ORANGE, WHITE).offStyle).toBe(false);
    });

    it('Everyday and Maximalist are not limited by this rule', () => {
      // A print on purpose: Maximalist calls a plain outfit off-style, which has nothing to do with this rule.
      const printedPink = { ...piece(PINK), is_patterned: true };
      expect(computeScore(ctx('maximalist'), printedPink, piece(ORANGE, 'bottom'), null, piece(BLACK, 'shoes')).offStyle).toBe(false);
      expect(total('everyday', PINK, ORANGE).offStyle).toBe(false);
    });
  });
});

describe('Maximalist: loud colours are the point, an all-neutral outfit is the miss', () => {
  const ctx: RecommenderContext = {
    ...lookContext('maximalist'),
    temperature: 22,
    coldThreshold: 15,
    heatThreshold: 25,
    userProfile: { patternAffinity: 0.5, colorAffinities: [] },
    wornHistory: [],
    now: new Date('2026-04-15T12:00:00').getTime()
  };
  const total = (a: string, b: string) => computeScore(ctx, piece(a), piece(b, 'bottom'), null, piece(BLACK, 'shoes'));

  it('plain but colourful is not off-style, even with odd colours together', () => {
    expect(total(BRIGHT_RED, BRIGHT_GREEN).offStyle).toBe(false);
    expect(total('#f08cb0', '#f28c28').offStyle).toBe(false);
    expect(total(BRIGHT_RED, BRIGHT_GREEN).total).toBeGreaterThanOrEqual(70);
  });

  it('an all-neutral outfit is off-style and ranks below a colourful one', () => {
    const neutral = total(BLACK, WHITE);
    expect(neutral.offStyle).toBe(true);
    expect(neutral.total).toBeLessThanOrEqual(69);
    expect(total(BRIGHT_RED, YELLOW).total).toBeGreaterThan(neutral.total);
  });

  it('a print still scores above a plain outfit', () => {
    const printed = { ...piece(BRIGHT_RED), is_patterned: true };
    const withPrint = computeScore(ctx, printed, piece(YELLOW, 'bottom'), null, piece(BLACK, 'shoes'));
    expect(withPrint.pattern).toBeGreaterThan(total(BRIGHT_RED, YELLOW).pattern);
  });
});

describe('warm vs cool', () => {
  it('two bright warm neighbours (red + yellow) score below two bright cool neighbours (blue + cyan)', () => {
    expect(harmony([BRIGHT_RED, YELLOW])).toBe('analogous');
    expect(harmony([BLUE, CYAN])).toBe('analogous');
    expect(score([BRIGHT_RED, YELLOW])).toBeLessThan(score([BLUE, CYAN]));
  });
});
