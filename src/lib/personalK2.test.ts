import { describe, expect, it } from 'vitest';
import { lookContext } from './looks';
import type { LookId } from './looks';
import { buildTaste, feedbackEntry, isAvoided, personalPoints } from './personal';
import type { DislikeReason, FeedbackEntry } from './personal';
import { filterItems, generateOutfitCombinations, swapPiece } from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item } from './types';

/**
 * K2 (2026-12-14): "I don't like this outfit" asks why, and only that is learned.
 * - colours: the colours count against (as before) and the outfit is hidden
 * - style: its garment types, fit and print count against in this look, not its colours; the outfit is hidden
 * - weather: nothing is learned about taste and the outfit can come back on another day
 * - a piece: only that piece with the rest of this outfit is never suggested again, and the piece is swapped right away
 */
let nextId = 1;
const piece = (category: string, type: string, color = '#808080', over: Partial<Item> = {}): Item => ({
  id: nextId++,
  name: `${type}-${nextId}`,
  category,
  type,
  selected_color: color,
  colors: [color],
  fit: category === 'shoes' ? null : 'regular',
  seasons: ['all-season'],
  status: 'Clean',
  occasions: [],
  is_patterned: false,
  ...over
});
const RED = '#d62828';
const YELLOW = '#f2c41c';
const dislike = (items: Item[], reason: DislikeReason | null, pieceId?: number, look: LookId = 'everyday'): FeedbackEntry =>
  feedbackEntry('dislike', items, look, { reason, pieceId });
const ctx = (look: LookId, taste?: ReturnType<typeof buildTaste>): RecommenderContext => ({
  ...lookContext(look),
  temperature: 22,
  coldThreshold: 15,
  heatThreshold: 25,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] },
  wornHistory: [],
  now: new Date('2026-04-15T12:00:00').getTime(),
  taste
});

describe('the reason of a dislike decides what is learned', () => {
  const redTee = () => piece('top', 'tshirt', RED, { fit: 'loose' });
  const yellowJeans = () => piece('bottom', 'jeans', YELLOW, { fit: 'loose' });

  it('colours: the colour pair counts against, the types do not; the outfit is hidden', () => {
    const outfit = [redTee(), yellowJeans()];
    const taste = buildTaste([dislike(outfit, 'colours')]);
    expect(taste.features.get('colour:red+yellow')).toBeLessThan(0);
    expect(taste.features.has('type:everyday:tshirt')).toBe(false);
    expect(taste.hidden.size).toBe(1);
  });

  it('style: the types, fit and print count against in this look, the colours do not; the outfit is hidden', () => {
    const outfit = [redTee(), yellowJeans()];
    const taste = buildTaste([dislike(outfit, 'style')]);
    expect(taste.features.get('type:everyday:tshirt')).toBeLessThan(0);
    expect(taste.features.get('fit:everyday:oversized')).toBeLessThan(0);
    expect(taste.features.has('colour:red+yellow')).toBe(false);
    expect(taste.hidden.size).toBe(1);
  });

  it('style counts only in its own look', () => {
    const taste = buildTaste([dislike([redTee(), yellowJeans()], 'style'), dislike([redTee(), yellowJeans()], 'style')]);
    const other = [piece('top', 'tshirt', '#808080'), piece('bottom', 'jeans', '#3b5b8a')];
    expect(personalPoints(other, 'everyday', taste)).toBeLessThan(0);
    expect(personalPoints(other, 'streetwear', taste)).toBe(0);
  });

  it('weather: nothing is learned and the outfit is not hidden', () => {
    const taste = buildTaste([dislike([redTee(), yellowJeans()], 'weather')]);
    expect(taste.features.size).toBe(0);
    expect(taste.hidden.size).toBe(0);
  });

  it('no reason given (and rows saved before reasons existed): as before, the colours count and the outfit is hidden', () => {
    const taste = buildTaste([dislike([redTee(), yellowJeans()], null)]);
    expect(taste.features.get('colour:red+yellow')).toBeLessThan(0);
    expect(taste.hidden.size).toBe(1);
  });
});

describe('a piece the user does not like with this outfit', () => {
  const tee = piece('top', 'tshirt', '#f5f5f5');
  const shirt = piece('top', 'shirt', '#d9c3a0');
  const knit = piece('top', 'longsleeve', '#1b2a4a');
  const jeans = piece('bottom', 'jeans', '#3b5b8a');
  const trousers = piece('bottom', 'casual-trousers', '#111111');
  const sneakers = piece('shoes', 'sneakers', '#f5f5f5');
  const loafers = piece('shoes', 'loafers', '#3a2a1a');
  const closet = [tee, shirt, knit, jeans, trousers, sneakers, loafers];
  const keyOf = (items: Item[]) => items.map((i) => i.id).sort((a, b) => a - b).join(',');

  it('only that piece with the rest of the outfit is avoided, not the piece itself', () => {
    const taste = buildTaste([dislike([tee, jeans, sneakers], 'piece', tee.id)]);
    expect(isAvoided([tee, jeans, loafers], taste)).toBe(true);
    expect(isAvoided([tee, trousers, sneakers], taste)).toBe(false);
    expect(isAvoided([shirt, jeans, sneakers], taste)).toBe(false);
    expect(taste.hidden.size).toBe(0);
  });

  it('shoes not liked with an outfit: those shoes never come with that top and bottom again', () => {
    const taste = buildTaste([dislike([tee, jeans, sneakers], 'piece', sneakers.id)]);
    expect(isAvoided([tee, jeans, sneakers], taste)).toBe(true);
    expect(isAvoided([shirt, jeans, sneakers], taste)).toBe(false);
  });

  it('the list never shows an avoided piece with that outfit again', () => {
    const taste = buildTaste([dislike([tee, jeans, sneakers], 'piece', tee.id)]);
    const c = ctx('everyday', taste);
    const list = generateOutfitCombinations(filterItems(closet, c), c);
    expect(list.length).toBeGreaterThan(0);
    for (const s of list) {
      const ids = s.items.map((i) => i.id);
      expect(ids.includes(tee.id) && ids.includes(jeans.id)).toBe(false);
    }
  });

  it('swapping the top keeps the bottom and the shoes and brings another top', () => {
    const c = ctx('everyday');
    const list = generateOutfitCombinations(filterItems(closet, c), c);
    const s = list.find((x) => x.items.some((i) => i.category === 'top'))!;
    const oldTop = s.items.find((i) => i.category === 'top')!;
    const swapped = swapPiece(s, oldTop.id, filterItems(closet, c), c)!;
    expect(swapped).toBeTruthy();
    const newTop = swapped.items.find((i) => i.category === 'top')!;
    expect(newTop.id).not.toBe(oldTop.id);
    for (const cat of ['bottom', 'shoes']) {
      expect(swapped.items.find((i) => i.category === cat)?.id).toBe(s.items.find((i) => i.category === cat)?.id);
    }
    expect(swapped.score).toBeGreaterThan(0);
  });

  it('swapping the shoes keeps the top and bottom', () => {
    const c = ctx('everyday');
    const s = generateOutfitCombinations(filterItems(closet, c), c)[0];
    const oldShoes = s.items.find((i) => i.category === 'shoes')!;
    const swapped = swapPiece(s, oldShoes.id, filterItems(closet, c), c)!;
    expect(swapped.items.find((i) => i.category === 'shoes')!.id).not.toBe(oldShoes.id);
    expect(keyOf(swapped.items.filter((i) => i.category !== 'shoes'))).toBe(keyOf(s.items.filter((i) => i.category !== 'shoes')));
  });

  it('the swap skips pieces the user already rejected with this outfit', () => {
    const c0 = ctx('everyday');
    const s = generateOutfitCombinations(filterItems(closet, c0), c0).find((x) => x.items.some((i) => i.id === jeans.id))!;
    const top = s.items.find((i) => i.category === 'top')!;
    const others = [tee, shirt, knit].filter((t) => t.id !== top.id);
    const rest = s.items.filter((i) => i.category !== 'top');
    const taste = buildTaste([dislike([others[0], ...rest], 'piece', others[0].id)]);
    const c = ctx('everyday', taste);
    const swapped = swapPiece(s, top.id, filterItems(closet, c), c)!;
    expect(swapped.items.find((i) => i.category === 'top')!.id).toBe(others[1].id);
  });

  it('nothing to swap to: null', () => {
    const c = ctx('everyday');
    const small = [tee, jeans, sneakers];
    const s = generateOutfitCombinations(filterItems(small, c), c)[0];
    expect(swapPiece(s, tee.id, filterItems(small, c), c)).toBeNull();
  });
});
