// Weight analysis of the look scoring (MAX_POINTS_LOOK). Run: npx vite-node --root . analysis/weights.ts
// No answer key exists for "the right outfit", so this compares weight sets on proxies:
//   kept     share of today's top 10 that a weight set keeps (stability)
//   overlap  how alike the looks' lists are (mean Jaccard of the top 10 between looks; lower = looks more distinct)
//   colour / look / fit / weather   mean share of each criterion's points among the shown outfits, every outfit
//            judged with today's table (so a weight set that drops a criterion is still measured on it)
//   variety  different tops, bottoms and dresses in a list of 10
// Indoor is left out: it uses its own table (no fit, no weather). Freshness is constant here (nothing worn yet).
import { LOOKS, lookContext } from '../src/lib/looks';
import type { LookId } from '../src/lib/looks';
import { MAX_POINTS_LOOK, computeScore, filterItems, generateOutfitCombinations } from '../src/lib/recommender';
import type { RecommenderContext } from '../src/lib/recommender';
import type { Item, Suggestion } from '../src/lib/types';
import { seededRandom, syntheticCloset } from './closet';

type Weights = typeof MAX_POINTS_LOOK;
const CURRENT: Weights = { ...MAX_POINTS_LOOK };
const KEYS = Object.keys(CURRENT) as (keyof Weights)[];
const LABEL: Record<keyof Weights, string> = { weather: 'weather', color: 'colour', pattern: 'pattern', silhouette: 'fit', history: 'freshness', occasion: 'look type' };

const full = syntheticCloset();
const CLOSETS: [string, Item[]][] = [
  ['full wardrobe (182 pieces)', full],
  ['small wardrobe (46 pieces, every fourth)', full.filter((_, i) => i % 4 === 0)]
];
const looks = LOOKS.filter((l) => !l.indoor).map((l) => l.id);
const TEMPS = [3, 20];
const DAYS = [0, 1];

const ctxFor = (look: LookId, t: number, d: number): RecommenderContext => ({
  ...lookContext(look),
  temperature: t,
  coldThreshold: 11,
  heatThreshold: 25,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] },
  wornHistory: [],
  now: Date.parse('2026-11-01T12:00:00') + d * 864e5
});
const isCore = (i: Item) => ['top', 'bottom', 'dress'].includes(i.category);
const core = (s: Suggestion) => s.items.filter(isCore).map((i) => i.id).sort((a, b) => a - b).join('-');
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);

function run(closet: Item[], w: Weights) {
  Object.assign(MAX_POINTS_LOOK, w);
  const lists = new Map<string, Suggestion[]>();
  for (const look of looks) for (const t of TEMPS) for (const d of DAYS) {
    const ctx = ctxFor(look, t, d);
    lists.set(`${look}|${t}|${d}`, generateOutfitCombinations(filterItems(closet, ctx), ctx));
  }
  Object.assign(MAX_POINTS_LOOK, CURRENT);
  return lists;
}

/** The outfit scored with today's table. */
function judged(s: Suggestion, ctx: RecommenderContext) {
  const isDress = s.type === 'dress';
  const get = (c: string) => s.items.find((i) => i.category === c) ?? null;
  return computeScore(ctx, isDress ? null : get('top'), isDress ? get('dress') : get('bottom'), get('outerwear'), get('shoes'), isDress);
}

function measure(closet: Item[], base: Map<string, Suggestion[]>, w: Weights) {
  const lists = run(closet, w);
  const kept: number[] = [];
  const overlap: number[] = [];
  const variety: number[] = [];
  const crit: Record<'color' | 'occasion' | 'silhouette' | 'weather', number[]> = { color: [], occasion: [], silhouette: [], weather: [] };
  for (const [key, list] of lists) {
    const before = new Set(base.get(key)!.map(core));
    if (before.size) kept.push(list.filter((s) => before.has(core(s))).length / before.size);
    variety.push(new Set(list.flatMap((s) => s.items.filter(isCore).map((i) => i.id))).size);
    const [look, t, d] = key.split('|');
    for (const s of list) {
      const b = judged(s, ctxFor(look as LookId, +t, +d));
      for (const k of Object.keys(crit) as (keyof typeof crit)[]) crit[k].push(b.max[k] ? b[k] / b.max[k] : 1);
    }
  }
  for (const t of TEMPS) for (const d of DAYS) for (let i = 0; i < looks.length; i++) for (let j = i + 1; j < looks.length; j++) {
    const a = new Set(lists.get(`${looks[i]}|${t}|${d}`)!.map(core));
    const b = new Set(lists.get(`${looks[j]}|${t}|${d}`)!.map(core));
    const union = new Set([...a, ...b]).size;
    if (union) overlap.push([...a].filter((x) => b.has(x)).length / union);
  }
  return {
    kept: mean(kept),
    overlap: mean(overlap),
    variety: mean(variety),
    shown: mean([...lists.values()].map((l) => l.length)),
    colour: mean(crit.color),
    look: mean(crit.occasion),
    fit: mean(crit.silhouette),
    weather: mean(crit.weather)
  };
}

/** Weight sets always sum to 100. */
const normalise = (w: Record<string, number>): Weights => {
  const sum = KEYS.reduce((a, k) => a + w[k], 0);
  return Object.fromEntries(KEYS.map((k) => [k, (w[k] * 100) / sum])) as Weights;
};
const sets: [string, Weights][] = [
  ['current (10/30/15/15/10/20)', CURRENT],
  ['equal (all 16.7)', normalise({ weather: 1, color: 1, pattern: 1, silhouette: 1, history: 1, occasion: 1 })],
  ['colour-heavy (colour 45)', normalise({ weather: 10, color: 45, pattern: 10, silhouette: 10, history: 10, occasion: 15 })],
  ['look-heavy (look type 35)', normalise({ weather: 10, color: 25, pattern: 10, silhouette: 10, history: 10, occasion: 35 })],
  ['fit-heavy (fit 30)', normalise({ weather: 10, color: 25, pattern: 10, silhouette: 30, history: 10, occasion: 15 })],
  ...KEYS.filter((k) => k !== 'history').map((k): [string, Weights] => [`without ${LABEL[k]}`, normalise({ ...CURRENT, [k]: 0 })])
];

const pct = (x: number) => `${Math.round(100 * x)}%`.padStart(5);
for (const [label, closet] of CLOSETS) {
  const base = run(closet, CURRENT);
  console.log(`\n=== ${label}; ${looks.length} looks x ${TEMPS.length} temperatures x ${DAYS.length} days`);
  console.log('weight set                        kept  overlap  shown  variety  colour  look   fit  weather');
  for (const [name, w] of sets) {
    const m = measure(closet, base, w);
    console.log(
      `${name.padEnd(32)} ${pct(m.kept)}  ${pct(m.overlap)}   ${m.shown.toFixed(1).padStart(4)}    ${m.variety.toFixed(1).padStart(4)}   ${pct(m.colour)} ${pct(m.look)} ${pct(m.fit)}   ${pct(m.weather)}`
    );
  }
}

// Robustness: every weight moved by up to +-30% at random
const rnd = seededRandom(7);
const base = run(full, CURRENT);
const kept: number[] = [];
for (let r = 0; r < 15; r++) {
  kept.push(measure(full, base, normalise(Object.fromEntries(KEYS.map((k) => [k, CURRENT[k] * (0.7 + 0.6 * rnd())])))).kept);
}
kept.sort((a, b) => a - b);
console.log(`\n+-30% random changes (15 draws, full wardrobe): top 10 kept  min ${pct(kept[0])}  median ${pct(kept[7])}  max ${pct(kept[14])}`);
