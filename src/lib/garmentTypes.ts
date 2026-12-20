/**
 * Garment types per category, used to suggest a type from the photo (zero-shot, FashionCLIP).
 *
 * - `prompt`: the text the photo is compared with ("a photo of a ..."). Several short texts are averaged into one
 *   vector: one long "such as a, b or c" text did not work (denim skirts were taken for jeans, 2026-12-19).
 * - `formality`: 1 = casual, 2 = smart (neat, not formal), 3 = formal. A starting hypothesis, to be checked
 *   with the user test. The occasion tags that are suggested come from it (see suggestedTags).
 * - `seasons`: only where the type makes it clear (a puffer jacket is winter; a t-shirt is worn all year, so
 *   it has none). A piece that is also worn in spring/autumn (sweater) lists more than one season.
 *   Also a starting hypothesis.
 *
 * The lists are short on purpose (5-6 per category). Adding a type = adding one row.
 */
import type { Category } from './types';

export type Formality = 1 | 2 | 3;

export interface GarmentType {
  id: string;
  label: string;
  /** A few words for a type that is easily mixed up with another; shown under its name in the forms. */
  hint?: string;
  prompt: string | string[];
  /** A photo cannot show this type (a skort looks like a skirt): never guessed, so it has no text vector. */
  pickedByHand?: boolean;
  formality: Formality;
  seasons?: string[];
  /** Occasion tags that fit the type, when the formality alone is too coarse (sneakers, loafers). */
  occasions?: string[];
}

export const GARMENT_TYPES: Partial<Record<Category, GarmentType[]>> = {
  top: [
    // Short sleeve: a light top, so in spring it gets a jacket (see isWarmTop in recommender.ts).
    { id: 'tshirt', label: 'T-shirt', prompt: 'a short-sleeve t-shirt', formality: 1, seasons: ['summer', 'spring-fall'] },
    // Long sleeve is not a winter piece: it stays "light" and gets a jacket in the cool range.
    { id: 'longsleeve', label: 'Long-sleeve top', prompt: 'a long-sleeve top', formality: 1, seasons: ['spring-fall'] },
    { id: 'dressy-top', label: 'Satin / lace / corset top', hint: 'a top for going out', prompt: ['a corset top', 'a strapless bustier top', 'a lace top', 'a satin camisole top'], formality: 2 },
    { id: 'shirt', label: 'Button-up shirt', hint: 'buttons all the way down', prompt: 'a button-up shirt or blouse', formality: 2 },
    // dressier than a basic top, fine every day and in the evening; the photo model rarely recognises it, so the user picks it
    { id: 'blouse', label: 'Blouse', hint: 'no buttons, dressier than a basic top: puff sleeves, ruffles, off-shoulder', prompt: ['a blouse with puff sleeves', 'a ruffled blouse', 'an off-shoulder top'], formality: 2, seasons: ['spring-fall'] },
    // 2026-12-19: a woven sleeveless top is neat enough for a blazer, a tank is not; a polo sits between a T-shirt and a shirt.
    { id: 'sleeveless-blouse', label: 'Sleeveless blouse', hint: 'light fabric, no sleeves', prompt: 'a sleeveless blouse', formality: 2, seasons: ['summer', 'spring-fall'] },
    { id: 'polo', label: 'Polo shirt', hint: 'collar, two or three buttons', prompt: 'a polo shirt with a collar', formality: 2, seasons: ['summer', 'spring-fall'] },
    { id: 'knit', label: 'Sweater / knit', prompt: 'a knitted sweater', formality: 2, seasons: ['winter', 'spring-fall'] },
    { id: 'hoodie', label: 'Hoodie', hint: 'with a hood', prompt: 'a hoodie with a hood', formality: 1, seasons: ['winter', 'spring-fall'] },
    { id: 'sweatshirt', label: 'Sweatshirt', hint: 'no hood', prompt: 'a crewneck sweatshirt without a hood', formality: 1, seasons: ['winter', 'spring-fall'] },
    // halter tops: part of the tank from 2026-12-15, a type of their own since 2026-12-19 (Night out likes them, not a tank)
    { id: 'halter', label: 'Halter top', hint: 'ties or closes behind the neck', prompt: 'a halter neck top', formality: 1, seasons: ['summer'] },
    { id: 'tank', label: 'Tank / crop top', hint: 'plain cotton, no sleeves', prompt: ['a tank top', 'a crop top', 'a cotton tank top'], formality: 1, seasons: ['summer'] }
  ],
  bottom: [
    { id: 'jeans', label: 'Jeans', hint: 'denim, any colour', prompt: 'a pair of jeans', formality: 1, seasons: ['all-season'] },
    // Two kinds of fabric trousers, because "trousers" alone could be a suit trouser or a chino:
    // tailored = formal (pressed crease, suit fabric); casual = chino, linen, everyday fabric trousers.
    { id: 'trousers', label: 'Suit trousers', hint: 'pressed, like the bottom of a suit', prompt: 'a pair of formal tailored suit trousers with a pressed crease', formality: 3, seasons: ['all-season'] },
    { id: 'casual-trousers', label: 'Casual trousers', hint: 'any other fabric: chino, linen, printed', prompt: 'a pair of casual chino or linen trousers', formality: 2, seasons: ['all-season'] },
    // 2026-12-15: cargo trousers were taken for tailored trousers and came up in Formal
    { id: 'cargo', label: 'Cargo trousers', hint: 'big pockets on the legs', prompt: 'a pair of loose cargo trousers with large side pockets', formality: 1, seasons: ['all-season'] },
    { id: 'sweatpants', label: 'Sweatpants / joggers', hint: 'soft, elastic waist', prompt: 'a pair of sweatpants or joggers', formality: 1, occasions: ['Casual', 'Sport'] },
    { id: 'shorts', label: 'Sport / fabric shorts', hint: 'every pair that is not denim', prompt: 'a pair of shorts', formality: 1, seasons: ['summer'] },
    { id: 'denim-shorts', label: 'Denim shorts (jorts)', hint: 'any denim, short or long', prompt: ['a pair of denim shorts', 'a pair of shorts'], formality: 1, seasons: ['summer'] },
    { id: 'skirt', label: 'Skirt (casual)', hint: 'denim, pleated, everyday', prompt: ['a denim skirt', 'a jean skirt', 'a denim mini skirt', 'a mini skirt'], formality: 1 },
    // looks like a skirt in a photo, so the user picks it
    { id: 'skort', label: 'Skort', hint: 'a skirt with shorts underneath', prompt: 'a skort', pickedByHand: true, formality: 1, seasons: ['summer', 'spring-fall'] },
    { id: 'party-skirt', label: 'Party skirt (satin, sequin)', hint: 'shiny fabric', prompt: ['a sequin skirt', 'a satin skirt', 'a metallic skirt'], formality: 2 },
    { id: 'tailored-skirt', label: 'Pencil / office skirt', hint: 'straight, to the knee', prompt: 'a formal tailored pencil skirt', formality: 3 },
    { id: 'leggings', label: 'Leggings', prompt: 'a pair of skin-tight stretchy leggings', formality: 1 }
  ],
  dress: [
    { id: 'casual-dress', label: 'Casual dress', hint: 'for the day', prompt: 'a casual everyday dress', formality: 1 },
    { id: 'smart-dress', label: 'Smart dress', hint: 'neat, for work or dinner', prompt: 'a neat midi dress for work', formality: 2 },
    { id: 'evening-dress', label: 'Evening dress', hint: 'a gown for a gala', prompt: 'an elegant evening dress', formality: 3 }
  ],
  outerwear: [
    { id: 'blazer', label: 'Blazer', hint: 'like the top of a suit', prompt: 'a blazer', formality: 3 },
    { id: 'coat', label: 'Long coat', prompt: 'a long wool coat', formality: 2, seasons: ['winter', 'spring-fall'] },
    { id: 'puffer', label: 'Puffer jacket', prompt: 'a puffer jacket', formality: 1, seasons: ['winter'] },
    { id: 'denim-jacket', label: 'Denim jacket', prompt: 'a denim jacket', formality: 1, seasons: ['spring-fall'] },
    { id: 'leather-jacket', label: 'Leather jacket', prompt: 'a leather jacket', formality: 1, seasons: ['spring-fall'] },
    { id: 'cardigan', label: 'Cardigan', prompt: 'a cardigan', formality: 2, seasons: ['spring-fall', 'winter'] },
    // Spring and autumn layers: a light coat for neater looks, a light jacket (bomber, windbreaker, track jacket) for casual ones.
    { id: 'trench', label: 'Trench / light coat', prompt: 'a trench coat', formality: 2, seasons: ['spring-fall'] },
    { id: 'light-jacket', label: 'Light jacket', hint: 'bomber, windbreaker', prompt: 'a light bomber or windbreaker jacket', formality: 1, seasons: ['spring-fall'] },
    { id: 'raincoat', label: 'Raincoat', prompt: 'a hooded waterproof raincoat', formality: 1, seasons: ['spring-fall'] }
  ],
  shoes: [
    // Goes with most outfits, only not with a formal one.
    { id: 'sneakers', label: 'Sneakers', prompt: 'a pair of sneakers', formality: 1, seasons: ['all-season'], occasions: ['Casual', 'Work', 'Out', 'Sport'] },
    { id: 'heels', label: 'Heels', prompt: 'a pair of high heels', formality: 3 },
    { id: 'flats', label: 'Flats / ballet flats', prompt: 'a pair of ballet flats', formality: 2 },
    // Neat enough for the formal outfits too.
    { id: 'loafers', label: 'Loafers', prompt: 'a pair of loafers', formality: 2, occasions: ['Casual', 'Work', 'Out', 'Formal'] },
    // Winter only: in the cold it is suggested, in warm weather it is filtered out.
    { id: 'boots', label: 'Boots', prompt: 'a pair of boots', formality: 2, seasons: ['winter'] },
    { id: 'sandals', label: 'Sandals', prompt: 'a pair of sandals', formality: 1, seasons: ['summer'] },
    { id: 'slippers', label: 'Slippers / flip-flops', prompt: 'a pair of flip-flops or slippers', formality: 1, seasons: ['summer'], occasions: ['Casual'] }
  ]
};

export function typesFor(category: string): GarmentType[] {
  return GARMENT_TYPES[category as Category] ?? [];
}

export function findType(id: string | null | undefined): GarmentType | null {
  if (!id) return null;
  for (const list of Object.values(GARMENT_TYPES)) {
    const hit = list?.find((t) => t.id === id);
    if (hit) return hit;
  }
  return null;
}

/** Formality (1 casual .. 3 formal) of a saved type; null when the piece has no type. */
export function formalityOf(typeId: string | null | undefined): Formality | null {
  return findType(typeId)?.formality ?? null;
}

/** Occasion tags that go with each formality: the form pre-selects them, the user can change them. */
const OCCASIONS_BY_FORMALITY: Record<Formality, string[]> = {
  1: ['Casual'],
  2: ['Casual', 'Work'],
  3: ['Formal', 'Out']
};

/**
 * Season and occasion tags to pre-select for a type. Seasons only where the type makes them clear
 * (empty otherwise); occasions are the type's own list, or come from its formality. Nothing for an unknown type.
 */
export function suggestedTags(typeId: string | null | undefined): { seasons: string[]; occasions: string[] } {
  const t = findType(typeId);
  if (!t) return { seasons: [], occasions: [] };
  return { seasons: [...(t.seasons ?? [])], occasions: [...(t.occasions ?? OCCASIONS_BY_FORMALITY[t.formality])] };
}
