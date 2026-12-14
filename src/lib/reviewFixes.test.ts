import { describe, expect, it } from 'vitest';
import { explainOutfit } from './explain';
import { dayOutlook } from './forecast';
import { lookContext } from './looks';
import type { LookId } from './looks';
import { buildTaste, describeTaste, feedbackEntry, isAvoided, learnedColor, personalPoints } from './personal';
import type { DislikeReason, FeedbackEntry } from './personal';
import { filterItems, generateOutfitCombinations, isWarmTop, swapPiece } from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item, ScoreBreakdown, Suggestion } from './types';

/** Defects found by the check of 2026-12-14 (personalisation, rain, explanations); one test each. */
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
const NOW = new Date('2026-04-15T12:00:00').getTime();
const dislike = (items: Item[], reason: DislikeReason | null, pieceId?: number, look: LookId = 'everyday', createdAt?: string): FeedbackEntry => ({
  ...feedbackEntry('dislike', items, look, { reason, pieceId }),
  ...(createdAt ? { created_at: createdAt } : {})
});
const ctx = (look: LookId, temperature: number, taste?: ReturnType<typeof buildTaste>): RecommenderContext => ({
  ...lookContext(look),
  temperature,
  coldThreshold: 10,
  heatThreshold: 25,
  lightOuterwearMax: 17,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] },
  wornHistory: [],
  now: NOW,
  taste
});

describe('the "learned" list does not read a dislike as a like', () => {
  it('a style dislike is shown as "you do not like", never as "you prefer"', () => {
    const outfits = [
      [piece('top', 'tshirt', '#f5f5f5'), piece('bottom', 'casual-trousers', '#111111')],
      [piece('top', 'tshirt', '#d62828'), piece('bottom', 'jeans', '#f2c41c')],
      [piece('top', 'tshirt', '#1b2a4a'), piece('bottom', 'jeans', '#d9c3a0')]
    ];
    const lines = describeTaste(buildTaste(outfits.map((o) => dislike(o, 'style')), NOW)).join(' | ');
    expect(lines).not.toMatch(/you prefer|you often wear|you wear plain/i);
    expect(lines).toMatch(/do not like/i);
  });
});

describe('"one piece" on a dress', () => {
  it('the dress is avoided only with those shoes, not in every outfit', () => {
    const dressA = piece('dress', 'casual-dress', '#d62828');
    const sneakers = piece('shoes', 'sneakers', '#f5f5f5');
    const flats = piece('shoes', 'flats', '#111111');
    const taste = buildTaste([dislike([dressA, sneakers], 'piece', dressA.id)], NOW);
    expect(isAvoided([dressA, sneakers], taste)).toBe(true);
    expect(isAvoided([dressA, flats], taste)).toBe(false);
  });
});

describe('old dislikes of a single colour fade too', () => {
  it('a colour disliked a year ago pulls far less than one disliked this week', () => {
    const red = '#d62828';
    const make = (when: string) => [
      dislike([piece('top', 'tshirt', red), piece('bottom', 'jeans', '#f2c41c')], 'colours', undefined, 'everyday', when),
      dislike([piece('top', 'tshirt', red), piece('bottom', 'jeans', '#111111')], 'colours', undefined, 'everyday', when)
    ];
    const old = buildTaste(make('2025-04-15T12:00:00'), NOW).features.get('colour:red') ?? 0;
    const fresh = buildTaste(make('2026-04-14T12:00:00'), NOW).features.get('colour:red') ?? 0;
    expect(fresh).toBeLessThan(0);
    expect(Math.abs(old)).toBeLessThan(Math.abs(fresh) / 3);
    const redOutfit = [piece('top', 'shirt', red), piece('bottom', 'skirt', '#f5f5f5')];
    expect(personalPoints(redOutfit, 'everyday', buildTaste(make('2025-04-15T12:00:00'), NOW))).toBeGreaterThan(-2);
  });
});

const breakdown = (over: Partial<ScoreBreakdown> = {}): ScoreBreakdown =>
  ({
    total: 80, weather: 10, color: 27, pattern: 15, silhouette: 15, occasion: 20, history: 9, personal: 0,
    combinationStatus: 'new', offStyle: false, colorHarmony: 'neutral', silhouetteType: 'regular',
    max: { weather: 10, color: 30, pattern: 15, silhouette: 15, history: 10, occasion: 20 },
    ...over
  }) as ScoreBreakdown;

describe('the sentences on the card stay true', () => {
  it('no "Right for 5°C" when the card says there is no suitable coat', () => {
    const s: Suggestion = { items: [piece('top', 'knit'), piece('bottom', 'jeans')], score: 90, scoreBreakdown: breakdown(), type: 'top+bottom', outerwearMissing: true };
    expect(explainOutfit(s, { temperature: 5, lookLabel: 'Everyday', now: NOW }).join(' ')).not.toMatch(/Right for/);
  });

  it('days not worn are counted like the freshness score: whole local days, the same all day long', () => {
    const jeans = piece('bottom', 'jeans', '#111111', { name: 'black jeans', last_worn_date: '2026-04-07' });
    const s: Suggestion = { items: [piece('top', 'tshirt', '#f5f5f5', { last_worn_date: '2026-04-14' }), jeans], score: 80, scoreBreakdown: breakdown(), type: 'top+bottom' };
    for (const time of ['09:00', '13:30', '23:00']) {
      const lines = explainOutfit(s, { temperature: null, lookLabel: 'Everyday', now: new Date(`2026-04-15T${time}:00`).getTime() });
      expect(lines, time).toContain("You haven't worn your black jeans for 8 days.");
    }
  });
});

describe('a swapped outfit gets its own notes', () => {
  it('swapping a skirt for trousers drops "wear tights"', () => {
    const tee = piece('top', 'tshirt', '#f5f5f5');
    const skirt = piece('bottom', 'skirt', '#111111');
    const trousers = piece('bottom', 'casual-trousers', '#1b2a4a');
    const shoes = piece('shoes', 'sneakers', '#f5f5f5');
    const jacket = piece('outerwear', 'denim-jacket', '#4a6fa5', { seasons: ['spring-fall'] });
    const c = ctx('everyday', 14);
    const closet = [tee, skirt, trousers, shoes, jacket];
    const withSkirt = generateOutfitCombinations(filterItems(closet, c), c).find((s) => s.items.some((i) => i.id === skirt.id))!;
    expect(withSkirt.tightsHint).toBe(true);
    const swapped = swapPiece(withSkirt, skirt.id, filterItems(closet, c), c)!;
    expect(swapped.items.some((i) => i.id === trousers.id)).toBe(true);
    expect(swapped.tightsHint).toBeFalsy();
  });
});

describe('the outlook looks a few hours ahead, also past midnight (user decision 2026-12-14)', () => {
  const limits = { coldThreshold: 10, lightOuterwearMax: 17, heatThreshold: 25 };
  it('at 23:00, rain at 02:00 is reported', () => {
    const probs = Array(48).fill(0);
    probs[26] = 90; // 02:00 tomorrow
    expect(dayOutlook({ apparent_temperature: Array(48).fill(15), precipitation_probability: probs }, 23, limits).rain).toEqual({ fromHour: 2 });
  });
  it('rain more than 7 hours ahead is not reported', () => {
    const probs = Array(48).fill(0);
    probs[17] = 90;
    expect(dayOutlook({ apparent_temperature: Array(48).fill(15), precipitation_probability: probs }, 10, limits).rain).toBeNull();
  });
  it('getting colder after midnight is reported with its hour', () => {
    const temps = Array(48).fill(20);
    temps[25] = 5;
    expect(dayOutlook({ apparent_temperature: temps }, 22, limits).colder).toEqual({ atHour: 1, temperature: 5, needs: 'coat' });
  });
});

describe('"Every piece suits" is only said when it is true', () => {
  const s = (occasion: number): Suggestion => ({ items: [piece('top', 'knit'), piece('bottom', 'jeans'), piece('shoes', 'loafers')], score: 80, scoreBreakdown: breakdown({ occasion, colorHarmony: null, history: 0 }), type: 'top+bottom' });
  it('one piece only neutral for the look (18 of 20 points): not said', () => {
    expect(explainOutfit(s(18), { temperature: null, lookLabel: 'Everyday', now: NOW }).join(' ')).not.toMatch(/Every piece/);
  });
  it('all favoured (20 of 20): said', () => {
    expect(explainOutfit(s(20), { temperature: null, lookLabel: 'Everyday', now: NOW })).toContain('Every piece suits Everyday.');
  });
  it('never for Maximalist or Indoor', () => {
    expect(explainOutfit(s(20), { temperature: null, lookLabel: 'Maximalist', now: NOW }).join(' ')).not.toMatch(/Every piece/);
  });
});

describe('a jacket over a shirt in light jacket weather (audit 2026-12-14, user decision)', () => {
  const run = (top: Item, rain = false, jacket: Item = piece('outerwear', 'light-jacket', '#4a6fa5', { seasons: ['spring-fall'] })) => {
    const c = { ...ctx('everyday', 14), rain };
    const closet = [top, piece('bottom', 'jeans', '#3b5b8a'), jacket, piece('shoes', 'sneakers', '#f5f5f5')];
    return generateOutfitCombinations(filterItems(closet, c), c)[0];
  };
  it('a flannel shirt tagged for winter still gets a jacket: only a sweater or hoodie is warm enough alone', () => {
    const flannel = piece('top', 'shirt', '#8b2e2e', { seasons: ['winter', 'spring-fall'] });
    expect(run(flannel).items.some((i) => i.category === 'outerwear')).toBe(true);
  });
  it('a sweater still needs no jacket', () => {
    const knit = piece('top', 'knit', '#1b2a4a', { seasons: ['winter', 'spring-fall'] });
    expect(run(knit).items.some((i) => i.category === 'outerwear')).toBe(false);
  });
  it('a top without a type is judged by its season tag as before', () => {
    expect(isWarmTop(piece('top', 'x', '#1b2a4a', { type: null, seasons: ['winter'] }))).toBe(true);
    expect(isWarmTop(piece('top', 'x', '#1b2a4a', { type: null, seasons: ['summer', 'winter'] }))).toBe(false);
  });
  it('rain over a sweater: a trench counts as rainwear too', () => {
    const knit = piece('top', 'knit', '#1b2a4a', { seasons: ['winter', 'spring-fall'] });
    const trench = piece('outerwear', 'trench', '#c2a47a', { seasons: ['spring-fall'] });
    expect(run(knit, true, trench).items.find((i) => i.category === 'outerwear')?.type).toBe('trench');
  });
});

describe('learning tells shades apart (user request 2026-12-14: "colours are too general")', () => {
  it('burgundy is not red, light blue is not blue, mustard is not yellow', () => {
    expect(learnedColor('#6d1a2b')).toBe('burgundy');
    expect(learnedColor('#d62828')).toBe('red');
    expect(learnedColor('#9cc3e6')).toBe('light blue');
    expect(learnedColor('#2f6fd6')).toBe('blue');
    expect(learnedColor('#b8860b')).toBe('mustard');
    expect(learnedColor('#f2c41c')).toBe('yellow');
    expect(learnedColor('#c8a2e8')).toBe('lilac');
    expect(learnedColor('#a0461e')).toBe('rust');
  });
  it('disliking red does not pull a burgundy piece down', () => {
    const red = '#d62828';
    const taste = buildTaste([
      dislike([piece('top', 'tshirt', red), piece('bottom', 'jeans', '#f2c41c')], 'colours', undefined, 'everyday'),
      dislike([piece('top', 'tshirt', red), piece('bottom', 'jeans', '#111111')], 'colours', undefined, 'everyday')
    ], NOW);
    expect(taste.features.get('colour:red')).toBeLessThan(0);
    expect(personalPoints([piece('top', 'knit', '#6d1a2b'), piece('bottom', 'skirt', '#f5f5f5')], 'everyday', taste)).toBe(0);
  });
});

describe('skirts and dresses in the cold, with tights (user decision 2026-12-14)', () => {
  const closetWith = (bottom: Item) => [piece('top', 'knit', '#1b2a4a', { seasons: ['winter'] }), bottom,
    piece('outerwear', 'coat', '#3a3a3a', { seasons: ['winter'] }), piece('shoes', 'boots', '#111111', { seasons: ['winter'] })];
  const at4 = (bottom: Item) => {
    const c = ctx('everyday', 4);
    return generateOutfitCombinations(filterItems(closetWith(bottom), c), c);
  };
  it('a skirt for spring and autumn comes in coat weather, with the tights note', () => {
    const list = at4(piece('bottom', 'skirt', '#8b5a2b', { seasons: ['spring-fall'] }));
    expect(list.length).toBeGreaterThan(0);
    expect(list[0].tightsHint).toBe(true);
  });
  it('a dress for all seasons comes too', () => {
    const c = ctx('everyday', 4);
    const items = [piece('dress', 'casual-dress', '#1b2a4a', { seasons: ['all-season'] }), piece('outerwear', 'coat', '#3a3a3a', { seasons: ['winter'] }), piece('shoes', 'boots', '#111111', { seasons: ['winter'] })];
    expect(generateOutfitCombinations(filterItems(items, c), c).length).toBeGreaterThan(0);
  });
  it('a summer-only skirt does not, and shorts still need a winter tag', () => {
    expect(at4(piece('bottom', 'skirt', '#f2c41c', { seasons: ['summer'] }))).toHaveLength(0);
    expect(at4(piece('bottom', 'shorts', '#3b5b8a', { seasons: ['spring-fall'] }))).toHaveLength(0);
  });
});
