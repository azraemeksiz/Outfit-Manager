import { describe, expect, it } from 'vitest';
import { lookContext } from './looks';
import type { LookId } from './looks';
import { filterItems, fitsWeather, generateOutfitCombinations } from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item } from './types';

/**
 * Found while using the app (2026-12-14):
 * 1. in the cold (-5 C) Everyday and Streetwear showed sneakers, Smart and Minimal loafers, never boots,
 * 2. a long wool coat could be suggested over a T-shirt on a spring day (it is tagged spring-fall too),
 * 3. every look should take the jackets that suit it in spring, and a coat or puffer only in the cold,
 * 4. the light jacket limit is the user's own setting again (people feel the cold differently).
 * The user's three limits: coat (cold) threshold, light jacket limit, heat threshold.
 */
let nextId = 1;
const piece = (category: string, type: string | null, seasons: string[] = [], over: Partial<Item> = {}): Item => ({
  id: nextId++,
  name: type ?? category,
  category,
  type,
  status: 'Clean',
  seasons,
  occasions: [],
  is_patterned: false,
  fit: 'regular',
  selected_color: '#808080',
  ...over
});

const ctx = (look: LookId, temperature: number, over: Partial<RecommenderContext> = {}): RecommenderContext => ({
  temperature,
  coldThreshold: 6,
  heatThreshold: 25,
  lightOuterwearMax: 18,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] },
  wornHistory: [],
  now: new Date('2026-12-14T12:00:00').getTime(),
  ...lookContext(look),
  ...over
});
const suggest = (items: Item[], c: RecommenderContext) => generateOutfitCombinations(filterItems(items, c), c);
const typesOf = (cat: string, list: ReturnType<typeof suggest>) =>
  list.map((s) => s.items.find((i) => i.category === cat)?.type ?? 'none');

const tees = () => [piece('top', 'tshirt', ['summer', 'spring-fall'], { selected_color: '#f5f5f5' }), piece('top', 'tshirt', ['summer', 'spring-fall'], { selected_color: '#111111' })];
const knits = () => [piece('top', 'knit', ['winter', 'spring-fall'], { selected_color: '#808080' })];
const jeans = () => [piece('bottom', 'jeans', ['all-season'], { selected_color: '#3b5b8a' }), piece('bottom', 'casual-trousers', ['all-season'], { selected_color: '#d9c3a0' })];
const smartBottoms = () => [piece('bottom', 'trousers', ['all-season'], { selected_color: '#111111' })];
const shirts = () => [piece('top', 'shirt', [], { selected_color: '#f5f5f5' })];
const shoes = (...types: string[]) =>
  types.map((t) => piece('shoes', t, t === 'boots' ? ['winter'] : t === 'sneakers' ? ['all-season'] : [], { selected_color: '#111111' }));
const coats = () => [
  piece('outerwear', 'coat', ['winter', 'spring-fall'], { selected_color: '#111111' }),
  piece('outerwear', 'puffer', ['winter'], { selected_color: '#111111' })
];
const lightJackets = () => [
  piece('outerwear', 'denim-jacket', ['spring-fall'], { selected_color: '#808080' }),
  piece('outerwear', 'leather-jacket', ['spring-fall'], { selected_color: '#808080' }),
  piece('outerwear', 'cardigan', ['spring-fall', 'winter'], { selected_color: '#808080' }),
  piece('outerwear', 'blazer', [], { selected_color: '#808080' }),
  piece('outerwear', 'trench', ['spring-fall'], { selected_color: '#808080' }),
  piece('outerwear', 'light-jacket', ['spring-fall'], { selected_color: '#808080' })
];

describe('boots in the cold (below the coat threshold)', () => {
  for (const look of ['everyday', 'streetwear', 'out'] as LookId[]) {
    it(`${look} at -5 C picks boots over sneakers and loafers`, () => {
      const tops = look === 'out' ? [...knits(), ...shirts()] : knits();
      // Streetwear needs a loose piece
      const bottoms = look === 'out' ? smartBottoms() : look === 'streetwear' ? jeans().map((j) => ({ ...j, fit: 'loose' as const })) : jeans();
      const list = suggest([...tops, ...bottoms, ...coats(), ...shoes('sneakers', 'loafers', 'boots')], ctx(look, -5));
      expect(list.length).toBeGreaterThan(0);
      expect(typesOf('shoes', list).every((t) => t === 'boots'), `${look}: ${typesOf('shoes', list)}`).toBe(true);
    });
  }

  it('without boots the outfit still gets shoes (sneakers are pushed back, not banned)', () => {
    const list = suggest([...knits(), ...jeans(), ...coats(), ...shoes('sneakers')], ctx('everyday', -5));
    expect(list.length).toBeGreaterThan(0);
    expect(typesOf('shoes', list).every((t) => t === 'sneakers')).toBe(true);
  });

  it('Sport keeps sneakers in the cold (boots are not sportswear)', () => {
    const items = [piece('top', 'hoodie', ['winter', 'spring-fall']), piece('bottom', 'sweatpants', ['all-season']), ...coats(), ...shoes('sneakers', 'boots')];
    const list = suggest(items, ctx('sport', -5));
    expect(list.length).toBeGreaterThan(0);
    expect(typesOf('shoes', list).every((t) => t === 'sneakers')).toBe(true);
  });

  it('in mild weather boots get no extra push: Everyday keeps its sneakers at 14 C', () => {
    const list = suggest([...tees(), ...jeans(), ...lightJackets(), ...shoes('sneakers', 'boots')], ctx('everyday', 14));
    expect(typesOf('shoes', list).every((t) => t === 'sneakers')).toBe(true);
  });

  it('the card reminds to wear a warm layer and a hat below the coat threshold', () => {
    const list = suggest([...knits(), ...jeans(), ...coats(), ...shoes('boots')], ctx('everyday', -5));
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((s) => s.layersHint)).toBe(true);
    const mild = suggest([...tees(), ...jeans(), ...lightJackets(), ...shoes('sneakers')], ctx('everyday', 14));
    expect(mild.some((s) => s.layersHint)).toBe(false);
  });
});

describe('a long coat or puffer is for the cold only', () => {
  it('never in the light jacket range, whatever its season tags say', () => {
    for (const coat of coats()) {
      expect(fitsWeather(coat, ctx('everyday', 14)), coat.type!).toBe(false);
      expect(fitsWeather(coat, ctx('everyday', -2)), coat.type!).toBe(true);
    }
  });

  it('a spring day (14 C): T-shirt with a light jacket, never with a coat', () => {
    const list = suggest([...tees(), ...jeans(), ...coats(), ...lightJackets(), ...shoes('sneakers')], ctx('everyday', 14));
    expect(list.length).toBeGreaterThan(0);
    for (const t of typesOf('outerwear', list)) expect(['coat', 'puffer']).not.toContain(t);
  });
});

describe('the jacket suits the look', () => {
  const spring = (look: LookId, tops = tees(), bottoms = jeans()) =>
    typesOf('outerwear', suggest([...tops, ...bottoms, ...lightJackets(), ...shoes('sneakers', 'loafers')], ctx(look, 14)));

  it('Everyday: denim jacket, cardigan or light jacket (not leather, not blazer)', () => {
    const got = spring('everyday');
    expect(got.length).toBeGreaterThan(0);
    for (const t of got) expect(['denim-jacket', 'cardigan', 'light-jacket']).toContain(t);
  });

  it('Formal: blazer, cardigan or trench', () => {
    const got = spring('formal', shirts(), smartBottoms());
    expect(got.length).toBeGreaterThan(0);
    for (const t of got) expect(['blazer', 'cardigan', 'trench']).toContain(t);
  });

  it('Streetwear: denim, leather or light jacket; never a long coat, also not in the cold', () => {
    const got = spring('streetwear', tees().map((t) => ({ ...t, fit: 'loose' as const })));
    expect(got.length).toBeGreaterThan(0);
    for (const t of got) expect(['denim-jacket', 'leather-jacket', 'light-jacket']).toContain(t);
    const cold = typesOf('outerwear', suggest([...knits(), ...jeans().map((j) => ({ ...j, fit: 'loose' as const })), ...coats(), ...shoes('boots')], ctx('streetwear', -5)));
    expect(cold.length).toBeGreaterThan(0);
    expect(cold.every((t) => t === 'puffer')).toBe(true);
  });

  it('Night out takes the coat over the puffer in the cold', () => {
    const cold = typesOf('outerwear', suggest([...shirts(), ...jeans(), ...coats(), ...shoes('boots')], ctx('out', -5)));
    expect(cold.length).toBeGreaterThan(0);
    expect(cold.every((t) => t === 'coat')).toBe(true);
  });

  it('Sport has a jacket for spring: the light (sport) jacket', () => {
    const items = [...tees(), piece('bottom', 'sweatpants', ['all-season']), ...lightJackets(), ...shoes('sneakers')];
    const got = typesOf('outerwear', suggest(items, ctx('sport', 14)));
    expect(got.length).toBeGreaterThan(0);
    expect(got.every((t) => t === 'light-jacket')).toBe(true);
  });
});

describe('the light jacket limit is the user\'s own setting', () => {
  const items = () => [...tees(), ...jeans(), ...lightJackets(), ...shoes('sneakers')];

  it('up to the limit a jacket, above it none', () => {
    expect(typesOf('outerwear', suggest(items(), ctx('everyday', 17, { lightOuterwearMax: 18 }))).every((t) => t !== 'none')).toBe(true);
    expect(typesOf('outerwear', suggest(items(), ctx('everyday', 17, { lightOuterwearMax: 13 }))).every((t) => t === 'none')).toBe(true);
  });

  it('a limit below the coat threshold or above the heat threshold is clamped', () => {
    expect(typesOf('outerwear', suggest(items(), ctx('everyday', 24, { lightOuterwearMax: 40, heatThreshold: 22 }))).every((t) => t === 'none')).toBe(true);
  });
});
