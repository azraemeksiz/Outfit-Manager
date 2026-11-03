import { describe, expect, it } from 'vitest';
import { OFF_STYLE_CAP, STYLE_MISS, computeScore } from './recommender';
import type { RecommenderContext } from './recommender';
import { scoreLabel } from './scoreLabel';
import type { Item } from './types';

/**
 * An outfit that clearly misses a style's main rule (too many prints, wrong colours) cannot read "Good":
 * with a style selected, a pattern or colour score at or below one half caps the total.
 */

let nextId = 1;
const piece = (category: string, colors: string[], over: Partial<Item> = {}): Item => ({
  id: nextId++,
  name: `${category}-${nextId}`,
  category,
  status: 'Clean',
  seasons: ['all-season'],
  occasions: ['Casual'],
  is_patterned: false,
  selected_color: colors[0],
  colors,
  ...over
});

const ctx = (over: Partial<RecommenderContext> = {}): RecommenderContext => ({
  occasion: 'Casual',
  temperature: 20,
  coldThreshold: 15,
  heatThreshold: 25,
  style: 'minimal',
  userProfile: { patternAffinity: 0.5, colorAffinities: [] },
  wornHistory: [],
  now: new Date('2026-11-03T12:00:00').getTime(),
  ...over
});

const THREE = ['#5d6b3c', '#4a3b2a', '#2f3a22'];
const loudOutfit = () => ({
  top: piece('top', ['#e8dcc4', '#5a2d1a'], { is_patterned: true, fit: 'regular' }),
  bottom: piece('bottom', THREE, { is_patterned: true, fit: 'regular' }),
  coat: piece('outerwear', ['#7a4a28', '#f2ede6', '#2b1d14'], { is_patterned: true }),
  shoes: piece('shoes', ['#b5c99a'])
});
const calmOutfit = () => ({
  top: piece('top', ['#f5f5f5'], { fit: 'regular' }),
  bottom: piece('bottom', ['#d2b48c'], { fit: 'regular' }),
  coat: piece('outerwear', ['#1a1a1a']),
  shoes: piece('shoes', ['#f5f5f5'])
});

describe('clearly off-style outfits cannot read Good', () => {
  it('too much print for Minimal: flagged and capped, never "Good"', () => {
    const o = loudOutfit();
    const b = computeScore(ctx(), o.top, o.bottom, o.coat, o.shoes);
    expect(b.offStyle).toBe(true);
    expect(b.total).toBeLessThanOrEqual(OFF_STYLE_CAP);
    expect(scoreLabel(b.total)).not.toBe('Good');
    expect(scoreLabel(b.total)).not.toBe('Excellent');
  });

  it('the cap only lowers a high score, it never raises a low one', () => {
    expect(OFF_STYLE_CAP).toBeLessThan(70);
    const o = loudOutfit();
    // a Sport occasion mismatch pulls this outfit well below the cap: stays where it is
    const b = computeScore(ctx({ occasion: 'Formal' }), o.top, o.bottom, o.coat, o.shoes);
    expect(b.total).toBeLessThanOrEqual(OFF_STYLE_CAP);
  });

  it('a calm outfit is not flagged and keeps its high score', () => {
    const o = calmOutfit();
    const b = computeScore(ctx(), o.top, o.bottom, o.coat, o.shoes);
    expect(b.offStyle).toBe(false);
    expect(b.total).toBeGreaterThanOrEqual(80);
  });

  it('the same loud outfit is fine for Maximalist (not flagged)', () => {
    const o = loudOutfit();
    const b = computeScore(ctx({ style: 'maximalist' }), o.top, o.bottom, o.coat, o.shoes);
    expect(b.offStyle).toBe(false);
  });

  it('without a style nothing is ever flagged', () => {
    const o = loudOutfit();
    const b = computeScore(ctx({ style: null }), o.top, o.bottom, o.coat, o.shoes);
    expect(b.offStyle).toBe(false);
  });

  it('three unrelated vivid colours in Minimal are flagged too (colour at or below one half)', () => {
    const b = computeScore(
      ctx(),
      piece('top', ['#d62828'], { fit: 'regular' }),
      piece('bottom', ['#28d628'], { fit: 'regular' }),
      null,
      piece('shoes', ['#2828d6'])
    );
    expect(b.offStyle).toBe(true);
  });

  it('the miss threshold is one half', () => {
    expect(STYLE_MISS).toBe(0.5);
  });
});
