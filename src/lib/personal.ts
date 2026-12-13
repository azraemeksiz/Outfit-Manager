import { classifyColor, itemColors } from './colorHarmony';
import { colourName } from './lookColors';
import type { LookId } from './looks';
import type { Item } from './types';

/**
 * Learning a user's taste from what they do. "I wore this" counts for an outfit's colour pairs and garment types.
 * "I don't like this outfit" hides that outfit for good and counts against its colour pair only: disliking one
 * outfit does not mean disliking its garment types, the next outfit with them may be liked.
 * The rules stay the starting point: with no feedback nothing changes, and a preference is pulled towards neutral
 * until it has been seen a few times (shrinkage), so one tap cannot turn the suggestions around.
 */
export type FeedbackSignal = 'worn' | 'dislike';

export interface FeedbackPiece {
  id: number;
  category: string;
  type?: string | null;
  selected_color?: string | null;
  colors?: string[] | null;
}

export interface FeedbackEntry {
  id?: number;
  signal: FeedbackSignal;
  look: string | null;
  outfit_key: string;
  items: FeedbackPiece[];
}

export interface Taste {
  /** Learned preference of each feature, -1 (disliked) .. 1 (liked). */
  features: Map<string, number>;
  /** Outfits the user does not want to see again. */
  hidden: Set<string>;
}

/** The most points the learned taste can add to or take from an outfit. */
export const MAX_PERSONAL_POINTS = 10;
/** A dislike says more than a wear: people wear what is clean, they only reject on purpose. */
const SIGNAL_WEIGHT: Record<FeedbackSignal, number> = { worn: 1, dislike: 1.5 };
/** How much evidence counts as "a few times": a higher value makes the taste move more slowly. */
const SHRINKAGE = 3;

const mainPieces = <T extends { category: string }>(items: T[]) => items.filter((i) => i.category !== 'shoes');

/** One outfit = its top and bottom (or dress), whatever the shoes and the coat. */
export function outfitKey(items: { id: number; category: string }[]): string {
  return items
    .filter((i) => ['top', 'bottom', 'dress'].includes(i.category))
    .map((i) => i.id)
    .sort((a, b) => a - b)
    .join('-');
}

/** The colour name used for learning (see lookColors.colourName). */
export const learnedColor = colourName;

/** What an outfit says about taste: the pairs of colours it combines and, if wanted, its garment types in this look. */
function featuresOf(items: FeedbackPiece[], look: string | null, withTypes = true): string[] {
  const mains = mainPieces(items);
  const families = [
    ...new Set(
      mains
        .map((i) => itemColors({ ...i, name: '' } as Item)[0])
        .map((hex) => (hex ? learnedColor(hex) : null))
        .filter((f): f is NonNullable<typeof f> => f !== null)
    )
  ].sort();
  const pairs = families.flatMap((a, i) => families.slice(i + 1).map((b) => `colour:${a}+${b}`));
  const types = look && withTypes ? mains.filter((i) => i.type).map((i) => `type:${look}:${i.type}`) : [];
  return [...pairs, ...types];
}

/** The colour names of an outfit's main pieces (shoes left out), sorted and without repeats. */
function colourNames(items: FeedbackPiece[]): string[] {
  return [
    ...new Set(
      mainPieces(items)
        .map((i) => itemColors({ ...i, name: '' } as Item)[0])
        .map((hex) => (hex ? learnedColor(hex) : null))
        .filter((f): f is NonNullable<typeof f> => f !== null)
    )
  ].sort();
}

/** A colour on its own is learned only once it has shown up in this many different pairs with the same signal. */
export const PAIRS_FOR_A_COLOUR = 2;

/** The row saved for one tap. */
export function feedbackEntry(signal: FeedbackSignal, items: Item[], look: LookId | null): FeedbackEntry {
  return {
    signal,
    look,
    outfit_key: outfitKey(items),
    items: items.map(({ id, category, type, selected_color, colors }) => ({ id, category, type, selected_color, colors }))
  };
}

export function buildTaste(entries: FeedbackEntry[]): Taste {
  const liked = new Map<string, number>();
  const disliked = new Map<string, number>();
  const hidden = new Set<string>();
  // colour -> the different partner colours it was seen with, per signal
  const partners: Record<FeedbackSignal, Map<string, Set<string>>> = { worn: new Map(), dislike: new Map() };
  for (const e of entries) {
    if (e.signal === 'dislike') hidden.add(e.outfit_key);
    const counts = e.signal === 'worn' ? liked : disliked;
    for (const f of featuresOf(e.items ?? [], e.look, e.signal === 'worn')) counts.set(f, (counts.get(f) ?? 0) + SIGNAL_WEIGHT[e.signal]);
    const names = colourNames(e.items ?? []);
    for (const a of names) {
      const set = partners[e.signal].get(a) ?? new Set<string>();
      for (const b of names) if (b !== a) set.add(b);
      partners[e.signal].set(a, set);
    }
  }
  const features = new Map<string, number>();
  for (const f of new Set([...liked.keys(), ...disliked.keys()])) {
    const pos = liked.get(f) ?? 0;
    const neg = disliked.get(f) ?? 0;
    features.set(f, (pos - neg) / (pos + neg + SHRINKAGE));
  }
  // A colour on its own: only after it appeared in a few different pairs ("yellow with black, and yellow with white").
  for (const name of new Set([...partners.worn.keys(), ...partners.dislike.keys()])) {
    const pos = partners.worn.get(name)?.size ?? 0;
    const neg = (partners.dislike.get(name)?.size ?? 0) * SIGNAL_WEIGHT.dislike;
    if (Math.max(partners.worn.get(name)?.size ?? 0, partners.dislike.get(name)?.size ?? 0) < PAIRS_FOR_A_COLOUR) continue;
    features.set(`colour:${name}`, (pos - neg) / (pos + neg + SHRINKAGE));
  }
  return { features, hidden };
}

/**
 * Points the learned taste gives this outfit. Colours and garment types count equally, however many of each an
 * outfit has, and anything not learned yet counts as neutral.
 */
export function personalPoints(items: Item[], look: LookId | null | undefined, taste: Taste): number {
  const features = featuresOf(items, look ?? null);
  // a colour on its own only counts once it has been learned
  const singles = colourNames(items).map((n) => `colour:${n}`).filter((f) => taste.features.has(f));
  const average = (list: string[]) => list.reduce((sum, f) => sum + (taste.features.get(f) ?? 0), 0) / list.length;
  const colours = [...features.filter((f) => f.startsWith('colour:')), ...singles];
  // One colour the user does not like is enough to lower an outfit: liked colours next to it do not cancel it.
  const worstColour = Math.min(0, ...singles.map((f) => taste.features.get(f) ?? 0));
  const colourPart = colours.length ? (worstColour < 0 ? Math.min(average(colours), worstColour) : average(colours)) : null;
  const types = features.filter((f) => f.startsWith('type:'));
  const parts = [colourPart, types.length ? average(types) : null].filter((p): p is number => p !== null);
  if (!parts.length) return 0;
  const mean = parts.reduce((a, b) => a + b, 0) / parts.length;
  return Math.round(mean * MAX_PERSONAL_POINTS) + 0;
}
