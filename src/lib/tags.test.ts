import { describe, expect, it } from 'vitest';
import { isTagged, missingTags, tagError } from './tags';

describe('required tags: season and occasion', () => {
  it('an item with at least one season and one occasion is tagged', () => {
    expect(isTagged({ seasons: ['summer'], occasions: ['Casual'] })).toBe(true);
    expect(isTagged({ seasons: ['winter', 'spring-fall'], occasions: ['Casual', 'Party'] })).toBe(true);
    expect(isTagged({ seasons: ['all-season'], occasions: ['Indoor'] })).toBe(true);
  });

  it('missing, empty or null tags are reported', () => {
    expect(missingTags({ seasons: [], occasions: ['Casual'] })).toEqual(['seasons']);
    expect(missingTags({ seasons: ['summer'], occasions: [] })).toEqual(['occasions']);
    expect(missingTags({ seasons: null, occasions: undefined })).toEqual(['seasons', 'occasions']);
    expect(missingTags({})).toEqual(['seasons', 'occasions']);
    expect(isTagged({ seasons: [], occasions: [] })).toBe(false);
  });

  it('values that are not real tags do not count', () => {
    expect(missingTags({ seasons: ['whatever'], occasions: ['Nonsense'] })).toEqual(['seasons', 'occasions']);
  });

  it('older Turkish/English season spellings still count as a season', () => {
    expect(missingTags({ seasons: ['kis'], occasions: ['Casual'] })).toEqual([]);
    expect(missingTags({ seasons: ['Summer'], occasions: ['Casual'] })).toEqual([]);
  });

  describe('tagError (message for the add/edit forms)', () => {
    it('is null when both are chosen', () => {
      expect(tagError({ seasons: ['summer'], occasions: ['Sport'] })).toBeNull();
    });

    it('asks for the missing one(s)', () => {
      expect(tagError({ seasons: [], occasions: ['Sport'] })).toBe('Pick at least one season.');
      expect(tagError({ seasons: ['summer'], occasions: [] })).toBe('Pick at least one occasion.');
      expect(tagError({ seasons: [], occasions: [] })).toBe('Pick at least one season and one occasion.');
    });
  });
});
