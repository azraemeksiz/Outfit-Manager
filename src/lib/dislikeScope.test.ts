import { describe, expect, it } from 'vitest';
import { lookContext } from './looks';
import type { LookId } from './looks';
import { buildTaste, feedbackEntry, isAvoided, isHidden } from './personal';
import type { DislikeReason, FeedbackEntry } from './personal';
import { filterItems, generateOutfitCombinations } from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item } from './types';

/**
 * How far a dislike reaches (user decision 2026-12-14): it depends on the reason and it does not last for ever.
 * - style: hidden only in the look it was rejected in (a hoodie outfit can be wrong for Formal and fine for Everyday)
 * - colours (or no reason): hidden in every look, because colours do not change with the look
 * - every hiding and every "not this piece with this outfit" ends after HIDE_DAYS (30) days
 */
let nextId = 1;
const piece = (category: string, type: string, color = '#808080', over: Partial<Item> = {}): Item => ({
  id: nextId++, name: `${type}-${nextId}`, category, type, selected_color: color, colors: [color],
  fit: category === 'shoes' ? null : 'regular', seasons: ['all-season'], status: 'Clean', occasions: [], is_patterned: false, ...over
});
const NOW = new Date('2026-04-15T12:00:00').getTime();
const ago = (days: number) => new Date(NOW - days * 86400000).toISOString();
const dislike = (items: Item[], reason: DislikeReason | null, look: LookId, days = 1, pieceId?: number): FeedbackEntry => ({
  ...feedbackEntry('dislike', items, look, { reason, pieceId }),
  created_at: ago(days)
});
const hoodie = piece('top', 'hoodie', '#808080');
const jeans = piece('bottom', 'jeans', '#3b5b8a');
const sneakers = piece('shoes', 'sneakers', '#f5f5f5');

describe('how far a dislike reaches', () => {
  it('style: hidden only in that look', () => {
    const taste = buildTaste([dislike([hoodie, jeans], 'style', 'streetwear')], NOW);
    expect(isHidden([hoodie, jeans], 'streetwear', taste)).toBe(true);
    expect(isHidden([hoodie, jeans], 'everyday', taste)).toBe(false);
  });

  it('colours: hidden in every look', () => {
    const taste = buildTaste([dislike([hoodie, jeans], 'colours', 'formal')], NOW);
    expect(isHidden([hoodie, jeans], 'formal', taste)).toBe(true);
    expect(isHidden([hoodie, jeans], 'everyday', taste)).toBe(true);
  });

  it('no reason: as colours', () => {
    expect(isHidden([hoodie, jeans], 'everyday', buildTaste([dislike([hoodie, jeans], null, 'formal')], NOW))).toBe(true);
  });

  it('after 30 days the outfit can come back', () => {
    const taste = buildTaste([dislike([hoodie, jeans], 'colours', 'everyday', 31)], NOW);
    expect(isHidden([hoodie, jeans], 'everyday', taste)).toBe(false);
  });

  it('"not this piece with this outfit" also ends after 30 days', () => {
    const old = buildTaste([dislike([hoodie, jeans, sneakers], 'piece', 'everyday', 31, sneakers.id)], NOW);
    const fresh = buildTaste([dislike([hoodie, jeans, sneakers], 'piece', 'everyday', 2, sneakers.id)], NOW);
    expect(isAvoided([hoodie, jeans, sneakers], old)).toBe(false);
    expect(isAvoided([hoodie, jeans, sneakers], fresh)).toBe(true);
  });

  it('in the list: a style dislike in Streetwear keeps the outfit in Everyday', () => {
    const tee = piece('top', 'tshirt', '#f5f5f5');
    const closet = [hoodie, tee, jeans, sneakers];
    const taste = buildTaste([dislike([hoodie, jeans], 'style', 'streetwear')], NOW);
    const ctx = (look: LookId): RecommenderContext => ({
      ...lookContext(look), temperature: 22, coldThreshold: 15, heatThreshold: 25,
      userProfile: { patternAffinity: 0.5, colorAffinities: [] }, wornHistory: [], now: NOW, taste
    });
    const has = (look: LookId) =>
      generateOutfitCombinations(filterItems(closet, ctx(look)), ctx(look)).some((s) => s.items.some((i) => i.id === hoodie.id));
    expect(has('everyday')).toBe(true);
    expect(has('streetwear')).toBe(false);
  });
});
