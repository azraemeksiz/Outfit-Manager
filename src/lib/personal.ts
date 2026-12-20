import { classifyColor, itemColors } from './colorHarmony';
import { GARMENT_TYPES } from './garmentTypes';
import { labOf } from './colorLab';
import { colourName } from './lookColors';
import { LOOKS, getLook } from './looks';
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
/**
 * Why the user does not like an outfit (asked with one tap, can be skipped). Only that is learned:
 * colours -> the colours; style -> the types, fit and print in this look; weather -> nothing (it may be fine another day);
 * piece -> that piece with the rest of this outfit is never suggested again. No reason (or an old row) counts as colours.
 */
export type DislikeReason = 'colours' | 'style' | 'weather' | 'piece';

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
  /** How much it counts, 1 unless given (a calendar plan whose day passed counts less, see calendarTaste.ts). Never saved. */
  weight?: number;
  /** When the tap was saved (ISO); missing for rows saved before dates were read: they count as new. */
  created_at?: string | null;
  /** Why a dislike was given; null when skipped (and in rows saved before reasons existed). */
  reason?: DislikeReason | null;
  /** The piece the user does not like with this outfit (reason "piece"). */
  piece_id?: number | null;
  /** With reason "colours": the shades the user picked (hex, see outfitColours); missing or null means all of them. */
  colours?: string[] | null;
  /** With reason "weather": would the user be cold or too warm in it (K4). */
  feel?: 'cold' | 'warm' | null;
  /** The temperature the outfit was suggested for (°C), when known. */
  temperature?: number | null;
}

export interface ShadeTaste {
  key: string;
  /** One shade, or two that do not go together. */
  hexes: string[];
  /** -1 .. 1, as for the other features. */
  value: number;
}

export interface Taste {
  /** Learned preference of each feature, -1 (disliked) .. 1 (liked). */
  features: Map<string, number>;
  /** Shades the user picked as wrong, alone or two together, matched by how alike colours look (see shadeMatch). */
  shades: ShadeTaste[];
  /** Outfits the user does not want to see for now: `<look>|<outfit key>`, or `*|<outfit key>` for every look. */
  hidden: Set<string>;
  /** A piece the user does not want with a given rest of an outfit (see avoidKey). */
  avoid: Set<string>;
}

/** The most points the learned taste can add to or take from an outfit. */
export const MAX_PERSONAL_POINTS = 10;
/** The most a liked outfit can gain (a disliked one can still lose MAX_PERSONAL_POINTS). */
export const MAX_LIKED_POINTS = 5;
/** A dislike says more than a wear: people wear what is clean, they only reject on purpose. */
const SIGNAL_WEIGHT: Record<FeedbackSignal, number> = { worn: 1, dislike: 1.5 };
/** A dislike that names the colours says even more: one answer is enough to show up in Settings. */
const NAMED_COLOUR_WEIGHT = 2;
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

/**
 * The colour name used for learning: the plain name (lookColors.colourName) split by lightness, so that a taste
 * for red says nothing about burgundy (user request 2026-12-14). The colour score itself does not use names.
 */
export function learnedColor(hex: string): string | null {
  const base = colourName(hex);
  const c = base ? classifyColor(hex) : null;
  if (!base || !c) return base;
  const { l } = c;
  switch (base) {
    case 'red':
      return l < 35 ? 'burgundy' : 'red';
    case 'pink':
      return l >= 78 ? 'light pink' : 'pink';
    case 'blue':
      return l >= 65 ? 'light blue' : 'blue';
    case 'green':
      return l < 28 ? 'dark green' : l >= 70 ? 'mint' : 'green';
    case 'yellow':
      return l < 45 ? 'mustard' : 'yellow';
    case 'orange':
      return l < 42 ? 'rust' : 'orange';
    case 'purple':
      return l >= 65 ? 'lilac' : 'purple';
    default:
      return base;
  }
}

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

/** Colour distance (CIELAB) up to which two shades count as the same, and from which they have nothing in common. */
const SAME_SHADE = 12;
const OTHER_SHADE = 32;

/** 0..1: how alike two colours look. Red and burgundy do not match, two brick reds do. */
export function shadeLikeness(a: string, b: string): number {
  const x = labOf(a);
  const y = labOf(b);
  if (!x || !y) return 0;
  const d = Math.hypot(x.L - y.L, x.a - y.a, x.b - y.b);
  return Math.min(1, Math.max(0, (OTHER_SHADE - d) / (OTHER_SHADE - SAME_SHADE)));
}

/** The colour family 'denim' in words: pieces of any fabric can have this blue. */
const MEDIUM_BLUE = 'medium blue';

/** A colour name with its shade, for the user to read: "bright red", "soft red", "dark olive". */
export function shadeName(hex: string): string {
  const base = learnedColor(hex);
  const lab = labOf(hex);
  if (!base || !lab) return 'colour';
  if (base === 'denim') return MEDIUM_BLUE;
  // blue-purple and pink-purple are two different buttons, so they need two names
  if (base === 'purple' && (classifyColor(hex)?.h ?? 300) < 275) return lab.L < 32 ? 'dark violet' : lab.C >= 65 ? 'bright violet' : 'violet';
  // these names already say how light or dark the colour is
  if (['black', 'white', 'navy', 'burgundy', 'mint', 'mustard', 'rust', 'lilac'].includes(base) || /^(light|dark) /.test(base)) return base;
  if (lab.L >= 75) return `light ${base}`;
  if (lab.L < 32) return `dark ${base}`;
  if (['grey', 'beige', 'brown', 'olive'].includes(base)) return base;
  return lab.C >= 65 ? `bright ${base}` : lab.C < 35 ? `soft ${base}` : base;
}

/** At most this many colours are offered in the question "Which colours?". */
const MAX_COLOURS_ASKED = 8;

/** The colours the user can pick in an outfit: every colour of every piece, prints included, shoes left out; alike shades once. */
export function outfitColours(items: FeedbackPiece[]): { name: string; hex: string }[] {
  const perPiece = mainPieces(items).map((i) => itemColors({ ...i, name: '' } as Item));
  // the main colour of each piece first, then the other colours of the prints
  const hexes = [...perPiece.map((c) => c[0]), ...perPiece.flatMap((c) => c.slice(1))].filter((h): h is string => !!h && !!labOf(h));
  const out: string[] = [];
  for (const hex of hexes) if (!out.some((o) => shadeLikeness(o, hex) === 1)) out.push(hex);
  return out.slice(0, MAX_COLOURS_ASKED).map((hex) => ({ hex, name: shadeName(hex) }));
}

/** 0..1: how much an outfit shows these shades; two shades must both be there. */
function shadeMatch(hexes: string[], items: FeedbackPiece[]): number {
  const own = mainPieces(items).flatMap((i) => itemColors({ ...i, name: '' } as Item));
  return own.length ? Math.min(...hexes.map((h) => Math.max(...own.map((o) => shadeLikeness(h, o))))) : 0;
}

/** Two lists of shades say the same: each shade has a close one in the other list. */
const sameShades = (a: string[], b: string[]) =>
  a.length === b.length && a.every((x) => b.some((y) => shadeLikeness(x, y) >= 0.5)) && b.every((y) => a.some((x) => shadeLikeness(x, y) >= 0.5));

const shadesOfKey = (key: string) => (key.startsWith('shade:') ? key.slice('shade:'.length).split('+') : null);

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

/** "This piece, not with this outfit": the piece and the top and bottom (or dress) it was shown with. */
export function avoidKey(pieceId: number, items: { id: number; category: string }[]): string {
  const rest = items.filter((i) => i.id !== pieceId);
  const core = outfitKey(rest);
  // A dress has no top or bottom next to it: then the rest is its shoes and coat, so the dress is not avoided everywhere.
  if (core) return `${pieceId}@${core}`;
  return `${pieceId}@with:${rest.map((i) => i.id).sort((a, b) => a - b).join('-')}`;
}

/** A dislike hides an outfit (or avoids a piece with it) for this many days; then it may come back. */
export const HIDE_DAYS = 30;

/** True when the user does not want to see this outfit in this look for now (see buildTaste). */
export function isHidden(items: { id: number; category: string }[], look: string | null | undefined, taste: Taste | undefined): boolean {
  if (!taste?.hidden.size) return false;
  const key = outfitKey(items);
  return taste.hidden.has(`*|${key}`) || (!!look && taste.hidden.has(`${look}|${key}`));
}

/** True when the outfit puts together a piece and an outfit the user said no to. */
export function isAvoided(items: { id: number; category: string }[], taste: Taste | undefined): boolean {
  if (!taste?.avoid.size) return false;
  return items.some((i) => taste.avoid.has(avoidKey(i.id, items)));
}

/** The row saved for one tap. */
export function feedbackEntry(
  signal: FeedbackSignal,
  items: Item[],
  look: LookId | null,
  why: { reason?: DislikeReason | null; pieceId?: number | null; feel?: 'cold' | 'warm' | null; temperature?: number | null; colours?: string[] | null } = {}
): FeedbackEntry {
  return {
    signal,
    look,
    ...(why.reason === 'weather' && why.feel ? { feel: why.feel } : {}),
    ...(typeof why.temperature === 'number' ? { temperature: why.temperature } : {}),
    ...(signal === 'dislike' && why.reason ? { reason: why.reason } : {}),
    ...(why.reason === 'colours' && why.colours?.length ? { colours: why.colours } : {}),
    ...(why.reason === 'piece' && why.pieceId != null ? { piece_id: why.pieceId } : {}),
    outfit_key: outfitKey(items),
    items: items.map(({ id, category, type, selected_color, colors, fit, is_patterned }) => ({ id, category, type, selected_color, colors, fit, is_patterned }))
  };
}

/** Feedback loses half of its weight every this many days, so a taste that changes is followed. */
export const TASTE_HALF_LIFE_DAYS = 60;

/** Weight of one entry by its age (times its own weight): 1 today, 0.5 after TASTE_HALF_LIFE_DAYS; an undated entry counts as new. */
function ageWeight(e: FeedbackEntry, now: number): number {
  const own = e.weight ?? 1;
  if (!e.created_at) return own;
  const days = (now - new Date(e.created_at).getTime()) / 86400000;
  return Number.isFinite(days) && days > 0 ? own * Math.pow(0.5, days / TASTE_HALF_LIFE_DAYS) : own;
}

/** What one answer says: a single shade, or every two of the picked ones. A name from an older row stands for the piece with it. */
function pickedShades(e: FeedbackEntry): string[][] {
  const own = mainPieces(e.items ?? []).flatMap((i) => itemColors({ ...i, name: '' } as Item));
  const hexes = (e.colours ?? []).map((c) => (c.startsWith('#') ? c : own.find((h) => learnedColor(h) === c))).filter((h): h is string => !!h).sort();
  return hexes.length < 2 ? hexes.map((h) => [h]) : hexes.flatMap((a, i) => hexes.slice(i + 1).map((b) => [a, b]));
}

/**
 * Preferences the user removed in Settings, with the moment of it (profiles.taste_edits): feedback from before that
 * no longer counts for this preference, so it can be learned again from newer choices.
 */
export type Forgotten = Record<string, string>;

const pieceKey = (id: number) => `piece:${id}`;
/** From this strength on a piece is a favourite (worn about three times lately). */
export const FAVOURITE_PIECE = 0.45;
/** The most points favourite pieces add to an outfit, in every look (all liking together stays under MAX_LIKED_POINTS). */
export const FAVOURITE_POINTS = 4;
export const isFavouritePiece = (id: number, taste: Taste | undefined) => (taste?.features.get(pieceKey(id)) ?? 0) >= FAVOURITE_PIECE;

/** Points for the favourite pieces of an outfit: each main piece or shoe the user keeps choosing adds its share. */
function favouritePoints(items: Item[], taste: Taste): number {
  if (!items.length) return 0;
  return (FAVOURITE_POINTS * items.filter((i) => isFavouritePiece(i.id, taste)).length) / items.length;
}

export function buildTaste(entries: FeedbackEntry[], now: number = Date.now(), forgotten: Forgotten = {}): Taste {
  // a row without a date was saved in this visit, so it is newer than any removal
  const counts = (e: FeedbackEntry, key: string) => !forgotten[key] || !e.created_at || Date.parse(e.created_at) > Date.parse(forgotten[key]);
  const liked = new Map<string, number>();
  const disliked = new Map<string, number>();
  const hidden = new Set<string>();
  const avoid = new Set<string>();
  // colour -> the different partner colours it was seen with, per signal
  // (the weight of a partner is the age weight of its newest feedback, so old single colours fade too)
  const partners: Record<FeedbackSignal, Map<string, Map<string, number>>> = { worn: new Map(), dislike: new Map() };
  // the shades the user picked, with the evidence against them
  const picked: { hexes: string[]; neg: number }[] = [];
  for (const e of entries) {
    const reason = e.signal === 'dislike' ? (e.reason ?? 'colours') : null;
    const recent = !e.created_at || now - new Date(e.created_at).getTime() <= HIDE_DAYS * 86400000;
    if (reason === 'piece') {
      if (e.piece_id != null && recent) avoid.add(avoidKey(e.piece_id, e.items ?? []));
      continue;
    }
    if (reason === 'weather') continue;
    // a style is wrong for one look; colours are the same in every look
    if (reason && recent) hidden.add(`${reason === 'style' && e.look ? e.look : '*'}|${e.outfit_key}`);
    const sums = e.signal === 'worn' ? liked : disliked;
    if (reason === 'colours' && e.colours?.length) {
      for (const hexes of pickedShades(e)) {
        const removed = Object.keys(forgotten).some((key) => sameShades(shadesOfKey(key) ?? [], hexes) && !counts(e, key));
        if (removed) continue;
        const known = picked.find((x) => sameShades(x.hexes, hexes));
        const neg = NAMED_COLOUR_WEIGHT * ageWeight(e, now);
        if (known) known.neg += neg;
        else picked.push({ hexes, neg });
      }
      continue;
    }
    const w = SIGNAL_WEIGHT[e.signal] * ageWeight(e, now);
    const features = featuresOf(e.items ?? [], knownLook(e.look), e.signal === 'worn' || reason === 'style');
    const learned = reason === 'style' ? features.filter((f) => !f.startsWith('colour:')) : features;
    for (const f of learned) if (counts(e, f)) sums.set(f, (sums.get(f) ?? 0) + w);
    // the pieces themselves, shoes included: what is worn again and again is a favourite, in every look
    if (e.signal === 'worn') for (const { id } of e.items ?? []) if (counts(e, pieceKey(id))) liked.set(pieceKey(id), (liked.get(pieceKey(id)) ?? 0) + w);
    if (reason === 'style') continue;
    const names = colourNames(e.items ?? []);
    for (const a of names) {
      if (!counts(e, `colour:${a}`)) continue;
      const seen = partners[e.signal].get(a) ?? new Map<string, number>();
      const age = ageWeight(e, now);
      for (const b of names) if (b !== a) seen.set(b, Math.max(seen.get(b) ?? 0, age));
      partners[e.signal].set(a, seen);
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
    const sum = (m: Map<string, number> | undefined) => [...(m?.values() ?? [])].reduce((a, b) => a + b, 0);
    const pos = sum(partners.worn.get(name));
    const neg = sum(partners.dislike.get(name)) * SIGNAL_WEIGHT.dislike;
    if (Math.max(partners.worn.get(name)?.size ?? 0, partners.dislike.get(name)?.size ?? 0) < PAIRS_FOR_A_COLOUR) continue;
    features.set(`colour:${name}`, (pos - neg) / (pos + neg + SHRINKAGE));
  }
  // wearing outfits with those shades speaks for them again
  const worn = entries.filter((e) => e.signal === 'worn');
  const shades = picked.map(({ hexes, neg }) => {
    const pos = worn.reduce((sum, e) => sum + SIGNAL_WEIGHT.worn * ageWeight(e, now) * shadeMatch(hexes, e.items ?? []), 0);
    return { key: `shade:${hexes.join('+')}`, hexes, value: (pos - neg) / (pos + neg + SHRINKAGE) };
  });
  return { features, shades, hidden, avoid };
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
  // The same for two colours that do not go together: the other colours of the outfit do not thin that out.
  const values = [...colours.map((f) => taste.features.get(f) ?? 0), ...taste.shades.map((s) => s.value * shadeMatch(s.hexes, items)).filter((v) => v !== 0)];
  const worstColour = Math.min(0, ...values);
  const colourPart = values.length ? Math.min(values.reduce((a, b) => a + b, 0) / values.length, worstColour < 0 ? worstColour : Infinity) : null;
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
  const favourites = favouritePoints(items, taste);
  if (!parts.length) return Math.round(favourites);
  const mean = parts.reduce((a, b) => a + b, 0) / parts.length;
  // favourites stay favoured, but a liked outfit gains at most MAX_LIKED_POINTS, so it cannot lead every day
  // (scaled, not cut off, so a stronger favourite still ranks above a weaker one)
  return Math.round(Math.min(MAX_LIKED_POINTS, mean * (mean > 0 ? MAX_LIKED_POINTS : MAX_PERSONAL_POINTS) + favourites)) + 0;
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
/** Feedback given in a look that no longer exists says nothing about the looks of today (its colours still count). */
const knownLook = (look: string | null | undefined) => (look && LOOKS.some((l) => l.id === look) ? look : null);

/** The sentence for one preference, or null for a key this version does not know (such as a removed look). */
function tasteText(key: string, liked: boolean): string | null {
  const [kind, a, b] = key.split(':');
  if (kind === 'colour' && a) return `You ${liked ? 'like' : 'do not like'} ${a.replace('denim', MEDIUM_BLUE).replace('+', ' with ')}`;
  if (!b || !knownLook(a)) return null;
  const look = `In ${lookLabel(a)}`;
  if (kind === 'type') return `${look} you ${liked ? 'often wear' : 'do not like'}: ${typeLabel(b)}`;
  const what = kind === 'fit' ? SHAPE_WORDS[b as SilhouetteType] : kind === 'print' ? PRINT_WORDS[b as PrintLevel] : null;
  if (!what) return null;
  return `${look} you ${!liked ? 'do not like' : kind === 'fit' ? 'prefer' : 'wear'} ${what}`;
}

/** Reads the saved removals; anything that is not a date is left out. */
export function parseForgotten(raw: unknown): Forgotten {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === 'string' && Number.isFinite(Date.parse(v))));
}

/** The list "What the app has learned" in plain words, strongest first; picked shades come with their colours to show. */
export function tasteRows(taste: Taste, limit = 12, pieceNames: Map<number, string> = new Map()): { key: string; text: string; hexes?: string[] }[] {
  const pieceText = (key: string, value: number) => {
    const name = key.startsWith('piece:') && value >= FAVOURITE_PIECE ? pieceNames.get(Number(key.slice('piece:'.length))) : undefined;
    return name ? `A favourite of yours: ${name}` : null;
  };
  const learned = [...taste.features.entries()].map(([key, value]) => ({ key, value, text: pieceText(key, value) ?? tasteText(key, value > 0), hexes: undefined as string[] | undefined }));
  const shades = taste.shades.map(({ key, value, hexes }) => ({ key, value, hexes, text: `You ${value > 0 ? 'like' : 'do not like'} ${hexes.map(shadeName).join(' with ')}` }));
  return [...learned, ...shades]
    .filter((r) => Math.abs(r.value) >= SHOWN_PREFERENCE && r.text !== null)
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
    .slice(0, limit)
    .map(({ key, text, hexes }) => ({ key, text: text!, ...(hexes ? { hexes } : {}) }));
}
