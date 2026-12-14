import { describe, expect, it } from 'vitest';
import { comfortZones, lightJacketLimit } from './comfortZones';

describe('light jacket weather', () => {
  it('is the user\'s own limit when one is saved', () => {
    expect(lightJacketLimit(6, 25, 18)).toBe(18);
    expect(lightJacketLimit(11, 25, 13)).toBe(13);
  });

  it('stays between the cold and the heat threshold', () => {
    expect(lightJacketLimit(11, 17, 20)).toBe(17);
    expect(lightJacketLimit(11, 25, 8)).toBe(11);
  });

  it('without a saved limit starts at five degrees above the cold threshold', () => {
    expect(lightJacketLimit(14, 25)).toBe(19);
    expect(lightJacketLimit(11, 25)).toBe(16);
  });

  it('never goes past the heat threshold', () => {
    expect(lightJacketLimit(23, 25)).toBe(25);
  });
});

describe('comfort zones', () => {
  it('follow each other without overlapping', () => {
    expect(comfortZones(14, 25)).toEqual([
      '❄️ Below 14°C → Warm coat and boots',
      '🧥 14–19°C → Light jacket',
      '🌤️ 19–25°C → No jacket',
      '☀️ Above 25°C → Warm'
    ]);
  });

  it('leave the jacket-free zone out when the light jacket reaches the heat threshold', () => {
    expect(comfortZones(22, 25)).toEqual(['❄️ Below 22°C → Warm coat and boots', '🧥 22–25°C → Light jacket', '☀️ Above 25°C → Warm']);
  });
});
