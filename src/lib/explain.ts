import type { HarmonyType } from './colorHarmony';
import type { Suggestion } from './types';

/**
 * "Why this outfit": up to three short, plain sentences built from the score, so the user sees the reasons instead
 * of points per criterion. Each sentence is said only when that part scored well; the order is weather, colours,
 * a piece not worn for a while, the learned taste, the look.
 */
export const MAX_REASONS = 3;
/** A part counts as a reason from this share of its points. */
const GOOD_SHARE = 0.8;
/** Below this the colours are not praised. */
const COLOUR_SHARE = 0.7;

const COLOUR_WORDS: Partial<Record<HarmonyType, string>> = {
  neutral: 'Only neutral colours, easy to wear.',
  accent: 'Neutral colours with one colour that stands out.',
  monochrome: 'Shades of one colour.',
  analogous: 'Colours that sit next to each other on the colour wheel.',
  complementary: 'Two opposite colours that balance each other.'
};

/** Looks without favoured garment types: "every piece suits" says nothing there. */
const OPEN_LOOKS = ['Maximalist', 'Indoor'];
const share = (got: number, max: number) => (max > 0 ? got / max : 0);
const DAY = 86400000;

export function explainOutfit(
  s: Suggestion,
  opts: { temperature: number | null; lookLabel: string; now?: number }
): string[] {
  const b = s.scoreBreakdown;
  const now = opts.now ?? Date.now();
  const lines: string[] = [];

  if (opts.temperature !== null && !s.outerwearMissing && b.max.weather > 0 && share(b.weather, b.max.weather) >= GOOD_SHARE) {
    const jacket = s.items.find((i) => i.category === 'outerwear');
    lines.push(jacket ? `Right for ${opts.temperature}°C, with your ${jacket.name}.` : `Right for ${opts.temperature}°C.`);
  }

  const colourWords = b.colorHarmony ? COLOUR_WORDS[b.colorHarmony] : undefined;
  if (colourWords && share(b.color, b.max.color) >= COLOUR_SHARE) lines.push(colourWords);

  if (share(b.history, b.max.history) >= GOOD_SHARE) {
    const main = s.items.filter((i) => i.category !== 'shoes');
    const never = main.find((i) => !i.last_worn_date);
    if (never) lines.push(`You haven't worn your ${never.name} yet.`);
    else {
      const oldest = [...main].sort((x, y) => String(x.last_worn_date).localeCompare(String(y.last_worn_date)))[0];
      // whole calendar days: both days at local noon, so the time of day never changes the count
      const today = new Date(now);
      today.setHours(12, 0, 0, 0);
      const days = oldest?.last_worn_date ? Math.round((today.getTime() - new Date(oldest.last_worn_date + 'T12:00:00').getTime()) / DAY) : 0;
      if (oldest && days >= 7) lines.push(`You haven't worn your ${oldest.name} for ${days} days.`);
    }
  }

  if (b.personal > 0) lines.push('Close to what you usually wear.');

  // only when every piece is one the look favours (full points), and not for looks that favour nothing in particular
  if (b.max.occasion > 0 && b.occasion >= b.max.occasion && !OPEN_LOOKS.includes(opts.lookLabel)) lines.push(`Every piece suits ${opts.lookLabel}.`);

  return lines.slice(0, MAX_REASONS);
}
