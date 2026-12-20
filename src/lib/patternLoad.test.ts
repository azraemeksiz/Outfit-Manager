import { describe, expect, it } from 'vitest';
import { patternLoad } from './patternLoad';
import { computeScore } from './recommender';
import type { RecommenderContext } from './recommender';
import { STYLES, patternScoreForStyle } from './styles';
import type { StyleId } from './styles';
import type { Item } from './types';

/**
 * Stage v3 / S2: the pattern criterion counts how LOUD the outfit is, not how many pieces carry the flag.
 * A patterned piece weighs 1 (shoes 0.5); a patterned piece with three or more colours in its photo
 * (animal print, camouflage, tie-dye) weighs 0.5 more.
 */

let nextId = 1;
const item = (over: Partial<Item> & Pick<Item, 'category'>): Item => ({
  id: nextId++,
  name: `${over.category}-${nextId}`,
  status: 'Clean',
  seasons: ['all-season'],
  occasions: ['Casual'],
  is_patterned: false,
  selected_color: '#808080',
  ...over
});

const THREE = { selected_color: '#5d6b3c', colors: ['#5d6b3c', '#4a3b2a', '#2f3a22'] };
const TWO = { selected_color: '#e8dcc4', colors: ['#e8dcc4', '#5a2d1a'] };

describe('patternLoad', () => {
  it('a plain outfit has no load, even when a plain piece has several colours', () => {
    expect(patternLoad([item({ category: 'top' }), item({ category: 'bottom', ...THREE })])).toBe(0);
  });

  it('a patterned piece weighs 1, patterned shoes 0.5', () => {
    expect(patternLoad([item({ category: 'top', is_patterned: true, ...TWO })])).toBe(1);
    expect(patternLoad([item({ category: 'shoes', is_patterned: true })])).toBe(0.5);
  });

  it('a patterned piece with three or more colours is louder: +0.5', () => {
    expect(patternLoad([item({ category: 'bottom', is_patterned: true, ...THREE })])).toBe(1.5);
    expect(patternLoad([item({ category: 'outerwear', is_patterned: true, ...THREE })])).toBe(1.5);
  });

  it('adds up over the whole outfit', () => {
    const outfit = [
      item({ category: 'top', is_patterned: true, ...TWO }),
      item({ category: 'bottom', is_patterned: true, ...THREE }),
      item({ category: 'outerwear', is_patterned: true, ...THREE }),
      item({ category: 'shoes' })
    ];
    expect(patternLoad(outfit)).toBe(4);
  });

  it('missing flags and colours count as plain', () => {
    expect(patternLoad([{ id: 1, name: 'x', category: 'top' }])).toBe(0);
    expect(patternLoad([])).toBe(0);
  });
});

describe('patternScoreForStyle by load', () => {
  const score = patternScoreForStyle;

  it('one patterned top with plain pieces stays fully acceptable where prints are normal', () => {
    expect(score('everyday', 1)).toBeGreaterThanOrEqual(0.95);
    expect(score('streetwear', 1)).toBeGreaterThanOrEqual(0.95);
    expect(score('formal', 1)).toBeGreaterThanOrEqual(0.65); // one calm print is fine, plain is better
    expect(score('sporty', 1)).toBeGreaterThanOrEqual(0.8);
  });

  it('a lot of print collapses it for the calm styles, however many pieces carry the flag', () => {
    expect(score('formal', 3)).toBeLessThanOrEqual(0.2);
    expect(score('everyday', 3)).toBeLessThanOrEqual(0.35);
    expect(score('sporty', 3)).toBeLessThanOrEqual(0.25);
    expect(score('formal', 4)).toBeLessThan(score('formal', 3));
  });

  it('a plain outfit is the best for the calm styles', () => {
    expect(score('formal', 0)).toBe(1);
    expect(score('everyday', 0)).toBeGreaterThan(score('everyday', 3));
  });

  it('maximalist prefers prints: plain scores lower but is no miss (a colourful plain outfit is fine), a lot of print is fine', () => {
    expect(score('maximalist', 0)).toBeLessThan(score('maximalist', 1));
    expect(score('maximalist', 0)).toBeGreaterThan(0.5);
    expect(score('maximalist', 2)).toBeGreaterThanOrEqual(0.9);
    expect(score('maximalist', 3)).toBeGreaterThanOrEqual(0.9);
  });

  it('streetwear takes more print than formal before it falls', () => {
    expect(score('streetwear', 2)).toBeGreaterThanOrEqual(0.85);
    expect(score('streetwear', 3)).toBeGreaterThan(score('formal', 3));
  });

  it.each(STYLES.map((s) => [s.id] as [StyleId]))('%s: more load never scores higher once past a single print (maximalist: two prints), and never reaches 0 (no ban)', (id) => {
    const most = id === 'maximalist' ? 2 : 1;
    let previous = score(id, most);
    for (const load of [1.5, 2, 2.5, 3, 4, 5, 6].filter((l) => l > most)) {
      const s = score(id, load);
      expect(s, `${id} load ${load}`).toBeLessThanOrEqual(previous + 1e-9);
      expect(s, `${id} load ${load}`).toBeGreaterThan(0);
      previous = s;
    }
  });

  it('is smooth: half a point of load never moves the score by more than 0.4', () => {
    for (const style of STYLES) {
      for (let load = 0; load < 6; load += 0.5) {
        expect(Math.abs(score(style.id, load + 0.5) - score(style.id, load)), `${style.id} ${load}`).toBeLessThanOrEqual(0.4);
      }
    }
  });
});

describe('pattern points of a whole outfit', () => {
  const ctx = (style: StyleId): RecommenderContext => ({
    occasion: 'Casual',
    temperature: 20,
    coldThreshold: 15,
    heatThreshold: 25,
    style,
    userProfile: { patternAffinity: 0.5, colorAffinities: [] },
    wornHistory: [],
    now: new Date('2026-11-03T12:00:00').getTime()
  });

  const quiet = () => ({
    top: item({ category: 'top', is_patterned: true, ...TWO }),
    bottom: item({ category: 'bottom', selected_color: '#d2b48c' }),
    coat: item({ category: 'outerwear', selected_color: '#1a1a1a' }),
    shoes: item({ category: 'shoes', selected_color: '#f4f1e6' })
  });

  const loud = () => ({
    top: item({ category: 'top', is_patterned: true, ...TWO }),
    bottom: item({ category: 'bottom', is_patterned: true, ...THREE }),
    coat: item({ category: 'outerwear', is_patterned: true, selected_color: '#7a4a28', colors: ['#7a4a28', '#f2ede6', '#2b1d14'] }),
    shoes: item({ category: 'shoes', selected_color: '#b5c99a' })
  });

  it('a patterned top with plain pieces keeps almost all of the pattern points', () => {
    const o = quiet();
    const b = computeScore(ctx('everyday'), o.top, o.bottom, o.coat, o.shoes);
    expect(b.pattern).toBeGreaterThanOrEqual(Math.floor(b.max.pattern * 0.9));
  });

  it('polka + camouflage + animal-print coat in Formal loses nearly all of them', () => {
    const o = loud();
    const b = computeScore(ctx('formal'), o.top, o.bottom, o.coat, o.shoes);
    expect(b.pattern).toBeLessThanOrEqual(2);
  });

  it('the same loud outfit is fine for Maximalist', () => {
    const o = loud();
    const b = computeScore(ctx('maximalist'), o.top, o.bottom, o.coat, o.shoes);
    expect(b.pattern).toBeGreaterThanOrEqual(Math.floor(b.max.pattern * 0.7));
  });

  it('a loud outfit scores lower than a quiet one in Formal', () => {
    const q = quiet();
    const l = loud();
    const quietTotal = computeScore(ctx('formal'), q.top, q.bottom, q.coat, q.shoes).total;
    const loudTotal = computeScore(ctx('formal'), l.top, l.bottom, l.coat, l.shoes).total;
    expect(quietTotal).toBeGreaterThan(loudTotal);
  });
});
