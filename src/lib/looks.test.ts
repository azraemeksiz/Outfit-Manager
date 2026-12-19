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
  it('is nine looks, Work/School renamed Smart (semi-formal), no Any and no Party', () => {
    expect(LOOKS.map((l) => l.id)).toEqual([
      'everyday',
      'smart',
      'out',
      'formal',
      'sport',
      'indoor',
      'streetwear',
      'minimal',
      'maximalist'
    ]);
    expect(LOOKS.map((l) => l.label)).toEqual([
      'Everyday',
      'Smart',
      'Going out',
      'Formal',
      'Sport',
      'Indoor',
      'Streetwear',
      'Minimal',
      'Maximalist'
    ]);
    expect(DEFAULT_LOOK).toBe('everyday');
    expect(getLook('nope' as never).id).toBe('everyday');
  });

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

  it('gives the recommender the look, the style, and "Indoor" only for the indoor look (no coat, no weather)', () => {
    expect(lookContext('everyday')).toEqual({ look: 'everyday', occasion: '', style: 'everyday' });
    expect(lookContext('smart')).toEqual({ look: 'smart', occasion: '', style: 'smart' });
    expect(lookContext('indoor')).toEqual({ look: 'indoor', occasion: 'Indoor', style: null });
    expect(lookContext('streetwear').style).toBe('streetwear');
  });
});

describe('the going-out top (off-shoulder, corset, satin)', () => {
  it('is its own type, apart from the everyday long-sleeve top', () => {
    const tops = GARMENT_TYPES.top ?? [];
    expect(tops.map((t) => t.id)).toContain('dressy-top');
    expect(tops.map((t) => t.id)).toContain('longsleeve');
  });

  it('is favoured in Going out and allowed in Smart, Formal, Minimal and Maximalist', () => {
    expect(getLook('out').favored).toContain('dressy-top');
    for (const l of ['smart', 'formal', 'minimal', 'maximalist'] as const) expect(getLook(l).exclude, l).not.toContain('dressy-top');
  });

  it('never appears in Sport, Indoor or Everyday; the long-sleeve top stays in Sport', () => {
    for (const l of ['sport', 'indoor', 'everyday'] as const) expect(getLook(l).exclude, l).toContain('dressy-top');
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
    expect(bottoms['trousers'].label).toBe('Tailored trousers');
    expect(bottoms['trousers'].formality).toBe(3);
    expect(bottoms['casual-trousers'].label).toBe('Casual trousers');
    expect(bottoms['casual-trousers'].formality).toBe(2);
    expect(getLook('smart').favored).toEqual(expect.arrayContaining(['trousers', 'casual-trousers']));
    expect(getLook('formal').favored).toContain('trousers');
  });

  it('Smart (semi-formal): no tank/crop, shorts, sweatpants, leggings, sandals, slippers, hoodie or evening dress', () => {
    for (const t of ['tank', 'shorts', 'sweatpants', 'leggings', 'sandals', 'slippers', 'hoodie', 'evening-dress']) {
      expect(ex('smart'), t).toContain(t);
    }
    // a plain T-shirt, jeans, sneakers, a blazer and heels stay possible: Smart is not Formal
    for (const t of ['tshirt', 'jeans', 'sneakers', 'blazer', 'heels', 'boots']) expect(ex('smart'), t).not.toContain(t);
  });

  it('Going out: no sweatpants, cargo trousers, sweatshirts or slippers', () => {
    expect([...ex('out')].sort()).toEqual(['cargo', 'evening-dress', 'hoodie', 'leggings', 'slippers', 'sweatpants', 'sweatshirt']);
  });

  it('Formal: every casual (formality 1) type, chinos and cardigans; a knit and boots are fine in winter', () => {
    for (const t of [...ids((t) => t.formality === 1), 'casual-trousers', 'cardigan']) expect(ex('formal'), t).toContain(t);
    for (const t of ['blazer', 'evening-dress', 'heels', 'trousers', 'tailored-skirt', 'shirt', 'loafers', 'smart-dress', 'knit', 'boots']) {
      expect(ex('formal'), t).not.toContain(t);
    }
  });

  it('Sport: everything but sport pieces (crop tops and long sleeves are fine)', () => {
    const allowed = ['tshirt', 'longsleeve', 'tank', 'halter', 'hoodie', 'sweatshirt', 'sweatpants', 'shorts', 'leggings', 'sneakers', 'puffer', 'light-jacket', 'raincoat'];
    expect([...ex('sport')].sort()).toEqual(ids((t) => !allowed.includes(t.id)).sort());
  });

  it('Indoor: no heels, boots, evening dress, blazer or coats', () => {
    for (const t of ['blazer', 'boots', 'coat', 'dressy-top', 'evening-dress', 'heels', 'puffer']) expect(ex('indoor'), t).toContain(t);
  });

  it('Streetwear (hip hop): no heels, flats, evening dress, smart dress or leggings (crop tops allowed)', () => {
    expect([...ex('streetwear')].sort()).toEqual(['blazer', 'coat', 'evening-dress', 'flats', 'heels', 'leggings', 'loafers', 'party-skirt', 'smart-dress', 'tailored-skirt', 'trousers']);
  });

  it('Minimal leaves out the evening dress and sporty or homey pieces; Maximalist only the evening dress', () => {
    expect([...ex('minimal')].sort()).toEqual(['evening-dress', 'hoodie', 'leggings', 'party-skirt', 'slippers', 'sweatpants', 'sweatshirt']);
    expect(ex('maximalist')).toEqual(['evening-dress']);
  });

  it('an evening dress belongs to Formal only', () => {
    for (const l of LOOKS) {
      if (l.id === 'formal') expect(l.exclude).not.toContain('evening-dress');
      else expect(l.exclude, l.id).toContain('evening-dress');
    }
  });
});

describe('look points from the types (favoured 1, neutral 0.6)', () => {
  it('everything favoured gives 1, everything neutral 0.6', () => {
    const smart = getLook('smart');
    expect(lookTypeScore([piece('trousers', 'bottom'), piece('shirt'), piece('loafers', 'shoes')], smart)).toBe(1);
    expect(lookTypeScore([piece('jeans', 'bottom'), piece('tshirt'), piece('sneakers', 'shoes')], smart)).toBeCloseTo(0.6, 6);
  });

  it('a mix is the average; an untyped (old) piece counts as neutral', () => {
    const smart = getLook('smart');
    expect(lookTypeScore([piece('trousers', 'bottom'), piece('tshirt')], smart)).toBeCloseTo(0.8, 6);
    expect(lookTypeScore([piece('trousers', 'bottom'), piece(null)], smart)).toBeCloseTo(0.8, 6);
  });

  it('a look without favoured types (Maximalist) gives full points to every outfit', () => {
    expect(lookTypeScore([piece('jeans', 'bottom'), piece('tshirt')], getLook('maximalist'))).toBe(1);
  });

  it('Formal favours the evening dress', () => {
    expect(getLook('formal').favored).toContain('evening-dress');
  });
});

describe('fit preference per look (feeds the silhouette points)', () => {
  it('Streetwear: loose first, regular still has a place, slim on slim hardly', () => {
    const s = lookSilhouette('streetwear')!;
    expect(s.oversized).toBe(1);
    expect(s.regular).toBeGreaterThanOrEqual(0.6);
    expect(s.fitted).toBeLessThanOrEqual(0.3);
    // a crop top (slim) over loose trousers is a streetwear look
    expect(s.contrast).toBeGreaterThanOrEqual(0.8);
  });

  it('Formal: slim and regular best, a loose blazer or wide trousers still fine', () => {
    const s = lookSilhouette('formal')!;
    expect(s.fitted).toBe(1);
    expect(s.regular).toBe(1);
    expect(s.contrast).toBe(1); // wide trousers with a fitted top
    expect(s.oversized).toBeGreaterThanOrEqual(0.6);
  });

  it('Sport: fit does not matter; Indoor: no fit criterion at all', () => {
    expect(new Set(Object.values(lookSilhouette('sport')!))).toEqual(new Set([1]));
    expect(lookSilhouette('indoor')).toBeNull();
  });

  it('looks with a style and no fit table of their own use the style (Everyday, Smart, Minimal, Maximalist)', () => {
    const everyday = STYLES.find((s) => s.id === 'everyday')!.silhouetteScores;
    expect(lookSilhouette('everyday')).toEqual(everyday);
  });
});
