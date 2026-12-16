import { describe, expect, it } from 'vitest';
import { occasionClash } from './occasions';
import { filterItems, generateOutfitCombinations } from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item } from './types';

/** Old occasion tags still on pieces: a sport-only piece and a formal-only piece never share an outfit. */

let nextId = 1;
const piece = (category: string, occasions: string[], over: Partial<Item> = {}): Item => ({
  id: nextId++,
  name: `${category}-${nextId}`,
  category,
  status: 'Clean',
  seasons: ['all-season'],
  occasions,
  is_patterned: false,
  selected_color: '#808080',
  ...over
});

const ctx = (occasion: string, over: Partial<RecommenderContext> = {}): RecommenderContext => ({
  occasion,
  temperature: 20,
  coldThreshold: 15,
  heatThreshold: 25,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] },
  wornHistory: [],
  now: new Date('2026-11-06T12:00:00').getTime(),
  ...over
});

describe('"Any": sport and formal pieces never share an outfit', () => {
  it('occasionClash: a sport-only piece with a formal-only piece', () => {
    expect(occasionClash([piece('top', ['Sport']), piece('bottom', ['Formal'])])).toBe(true);
    expect(occasionClash([piece('top', ['Sport']), piece('bottom', ['Casual'])])).toBe(false);
    expect(occasionClash([piece('top', ['Sport', 'Casual']), piece('bottom', ['Formal'])])).toBe(false);
    expect(occasionClash([piece('top', ['Sport']), piece('bottom', [])])).toBe(false);
    expect(occasionClash([piece('top', ['Sport']), piece('bottom', ['Sport'])])).toBe(false);
  });

  it('a sport top is never paired with a formal bottom when the occasion is Any', () => {
    const sportTop = piece('top', ['Sport']);
    const formalBottom = piece('bottom', ['Formal']);
    const casualBottom = piece('bottom', ['Casual']);
    const c = ctx('');
    const result = generateOutfitCombinations(filterItems([sportTop, formalBottom, casualBottom], c), c);
    expect(result.length).toBe(1);
    expect(result[0].items.map((i) => i.id)).not.toContain(formalBottom.id);
  });

  it('a formal coat is not added to a sport outfit, and shoes follow the same rule', () => {
    const items = [
      piece('top', ['Sport']),
      piece('bottom', ['Sport']),
      piece('outerwear', ['Formal'], { selected_color: '#1a1a1a' }),
      piece('shoes', ['Formal'], { selected_color: '#101010' }),
      piece('shoes', ['Sport'], { selected_color: '#f5f5f5' })
    ];
    const c = ctx('', { temperature: 10 });
    const result = generateOutfitCombinations(filterItems(items, c), c);
    expect(result.length).toBe(1);
    const cats = result[0].items.map((i) => `${i.category}:${i.occasions?.join()}`);
    expect(cats).not.toContain('outerwear:Formal');
    expect(cats).not.toContain('shoes:Formal');
    expect(cats).toContain('shoes:Sport');
    expect(result[0].outerwearMissing).toBe(true);
  });

  it('no list ever holds a sport-only and a formal-only piece together', () => {
    const items = [
      piece('top', ['Sport']),
      piece('top', ['Formal']),
      piece('top', ['Casual']),
      piece('bottom', ['Sport']),
      piece('bottom', ['Formal']),
      piece('bottom', ['Casual']),
      piece('shoes', ['Sport']),
      piece('shoes', ['Formal']),
      piece('outerwear', ['Sport']),
      piece('outerwear', ['Formal'])
    ];
    const c = ctx('', { temperature: 10 });
    const result = generateOutfitCombinations(filterItems(items, c), c, 20);
    expect(result.length).toBeGreaterThan(0);
    for (const s of result) expect(occasionClash(s.items)).toBe(false);
  });
});
