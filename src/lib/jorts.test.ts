import { describe, expect, it } from 'vitest';
import { GARMENT_TYPES } from './garmentTypes';
import { getLook, lookContext } from './looks';
import type { LookId } from './looks';
import { typesClash } from './pairRules';
import { filterItems, fitsWeather } from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item } from './types';
import vectors from './typeVectors.json';

/**
 * Denim shorts (jorts) get their own type (user report 2026-12-14: a pair was taken for jeans). They follow every
 * rule shorts follow; Streetwear favours them.
 */
let nextId = 1;
const piece = (category: string, type: string, over: Partial<Item> = {}): Item => ({
  id: nextId++, name: type, category, type, selected_color: '#3b5b8a', colors: ['#3b5b8a'],
  fit: 'regular', seasons: ['summer'], status: 'Clean', occasions: [], is_patterned: false, ...over
});
const ctx = (look: LookId, temperature: number): RecommenderContext => ({
  ...lookContext(look), temperature, coldThreshold: 10, heatThreshold: 25, lightOuterwearMax: 18,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] }, wornHistory: []
});
const jorts = () => piece('bottom', 'denim-shorts');

describe('denim shorts (jorts)', () => {
  it('is a bottom type with its own picture vector', () => {
    expect((GARMENT_TYPES.bottom ?? []).map((t) => t.id)).toContain('denim-shorts');
    expect((vectors as Record<string, number[]>)['denim-shorts']).toHaveLength((vectors as Record<string, number[]>).jeans.length);
  });
  it('weather: like shorts, not in light jacket weather or in the cold, fine on a warm day', () => {
    expect(fitsWeather(jorts(), ctx('everyday', 28))).toBe(true);
    expect(fitsWeather(jorts(), ctx('everyday', 15))).toBe(false);
    expect(fitsWeather(jorts(), ctx('everyday', 5))).toBe(false);
  });
  it('pairs: never with a coat or boots, nor with heels outside Maximalist', () => {
    expect(typesClash([jorts(), piece('outerwear', 'coat')])).toBe(true);
    expect(typesClash([jorts(), piece('shoes', 'boots')])).toBe(true);
    expect(typesClash([jorts(), piece('shoes', 'heels')], 'out')).toBe(true);
    expect(typesClash([jorts(), piece('shoes', 'heels')], 'maximalist')).toBe(false);
  });
  it('looks: not Smart or Formal, favoured by Streetwear, allowed for Going out', () => {
    const c = (look: LookId) => filterItems([jorts()], ctx(look, 28)).length;
    expect(c('smart')).toBe(0);
    expect(c('formal')).toBe(0);
    expect(c('out')).toBe(1);
    expect(c('indoor')).toBe(1); // like shorts (user decision 2026-12-15)
    expect(getLook('streetwear').favored).toContain('denim-shorts');
  });
});
