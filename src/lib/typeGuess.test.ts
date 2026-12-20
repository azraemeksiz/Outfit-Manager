import { describe, expect, it } from 'vitest';
import { GARMENT_TYPES, findType, formalityOf, suggestedTags, typesFor } from './garmentTypes';
import { isWarmTop } from './recommender';
import { SEASON_TAGS } from './tags';
import { CONFIDENT, decideType, flatPhotoUrl, scoreTypes, suggestForPiece } from './typeGuess';
import vectors from './typeVectors.json';

const vec = vectors as Record<string, number[]>;

describe('garment types', () => {
  const all = Object.values(GARMENT_TYPES).flat();

  it('has unique ids and a formality of 1..3', () => {
    expect(new Set(all.map((t) => t!.id)).size).toBe(all.length);
    for (const t of all) expect([1, 2, 3]).toContain(t!.formality);
  });

  it('has a precomputed text vector for every type (run scripts/buildTypeVectors.mjs after a change)', () => {
    // a type that a photo cannot show is picked by hand and has no vector
    const guessed = all.filter((t) => !t!.pickedByHand);
    for (const t of guessed) expect(vec[t!.id], `vector for ${t!.id}`).toBeTruthy();
    expect(Object.keys(vec).length).toBe(guessed.length);
  });

  it('looks types up and gives their formality', () => {
    expect(findType('heels')?.label).toBe('Heels');
    expect(formalityOf('heels')).toBe(3);
    expect(formalityOf('sneakers')).toBe(1);
    expect(formalityOf(null)).toBeNull();
    expect(formalityOf('unknown')).toBeNull();
  });

  it('suggests season and occasion tags only where the type makes them clear', () => {
    expect(suggestedTags('puffer')).toEqual({ seasons: ['winter'], occasions: ['Casual'] });
    // A sweater is also worn in spring/autumn: more than one season is pre-selected.
    expect(suggestedTags('knit').seasons).toEqual(['winter', 'spring-fall']);
    expect(suggestedTags('jeans').seasons).toEqual(['all-season']);
    // A short-sleeve t-shirt is summer and spring/autumn; a long-sleeve top is spring/autumn.
    expect(suggestedTags('tshirt').seasons).toEqual(['summer', 'spring-fall']);
    expect(suggestedTags('longsleeve').seasons).toEqual(['spring-fall']);
    // No clear season (a shirt is worn all year): nothing is suggested, the user chooses.
    expect(suggestedTags('shirt').seasons).toEqual([]);
  });

  it('the suggested seasons make a sweater a warm top and a t-shirt or long-sleeve top a light one', () => {
    const asTop = (id: string) => ({ id: 1, name: id, category: 'top', seasons: suggestedTags(id).seasons });
    expect(isWarmTop(asTop('knit'))).toBe(true);
    expect(isWarmTop(asTop('hoodie'))).toBe(true);
    expect(isWarmTop(asTop('tshirt'))).toBe(false);
    expect(isWarmTop(asTop('longsleeve'))).toBe(false);
    expect(isWarmTop(asTop('shirt'))).toBe(false);
  });

  it('derives the occasions from the formality of the type unless the type lists its own', () => {
    expect(suggestedTags('tshirt').occasions).toEqual(['Casual']);
    expect(suggestedTags('flats').occasions).toEqual(['Casual', 'Work']);
    expect(suggestedTags('blazer').occasions).toEqual(['Formal', 'Out']);
    expect(suggestedTags('unknown')).toEqual({ seasons: [], occasions: [] });
  });

  it('sneakers go with most outfits but not with a formal one; loafers also go with the formal ones', () => {
    const sneakers = suggestedTags('sneakers').occasions;
    expect(sneakers).toEqual(expect.arrayContaining(['Casual', 'Work', 'Out', 'Sport']));
    expect(sneakers).not.toContain('Formal');
    expect(sneakers).not.toContain('Party');
    expect(suggestedTags('loafers').occasions).toEqual(expect.arrayContaining(['Casual', 'Work', 'Out', 'Formal']));
  });

  it('sweatpants are casual or sport; boots are winter only; summer shoes (slippers, sandals) are summer only', () => {
    expect(suggestedTags('sweatpants').occasions).toEqual(['Casual', 'Sport']);
    expect(suggestedTags('boots').seasons).toEqual(['winter']);
    expect(suggestedTags('slippers').seasons).toEqual(['summer']);
    expect(suggestedTags('slippers').occasions).toEqual(['Casual']);
    expect(suggestedTags('sandals').seasons).toEqual(['summer']);
  });

  it('only suggests tags the forms know', () => {
    for (const t of all) {
      const s = suggestedTags(t!.id);
      for (const season of s.seasons) expect(SEASON_TAGS as readonly string[]).toContain(season);
    }
  });

  it('gives no types for a category without a list', () => {
    expect(typesFor('accessory')).toEqual([]);
  });
});

describe('scoreTypes', () => {
  it('ranks the type whose vector the image vector equals first', () => {
    const scores = scoreTypes(vec['heels'], 'shoes');
    expect(scores[0].id).toBe('heels');
    expect(scores.reduce((a, s) => a + s.p, 0)).toBeCloseTo(1, 5);
  });

  it('only compares with the types of the given category', () => {
    const ids = scoreTypes(vec['jeans'], 'bottom').map((s) => s.id);
    expect(ids).toContain('jeans');
    expect(ids).not.toContain('heels');
  });

  it('returns nothing for a category without types', () => {
    expect(scoreTypes(vec['jeans'], 'accessory')).toEqual([]);
  });

  it('without a category it compares with every type and says which category the best one belongs to', () => {
    const all = scoreTypes(vec['heels']);
    expect(all.length).toBe(Object.keys(vec).length);
    expect(all[0].id).toBe('heels');
    expect(all[0].category).toBe('shoes');
    expect(scoreTypes(vec['leggings'])[0].category).toBe('bottom');
    expect(scoreTypes(vec['knit'])[0].category).toBe('top');
  });
});

describe('suggestForPiece (the same rules as the add form, for re-tagging old pieces)', () => {
  it('a confident guess moves the piece to the right category and fills type, seasons and occasions', () => {
    const s = suggestForPiece(vec['heels'], 'top');
    expect(s.category).toBe('shoes');
    expect(s.type).toBe('heels');
    expect(s.occasions).toEqual(['Formal', 'Out']);
  });

  it('keeps the current category when it is the right one', () => {
    const s = suggestForPiece(vec['jeans'], 'bottom');
    expect(s.category).toBe('bottom');
    expect(s.type).toBe('jeans');
    expect(s.seasons).toEqual(['all-season']);
  });

  it('suggests nothing for a category without types (old accessories)', () => {
    const s = suggestForPiece(vec['jeans'], 'accessory');
    expect(s.type).toBeNull();
    expect(s.seasons).toEqual([]);
    expect(s.occasions).toEqual([]);
  });
});

describe('decideType', () => {
  const s = (id: string, p: number) => ({ id, label: id, category: 'top', p });

  it('fills the type in by itself when the model is confident', () => {
    const d = decideType([s('a', 0.85), s('b', 0.1), s('c', 0.05)]);
    expect(d?.mode).toBe('auto');
    expect(d?.best.id).toBe('a');
  });

  it('asks the user when the model is not sure (two close guesses)', () => {
    const d = decideType([s('tshirt', 0.51), s('knit', 0.43), s('hoodie', 0.06)]);
    expect(d?.mode).toBe('ask');
    expect(d?.candidates.map((c) => c.id)).toEqual(['tshirt', 'knit']);
  });

  it('treats exactly the threshold as confident', () => {
    expect(decideType([s('a', CONFIDENT), s('b', 1 - CONFIDENT)])?.mode).toBe('auto');
  });

  it('gives null when there is nothing to decide', () => {
    expect(decideType([])).toBeNull();
  });
});

describe('flatPhotoUrl', () => {
  it('asks Cloudinary for a small white-background JPEG', () => {
    expect(flatPhotoUrl('https://res.cloudinary.com/x/image/upload/v1/outfix/a.png')).toBe(
      'https://res.cloudinary.com/x/image/upload/b_white,w_448,f_jpg/v1/outfix/a.png'
    );
  });

  it('leaves other addresses (a local preview) alone', () => {
    expect(flatPhotoUrl('blob:http://localhost/abc')).toBe('blob:http://localhost/abc');
  });
});
