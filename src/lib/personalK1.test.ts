import { describe, expect, it } from 'vitest';
import { MAX_PERSONAL_POINTS, buildTaste, tasteRows, feedbackEntry, personalPoints } from './personal';
import type { FeedbackEntry, FeedbackSignal } from './personal';
import type { LookId } from './looks';
import type { Item } from './types';

const describeTaste = (taste: ReturnType<typeof buildTaste>) => tasteRows(taste).map((r) => r.text);

/**
 * K1 (2026-12-14): stronger, still explainable learning from feedback.
 * 1. Old feedback counts less than new (a taste can change): the weight halves every TASTE_HALF_LIFE_DAYS.
 * 2. The fit (silhouette) and the print level of worn outfits are learned per look, next to colours and types.
 * 3. What was learned can be shown to the user in plain words.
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
const NAVY = '#1b2a4a';
const BEIGE = '#d9c3a0';
const RED = '#d62828';
const YELLOW = '#f2c41c';
const NOW = new Date('2026-12-14T12:00:00').getTime();
const DAY = 86400000;
const at = (daysAgo: number) => new Date(NOW - daysAgo * DAY).toISOString();
const entry = (signal: FeedbackSignal, items: Item[], look: LookId = 'everyday', daysAgo = 0): FeedbackEntry => ({
  ...feedbackEntry(signal, items, look),
  created_at: at(daysAgo)
});
const times = (n: number, make: () => FeedbackEntry) => Array.from({ length: n }, make);
const navyBeige = () => [piece('top', 'knit', NAVY), piece('bottom', 'casual-trousers', BEIGE)];

describe('old feedback counts less', () => {
  it('three wears a year ago move less than three wears this week', () => {
    const recent = buildTaste(times(3, () => entry('worn', navyBeige(), 'everyday', 2)), NOW);
    const old = buildTaste(times(3, () => entry('worn', navyBeige(), 'everyday', 365)), NOW);
    const r = personalPoints(navyBeige(), 'everyday', recent);
    const o = personalPoints(navyBeige(), 'everyday', old);
    expect(r).toBeGreaterThan(0);
    expect(o).toBeLessThan(r);
  });

  it('a recent dislike outweighs the same outfit worn long ago', () => {
    const redYellow = () => [piece('top', 'tshirt', RED), piece('bottom', 'jeans', YELLOW)];
    const taste = buildTaste([...times(2, () => entry('worn', redYellow(), 'everyday', 300)), ...times(2, () => entry('dislike', redYellow(), 'everyday', 1))], NOW);
    expect(personalPoints(redYellow(), 'everyday', taste)).toBeLessThan(0);
  });

  it('entries without a date (saved before K1) count as new', () => {
    const undated = times(3, () => ({ ...entry('worn', navyBeige()), created_at: undefined }));
    expect(personalPoints(navyBeige(), 'everyday', buildTaste(undated, NOW))).toBeGreaterThan(0);
  });
});

describe('fit is learned per look', () => {
  const loose = () => [piece('top', 'hoodie', '#808080', { fit: 'loose' }), piece('bottom', 'jeans', '#3b5b8a', { fit: 'loose' })];
  const slim = () => [piece('top', 'hoodie', '#808080', { fit: 'slim' }), piece('bottom', 'jeans', '#3b5b8a', { fit: 'slim' })];

  it('after wearing loose-on-loose outfits, a loose outfit gets more personal points than a slim one', () => {
    const taste = buildTaste(times(4, () => entry('worn', loose(), 'streetwear')), NOW);
    expect(personalPoints(loose(), 'streetwear', taste)).toBeGreaterThan(personalPoints(slim(), 'streetwear', taste));
  });

  it('what is learned in one look does not move another look', () => {
    const taste = buildTaste(times(4, () => entry('worn', loose(), 'streetwear')), NOW);
    expect(personalPoints(loose(), 'formal', taste)).toBe(personalPoints(slim(), 'formal', taste));
  });

  it('a dislike does not count against the fit (the reason may be anything else)', () => {
    const taste = buildTaste(times(4, () => entry('dislike', loose(), 'streetwear')), NOW);
    expect(taste.features.has('fit:streetwear:oversized')).toBe(false);
  });
});

describe('the print level is learned per look', () => {
  const printed = () => [piece('top', 'shirt', RED, { is_patterned: true, colors: [RED, YELLOW] }), piece('bottom', 'jeans', '#3b5b8a')];
  const plain = () => [piece('top', 'shirt', '#808080'), piece('bottom', 'jeans', '#3b5b8a')];

  it('after wearing printed outfits, a printed outfit gets more personal points than a plain one', () => {
    const taste = buildTaste(times(4, () => entry('worn', printed(), 'everyday')), NOW);
    expect(personalPoints(printed(), 'everyday', taste)).toBeGreaterThan(personalPoints(plain(), 'everyday', taste));
  });
});

describe('the learned taste stays within its points', () => {
  it('never more than the maximum, however much feedback', () => {
    const taste = buildTaste(times(60, () => entry('worn', navyBeige())), NOW);
    const p = personalPoints(navyBeige(), 'everyday', taste);
    expect(p).toBeLessThanOrEqual(MAX_PERSONAL_POINTS);
    expect(p).toBeGreaterThan(0);
  });
});

describe('what the app has learned, in plain words', () => {
  it('says nothing before there is enough feedback', () => {
    expect(describeTaste(buildTaste([entry('worn', navyBeige())], NOW))).toEqual([]);
  });

  it('names a colour pair, a type and a fit once they were seen a few times', () => {
    const outfit = () => [piece('top', 'knit', NAVY, { fit: 'loose' }), piece('bottom', 'casual-trousers', BEIGE, { fit: 'loose' })];
    const lines = describeTaste(buildTaste(times(4, () => entry('worn', outfit())), NOW));
    const text = lines.join(' | ');
    expect(text).toMatch(/beige with navy|navy with beige/);
    expect(text).toMatch(/Everyday.*knit/i);
    expect(text).toMatch(/loose/i);
  });

  it('names what the user does not like', () => {
    const redYellow = () => [piece('top', 'tshirt', RED), piece('bottom', 'jeans', YELLOW)];
    const lines = describeTaste(buildTaste(times(3, () => entry('dislike', redYellow())), NOW));
    expect(lines.join(' | ')).toMatch(/not.*red with yellow|red with yellow.*not/i);
  });
});
