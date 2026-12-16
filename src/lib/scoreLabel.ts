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

