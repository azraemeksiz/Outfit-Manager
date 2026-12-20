import { describe, expect, it } from 'vitest';
import { lookColorScore } from './lookColors';
import { lookContext } from './looks';
import type { LookId } from './looks';
import { computeScore } from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item } from './types';

/**
 * Graded look colours (2026-11-21): a colour a look likes or pushes back counts by how typical it is (a soft brick
 * red costs less in Formal than a signal yellow).
 */
let nextId = 1;
const piece = (category: string, type: string, color: string): Item => ({
  id: nextId++,
  name: `${type} ${color}`,
  category,
  type,
  selected_color: color,
  colors: [color],
  fit: category === 'shoes' ? null : 'regular',
  seasons: ['all-season'],
  status: 'Clean',
  occasions: [],
  is_patterned: false
});
const ctx = (look: LookId): RecommenderContext => ({
  ...lookContext(look),
  temperature: 20,
  coldThreshold: 11,
  heatThreshold: 25,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] },
  wornHistory: [],
  now: new Date('2026-11-01T12:00:00').getTime()
});
const shoes = () => piece('shoes', 'sneakers', '#111111');
const score = (look: LookId, top: string, bottom: string) => computeScore(ctx(look), piece('top', 'longsleeve', top), piece('bottom', 'casual-trousers', bottom), null, shoes());

describe('colour rules', () => {
  it('what counts as off-style does not change: red + pink is still off-style in Everyday, black + white is not', () => {
    expect(score('everyday', '#d62828', '#e85d9a').offStyle).toBe(true);
    expect(score('everyday', '#111111', '#f5f5f5').offStyle).toBe(false);
  });

  it('classic pairs stay near the top', () => {
    expect(score('everyday', '#f5f5f5', '#111111').color).toBeGreaterThanOrEqual(27);
    expect(score('formal', '#1b2a4a', '#d9c3a0').color).toBeGreaterThanOrEqual(24);
  });
});

describe('a look colour counts by how typical it is', () => {
  const top = (hex: string) => [piece('top', 'longsleeve', hex), piece('bottom', 'casual-trousers', '#808080')];

  it('Formal pushes back a signal yellow more than a soft mustard', () => {
    expect(lookColorScore(top('#c9a84a'), 'formal')).toBeGreaterThan(lookColorScore(top('#ffd400'), 'formal'));
  });

  it('Maximalist likes a signal red more than a soft one', () => {
    expect(lookColorScore(top('#ff1a1a'), 'maximalist')).toBeGreaterThan(lookColorScore(top('#b5524a'), 'maximalist'));
  });

  it('neutrals score as before', () => {
    expect(lookColorScore(top('#111111'), 'formal')).toBe(1);
  });
});
