import { describe, expect, it } from 'vitest';
import { GARMENT_TYPES } from './garmentTypes';
import { getLook, lookContext } from './looks';
import type { LookId } from './looks';
import { filterItems } from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item } from './types';
import vectors from './typeVectors.json';

/**
 * Cargo trousers get their own type (user report 2026-12-15: cargos were taken for tailored trousers and came up in
 * Formal). Halter tops had joined the tank then; since 2026-12-19 they are a type of their own (newTypes.test.ts).
 */
let nextId = 1;
const piece = (category: string, type: string): Item => ({
  id: nextId++, name: type, category, type, selected_color: '#6b6b4a', colors: ['#6b6b4a'],
  fit: 'loose', seasons: ['all-season'], status: 'Clean', occasions: [], is_patterned: false
});
const ctx = (look: LookId): RecommenderContext => ({
  ...lookContext(look), temperature: 18, coldThreshold: 10, heatThreshold: 25, lightOuterwearMax: 15,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] }, wornHistory: []
});
const V = vectors as Record<string, number[]>;

describe('cargo trousers', () => {
  it('cargo is a bottom type with its own picture vector', () => {
    expect((GARMENT_TYPES.bottom ?? []).find((t) => t.id === 'cargo')?.formality).toBe(1);
    expect(V.cargo).toHaveLength(V.jeans.length);
  });
  it('never in Formal or Smart; fine in Everyday; favoured in Streetwear', () => {
    const cargo = piece('bottom', 'cargo');
    const ids = (look: LookId) => filterItems([cargo], ctx(look)).map((i) => i.id);
    expect(ids('formal')).toEqual([]);
    expect(ids('smart')).toEqual([]);
    expect(ids('everyday')).toEqual([cargo.id]);
    expect(getLook('streetwear').favored).toContain('cargo');
  });
});
