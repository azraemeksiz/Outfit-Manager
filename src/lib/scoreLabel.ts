/** Words and colours for a suggestion's total score (0..100). */

export const SCORE_EXCELLENT = 85;
export const SCORE_GOOD = 70;
export const SCORE_FAIR = 50;

export function scoreLabel(score: number): string {
  if (score >= SCORE_EXCELLENT) return 'Excellent';
  if (score >= SCORE_GOOD) return 'Good';
  if (score >= SCORE_FAIR) return 'Fair';
  return 'Low';
}

export function scoreBadgeColor(score: number): string {
  if (score >= SCORE_EXCELLENT) return 'bg-emerald-50 text-emerald-600';
  if (score >= SCORE_GOOD) return 'bg-pink-50 text-pink-500';
  if (score >= SCORE_FAIR) return 'bg-amber-50 text-amber-600';
  return 'bg-gray-50 text-gray-500';
}
