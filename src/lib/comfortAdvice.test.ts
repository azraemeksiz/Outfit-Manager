import { describe, expect, it } from 'vitest';
import { limitAdvice } from './comfortAdvice';
import type { FeedbackEntry } from './personal';

/**
 * K4 (2026-12-14): the app learns how the user feels the temperature from "not for today's weather" with
 * "I'd be cold" / "I'd be too warm", and the temperature of that day. When the same thing happened at least twice,
 * it proposes a change of one personal limit; it never changes a setting by itself.
 * Limits here: coat below 10, light jacket up to 17, warm above 24.
 */
const NOW = new Date('2026-04-15T12:00:00').getTime();
const limits = { coldThreshold: 10, lightOuterwearMax: 17, heatThreshold: 24 };
const daysAgo = (n: number) => new Date(NOW - n * 86400000).toISOString();
const WEARING = {
  none: [],
  jacket: [{ id: 3, category: 'outerwear', type: 'denim-jacket' }],
  coat: [{ id: 4, category: 'outerwear', type: 'coat' }]
};
/** What the outfit had on top follows from the limits of that day, as the app would have suggested it. */
const onTop = (t: number) => (t < 10 ? 'coat' : t <= 17 ? 'jacket' : 'none');
const felt = (feel: 'cold' | 'warm', temperature: number, ago = 1, wearing: keyof typeof WEARING = onTop(temperature)): FeedbackEntry => ({
  signal: 'dislike',
  reason: 'weather',
  feel,
  temperature,
  look: 'everyday',
  outfit_key: `k${temperature}${ago}`,
  items: [{ id: 1, category: 'top', type: 'tshirt' }, { id: 2, category: 'bottom', type: 'jeans' }, ...WEARING[wearing]],
  created_at: daysAgo(ago)
});

describe('a proposal to change a personal limit', () => {
  it('nothing after one cold day: one day says little', () => {
    expect(limitAdvice([felt('cold', 19)], limits, NOW)).toBeNull();
  });

  it('cold twice without a jacket (19 and 20 °C): a light jacket up to 20 °C', () => {
    expect(limitAdvice([felt('cold', 19), felt('cold', 20, 3)], limits, NOW)).toEqual({
      setting: 'light', from: 17, to: 20, count: 2, feel: 'cold'
    });
  });

  it('cold twice with only a light jacket (12 and 13 °C): a coat from 14 °C down', () => {
    expect(limitAdvice([felt('cold', 12), felt('cold', 13, 2)], limits, NOW)).toEqual({
      setting: 'cold', from: 10, to: 14, count: 2, feel: 'cold'
    });
  });

  it('too warm twice with a light jacket (15 and 16 °C): no jacket from 15 °C up', () => {
    expect(limitAdvice([felt('warm', 15), felt('warm', 16, 2)], limits, NOW)).toEqual({
      setting: 'light', from: 17, to: 14, count: 2, feel: 'warm'
    });
  });

  it('too warm twice in coat weather (7 and 8 °C): a coat only below 7 °C', () => {
    expect(limitAdvice([felt('warm', 7), felt('warm', 8, 2)], limits, NOW)).toEqual({
      setting: 'cold', from: 10, to: 7, count: 2, feel: 'warm'
    });
  });

  it('too warm twice without a jacket (21 and 22 °C): warm from 21 °C', () => {
    expect(limitAdvice([felt('warm', 21), felt('warm', 22, 2)], limits, NOW)).toEqual({
      setting: 'heat', from: 24, to: 21, count: 2, feel: 'warm'
    });
  });

  it('the proposal keeps the limits in order (coat <= light jacket <= warm)', () => {
    const a = limitAdvice([felt('cold', 23), felt('cold', 23.6, 2)], limits, NOW)!;
    expect(a.setting).toBe('light');
    expect(a.to).toBeLessThanOrEqual(limits.heatThreshold);
  });

  it('feedback older than 60 days does not count', () => {
    expect(limitAdvice([felt('cold', 19, 90), felt('cold', 20, 80)], limits, NOW)).toBeNull();
  });

  it('a day already covered by the current limits is not counted again (after the change was made)', () => {
    const now = { coldThreshold: 10, lightOuterwearMax: 20, heatThreshold: 24 };
    expect(limitAdvice([felt('cold', 19), felt('cold', 20, 3)], now, NOW)).toBeNull();
  });

  it('a dislike without a feeling or a temperature (older rows) is ignored', () => {
    const old = { ...felt('cold', 19), feel: undefined, temperature: undefined };
    expect(limitAdvice([old, old], limits, NOW)).toBeNull();
  });
});
