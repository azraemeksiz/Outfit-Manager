/** sRGB hex colours in CIELAB (D65): lightness L*, chroma C*ab and hue angle, used to grade how typical a colour is. */

export interface Lab {
  L: number;
  a: number;
  b: number;
  /** Chroma C*ab: 0 for grey, about 130 for the most saturated sRGB colours. */
  C: number;
  /** Hue angle h_ab in degrees, 0..360. */
  h: number;
}

const labCache = new Map<string, Lab | null>();

/** sRGB hex (D65) to CIELAB; null when the hex cannot be read. */
export function labOf(hex: string): Lab | null {
  if (labCache.has(hex)) return labCache.get(hex) ?? null;
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) {
    labCache.set(hex, null);
    return null;
  }
  const n = parseInt(m[1], 16);
  const lin = (v: number) => {
    v /= 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = [lin((n >> 16) & 255), lin((n >> 8) & 255), lin(n & 255)];
  const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
  const L = 116 * f(Y) - 16;
  const a = 500 * (f(X) - f(Y));
  const bb = 200 * (f(Y) - f(Z));
  let h = (Math.atan2(bb, a) * 180) / Math.PI;
  if (h < 0) h += 360;
  const lab = { L, a, b: bb, C: Math.hypot(a, bb), h };
  if (labCache.size > 2000) labCache.clear();
  labCache.set(hex, lab);
  return lab;
}
