import { describe, expect, it } from 'vitest';
import { OCCASIONS, occasionClash, occasionLabel, occasionMatch } from './occasions';
import { filterItems, generateOutfitCombinations, scoreOccasionNorm } from './recommender';
import type { RecommenderContext } from './recommender';
import { OCCASION_TAGS, isTagged } from './tags';
import type { Item } from './types';

/**
 * Stage v3 / S5: two new occasions (Work/School, Going out), compatible tags so an existing wardrobe still
 * has pieces for them, and "Any" never mixes a sport-only piece with a formal-only piece.
 */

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

describe('the occasion list', () => {
  it('has the two new occasions and keeps the old ones (stored values do not change)', () => {
    for (const o of ['Casual', 'Sport', 'Indoor', 'Party', 'Formal', 'Work', 'Out']) expect(OCCASIONS).toContain(o);
  });

  it('shows friendly names: Work/School and Going out', () => {
    expect(occasionLabel('Work')).toBe('Work/School');
    expect(occasionLabel('Out')).toBe('Going out');
    expect(occasionLabel('Casual')).toBe('Casual');
    expect(occasionLabel('')).toBe('Any');
  });

  it('the forms offer the same tags', () => {
    expect([...OCCASION_TAGS]).toEqual([...OCCASIONS]);
  });

  it('a piece tagged only Work or Out counts as tagged', () => {
    expect(isTagged({ seasons: ['summer'], occasions: ['Work'] })).toBe(true);
    expect(isTagged({ seasons: ['summer'], occasions: ['Out'] })).toBe(true);
  });
});

describe('occasionMatch: which tags suit an occasion', () => {
  it('an exact tag, a compatible tag, no tag, or a mismatch', () => {
    expect(occasionMatch(piece('top', ['Work']), 'Work')).toBe('exact');
    expect(occasionMatch(piece('top', ['Formal']), 'Work')).toBe('compatible');
    expect(occasionMatch(piece('top', []), 'Work')).toBe('untagged');
    expect(occasionMatch(piece('top', ['Sport']), 'Work')).toBe('none');
  });

  it('plan v4 / S1: Work/School no longer takes a Casual-only piece (casual shorts came up for work)', () => {
    expect(occasionMatch(piece('bottom', ['Casual']), 'Work')).toBe('none');
    // A piece tagged both Casual and Work is still fine.
    expect(occasionMatch(piece('top', ['Casual', 'Work']), 'Work')).toBe('exact');
  });

  it('Going out takes Out, Party and Casual pieces', () => {
    expect(occasionMatch(piece('top', ['Out']), 'Out')).toBe('exact');
    expect(occasionMatch(piece('top', ['Party']), 'Out')).toBe('compatible');
    expect(occasionMatch(piece('top', ['Casual']), 'Out')).toBe('compatible');
    expect(occasionMatch(piece('top', ['Formal']), 'Out')).toBe('none');
  });

  it('the old occasions stay as strict as before', () => {
    expect(occasionMatch(piece('top', ['Casual']), 'Casual')).toBe('exact');
    expect(occasionMatch(piece('top', ['Work']), 'Casual')).toBe('none');
    expect(occasionMatch(piece('top', ['Formal']), 'Sport')).toBe('none');
    expect(occasionMatch(piece('top', ['Casual']), 'Party')).toBe('none');
  });
});

describe('filtering and scoring with the new occasions', () => {
  it('Work keeps Work, Formal and untagged pieces and drops the rest (Casual-only too, plan v4 / S1)', () => {
    const items = [
      piece('top', ['Work']),
      piece('top', ['Formal']),
      piece('top', ['Casual']),
      piece('top', []),
      piece('top', ['Sport']),
      piece('top', ['Party'])
    ];
    const kept = filterItems(items, ctx('Work')).map((i) => i.occasions?.join() ?? '');
    expect(kept.sort()).toEqual(['', 'Formal', 'Work']);
  });

  it('a Casual-only wardrobe still gets suggestions for Going out, but not for Work/School', () => {
    const items = [piece('top', ['Casual']), piece('bottom', ['Casual'])];
    const out = ctx('Out');
    expect(generateOutfitCombinations(filterItems(items, out), out).length).toBe(1);
    const work = ctx('Work');
    expect(generateOutfitCombinations(filterItems(items, work), work).length).toBe(0);
  });

  it('the occasion criterion: exact tag 1, compatible tag 0.75, untagged 0.5', () => {
    expect(scoreOccasionNorm([piece('top', ['Work'])], 'Work')).toBe(1);
    expect(scoreOccasionNorm([piece('top', ['Formal'])], 'Work')).toBe(0.75);
    expect(scoreOccasionNorm([piece('top', [])], 'Work')).toBe(0.5);
    expect(scoreOccasionNorm([piece('top', ['Work']), piece('bottom', ['Formal'])], 'Work')).toBe(0.875);
  });

  it('an explicitly tagged outfit outranks one that is only compatible', () => {
    const exactTop = piece('top', ['Work']);
    const compatTop = piece('top', ['Formal']);
    const bottom = piece('bottom', ['Work']);
    const c = ctx('Work');
    const result = generateOutfitCombinations(filterItems([compatTop, exactTop, bottom], c), c);
    expect(result[0].items.map((i) => i.id)).toContain(exactTop.id);
  });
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
