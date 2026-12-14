import { describe, expect, it } from 'vitest';
import { lookContext } from './looks';
import { MAX_LIKED_POINTS, buildTaste, feedbackEntry, personalPoints } from './personal';
import { filterItems, generateOutfitCombinations } from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item } from './types';

/**
 * Variety over weeks (user decision 2026-12-14: A + B + C together; favourites stay, but do not lead every day).
 * A: what the user wears still counts as taste, but the plus side is capped (MAX_LIKED_POINTS); a dislike keeps its full weight.
 * B: pieces at the top of the list on the previous days step back a little (no conclusion "not liked" is drawn).
 * C: up to two cards of a list are outfits of pieces not worn and not shown for a while ("rested"), marked on the card.
 */
let nextId = 1;
const piece = (category: string, type: string, color = '#808080', over: Partial<Item> = {}): Item => ({
  id: nextId++, name: `${type}-${nextId}`, category, type, selected_color: color, colors: [color],
  fit: category === 'shoes' ? null : 'regular', seasons: ['all-season'], status: 'Clean', occasions: [], is_patterned: false, ...over
});
const NOW = new Date('2026-04-15T12:00:00').getTime();
const DAY = 86400000;
const dateAgo = (n: number) => new Date(NOW - n * DAY).toISOString().slice(0, 10);
const ctx = (over: Partial<RecommenderContext> = {}): RecommenderContext => ({
  ...lookContext('everyday'), temperature: 22, coldThreshold: 15, heatThreshold: 25,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] }, wornHistory: [], now: NOW, ...over
});
const NEUTRALS = ['#f5f5f5', '#111111', '#808080', '#1b2a4a', '#d9c3a0', '#3b5b8a'];

describe('A: favourites stay, but cannot take over', () => {
  it('however often an outfit is worn, its personal plus stays at most MAX_LIKED_POINTS', () => {
    const outfit = [piece('top', 'knit', '#1b2a4a'), piece('bottom', 'casual-trousers', '#d9c3a0')];
    const taste = buildTaste(Array.from({ length: 30 }, () => feedbackEntry('worn', outfit, 'everyday')), NOW);
    const p = personalPoints(outfit, 'everyday', taste);
    expect(p).toBeGreaterThan(0);
    expect(p).toBeLessThanOrEqual(MAX_LIKED_POINTS);
  });

  it('a dislike still counts in full (colours and style both disliked)', () => {
    const outfit = [piece('top', 'tshirt', '#d62828'), piece('bottom', 'jeans', '#f2c41c')];
    const taste = buildTaste(
      Array.from({ length: 30 }, (_, i) => feedbackEntry('dislike', outfit, 'everyday', { reason: i % 2 ? 'colours' : 'style' })),
      NOW
    );
    expect(personalPoints(outfit, 'everyday', taste)).toBeLessThan(-MAX_LIKED_POINTS);
  });
});

describe('B: what led the list on the previous days steps back', () => {
  const tops = NEUTRALS.slice(0, 4).map((c) => piece('top', 'tshirt', c));
  const bottoms = [piece('bottom', 'jeans', '#3b5b8a'), piece('bottom', 'casual-trousers', '#d9c3a0')];
  const closet = [...tops, ...bottoms, piece('shoes', 'sneakers', '#f5f5f5')];
  const first = (c: RecommenderContext) => generateOutfitCombinations(filterItems(closet, c), c)[0];

  it('the top piece of yesterday does not lead today', () => {
    const today = first(ctx());
    const topId = today.items.find((i) => i.category === 'top')!.id;
    const after = first(ctx({ recentlyShown: { [topId]: 1 } }));
    expect(after.items.find((i) => i.category === 'top')!.id).not.toBe(topId);
  });

  it('what was shown earlier today does not move the list (opening the page again keeps it)', () => {
    const today = first(ctx());
    const topId = today.items.find((i) => i.category === 'top')!.id;
    expect(first(ctx({ recentlyShown: { [topId]: 0 } })).items.map((i) => i.id)).toEqual(today.items.map((i) => i.id));
  });
});

describe('C: rested pieces get a place in the list', () => {
  it('a list holds at least one outfit of pieces not worn for a while, marked on the card', () => {
    // 6 tops and 4 bottoms worn in the last days, one top never worn but a little weaker in colour
    const worn = (category: string, type: string, color: string) => piece(category, type, color, { last_worn_date: dateAgo(3) });
    const tops = NEUTRALS.map((c) => worn('top', 'tshirt', c));
    const bottoms = ['#3b5b8a', '#111111', '#d9c3a0', '#808080'].map((c) => worn('bottom', 'jeans', c));
    const rested = piece('top', 'shirt', '#6b8e23', { name: 'olive shirt', last_worn_date: dateAgo(40) });
    const closet = [...tops, ...bottoms, rested, piece('shoes', 'sneakers', '#f5f5f5')];
    const c = ctx();
    const list = generateOutfitCombinations(filterItems(closet, c), c);
    const marked = list.filter((s) => s.restedPick);
    expect(marked.length).toBeGreaterThanOrEqual(1);
    expect(marked.length).toBeLessThanOrEqual(2);
    expect(marked.every((s) => s.items.some((i) => i.id === rested.id))).toBe(true);
    expect(list.length).toBe(10);
  });

  it('no rested pick when every piece was worn recently', () => {
    const closet = [
      ...NEUTRALS.map((col) => piece('top', 'tshirt', col, { last_worn_date: dateAgo(2) })),
      piece('bottom', 'jeans', '#3b5b8a', { last_worn_date: dateAgo(2) }),
      piece('shoes', 'sneakers', '#f5f5f5')
    ];
    const c = ctx();
    expect(generateOutfitCombinations(filterItems(closet, c), c).some((s) => s.restedPick)).toBe(false);
  });
});

describe('check agent findings (2026-12-14)', () => {
  const worn = (category: string, type: string, color: string, daysAgo: number) =>
    piece(category, type, color, { last_worn_date: dateAgo(daysAgo) });
  it('the first three cards are never marked as rested; a never-worn piece is not "not worn in a while"', () => {
    const closet = [
      ...NEUTRALS.map((c) => worn('top', 'tshirt', c, 2)),
      worn('top', 'shirt', '#6b8e23', 30),
      piece('top', 'shirt', '#9cc3e6'), // new, never worn
      ...['#3b5b8a', '#111111', '#d9c3a0'].map((c) => worn('bottom', 'jeans', c, 2)),
      piece('shoes', 'sneakers', '#f5f5f5')
    ];
    const c = ctx();
    const list = generateOutfitCombinations(filterItems(closet, c), c);
    expect(list.slice(0, 3).some((s) => s.restedPick)).toBe(false);
    for (const s of list.filter((x) => x.restedPick)) {
      expect(s.items.some((i) => i.last_worn_date === dateAgo(30))).toBe(true);
    }
  });
});
