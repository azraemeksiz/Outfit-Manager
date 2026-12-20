import { describe, expect, it } from 'vitest';
import { GARMENT_TYPES } from './garmentTypes';
import { LOOKS, getLook } from './looks';
import type { LookId } from './looks';
import { autoName } from './autoName';
import { typesClash } from './pairRules';
import type { Item } from './types';

/**
 * Every garment type has a decided place in every look (user report 2026-12-19: a corset came up in Streetwear,
 * because a new type is allowed everywhere until a look says no). A new type fails here until it is placed.
 */
const ALL = Object.values(GARMENT_TYPES).flatMap((l) => l ?? []).map((t) => t.id);
/** Types a look neither likes nor excludes nor puts at the back, on purpose. */
const NEUTRAL: Record<LookId, string[]> = {
  everyday: ['shirt', 'sleeveless-blouse', 'hoodie', 'sweatshirt', 'halter', 'tank', 'cargo', 'sweatpants', 'shorts', 'denim-shorts', 'skirt', 'skort', 'leggings', 'smart-dress', 'leather-jacket', 'trench', 'raincoat', 'heels', 'flats', 'loafers', 'boots', 'sandals', 'slippers'],
  formal: ['casual-trousers', 'boots'],
  out: ['longsleeve', 'tank', 'skort', 'tailored-skirt', 'casual-dress', 'trench', 'flats', 'loafers', 'sandals'],
  sport: ['longsleeve', 'raincoat'],
  // the party skirt only comes with a loose T-shirt (lookPairs.test.ts)
  streetwear: ['longsleeve', 'raincoat', 'boots', 'party-skirt'],
  // colour and print decide, so every type that is not excluded
  maximalist: ALL.filter((t) => !['evening-dress', 'slippers', 'leggings', 'sweatpants'].includes(t))
};
const item = (type: string) => ({ id: 1, name: type, category: 'top', type }) as Item;

describe('every type has its place in every look', () => {
  it.each(LOOKS.map((l) => l.id))('%s', (id) => {
    const l = getLook(id);
    const placed = [l.exclude, l.favored, l.favoredWhenLoose, l.favoredWhenDark, l.jackets, l.coats, l.pushedBack, l.coatsPushedBack, l.pushedBackUnlessLoose, l.pushedBackUnlessDark].flatMap((x) => x ?? []);
    expect(ALL.filter((t) => !placed.includes(t)).sort()).toEqual([...NEUTRAL[id]].sort());
  });
  it('Streetwear has no dressy or delicate pieces', () => {
    for (const t of ['dressy-top', 'sleeveless-blouse', 'halter', 'casual-dress', 'trench', 'slippers']) expect(getLook('streetwear').exclude, t).toContain(t);
  });
  it('dressy pieces never meet sweatpants, leggings or a hoodie, whatever the look', () => {
    for (const [a, b] of [['dressy-top', 'sweatpants'], ['dressy-top', 'leggings'], ['halter', 'sweatpants'], ['party-skirt', 'hoodie'], ['party-skirt', 'sweatshirt']])
      expect(typesClash([item(a), item(b)], 'maximalist'), `${a} + ${b}`).toBe(true);
  });
  it('a halter or satin top never meets cargo trousers; a plain tank or T-shirt does', () => {
    for (const t of ['halter', 'dressy-top']) for (const l of LOOKS) expect(typesClash([item(t), item('cargo')], l.id), `${t} ${l.id}`).toBe(true);
    for (const t of ['tank', 'tshirt']) expect(typesClash([item(t), item('cargo')], 'everyday'), t).toBe(false);
  });
  it('a name made from the type stays short', () => {
    for (const t of Object.values(GARMENT_TYPES).flatMap((l) => l ?? [])) expect(autoName('#111111', t.label, 'top'), t.label).not.toMatch(/[(/]/);
  });
});
