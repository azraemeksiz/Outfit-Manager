import { describe, expect, it } from 'vitest';
import { occasionLook } from './occasionLook';
import { computeScore, filterItems, generateOutfitCombinations } from './recommender';
import type { RecommenderContext } from './recommender';
import type { Item } from './types';

/**
 * Work/School and Going out used to give the same outfits because occasion only read the tags.
 * Now each has a look: Work is calm and neat, Going out likes one accent colour.
 */

let nextId = 1;
const mk = (name: string, category: string, color: string, extra: Partial<Item> = {}): Item => ({
  id: nextId++,
  name,
  category,
  selected_color: color,
  colors: [color],
  status: 'Clean',
  seasons: ['all-season'],
  occasions: ['Casual'],
  is_patterned: false,
  ...extra
});

const neutralSet = () => [mk('t', 'top', '#f5f5f5'), mk('b', 'bottom', '#101010'), mk('s', 'shoes', '#101010')];
const accentSet = () => [mk('t', 'top', '#f5f5f5'), mk('b', 'bottom', '#101010'), mk('s', 'shoes', '#d62828')];
const loudSet = () => [mk('t', 'top', '#d62828'), mk('b', 'bottom', '#28d628'), mk('s', 'shoes', '#2828d6')];

describe('occasionLook', () => {
  it('other occasions have no look (1)', () => {
    expect(occasionLook(loudSet(), 'Casual')).toBe(1);
    expect(occasionLook(loudSet(), '')).toBe(1);
  });

  it('Work likes calm outfits more than loud ones', () => {
    expect(occasionLook(neutralSet(), 'Work')).toBeGreaterThan(occasionLook(accentSet(), 'Work'));
    expect(occasionLook(accentSet(), 'Work')).toBeGreaterThan(occasionLook(loudSet(), 'Work'));
  });

  it('Going out likes one accent more than all-neutral or all-loud', () => {
    expect(occasionLook(accentSet(), 'Out')).toBeGreaterThan(occasionLook(neutralSet(), 'Out'));
    expect(occasionLook(accentSet(), 'Out')).toBeGreaterThan(occasionLook(loudSet(), 'Out'));
  });

  it('an oversized look and sport-only pieces lower both', () => {
    const baggy = [mk('t', 'top', '#f5f5f5', { fit: 'loose' }), mk('b', 'bottom', '#101010', { fit: 'loose' })];
    const regular = [mk('t', 'top', '#f5f5f5', { fit: 'regular' }), mk('b', 'bottom', '#101010', { fit: 'regular' })];
    const sport = [mk('t', 'top', '#f5f5f5', { occasions: ['Sport'] }), mk('b', 'bottom', '#101010')];
    for (const o of ['Work', 'Out']) {
      expect(occasionLook(regular, o)).toBeGreaterThan(occasionLook(baggy, o));
      expect(occasionLook(regular, o)).toBeGreaterThan(occasionLook(sport, o));
    }
  });

  it('stays between 0 and 1', () => {
    for (const set of [neutralSet(), accentSet(), loudSet(), []]) {
      for (const o of ['Work', 'Out']) {
        const v = occasionLook(set, o);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('Work and Going out give different lists on the same wardrobe', () => {
  // Everything is tagged Casual (the common case): tags alone cannot tell the two occasions apart.
  const wardrobe: Item[] = [
    mk('white tee', 'top', '#f5f5f5', { fit: 'regular' }),
    mk('black tee', 'top', '#101010', { fit: 'regular' }),
    mk('grey knit', 'top', '#9a9a9a', { fit: 'regular' }),
    mk('red top', 'top', '#d62828', { fit: 'slim' }),
    mk('blue shirt', 'top', '#2a5cd6', { fit: 'regular' }),
    mk('beige top', 'top', '#d9c3a0', { fit: 'regular' }),
    mk('navy tee', 'top', '#1f2a44', { fit: 'regular' }),
    mk('yellow top', 'top', '#f2c12e', { fit: 'regular' }),
    mk('pink top', 'top', '#f4a6c0', { fit: 'slim' }),
    mk('olive top', 'top', '#6b7a3a', { fit: 'regular' }),
    mk('jeans', 'bottom', '#4a6fa5', { fit: 'regular' }),
    mk('black pants', 'bottom', '#101010', { fit: 'slim' }),
    mk('beige pants', 'bottom', '#d9c3a0', { fit: 'regular' }),
    mk('navy pants', 'bottom', '#1f2a44', { fit: 'slim' }),
    mk('olive pants', 'bottom', '#6b7a3a', { fit: 'regular' }),
    mk('green skirt', 'bottom', '#28a050', { fit: 'slim' }),
    mk('white sneakers', 'shoes', '#f5f5f5'),
    mk('black boots', 'shoes', '#101010'),
    mk('red shoes', 'shoes', '#d62828')
  ];
  const ctx = (occasion: string): RecommenderContext => ({
    occasion,
    temperature: 20,
    coldThreshold: 15,
    heatThreshold: 25,
    style: 'minimal',
    userProfile: { patternAffinity: 0.5, colorAffinities: [] },
    wornHistory: [],
    now: new Date('2026-11-06T12:00:00').getTime()
  });
  const top = (occasion: string) => {
    const c = ctx(occasion);
    return generateOutfitCombinations(filterItems(wardrobe, c), c, 10).map((s) =>
      s.items
        .map((i) => i.name)
        .sort()
        .join('+')
    );
  };

  it('Minimal + Work and Minimal + Going out differ in at least 3 of 10 outfits', () => {
    const w = top('Work');
    const o = top('Out');
    expect(w.filter((x) => o.includes(x)).length).toBeLessThanOrEqual(7);
  });

  const items = (occasion: string, style: RecommenderContext['style']) => {
    const c = { ...ctx(occasion), style };
    return generateOutfitCombinations(filterItems(wardrobe, c), c, 10).map((x) =>
      x.items
        .map((i) => i.name)
        .sort()
        .join('+')
    );
  };

  it('Everyday + Work and Everyday + Going out also differ in at least 3 of 10 outfits', () => {
    const w = items('Work', 'everyday');
    const o = items('Out', 'everyday');
    expect(w.filter((x) => o.includes(x)).length).toBeLessThanOrEqual(7);
  });

  it('the same loud outfit earns fewer occasion points for Work than for Going out; a calm one the other way', () => {
    const pts = (set: Item[], occasion: string) => {
      const [t, b, sh] = set;
      return computeScore({ ...ctx(occasion), style: 'everyday' }, t, b, null, sh).occasion;
    };
    expect(pts(loudSet(), 'Work')).toBeLessThan(pts(loudSet(), 'Out'));
    expect(pts(neutralSet(), 'Work')).toBeGreaterThan(pts(neutralSet(), 'Out'));
  });
});
