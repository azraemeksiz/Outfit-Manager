import { describe, expect, it } from 'vitest';
import { FITS, fitError, isTagged, missingTags, needsFit, tagError, typeError } from './tags';

/**
 * Plan v4: the look decides by garment type, so the occasion tag is no longer asked for.
 * Required: at least one season (weather), a type, and a fit for clothes.
 */
describe('required tags: season (occasion no longer)', () => {
  it('an item with at least one season is tagged, with or without occasions', () => {
    expect(isTagged({ seasons: ['summer'] })).toBe(true);
    expect(isTagged({ seasons: ['summer'], occasions: [] })).toBe(true);
    expect(isTagged({ seasons: ['winter', 'spring-fall'], occasions: ['Casual', 'Party'] })).toBe(true);
  });

  it('missing, empty or null seasons are reported', () => {
    expect(missingTags({ seasons: [] })).toEqual(['seasons']);
    expect(missingTags({ seasons: null })).toEqual(['seasons']);
    expect(missingTags({})).toEqual(['seasons']);
    expect(isTagged({ seasons: [] })).toBe(false);
  });

  it('values that are not real seasons do not count', () => {
    expect(missingTags({ seasons: ['whatever'] })).toEqual(['seasons']);
  });

  it('older Turkish/English season spellings still count as a season', () => {
    expect(missingTags({ seasons: ['kis'] })).toEqual([]);
    expect(missingTags({ seasons: ['Summer'] })).toEqual([]);
  });

  it('tagError asks only for a season', () => {
    expect(tagError({ seasons: ['summer'] })).toBeNull();
    expect(tagError({ seasons: [], occasions: ['Sport'] })).toBe('Pick at least one season.');
  });
});

describe('required type', () => {
  it('every category with types needs one; old accessories do not', () => {
    expect(typeError('top', null)).toBe('Pick a type.');
    expect(typeError('top', 'not-a-type')).toBe('Pick a type.');
    expect(typeError('top', 'heels')).toBe('Pick a type.'); // a shoe type on a top
    expect(typeError('top', 'tshirt')).toBeNull();
    expect(typeError('shoes', 'heels')).toBeNull();
    expect(typeError('accessory', null)).toBeNull();
  });
});

describe('required fit (plan v4: the look needs it, e.g. Streetwear wants loose, Formal not very loose)', () => {
  it('top, bottom, dress and outerwear need a fit; shoes and old accessories do not', () => {
    for (const c of ['top', 'bottom', 'dress', 'outerwear']) expect(needsFit(c), c).toBe(true);
    for (const c of ['shoes', 'accessory']) expect(needsFit(c), c).toBe(false);
  });

  it('asks for a fit only where one is needed and only a known value counts', () => {
    expect(fitError('top', null)).toBe('Pick a fit (slim, regular or loose).');
    expect(fitError('top', 'baggy')).toBe('Pick a fit (slim, regular or loose).');
    for (const f of FITS) expect(fitError('bottom', f)).toBeNull();
    expect(fitError('shoes', null)).toBeNull();
  });
});
