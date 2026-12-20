import { describe, expect, it } from 'vitest';
import { buildTaste, feedbackEntry, outfitColours, parseForgotten, personalPoints, tasteRows } from './personal';
import type { Item } from './types';

/** User request 2026-12-19: say which colours do not go together, and remove what the app has learned in Settings. */
let nextId = 1;
const piece = (category: string, type: string, color: string): Item => ({
  id: nextId++, name: type, category, type, selected_color: color, colors: [color], fit: 'regular', seasons: [], status: 'Clean', occasions: [], is_patterned: false
});
const BURGUNDY = '#5a141c', OLIVE = '#5a5a3a', BLACK = '#111111', WHITE = '#f5f5f5';
const PAIR = `shade:${BURGUNDY}+${OLIVE}`;
const outfit = (a: string, b: string, coat?: string) => [piece('top', 'longsleeve', a), piece('bottom', 'jeans', b), ...(coat ? [piece('outerwear', 'coat', coat)] : [])];
const three = () => outfit(BURGUNDY, OLIVE, BLACK);
const points = (items: Item[], taste: ReturnType<typeof buildTaste>) => personalPoints(items, 'everyday', taste);

describe('which colours', () => {
  it('names the colours of the outfit once, without the shoes', () => {
    expect(outfitColours([...three(), piece('shoes', 'boots', WHITE)]).map((c) => c.name)).toEqual(['burgundy', 'olive', 'black']);
  });
  it('two chosen colours: only that pair is learned', () => {
    const taste = buildTaste([feedbackEntry('dislike', three(), 'everyday', { reason: 'colours', colours: [BURGUNDY, OLIVE] })]);
    expect(points(outfit(BURGUNDY, OLIVE), taste)).toBeLessThan(0);
    expect(points(three(), taste)).toBe(points(outfit(BURGUNDY, OLIVE), taste)); // the black coat does not thin it out
    expect(points(outfit(BURGUNDY, BLACK), taste)).toBe(0);
    expect(points(outfit(OLIVE, BLACK), taste)).toBe(0);
    expect(tasteRows(taste).map((r) => r.text)).toEqual(['You do not like burgundy with olive']);
  });
  it('one chosen colour: that colour is learned from one answer, whatever is next to it', () => {
    const taste = buildTaste([feedbackEntry('dislike', three(), 'everyday', { reason: 'colours', colours: [BURGUNDY] })]);
    expect(points(outfit(BURGUNDY, WHITE), taste)).toBeLessThan(0);
    expect(points(outfit(OLIVE, BLACK), taste)).toBe(0);
    expect(tasteRows(taste).map((r) => r.text)).toEqual(['You do not like burgundy']);
  });
  it('offers every colour of a print, with its shade, and alike shades once', () => {
    const print = { ...piece('top', 'dressy-top', '#e02030'), colors: ['#e02030', '#e58030', '#6030a0', '#e22434'], is_patterned: true };
    const shown = outfitColours([print, piece('bottom', 'jeans', '#b05a5a')]);
    expect(shown.map((c) => c.hex)).toEqual(['#e02030', '#b05a5a', '#e58030', '#6030a0']);
    expect(new Set(shown.map((c) => c.name)).size).toBe(4);
  });
  it('a shade stands for shades that look like it, not for every red', () => {
    const taste = buildTaste([feedbackEntry('dislike', outfit('#e02030', BLACK), 'everyday', { reason: 'colours', colours: ['#e02030'] })]);
    expect(points(outfit('#d82a35', WHITE), taste)).toBeLessThan(0);
    for (const other of [BURGUNDY, '#b05a5a']) expect(points(outfit(other, WHITE), taste), other).toBe(0);
  });
  it('a colour picked from a print counts when it shows up elsewhere', () => {
    const print = { ...piece('top', 'dressy-top', '#e02030'), colors: ['#e02030', '#e58030'], is_patterned: true };
    const taste = buildTaste([feedbackEntry('dislike', [print, piece('bottom', 'jeans', OLIVE)], 'everyday', { reason: 'colours', colours: ['#e58030', OLIVE] })]);
    expect(points(outfit('#e58030', OLIVE), taste)).toBeLessThan(0);
    expect(points(outfit('#e02030', OLIVE), taste)).toBe(0);
  });
  it('wearing those shades speaks for them again; a name from an older row still counts', () => {
    const no = feedbackEntry('dislike', three(), 'everyday', { reason: 'colours', colours: ['burgundy', 'olive'] });
    const yes = feedbackEntry('worn', outfit(BURGUNDY, OLIVE), 'everyday');
    expect(buildTaste([no]).shades[0].value).toBeLessThan(0);
    expect(buildTaste([no, yes, yes, yes]).shades[0].value).toBeGreaterThan(0);
  });
  it('no choice counts for all the pairs, as before', () => {
    const taste = buildTaste([feedbackEntry('dislike', three(), 'everyday', { reason: 'colours' })]);
    for (const o of [outfit(BURGUNDY, OLIVE), outfit(BURGUNDY, BLACK), outfit(OLIVE, BLACK)]) expect(points(o, taste)).toBeLessThan(0);
  });
});

describe('removing what was learned', () => {
  const NOW = Date.parse('2026-12-19T12:00:00Z');
  const at = (day: string, colours: string[]) => ({ ...feedbackEntry('dislike', three(), 'everyday', { reason: 'colours', colours }), created_at: `2026-12-${day}T10:00:00Z` });
  const REMOVED = '2026-12-18T12:00:00Z';
  const texts = (entries: ReturnType<typeof at>[], forgotten = {}) => tasteRows(buildTaste(entries, NOW, forgotten)).map((r) => r.text);
  it('a pair or one colour leaves the list and the score; the rest stays', () => {
    const entries = [at('17', [BURGUNDY, OLIVE]), at('17', [BLACK])];
    expect(texts(entries)).toHaveLength(2);
    expect(texts(entries, { [PAIR]: REMOVED })).toEqual(['You do not like black']);
    expect(texts(entries, { ['shade:' + BLACK]: REMOVED })).toEqual(['You do not like burgundy with olive']);
    expect(points(outfit(BURGUNDY, OLIVE), buildTaste(entries, NOW, { [PAIR]: REMOVED }))).toBe(0);
  });
  it('newer choices teach it again', () => {
    expect(texts([at('17', [BURGUNDY, OLIVE]), at('19', [BURGUNDY, OLIVE])], { [PAIR]: REMOVED })).toEqual(['You do not like burgundy with olive']);
  });
  it('garment types can be removed too', () => {
    const worn = [1, 2, 3].map(() => ({ ...feedbackEntry('worn', three(), 'everyday'), created_at: '2026-12-17T10:00:00Z' }));
    const rows = (f = {}) => tasteRows(buildTaste(worn, NOW, f)).map((r) => r.text);
    expect(rows()).toContain('In Everyday you often wear: jeans');
    expect(rows({ 'type:everyday:jeans': REMOVED })).not.toContain('In Everyday you often wear: jeans');
  });
  it('only dates are read from the database', () => {
    expect(parseForgotten({ 'colour:red': REMOVED, 'colour:blue': 'like', 'colour:green': 3 })).toEqual({ 'colour:red': REMOVED });
    for (const bad of [null, undefined, 'x', []]) expect(parseForgotten(bad)).toEqual({});
  });
});
