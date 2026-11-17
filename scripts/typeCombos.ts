// Diagnostic: how does the CURRENT recommender score every top x bottom pair of typed pieces?
// All pieces share one neutral colour, so colour/pattern cannot explain a difference: whatever differs comes from
// tags, weather and (not yet) the garment type. Run: npx vite-node scripts/typeCombos.ts
import { GARMENT_TYPES, suggestedTags } from '../src/lib/garmentTypes';
import { computeScore } from '../src/lib/recommender';
import type { RecommenderContext } from '../src/lib/recommender';
import type { Item } from '../src/lib/types';

let id = 1;
const piece = (category: string, typeId: string): Item => {
  const t = suggestedTags(typeId);
  return { id: id++, name: typeId, category, type: typeId, status: 'Clean', seasons: t.seasons, occasions: t.occasions, is_patterned: false, selected_color: '#808080' };
};
const typed = (cat: 'top' | 'bottom' | 'shoes' | 'outerwear') => (GARMENT_TYPES[cat] ?? []).map((t) => piece(cat, t.id));

const ctx = (occasion: string, temp: number, style: RecommenderContext['style']): RecommenderContext => ({
  occasion, temperature: temp, coldThreshold: 15, heatThreshold: 25, style,
  userProfile: { patternAffinity: 0.5, colorAffinities: [] }, wornHistory: [], now: new Date('2026-04-15T12:00:00').getTime()
});

const tops = typed('top');
const bottoms = typed('bottom');
const sneakers = piece('shoes', 'sneakers');
const only = ['tshirt', 'shirt', 'knit', 'hoodie'];
const onlyB = ['leggings', 'jeans', 'trousers', 'sweatpants', 'shorts', 'skirt'];

for (const [occasion, style] of [['Casual', 'everyday'], ['', null]] as const) {
  console.log(`\n=== occasion "${occasion || 'Any'}", style ${style ?? 'none'}, 20 C, sneakers; total score (0-100) ===`);
  console.log('top \ bottom'.padEnd(12) + onlyB.map((b) => b.padStart(11)).join(''));
  for (const t of tops.filter((x) => only.includes(x.name))) {
    const row = onlyB.map((b) => {
      const bottom = bottoms.find((x) => x.name === b)!;
      return String(computeScore(ctx(occasion, 20, style), t, bottom, null, sneakers).total).padStart(11);
    });
    console.log(t.name.padEnd(12) + row.join(''));
  }
}
// One more thing: which type pairs score exactly the same?
const c = ctx('', 20, 'everyday');
const a = computeScore(c, tops.find((x) => x.name === 'tshirt')!, bottoms.find((x) => x.name === 'leggings')!, null, sneakers);
const b = computeScore(c, tops.find((x) => x.name === 'shirt')!, bottoms.find((x) => x.name === 'sweatpants')!, null, sneakers);
console.log('\nleggings+tshirt vs sweatpants+shirt (Any, everyday):', a.total, b.total, a.total === b.total ? 'IDENTICAL' : 'different');
