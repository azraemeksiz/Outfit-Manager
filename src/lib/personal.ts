import { classifyColor, itemColors } from './colorHarmony';
import { GARMENT_TYPES } from './garmentTypes';
import { colourName } from './lookColors';
import { getLook } from './looks';
import type { LookId } from './looks';
import { classifySilhouette } from './silhouette';
import type { SilhouetteType } from './silhouette';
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
  fit?: string | null;
  is_patterned?: boolean | null;
}

export interface FeedbackEntry {
  id?: number;
  signal: FeedbackSignal;
  look: string | null;
  outfit_key: string;
  items: FeedbackPiece[];
  /** When the tap was saved (ISO); missing for rows saved before dates were read: they count as new. */
  created_at?: string | null;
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

/** How busy the prints of an outfit's main pieces are: none, one printed piece, or more. */
type PrintLevel = 'plain' | 'one' | 'bold';
function printLevel(items: FeedbackPiece[]): PrintLevel {
  const printed = mainPieces(items).filter((i) => i.is_patterned).length;
  return printed === 0 ? 'plain' : printed === 1 ? 'one' : 'bold';
}

/** The shape of an outfit from the fit of its top and bottom (or dress); null when a fit is missing. */
function silhouetteOf(items: FeedbackPiece[]): SilhouetteType | null {
  const asItem = (p: FeedbackPiece | undefined) => (p ? ({ ...p, name: '' } as unknown as Item) : null);
  const dress = items.find((i) => i.category === 'dress');
  if (dress) return classifySilhouette(null, asItem(dress));
  return classifySilhouette(asItem(items.find((i) => i.category === 'top')), asItem(items.find((i) => i.category === 'bottom')));
}

/**
 * What an outfit says about taste: the pairs of colours it combines and, if wanted (a worn outfit), its garment
 * types, its fit and its print level in this look. A dislike only says something about the colours: the reason
 * may be anything else.
 */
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
  // Fit and print say something only about a whole outfit (a top and a bottom, or a dress).
  const whole = items.some((i) => i.category === 'dress') || (items.some((i) => i.category === 'top') && items.some((i) => i.category === 'bottom'));
  const shape = look && withTypes && whole ? silhouetteOf(items) : null;
  const fit = shape ? [`fit:${look}:${shape}`] : [];
  const print = look && withTypes && whole ? [`print:${look}:${printLevel(items)}`] : [];
  return [...pairs, ...types, ...fit, ...print];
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
    items: items.map(({ id, category, type, selected_color, colors, fit, is_patterned }) => ({ id, category, type, selected_color, colors, fit, is_patterned }))
  };
}

/** Feedback loses half of its weight every this many days, so a taste that changes is followed. */
export const TASTE_HALF_LIFE_DAYS = 60;

/** Weight of one entry by its age: 1 today, 0.5 after TASTE_HALF_LIFE_DAYS; an undated entry counts as new. */
function ageWeight(e: FeedbackEntry, now: number): number {
  if (!e.created_at) return 1;
  const days = (now - new Date(e.created_at).getTime()) / 86400000;
  return Number.isFinite(days) && days > 0 ? Math.pow(0.5, days / TASTE_HALF_LIFE_DAYS) : 1;
}

export function buildTaste(entries: FeedbackEntry[], now: number = Date.now()): Taste {
  const liked = new Map<string, number>();
  const disliked = new Map<string, number>();
  const hidden = new Set<string>();
  // colour -> the different partner colours it was seen with, per signal
  const partners: Record<FeedbackSignal, Map<string, Set<string>>> = { worn: new Map(), dislike: new Map() };
  for (const e of entries) {
    if (e.signal === 'dislike') hidden.add(e.outfit_key);
    const counts = e.signal === 'worn' ? liked : disliked;
    const w = SIGNAL_WEIGHT[e.signal] * ageWeight(e, now);
    for (const f of featuresOf(e.items ?? [], e.look, e.signal === 'worn')) counts.set(f, (counts.get(f) ?? 0) + w);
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
  // Fit and print count once something was learned about them in this look; then an unseen shape or level is neutral (0).
  const learnedIn = (kind: string) => !!look && [...taste.features.keys()].some((k) => k.startsWith(`${kind}:${look}:`));
  const valueOf = (kind: string) => {
    if (!learnedIn(kind)) return null;
    const f = features.find((x) => x.startsWith(`${kind}:`));
    return f ? (taste.features.get(f) ?? 0) : null;
  };
  // Two equal halves: the colours, and the style of the outfit (its types, fit and print level).
  const styleParts = [types.length ? average(types) : null, valueOf('fit'), valueOf('print')].filter((p): p is number => p !== null);
  const stylePart = styleParts.length ? styleParts.reduce((a, b) => a + b, 0) / styleParts.length : null;
  const parts = [colourPart, stylePart].filter((p): p is number => p !== null);
  if (!parts.length) return 0;
  const mean = parts.reduce((a, b) => a + b, 0) / parts.length;
  return Math.round(mean * MAX_PERSONAL_POINTS) + 0;
}

/** A learned preference is shown to the user from this strength on (about two recent wears). */
export const SHOWN_PREFERENCE = 0.35;
const SHAPE_WORDS: Record<SilhouetteType, string> = {
  oversized: 'loose on loose',
  relaxed: 'one loose piece',
  contrast: 'a loose piece with a slim one',
  regular: 'regular fits',
  fitted: 'slim fits'
};
const PRINT_WORDS: Record<PrintLevel, string> = { plain: 'plain outfits', one: 'one printed piece', bold: 'bold prints' };
const typeLabel = (id: string) =>
  (Object.values(GARMENT_TYPES).flatMap((l) => l ?? []).find((t) => t.id === id)?.label ?? id).toLowerCase();
const lookLabel = (id: string) => getLook(id as LookId).label;

/** What the app has learned so far, strongest first, in plain words (for the "What I have learned" list). */
export function describeTaste(taste: Taste, limit = 6): string[] {
  return [...taste.features.entries()]
    .filter(([, v]) => Math.abs(v) >= SHOWN_PREFERENCE)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, limit)
    .map(([key, v]) => {
      const [kind, a, b] = key.split(':');
      if (kind === 'colour') {
        const what = a.includes('+') ? a.replace('+', ' with ') : a;
        return v > 0 ? `You like ${what}` : `You do not like ${what}`;
      }
      if (kind === 'type') return `In ${lookLabel(a)} you often wear: ${typeLabel(b)}`;
      if (kind === 'fit') return `In ${lookLabel(a)} you prefer ${SHAPE_WORDS[b as SilhouetteType] ?? b}`;
      if (kind === 'print') return `In ${lookLabel(a)} you wear ${PRINT_WORDS[b as PrintLevel] ?? b}`;
      return key;
    });
}
