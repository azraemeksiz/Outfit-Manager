import { describe, expect, it } from 'vitest';
import { excludedByLook, getLook, lookContext } from './looks';
import type { LookId } from './looks';
import { GARMENT_TYPES } from './garmentTypes';
import { typesClash } from './pairRules';
import { MAX_POINTS_LOOK_NO_FIT, MAX_SIDE_PIECE_USES, WEAK_COLOUR_CAP, diagnoseEmpty, filterItems, fitsWeather, generateOutfitCombinations } from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item } from './types';

/** Reported by the user on 2026-11-21 while using the app with their own wardrobe. */
let nextId = 1;
const piece = (category: string, type: string, over: Partial<Item> = {}): Item => ({
  id: nextId++,
  name: `${type}-${nextId}`,
  category,
  type,
  status: 'Clean',
  seasons: ['all-season'],
  occasions: [],
  is_patterned: false,
  selected_color: '#808080',
  fit: category === 'shoes' ? null : 'regular',
  ...over
});
const ctx = (look: LookId, temperature = 19): RecommenderContext => ({
  ...lookContext(look),
  temperature,
  coldThreshold: 11,
  heatThreshold: 25,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] },
  wornHistory: [],
  now: new Date('2026-04-15T12:00:00').getTime()
});
const suggest = (items: Item[], c: RecommenderContext) => generateOutfitCombinations(filterItems(items, c), c);
const types = (list: ReturnType<typeof suggest>) => list.flatMap((s) => s.items.map((i) => i.type));

describe('sandals go with light clothes, not with a sweater or hoodie', () => {
  it('sandals never with a knit or a hoodie', () => {
    expect(typesClash([piece('top', 'knit'), piece('shoes', 'sandals')])).toBe(true);
    expect(typesClash([piece('top', 'hoodie'), piece('shoes', 'sandals')])).toBe(true);
    expect(typesClash([piece('top', 'tshirt'), piece('shoes', 'sandals')])).toBe(false);
  });

  it('slippers with a hoodie stay fine at home', () => {
    expect(typesClash([piece('top', 'hoodie'), piece('shoes', 'slippers')])).toBe(false);
  });

  it('at 19 C a knit gets the sneakers, not the sandals', () => {
    const list = suggest(
      [piece('top', 'knit', { seasons: ['winter', 'spring-fall'] }), piece('bottom', 'jeans'), piece('shoes', 'sandals', { seasons: ['summer'] }), piece('shoes', 'sneakers')],
      ctx('everyday')
    );
    expect(list.length).toBe(1);
    expect(types(list)).toContain('sneakers');
    expect(types(list)).not.toContain('sandals');
  });
});

describe('Formal in winter: a sweater and boots are fine, its colour rules keep them quiet', () => {
  it('knit and boots are allowed in Formal', () => {
    expect(getLook('formal').exclude).not.toContain('knit');
    expect(getLook('formal').exclude).not.toContain('boots');
  });

  it('at 3 C Formal shows more than shirt + tailored trousers', () => {
    const items = [
      piece('top', 'shirt', { seasons: ['spring-fall', 'summer'], selected_color: '#f5f5f5' }),
      piece('top', 'knit', { seasons: ['winter', 'spring-fall'], selected_color: '#111111' }),
      piece('bottom', 'trousers', { seasons: ['winter', 'spring-fall'], selected_color: '#111111' }),
      piece('outerwear', 'coat', { seasons: ['winter', 'spring-fall'], selected_color: '#c19a6b' }),
      piece('shoes', 'boots', { seasons: ['winter'], selected_color: '#111111' })
    ];
    const list = suggest(items, ctx('formal', 3));
    expect(list.length).toBe(2);
    expect(types(list)).toContain('knit');
    expect(types(list)).toContain('boots');
  });
});

describe('Going out is dressed up: no hoodie, no leggings', () => {
  it('excludes them along with sweatpants and slippers', () => {
    for (const t of ['hoodie', 'leggings', 'sweatpants', 'slippers']) expect(getLook('out').exclude, t).toContain(t);
  });

  it('a hoodie with a skirt is no longer a going-out outfit', () => {
    const list = suggest([piece('top', 'hoodie'), piece('bottom', 'skirt'), piece('shoes', 'boots')], ctx('out', 15));
    expect(list.length).toBe(0);
  });
});

describe('Minimal: plain pieces, one colour (or tones of it) next to neutrals', () => {
  const minimal = (items: Item[]) => suggest(items, ctx('minimal'));
  const loafers = () => piece('shoes', 'loafers', { selected_color: '#111111' });

  it('a patterned piece is not Minimal', () => {
    expect(excludedByLook(piece('top', 'shirt', { is_patterned: true }), getLook('minimal'))).toBe(true);
    expect(excludedByLook(piece('top', 'shirt', { is_patterned: true }), getLook('everyday'))).toBe(false);
  });

  it('black, white and grey together are fine', () => {
    expect(minimal([piece('top', 'knit', { selected_color: '#f5f5f5' }), piece('bottom', 'trousers', { selected_color: '#111111' }), loafers()]).length).toBe(1);
  });

  it('one soft colour with neutrals is fine', () => {
    expect(minimal([piece('top', 'knit', { selected_color: '#a3b8a0' }), piece('bottom', 'trousers', { selected_color: '#d9c3a0' }), loafers()]).length).toBe(1);
  });

  it('two different colours are not Minimal', () => {
    expect(minimal([piece('top', 'knit', { selected_color: '#a3b8a0' }), piece('bottom', 'trousers', { selected_color: '#c7a3a8' }), loafers()]).length).toBe(0);
  });

  it('tones of one soft colour are fine', () => {
    expect(minimal([piece('top', 'knit', { selected_color: '#a3b8a0' }), piece('bottom', 'trousers', { selected_color: '#5f7a5a' }), loafers()]).length).toBe(1);
  });
});

describe('calm looks: no two reds (a bright colour next to another shade of it)', () => {
  const outfit = () => [
    piece('top', 'dressy-top', { selected_color: '#6e1a2a' }),
    piece('bottom', 'casual-trousers', { selected_color: '#d62828' }),
    piece('shoes', 'loafers', { selected_color: '#111111' })
  ];

  it('burgundy top + bright red trousers is not a Smart or Formal outfit', () => {
    expect(suggest(outfit(), ctx('smart', 18)).length).toBe(0);
  });

  it('it still works in Going out and Maximalist', () => {
    expect(suggest(outfit(), ctx('out', 18)).length).toBe(1);
    expect(suggest(outfit(), ctx('maximalist', 18)).length).toBe(1);
  });

  it('dark tones of one colour stay fine in Smart (burgundy + dark red)', () => {
    const quiet = [piece('top', 'knit', { selected_color: '#6e1a2a' }), piece('bottom', 'trousers', { selected_color: '#4a1420' }), piece('shoes', 'loafers', { selected_color: '#111111' })];
    expect(suggest(quiet, ctx('smart', 18)).length).toBe(1);
  });
});

describe('a weak colour score keeps an outfit below Excellent', () => {
  it('colour under half its points: at most 84', () => {
    const items = [piece('top', 'tshirt', { selected_color: '#f08cb0' }), piece('bottom', 'jeans', { selected_color: '#f28c28' }), piece('shoes', 'sneakers')];
    const list = generateOutfitCombinations(items, ctx('maximalist', 18));
    for (const s of list) {
      if (s.scoreBreakdown.color < s.scoreBreakdown.max.color / 2) expect(s.score).toBeLessThanOrEqual(WEAK_COLOUR_CAP);
    }
    expect(WEAK_COLOUR_CAP).toBe(84);
  });
});

describe('Indoor is home clothes, not Everyday again', () => {
  const home = ['tshirt', 'longsleeve', 'tank', 'knit', 'hoodie', 'sweatpants', 'shorts', 'leggings', 'casual-dress', 'cardigan', 'slippers'];

  it('only takes home clothes', () => {
    const indoor = getLook('indoor');
    for (const t of home) expect(indoor.exclude, t).not.toContain(t);
    for (const t of ['jeans', 'trousers', 'casual-trousers', 'skirt', 'shirt', 'dressy-top', 'smart-dress', 'sneakers', 'flats', 'loafers', 'heels', 'blazer', 'coat']) {
      expect(indoor.exclude, t).toContain(t);
    }
  });

  it('at 27 C gives a different list than Everyday', () => {
    const closet = [
      piece('top', 'tshirt'),
      piece('top', 'tshirt', { selected_color: '#f5f5f5' }),
      piece('bottom', 'jeans'),
      piece('bottom', 'sweatpants'),
      piece('bottom', 'shorts', { seasons: ['summer'] }),
      piece('shoes', 'sneakers'),
      piece('shoes', 'slippers', { seasons: ['summer'] })
    ];
    const key = (l: ReturnType<typeof suggest>) => l.map((s) => s.items.map((i) => i.id).sort().join('-')).sort().join('|');
    const indoor = suggest(closet, ctx('indoor', 27));
    const everyday = suggest(closet, ctx('everyday', 27));
    expect(indoor.length).toBeGreaterThan(0);
    expect(key(indoor)).not.toBe(key(everyday));
    for (const t of ['jeans', 'sneakers']) expect(types(indoor)).not.toContain(t);
  });

  it('has no weather points, so it is not scored lower than the other looks for nothing', () => {
    expect(MAX_POINTS_LOOK_NO_FIT.weather).toBe(0);
    expect(Object.values(MAX_POINTS_LOOK_NO_FIT).reduce((a, b) => a + b, 0)).toBe(100);
  });

  it('a home outfit without shoes is complete', () => {
    const list = suggest([piece('top', 'hoodie'), piece('bottom', 'sweatpants')], ctx('indoor', 27));
    expect(list.length).toBe(1);
    expect(list[0].shoesMissing).toBeFalsy();
  });
});

describe('Formal: no chinos, no cardigan', () => {
  it('excludes casual trousers and cardigans; tailored trousers, shirts and blazers stay', () => {
    const formal = getLook('formal');
    for (const t of ['casual-trousers', 'cardigan']) expect(formal.exclude, t).toContain(t);
    for (const t of ['trousers', 'shirt', 'blazer', 'loafers']) expect(formal.exclude, t).not.toContain(t);
  });
});

describe('Minimal is not Sport: no sweatpants, leggings, hoodie or slippers', () => {
  it('excludes them', () => {
    for (const t of ['sweatpants', 'leggings', 'hoodie', 'slippers']) expect(getLook('minimal').exclude, t).toContain(t);
  });
});

describe('thin shoes in coat weather', () => {
  it('no ballet flats, sandals or flip-flops below the cold threshold', () => {
    for (const t of ['flats', 'sandals', 'slippers']) {
      expect(fitsWeather(piece('shoes', t, { seasons: ['spring-fall', 'summer'] }), ctx('smart', -2)), t).toBe(false);
    }
  });

  it('unless tagged for winter; other shoes stay', () => {
    expect(fitsWeather(piece('shoes', 'flats', { seasons: ['winter'] }), ctx('smart', -2))).toBe(true);
    expect(fitsWeather(piece('shoes', 'loafers', { seasons: ['spring-fall'] }), ctx('smart', -2))).toBe(true);
    expect(fitsWeather(piece('shoes', 'flats', { seasons: ['spring-fall'] }), ctx('smart', 13))).toBe(true);
  });
});

describe('a note to wear tights on a cool day', () => {
  const closet = () => [piece('top', 'longsleeve'), piece('bottom', 'skirt', { seasons: ['spring-fall'] }), piece('outerwear', 'cardigan', { seasons: ['spring-fall'] }), piece('shoes', 'sneakers')];

  it('appears with a skirt, shorts or a dress in light jacket weather', () => {
    const list = suggest(closet(), ctx('everyday', 13));
    expect(list.length).toBe(1);
    expect(list[0].tightsHint).toBe(true);
  });

  it('not on a warm day, and not with trousers', () => {
    expect(suggest(closet(), ctx('everyday', 20))[0].tightsHint).toBeFalsy();
    const trousers = [piece('top', 'longsleeve'), piece('bottom', 'jeans'), piece('outerwear', 'cardigan', { seasons: ['spring-fall'] }), piece('shoes', 'sneakers')];
    expect(suggest(trousers, ctx('everyday', 13))[0].tightsHint).toBeFalsy();
  });
});

describe('the same shoes in at most four outfits, when another pair suits as well', () => {
  it('spreads the shoes over the list when there are several', () => {
    const tops = Array.from({ length: 10 }, () => piece('top', 'tshirt'));
    const bottoms = Array.from({ length: 10 }, () => piece('bottom', 'jeans'));
    const shoes = [piece('shoes', 'sneakers'), piece('shoes', 'sneakers', { selected_color: '#111111' }), piece('shoes', 'sneakers', { selected_color: '#f5f5f5' })];
    const list = suggest([...tops, ...bottoms, ...shoes], ctx('everyday', 20));
    expect(list.length).toBe(10);
    expect(MAX_SIDE_PIECE_USES).toBe(4);
    for (const s of shoes) expect(list.filter((o) => o.items.some((i) => i.id === s.id)).length).toBeLessThanOrEqual(4);
  });

  it('the best outfits keep the best shoes; only the ones further down change', () => {
    const tops = Array.from({ length: 10 }, () => piece('top', 'tshirt'));
    const bottoms = Array.from({ length: 10 }, () => piece('bottom', 'jeans'));
    const shoes = [piece('shoes', 'sneakers'), piece('shoes', 'sneakers', { selected_color: '#111111' })];
    const list = suggest([...tops, ...bottoms, ...shoes], ctx('everyday', 20));
    const first = list[0].items.find((i) => i.category === 'shoes')?.id;
    expect(list.slice(0, 4).every((o) => o.items.some((i) => i.id === first))).toBe(true);
  });

  it('a pair that suits the look clearly worse is not forced in: no flats in Everyday just to vary', () => {
    const tops = Array.from({ length: 10 }, () => piece('top', 'tshirt'));
    const bottoms = Array.from({ length: 10 }, () => piece('bottom', 'jeans'));
    const sneakers = piece('shoes', 'sneakers');
    const list = suggest([...tops, ...bottoms, sneakers, piece('shoes', 'heels')], ctx('everyday', 20));
    expect(list.length).toBe(10);
    expect(list.every((o) => o.items.some((i) => i.id === sneakers.id))).toBe(true);
  });

  it('one pair of shoes is still used everywhere', () => {
    const tops = Array.from({ length: 6 }, () => piece('top', 'tshirt'));
    const bottoms = Array.from({ length: 6 }, () => piece('bottom', 'jeans'));
    const list = suggest([...tops, ...bottoms, piece('shoes', 'sneakers')], ctx('everyday', 20));
    expect(list.every((o) => o.items.some((i) => i.category === 'shoes'))).toBe(true);
  });
});

describe('shorts on a cool day only when tagged for winter, with a note to wear tights', () => {
  it('summer shorts are out in light jacket weather (11-16 C)', () => {
    expect(fitsWeather(piece('bottom', 'shorts', { seasons: ['summer'] }), ctx('everyday', 13))).toBe(false);
    expect(fitsWeather(piece('bottom', 'shorts', { seasons: ['summer'] }), ctx('everyday', 18))).toBe(true);
  });

  it('winter-tagged shorts stay, in cool and in cold weather, and get the tights note', () => {
    const shorts = piece('bottom', 'shorts', { seasons: ['winter', 'spring-fall'] });
    expect(fitsWeather(shorts, ctx('everyday', 13))).toBe(true);
    const closet = [piece('top', 'knit', { seasons: ['winter'] }), shorts, piece('outerwear', 'coat', { seasons: ['winter'] }), piece('shoes', 'boots', { seasons: ['winter'] })];
    const list = suggest(closet, ctx('everyday', 3));
    expect(list.length).toBe(1);
    expect(list[0].tightsHint).toBe(true);
  });
});

describe('shirts', () => {
  it('are called button-up shirts, so nobody mixes them up with T-shirts', () => {
    expect(GARMENT_TYPES.top?.find((t) => t.id === 'shirt')?.label).toBe('Button-up shirt / blouse');
  });

  it('are allowed in Minimal but not favoured there', () => {
    expect(getLook('minimal').favored).not.toContain('shirt');
    expect(getLook('minimal').exclude).not.toContain('shirt');
  });
});

describe('Smart likes a blazer', () => {
  it('is among its favoured types', () => {
    expect(getLook('smart').jackets).toContain('blazer');
  });
});

describe('an empty list in the cold says what is missing and why', () => {
  it('only t-shirts: says no top fits, because short sleeves are out in coat weather', () => {
    const items = [piece('top', 'tshirt', { seasons: ['summer', 'spring-fall'] }), piece('top', 'tank', { seasons: ['summer'] }), piece('bottom', 'jeans')];
    const d = diagnoseEmpty(items, ctx('everyday', 3));
    expect(d.reason).toBe('weather');
    expect(d.message).toContain('No top fits 3°C');
    expect(d.message).toContain('2 leave arms or legs bare');
    expect(d.message).toContain('Winter');
  });

  it('only skirts and summer shorts: says no bottom fits, and counts the season tags apart', () => {
    const items = [
      piece('top', 'longsleeve', { seasons: ['spring-fall'] }),
      piece('bottom', 'skirt', { seasons: ['summer'] }), // a spring skirt is fine with tights since 2026-12-14
      piece('bottom', 'casual-trousers', { seasons: ['summer'] })
    ];
    const d = diagnoseEmpty(items, ctx('everyday', 3));
    expect(d.message).toContain('No bottom fits 3°C');
    expect(d.message).toContain('1 leave arms or legs bare');
    expect(d.message).toContain('1 tagged for another season');
  });

  it('in the heat it names the warm pieces', () => {
    const items = [piece('top', 'knit', { seasons: ['winter', 'spring-fall'] }), piece('bottom', 'jeans')];
    const d = diagnoseEmpty(items, ctx('everyday', 30));
    expect(d.message).toContain('No top fits 30°C');
    expect(d.message).toContain('too warm');
  });
});

describe('skirts come in two kinds: tailored (formal) and casual', () => {
  it('a tailored skirt is a formal piece, a plain skirt a casual one', () => {
    const tailored = GARMENT_TYPES.bottom?.find((t) => t.id === 'tailored-skirt');
    expect(tailored?.formality).toBe(3);
    expect(GARMENT_TYPES.bottom?.find((t) => t.id === 'skirt')?.formality).toBe(1);
  });

  it('Formal and Smart favour the tailored skirt; Formal leaves the casual one out', () => {
    expect(getLook('formal').favored).toContain('tailored-skirt');
    expect(getLook('smart').favored).toContain('tailored-skirt');
    expect(getLook('formal').exclude).toContain('skirt');
  });

  it('like tailored trousers, it is not Everyday or Streetwear', () => {
    expect(getLook('everyday').exclude).toContain('tailored-skirt');
    expect(getLook('streetwear').exclude).toContain('tailored-skirt');
  });

  it('in coat weather only a summer-only skirt is left out (others come with tights, since 2026-12-14)', () => {
    expect(fitsWeather(piece('bottom', 'tailored-skirt', { seasons: ['summer'] }), ctx('formal', 3))).toBe(false);
    expect(fitsWeather(piece('bottom', 'tailored-skirt', { seasons: ['spring-fall'] }), ctx('formal', 3))).toBe(true);
    expect(fitsWeather(piece('bottom', 'tailored-skirt', { seasons: ['winter'] }), ctx('formal', 3))).toBe(true);
  });
});

describe('Smart: sneakers only when no other shoes suit', () => {
  const outfit = () => [piece('top', 'shirt'), piece('bottom', 'trousers')];

  it('loafers come before sneakers', () => {
    const list = suggest([...outfit(), piece('shoes', 'sneakers', { selected_color: '#f5f5f5' }), piece('shoes', 'loafers', { selected_color: '#5a3a22' })], ctx('smart', 18));
    expect(types(list)).toContain('loafers');
    expect(types(list)).not.toContain('sneakers');
  });

  it('with only sneakers they are still used', () => {
    const list = suggest([...outfit(), piece('shoes', 'sneakers')], ctx('smart', 18));
    expect(types(list)).toContain('sneakers');
  });
});

describe('the coat you must wear in the cold never wipes out a look', () => {
  const closet = () => [
    piece('top', 'knit', { seasons: ['winter'], selected_color: '#111111' }),
    piece('top', 'shirt', { selected_color: '#f5f5f5' }),
    piece('bottom', 'trousers', { seasons: ['winter'], selected_color: '#111111' }),
    piece('bottom', 'casual-trousers', { seasons: ['winter'], selected_color: '#808080' }),
    piece('outerwear', 'coat', { seasons: ['winter'], selected_color: '#d62828' }),
    piece('shoes', 'loafers', { selected_color: '#111111' })
  ];

  it('Minimal at 3 C with only a red coat still shows outfits, with the coat and a note', () => {
    const list = suggest(closet(), ctx('minimal', 3));
    expect(list.length).toBeGreaterThan(0);
    for (const s of list) {
      expect(s.items.some((i) => i.type === 'coat')).toBe(true);
      expect(s.coatOffLook).toBe(true);
    }
  });

  it('a quiet coat gets no note', () => {
    const items = closet().map((i) => (i.type === 'coat' ? { ...i, selected_color: '#808080', colors: ['#808080'] } : i));
    const list = suggest(items, ctx('minimal', 3));
    expect(list.length).toBeGreaterThan(0);
    expect(list.some((s) => s.coatOffLook)).toBe(false);
  });
});

describe('pieces without a type stay out of the looks', () => {
  it('an untyped piece is not suggested in any look', () => {
    const untyped = piece('top', 'tshirt', { type: null });
    expect(excludedByLook(untyped, getLook('everyday'))).toBe(true);
    expect(excludedByLook(untyped, getLook('formal'))).toBe(true);
  });

  it('the empty-list message points to Review your pieces', () => {
    const items = [piece('top', 'tshirt', { type: null }), piece('bottom', 'jeans', { type: null })];
    const d = diagnoseEmpty(items, ctx('everyday', 20));
    expect(d.message).toContain('2 have no type yet');
    expect(d.message).toContain('Review your pieces');
  });
});
