// A reproducible synthetic wardrobe for the analyses in this folder (not used by the app).
// 182 pieces of 31 garment types, colours drawn from a fixed palette (neutrals more often), 15% prints.
import { GARMENT_TYPES } from '../src/lib/garmentTypes';
import { colourName } from '../src/lib/lookColors';
import type { Item } from '../src/lib/types';

export function seededRandom(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const COLORS: [string, number][] = [
  ['#111111', 14], ['#f5f5f5', 12], ['#808080', 7], ['#1b2a4a', 6], ['#d9c3a0', 6], ['#5a3a22', 3], ['#4a6fa5', 8], ['#6b6b3a', 3],
  ['#d62828', 4], ['#f2c41c', 3], ['#f28c28', 2], ['#2a9d3f', 3], ['#2f6fd6', 4], ['#7b3fc4', 2], ['#e85d9a', 3], ['#f7b6c8', 3],
  ['#6e1a2a', 3], ['#a3b8a0', 2], ['#c7a3a8', 2]
];
const COUNTS: Record<string, number> = {
  tshirt: 16, longsleeve: 10, 'dressy-top': 6, shirt: 12, knit: 14, hoodie: 7, tank: 7,
  jeans: 12, trousers: 6, 'casual-trousers': 8, sweatpants: 5, shorts: 6, skirt: 6, 'tailored-skirt': 3, leggings: 3,
  'casual-dress': 7, 'smart-dress': 5, 'evening-dress': 2,
  blazer: 4, coat: 4, puffer: 3, 'denim-jacket': 3, 'leather-jacket': 2, cardigan: 6,
  sneakers: 7, heels: 3, flats: 3, loafers: 3, boots: 4, sandals: 3, slippers: 2
};

export function syntheticCloset(seed = 12345): Item[] {
  const rnd = seededRandom(seed);
  const pick = <T>(pairs: [T, number][]): T => {
    const total = pairs.reduce((a, [, w]) => a + w, 0);
    let r = rnd() * total;
    for (const [v, w] of pairs) if ((r -= w) <= 0) return v;
    return pairs[pairs.length - 1][0];
  };
  const info = new Map<string, { category: string; seasons?: string[] }>();
  for (const [category, list] of Object.entries(GARMENT_TYPES)) for (const t of list ?? []) info.set(t.id, { category, seasons: t.seasons });
  let id = 1;
  const closet: Item[] = [];
  for (const [type, n] of Object.entries(COUNTS)) {
    const { category, seasons } = info.get(type)!;
    for (let k = 0; k < n; k++) {
      const color = pick(COLORS);
      const patterned = category !== 'shoes' && rnd() < 0.15;
      closet.push({
        id: id++,
        name: `${colourName(color)} ${type}${patterned ? ' (print)' : ''}`,
        category,
        type,
        selected_color: color,
        colors: patterned ? [color, pick(COLORS)] : [color],
        fit: category === 'shoes' ? null : pick<string>([['slim', 3], ['regular', 5], ['loose', 3]]),
        seasons: seasons ?? ['all-season'],
        status: 'Clean',
        occasions: [],
        is_patterned: patterned,
        last_worn_date: null
      });
    }
  }
  return closet;
}
