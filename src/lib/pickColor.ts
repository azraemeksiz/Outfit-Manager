/**
 * Colour picked from the photo (the eyedropper): the average of a small square around the
 * touched point. Transparent pixels (the removed background) do not count.
 * Returns null when the touched area is only background.
 */
export function sampleColor(
  data: Uint8ClampedArray | ArrayLike<number>,
  width: number,
  height: number,
  x: number,
  y: number,
  radius = 2
): string | null {
  if (!width || !height || data.length < width * height * 4) return null;
  const cx = Math.max(0, Math.min(width - 1, Math.round(x)));
  const cy = Math.max(0, Math.min(height - 1, Math.round(y)));
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let yy = Math.max(0, cy - radius); yy <= Math.min(height - 1, cy + radius); yy++) {
    for (let xx = Math.max(0, cx - radius); xx <= Math.min(width - 1, cx + radius); xx++) {
      const i = (yy * width + xx) * 4;
      if (data[i + 3] < 128) continue;
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
      n++;
    }
  }
  if (!n) return null;
  const hex = (v: number) => Math.round(v / n).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}
