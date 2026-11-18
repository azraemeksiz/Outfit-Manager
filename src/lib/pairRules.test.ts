import { describe, expect, it } from 'vitest';
import { lookContext } from './looks';
import type { LookId } from './looks';
import { typesClash } from './pairRules';
import { filterItems, generateOutfitCombinations, INCOMPLETE_OUTFIT_CAP } from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item } from './types';

/** Garment types that never go together in one outfit, with the author's exceptions. */
let nextId = 1;
const piece = (category: string, type: string, seasons: string[] = ['all-season'], over: Partial<Item> = {}): Item => ({
  id: nextId++,
  name: type,
  category,
  type,
  status: 'Clean',
  seasons,
  occasions: [],
  is_patterned: false,
  selected_color: '#808080',
  fit: category === 'shoes' ? null : 'regular',
  ...over
});
const t = (type: string, seasons?: string[]) => piece('top', type, seasons);

const ctx = (look: LookId, temperature = 18): RecommenderContext => ({
  ...lookContext(look),
  temperature,
  coldThreshold: 15,
  heatThreshold: 25,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] },
  wornHistory: [],
  now: new Date('2026-04-15T12:00:00').getTime()
});
const suggest = (items: Item[], c: RecommenderContext) => generateOutfitCombinations(filterItems(items, c), c, 50);

describe('types that never go together', () => {
  const never: [string, string[]][] = [
    ['sweatpants', ['blazer', 'coat', 'heels', 'loafers', 'flats', 'shirt']],
    ['leggings', ['blazer', 'shirt', 'heels']],
    ['shorts', ['coat', 'puffer', 'boots']],
    ['trousers', ['hoodie', 'tank', 'sandals', 'slippers']],
    ['evening-dress', ['sneakers', 'sandals', 'slippers', 'boots', 'puffer', 'denim-jacket']],
    ['tank', ['coat', 'puffer']],
    ['sandals', ['coat', 'puffer']],
    ['slippers', ['coat', 'puffer']],
    ['hoodie', ['blazer', 'heels']]
  ];

  it.each(never)('%s', (a, others) => {
    for (const b of others) {
      expect(typesClash([t(a), t(b)], 'everyday'), `${a} + ${b}`).toBe(true);
      expect(typesClash([t(b), t(a)], 'maximalist'), `${b} + ${a} in Maximalist`).toBe(true);
    }
  });

  it('leaves ordinary outfits alone', () => {
    expect(typesClash([t('tshirt'), t('jeans'), t('sneakers')], 'everyday')).toBe(false);
    expect(typesClash([t('shirt'), t('trousers'), t('blazer'), t('loafers')], 'formal')).toBe(false);
    expect(typesClash([t('hoodie'), t('sweatpants'), t('sneakers')], 'streetwear')).toBe(false);
  });
});

describe('the author\'s exceptions', () => {
  it('shorts + blazer: not with summer-only shorts, fine when the shorts are also for spring/autumn', () => {
    expect(typesClash([t('shorts', ['summer']), t('blazer')], 'smart')).toBe(true);
    expect(typesClash([t('shorts', ['summer', 'spring-fall']), t('blazer')], 'smart')).toBe(false);
    expect(typesClash([t('shorts', ['spring-fall']), t('blazer')], 'out')).toBe(false);
    expect(typesClash([t('shorts', ['all-season']), t('blazer')], 'out')).toBe(false);
  });

  it('Maximalist: shorts with a blazer or heels are fine, even summer shorts', () => {
    expect(typesClash([t('shorts', ['summer']), t('blazer')], 'maximalist')).toBe(false);
    expect(typesClash([t('shorts', ['summer']), t('heels')], 'maximalist')).toBe(false);
    expect(typesClash([t('shorts'), t('heels')], 'out')).toBe(true);
  });

  it('an evening dress goes with heels, loafers or flats', () => {
    for (const shoe of ['heels', 'loafers', 'flats']) expect(typesClash([t('evening-dress'), t(shoe)], 'formal'), shoe).toBe(false);
  });
});

describe('in the suggestions', () => {
  it('an evening dress only gets dressy shoes', () => {
    const gown = piece('dress', 'evening-dress');
    const items = [gown, piece('shoes', 'sneakers'), piece('shoes', 'boots'), piece('shoes', 'heels')];
    const s = suggest(items, ctx('formal', 22)).find((x) => x.items.some((i) => i.id === gown.id));
    expect(s?.items.find((i) => i.category === 'shoes')?.type).toBe('heels');
  });

  it('with only sneakers the evening dress is shown without shoes and flagged', () => {
    const s = suggest([piece('dress', 'evening-dress'), piece('shoes', 'sneakers')], ctx('formal', 22))[0];
    expect(s.items.some((i) => i.category === 'shoes')).toBe(false);
    expect(s.shoesMissing).toBe(true);
  });

  it('never builds a clashing top + bottom', () => {
    const items = [piece('top', 'shirt'), piece('top', 'tshirt'), piece('bottom', 'sweatpants'), piece('shoes', 'sneakers')];
    for (const s of suggest(items, ctx('maximalist', 22))) {
      expect(s.items.map((i) => i.type)).not.toEqual(expect.arrayContaining(['shirt', 'sweatpants']));
    }
  });

  it('never rotates in a coat or shoes that clash', () => {
    const items = [
      piece('top', 'tank', ['all-season']),
      piece('bottom', 'jeans'),
      piece('outerwear', 'coat', ['winter', 'spring-fall']),
      piece('outerwear', 'denim-jacket', ['spring-fall']),
      piece('shoes', 'sandals'),
      piece('shoes', 'sneakers')
    ];
    for (const s of suggest(items, ctx('everyday', 10))) expect(typesClash(s.items, 'everyday')).toBe(false);
  });

  it('at home an outfit without shoes is complete', () => {
    const s = suggest([piece('top', 'hoodie'), piece('bottom', 'sweatpants')], ctx('indoor'))[0];
    expect(s.shoesMissing).toBe(false);
    expect(INCOMPLETE_OUTFIT_CAP).toBe(84);
  });
});
