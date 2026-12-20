import { describe, expect, it } from 'vitest';
import { GARMENT_TYPES } from './garmentTypes';
import { DEFAULT_LOOK, LOOKS, getLook, lookContext, lookSilhouette, lookTypeScore } from './looks';
import { STYLES } from './styles';
import type { Item } from './types';

/**
 * Plan v4. S1: occasion and style are ONE list of looks. S2: a look is decided by garment TYPES
 * (a short table per look: excluded types never appear, favoured types earn the look points) and by a
 * fit preference. Item occasion tags are no longer used. All numbers are starting hypotheses.
 */
const ALL_TYPES = Object.values(GARMENT_TYPES).flat().map((t) => t!);
const ids = (f: (t: (typeof ALL_TYPES)[number]) => boolean) => ALL_TYPES.filter(f).map((t) => t.id);

let nextId = 1;
const piece = (type: string | null, category = 'top', fit: string | null = null): Item => ({
  id: nextId++,
  name: type ?? 'untyped',
  category,
  type,
  fit
});

describe('the look list', () => {
  it('only names types and styles that exist', () => {
    const typeIds = ALL_TYPES.map((t) => t.id);
    const styleIds = STYLES.map((s) => s.id) as string[];
    for (const l of LOOKS) {
      for (const t of [...l.exclude, ...l.favored]) expect(typeIds, `${l.id}: ${t}`).toContain(t);
      if (l.style) expect(styleIds).toContain(l.style);
      // a type is never both excluded and favoured
      for (const t of l.favored) expect(l.exclude, `${l.id}: ${t}`).not.toContain(t);
    }
  });

  it('an unknown look falls back to Everyday', () => {
    expect(DEFAULT_LOOK).toBe('everyday');
    expect(getLook('nope' as never).id).toBe('everyday');
  });

  it('gives the recommender the look and the style', () => {
    expect(lookContext('everyday')).toEqual({ look: 'everyday', occasion: '', style: 'everyday' });
    expect(lookContext('formal')).toEqual({ look: 'formal', occasion: '', style: 'formal' });
    expect(lookContext('streetwear').style).toBe('streetwear');
  });
});

describe('the satin, lace or corset top (off-shoulder, corset, satin)', () => {
  it('is its own type, apart from the everyday long-sleeve top', () => {
    const tops = GARMENT_TYPES.top ?? [];
    expect(tops.map((t) => t.id)).toContain('dressy-top');
    expect(tops.map((t) => t.id)).toContain('longsleeve');
  });

  it('is favoured in Night out and allowed in Maximalist', () => {
    expect(getLook('out').favored).toContain('dressy-top');
    expect(getLook('maximalist').exclude).not.toContain('dressy-top');
  });

  it('never appears in Sport, Formal or Everyday; the long-sleeve top stays in Sport', () => {
    for (const l of ['sport', 'formal', 'everyday'] as const) expect(getLook(l).exclude, l).toContain('dressy-top');
    expect(getLook('sport').exclude).not.toContain('longsleeve');
  });
});

describe('excluded types (never appear in the look)', () => {
  const ex = (id: string) => getLook(id as never).exclude;

  it('Everyday: the evening dress, tailored (formal) trousers and blazers; casual trousers are fine', () => {
    expect([...ex('everyday')].sort()).toEqual(['blazer', 'dressy-top', 'evening-dress', 'party-skirt', 'tailored-skirt', 'trousers']);
    expect(ex('everyday')).not.toContain('casual-trousers');
  });

  it('trousers come in two types: tailored (formal, 3) and casual (chino/linen, 2)', () => {
    const bottoms = Object.fromEntries((GARMENT_TYPES.bottom ?? []).map((t) => [t.id, t]));
    expect(bottoms['trousers'].label).toBe('Suit trousers');
    expect(bottoms['trousers'].formality).toBe(3);
    expect(bottoms['casual-trousers'].label).toBe('Casual trousers');
    expect(bottoms['casual-trousers'].formality).toBe(2);
    expect(getLook('formal').favored).toContain('trousers');
    expect(getLook('formal').exclude).not.toContain('casual-trousers');
  });

  it('Night out: no sweatpants, cargo trousers, sweatshirts or slippers', () => {
    expect([...ex('out')].sort()).toEqual(['cargo', 'hoodie', 'leggings', 'raincoat', 'slippers', 'sweatpants', 'sweatshirt']);
  });

  it('Formal: every casual (formality 1) type and the party pieces are out; chinos, a cardigan and winter boots are fine', () => {
    for (const t of [...ids((t) => t.formality === 1), 'polo', 'dressy-top', 'party-skirt', 'evening-dress']) expect(ex('formal'), t).toContain(t);
    for (const t of ['blazer', 'casual-trousers', 'cardigan', 'heels', 'trousers', 'tailored-skirt', 'shirt', 'loafers', 'smart-dress', 'knit', 'boots']) {
      expect(ex('formal'), t).not.toContain(t);
    }
  });

  it('Sport: everything but sport pieces (crop tops and long sleeves are fine)', () => {
    const allowed = ['tshirt', 'longsleeve', 'tank', 'hoodie', 'sweatshirt', 'sweatpants', 'shorts', 'skort', 'leggings', 'sneakers', 'puffer', 'light-jacket', 'raincoat'];
    expect([...ex('sport')].sort()).toEqual(ids((t) => !allowed.includes(t.id)).sort());
  });

  it('Streetwear (hip hop): no heels, flats, evening dress, smart dress or leggings (crop tops allowed)', () => {
    expect([...ex('streetwear')].sort()).toEqual(['blazer', 'blouse', 'casual-dress', 'coat', 'dressy-top', 'evening-dress', 'flats', 'halter', 'heels', 'leggings', 'loafers', 'sleeveless-blouse', 'slippers', 'smart-dress', 'tailored-skirt', 'trench', 'trousers']);
  });

  it('Maximalist leaves out the evening dress, slippers, leggings and sweatpants', () => {
    expect(ex('maximalist')).toEqual(['evening-dress', 'slippers', 'leggings', 'sweatpants']);
  });

});

describe('look points from the types (favoured 1, neutral 0.6)', () => {
  it('everything favoured gives 1, everything neutral 0.6', () => {
    const formal = getLook('formal');
    expect(lookTypeScore([piece('trousers', 'bottom'), piece('shirt'), piece('loafers', 'shoes')], formal)).toBe(1);
    expect(lookTypeScore([piece('jeans', 'bottom'), piece('tshirt'), piece('sneakers', 'shoes')], formal)).toBeCloseTo(0.6, 6);
  });

  it('a mix is the average; an untyped (old) piece counts as neutral', () => {
    const formal = getLook('formal');
    expect(lookTypeScore([piece('trousers', 'bottom'), piece('tshirt')], formal)).toBeCloseTo(0.8, 6);
    expect(lookTypeScore([piece('trousers', 'bottom'), piece(null)], formal)).toBeCloseTo(0.8, 6);
  });

  it('a look without favoured types (Maximalist) gives full points to every outfit', () => {
    expect(lookTypeScore([piece('jeans', 'bottom'), piece('tshirt')], getLook('maximalist'))).toBe(1);
  });

});

describe('fit preference per look (feeds the silhouette points)', () => {
  it('Formal: slim and regular best, a loose blazer or wide trousers still fine', () => {
    const s = lookSilhouette('formal')!;
    expect(s.fitted).toBe(1);
    expect(s.regular).toBe(1);
    expect(s.contrast).toBe(1); // wide trousers with a fitted top
    expect(s.oversized).toBeGreaterThanOrEqual(0.6);
  });

  it('Sport: fit does not matter', () => {
    expect(new Set(Object.values(lookSilhouette('sport')!))).toEqual(new Set([1]));
  });

  it('looks with a style and no fit table of their own use the style (Everyday, Maximalist)', () => {
    const everyday = STYLES.find((s) => s.id === 'everyday')!.silhouetteScores;
    expect(lookSilhouette('everyday')).toEqual(everyday);
  });
});
