import { describe, expect, it } from 'vitest';
import { sampleColor } from './pickColor';

/** Solid image of w x h pixels; `fn` returns [r, g, b, a] for a pixel. */
function image(w: number, h: number, fn: (x: number, y: number) => [number, number, number, number]) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b, a] = fn(x, y);
      data.set([r, g, b, a], (y * w + x) * 4);
    }
  }
  return data;
}

describe('sampleColor (colour picked from the photo)', () => {
  it('returns the colour under the finger as hex', () => {
    const data = image(20, 20, () => [200, 100, 50, 255]);
    expect(sampleColor(data, 20, 20, 10, 10)).toBe('#c86432');
  });

  it('averages a small area, so one noisy pixel does not decide the colour', () => {
    const data = image(20, 20, (x, y) => (x === 10 && y === 10 ? [0, 0, 0, 255] : [100, 100, 100, 255]));
    const hex = sampleColor(data, 20, 20, 10, 10, 2)!;
    const r = parseInt(hex.slice(1, 3), 16);
    expect(r).toBeGreaterThan(90); // barely moved by the single black pixel
    expect(r).toBeLessThan(100);
  });

  it('ignores transparent pixels (the removed background)', () => {
    // left half garment, right half cut-out
    const data = image(20, 20, (x) => (x < 10 ? [30, 60, 90, 255] : [255, 255, 255, 0]));
    expect(sampleColor(data, 20, 20, 9, 10, 3)).toBe('#1e3c5a');
  });

  it('returns null when only the removed background is under the finger', () => {
    const data = image(20, 20, () => [255, 255, 255, 0]);
    expect(sampleColor(data, 20, 20, 10, 10)).toBeNull();
  });

  it('works at the edges of the picture and with coordinates outside it', () => {
    const data = image(10, 10, () => [10, 20, 30, 255]);
    expect(sampleColor(data, 10, 10, 0, 0, 2)).toBe('#0a141e');
    expect(sampleColor(data, 10, 10, 9, 9, 2)).toBe('#0a141e');
    expect(sampleColor(data, 10, 10, -5, 50, 2)).toBe('#0a141e');
  });

  it('returns null for an empty image', () => {
    expect(sampleColor(new Uint8ClampedArray(0), 0, 0, 0, 0)).toBeNull();
  });
});
