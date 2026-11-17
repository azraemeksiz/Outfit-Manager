import type { StyleId } from './styles';

/**
 * Plan v4 / S1: occasion and style are ONE choice, a "look". Each look is a row of this table:
 * - `occasion`: the item occasion tags it filters on ('' = no tag filter),
 * - `style`: the style knobs it scores with (colour, print, silhouette; null = scored without a style).
 * Item tags and the database do not change. Smart is folded into Work/School, Party into Going out.
 * There is no "Any": the page always has a look (Everyday by default).
 *
 * Decided for S1 (to be refined in S2/S3): Going out, Formal and Indoor keep no style of their own;
 * Streetwear, Minimal and Maximalist keep no occasion filter. Garment types do not count yet (S2).
 */
export type LookId =
  | 'everyday'
  | 'work'
  | 'out'
  | 'formal'
  | 'sport'
  | 'indoor'
  | 'streetwear'
  | 'minimal'
  | 'maximalist';

export interface Look {
  id: LookId;
  label: string;
  emoji: string;
  occasion: string;
  style: StyleId | null;
}

export const LOOKS: Look[] = [
  { id: 'everyday', label: 'Everyday', emoji: '☀️', occasion: 'Casual', style: 'everyday' },
  { id: 'work', label: 'Work/School', emoji: '👔', occasion: 'Work', style: 'smart' },
  { id: 'out', label: 'Going out', emoji: '✨', occasion: 'Out', style: null },
  { id: 'formal', label: 'Formal', emoji: '🎩', occasion: 'Formal', style: null },
  { id: 'sport', label: 'Sport', emoji: '👟', occasion: 'Sport', style: 'sporty' },
  { id: 'indoor', label: 'Indoor', emoji: '🏠', occasion: 'Indoor', style: null },
  { id: 'streetwear', label: 'Streetwear', emoji: '🧢', occasion: '', style: 'streetwear' },
  { id: 'minimal', label: 'Minimal', emoji: '🤍', occasion: '', style: 'minimal' },
  { id: 'maximalist', label: 'Maximalist', emoji: '🌈', occasion: '', style: 'maximalist' }
];

export const DEFAULT_LOOK: LookId = 'everyday';

export function getLook(id: LookId): Look {
  return LOOKS.find((l) => l.id === id) ?? LOOKS.find((l) => l.id === DEFAULT_LOOK)!;
}

/** What the recommender needs from a look: the occasion filter and the style. */
export function lookContext(id: LookId): { occasion: string; style: StyleId | null } {
  const { occasion, style } = getLook(id);
  return { occasion, style };
}
