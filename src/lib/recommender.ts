import { colorShares, scoreOutfitColorForPalette } from './colorStyle';
import { classifySilhouette } from './silhouette';
import { occasionClash } from './occasions';
import { patternLoad } from './patternLoad';
import { getStyle, paletteForStyle, patternScoreForStyle } from './styles';
import type { StyleId } from './styles';
import { excludedByLook, getLook, hasNeededPiece, isBoldEnough, isBoldPiece, isFavored, isJumbled, isPushedBack, lookContext as occasionLookContext, lookSilhouette, lookTypeScore } from './looks';
import type { Look, LookId, WeatherZone } from './looks';
import { hasTwoStatementPieces, hasVividSameHue, hasWashedOutPair, lookColorScore } from './lookColors';
import { typesClash } from './pairRules';
import { MAX_PERSONAL_POINTS, isAvoided, isFavouritePiece, isHidden, personalPoints } from './personal';
import type { Taste } from './personal';
import { hasWarmPair } from './colorHarmony';
import { SILHOUETTE_UNKNOWN_SCORE } from './silhouette';
import type { SilhouetteType } from './silhouette';
import type {
  CalendarEntry,
  CombinationStatus,
  Item,
  ScoreBreakdown,
  Suggestion,
  UserStyleProfile
} from './types';

/** Everything the algorithm needs from the outside world (page state). */
export interface RecommenderContext {
  occasion: string;
  temperature: number | null;
  coldThreshold: number;
  heatThreshold: number;
  /** Style picked for today; null/undefined = no style (neutral colour table). */
  style?: StyleId | null;
  /**
   * Look picked for today (plan v4): garment types filter and score it, item occasion tags are ignored.
   * Without a look the old occasion-tag path is used (kept for older callers and tests).
   */
  look?: LookId | null;
  /** What this user's feedback has taught so far; undefined = nothing learned. */
  taste?: Taste;
  /** Highest temperature (°C) where a light jacket is still added; defaults to coldThreshold + LIGHT_OUTERWEAR_BUFFER. */
  lightOuterwearMax?: number | null;
  /** Rain is likely in the coming hours (from the forecast): rainwear is preferred, a raincoat may come on a mild day. */
  rain?: boolean;
  userProfile: UserStyleProfile;
  wornHistory: CalendarEntry[];
  /** Piece id -> days since it was in the top 3 of a list (0 = today). The page keeps it on the device. */
  recentlyShown?: Record<number, number>;
  /** Current time in ms; injectable so tests are deterministic. */
  now?: number;
}

const DAY_MS = 86400000;
const nowOf = (ctx: RecommenderContext) => ctx.now ?? Date.now();

export function buildUserStyleProfile(history: CalendarEntry[]): UserStyleProfile {
  const allItems = history.flatMap((e) => e.outfits?.item_list || []);
  if (!allItems.length) return { patternAffinity: 0.5, colorAffinities: [] };
  const patternCount = allItems.filter((i) => i.is_patterned).length;
  const colorMap: Record<string, number> = {};
  for (const item of allItems) {
    if (item.selected_color) colorMap[item.selected_color] = (colorMap[item.selected_color] || 0) + 1;
  }
  const colorAffinities = Object.entries(colorMap)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5)
    .map(([color]) => color);
  return { patternAffinity: patternCount / allItems.length, colorAffinities };
}

type CanonicalSeason = 'summer' | 'winter' | 'spring-fall' | 'all-season';

const SEASON_ALIASES: Record<string, CanonicalSeason> = {
  summer: 'summer',
  yaz: 'summer',
  yazlik: 'summer',
  winter: 'winter',
  kis: 'winter',
  kislik: 'winter',
  'spring-fall': 'spring-fall',
  'spring/fall': 'spring-fall',
  spring: 'spring-fall',
  fall: 'spring-fall',
  autumn: 'spring-fall',
  ilkbahar: 'spring-fall',
  sonbahar: 'spring-fall',
  mevsimlik: 'spring-fall',
  'all-season': 'all-season',
  'all season': 'all-season',
  all: 'all-season',
  'tum sezon': 'all-season'
};

// Cached per seasons array (the same array is reused for every combination); the length guards in-place edits.
const seasonCache = new WeakMap<object, { length: number; value: CanonicalSeason[] }>();
const NO_SEASONS: CanonicalSeason[] = [];

/** Canonical season tags of a piece: case, accents and common Turkish/English variants are folded; unknown values are dropped. */
export function normalizeSeasons(item: Item): CanonicalSeason[] {
  const raw = item.seasons;
  if (!raw || raw.length === 0) return NO_SEASONS;
  const cached = seasonCache.get(raw);
  if (cached && cached.length === raw.length) return cached.value;
  const value = normalizeSeasonsUncached(item);
  seasonCache.set(raw, { length: raw.length, value });
  return value;
}

function normalizeSeasonsUncached(item: Item): CanonicalSeason[] {
  const out = new Set<CanonicalSeason>();
  for (const raw of item.seasons ?? []) {
    const key = String(raw)
      .trim()
      .toLowerCase()
      .replace(/ı/g, 'i')
      .replace(/ş/g, 's')
      .replace(/ü/g, 'u')
      .replace(/ö/g, 'o')
      .replace(/ç/g, 'c')
      .replace(/ğ/g, 'g');
    const canonical = SEASON_ALIASES[key];
    if (canonical) out.add(canonical);
  }
  return [...out];
}

/** Degrees above the cold threshold where a light jacket is still worth adding. */
export const LIGHT_OUTERWEAR_BUFFER = 5;

export type OuterwearMode = 'none' | 'light' | 'required';

/**
 * The single place that decides whether an outfit gets outerwear:
 * below the cold threshold -> required; from there up to the user's light jacket
 * limit (default: cold + LIGHT_OUTERWEAR_BUFFER, never past the heat threshold)
 * -> a light jacket; otherwise none.
 * An unknown temperature never gets outerwear.
 */
export function outerwearMode(ctx: RecommenderContext): OuterwearMode {
  if (ctx.temperature === null) return 'none';
  if (ctx.temperature < ctx.coldThreshold) return 'required';
  const lightLimit = Math.min(
    ctx.lightOuterwearMax ?? ctx.coldThreshold + LIGHT_OUTERWEAR_BUFFER,
    ctx.heatThreshold
  );
  return ctx.temperature <= lightLimit ? 'light' : 'none';
}

/** The day's zone for the look tables: below the coat threshold 'cold', in the light jacket range 'light'. */
export function weatherZone(ctx: RecommenderContext): WeatherZone {
  const mode = outerwearMode(ctx);
  return mode === 'required' ? 'cold' : mode === 'light' ? 'light' : null;
}

/** Garment types that keep the rain off; on a rainy day they come first among the jackets. */
export const RAINWEAR_TYPES = ['raincoat', 'trench'];
/** Points (side value) a rainwear piece gets on a rainy day: enough to win over any other jacket. */
const RAIN_SIDE_BONUS = 2;
/** Shoes that let the rain in. */
const OPEN_SHOE_TYPES = ['sandals', 'flats', 'slippers'];

function isRainDayRaincoat(item: Item, ctx: RecommenderContext): boolean {
  return (
    !!ctx.rain &&
    item.type === 'raincoat' &&
    ctx.temperature !== null &&
    ctx.temperature <= ctx.heatThreshold
  );
}

/** Garment types that keep you warm below the cold threshold; thin jackets belong to the light jacket zone above it. */
const WARM_COAT_TYPES = ['coat', 'puffer'];
/** Garment types nobody wears above the heat threshold, whatever season they are tagged with. */
const HOT_WEATHER_BANNED_TYPES = ['knit', 'hoodie', 'sweatshirt'];
/** From this many degrees under the heat threshold a sweater is still possible but scores lower (default: 21 C). */
export const WARM_TOP_FADE_DEGREES = 4;
/** Weather score of a sweater in that warm range. */
export const WARM_TOP_FADE_SCORE = 0.4;

const isHeavyTop = (item: Item) =>
  item.category === 'top' && (HOT_WEATHER_BANNED_TYPES.includes(item.type ?? '') || isWarmTop(item));

/** Below the cold threshold: a coat or puffer; an old piece without a type is judged by its season tag. */
function isWarmEnoughCoat(item: Item): boolean {
  if (item.type) return WARM_COAT_TYPES.includes(item.type);
  const seasons = normalizeSeasons(item);
  return seasons.length === 0 || seasons.includes('winter') || seasons.includes('all-season');
}

/**
 * Hard weather filter: removes pieces that are wrong for the temperature
 * (scoring never gets to see them). Untagged / all-season pieces pass, except a sweater or hoodie
 * above the heat threshold and a thin jacket below the cold threshold.
 */
export function fitsWeather(item: Item, ctx: RecommenderContext): boolean {
  return fitsWeatherAlone(item, ctx) || fitsUnderCoat(item, ctx);
}

/** A cold evening: the look lets this piece go under its long coat (see Look.underCoat). */
function fitsUnderCoat(item: Item, ctx: RecommenderContext): boolean {
  return !!ctx.look && !!item.type && outerwearMode(ctx) === 'required' && !!getLook(ctx.look).underCoat?.includes(item.type);
}

/**
 * Formal in the heat: the trousers or skirt of spring and winter are still worn, because shorts are no answer there.
 * They come last (see isLastResort); a winter-only pair stays out.
 */
const isFormalBottomInHeat = (item: Item, ctx: RecommenderContext) =>
  ctx.look === 'formal' && item.category === 'bottom' && normalizeSeasons(item).includes('spring-fall');

function fitsWeatherAlone(item: Item, ctx: RecommenderContext): boolean {
  if (item.category === 'outerwear') {
    const mode = outerwearMode(ctx);
    // No jacket weather: only a raincoat when rain is likely (not above the heat threshold).
    if (mode === 'none') return isRainDayRaincoat(item, ctx);
    // A raincoat is for rain only: on a dry day it is never suggested, even when it is the only jacket.
    if (item.type === 'raincoat' && !ctx.rain) return false;
    if (mode === 'required' && !isWarmEnoughCoat(item)) return false;
    // A long coat or a puffer is for the cold only: never over a T-shirt on a spring day.
    if (mode === 'light' && WARM_COAT_TYPES.includes(item.type ?? '')) return false;
    const seasons = normalizeSeasons(item);
    if (seasons.length === 0 || seasons.includes('all-season')) return true;
    // required (cold): anything warm enough; light (cool): a winter-only coat is too heavy.
    return mode === 'required'
      ? seasons.includes('winter') || seasons.includes('spring-fall')
      : seasons.includes('summer') || seasons.includes('spring-fall');
  }

  const hot = ctx.temperature !== null && ctx.temperature > ctx.heatThreshold;
  const cold = ctx.temperature !== null && ctx.temperature < ctx.coldThreshold;
  // Above the heat threshold: no sweater or hoodie, and nothing tagged for winter (unless also for summer or all year).
  if (hot && (isHeavyTop(item) || (isWinterPiece(item) && !isFormalBottomInHeat(item, ctx)))) return false;
  // Coat weather: nothing that leaves arms or legs bare.
  if (cold && leavesSkinBare(item)) return false;
  // A party top goes out in the cold only in a look made for it (Night out, under a coat).
  if (cold && item.type === 'dressy-top' && ctx.look && !getLook(ctx.look).underCoat?.includes(item.type) && !normalizeSeasons(item).includes('winter')) return false;
  // Light jacket weather: shorts only when the user tagged them for winter (worn with tights).
  if (outerwearMode(ctx) === 'light' && isShorts(item) && !normalizeSeasons(item).includes('winter')) return false;

  const seasons = normalizeSeasons(item);
  if (seasons.length === 0 || seasons.includes('all-season')) return true;
  const suitsWarm = seasons.includes('summer') || seasons.includes('spring-fall');
  const suitsCool = seasons.includes('winter') || seasons.includes('spring-fall');

  if (hot) return suitsWarm;
  if (cold) return suitsCool;
  return true;
}

const BARE_TYPES = ['tshirt', 'polo', 'tank', 'halter', 'sleeveless-blouse', 'skirt', 'skort', 'party-skirt', 'tailored-skirt', 'shorts', 'denim-shorts', 'flats', 'sandals', 'slippers'];
const BARE_LEG_TYPES = ['skirt', 'skort', 'party-skirt', 'tailored-skirt', 'shorts', 'denim-shorts'];
/** Shorts, denim shorts included. */
const isShorts = (item: Item) => item.type === 'shorts' || item.type === 'denim-shorts';

/** Bare legs on a cool day: a skirt, shorts or a dress. */
const showsLegs = (item: Item) => item.category === 'dress' || BARE_LEG_TYPES.includes(item.type ?? '');

/**
 * Short sleeves, a skirt, shorts, a dress or thin shoes (ballet flats, sandals, flip-flops), unless the user tagged
 * it for winter (a skirt worn with tights).
 */
function leavesSkinBare(item: Item): boolean {
  const bare = item.category === 'dress' || BARE_TYPES.includes(item.type ?? '');
  return bare && !normalizeSeasons(item).includes('winter');
}

/** Pieces that are only possible under a long coat: never with another coat, nor a bare top with bare legs. */
function coldClash(items: Item[], ctx: RecommenderContext): boolean {
  const under = items.filter((i) => fitsUnderCoat(i, ctx));
  if (!under.length) return false;
  if (under.some((i) => i.category === 'top') && items.some((i) => i.category === 'bottom' && showsLegs(i))) return true;
  const coats = getLook(ctx.look!).coats ?? [];
  return under.some((i) => !fitsWeatherAlone(i, ctx)) && items.some((i) => i.category === 'outerwear' && !!i.type && !coats.includes(i.type));
}
/** True when a piece that needs a layer has none: those pieces in the cold, and a halter top in light jacket weather. */
const lacksCoat = (items: Item[], ctx: RecommenderContext) =>
  !items.some((i) => i.category === 'outerwear') &&
  items.some(
    (i) =>
      (fitsUnderCoat(i, ctx) && !fitsWeatherAlone(i, ctx)) ||
      (i.type === 'halter' && outerwearMode(ctx) === 'light') ||
      // a satin or lace top may go under any coat, but not without one
      (i.type === 'dressy-top' && outerwearMode(ctx) === 'required' && !normalizeSeasons(i).includes('winter'))
  );

/** Light jacket weather, nothing warm on top and no jacket. */
const lacksJacket = (items: Item[], ctx: RecommenderContext) =>
  outerwearMode(ctx) === 'light' &&
  !items.some((i) => i.category === 'outerwear') &&
  items.some((i) => i.category === 'dress' || (i.category === 'top' && !isWarmTop(i)));

/** Why the weather leaves a piece out (for the empty-list message); null when it fits. */
function weatherRejection(item: Item, ctx: RecommenderContext): 'bare' | 'warm' | 'season' | null {
  if (fitsWeather(item, ctx)) return null;
  const t = ctx.temperature;
  if (t !== null && t > ctx.heatThreshold && (isHeavyTop(item) || isWinterPiece(item))) return 'warm';
  if (t !== null && t < ctx.coldThreshold && leavesSkinBare(item)) return 'bare';
  if (isShorts(item) && outerwearMode(ctx) === 'light') return 'bare';
  return 'season';
}

/** Tagged for winter, and neither for summer nor all year. */
function isWinterPiece(item: Item): boolean {
  const seasons = normalizeSeasons(item);
  return seasons.includes('winter') && !seasons.includes('summer') && !seasons.includes('all-season');
}

/**
 * A warm top (sweater, hoodie): a top tagged for winter. In the cool range where only a light jacket is added,
 * such a top needs none; a light top (t-shirt, untagged, all-season) does get one.
 * Below the cold threshold a coat is still required for every top.
 */
/** Tops warm enough to go without a light jacket; a shirt or T-shirt is not, whatever its season tag (a flannel). */
const WARM_TOP_TYPES = ['knit', 'hoodie', 'sweatshirt'];
export function isWarmTop(top: Item): boolean {
  if (top.type) return WARM_TOP_TYPES.includes(top.type);
  return isWinterPiece(top); // an old piece without a type: by its season tag
}

export function filterItems(allItems: Item[], ctx: RecommenderContext): Item[] {
  const look = ctx.look ? getLook(ctx.look) : null;
  return allItems.filter((item) => {
    if (look && excludedByLook(item, look)) return false;
    return fitsWeather(item, ctx);
  });
}

/** Fit preference used for the silhouette points: the look's, else the style's, else none (no fit criterion). */
function silhouetteTableFor(ctx: RecommenderContext): Record<SilhouetteType, number> | null {
  if (ctx.look) return lookSilhouette(ctx.look);
  return getStyle(ctx.style)?.silhouetteScores ?? null;
}

export function scoreWeatherNorm(item: Item, ctx: RecommenderContext): number {
  if (ctx.temperature === null) return 0.5;
  // Some still wear a sweater at 21-25 C, so it stays possible, but it should not lead the list.
  if (isHeavyTop(item) && ctx.temperature >= ctx.heatThreshold - WARM_TOP_FADE_DEGREES) return WARM_TOP_FADE_SCORE;
  const seasons = normalizeSeasons(item);
  if (seasons.length === 0 || seasons.includes('all-season')) return 0.7;
  const hot = ctx.temperature > ctx.heatThreshold;
  const cold = ctx.temperature < ctx.coldThreshold;
  const hasSummer = seasons.includes('summer');
  const hasWinter = seasons.includes('winter');
  const hasSpringFall = seasons.includes('spring-fall');
  if (hot) {
    if (hasSummer) return 1.0;
    if (hasSpringFall) return 0.6;
    if (hasWinter) return 0.0;
  }
  if (cold) {
    if (hasWinter) return 1.0;
    if (hasSpringFall) return 0.4;
    if (hasSummer) return 0.0;
  }
  // Mild weather (between the thresholds).
  if (hasSpringFall) return 1.0;
  if (hasSummer && hasWinter) return 0.7; // covers both ends, like all-season
  // A one-ended piece is penalised softly where it is far from its end, fading towards its end:
  // summer-only goes from MILD_FAR to MILD_NEAR as it warms up, winter-only the other way round.
  const span = ctx.heatThreshold - ctx.coldThreshold;
  const frac = span > 0 ? Math.min(Math.max((ctx.temperature - ctx.coldThreshold) / span, 0), 1) : 0.5;
  if (hasSummer) return MILD_FAR + (MILD_NEAR - MILD_FAR) * frac;
  if (hasWinter) return MILD_FAR + (MILD_NEAR - MILD_FAR) * (1 - frac);
  return 0.5;
}

/** Mild-weather score of a one-ended (summer-only / winter-only) piece at the far end of the range and at its own end. */
export const MILD_FAR = 0.35;
export const MILD_NEAR = 0.9;

export function scorePatternNorm(item1: Item | null, item2: Item | null, ctx: RecommenderContext): number {
  if (!item1 || !item2) return 0.75;
  if (item1.is_patterned && item2.is_patterned)
    return 0.3 + ctx.userProfile.patternAffinity * 0.4;
  if (item1.is_patterned || item2.is_patterned) return 1.0;
  return 0.65 + (1 - ctx.userProfile.patternAffinity) * 0.2;
}

type PairStatus = 'recent_repeat' | 'co_occurrence';
const historyIndexCache = new WeakMap<object, { now: number; length: number; map: Map<string, PairStatus> }>();

const pairKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

/**
 * Every pair of pieces worn together in the last six months, built once per history instead of
 * scanning the whole history for every top+bottom pair: 'recent_repeat' when worn together within
 * the last 7 days, otherwise 'co_occurrence'. Malformed dates are skipped.
 */
function historyIndex(ctx: RecommenderContext): Map<string, PairStatus> {
  const now = nowOf(ctx);
  const cached = historyIndexCache.get(ctx.wornHistory);
  if (cached && cached.now === now && cached.length === ctx.wornHistory.length) return cached.map;

  const sevenDaysAgo = now - 7 * DAY_MS;
  const sixMonthsAgo = now - 180 * DAY_MS;
  const map = new Map<string, PairStatus>();
  for (const entry of ctx.wornHistory) {
    const entryTime = new Date(entry.date + 'T12:00:00').getTime();
    if (Number.isNaN(entryTime) || entryTime < sixMonthsAgo) continue;
    const ids = [...new Set((entry.outfits?.item_list || []).map((i) => i.id))];
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const key = pairKey(ids[i], ids[j]);
        if (entryTime >= sevenDaysAgo) map.set(key, 'recent_repeat');
        else if (!map.has(key)) map.set(key, 'co_occurrence');
      }
    }
  }
  historyIndexCache.set(ctx.wornHistory, { now, length: ctx.wornHistory.length, map });
  return map;
}

export function checkCombinationHistory(
  topId: number,
  bottomId: number,
  ctx: RecommenderContext
): CombinationStatus {
  if (!ctx.wornHistory.length) return 'none';
  return historyIndex(ctx).get(pairKey(topId, bottomId)) ?? 'none';
}

/**
 * Freshness by days since a piece was last worn: [up to N days, score].
 * Long-unworn pieces are favoured; a piece worn recently is kept out for a few days
 * and is back in play after about a week. Values are starting points to be tuned.
 */
export const FRESHNESS_STEPS: [number, number][] = [
  [2, 0.0], // today, yesterday, the day before
  [6, 0.2],
  [13, 0.6], // about a week later: a favourite can return
  [29, 0.85]
];
/** Never worn: high but below long-unworn, so new pieces get tried without crowding out forgotten ones. */
export const FRESHNESS_NEVER_WORN = 0.8;
/** A favourite piece is back sooner: from the third day after it was worn it counts as rested this much. */
export const FRESHNESS_FAVOURITE = 0.85;

export function scoreHistoryNorm(item: Item, ctx: RecommenderContext): number {
  if (!item.last_worn_date) return FRESHNESS_NEVER_WORN;
  // Dates are whole days: compare at local noon so the time of day never shifts the bucket.
  const worn = new Date(item.last_worn_date + 'T12:00:00').getTime();
  const days = Math.floor((nowOf(ctx) - worn) / DAY_MS);
  // Malformed or future dates cannot be a real "last worn" day: treat the piece as never worn.
  if (Number.isNaN(days) || days < 0) return FRESHNESS_NEVER_WORN;
  for (const [maxDays, score] of FRESHNESS_STEPS) {
    if (days <= maxDays) return days > FRESHNESS_STEPS[0][0] && isFavouritePiece(item.id, ctx.taste) ? Math.max(score, FRESHNESS_FAVOURITE) : score;
  }
  return 1.0;
}

/** A pattern or colour score at or below this is a clear miss of the style's main rule. */
export const STYLE_MISS = 0.5;
/** Highest total of an outfit that clearly misses its style (below the "Good" label). */
export const OFF_STYLE_CAP = 69;
/** Below this colour score (0..1) an outfit cannot read "Excellent": colour is only 30 points, so it is capped. */
export const WEAK_COLOUR = 0.5;
export const WEAK_COLOUR_CAP = 84;

/** Share of the colour score that comes from the look's own colour character; the rest is general colour theory. */
export const LOOK_COLOR_SHARE = 0.6;

function outfitColor(items: Item[], ctx: RecommenderContext) {
  const rules = scoreOutfitColorForPalette(items, paletteForStyle(ctx.style));
  // `general` (the rules alone) decides whether an outfit is off-style: a colour the look pushes back only costs points.
  if (!ctx.look || rules.harmony === null) return { ...rules, general: rules.score };
  return {
    ...rules,
    general: rules.score,
    score: LOOK_COLOR_SHARE * lookColorScore(items, ctx.look) + (1 - LOOK_COLOR_SHARE) * rules.score
  };
}

/** Streetwear: fit score of a loose bottom under a slim or regular top (loose on loose is 1). */
export const LOOSE_BOTTOM_ONLY_SCORE = 0.8;

export function computeScore(
  ctx: RecommenderContext,
  top: Item | null,
  bottom: Item | null,
  outerwear: Item | null,
  shoes: Item | null,
  isDress = false
): ScoreBreakdown {
  const allItems = [top, bottom, outerwear, shoes].filter((i): i is Item => !!i);
  const coreItems = (isDress ? [bottom] : [top, bottom]).filter((i): i is Item => !!i);

  const w = allItems.length
    ? allItems.reduce((s, item) => s + scoreWeatherNorm(item, ctx), 0) / allItems.length
    : 0.5;

  const colorResult = outfitColor(allItems, ctx);
  const c = colorResult.score;

  // A selected style decides the pattern tolerance; without one the old rule applies.
  const p = ctx.style
    ? patternScoreForStyle(ctx.style, patternLoad(allItems))
    : ctx.look && patternLoad(allItems) === 0
      ? 1 // a look without a style of its own does not ask for a print
      : isDress
        ? 0.75
        : scorePatternNorm(top, bottom, ctx);

  let h = coreItems.length
    ? coreItems.reduce((s, item) => s + scoreHistoryNorm(item, ctx), 0) / coreItems.length
    : 0.6;

  let combinationStatus: CombinationStatus = 'none';
  if (!isDress && top && bottom) {
    combinationStatus = checkCombinationHistory(top.id, bottom.id, ctx);
    // The exact pair worn in the last 7 days is kept out; a pair worn longer ago gets no bonus.
    if (combinationStatus === 'recent_repeat') h = 0.0;
  }

  // Silhouette counts when the look (or the style) has a fit preference; then it takes points from colour,
  // pattern and freshness. A missing fit tag stays neutral.
  const silhouetteType = classifySilhouette(isDress ? null : top, bottom);
  const silTable = silhouetteTableFor(ctx);
  const looseBottomOnly = !!ctx.look && !!getLook(ctx.look).looseBottomOnly;
  const s = !silTable
    ? 0
    : looseBottomOnly
      ? bottom?.fit
        ? bottom.fit !== 'loose'
          ? top?.fit === 'loose' && BARE_LEG_TYPES.includes(bottom.type ?? '')
            ? LOOSE_BOTTOM_ONLY_SCORE // a big T-shirt over a skirt or shorts
            : 0
          : !top || top.fit === 'loose'
            ? 1
            : LOOSE_BOTTOM_ONLY_SCORE
        : SILHOUETTE_UNKNOWN_SCORE
      : silhouetteType
        ? silTable[silhouetteType]
        : SILHOUETTE_UNKNOWN_SCORE;
  const max = maxPointsFor(ctx);

  const weather = Math.round(w * max.weather);
  const color = Math.round(c * max.color);
  const pattern = Math.round(p * max.pattern);
  const silhouette = Math.round(s * max.silhouette);
  const history = Math.round(h * max.history);
  // The look's points come from the garment types (favoured 1, neutral 0.6).
  const look = ctx.look ? getLook(ctx.look) : null;
  const occasionNorm = look ? lookTypeScore(allItems, look, weatherZone(ctx)) : 0;
  const occasion = Math.round(occasionNorm * max.occasion);
  // With a style: a pattern or colour score at or below one half is a clear miss of its main rule.
  // Such an outfit can still be suggested, but it cannot read "Good": the total is capped.
  // A calm style (Formal) also counts two different warm colours (pink + orange) as a miss,
  // a loud style (Maximalist) an outfit without any colour.
  const palette = paletteForStyle(ctx.style);
  // In every look but Maximalist: one statement piece per outfit, and no beige with a colour it washes out.
  const combinationMiss =
    !!ctx.look &&
    ctx.look !== 'maximalist' &&
    (hasTwoStatementPieces(allItems) ||
      hasWashedOutPair(allItems) ||
      (!!getLook(ctx.look).onePrint && allItems.filter((i) => i.category !== 'shoes' && i.is_patterned).length >= 2));
  const styleMiss =
    !!ctx.style &&
    (p <= STYLE_MISS ||
      colorResult.general <= STYLE_MISS ||
      (!!palette?.calm && hasWarmPair(allItems)) ||
      // a calm look: no bright colour next to another shade of it (burgundy + bright red)
      (!!palette?.calm && hasVividSameHue(allItems)) ||
      // a loud look: no colour and no print at all
      (!!palette?.loud && colorShares(allItems).neutral === 1 && patternLoad(coreItems) === 0));
  const offStyle = combinationMiss || styleMiss;
  const personal = ctx.taste ? personalPoints(allItems, ctx.look, ctx.taste) : 0;
  const rawTotal = Math.max(0, Math.min(100, weather + color + pattern + silhouette + history + occasion + personal));
  return {
    total: offStyle ? Math.min(rawTotal, OFF_STYLE_CAP) : c < WEAK_COLOUR ? Math.min(rawTotal, WEAK_COLOUR_CAP) : rawTotal,
    offStyle,
    weather,
    color,
    pattern,
    silhouette,
    history,
    occasion,
    personal,
    combinationStatus,
    colorHarmony: colorResult.harmony,
    silhouetteType,
    max
  };
}

/** Points an explicit occasion match is worth. */
export const OCCASION_POINTS = 10;
/**
 * Points per criterion (sum 100). Weather is already a hard filter (pieces that do not fit are gone
 * before scoring), so it only keeps a small share; most points go to what actually tells outfits apart.
 * Without a style there is no silhouette criterion.
 */
export const MAX_POINTS_NO_STYLE = { weather: 25, color: 35, pattern: 15, silhouette: 0, history: 15, occasion: OCCASION_POINTS };
export const MAX_POINTS_WITH_STYLE = { weather: 15, color: 30, pattern: 15, silhouette: 15, history: 15, occasion: OCCASION_POINTS };
/** With a look its garment types count double: weather and freshness say little about whether an outfit suits the look. */
export const MAX_POINTS_LOOK = { weather: 10, color: 30, pattern: 15, silhouette: 15, history: 10, occasion: 20 };

/** Without an occasion its points go to colour and pattern (what the look decides), not to the near-constant weather. */
export function maxPointsFor(ctx: RecommenderContext) {
  if (ctx.look) return { ...MAX_POINTS_LOOK };
  const base = silhouetteTableFor(ctx) ? MAX_POINTS_WITH_STYLE : MAX_POINTS_NO_STYLE;
  if (ctx.occasion) return { ...base };
  return { ...base, color: base.color + OCCASION_POINTS / 2, pattern: base.pattern + OCCASION_POINTS / 2, occasion: 0 };
}

export interface EmptyDiagnosis {
  reason: 'no-items' | 'occasion' | 'weather' | 'missing-category' | 'look' | 'unknown';
  message: string;
}

const hasOutfitBase = (items: Item[]) =>
  items.some((i) => i.category === 'dress') ||
  (items.some((i) => i.category === 'top') && items.some((i) => i.category === 'bottom'));

/**
 * Explains why no outfit could be built. Call it when generateOutfitCombinations returns nothing;
 * 'unknown' means the pieces are fine and no specific cause was found.
 */
export function diagnoseEmpty(allItems: Item[], ctx: RecommenderContext): EmptyDiagnosis {
  if (!allItems.length) {
    return { reason: 'no-items', message: 'You have no clean items. Add items or finish the laundry.' };
  }

  const look = ctx.look ? getLook(ctx.look) : null;
  const byOccasion = allItems.filter((i) => !look || !excludedByLook(i, look));
  if (look && !hasOutfitBase(byOccasion) && hasOutfitBase(allItems)) {
    const removed = allItems.length - byOccasion.length;
    const untyped = allItems.filter((i) => !i.type && i.category !== 'accessory').length;
    const note = untyped ? ` ${untyped} have no type yet: set it in Review your pieces.` : '';
    return {
      reason: 'occasion',
      message: `${removed} of your ${allItems.length} clean items do not suit ${look.label} (by their type), so no outfit is left.${note} ${look.toAdd ? `Add ${look.toAdd}, or choose another look.` : `Choose another look or add pieces for ${look.label}.`}`
    };
  }

  const byWeather = byOccasion.filter((i) => fitsWeather(i, ctx));
  if (!hasOutfitBase(byWeather) && hasOutfitBase(byOccasion)) {
    const temp = ctx.temperature === null ? 'the current weather' : `${ctx.temperature}°C`;
    // Name the missing part (top or bottom) and why its pieces were left out.
    const has = (c: string) => byWeather.some((i) => i.category === c);
    const missing = ['top', 'bottom', 'dress'].filter((c) => !has(c) && byOccasion.some((i) => i.category === c));
    const none = look ? ['top', 'bottom'].filter((c) => !byOccasion.some((i) => i.category === c)) : [];
    const lines = missing.map((cat) => {
      const counts = { bare: 0, warm: 0, season: 0 };
      for (const i of byOccasion) if (i.category === cat) {
        const why = weatherRejection(i, ctx);
        if (why) counts[why]++;
      }
      const parts = [
        counts.bare ? `${counts.bare} leave arms or legs bare (short sleeves, a skirt, shorts or a dress)` : '',
        counts.warm ? `${counts.warm} too warm for this heat` : '',
        counts.season ? `${counts.season} tagged for another season` : ''
      ].filter(Boolean);
      return `No ${cat} fits ${temp}: ${parts.join(', ')}.`;
    });
    if (look) for (const cat of none) lines.push(`You have no clean ${cat} that suits ${look.label}.`);
    const advice = ctx.temperature !== null && ctx.temperature < ctx.coldThreshold
      ? 'Add warmer pieces, or tag a piece Winter if you wear it with tights or a layer underneath.'
      : 'Add pieces for this weather or check the season tags.';
    return {
      reason: 'weather',
      message: lines.length ? `${lines.join(' ')} ${advice}` : `Your clean pieces are tagged for a different season than ${temp}. ${advice}`
    };
  }

  if (!hasOutfitBase(byWeather)) {
    const missing: string[] = [];
    const has = (c: string) => byWeather.some((i) => i.category === c);
    if (!has('dress')) {
      if (!has('top')) missing.push('a top');
      if (!has('bottom')) missing.push('a bottom');
    }
    return {
      reason: 'missing-category',
      message: `An outfit needs a dress or a top and a bottom. You are missing ${missing.join(' and ') || 'basic pieces'} (clean pieces only).`
    };
  }

  const coatOnly = allItems.filter((i) => fitsUnderCoat(i, ctx) && !fitsWeatherAlone(i, ctx));
  if (look && coatOnly.length && !allItems.some((i) => !!i.type && !!look.coats?.includes(i.type))) {
    return {
      reason: 'look',
      message: `At ${ctx.temperature}°C your dressy pieces need a long coat over them, and there is none in your clean clothes. Add a long coat, or try another look.`
    };
  }
  if (look && hasPairOfTheLook(byWeather, look, ctx)) {
    return {
      reason: 'look',
      message: look.favored.length
        ? `You have the right pieces for ${look.label}, but their colours or prints do not go together. Add a calm, plain piece (black, white, grey, navy), or try another look.`
        : `Your outfits for ${look.label} need more colour. Add ${look.toAdd}, or try another look.`
    };
  }
  if (look) {
    return {
      reason: 'look',
      message: `None of your outfits suits ${look.label} well enough. ${look.toAdd ? `Add ${look.toAdd}, or try another look.` : `Try another look or add pieces for ${look.label}.`}`
    };
  }
  return { reason: 'unknown', message: 'No outfit scored high enough. Try another look.' };
}

/** True when the types alone would give an outfit for the look, so only the colours or prints are in the way. */
function hasPairOfTheLook(items: Item[], look: Look, ctx: RecommenderContext): boolean {
  const suits = (pieces: Item[]) =>
    !piecesClash(pieces, ctx) &&
    !lacksCoat([...pieces, ...items.filter((i) => i.category === 'outerwear')], ctx) &&
    suitsTypes(pieces, look, ctx);
  const of = (c: string) => items.filter((i) => i.category === c && i.type);
  return of('dress').some((d) => suits([d])) || of('top').some((t) => of('bottom').some((b) => suits([t, b])));
}

/** Highest score wins; on a tie the lowest id wins, so the wardrobe order never matters. */
function pickBest(list: Item[], score: (item: Item) => number): Item | null {
  if (!list.length) return null;
  let best = list[0];
  let bestScore = score(best);
  for (const x of list.slice(1)) {
    const s = score(x);
    if (s > bestScore || (s === bestScore && x.id < best.id)) {
      best = x;
      bestScore = s;
    }
  }
  return best;
}

const colorOf = (items: Item[], ctx: RecommenderContext) => outfitColor(items, ctx).score;

/** Weights of the extra terms when a coat or shoes are picked; the colour of the whole outfit counts 1. */
export const SIDE_PATTERN_WEIGHT = 0.5;
/** Small on purpose: freshness breaks ties between equally good pieces, it never beats a clearly better colour match. */
export const SIDE_FRESHNESS_WEIGHT = 0.2;
/**
 * Weight of the look's type preference when a coat or shoes are picked (plan v4): a favoured piece gets 1 x this,
 * a neutral one 0.6 x this, so the gap (0.4) is larger than freshness but smaller than a clear colour difference.
 */
export const SIDE_LOOK_WEIGHT = 1;

/**
 * How well a coat or shoes fit the pieces already chosen: colour harmony first, then the print load of the
 * whole outfit (with a style), the weather, and how long the piece has been resting.
 */
function sideValue(candidate: Item, base: Item[], ctx: RecommenderContext, weatherWeight: number): number {
  const outfit = [...base, candidate];
  const pattern = ctx.style ? patternScoreForStyle(ctx.style, patternLoad(outfit)) : 0;
  const look = ctx.look ? getLook(ctx.look) : null;
  return (
    colorOf(outfit, ctx) +
    weatherWeight * scoreWeatherNorm(candidate, ctx) +
    SIDE_PATTERN_WEIGHT * pattern +
    SIDE_FRESHNESS_WEIGHT * scoreHistoryNorm(candidate, ctx) +
    (look ? SIDE_LOOK_WEIGHT * lookTypeScore([candidate], look, weatherZone(ctx)) : 0) -
    (look && isPushedBack(candidate, look, weatherZone(ctx)) ? SIDE_LOOK_WEIGHT * 2 : 0) +
    // a daring look wants the daring coat, not the black one, unless it makes a daring outfit jumbled
    (look?.bold && candidate.category === 'outerwear' && isBoldPiece(candidate) ? (isBoldEnough(base, look) && isJumbled(outfit) ? -SIDE_LOOK_WEIGHT : SIDE_LOOK_WEIGHT) : 0) +
    // the learned taste: a coat in a colour the user keeps rejecting is not picked
    (ctx.taste ? SIDE_TASTE_WEIGHT * (personalPoints(outfit, ctx.look, ctx.taste) / MAX_PERSONAL_POINTS) : 0) +
    // a rainy day: a raincoat or trench comes first among the jackets
    (ctx.rain && candidate.category === 'outerwear' && RAINWEAR_TYPES.includes(candidate.type ?? '') ? RAIN_SIDE_BONUS : 0) -
    // ... and open or thin shoes come last
    (ctx.rain && OPEN_SHOE_TYPES.includes(candidate.type ?? '') ? RAIN_SIDE_BONUS : 0)
  );
}

/** How much the learned taste weighs when picking the coat and shoes (colour counts 1). */
const SIDE_TASTE_WEIGHT = 0.5;

/** Picks the piece that fits the already chosen pieces best (see sideValue). */
function pickComplement(candidates: Item[], base: Item[], ctx: RecommenderContext, weatherWeight: number): Item | null {
  const value = (c: Item) => sideValue(c, base, ctx, weatherWeight);
  const best = pickBest(candidates, value);
  if (!best || !ctx.look || keepsStyle([...base, best], ctx)) return best;
  // The best match breaks a rule of the look (a pink blazer over a red top): take the best one that does not. When
  // there is none, a jacket that is not needed stays at home; a coat in the cold and shoes are worn anyway.
  const calm = pickBest(candidates.filter((c) => keepsStyle([...base, c], ctx)), value);
  return calm ?? (best.category === 'outerwear' && outerwearMode(ctx) !== 'required' ? null : best);
}

/** True when the pieces together do not break a colour or print rule of the look. */
function keepsStyle(items: Item[], ctx: RecommenderContext): boolean {
  const get = (c: string) => items.find((i) => i.category === c) ?? null;
  const dress = get('dress');
  return !computeScore(ctx, dress ? null : get('top'), dress ?? get('bottom'), get('outerwear'), get('shoes'), !!dress).offStyle;
}

/** The same shoes or coat appear in at most this many outfits of a list, when there is another that fits. */
export const MAX_SIDE_PIECE_USES = 4;
/** Another pair (or coat) only takes over when it suits the outfit almost as well as the best one. */
export const SIDE_SWAP_MARGIN = 0.25;

const SIDE_WEATHER_WEIGHT = { outerwear: 0.5, shoes: 0.5 } as const;

/**
 * After the final list is chosen, rotate the side pieces: for each suggestion pick again the best
 * piece of every side category it already has, with a small penalty for pieces used earlier in the list.
 * Never adds or removes a category, so the optional/required decisions stay as they were.
 * Accessories are not part of the suggestions: belts, jewellery and bags have no model yet.
 */
function rotateSidePieces(
  picked: Suggestion[],
  pools: { outerwear: Item[]; shoes: Item[] },
  ctx: RecommenderContext
): Suggestion[] {
  const uses: Record<keyof typeof pools, Map<number, number>> = {
    outerwear: new Map(),
    shoes: new Map()
  };
  const order = ['outerwear', 'shoes'] as const;

  return picked.map((s) => {
    const core = s.items.filter((i) => CORE_CATEGORIES.has(i.category));
    const chosen: Partial<Record<(typeof order)[number], Item | null>> = {};
    for (const cat of order) {
      const had = s.items.find((i) => i.category === cat);
      if (!had) {
        chosen[cat] = null;
        continue;
      }
      const base = [...core, ...order.map((c) => chosen[c]).filter((i): i is Item => !!i)];
      // Never swap in a piece that clashes with the outfit; keep the old one if none fits.
      // The coat is picked first, so it must also go with the shoes the outfit already has.
      const shoesSoFar = cat === 'outerwear' ? s.items.filter((i) => i.category === 'shoes') : [];
      const possible = pools[cat].filter(
        (c) => !piecesClash([...base, ...shoesSoFar, c], ctx) && !isAvoided([...base, ...shoesSoFar, c], ctx.taste)
      );
      const calm = ctx.look ? possible.filter((c) => keepsStyle([...base, ...shoesSoFar, c], ctx)) : possible;
      const fitting = calm.length ? calm : possible;
      const fit = (c: Item) => sideValue(c, base, ctx, SIDE_WEATHER_WEIGHT[cat]);
      const bestFit = Math.max(...fitting.map(fit));
      // Overused (4 outfits already): swap only to a piece that suits almost as well; otherwise keep it.
      const alternatives = fitting.filter((c) => (uses[cat].get(c.id) ?? 0) < MAX_SIDE_PIECE_USES && fit(c) >= bestFit - SIDE_SWAP_MARGIN);
      chosen[cat] = pickBest(
        alternatives.length ? alternatives : fitting.length ? fitting : [had],
        fit
      );
      const final = chosen[cat];
      if (final) uses[cat].set(final.id, (uses[cat].get(final.id) ?? 0) + 1);
    }

    const isDress = s.type === 'dress';
    const top = isDress ? null : (core.find((i) => i.category === 'top') ?? null);
    const bottom = isDress ? (core.find((i) => i.category === 'dress') ?? null) : (core.find((i) => i.category === 'bottom') ?? null);
    const shoesMissing = !chosen.shoes;
    const scored = scoreUnderCoat(ctx, top, bottom, chosen.outerwear ?? null, chosen.shoes ?? null, isDress);
    const scoreData = capIncomplete(scored.data, shoesMissing || !!s.outerwearMissing);
    return {
      ...s,
      items: [...core, chosen.outerwear, chosen.shoes].filter((i): i is Item => !!i),
      score: scoreData.total,
      scoreBreakdown: scoreData,
      shoesMissing,
      coatOffLook: scored.coatOffLook
    };
  });
}

/** Highest total of an outfit without shoes, or without a coat in the cold: it is incomplete, so it cannot read "Excellent". */
export const INCOMPLETE_OUTFIT_CAP = 84;

function capIncomplete(data: ScoreBreakdown, shoesMissing: boolean): ScoreBreakdown {
  return shoesMissing ? { ...data, total: Math.min(data.total, INCOMPLETE_OUTFIT_CAP) } : data;
}

/** At home an outfit needs no shoes. */

/** Pieces that never share an outfit: sport-only with formal-only tags, or garment types that do not go together. */
const piecesClash = (items: Item[], ctx: RecommenderContext) =>
  occasionClash(items) || typesClash(items, ctx.look, normalizeSeasons) || coldClash(items, ctx);

/**
 * Above this many top+bottom pairs only the best pairs (scored without side pieces) get their
 * jacket and shoes picked. Small and medium wardrobes are searched completely.
 */
export const PAIR_LIMIT = 400;

/**
 * In the cold a coat must be worn. When it is the coat alone that breaks the look's colour or print rule, the look
 * judges the outfit under it: the outfit stays, keeps its coat, and the card says the coat is louder than the look.
 */
function scoreUnderCoat(
  ctx: RecommenderContext,
  top: Item | null,
  bottom: Item | null,
  coat: Item | null,
  shoes: Item | null,
  isDress = false
): { data: ScoreBreakdown; coatOffLook: boolean } {
  const withCoat = computeScore(ctx, top, bottom, coat, shoes, isDress);
  if (!coat || !withCoat.offStyle || outerwearMode(ctx) !== 'required') return { data: withCoat, coatOffLook: false };
  const underCoat = computeScore(ctx, top, bottom, null, shoes, isDress);
  return underCoat.offStyle ? { data: withCoat, coatOffLook: false } : { data: underCoat, coatOffLook: true };
}

export function generateOutfitCombinations(
  filtered: Item[],
  ctxIn: RecommenderContext,
  limit: number = DEFAULT_RESULT_LIMIT,
  options: { pairLimit?: number } = {}
): Suggestion[] {
  // Fix "now" once so every score and the history index see the same moment.
  const ctx: RecommenderContext = { ...ctxIn, now: nowOf(ctxIn) };
  const pairLimit = options.pairLimit ?? PAIR_LIMIT;
  const tops = filtered.filter((i) => i.category === 'top');
  const bottoms = filtered.filter((i) => i.category === 'bottom');
  const dresses = filtered.filter((i) => i.category === 'dress');
  const outerwear = filtered.filter((i) => i.category === 'outerwear');
  const shoes = filtered.filter((i) => i.category === 'shoes');
  const combinations: Suggestion[] = [];
  const mode = outerwearMode(ctx);
  const needsOuterwear = mode === 'required';

  // A piece the user said no to with this outfit is never picked for it.
  const fitsWith = (base: Item[], pool: Item[]) =>
    pool.filter((c) => !piecesClash([...base, c], ctx) && !isAvoided([...base, c], ctx.taste));
  let pairs: [Item, Item][] = tops.flatMap((top) =>
    bottoms
      .filter((bottom) => !piecesClash([top, bottom], ctx) && !isAvoided([top, bottom], ctx.taste))
      .map((bottom): [Item, Item] => [top, bottom])
  );
  if (pairs.length > pairLimit) {
    pairs = pairs
      .map((pair) => ({ pair, base: computeScore(ctx, pair[0], pair[1], null, null).total }))
      .sort((a, b) => b.base - a.base || a.pair[0].id - b.pair[0].id || a.pair[1].id - b.pair[1].id)
      .slice(0, pairLimit)
      .map((x) => x.pair);
  }

  for (const [top, bottom] of pairs) {
    // Cool range (light jacket only): a warm top such as a sweater does not need one.
    // Night out may still need it for the evening (a sweater with jeans and a leather jacket).
    const noJacketNeeded = mode === 'light' && isWarmTop(top) && (!ctx.look || hasNeededPiece([top, bottom], getLook(ctx.look)));
    // ...but on a rainy day rainwear (a raincoat or a trench) still comes along
    const jackets = noJacketNeeded
      ? outerwear.filter((o) => !!ctx.rain && RAINWEAR_TYPES.includes(o.type ?? ''))
      : outerwear;
    const bestOuterwear = pickComplement(fitsWith([top, bottom], jackets), [top, bottom], ctx, 0.5);
    const shoesBase = [top, bottom, bestOuterwear].filter((i): i is Item => !!i);
    const bestShoes = pickComplement(fitsWith(shoesBase, shoes), shoesBase, ctx, 0.5);
    const shoesMissing = !bestShoes;
    const scored = scoreUnderCoat(ctx, top, bottom, bestOuterwear, bestShoes);
    const scoreData = capIncomplete(scored.data, shoesMissing || (needsOuterwear && !bestOuterwear));
    if (scoreData.total >= 30) {
      combinations.push({
        items: [top, bottom, bestOuterwear, bestShoes].filter((i): i is Item => !!i),
        score: scoreData.total,
        scoreBreakdown: scoreData,
        type: 'top+bottom',
        outerwearMissing: needsOuterwear && !bestOuterwear,
        shoesMissing,
        coatOffLook: scored.coatOffLook
      });
    }
  }

  for (const dress of dresses) {
    const bestOuterwear = pickComplement(fitsWith([dress], outerwear), [dress], ctx, 0.5);
    const dressShoesBase = [dress, bestOuterwear].filter((i): i is Item => !!i);
    const bestShoes = pickComplement(fitsWith(dressShoesBase, shoes), dressShoesBase, ctx, 0.5);
    const shoesMissing = !bestShoes;
    const scored = scoreUnderCoat(ctx, null, dress, bestOuterwear, bestShoes, true);
    const scoreData = capIncomplete(scored.data, shoesMissing || (needsOuterwear && !bestOuterwear));
    if (scoreData.total >= 30) {
      combinations.push({
        items: [dress, bestOuterwear, bestShoes].filter((i): i is Item => !!i),
        score: scoreData.total,
        scoreBreakdown: scoreData,
        type: 'dress',
        outerwearMissing: needsOuterwear && !bestOuterwear,
        shoesMissing,
        coatOffLook: scored.coatOffLook
      });
    }
  }

  const suitable = combinations.filter((s) => suitsLook(s, ctx) && !lacksCoat(s.items, ctx) && !isHidden(s.items, ctx.look, ctx.taste));
  // Cool or cold weather with bare legs (a skirt, shorts or dress that made it through): suggest tights.
  const cool = outerwearMode(ctx) !== 'none';
  return rotateSidePieces(withRestedPicks(selectDiverse(suitable, limit, ctx), suitable, limit, ctx), { outerwear, shoes }, ctx)
    .filter((s) => suitsLook(s, ctx) && !isAvoided(s.items, ctx.taste))
    .map((s) => (cool && s.items.some(showsLegs) ? { ...s, tightsHint: true } : s))
    .map((s) => (lacksJacket(s.items, ctx) ? { ...s, jacketMissing: true } : s))
    // Below the coat threshold: a warm layer underneath and a hat (the app has no pieces for them).
    .map((s) => (outerwearMode(ctx) === 'required' ? { ...s, layersHint: true } : s));
}

/**
 * With a look only outfits that really suit it are shown: never an off-style one, and at least one main piece
 * (not the shoes) must be a type the look likes. An old piece without a type cannot be judged, so it stays.
 */
function suitsLook(s: Suggestion, ctx: RecommenderContext): boolean {
  if (!ctx.look) return true;
  if (s.scoreBreakdown.offStyle) return false;
  const look = getLook(ctx.look);
  return suitsTypes(s.items, look, ctx);
}

function suitsTypes(items: Item[], look: Look, ctx: RecommenderContext): boolean {
  if (!isBoldEnough(items, look)) return false;
  if (!look.favored.length || items.some((i) => !i.type)) return true;
  if (look.needsOneOf) return hasNeededPiece(items, look);
  if (look.notOnly) return items.some((i) => CORE_CATEGORIES.has(i.category) && !look.notOnly!.includes(i.type!));
  return items.some((i) => look.alsoEnough?.includes(i.type!)) || items.some((i) => i.category !== 'shoes' && isFavored(i, look, weatherZone(ctx)));
}

/** How many suggestions are returned by default. */
export const DEFAULT_RESULT_LIMIT = 10;
/** Points taken off a suggestion for every time one of its main pieces was already picked. */
export const REPEAT_PENALTY = 10;

/** Maximalist: print on print moves ahead this many points in the order (the score stays real). */
const PRINT_ON_PRINT_LEAD = 12;
/** ... and one daring piece with a plain neutral top or bottom moves back this many, also under a loud coat: it only fills the list. */
const ONE_DARING_PIECE_STEP_BACK = 20;
/** ... and so does a jumbled mix of colours (see isJumbled in looks.ts). */
const JUMBLED_STEP_BACK = 20;

const CORE_CATEGORIES = new Set(['top', 'bottom', 'dress']);
/**
 * With a look, one top, bottom or dress appears in at most this many outfits of a list. The list first uses every
 * piece once, and only when it would stay short a piece may come back: a second time, a third, and in a small closet
 * up to a fifth (two pairs of trousers and six tops still make ten different outfits).
 */
export const MAX_OUTFITS_PER_PIECE = 5;
/** Outfits the look puts at the back join once the others have used their pieces this often. */
const USES_BEFORE_LAST_RESORT = 3;
/** With a look, outfits within about this many points take turns from day to day (ranking only, the score stays real). */
export const DAILY_ROTATION_POINTS = 3;

/** 0..DAILY_ROTATION_POINTS, the same for one outfit all day and different on the next day. */
function dailyRotation(outfitKey: string, now: number): number {
  const text = `${Math.floor(now / DAY_MS)}:${outfitKey}`;
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return ((hash >>> 0) / 4294967296) * DAILY_ROTATION_POINTS;
}

/**
 * Greedy diverse selection: always take the best remaining suggestion, but subtract
 * REPEAT_PENALTY for each earlier use of any of its top/bottom/dress pieces.
 * A piece is never banned, so a small wardrobe still gets a full list.
 * Returned suggestions keep their real score.
 */
/** Points a piece loses when it was at the top of the list 1 or 2 days ago (today's own list never moves). */
export const SHOWN_STEP_BACK: Record<number, number> = { 1: 4, 2: 2 };
function shownStepBack(piece: Item, ctx: RecommenderContext): number {
  const days = ctx.recentlyShown?.[piece.id];
  return days === undefined ? 0 : (SHOWN_STEP_BACK[days] ?? 0);
}

/** An outfit worn yesterday steps back this many points in the order, fading out over WORN_STEP_BACK_DAYS days (the score stays real). */
export const WORN_STEP_BACK = 15;
export const WORN_STEP_BACK_DAYS = 14;

/** Points each worn outfit (its top and bottom, or dress) steps back today, by outfit key. */
function wornStepBacks(ctx: RecommenderContext): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of ctx.wornHistory) {
    if (!e.is_worn) continue;
    const days = Math.round((nowOf(ctx) - new Date(e.date + 'T12:00:00').getTime()) / DAY_MS);
    if (!(days >= 0 && days <= WORN_STEP_BACK_DAYS)) continue;
    const points = (WORN_STEP_BACK * (WORN_STEP_BACK_DAYS + 1 - Math.max(days, 1))) / WORN_STEP_BACK_DAYS;
    const key = (e.outfits?.item_list ?? []).filter((i) => CORE_CATEGORIES.has(i.category)).map((i) => i.id).sort((a, b) => a - b).join('-');
    out.set(key, Math.max(points, out.get(key) ?? 0));
  }
  return out;
}

/** A piece counts as rested when it was not worn for this many days and not at the top of a list for 3 days. */
export const RESTED_DAYS = 14;
export const MAX_RESTED_PICKS = 2;
/** A rested outfit is only brought in when it is still a good outfit. */
const RESTED_MIN_SCORE = 60;

function isRestedPiece(piece: Item, ctx: RecommenderContext): boolean {
  const shown = ctx.recentlyShown?.[piece.id];
  if (shown !== undefined && shown <= 3) return false;
  // a piece never worn is new, not "not worn in a while" (freshness already favours it)
  if (!piece.last_worn_date) return false;
  const worn = new Date(piece.last_worn_date + 'T12:00:00').getTime();
  return (nowOf(ctx) - worn) / DAY_MS >= RESTED_DAYS;
}
const hasRestedPiece = (s: Suggestion, ctx: RecommenderContext) =>
  s.items.some((i) => CORE_CATEGORIES.has(i.category) && isRestedPiece(i, ctx));

/**
 * Variety over weeks: up to MAX_RESTED_PICKS cards hold a piece not worn and not shown for a while. Outfits of the
 * list that already have one are marked; otherwise the best good rested outfits take the places of the last cards.
 * Only for someone who wears the app's suggestions (a piece worn in the last RESTED_DAYS days): for a new wardrobe
 * every piece would count as rested.
 */
function withRestedPicks(list: Suggestion[], pool: Suggestion[], limit: number, ctx: RecommenderContext): Suggestion[] {
  const wornLately = (i: Item) =>
    !!i.last_worn_date && (nowOf(ctx) - new Date(i.last_worn_date + 'T12:00:00').getTime()) / DAY_MS < RESTED_DAYS;
  const active = pool.some((s) => s.items.some((i) => CORE_CATEGORIES.has(i.category) && wornLately(i)));
  if (!active) return list;
  const out = [...list];
  let marked = 0;
  // the first three cards stay as they are: a rested pick is an extra choice further down
  for (let i = 3; i < out.length && marked < MAX_RESTED_PICKS; i++) {
    if (hasRestedPiece(out[i], ctx)) {
      out[i] = { ...out[i], restedPick: true };
      marked++;
    }
  }
  if (marked > 0) return out;
  const inList = new Set(out.map((s) => outfitKeyOf(s)));
  const used = new Set<number>();
  const extra = pool
    .filter((s) => !inList.has(outfitKeyOf(s)) && !s.scoreBreakdown.offStyle && s.score >= RESTED_MIN_SCORE && hasRestedPiece(s, ctx) && !isLastResort(s, ctx))
    .sort((a, b) => b.score - a.score)
    .filter((s) => {
      const core = s.items.filter((i) => CORE_CATEGORIES.has(i.category)).map((i) => i.id);
      if (core.some((id) => used.has(id))) return false;
      core.forEach((id) => used.add(id));
      return true;
    })
    .slice(0, MAX_RESTED_PICKS)
    .map((s) => ({ ...s, restedPick: true }));
  if (!extra.length) return out;
  // in the list, not only at the end: the 3rd and the 7th card
  const kept = out.slice(0, Math.max(0, Math.min(out.length, limit) - (out.length >= limit ? extra.length : 0)));
  const positions = [3, 6];
  extra.forEach((s, k) => kept.splice(Math.min(positions[k], kept.length), 0, s));
  return kept.slice(0, limit);
}
/** Above the heat threshold these wait behind everything else, in every look. */
const HOT_LAST = ['sweatpants', 'longsleeve'];
/** An outfit with a top, bottom or dress the look puts at the back (Formal: a sweater): shown after all the others. */
function isLastResort(s: Suggestion, ctx: RecommenderContext): boolean {
  if (!ctx.look) return false;
  const look = getLook(ctx.look);
  // In the heat long sweatpants and sleeves wait behind shorts and T-shirts, and winter trousers behind summer ones.
  const hot = ctx.temperature !== null && ctx.temperature > ctx.heatThreshold;
  if (hot && s.items.some((i) => CORE_CATEGORIES.has(i.category) && (HOT_LAST.includes(i.type ?? '') || isWinterPiece(i)))) return true;
  return s.items.some((i) => CORE_CATEGORIES.has(i.category) && isPushedBack(i, look, weatherZone(ctx)));
}

const outfitKeyOf = (s: Suggestion) =>
  s.items.filter((i) => CORE_CATEGORIES.has(i.category)).map((i) => i.id).sort((a, b) => a - b).join('-');

function selectDiverse(combinations: Suggestion[], limit: number, ctx: RecommenderContext): Suggestion[] {
  // Equal total scores are common (scores are whole numbers): break ties by freshness, then colour.
  const idKey = (s: Suggestion) =>
    s.items
      .map((i) => i.id)
      .sort((x, y) => x - y)
      .map((id) => String(id).padStart(10, '0'))
      .join('-');
  const remaining = [...combinations].sort(
    (a, b) =>
      b.score - a.score ||
      b.scoreBreakdown.history - a.scoreBreakdown.history ||
      b.scoreBreakdown.color - a.scoreBreakdown.color ||
      idKey(a).localeCompare(idKey(b)) // last resort: never depend on the wardrobe order
  );
  const uses = new Map<number, number>();
  const worn = ctx.look ? wornStepBacks(ctx) : new Map<string, number>();
  const picked: Suggestion[] = [];

  // best first: a used piece competes at once, with the repeat penalty
  let allowedUses = ctx.look && getLook(ctx.look).bestFirst ? USES_BEFORE_LAST_RESORT : 1;
  const pieceUsedUp = (combo: Suggestion) =>
    !!ctx.look && combo.items.some((i) => CORE_CATEGORIES.has(i.category) && (uses.get(i.id) ?? 0) >= allowedUses);

  const bold = !!ctx.look && !!getLook(ctx.look).bold;
  const printOnPrint = (combo: Suggestion) => combo.items.filter((i) => CORE_CATEGORIES.has(i.category) && i.is_patterned).length > 1;

  const back = new Set(combinations.filter((s) => isLastResort(s, ctx)));
  const atTheBack = (combo: Suggestion) => back.has(combo);

  while (picked.length < limit && remaining.length) {
    let bestIndex = -1;
    let bestAdjusted = -Infinity;
    // Off-style outfits only fill the list once every good one has been shown.
    const anyGoodLeft = remaining.some((combo) => !combo.scoreBreakdown.offStyle);
    // ... and an outfit with a main piece the look puts at the back waits until the others are used.
    const anyFrontLeft = remaining.some((combo) => !atTheBack(combo) && !pieceUsedUp(combo));
    remaining.forEach((combo, index) => {
      if (anyGoodLeft && combo.scoreBreakdown.offStyle) return;
      if (pieceUsedUp(combo)) return;
      if (atTheBack(combo) && (anyFrontLeft || allowedUses < USES_BEFORE_LAST_RESORT)) return;
      // The learned taste also counts for the order: a score that reached 100 could not show it otherwise.
      let adjusted = combo.score + combo.scoreBreakdown.personal + (ctx.look ? dailyRotation(idKey(combo), nowOf(ctx)) : 0);
      if (bold && printOnPrint(combo)) adjusted += PRINT_ON_PRINT_LEAD;
      if (bold && combo.type !== 'dress' && combo.items.filter((i) => CORE_CATEGORIES.has(i.category) && isBoldPiece(i)).length < 2) adjusted -= ONE_DARING_PIECE_STEP_BACK;
      if (bold && isJumbled(combo.items)) adjusted -= JUMBLED_STEP_BACK;
      // an outfit worn lately makes room for the same pieces in other outfits
      adjusted -= worn.get(outfitKeyOf(combo)) ?? 0;
      // what led the list on the previous days steps back a little, so the next pieces get their turn
      for (const piece of combo.items) if (CORE_CATEGORIES.has(piece.category)) adjusted -= shownStepBack(piece, ctx);
      for (const piece of combo.items) {
        if (CORE_CATEGORIES.has(piece.category)) adjusted -= REPEAT_PENALTY * (uses.get(piece.id) ?? 0);
      }
      if (adjusted > bestAdjusted) {
        bestAdjusted = adjusted;
        bestIndex = index;
      }
    });
    if (bestIndex < 0) {
      if (allowedUses >= MAX_OUTFITS_PER_PIECE) break;
      allowedUses++;
      continue;
    }
    const [chosen] = remaining.splice(bestIndex, 1);
    picked.push(chosen);
    for (const piece of chosen.items) {
      if (CORE_CATEGORIES.has(piece.category)) uses.set(piece.id, (uses.get(piece.id) ?? 0) + 1);
    }
  }
  // the last resorts stay behind the others, also when a fourth use joined after them
  return [...picked.filter((s) => !atTheBack(s)), ...picked.filter(atTheBack)];
}

/**
 * "Not this piece with this outfit": the same outfit with only that piece replaced by the best other piece of its
 * kind that goes with the rest (no clash, not rejected before, suits the look). Null when there is none.
 * `filtered` is the closet after the hard filters (filterItems), so the new piece also suits the weather.
 */
export function swapPiece(s: Suggestion, pieceId: number, filtered: Item[], ctxIn: RecommenderContext): Suggestion | null {
  const ctx: RecommenderContext = { ...ctxIn, now: nowOf(ctxIn) };
  const target = s.items.find((i) => i.id === pieceId);
  if (!target) return null;
  const rest = s.items.filter((i) => i.id !== pieceId);
  let best: Suggestion | null = null;
  for (const c of filtered) {
    if (c.category !== target.category || c.id === pieceId) continue;
    const items = [...rest, c];
    if (piecesClash(items, ctx) || isAvoided(items, ctx.taste) || isHidden(items, ctx.look, ctx.taste)) continue;
    const isDress = items.some((i) => i.category === 'dress');
    const top = isDress ? null : (items.find((i) => i.category === 'top') ?? null);
    const bottom = items.find((i) => i.category === (isDress ? 'dress' : 'bottom')) ?? null;
    const outer = items.find((i) => i.category === 'outerwear') ?? null;
    const shoes = items.find((i) => i.category === 'shoes') ?? null;
    const shoesMissing = !shoes;
    const scored = scoreUnderCoat(ctx, top, bottom, outer, shoes, isDress);
    const mode = outerwearMode(ctx);
    const data = capIncomplete(scored.data, shoesMissing || (mode === 'required' && !outer));
    const newItems = [top ?? null, bottom, outer, shoes].filter((i): i is Item => !!i);
    // the notes of the new outfit, not of the old one
    const { tightsHint: _t, layersHint: _l, outerwearMissing: _o, jacketMissing: _j, ...base } = s;
    const candidate: Suggestion = {
      ...base,
      items: newItems,
      score: data.total,
      scoreBreakdown: data,
      shoesMissing,
      coatOffLook: scored.coatOffLook,
      ...(mode === 'required' && !outer ? { outerwearMissing: true } : {}),
      ...(lacksJacket(newItems, ctx) ? { jacketMissing: true } : {}),
      ...(mode !== 'none' && newItems.some(showsLegs) ? { tightsHint: true } : {}),
      ...(mode === 'required' ? { layersHint: true } : {})
    };
    if (!suitsLook(candidate, ctx) || lacksCoat(newItems, ctx)) continue;
    if (!best || candidate.score > best.score) best = candidate;
  }
  return best;
}

/**
 * Editing a saved outfit: the other pieces of the same kind as `pieceId`, best match with the rest first.
 * A saved outfit has no look and no weather: it is judged as Everyday without weather (colours, print, fit). Pieces that never go
 * with the rest are left out; pieces in the laundry come last and are marked.
 */
export function rankReplacements(
  outfit: Item[],
  pieceId: number,
  wardrobe: Item[]
): { item: Item; score: number; inLaundry: boolean }[] {
  const target = outfit.find((i) => i.id === pieceId);
  if (!target) return [];
  const rest = outfit.filter((i) => i.id !== pieceId);
  const inOutfit = new Set(outfit.map((i) => i.id));
  // Judged as Everyday, the look most outfits are for (its colour and print character); no weather.
  const ctx: RecommenderContext = {
    ...occasionLookContext('everyday'),
    temperature: null,
    coldThreshold: 15,
    heatThreshold: 25,
    userProfile: { patternAffinity: 0.5, colorAffinities: [] },
    wornHistory: []
  };
  const laundry = (i: Item) => !!i.status && i.status !== 'Clean';
  return wardrobe
    .filter((c) => c.category === target.category && !inOutfit.has(c.id) && !piecesClash([...rest, c], ctx))
    .map((c) => {
      const items = [...rest, c];
      const isDress = items.some((i) => i.category === 'dress');
      const top = isDress ? null : (items.find((i) => i.category === 'top') ?? null);
      const bottom = items.find((i) => i.category === (isDress ? 'dress' : 'bottom')) ?? null;
      const score = computeScore(
        ctx,
        top,
        bottom,
        items.find((i) => i.category === 'outerwear') ?? null,
        items.find((i) => i.category === 'shoes') ?? null,
        isDress
      ).total;
      return { item: c, score, inLaundry: laundry(c) };
    })
    .sort((a, b) => Number(a.inLaundry) - Number(b.inLaundry) || b.score - a.score || a.item.id - b.item.id);
}
