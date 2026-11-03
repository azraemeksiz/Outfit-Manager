import { describe, expect, it } from 'vitest';
import { scoreBadgeColor, scoreLabel } from './scoreLabel';

describe('score labels (S1: Excellent >= 85, Good >= 70, Fair >= 50)', () => {
  it.each([
    [100, 'Excellent'],
    [85, 'Excellent'],
    [84, 'Good'],
    [70, 'Good'],
    [69, 'Fair'],
    [50, 'Fair'],
    [49, 'Low'],
    [0, 'Low']
  ])('%i is %s', (score, label) => {
    expect(scoreLabel(score)).toBe(label);
  });

  it('the badge colour follows the same boundaries', () => {
    expect(scoreBadgeColor(85)).toBe(scoreBadgeColor(100));
    expect(scoreBadgeColor(70)).toBe(scoreBadgeColor(84));
    expect(scoreBadgeColor(50)).toBe(scoreBadgeColor(69));
    expect(scoreBadgeColor(84)).not.toBe(scoreBadgeColor(85));
    expect(scoreBadgeColor(69)).not.toBe(scoreBadgeColor(70));
    expect(scoreBadgeColor(49)).not.toBe(scoreBadgeColor(50));
  });
});
