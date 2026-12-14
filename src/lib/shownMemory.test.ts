import { describe, expect, it } from 'vitest';
import { addShown, daysSinceShown } from './shownMemory';
import type { Suggestion } from './types';

const card = (...ids: number[]) =>
  ({ items: ids.map((id) => ({ id, category: id === 9 ? 'shoes' : 'top' })) }) as unknown as Suggestion;

describe('memory of the first cards', () => {
  it('counts days since a piece was shown, the latest day winning', () => {
    expect(daysSinceShown({ '2026-12-12': [1, 2], '2026-12-13': [1] }, '2026-12-14')).toEqual({ 1: 1, 2: 2 });
  });
  it('today\'s entry does not count: making the list again keeps yesterday\'s step-back (check agent finding)', () => {
    expect(daysSinceShown({ '2026-12-13': [1], '2026-12-14': [1, 2] }, '2026-12-14')).toEqual({ 1: 1 });
  });
  it('adds the main pieces of the first three cards only, and forgets after a week', () => {
    const store = addShown({ '2026-12-01': [7], '2026-12-13': [1] }, '2026-12-14', [card(1, 9), card(2), card(3), card(4)]);
    expect(store).toEqual({ '2026-12-13': [1], '2026-12-14': [1, 2, 3] });
  });
  it('across a daylight saving change the days stay whole', () => {
    expect(daysSinceShown({ '2026-10-24': [1] }, '2026-10-26')).toEqual({ 1: 2 });
  });
});
