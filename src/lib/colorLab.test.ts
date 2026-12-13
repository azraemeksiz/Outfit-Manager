import { describe, expect, it } from 'vitest';
import { labOf } from './colorLab';

describe('CIELAB conversion', () => {
  it('white is L 100, black L 0, grey has no chroma', () => {
    expect(labOf('#ffffff')!.L).toBeCloseTo(100, 0);
    expect(labOf('#000000')!.L).toBeCloseTo(0, 0);
    expect(labOf('#808080')!.C).toBeLessThan(0.5);
  });

  it('pure sRGB red matches the reference values (L 53.2, a 80.1, b 67.2)', () => {
    const red = labOf('#ff0000')!;
    expect(red.L).toBeCloseTo(53.2, 0);
    expect(red.a).toBeCloseTo(80.1, 0);
    expect(red.b).toBeCloseTo(67.2, 0);
  });

  it('cannot read nonsense', () => {
    expect(labOf('red')).toBeNull();
  });
});
