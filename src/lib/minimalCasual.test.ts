import { describe, expect, it } from 'vitest';
import { computeScore } from './recommender';
import type { RecommenderContext } from './recommender';
import { scoreLabel } from './scoreLabel';
import type { Item } from './types';

/**
 * The three outfits the owner found absurd for Minimal + Casual (ranks 5-7 of a list). They scored
 * 72 / 79 / 76 and read "Good". Pieces are approximations of the screenshots (colours, prints, fits).
 */

let nextId = 1;
const piece = (category: string, name: string, colors: string[], over: Partial<Item> = {}): Item => ({
  id: nextId++,
  name,
  category,
  status: 'Clean',
  seasons: ['all-season'],
  occasions: ['Casual'],
  is_patterned: false,
  selected_color: colors[0],
  colors,
  last_worn_date: null,
  ...over
});

const ctx: RecommenderContext = {
  occasion: 'Casual',
  temperature: 20,
  coldThreshold: 15,
  heatThreshold: 25,
  style: 'minimal',
  userProfile: { patternAffinity: 0.5, colorAffinities: [] },
  wornHistory: [],
  now: new Date('2026-11-03T12:00:00').getTime()
};

const sneakers = () => piece('shoes', 'sage sneakers', ['#b5c99a', '#f4f1e6']);
const animalCoat = () => piece('outerwear', 'faux animal coat', ['#7a4a28', '#f2ede6', '#2b1d14'], { is_patterned: true });

describe('Minimal + Casual: the three outfits found absurd', () => {
  const outfit5 = () =>
    computeScore(
      ctx,
      piece('top', 'tibet tee', ['#2f5f9a', '#e8d9b0'], { is_patterned: true, fit: 'loose' }),
      piece('bottom', 'jaguar pants', ['#5b4025', '#8a6a3e'], { is_patterned: true, fit: 'loose' }),
      animalCoat(),
      sneakers()
    );
  const outfit6 = () =>
    computeScore(
      ctx,
      piece('top', 'polka top', ['#e8dcc4', '#5a2d1a'], { is_patterned: true, fit: 'loose' }),
      piece('bottom', 'camo pants', ['#5d6b3c', '#4a3b2a', '#2f3a22'], { is_patterned: true, fit: 'regular' }),
      animalCoat(),
      sneakers()
    );
  const outfit7 = () =>
    computeScore(
      ctx,
      piece('top', 'tie-dye tee', ['#f1d447', '#c8742f', '#2a2a2a'], { is_patterned: true, fit: 'regular' }),
      piece('bottom', 'beige pants', ['#d2b48c'], { fit: 'regular' }),
      piece('outerwear', 'puffer', ['#1a1a1a']),
      sneakers()
    );

  it.each([
    ['outfit 5 (graphic tee, leopard pants, animal coat)', outfit5],
    ['outfit 6 (polka top, camo pants, animal coat)', outfit6],
    ['outfit 7 (tie-dye tee, beige pants, puffer)', outfit7]
  ])('%s no longer reads "Good"', (_name, build) => {
    const b = build();
    expect(b.total, JSON.stringify(b)).toBeLessThan(70);
    expect(scoreLabel(b.total)).not.toBe('Good');
    expect(scoreLabel(b.total)).not.toBe('Excellent');
  });

  it('a calm outfit in the same context still reads "Good" or better', () => {
    const calm = computeScore(
      ctx,
      piece('top', 'white tee', ['#f5f5f5'], { fit: 'regular' }),
      piece('bottom', 'beige pants', ['#d2b48c'], { fit: 'regular' }),
      piece('outerwear', 'black jacket', ['#1a1a1a']),
      piece('shoes', 'white sneakers', ['#f5f5f5'])
    );
    expect(calm.total).toBeGreaterThanOrEqual(80);
  });
});
