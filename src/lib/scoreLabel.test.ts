import { describe, expect, it } from 'vitest';
import { scoreLabel } from './scoreLabel';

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

});
