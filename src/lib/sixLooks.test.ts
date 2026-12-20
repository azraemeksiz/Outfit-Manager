import { describe, expect, it } from 'vitest';
import { LOOKS, isPushedBack, lookContext } from './looks';
import type { LookId } from './looks';
import { buildTaste, tasteRows } from './personal';
import type { FeedbackEntry } from './personal';
import { diagnoseEmpty, filterItems, generateOutfitCombinations } from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item } from './types';

const describeTaste = (taste: ReturnType<typeof buildTaste>) => tasteRows(taste).map((r) => r.text);

/**
 * Six looks, each with a clear "when do I wear this" (2026-12-19). Formal is for a presentation, an exam or an
 * interview; Night out is for a party, a bar or a nice dinner.
 */
let nextId = 1;
const BLACK = '#111111', WHITE = '#f5f5f5', NAVY = '#1b2a4a', BEIGE = '#d9c3a0', PINK = '#f7b6c8', BLUE = '#2f6fd6', LIGHT_DENIM = '#8fb0d6', DARK_DENIM = '#1f2a44';
const piece = (category: string, type: string, color = BLACK, over: Partial<Item> = {}): Item => ({
  id: nextId++, name: `${type} ${color}`, category, type, selected_color: color, colors: [color],
  fit: category === 'shoes' ? null : 'regular', seasons: ['all-season'], status: 'Clean', occasions: [], is_patterned: false, ...over
});
const ctx = (look: LookId, temperature = 20): RecommenderContext => ({
  ...lookContext(look), temperature, coldThreshold: 11, heatThreshold: 25, lightOuterwearMax: 17,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] }, wornHistory: [], now: new Date('2026-12-19T12:00:00').getTime()
});
const run = (items: Item[], look: LookId, t = 20) => generateOutfitCombinations(filterItems(items, ctx(look, t)), ctx(look, t));
const stays = (p: Item, look: LookId, t = 20) => filterItems([p], ctx(look, t)).length === 1;
const types = (list: ReturnType<typeof run>) => list.map((s) => s.items.map((i) => i.type).join('+'));

describe('the six looks', () => {
  it('are Everyday, Formal, Night out, Sport, Streetwear and Maximalist', () => {
    expect(LOOKS.map((l) => [l.id, l.label])).toEqual([
      ['everyday', 'Everyday'], ['formal', 'Formal'], ['out', 'Night out'], ['sport', 'Sport'], ['streetwear', 'Streetwear'], ['maximalist', 'Maximalist']
    ]);
  });

  it('feedback saved for a removed look does not show up under another look', () => {
    const entry = (look: string): FeedbackEntry => ({ signal: 'worn', look, outfit_key: '1-2', items: [piece('top', 'tshirt', BLACK), piece('bottom', 'jeans', BLACK)] }) as unknown as FeedbackEntry;
    const lines = describeTaste(buildTaste([entry('minimal'), entry('minimal'), entry('minimal')]));
    expect(lines.filter((l) => l.startsWith('In '))).toEqual([]);
    expect(describeTaste(buildTaste([entry('everyday'), entry('everyday'), entry('everyday')])).some((l) => l.startsWith('In Everyday'))).toBe(true);
  });
});

describe('Formal: what you wear to a presentation', () => {
  it('never jeans, a T-shirt, a polo, sneakers, a corset, a party skirt or an evening dress', () => {
    for (const [c, t] of [['bottom', 'jeans'], ['top', 'tshirt'], ['top', 'polo'], ['shoes', 'sneakers'], ['top', 'dressy-top'], ['bottom', 'party-skirt'], ['dress', 'evening-dress']])
      expect(stays(piece(c, t), 'formal'), t).toBe(false);
  });
  it('a shirt with chinos and loafers is enough (a man without tailored trousers gets a list)', () => {
    expect(run([piece('top', 'shirt', WHITE), piece('bottom', 'casual-trousers', BEIGE), piece('shoes', 'loafers', '#5a3a22')], 'formal')).toHaveLength(1);
  });
  it('a coloured or patterned sweater stays out; a plain black, grey, navy, white or beige one may come', () => {
    for (const color of [PINK, BLUE]) expect(stays(piece('top', 'knit', color), 'formal'), color).toBe(false);
    expect(stays(piece('top', 'knit', NAVY, { is_patterned: true }), 'formal')).toBe(false);
    for (const color of [BLACK, '#808080', NAVY, WHITE, BEIGE]) expect(stays(piece('top', 'knit', color), 'formal'), color).toBe(true);
  });
  it('casual trousers only plain and calm (chinos); printed or bright everyday trousers stay out, but not of Everyday', () => {
    for (const color of [BLACK, NAVY, BEIGE, '#808080', '#5a3a22', '#6b6b3a']) expect(stays(piece('bottom', 'casual-trousers', color), 'formal'), color).toBe(true);
    const printed = piece('bottom', 'casual-trousers', BEIGE, { is_patterned: true });
    expect(stays(printed, 'formal')).toBe(false);
    expect(stays(piece('bottom', 'casual-trousers', PINK), 'formal')).toBe(false);
    expect(stays(printed, 'everyday')).toBe(true);
    expect(run([piece('top', 'tshirt', WHITE), printed, piece('shoes', 'sneakers', WHITE)], 'everyday')).toHaveLength(1);
  });
  it('the sweater comes after every shirt outfit', () => {
    const list = run([piece('top', 'knit', BLACK), piece('top', 'shirt', WHITE), piece('top', 'sleeveless-blouse', WHITE),
      piece('bottom', 'trousers', BLACK), piece('bottom', 'casual-trousers', BEIGE), piece('shoes', 'loafers', BLACK)], 'formal');
    const knit = types(list).map((t) => t.includes('knit'));
    expect(knit).toContain(true);
    expect(knit.indexOf(true)).toBeGreaterThan(knit.lastIndexOf(false));
  });
  it('a light blue shirt is as welcome as before: pastel is not pushed back', () => {
    expect(run([piece('top', 'shirt', '#bcd4ee'), piece('bottom', 'trousers', NAVY), piece('shoes', 'loafers', BLACK)], 'formal')[0].score).toBeGreaterThanOrEqual(80);
  });
  it('two patterned pieces never go together', () => {
    const list = run([piece('top', 'shirt', WHITE, { is_patterned: true }), piece('bottom', 'trousers', NAVY, { is_patterned: true }), piece('shoes', 'loafers', BLACK)], 'formal');
    expect(list).toHaveLength(0);
  });
  it('an empty list says what to add', () => {
    const items = [piece('top', 'tshirt'), piece('bottom', 'jeans')];
    expect(diagnoseEmpty(items, ctx('formal')).message).toMatch(/shirt or blouse/i);
  });
});

describe('Night out: a party, a bar, a nice dinner', () => {
  it('every outfit holds an evening piece: a T-shirt or a sweater with jeans is not enough', () => {
    for (const top of ['tshirt', 'knit', 'longsleeve', 'tank'])
      expect(run([piece('top', top), piece('bottom', 'jeans', DARK_DENIM), piece('shoes', 'boots')], 'out'), top).toHaveLength(0);
    for (const top of ['dressy-top', 'halter', 'sleeveless-blouse', 'shirt'])
      expect(run([piece('top', top), piece('bottom', 'jeans', DARK_DENIM), piece('shoes', 'boots')], 'out'), top).toHaveLength(1);
  });
  it('a plain tank works with a party skirt, a T-shirt under a leather jacket', () => {
    expect(run([piece('top', 'tank'), piece('bottom', 'party-skirt'), piece('shoes', 'heels')], 'out')).toHaveLength(1);
    expect(run([piece('top', 'tshirt'), piece('bottom', 'jeans', DARK_DENIM), piece('outerwear', 'leather-jacket', BLACK), piece('shoes', 'boots')], 'out', 15)).toHaveLength(1);
  });
  it('a dark polo is an evening piece, a light one is not', () => {
    const list = (color: string) => run([piece('top', 'polo', color), piece('bottom', 'trousers', BLACK), piece('shoes', 'loafers', BLACK)], 'out');
    expect(list(BLACK)).toHaveLength(1);
    expect(list(WHITE)).toHaveLength(0);
  });
  it('tailored trousers and dark jeans come before light jeans and chinos', () => {
    const list = run([piece('top', 'shirt', BLACK), piece('top', 'shirt', '#3a0f1c'), piece('bottom', 'casual-trousers', BEIGE), piece('bottom', 'jeans', LIGHT_DENIM), piece('bottom', 'jeans', DARK_DENIM), piece('bottom', 'trousers', BLACK), piece('shoes', 'boots')], 'out');
    const order = list.map((s) => s.items.find((i) => i.category === 'bottom')!.name);
    expect(new Set(order.slice(0, 2))).toEqual(new Set([`jeans ${DARK_DENIM}`, `trousers ${BLACK}`]));
    const late = (b: string) => b.startsWith('casual-trousers') || b === `jeans ${LIGHT_DENIM}`;
    const firstLate = order.findIndex(late);
    expect(order.slice(firstLate).every(late)).toBe(true);
    const small = run([piece('top', 'shirt', BLACK), piece('bottom', 'casual-trousers', BEIGE), piece('bottom', 'trousers', BLACK), piece('shoes', 'boots')], 'out');
    expect(types(small)).toEqual(['shirt+trousers+boots', 'shirt+casual-trousers+boots']);
  });
  it('an evening dress may come, but last', () => {
    const list = run([piece('dress', 'evening-dress'), piece('dress', 'smart-dress'), piece('shoes', 'heels')], 'out');
    expect(types(list)).toEqual(['smart-dress+heels', 'evening-dress+heels']);
  });
  it('an empty list says what to add', () => {
    expect(diagnoseEmpty([piece('top', 'tshirt'), piece('bottom', 'jeans')], ctx('out')).message).toMatch(/party skirt/i);
  });
});

describe('Streetwear and Maximalist', () => {
  it('Streetwear keeps a regular shirt or sweater for the end; a loose one is fine', () => {
    for (const t of ['shirt', 'knit']) {
      expect(isPushedBack(piece('top', t), LOOKS.find((l) => l.id === 'streetwear')!), t).toBe(true);
      expect(isPushedBack(piece('top', t, BLACK, { fit: 'loose' }), LOOKS.find((l) => l.id === 'streetwear')!), t).toBe(false);
    }
  });
  it('Maximalist never shows slippers', () => expect(stays(piece('shoes', 'slippers'), 'maximalist')).toBe(false));
});
