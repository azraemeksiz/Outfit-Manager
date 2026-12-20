// How much do the suggestions depend on the hand-set point weights (MAX_POINTS_LOOK)?
// Run: npx vite-node --root . analysis/sensitivity.ts [pieces: 45 or 90] [part] [parts]
// (about a minute when split, for example "45 0 4", "45 1 4", ... at the same time)
//
// Every weight set makes its own lists for 8 wardrobes of about 45 pieces (or 4 of about 90), six looks and
// four temperatures.
//   kept      share of today's outfits (top + bottom, or dress) that stay in the list
//   first 3   the same for the first three outfits
//   loss      how many points lower the new list is when it is judged with today's weights; loss 3: its first three
//   rank      Spearman correlation of the order of ALL allowed outfits (no variety rules, no daily turns)
// Two yardsticks: the same weights one day later (the normal daily change), and outfits drawn at random from
// everything the hard rules allow.
import { LOOKS, getLook, hasNeededPiece, isBoldEnough, lookContext } from '../src/lib/looks';
import type { LookId } from '../src/lib/looks';
import { typesClash } from '../src/lib/pairRules';
import { MAX_POINTS_LOOK, computeScore, filterItems, generateOutfitCombinations } from '../src/lib/recommender';
import type { RecommenderContext } from '../src/lib/recommender';
import type { Item, Suggestion } from '../src/lib/types';
import { seededRandom, syntheticCloset } from './closet';

type Weights = typeof MAX_POINTS_LOOK;
const CURRENT: Weights = { ...MAX_POINTS_LOOK };
const KEYS = Object.keys(CURRENT) as (keyof Weights)[];
const LABEL: Record<keyof Weights, string> = { weather: 'weather', color: 'colour', pattern: 'pattern', silhouette: 'fit', history: 'freshness', occasion: 'look type' };
const NOW = Date.parse('2026-12-20T12:00:00');
const DAY = 864e5;
const rnd = seededRandom(42);
const args = process.argv.slice(2).map(Number).filter((n) => !Number.isNaN(n));
const STEP = args[0] === 90 ? 2 : 4;
const [PART, PARTS] = [args[1] ?? 0, args[2] ?? 1];

// half of the pieces were worn in the last 40 days, so freshness has something to measure
const closets: Item[][] = [1, 2].flatMap((seed) => {
  const all = syntheticCloset(seed);
  return Array.from({ length: STEP }, (_, k) => k).map((k) =>
    all.filter((_, i) => i % STEP === k).map((i) => ({ ...i, last_worn_date: rnd() < 0.5 ? new Date(NOW - (1 + Math.floor(rnd() * 40)) * DAY).toISOString().slice(0, 10) : null }) as Item)
  );
});
const ctxFor = (look: LookId, temperature: number, day = 0): RecommenderContext => ({
  ...lookContext(look), temperature, coldThreshold: 11, heatThreshold: 25, lightOuterwearMax: 18,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] }, wornHistory: [], now: NOW + day * DAY
});
const CASES = closets.flatMap((closet) => LOOKS.flatMap((l) => [5, 15, 20, 30].map((t) => ({ closet, look: l.id as LookId, t }))));
const isCore = (i: Item) => ['top', 'bottom', 'dress'].includes(i.category);
const core = (s: Suggestion) => s.items.filter(isCore).map((i) => i.id).sort((a, b) => a - b).join('-');
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
const judge = (items: Item[], ctx: RecommenderContext) => {
  const get = (c: string) => items.find((i) => i.category === c) ?? null;
  const dress = get('dress');
  return computeScore(ctx, dress ? null : get('top'), dress ?? get('bottom'), get('outerwear'), get('shoes'), !!dress);
};
const withWeights = <T>(w: Weights, f: () => T): T => {
  Object.assign(MAX_POINTS_LOOK, w);
  try { return f(); } finally { Object.assign(MAX_POINTS_LOOK, CURRENT); }
};
const lists = (w: Weights, day = 0) => withWeights(w, () => CASES.map(({ closet, look, t }) => { const c = ctxFor(look, t, day); return generateOutfitCombinations(filterItems(closet, c), c); }));

// everything the hard rules allow, with shoes and (when one is worn) an outer layer drawn at random
const pools = CASES.map(({ closet, look, t }) => {
  const ctx = ctxFor(look, t);
  const f = filterItems(closet, ctx);
  const of = (c: string) => f.filter((i) => i.category === c);
  const cores = [...of('top').flatMap((a) => of('bottom').map((b) => [a, b])), ...of('dress').map((d) => [d])];
  const draw = (base: Item[], c: string) => { const o = of(c).filter((x) => !typesClash([...base, x], look)); return o.length ? [...base, o[Math.floor(rnd() * o.length)]] : base; };
  return cores.filter((b) => !typesClash(b, look)).map((b) => draw(t <= 18 ? draw(b, 'outerwear') : b, 'shoes')).filter((b) => hasNeededPiece(b, getLook(look)) && isBoldEnough(b, getLook(look)));
});
const scoresOf = (w: Weights) => withWeights(w, () => pools.map((p, k) => p.map((items) => judge(items, ctxFor(CASES[k].look, CASES[k].t)))));
const ranks = (v: number[]) => { const o = v.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]); const r = Array(v.length).fill(0); for (let i = 0; i < o.length;) { let j = i; while (j < o.length && o[j][0] === o[i][0]) j++; for (let k = i; k < j; k++) r[o[k][1]] = (i + j - 1) / 2; i = j; } return r as number[]; };
const corr = (a: number[], b: number[]) => { const x = ranks(a), y = ranks(b), mx = mean(x), my = mean(y); let n = 0, p = 0, q = 0; x.forEach((v, i) => { n += (v - mx) * (y[i] - my); p += (v - mx) ** 2; q += (y[i] - my) ** 2; }); return p && q ? n / Math.sqrt(p * q) : NaN; };

const base = lists(CURRENT);
const baseScores = scoresOf(CURRENT);
const quality = (ls: Suggestion[][], n = 10) => mean(ls.flatMap((l, k) => l.slice(0, n).map((s) => judge(s.items, ctxFor(CASES[k].look, CASES[k].t)).total)));
const baseQuality = quality(base);
const baseFirst = quality(base, 3);
const kept = (ls: Suggestion[][], n = 10) => mean(ls.flatMap((l, k) => { const b = base[k].slice(0, n).map(core); return b.length ? [b.filter((x) => l.slice(0, n).map(core).includes(x)).length / b.length] : []; }));
const measure = (w: Weights) => {
  const ls = lists(w), sc = scoresOf(w);
  return { kept: kept(ls), first: kept(ls, 3), loss: baseQuality - quality(ls), loss3: baseFirst - quality(ls, 3), rank: mean(sc.map((s, k) => corr(s.map((x) => x.total), baseScores[k].map((x) => x.total))).filter((x) => !Number.isNaN(x))) };
};
const normalise = (w: Weights): Weights => { const sum = KEYS.reduce((a, k) => a + w[k], 0); return Object.fromEntries(KEYS.map((k) => [k, (w[k] * 100) / sum])) as Weights; };
const show = (name: string, m: { kept: number; first: number; loss: number; loss3: number; rank?: number }) =>
  console.log(`${name.padEnd(34)} ${(100 * m.kept).toFixed(0).padStart(4)}%   ${(100 * m.first).toFixed(0).padStart(4)}%   ${m.loss.toFixed(1).padStart(5)}   ${m.loss3.toFixed(1).padStart(5)}   ${m.rank === undefined ? '' : m.rank.toFixed(2)}`);

const share = (sc: ReturnType<typeof judge>[], k: keyof Weights) => `${((100 * mean(sc.map((s) => s[k]))) / CURRENT[k]).toFixed(0)}%`.padStart(5);
if (PART === 0) {
  const judged = base.map((l, i) => l.map((s) => judge(s.items, ctxFor(CASES[i].look, CASES[i].t))));
  const below = judged.flatMap((l, i) => l.slice(0, 3).map((s) => mean(baseScores[i].map((x) => (x.total < s.total ? 1 : x.total === s.total ? 0.5 : 0))))).filter((x) => !Number.isNaN(x));
  const all = baseScores.flat();
  console.log(`${closets.length} wardrobes of about ${closets[0].length} pieces, ${CASES.length} lists, ${base.flat().length} outfits; allowed outfits: ${all.length}`);
  console.log(`mean score: first three ${baseFirst.toFixed(1)}, whole list ${baseQuality.toFixed(1)}, random allowed outfit ${mean(all.map((s) => s.total)).toFixed(1)}; worst tenth of the allowed ones ${mean(all.map((s) => s.total).sort((x, y) => x - y).slice(0, all.length / 10)).toFixed(1)}`);
  console.log(`off-style: list ${(100 * mean(base.flat().map((s) => +s.scoreBreakdown.offStyle))).toFixed(0)}%, random ${(100 * mean(all.map((s) => +s.offStyle))).toFixed(0)}%; a suggestion among the first three beats ${(100 * mean(below)).toFixed(0)}% of the allowed outfits`);
  console.log('\nshare of the points reached: first three / whole list / random allowed outfit; spread of the points among the allowed outfits');
  for (const k of KEYS) {
    const spread = mean(baseScores.filter((p) => p.length > 1).map((p) => { const v = p.map((s) => s[k]); return Math.sqrt(mean(v.map((x) => (x - mean(v)) ** 2))); }));
    console.log(`  ${LABEL[k].padEnd(10)} ${String(CURRENT[k]).padStart(3)} points: ${share(judged.flatMap((l) => l.slice(0, 3)), k)} ${share(judged.flat(), k)} ${share(all, k)}   spread ${spread.toFixed(1)}`);
  }
  const tomorrow = lists(CURRENT, 1);
  console.log('\nweight set                           kept   first 3   loss  loss 3   rank');
  show('same weights, next day', { kept: kept(tomorrow), first: kept(tomorrow, 3), loss: baseQuality - quality(tomorrow), loss3: baseFirst - quality(tomorrow, 3) });
}
const sets: [string, Weights][] = [
  ...KEYS.flatMap((k) => [0.5, 1.5].map((f): [string, Weights] => [`${LABEL[k]} ${CURRENT[k]} x ${f}`, normalise({ ...CURRENT, [k]: CURRENT[k] * f })])),
  ['all equal', normalise(Object.fromEntries(KEYS.map((k) => [k, 1])) as Weights)],
  ['colour and look type swapped', { ...CURRENT, color: CURRENT.occasion, occasion: CURRENT.color }],
  ...KEYS.map((k): [string, Weights] => [`without ${LABEL[k]}`, normalise({ ...CURRENT, [k]: 0 })]),
  ...[0.2, 0.5].flatMap((range) => { const r = seededRandom(7 + range * 10); return Array.from({ length: 8 }, (_, i): [string, Weights] => [`all random +-${range * 100}% (${i + 1})`, normalise(Object.fromEntries(KEYS.map((k) => [k, CURRENT[k] * (1 - range + 2 * range * r())])) as Weights)]); })
];
sets.forEach(([name, w], i) => { if (i % PARTS === PART) show(name, measure(w)); });
