import { describe, expect, it } from 'vitest';
import { STYLES, getStyle, patternScoreForStyle, styleOccasionHint } from './styles';
import { scoreOutfitColorForPalette } from './colorStyle';
import { computeScore } from './recommender';
import type { RecommenderContext } from './recommender';
import type { StyleId } from './styles';
import type { Item } from './types';

/**
 * "Smart": neat but not formal (shirt, knit, chinos, loafers, a jacket). A product label; the numbers are
 * starting values. It sits between Minimal (stricter) and Everyday (looser): a muted colour and one stripe
 * or check are fine, a regular or fitted cut is liked, a loose oversized look is not.
 */

let nextId = 1;
const piece = (category: string, colors: string[], over: Partial<Item> = {}): Item => ({
  id: nextId++,
  name: `${category}-${nextId}`,
  category,
  status: 'Clean',
  seasons: ['all-season'],
  occasions: ['Casual', 'Work', 'Out'],
  is_patterned: false,
  selected_color: colors[0],
  colors,
  ...over
});

const palette = (id: StyleId) => getStyle(id)!.palette;
const colour = (id: StyleId, items: Item[]) => scoreOutfitColorForPalette(items, palette(id)).score;

describe('Smart style', () => {
  it('exists with a label and an emoji', () => {
    const s = getStyle('smart');
    expect(s?.label).toBe('Smart');
    expect(s?.emoji).toBeTruthy();
    expect(STYLES.map((x) => x.id)).toContain('smart');
  });

  it('is between Minimal and Everyday on neutral share and vivid colour', () => {
    expect(palette('smart').neutralMin).toBeGreaterThan(palette('everyday').neutralMin);
    expect(palette('smart').neutralMin).toBeLessThan(palette('minimal').neutralMin);
    expect(palette('smart').vivid).toBeGreaterThan(palette('minimal').vivid);
    expect(palette('smart').vivid).toBeLessThan(palette('everyday').vivid);
    expect(palette('smart').clash).toBeLessThanOrEqual(0.1);
  });

  it('one stripe or check is fine, a lot of print is not', () => {
    expect(patternScoreForStyle('smart', 1)).toBeGreaterThanOrEqual(0.9);
    expect(patternScoreForStyle('smart', 3)).toBeLessThanOrEqual(0.25);
    expect(patternScoreForStyle('smart', 1)).toBeGreaterThan(patternScoreForStyle('minimal', 1));
  });

  it('likes a regular or fitted cut, not an oversized one', () => {
    const sil = getStyle('smart')!.silhouetteScores;
    expect(sil.regular).toBe(Math.max(...Object.values(sil)));
    expect(sil.fitted).toBeGreaterThanOrEqual(0.9);
    expect(sil.oversized).toBe(Math.min(...Object.values(sil)));
    expect(sil.oversized).toBeLessThanOrEqual(0.5);
  });

  it('colour: navy, cream, camel and olive with a muted accent scores very high', () => {
    const outfit = [piece('top', ['#1f2a44']), piece('bottom', ['#d2b48c']), piece('outerwear', ['#5d6b3c']), piece('shoes', ['#a8c5b5'])];
    expect(colour('smart', outfit)).toBeGreaterThanOrEqual(0.9);
  });

  it('colour: a vivid accent is allowed but lower than a muted one; three unrelated vivid colours score low', () => {
    const base = (shoes: string) => [piece('top', ['#f5f5f5']), piece('bottom', ['#d2b48c']), piece('shoes', [shoes])];
    expect(colour('smart', base('#d62828'))).toBeLessThan(colour('smart', base('#a8c5b5')));
    expect(colour('smart', base('#d62828'))).toBeGreaterThanOrEqual(0.6);
    const loud = [piece('top', ['#d62828']), piece('bottom', ['#28d628']), piece('shoes', ['#2828d6'])];
    expect(colour('smart', loud)).toBeLessThanOrEqual(0.35);
  });

  it('suits Work, Going out, Casual and Formal; not Sport', () => {
    for (const occasion of ['Work', 'Out', 'Casual', 'Formal']) {
      expect(styleOccasionHint('smart', occasion).fit, occasion).toBe('good');
    }
    expect(styleOccasionHint('smart', 'Sport').fit).toBe('poor');
  });
});

describe('Smart style in a whole outfit', () => {
  const ctx = (style: StyleId): RecommenderContext => ({
    occasion: 'Work',
    temperature: 20,
    coldThreshold: 15,
    heatThreshold: 25,
    style,
    userProfile: { patternAffinity: 0.5, colorAffinities: [] },
    wornHistory: [],
    now: new Date('2026-11-06T12:00:00').getTime()
  });

  const smartOutfit = () => [
    piece('top', ['#1f2a44', '#f5f5f5'], { is_patterned: true, fit: 'regular' }), // striped shirt
    piece('bottom', ['#d2b48c'], { fit: 'regular' }), // chinos
    piece('outerwear', ['#b08d5b']), // camel coat
    piece('shoes', ['#b08d5b']) // tan loafers
  ];
  const sloppyOutfit = () => [
    piece('top', ['#9a9a9a'], { fit: 'loose' }), // hoodie
    piece('bottom', ['#4a4a4a'], { fit: 'loose' }), // sweatpants
    piece('outerwear', ['#1a1a1a']),
    piece('shoes', ['#f5f5f5'])
  ];

  it('a striped shirt, chinos, a camel coat and loafers read Good or better', () => {
    const [top, bottom, coat, shoes] = smartOutfit();
    const b = computeScore(ctx('smart'), top, bottom, coat, shoes);
    expect(b.offStyle).toBe(false);
    expect(b.total).toBeGreaterThanOrEqual(80);
  });

  it('a loose hoodie and sweatpants score clearly lower for Smart than the smart outfit', () => {
    const [t1, b1, c1, s1] = smartOutfit();
    const [t2, b2, c2, s2] = sloppyOutfit();
    const smart = computeScore(ctx('smart'), t1, b1, c1, s1).total;
    const sloppy = computeScore(ctx('smart'), t2, b2, c2, s2).total;
    expect(smart).toBeGreaterThan(sloppy + 8);
  });

  it('the same loose outfit does better for Everyday than for Smart', () => {
    const [t, b, c, s] = sloppyOutfit();
    expect(computeScore(ctx('everyday'), t, b, c, s).total).toBeGreaterThan(computeScore(ctx('smart'), t, b, c, s).total);
  });
});
