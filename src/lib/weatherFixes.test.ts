import { describe, expect, it } from 'vitest';
import { getLook, lookContext } from './looks';
import type { LookId } from './looks';
import {
  INCOMPLETE_OUTFIT_CAP,
  filterItems,
  fitsWeather,
  generateOutfitCombinations,
  scoreWeatherNorm
} from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item } from './types';

/**
 * Found by the algorithm audit of 2026-11-19:
 * 1. sweaters and hoodies were suggested at 28-35 C (a "spring-fall" tag let them through the heat filter),
 * 2. a thin jacket beat a warm coat at -5 C (the look's preference outweighed the weather),
 * 3. an outfit without shoes could score 95 and nothing told the user.
 */
let nextId = 1;
const piece = (category: string, type: string | null, seasons: string[], over: Partial<Item> = {}): Item => ({
  id: nextId++,
  name: type ?? category,
  category,
  type,
  status: 'Clean',
  seasons,
  occasions: [],
  is_patterned: false,
  selected_color: '#808080',
  ...over
});

const ctx = (temperature: number, over: Partial<RecommenderContext> = {}): RecommenderContext => ({
  occasion: '',
  temperature,
  coldThreshold: 15,
  heatThreshold: 25,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] },
  wornHistory: [],
  now: new Date('2026-04-15T12:00:00').getTime(),
  ...over
});
const lookCtx = (look: LookId, temperature: number) => ctx(temperature, lookContext(look));
const suggest = (items: Item[], c: RecommenderContext) => generateOutfitCombinations(filterItems(items, c), c);

const WARM = ['winter', 'spring-fall'];

describe('heat: a sweater or hoodie above the heat threshold is impossible', () => {
  it('removes them above 25 C, whatever season they are tagged with', () => {
    for (const seasons of [WARM, ['all-season'], [], ['winter', 'spring-fall', 'summer']]) {
      expect(fitsWeather(piece('top', 'knit', seasons), ctx(26)), `knit ${seasons}`).toBe(false);
      expect(fitsWeather(piece('top', 'hoodie', seasons), ctx(35)), `hoodie ${seasons}`).toBe(false);
    }
  });

  it('removes an untyped winter top too', () => {
    expect(fitsWeather(piece('top', null, WARM), ctx(30))).toBe(false);
  });

  it('keeps summer clothes and all-season bottoms', () => {
    expect(fitsWeather(piece('top', 'tshirt', ['summer', 'spring-fall']), ctx(30))).toBe(true);
    expect(fitsWeather(piece('bottom', 'jeans', ['all-season']), ctx(30))).toBe(true);
  });

  it('follows the user heat setting, and 25 C itself is not above it', () => {
    expect(fitsWeather(piece('top', 'knit', WARM), ctx(25))).toBe(true);
    expect(fitsWeather(piece('top', 'knit', WARM), ctx(28, { heatThreshold: 30 }))).toBe(true);
  });

  it('a sweater is still possible at 21-25 C but scores lower than in cool weather', () => {
    const knit = piece('top', 'knit', WARM);
    expect(fitsWeather(knit, ctx(22))).toBe(true);
    expect(scoreWeatherNorm(knit, ctx(22))).toBeLessThan(scoreWeatherNorm(knit, ctx(18)));
    // a T-shirt is not affected
    const tee = piece('top', 'tshirt', ['summer', 'spring-fall']);
    expect(scoreWeatherNorm(tee, ctx(22))).toBe(scoreWeatherNorm(tee, ctx(18)));
  });
});

describe('heat: nothing tagged for winter is suggested above the heat threshold', () => {
  it('removes winter + spring/fall trousers, skirts, dresses and shoes at 30 C', () => {
    for (const [category, type] of [['bottom', 'trousers'], ['bottom', 'skirt'], ['dress', 'smart-dress'], ['shoes', 'loafers']]) {
      expect(fitsWeather(piece(category, type, WARM), ctx(30)), type).toBe(false);
      expect(fitsWeather(piece(category, type, ['winter']), ctx(30)), type).toBe(false);
    }
  });

  it('keeps a piece that is also tagged for summer or all seasons', () => {
    expect(fitsWeather(piece('bottom', 'trousers', ['winter', 'spring-fall', 'summer']), ctx(30))).toBe(true);
    expect(fitsWeather(piece('bottom', 'trousers', ['all-season']), ctx(30))).toBe(true);
  });

  it('keeps them at the heat threshold and below', () => {
    expect(fitsWeather(piece('bottom', 'trousers', WARM), ctx(25))).toBe(true);
  });

  it('never puts such trousers in an outfit at 30 C', () => {
    const winterTrousers = piece('bottom', 'trousers', WARM);
    const shorts = piece('bottom', 'shorts', ['summer']);
    const tee = piece('top', 'tshirt', ['summer', 'spring-fall']);
    const used = suggest([tee, winterTrousers, shorts], ctx(30)).flatMap((s) => s.items.map((i) => i.id));
    expect(used).not.toContain(winterTrousers.id);
    expect(used).toContain(shorts.id);
  });
});

describe('deep cold: only a real coat counts as outerwear', () => {
  const thin = ['denim-jacket', 'leather-jacket', 'blazer', 'cardigan'];

  it('removes thin jackets at 5 C and below (10 degrees under the cold threshold)', () => {
    for (const t of thin) {
      expect(fitsWeather(piece('outerwear', t, ['spring-fall', 'winter']), ctx(5)), t).toBe(false);
      expect(fitsWeather(piece('outerwear', t, ['all-season']), ctx(-5)), t).toBe(false);
    }
  });

  it('keeps coats and puffers, and thin jackets just above that limit', () => {
    expect(fitsWeather(piece('outerwear', 'coat', WARM), ctx(-5))).toBe(true);
    expect(fitsWeather(piece('outerwear', 'puffer', ['winter']), ctx(-5))).toBe(true);
    expect(fitsWeather(piece('outerwear', 'denim-jacket', ['spring-fall']), ctx(6))).toBe(true);
  });

  it('an old untyped jacket is judged by its season tag', () => {
    expect(fitsWeather(piece('outerwear', null, ['spring-fall']), ctx(0))).toBe(false);
    expect(fitsWeather(piece('outerwear', null, ['winter']), ctx(0))).toBe(true);
    expect(fitsWeather(piece('outerwear', null, ['all-season']), ctx(0))).toBe(true);
  });

  it('Everyday at -5 C picks the puffer although it favours the denim jacket', () => {
    const items = [
      piece('top', 'tshirt', ['all-season']),
      piece('bottom', 'jeans', ['all-season']),
      piece('outerwear', 'denim-jacket', ['spring-fall']),
      piece('outerwear', 'puffer', ['winter'])
    ];
    const coat = suggest(items, lookCtx('everyday', -5))[0].items.find((i) => i.category === 'outerwear');
    expect(coat?.type).toBe('puffer');
  });

  it('warns when the wardrobe has no real coat for the cold', () => {
    const items = [
      piece('top', 'tshirt', ['all-season']),
      piece('bottom', 'jeans', ['all-season']),
      piece('outerwear', 'denim-jacket', ['spring-fall'])
    ];
    const s = suggest(items, lookCtx('everyday', -5))[0];
    expect(s.items.some((i) => i.category === 'outerwear')).toBe(false);
    expect(s.outerwearMissing).toBe(true);
  });
});

describe('an outfit without shoes is incomplete', () => {
  const top = () => piece('top', 'shirt', ['all-season'], { fit: 'regular' });
  const bottom = () => piece('bottom', 'trousers', ['all-season'], { fit: 'regular' });

  it('is flagged and cannot read "Excellent"', () => {
    const s = suggest([top(), bottom()], lookCtx('formal', 22))[0];
    expect(s.shoesMissing).toBe(true);
    expect(s.score).toBeLessThanOrEqual(INCOMPLETE_OUTFIT_CAP);
    expect(s.scoreBreakdown.total).toBe(s.score);
  });

  it('also when the only shoes are not allowed in the look', () => {
    const s = suggest([top(), bottom(), piece('shoes', 'sneakers', ['all-season'])], lookCtx('formal', 22))[0];
    expect(s.shoesMissing).toBe(true);
  });

  it('covers dresses too, and is not flagged when shoes are there', () => {
    const dress = piece('dress', 'smart-dress', ['all-season'], { fit: 'regular' });
    expect(suggest([dress], lookCtx('formal', 22))[0].shoesMissing).toBe(true);
    const loafers = piece('shoes', 'loafers', ['all-season']);
    expect(suggest([top(), bottom(), loafers], lookCtx('formal', 22))[0].shoesMissing).toBe(false);
  });
});

describe('Everyday', () => {
  it('does not suggest a blazer', () => {
    expect(getLook('everyday').exclude).toContain('blazer');
    const items = [
      piece('top', 'tshirt', ['all-season']),
      piece('bottom', 'jeans', ['all-season']),
      piece('outerwear', 'blazer', ['spring-fall'])
    ];
    for (const s of suggest(items, lookCtx('everyday', 17))) {
      expect(s.items.some((i) => i.type === 'blazer')).toBe(false);
    }
  });
});
