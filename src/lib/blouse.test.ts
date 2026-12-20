import { describe, expect, it } from 'vitest';
import { GARMENT_TYPES } from './garmentTypes';
import { getLook, lookContext } from './looks';
import type { LookId } from './looks';
import { typesClash } from './pairRules';
import { filterItems, generateOutfitCombinations } from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item } from './types';

/** A blouse without buttons (puff sleeves, ruffles, off-shoulder): worn every day and for an evening out, not for sport. */
let nextId = 1;
const piece = (category: string, type: string, color = '#111111'): Item => ({
  id: nextId++, name: type, category, type, selected_color: color, colors: [color], fit: category === 'shoes' ? null : 'regular',
  seasons: [], status: 'Clean', occasions: [], is_patterned: false
});
const ctx = (look: LookId, temperature: number): RecommenderContext => ({
  ...lookContext(look), temperature, coldThreshold: 11, heatThreshold: 25, lightOuterwearMax: 18,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] }, wornHistory: [], now: new Date('2026-12-19T12:00:00').getTime()
});
const count = (look: LookId, bottom: string, shoes: string, t = 20) => {
  const items = [piece('top', 'blouse', '#5a141c'), piece('bottom', bottom), piece('outerwear', 'coat'), piece('shoes', shoes)];
  return generateOutfitCombinations(filterItems(items, ctx(look, t)), ctx(look, t)).length;
};

describe('blouse', () => {
  it('is its own type, and the shirt is only the one with buttons', () => {
    expect(GARMENT_TYPES.top?.find((t) => t.id === 'blouse')?.label).toBe('Blouse');
    expect(GARMENT_TYPES.top?.find((t) => t.id === 'shirt')?.label).toBe('Button-up shirt');
  });
  it('Everyday and Night out like it, also in the cold', () => {
    for (const look of ['everyday', 'out'] as const) expect(getLook(look).favored, look).toContain('blouse');
    for (const t of [5, 20]) {
      expect(count('everyday', 'jeans', 'sneakers', t), `everyday ${t}`).toBe(1);
      expect(count('out', 'jeans', 'heels', t), `out ${t}`).toBe(1);
    }
  });
  it('never in Formal, Sport or Streetwear, nor with sweatpants or leggings', () => {
    for (const look of ['formal', 'sport', 'streetwear'] as const) expect(filterItems([piece('top', 'blouse')], ctx(look, 20)), look).toHaveLength(0);
    for (const b of ['sweatpants', 'leggings']) expect(typesClash([piece('top', 'blouse'), piece('bottom', b)], 'maximalist'), b).toBe(true);
  });
});
