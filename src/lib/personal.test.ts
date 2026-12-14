import { describe, expect, it } from 'vitest';
import { lookContext } from './looks';
import type { LookId } from './looks';
import { MAX_PERSONAL_POINTS, buildTaste, feedbackEntry, learnedColor, outfitKey, personalPoints } from './personal';
import type { FeedbackEntry, FeedbackSignal } from './personal';
import { computeScore, filterItems, generateOutfitCombinations } from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item } from './types';

/**
 * Learning from what the user does: an outfit they wore counts for its colours and garment types, an outfit they
 * do not like counts against them and is never suggested again. Little feedback moves little.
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
const RED = '#d62828';
const YELLOW = '#f2c41c';
const BLACK = '#111111';
const WHITE = '#f5f5f5';
const entry = (signal: FeedbackSignal, items: Item[], look: LookId = 'everyday'): FeedbackEntry => feedbackEntry(signal, items, look);
const times = (n: number, e: FeedbackEntry) => Array.from({ length: n }, () => e);
const ctx = (look: LookId, taste?: ReturnType<typeof buildTaste>): RecommenderContext => ({
  ...lookContext(look),
  temperature: 22,
  coldThreshold: 15,
  heatThreshold: 25,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] },
  wornHistory: [],
  now: new Date('2026-04-15T12:00:00').getTime(),
  taste
});

describe('what is learned', () => {
  const redYellow = () => [piece('top', 'tshirt', RED), piece('bottom', 'jeans', YELLOW)];
  const blackWhite = () => [piece('top', 'tshirt', BLACK), piece('bottom', 'jeans', WHITE)];

  it('without feedback nothing changes', () => {
    expect(personalPoints(redYellow(), 'everyday', buildTaste([]))).toBe(0);
  });

  it('a disliked outfit lowers other outfits with the same colours', () => {
    const taste = buildTaste([entry('dislike', redYellow())]);
    expect(personalPoints(redYellow(), 'everyday', taste)).toBeLessThan(0);
    expect(personalPoints(blackWhite(), 'everyday', buildTaste([entry('dislike', redYellow())]))).toBeGreaterThanOrEqual(-MAX_PERSONAL_POINTS);
  });

  it('a worn outfit raises other outfits with the same colours', () => {
    expect(personalPoints(blackWhite(), 'everyday', buildTaste([entry('worn', blackWhite())]))).toBeGreaterThan(0);
  });

  it('colours the user never wore get less than colours they did, even with the same garment types', () => {
    const taste = buildTaste(times(12, entry('worn', redYellow())));
    expect(personalPoints(redYellow(), 'everyday', taste)).toBeGreaterThan(personalPoints(blackWhite(), 'everyday', taste));
  });

  it('one signal moves a little, repeated signals move more, and it stays within the limit', () => {
    const one = personalPoints(redYellow(), 'everyday', buildTaste([entry('dislike', redYellow())]));
    const many = personalPoints(redYellow(), 'everyday', buildTaste(times(30, entry('dislike', redYellow()))));
    expect(Math.abs(one)).toBeLessThanOrEqual(4);
    expect(many).toBeLessThan(one);
    expect(many).toBeGreaterThanOrEqual(-MAX_PERSONAL_POINTS);
  });

  it('a dislike says nothing about the garment types: the next outfit with them may be liked', () => {
    const taste = buildTaste(times(5, entry('dislike', redYellow())));
    expect(personalPoints([piece('top', 'tshirt', BLACK), piece('bottom', 'jeans', WHITE)], 'everyday', taste)).toBe(0);
  });

  it('a disliked colour pair does not touch other colours: red + yellow says nothing about red + green', () => {
    const taste = buildTaste(times(5, entry('dislike', redYellow())));
    expect(personalPoints([piece('top', 'shirt', RED), piece('bottom', 'skirt', '#2a9d3f')], 'everyday', taste)).toBe(0);
    expect(personalPoints([piece('top', 'shirt', RED), piece('bottom', 'skirt', YELLOW)], 'everyday', taste)).toBeLessThan(0);
  });

  it('a garment type worn in Everyday says nothing about Streetwear', () => {
    const hoodie = () => [piece('top', 'hoodie'), piece('bottom', 'sweatpants')];
    const taste = buildTaste(times(5, entry('worn', hoodie(), 'everyday')));
    expect(personalPoints(hoodie(), 'everyday', taste)).toBeGreaterThan(0);
    expect(personalPoints(hoodie(), 'streetwear', taste)).toBe(0);
  });

  it('shoes do not count', () => {
    const taste = buildTaste(times(5, entry('worn', [piece('shoes', 'heels', RED), piece('top', 'tshirt', BLACK)])));
    expect(personalPoints([piece('top', 'shirt', WHITE), piece('shoes', 'heels', RED)], 'everyday', taste)).toBe(0);
  });
});

describe('colours are learned by name, not by rough group', () => {
  it('neutrals keep their own names', () => {
    expect(['#111111', '#f5f5f5', '#808080', '#1b2a4a', '#d9c3a0'].map(learnedColor)).toEqual(['black', 'white', 'grey', 'navy', 'beige']);
  });

  it('bright shades are named by their hue; pastel and dark shades get their own name (since 2026-12-14)', () => {
    expect(['#d62828', '#f28c28', '#f2c41c', '#2a9d3f', '#2f6fd6', '#7b3fc4', '#e85d9a'].map(learnedColor)).toEqual(['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink']);
    expect(learnedColor('#f7b6c8')).toBe('light pink');
    expect(learnedColor('#1f5a2e')).toBe('dark green');
  });
});

describe('an outfit the user does not like', () => {
  it('is the same outfit whatever the order, with other shoes or another coat', () => {
    const top = piece('top', 'tshirt');
    const bottom = piece('bottom', 'jeans');
    expect(outfitKey([top, bottom, piece('shoes', 'sneakers')])).toBe(outfitKey([piece('outerwear', 'coat'), bottom, top]));
  });

  it('is never suggested again; a worn outfit is not hidden', () => {
    const top = piece('top', 'tshirt');
    const other = piece('top', 'knit');
    const bottom = piece('bottom', 'jeans');
    const shoes = piece('shoes', 'sneakers');
    const closet = [top, other, bottom, shoes];
    const c = ctx('everyday', buildTaste([entry('dislike', [top, bottom, shoes])]));
    const list = generateOutfitCombinations(filterItems(closet, c), c);
    expect(list.length).toBe(1);
    expect(list[0].items.map((i) => i.id)).toContain(other.id);
    const worn = ctx('everyday', buildTaste([entry('worn', [top, bottom, shoes])]));
    expect(generateOutfitCombinations(filterItems(closet, worn), worn).length).toBe(2);
  });
});

describe('in the score', () => {
  const top = () => piece('top', 'tshirt', BLACK);
  const bottom = () => piece('bottom', 'jeans', WHITE);
  const shoes = () => piece('shoes', 'sneakers', BLACK);

  it('is shown separately and moves the total', () => {
    const [t, b, s] = [top(), bottom(), shoes()];
    const base = computeScore(ctx('everyday'), t, b, null, s);
    expect(base.personal).toBe(0);
    const liked = computeScore(ctx('everyday', buildTaste(times(5, entry('worn', [t, b])))), t, b, null, s);
    expect(liked.personal).toBeGreaterThan(0);
    expect(liked.total).toBe(Math.min(100, base.total + liked.personal));
  });

  it('never goes above 100 and never lifts an off-style outfit over its cap', () => {
    const [t, b, s] = [top(), bottom(), shoes()];
    expect(computeScore(ctx('everyday', buildTaste(times(40, entry('worn', [t, b])))), t, b, null, s).total).toBeLessThanOrEqual(100);
    const pink = piece('top', 'knit', '#f08cb0');
    const beige = piece('bottom', 'trousers', '#d9c3a0');
    const r = computeScore(ctx('formal', buildTaste(times(40, entry('worn', [pink, beige], 'formal')))), pink, beige, null, s);
    expect(r.offStyle).toBe(true);
    expect(r.total).toBeLessThanOrEqual(69);
  });

  it('brings the colours the user wears forward in the list', () => {
    const closet = [piece('top', 'tshirt', RED), piece('top', 'tshirt', BLACK), piece('bottom', 'jeans', WHITE), piece('shoes', 'sneakers', BLACK)];
    const wornRed = [closet[0], closet[2]];
    const taste = buildTaste(times(12, entry('worn', wornRed)));
    // on most days of two weeks; since 2026-12-14 a favourite is capped (MAX_LIKED_POINTS) so it does not lead every day
    let ledDays = 0;
    for (let day = 0; day < 14; day++) {
      const c = { ...ctx('everyday', taste), now: new Date('2026-04-15T12:00:00').getTime() + day * 86400000 };
      const list = generateOutfitCombinations(filterItems(closet, c), c);
      if (list[0].items.some((i) => i.id === closet[0].id)) ledDays++;
    }
    expect(ledDays).toBeGreaterThanOrEqual(10); // 12 of 14 on 2026-12-14
  });
});

describe('a single colour is learned only after it shows up in two different pairs', () => {
  const GREEN = '#2a9d3f';
  const outfit = (a: string, b: string, look: LookId = 'everyday') => [piece('top', 'tshirt', a), piece('bottom', 'jeans', b)];

  it('one disliked pair says nothing about the colour on its own', () => {
    const taste = buildTaste([entry('dislike', outfit(YELLOW, BLACK))]);
    expect(taste.features.has('colour:yellow')).toBe(false);
    expect(personalPoints(outfit(YELLOW, GREEN), 'everyday', taste)).toBe(0);
  });

  it('the same pair twice still is one pair', () => {
    const taste = buildTaste(times(3, entry('dislike', outfit(YELLOW, BLACK))));
    expect(taste.features.has('colour:yellow')).toBe(false);
  });

  it('two different disliked pairs with yellow: yellow is disliked, also next to a new colour', () => {
    const taste = buildTaste([entry('dislike', outfit(YELLOW, BLACK)), entry('dislike', outfit(YELLOW, WHITE))]);
    expect(taste.features.get('colour:yellow')).toBeLessThan(0);
    expect(personalPoints(outfit(YELLOW, GREEN), 'everyday', taste)).toBeLessThan(0);
  });

  it('a disliked colour is not cancelled by liked colours next to it', () => {
    const liked = times(10, entry('worn', outfit(BLACK, WHITE)));
    const taste = buildTaste([...liked, entry('dislike', outfit(YELLOW, RED)), entry('dislike', outfit(YELLOW, GREEN))]);
    // other garment types and another fit than the worn ones, so mainly the colours speak
    const yellowWithLiked = [piece('top', 'shirt', BLACK, { fit: 'loose' }), piece('bottom', 'skirt', WHITE, { fit: 'slim' }), piece('outerwear', 'puffer', YELLOW)];
    expect(personalPoints(yellowWithLiked, 'everyday', taste)).toBeLessThan(0);
  });
});

describe('the coat follows the learned taste', () => {
  it('after yellow is disliked twice, the black puffer is chosen over the yellow one', () => {
    const top = piece('top', 'knit', WHITE, { seasons: ['winter'] });
    const bottom = piece('bottom', 'jeans', '#4a6fa5');
    const yellowPuffer = piece('outerwear', 'puffer', YELLOW, { seasons: ['winter'] });
    const blackPuffer = piece('outerwear', 'puffer', '#3a3a3a', { seasons: ['winter'] });
    const shoes = piece('shoes', 'boots', BLACK, { seasons: ['winter'] });
    const closet = [top, bottom, yellowPuffer, blackPuffer, shoes];
    const cold = (taste?: ReturnType<typeof buildTaste>) => ({ ...ctx('everyday', taste), temperature: 2 });
    const coatOf = (c: RecommenderContext) => generateOutfitCombinations(filterItems(closet, c), c)[0].items.find((i) => i.category === 'outerwear')?.id;
    const taste = buildTaste([
      entry('dislike', [piece('top', 'tshirt', YELLOW), piece('bottom', 'jeans', BLACK)]),
      entry('dislike', [piece('top', 'tshirt', YELLOW), piece('bottom', 'skirt', '#2f6fd6')])
    ]);
    expect(coatOf(cold(taste))).toBe(blackPuffer.id);
  });
});
