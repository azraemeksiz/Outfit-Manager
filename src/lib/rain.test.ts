import { describe, expect, it } from 'vitest';
import { dayOutlook } from './forecast';
import { lookContext } from './looks';
import type { LookId } from './looks';
import { filterItems, generateOutfitCombinations } from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item } from './types';

/**
 * Rain (2026-12-14): the forecast says whether rain is likely in the coming hours. Then a raincoat (or a trench)
 * is preferred as the jacket, a raincoat may come even on days with no jacket, and the page says to take an
 * umbrella. The same hourly forecast tells when it gets colder later in the day.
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
const ctx = (look: LookId, temperature: number, rain: boolean): RecommenderContext => ({
  ...lookContext(look),
  temperature,
  coldThreshold: 10,
  heatThreshold: 25,
  lightOuterwearMax: 17,
  rain,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] },
  wornHistory: [],
  now: new Date('2026-04-15T12:00:00').getTime()
});
const closet = () => [
  piece('top', 'tshirt', '#f5f5f5'),
  piece('top', 'tshirt', '#1b2a4a'),
  piece('top', 'shirt', '#d9c3a0'),
  piece('bottom', 'jeans', '#3b5b8a'),
  piece('bottom', 'casual-trousers', '#111111'),
  piece('outerwear', 'denim-jacket', '#4a6fa5', { seasons: ['spring-fall'] }),
  piece('outerwear', 'cardigan', '#808080', { seasons: ['spring-fall'] }),
  piece('outerwear', 'raincoat', '#2f4f3a', { seasons: ['spring-fall'] }),
  piece('outerwear', 'coat', '#3a3a3a', { seasons: ['winter'] }),
  piece('shoes', 'sneakers', '#f5f5f5'),
  piece('shoes', 'boots', '#111111', { seasons: ['winter', 'spring-fall'] })
];
const coats = (list: { items: Item[] }[]) => list.map((s) => s.items.find((i) => i.category === 'outerwear')?.type ?? 'none');
const run = (look: LookId, t: number, rain: boolean) => {
  const c = ctx(look, t, rain);
  return generateOutfitCombinations(filterItems(closet(), c), c);
};

describe('a raincoat on a rainy day', () => {
  it('in light jacket weather every outfit gets the raincoat when rain is likely', () => {
    const list = run('everyday', 14, true);
    expect(list.length).toBeGreaterThan(0);
    expect(coats(list).every((t) => t === 'raincoat')).toBe(true);
  });

  it('without rain the raincoat is never suggested', () => {
    expect(coats(run('everyday', 14, false))).not.toContain('raincoat');
  });

  it('without rain the raincoat is not suggested even when it is the only jacket the look allows (Sport)', () => {
    const c = ctx('sport', 14, false);
    const sporty = [
      piece('top', 'tshirt', '#f5f5f5'),
      piece('bottom', 'sweatpants', '#111111'),
      piece('outerwear', 'raincoat', '#2f4f3a', { seasons: ['spring-fall'] }),
      piece('shoes', 'sneakers', '#f5f5f5')
    ];
    const list = generateOutfitCombinations(filterItems(sporty, c), c);
    expect(list.length).toBeGreaterThan(0);
    expect(coats(list).every((t) => t === 'none')).toBe(true);
    const wet = ctx('sport', 14, true);
    expect(coats(generateOutfitCombinations(filterItems(sporty, wet), wet)).every((t) => t === 'raincoat')).toBe(true);
  });

  it('on a mild rainy day with no jacket needed, the raincoat still comes along', () => {
    const list = run('everyday', 20, true);
    expect(coats(list).every((t) => t === 'raincoat')).toBe(true);
  });

  it('on a mild dry day there is no jacket at all', () => {
    expect(coats(run('everyday', 20, false)).every((t) => t === 'none')).toBe(true);
  });

  it('in the cold a raincoat is not warm enough: the warm coat stays', () => {
    expect(coats(run('everyday', 4, true)).every((t) => t === 'coat')).toBe(true);
  });

  it('a trench counts as rainwear in a look that has one (Smart)', () => {
    const c = ctx('smart', 14, true);
    const items = [...closet().filter((i) => i.type !== 'raincoat'), piece('outerwear', 'trench', '#c2a47a', { seasons: ['spring-fall'] })];
    const list = generateOutfitCombinations(filterItems(items, c), c);
    expect(coats(list).every((t) => t === 'trench')).toBe(true);
  });

  it('indoors nothing changes', () => {
    expect(coats(run('indoor', 14, true)).every((t) => t === 'none')).toBe(true);
  });
});

/** Hourly forecast as Open-Meteo returns it (two days, from midnight). */
const hourly = (temps: number[], rainProb: number[] = []) => ({
  time: temps.map((_, i) => `2026-04-15T${String(i % 24).padStart(2, '0')}:00`),
  apparent_temperature: temps,
  precipitation_probability: temps.map((_, i) => rainProb[i] ?? 0)
});
const limits = { coldThreshold: 10, lightOuterwearMax: 17, heatThreshold: 25 };

describe('the day ahead from the hourly forecast', () => {
  it('rain is likely when a coming hour has a 50% chance or more', () => {
    const probs = Array(48).fill(10);
    probs[15] = 70;
    const o = dayOutlook(hourly(Array(48).fill(15), probs), 9, limits);
    expect(o.rain).toEqual({ fromHour: 15 });
  });

  it('a chance of rain that is low, or already past, is not reported', () => {
    const probs = Array(48).fill(30);
    probs[6] = 90;
    expect(dayOutlook(hourly(Array(48).fill(15), probs), 9, limits).rain).toBeNull();
  });

  it('rain after the next 12 hours is not reported', () => {
    const probs = Array(48).fill(0);
    probs[23] = 90;
    expect(dayOutlook(hourly(Array(48).fill(15), probs), 9, limits).rain).toBeNull();
  });

  it('it gets colder: from no jacket now to light jacket weather this evening', () => {
    const temps = Array(48).fill(20);
    for (let h = 18; h < 24; h++) temps[h] = 13;
    const o = dayOutlook(hourly(temps), 12, limits);
    expect(o.colder).toEqual({ atHour: 18, temperature: 13, needs: 'jacket' });
  });

  it('it gets colder: from a light jacket now to coat weather later', () => {
    const temps = Array(48).fill(14);
    temps[20] = 6;
    const o = dayOutlook(hourly(temps), 12, limits);
    expect(o.colder).toEqual({ atHour: 20, temperature: 6, needs: 'coat' });
  });

  it('staying in the same zone says nothing', () => {
    const temps = Array(48).fill(20);
    temps[19] = 18;
    expect(dayOutlook(hourly(temps), 12, limits).colder).toBeNull();
  });

  it('only the next 8 hours count for getting colder', () => {
    const temps = Array(48).fill(20);
    temps[23] = 5;
    expect(dayOutlook(hourly(temps), 12, limits).colder).toBeNull();
  });

  it('a forecast without rain data still gives the temperature outlook', () => {
    const temps = Array(48).fill(20);
    temps[16] = 12;
    const o = dayOutlook({ apparent_temperature: temps }, 12, limits);
    expect(o.rain).toBeNull();
    expect(o.colder?.needs).toBe('jacket');
  });
});
