import { describe, expect, it } from 'vitest';
import { autoName } from './autoName';
import { findType, suggestedTags } from './garmentTypes';
import { getLook, lookContext } from './looks';
import type { LookId } from './looks';
import { typesClash } from './pairRules';
import { filterItems, fitsWeather, isWarmTop } from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item } from './types';
import vectors from './typeVectors.json';

/** Types added on 2026-12-19: sleeveless blouse, polo, halter top, sweatshirt (apart from the hoodie) and party skirt. */
let nextId = 1;
const piece = (category: string, type: string, over: Partial<Item> = {}): Item => ({
  id: nextId++, name: type, category, type, selected_color: '#111111', colors: ['#111111'],
  fit: 'regular', seasons: ['all-season'], status: 'Clean', occasions: [], is_patterned: false, ...over
});
const ctx = (look: LookId, temperature = 20): RecommenderContext => ({
  ...lookContext(look), temperature, coldThreshold: 11, heatThreshold: 25, lightOuterwearMax: 17,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] }, wornHistory: []
});
const allowed = (category: string, type: string, look: LookId) => filterItems([piece(category, type)], ctx(look)).length === 1;
const V = vectors as Record<string, number[]>;

describe('the new garment types', () => {
  it('exist with a formality and a picture vector', () => {
    for (const [id, formality] of [['sleeveless-blouse', 2], ['polo', 2], ['sweatshirt', 1], ['halter', 1], ['party-skirt', 2]] as const) {
      expect(findType(id)?.formality, id).toBe(formality);
      expect(V[id], id).toHaveLength(V.jeans.length);
    }
  });

  it('every type vector has length 1, also when several texts are averaged (else it would win or lose unfairly)', () => {
    for (const [id, v] of Object.entries(V)) expect(Math.hypot(...v), id).toBeCloseTo(1, 2);
  });

  it('labels: the hoodie is only a hoodie; the names say what the piece is', () => {
    expect(findType('hoodie')?.label).toBe('Hoodie');
    expect(findType('dressy-top')?.label).toBe('Satin / lace / corset top');
    expect(autoName('#111111', findType('sleeveless-blouse')!.label, 'top')).toBe('Black sleeveless blouse');
    expect(autoName('#111111', findType('dressy-top')!.label, 'top')).toBe('Black top');
    expect(autoName('#111111', findType('party-skirt')!.label, 'bottom')).toBe('Black party skirt');
  });

  it('a sleeveless blouse is neat (Formal, Night out); a tank is not', () => {
    for (const look of ['formal', 'out'] as const) {
      expect(allowed('top', 'sleeveless-blouse', look), look).toBe(true);
      expect(getLook(look).favored, look).toContain('sleeveless-blouse');
    }
    expect(allowed('top', 'tank', 'formal')).toBe(false);
    expect(allowed('top', 'sleeveless-blouse', 'sport')).toBe(false);
  });

  it('a polo is fine in Everyday, not in Formal', () => {
    expect(allowed('top', 'polo', 'everyday')).toBe(true);
    expect(getLook('everyday').favored).toContain('polo');
    expect(allowed('top', 'polo', 'formal')).toBe(false);
  });

  it('a sweatshirt is treated like a hoodie by every look, pair rule and weather rule', () => {
    for (const look of ['everyday', 'out', 'formal', 'sport', 'streetwear', 'maximalist'] as const) {
      expect(allowed('top', 'sweatshirt', look), look).toBe(allowed('top', 'hoodie', look));
      expect(getLook(look).favored.includes('sweatshirt'), look).toBe(getLook(look).favored.includes('hoodie'));
    }
    expect(isWarmTop(piece('top', 'sweatshirt'))).toBe(true);
    expect(fitsWeather(piece('top', 'sweatshirt'), ctx('everyday', 30))).toBe(false);
    for (const [category, type] of [['bottom', 'trousers'], ['outerwear', 'blazer'], ['shoes', 'heels'], ['shoes', 'sandals']])
      expect(typesClash([piece('top', 'sweatshirt'), piece(category, type)]), type).toBe(true);
  });

  it('a party skirt is for Night out (and Maximalist), never Formal, Everyday or Sport', () => {
    expect(getLook('out').favored).toContain('party-skirt');
    expect(allowed('bottom', 'party-skirt', 'maximalist')).toBe(true);
    for (const look of ['formal', 'everyday', 'sport'] as const) expect(allowed('bottom', 'party-skirt', look), look).toBe(false);
  });

  it('bare arms and legs stay inside in the cold', () => {
    const cold = ctx('everyday', 3);
    expect(fitsWeather(piece('bottom', 'party-skirt'), cold)).toBe(fitsWeather(piece('bottom', 'skirt'), cold));
    expect(fitsWeather(piece('top', 'polo'), cold)).toBe(fitsWeather(piece('top', 'tshirt'), cold));
    expect(fitsWeather(piece('top', 'sleeveless-blouse'), cold)).toBe(fitsWeather(piece('top', 'tank'), cold));
  });

  it('a halter top is liked in Night out, goes with tailored trousers and a long coat, and stays out of Formal, Sport and Streetwear', () => {
    expect(getLook('out').favored).toContain('halter');
    expect(getLook('out').favored).not.toContain('tank');
    for (const look of ['formal', 'sport', 'streetwear'] as const) expect(allowed('top', 'halter', look), look).toBe(false);
    for (const look of ['everyday', 'maximalist'] as const) expect(allowed('top', 'halter', look), look).toBe(true);
    for (const [category, type] of [['outerwear', 'coat'], ['bottom', 'trousers']])
      expect(typesClash([piece('top', 'halter'), piece(category, type)]), type).toBe(false);
    expect(typesClash([piece('top', 'halter'), piece('outerwear', 'puffer')])).toBe(true);
    expect(fitsWeather(piece('top', 'halter'), ctx('everyday', 3))).toBe(false);
    expect(suggestedTags('halter').seasons).toEqual(['summer']);
  });

  it('suggests summer and spring/autumn for a polo and a sleeveless blouse', () => {
    expect(suggestedTags('polo').seasons).toEqual(['summer', 'spring-fall']);
    expect(suggestedTags('sleeveless-blouse').seasons).toEqual(['summer', 'spring-fall']);
  });
});

describe('cargo trousers are not for Night out', () => {
  it('never appear in it', () => expect(allowed('bottom', 'cargo', 'out')).toBe(false));
});
