import { describe, expect, it } from 'vitest';
import { explainOutfit } from './explain';
import type { Item, ScoreBreakdown, Suggestion } from './types';

/**
 * "Why this outfit" (2026-12-14): the card says in a few plain sentences why the outfit was picked, instead of
 * showing points per criterion. Only facts the app knows; at most three; the points stay behind "Score details".
 */
const NOW = new Date('2026-12-14T12:00:00').getTime();
const daysAgo = (n: number) => new Date(NOW - n * 86400000).toISOString().slice(0, 10);
const piece = (id: number, category: string, name: string, over: Partial<Item> = {}): Item => ({
  id,
  name,
  category,
  type: null,
  selected_color: '#808080',
  colors: ['#808080'],
  fit: 'regular',
  seasons: ['all-season'],
  status: 'Clean',
  occasions: [],
  is_patterned: false,
  last_worn_date: daysAgo(1),
  ...over
});
const breakdown = (over: Partial<ScoreBreakdown> = {}): ScoreBreakdown => ({
  total: 80,
  weather: 10,
  color: 27,
  pattern: 15,
  silhouette: 15,
  occasion: 20,
  history: 2,
  personal: 0,
  combinationStatus: 'new',
  offStyle: false,
  colorHarmony: 'accent',
  silhouetteType: 'regular',
  max: { weather: 10, color: 30, pattern: 15, silhouette: 15, history: 10, occasion: 20 },
  ...over
} as ScoreBreakdown);
const outfit = (items: Item[], over: Partial<ScoreBreakdown> = {}): Suggestion => ({
  items,
  score: 80,
  scoreBreakdown: breakdown(over),
  type: 'top+bottom'
});
const tee = piece(1, 'top', 'grey tee');
const jeans = piece(2, 'bottom', 'black jeans');

describe('why this outfit', () => {
  it('names the weather with the jacket that comes with it', () => {
    const jacket = piece(3, 'outerwear', 'denim jacket');
    const lines = explainOutfit(outfit([tee, jeans, jacket]), { temperature: 14, lookLabel: 'Everyday', now: NOW });
    expect(lines[0]).toBe('Right for 14°C, with your denim jacket.');
  });

  it('without a jacket it says the temperature only', () => {
    expect(explainOutfit(outfit([tee, jeans]), { temperature: 22, lookLabel: 'Everyday', now: NOW })[0]).toBe('Right for 22°C.');
  });

  it('describes the colours in plain words', () => {
    const lines = explainOutfit(outfit([tee, jeans], { colorHarmony: 'monochrome' }), { temperature: null, lookLabel: 'Everyday', now: NOW });
    expect(lines).toContain('Shades of one colour.');
  });

  it('weak colours are not praised', () => {
    const lines = explainOutfit(outfit([tee, jeans], { color: 10, colorHarmony: 'mixed' }), { temperature: null, lookLabel: 'Everyday', now: NOW });
    expect(lines.join(' ')).not.toMatch(/colour/i);
  });

  it('names the piece not worn for the longest time', () => {
    const old = piece(4, 'bottom', 'beige trousers', { last_worn_date: daysAgo(18) });
    const lines = explainOutfit(outfit([tee, old], { history: 9 }), { temperature: null, lookLabel: 'Everyday', now: NOW });
    expect(lines).toContain("You haven't worn your beige trousers for 18 days.");
  });

  it('a piece never worn', () => {
    const fresh = piece(5, 'top', 'green shirt', { last_worn_date: null });
    const lines = explainOutfit(outfit([fresh, jeans], { history: 8 }), { temperature: null, lookLabel: 'Everyday', now: NOW });
    expect(lines).toContain("You haven't worn your green shirt yet.");
  });

  it('the learned taste', () => {
    const lines = explainOutfit(outfit([tee, jeans], { personal: 4, colorHarmony: null }), { temperature: null, lookLabel: 'Everyday', now: NOW });
    expect(lines).toContain('Close to what you usually wear.');
  });

  it('the look, when every piece suits it', () => {
    const lines = explainOutfit(outfit([tee, jeans], { colorHarmony: null }), { temperature: null, lookLabel: 'Smart', now: NOW });
    expect(lines).toContain('Every piece suits Smart.');
  });

  it('at most three sentences, the weather first', () => {
    const old = piece(4, 'bottom', 'beige trousers', { last_worn_date: daysAgo(18) });
    const lines = explainOutfit(outfit([tee, old], { history: 9, personal: 5 }), { temperature: 18, lookLabel: 'Everyday', now: NOW });
    expect(lines).toHaveLength(3);
    expect(lines[0]).toMatch(/^Right for 18°C/);
  });

  it('indoors (no weather points) the weather is not mentioned', () => {
    const lines = explainOutfit(
      outfit([tee, jeans], { weather: 0, max: { weather: 0, color: 40, pattern: 20, silhouette: 0, history: 20, occasion: 20 } }),
      { temperature: 20, lookLabel: 'Indoor', now: NOW }
    );
    expect(lines.join(' ')).not.toMatch(/°C/);
  });
});
