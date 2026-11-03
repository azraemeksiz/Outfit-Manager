import { describe, expect, it } from 'vitest';
import { computeScore, maxPointsFor } from './recommender';
import type { RecommenderContext } from './recommender';
import type { CalendarEntry, Item } from './types';

/**
 * Stage v3 / S1: the points are rebalanced (weather is already a hard filter, so it no longer holds
 * ~40 near-constant points) and the extra bonuses are gone (favourite colour, "proven pair").
 */

let nextId = 1;
const item = (over: Partial<Item> & Pick<Item, 'category'>): Item => ({
  id: nextId++,
  name: `${over.category}-${nextId}`,
  status: 'Clean',
  seasons: ['all-season'],
  occasions: [],
  is_patterned: false,
  selected_color: '#808080',
  ...over
});

const NOW = new Date('2026-09-23T12:00:00').getTime();
const ctxAt = (over: Partial<RecommenderContext> = {}): RecommenderContext => ({
  occasion: '',
  temperature: 20,
  coldThreshold: 15,
  heatThreshold: 25,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] },
  wornHistory: [],
  now: NOW,
  ...over
});

const sum = (m: Record<string, number>) => Object.values(m).reduce((a, b) => a + b, 0);

describe('S1: points per criterion', () => {
  const cases: [string, Partial<RecommenderContext>][] = [
    ['no style, no occasion', {}],
    ['no style, with occasion', { occasion: 'Casual' }],
    ['style, no occasion', { style: 'minimal' }],
    ['style and occasion', { style: 'minimal', occasion: 'Casual' }]
  ];

  it.each(cases)('%s: the criteria sum to 100', (_name, over) => {
    expect(sum(maxPointsFor(ctxAt(over)))).toBe(100);
  });

  it('with a style and an occasion: weather 15, colour 30, pattern 15, fit 15, freshness 15, occasion 10', () => {
    expect(maxPointsFor(ctxAt({ style: 'minimal', occasion: 'Casual' }))).toEqual({
      weather: 15,
      color: 30,
      pattern: 15,
      silhouette: 15,
      history: 15,
      occasion: 10
    });
  });

  it('without a style there is no fit criterion; weather 25, colour 35, pattern 15, freshness 15, occasion 10', () => {
    expect(maxPointsFor(ctxAt({ occasion: 'Casual' }))).toEqual({
      weather: 25,
      color: 35,
      pattern: 15,
      silhouette: 0,
      history: 15,
      occasion: 10
    });
  });

  it('without an occasion its 10 points go to what the style/look decides (5 colour, 5 pattern), not to weather', () => {
    const styled = maxPointsFor(ctxAt({ style: 'minimal' }));
    expect(styled.occasion).toBe(0);
    expect(styled.weather).toBe(15);
    expect(styled.color).toBe(35);
    expect(styled.pattern).toBe(20);
  });

  it('the near-constant part (weather + freshness + occasion) is at most 40 points with a style', () => {
    for (const occasion of ['', 'Casual']) {
      const m = maxPointsFor(ctxAt({ style: 'minimal', occasion }));
      expect(m.weather + m.history + m.occasion).toBeLessThanOrEqual(40);
    }
  });

  it('the breakdown of a real outfit reports the same maxima', () => {
    const top = item({ category: 'top', occasions: ['Casual'] });
    const bottom = item({ category: 'bottom', occasions: ['Casual'] });
    const ctx = ctxAt({ style: 'minimal', occasion: 'Casual' });
    expect(computeScore(ctx, top, bottom, null, null).max).toEqual(maxPointsFor(ctx));
  });

  it('a score never exceeds 100', () => {
    const top = item({ category: 'top', selected_color: '#101010', occasions: ['Casual'] });
    const bottom = item({ category: 'bottom', selected_color: '#f5f5f5', occasions: ['Casual'] });
    const b = computeScore(ctxAt({ style: 'minimal', occasion: 'Casual' }), top, bottom, null, null);
    expect(b.total).toBeLessThanOrEqual(100);
  });
});

describe('S1: no extra bonuses', () => {
  it('a favourite colour no longer adds colour points', () => {
    const top = item({ category: 'top', selected_color: '#2f5f9a' });
    const bottom = item({ category: 'bottom', selected_color: '#d2b48c' });
    const plain = computeScore(ctxAt(), top, bottom, null, null);
    const liked = computeScore(
      ctxAt({ userProfile: { patternAffinity: 0.5, colorAffinities: ['#2f5f9a', '#d2b48c'] } }),
      top,
      bottom,
      null,
      null
    );
    expect(liked.color).toBe(plain.color);
    expect(liked.total).toBe(plain.total);
  });

  it('a pair worn together before no longer gets a freshness bonus', () => {
    const top = item({ category: 'top' });
    const bottom = item({ category: 'bottom' });
    // worn together 30 days ago (inside the six months, outside the last 7 days)
    const wornTogether: CalendarEntry[] = [
      { date: '2026-08-24', is_worn: true, outfits: { item_list: [top, bottom] } }
    ];
    const never = computeScore(ctxAt(), top, bottom, null, null);
    const before = computeScore(ctxAt({ wornHistory: wornTogether }), top, bottom, null, null);
    expect(before.combinationStatus).toBe('co_occurrence'); // the status is still reported
    expect(before.history).toBe(never.history);
  });

  it('wearing the exact same pair in the last 7 days still scores zero freshness', () => {
    const top = item({ category: 'top' });
    const bottom = item({ category: 'bottom' });
    const recent: CalendarEntry[] = [
      { date: '2026-09-21', is_worn: true, outfits: { item_list: [top, bottom] } }
    ];
    const b = computeScore(ctxAt({ wornHistory: recent }), top, bottom, null, null);
    expect(b.combinationStatus).toBe('recent_repeat');
    expect(b.history).toBe(0);
  });
});
