import { describe, expect, it } from 'vitest';
import { calendarFeedback } from './calendarTaste';
import { buildTaste, isFavouritePiece, personalPoints } from './personal';
import { FRESHNESS_FAVOURITE, scoreHistoryNorm } from './recommender';
import type { RecommenderContext } from './recommender';
import { LOOKS } from './looks';
import type { CalendarEntry, Item } from './types';

/** User request 2026-12-20: learn from the calendar too, once the day has passed; everyone has favourite pieces. */
const TODAY = '2026-12-20';
const NOW = new Date('2026-12-20T15:00:00').getTime();
const piece = (id: number, category: string, color: string): Item => ({
  id, name: `p${id}`, category, type: category === 'top' ? 'knit' : 'jeans', selected_color: color, colors: [color], fit: 'regular', seasons: [], status: 'Clean', occasions: [], is_patterned: false
});
const top = piece(1, 'top', '#f27ab5'), jeans = piece(2, 'bottom', '#111111'), other = piece(3, 'top', '#f27ab5');
const entry = (date: string, is_worn: boolean): CalendarEntry => ({ date, is_worn, outfits: { item_list: [top, jeans].map(({ id, name, category }) => ({ id, name, category })) as never } });
const learn = (entries: CalendarEntry[]) => calendarFeedback(entries, [top, jeans], [], TODAY);
const days = ['2026-12-05', '2026-12-10', '2026-12-15'];

describe('the calendar teaches', () => {
  it('worn counts in full, a passed plan half, a plan for today or later not yet', () => {
    expect(learn([entry('2026-12-19', true)])[0].weight).toBeUndefined();
    expect(learn([entry('2026-12-19', false)])[0].weight).toBe(0.5);
    expect(learn([entry(TODAY, false), entry('2026-12-24', false)])).toEqual([]);
    expect(learn([entry(TODAY, true)])).toHaveLength(1);
  });
  it('takes the colours from the wardrobe, since the calendar keeps only a short copy', () => {
    expect(learn([entry('2026-12-19', true)])[0].items[0].selected_color).toBe('#f27ab5');
  });
  it('"I wore this today" is not counted twice, the same outfit on another day is', () => {
    const tap = { signal: 'worn' as const, look: 'everyday', outfit_key: '1-2', items: [], created_at: new Date('2026-12-19T20:00:00').toISOString() };
    const from = (d: string) => calendarFeedback([entry(d, true)], [top, jeans], [tap], TODAY);
    expect(from('2026-12-19')).toHaveLength(0);
    expect(from('2026-12-12')).toHaveLength(1);
  });
  it('an empty or deleted outfit is skipped', () => {
    expect(learn([{ date: '2026-12-19', is_worn: true, outfits: null }])).toEqual([]);
  });
});

describe('favourite pieces', () => {
  const taste = buildTaste(learn(days.map((d) => entry(d, true))), NOW);
  it('three wears make a favourite, one wear or three unconfirmed plans do not', () => {
    expect(isFavouritePiece(1, taste)).toBe(true);
    expect(isFavouritePiece(1, buildTaste(learn([entry('2026-12-19', true)]), NOW))).toBe(false);
    expect(isFavouritePiece(1, buildTaste(learn(days.map((d) => entry(d, false))), NOW))).toBe(false);
  });
  it('gain points in every look, more than the same colours in another piece', () => {
    for (const l of LOOKS) expect(personalPoints([top, jeans], l.id, taste), l.id).toBeGreaterThan(personalPoints([other, jeans], l.id, taste));
  });
  it('are back from the third day, other pieces only after two weeks', () => {
    const ctx = { now: NOW, taste } as RecommenderContext;
    const worn = (p: Item, d: string) => ({ ...p, last_worn_date: d });
    expect(scoreHistoryNorm(worn(top, '2026-12-19'), ctx)).toBe(0);
    expect(scoreHistoryNorm(worn(top, '2026-12-17'), ctx)).toBe(FRESHNESS_FAVOURITE);
    expect(scoreHistoryNorm(worn(other, '2026-12-17'), ctx)).toBe(0.2);
  });
});
