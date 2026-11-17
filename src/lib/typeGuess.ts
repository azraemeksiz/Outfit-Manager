import { suggestedTags, typesFor } from './garmentTypes';
import vectors from './typeVectors.json';

/**
 * Suggests the type of a garment from the photo. The model (typeModel.ts) turns the photo into a vector;
 * here the vector is compared with the precomputed text vector of every type of the item's category.
 * Pure logic, no model needed, so it is testable.
 *
 * The suggestion is only a help: the user confirms or changes it. When the model is not sure
 * the user is asked, nothing is filled in.
 */

/** From this probability on the type is filled in by itself (about 91% right on 37 own pieces, see the thesis notes). */
export const CONFIDENT = 0.7;

const TEXT_VECTORS = vectors as Record<string, number[]>;

export interface TypeScore {
  id: string;
  label: string;
  category: string;
  p: number;
}

const CATEGORIES = ['top', 'bottom', 'dress', 'outerwear', 'shoes'];

export interface TypeDecision {
  /** auto: confident, filled in; ask: not sure, the user chooses among the candidates. */
  mode: 'auto' | 'ask';
  best: TypeScore;
  /** The two most likely types, most likely first. */
  candidates: TypeScore[];
}

const dot = (a: number[], b: number[]) => a.reduce((sum, x, i) => sum + x * b[i], 0);

/**
 * Probability of each type for a normalised image vector (CLIP: softmax of 100 x cosine).
 * With a category only its types compete; without one every type competes, so the best type also
 * tells the category (a black legging photo wins as "Leggings", category bottom, whatever the form says).
 */
export function scoreTypes(embedding: number[], category?: string): TypeScore[] {
  const types = (category ? [category] : CATEGORIES)
    .flatMap((c) => typesFor(c).map((t) => ({ ...t, category: c })))
    .filter((t) => TEXT_VECTORS[t.id]);
  if (!types.length) return [];
  const logits = types.map((t) => 100 * dot(embedding, TEXT_VECTORS[t.id]));
  const max = Math.max(...logits);
  const exp = logits.map((l) => Math.exp(l - max));
  const total = exp.reduce((a, b) => a + b, 0);
  return types
    .map((t, i) => ({ id: t.id, label: t.label, category: t.category, p: exp[i] / total }))
    .sort((a, b) => b.p - a.p);
}

export function decideType(scores: TypeScore[]): TypeDecision | null {
  if (!scores.length) return null;
  return {
    mode: scores[0].p >= CONFIDENT ? 'auto' : 'ask',
    best: scores[0],
    candidates: scores.slice(0, 2)
  };
}

export interface PieceSuggestion {
  /** The category to use: the guessed one when the model is sure, otherwise the current one. */
  category: string;
  /** Decision among the types of that category (null: the category has no types). */
  decision: TypeDecision | null;
  /** The type to pre-select (only when the model is sure). */
  type: string | null;
  seasons: string[];
  occasions: string[];
}

/** The same rules as the add form, in one place: category, type and tags suggested for a photo vector. */
export function suggestForPiece(embedding: number[], currentCategory: string): PieceSuggestion {
  // An old accessory keeps its category: there are no accessory types to guess.
  const typed = typesFor(currentCategory).length > 0;
  const overall = typed ? decideType(scoreTypes(embedding)) : null;
  const category = overall?.mode === 'auto' ? overall.best.category : currentCategory;
  const decision = decideType(scoreTypes(embedding, category));
  const type = decision?.mode === 'auto' ? decision.best.id : null;
  const tags = suggestedTags(type);
  return { category, decision, type, seasons: tags.seasons, occasions: tags.occasions };
}

/** Cloudinary cut-outs are transparent: the model gets a small JPEG on a white background. */
export function flatPhotoUrl(url: string): string {
  return url.includes('/upload/') ? url.replace('/upload/', '/upload/b_white,w_448,f_jpg/') : url;
}
