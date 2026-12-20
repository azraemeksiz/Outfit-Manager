import { describe, expect, it } from 'vitest';
import { lookContext } from './looks';
import { filterItems, generateOutfitCombinations } from './recommender';
import type { RecommenderContext } from './recommender';
import type { StyleId } from './styles';
import type { CalendarEntry, Item } from './types';

/**
 * Stage v3 / S4: coat and shoes are chosen with pattern and freshness in mind, and the same pieces do
 * not come back day after day. Colour and pattern of the whole outfit still decide first.
 */

let nextId = 1;
const piece = (category: string, name: string, colors: string[], over: Partial<Item> = {}): Item => ({
  id: nextId++,
  name,
  category,
  status: 'Clean',
  seasons: ['all-season'],
  occasions: ['Casual'],
  is_patterned: false,
  selected_color: colors[0],
  colors,
  last_worn_date: null,
  ...over
});

const NOW = new Date('2026-11-03T12:00:00').getTime();
const ctxFor = (style: StyleId | null, over: Partial<RecommenderContext> = {}): RecommenderContext => ({
  occasion: 'Casual',
  temperature: 10,
  coldThreshold: 15,
  heatThreshold: 25,
  style,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] },
  wornHistory: [],
  now: NOW,
  ...over
});

const suggest = (items: Item[], ctx: RecommenderContext, limit = 10) =>
  generateOutfitCombinations(filterItems(items, ctx), ctx, limit);

describe('side pieces are chosen with the print in mind', () => {
  it('a loud coat is not added on top of a patterned top when a plain coat fits as well', () => {
    // The loud coat has the lower id, so it used to win every colour tie.
    const loudCoat = piece('outerwear', 'animal coat', ['#7a4a28', '#f2ede6', '#2b1d14'], { is_patterned: true });
    const plainCoat = piece('outerwear', 'brown coat', ['#7a4a28']);
    const items = [
      piece('top', 'polka top', ['#e8dcc4', '#5a2d1a'], { is_patterned: true, fit: 'regular' }),
      piece('bottom', 'beige pants', ['#d2b48c'], { fit: 'regular' }),
      piece('shoes', 'white sneakers', ['#f5f5f5']),
      loudCoat,
      plainCoat
    ];
    const result = suggest(items, ctxFor('formal'));
    expect(result.length).toBeGreaterThan(0);
    for (const s of result) {
      expect(s.items.map((i) => i.id), JSON.stringify(s.scoreBreakdown)).toContain(plainCoat.id);
      expect(s.items.map((i) => i.id)).not.toContain(loudCoat.id);
    }
  });

  it('patterned shoes are not added to a patterned outfit when plain ones fit as well', () => {
    const loudShoes = piece('shoes', 'leopard sneakers', ['#7a4a28', '#f2ede6', '#2b1d14'], { is_patterned: true });
    const plainShoes = piece('shoes', 'brown sneakers', ['#7a4a28']);
    const items = [
      piece('top', 'striped shirt', ['#1f2a44', '#f5f5f5'], { is_patterned: true, fit: 'regular' }),
      piece('bottom', 'beige pants', ['#d2b48c'], { fit: 'regular' }),
      piece('outerwear', 'black jacket', ['#1a1a1a']),
      loudShoes,
      plainShoes
    ];
    for (const s of suggest(items, ctxFor('formal'))) {
      expect(s.items.map((i) => i.id)).toContain(plainShoes.id);
    }
  });

  it('without a style the colour decides as before (no pattern preference is invented)', () => {
    const a = piece('outerwear', 'coat a', ['#1a1a1a']);
    const b = piece('outerwear', 'coat b', ['#1a1a1a']);
    const items = [piece('top', 'tee', ['#f5f5f5']), piece('bottom', 'jeans', ['#4a6fa5']), piece('shoes', 'sneakers', ['#f5f5f5']), a, b];
    expect(suggest(items, ctxFor(null)).length).toBeGreaterThan(0);
  });
});

describe('side pieces: freshness', () => {
  it('prefers the coat and shoes that have not been worn lately (everything else equal)', () => {
    const wornCoat = piece('outerwear', 'worn coat', ['#1a1a1a'], { last_worn_date: '2026-11-02' });
    const freshCoat = piece('outerwear', 'fresh coat', ['#1a1a1a']);
    const wornShoes = piece('shoes', 'worn shoes', ['#f5f5f5'], { last_worn_date: '2026-11-02' });
    const freshShoes = piece('shoes', 'fresh shoes', ['#f5f5f5']);
    const items = [
      piece('top', 'tee', ['#f5f5f5'], { fit: 'regular' }),
      piece('bottom', 'jeans', ['#d2b48c'], { fit: 'regular' }),
      wornCoat,
      freshCoat,
      wornShoes,
      freshShoes
    ];
    for (const s of suggest(items, ctxFor('formal'))) {
      const ids = s.items.map((i) => i.id);
      expect(ids).toContain(freshCoat.id);
      expect(ids).toContain(freshShoes.id);
    }
  });

  it('freshness never beats a clearly better colour match', () => {
    // black jacket worn yesterday, but the only other coat is bright orange against a calm outfit
    const blackJacket = piece('outerwear', 'black jacket', ['#1a1a1a'], { type: 'coat', last_worn_date: '2026-11-02' });
    const orangeCoat = piece('outerwear', 'orange coat', ['#e8702a'], { type: 'coat' });
    const items = [
      piece('top', 'shirt', ['#f5f5f5'], { type: 'shirt', fit: 'regular' }),
      piece('bottom', 'chinos', ['#d2b48c'], { type: 'casual-trousers', fit: 'regular' }),
      piece('shoes', 'loafers', ['#f5f5f5'], { type: 'loafers' }),
      blackJacket,
      orangeCoat
    ];
    const result = suggest(items, { ...ctxFor('formal'), ...lookContext('formal') });
    expect(result.length).toBeGreaterThan(0);
    for (const s of result) expect(s.items.map((i) => i.id)).toContain(blackJacket.id);
  });
});

describe('14 days of wearing the top suggestion', () => {
  const closet = (): Item[] => [
    piece('top', 'white tee', ['#f5f5f5'], { fit: 'regular' }),
    piece('top', 'black tee', ['#101010'], { fit: 'regular' }),
    piece('top', 'grey hoodie', ['#9a9a9a'], { fit: 'loose' }),
    piece('top', 'striped shirt', ['#1f2a44', '#f5f5f5'], { fit: 'regular', is_patterned: true }),
    piece('top', 'floral blouse', ['#f4a6c0', '#28a050', '#f5f5f5'], { fit: 'regular', is_patterned: true }),
    piece('bottom', 'blue jeans', ['#4a6fa5'], { fit: 'regular' }),
    piece('bottom', 'black jeans', ['#101010'], { fit: 'slim' }),
    piece('bottom', 'beige chinos', ['#d2b48c'], { fit: 'regular' }),
    piece('bottom', 'dark skirt', ['#1a1a1a'], { fit: 'regular' }),
    piece('shoes', 'white sneakers', ['#f5f5f5']),
    piece('shoes', 'black boots', ['#101010']),
    piece('shoes', 'tan loafers', ['#b08d5b']),
    piece('outerwear', 'camel coat', ['#b08d5b']),
    piece('outerwear', 'black jacket', ['#1a1a1a'])
  ];

  function simulate(style: StyleId | null, days = 14) {
    let items = closet();
    const history: CalendarEntry[] = [];
    const days_: { top?: number; bottom?: number; coat?: number; shoes?: number; score: number }[] = [];
    for (let d = 0; d < days; d++) {
      const now = NOW + d * 86400000;
      const date = new Date(now).toISOString().slice(0, 10);
      const ctx = ctxFor(style, { now, wornHistory: history });
      const best = suggest(items, ctx)[0];
      if (!best) break;
      const by = (c: string) => best.items.find((i) => i.category === c)?.id;
      days_.push({ top: by('top'), bottom: by('bottom'), coat: by('outerwear'), shoes: by('shoes'), score: best.score });
      const wornIds = new Set(best.items.map((i) => i.id));
      items = items.map((i) => (wornIds.has(i.id) ? { ...i, last_worn_date: date } : i));
      history.push({ date, is_worn: true, outfits: { item_list: best.items } });
    }
    const repeats = (key: 'top' | 'bottom' | 'coat' | 'shoes') =>
      days_.filter((day, i) => i > 0 && day[key] !== undefined && day[key] === days_[i - 1][key]).length;
    const used = new Set(days_.flatMap((day) => [day.top, day.bottom, day.coat, day.shoes]));
    return {
      days: days_.length,
      repeats: { top: repeats('top'), bottom: repeats('bottom'), coat: repeats('coat'), shoes: repeats('shoes') },
      distinct: used.size,
      minScore: Math.min(...days_.map((d) => d.score))
    };
  }

  it('the coat and the shoes do not repeat day after day', () => {
    const r = simulate('formal');
    console.log('VARIETY formal', JSON.stringify(r));
    expect(r.days).toBe(14);
    expect(r.repeats.coat).toBeLessThanOrEqual(6);
    expect(r.repeats.shoes).toBeLessThanOrEqual(6);
  });

  it('the main pieces rotate too, and no day is a bad suggestion just for variety', () => {
    const r = simulate('formal');
    expect(r.repeats.top).toBeLessThanOrEqual(3);
    expect(r.repeats.bottom).toBeLessThanOrEqual(4);
    expect(r.distinct).toBeGreaterThanOrEqual(10);
    expect(r.minScore).toBeGreaterThanOrEqual(60);
  });

  it('without a style the pieces rotate as well', () => {
    const r = simulate(null);
    console.log('VARIETY no style', JSON.stringify(r));
    expect(r.repeats.coat).toBeLessThanOrEqual(6);
    expect(r.repeats.shoes).toBeLessThanOrEqual(6);
  });
});
