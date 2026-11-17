// Diagnostic (plan v4 / S3): on one typed closet, what does each look put on top?
// Run: npx vite-node scripts/lookCompare.ts
import { GARMENT_TYPES, suggestedTags } from '../src/lib/garmentTypes';
import { LOOKS, lookContext } from '../src/lib/looks';
import { filterItems, generateOutfitCombinations } from '../src/lib/recommender';
import type { Item } from '../src/lib/types';

let id = 1;
const fits: Record<string, string> = { hoodie: 'loose', sweatpants: 'loose', jeans: 'regular', trousers: 'regular', tshirt: 'regular', shirt: 'slim', knit: 'regular', leggings: 'slim', tank: 'slim', skirt: 'regular', shorts: 'regular', longsleeve: 'slim' };
const closet: Item[] = Object.entries(GARMENT_TYPES).flatMap(([category, list]) =>
  (list ?? []).map((t) => ({
    id: id++, name: t.id, category, type: t.id, status: 'Clean', seasons: ['all-season'], occasions: [],
    is_patterned: false, selected_color: '#808080', fit: category === 'shoes' ? null : (fits[t.id] ?? 'regular')
  }))
);
void suggestedTags;
const tops: Record<string, Set<string>> = {};
for (const look of LOOKS) {
  const ctx = { ...lookContext(look.id), temperature: 18, coldThreshold: 15, heatThreshold: 25, userProfile: { patternAffinity: 0.5, colorAffinities: [] }, wornHistory: [], now: Date.parse('2026-04-15') };
  const res = generateOutfitCombinations(filterItems(closet, ctx), ctx, 5);
  tops[look.id] = new Set(res.map((s) => s.items.map((i) => i.name).join('+')));
  console.log(`\n${look.label}:`);
  for (const s of res) console.log(`  ${s.score}  ${s.items.map((i) => i.name).join(' + ')}  (look ${s.scoreBreakdown.occasion}/10, fit ${s.scoreBreakdown.silhouette}/${s.scoreBreakdown.max.silhouette})`);
}
const overlap = [...tops.everyday].filter((x) => tops.streetwear.has(x)).length;
console.log(`\nEveryday vs Streetwear top-5 overlap: ${overlap}/5`);
console.log(`Smart vs Formal top-5 overlap: ${[...tops.smart].filter((x) => tops.formal.has(x)).length}/5`);
console.log(`Smart vs Everyday top-5 overlap: ${[...tops.smart].filter((x) => tops.everyday.has(x)).length}/5`);
