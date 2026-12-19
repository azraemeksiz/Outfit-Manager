/**
 * Crops a photo without touching the file: the crop is written into the Cloudinary address
 * (".../upload/c_crop,.../v123/x.png"). The original stays on Cloudinary, so a crop can be changed or undone,
 * and the background removal does not run a second time.
 *
 * Margins are fractions (0..1) cut off each side. The crop is RELATIVE (fractions of the image, not pixels),
 * so it also works when another transformation (a smaller size) comes before it in the address.
 * Cloudinary keeps the aspect ratio when only a width or a height is given, so both are always written.
 */
export interface CropMargins {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export const NO_CROP: CropMargins = { top: 0, bottom: 0, left: 0, right: 0 };
/** At least this much of every side stays (a crop can never leave an empty picture). */
export const MIN_KEEP = 0.1;

const SEGMENT = /c_crop,g_north_west,x_([\d.]+),y_([\d.]+),w_([\d.]+),h_([\d.]+)\//;

export function isCropped(m: CropMargins): boolean {
  return m.top > 0 || m.bottom > 0 || m.left > 0 || m.right > 0;
}

/** Margins inside 0..1 that keep at least MIN_KEEP of the width and of the height. */
export function clampMargins(m: CropMargins): CropMargins {
  const lim = (v: number) => Math.min(1 - MIN_KEEP, Math.max(0, Number.isFinite(v) ? v : 0));
  const pair = (a: number, b: number): [number, number] => {
    const x = lim(a);
    const y = Math.min(lim(b), 1 - MIN_KEEP - x);
    return [x, Math.max(0, y)];
  };
  const [top, bottom] = pair(m.top, m.bottom);
  const [left, right] = pair(m.left, m.right);
  return { top, bottom, left, right };
}

/** The part of a picture inside the margins, in whole pixels (for cutting a photo before it is uploaded). */
export function cropRect(m: CropMargins, width: number, height: number): { x: number; y: number; w: number; h: number } {
  const c = clampMargins(m);
  const x = Math.round(c.left * width);
  const y = Math.round(c.top * height);
  return {
    x,
    y,
    w: Math.max(1, Math.round((1 - c.right) * width) - x),
    h: Math.max(1, Math.round((1 - c.bottom) * height) - y)
  };
}

// "1" would mean one pixel to Cloudinary, "1.0" means the whole side.
const fmt = (v: number) => {
  const s = String(Number(v.toFixed(4)));
  return s.includes('.') ? s : `${s}.0`;
};

/** The transformation that keeps the part inside the margins; null when nothing is cut off. */
export function cropSegment(m: CropMargins): string | null {
  if (!isCropped(m)) return null;
  const w = 1 - m.left - m.right;
  const h = 1 - m.top - m.bottom;
  return `c_crop,g_north_west,x_${fmt(m.left)},y_${fmt(m.top)},w_${fmt(w)},h_${fmt(h)}`;
}

/** The address without any crop (the original picture). */
export function originalUrl(url: string): string {
  return url.replace(SEGMENT, '');
}

/** The address with the given crop (replaces an earlier one); other addresses are returned unchanged. */
export function withCrop(url: string, m: CropMargins): string {
  if (!url.includes('/upload/')) return url;
  const base = originalUrl(url);
  const segment = cropSegment(m);
  return segment ? base.replace('/upload/', `/upload/${segment}/`) : base;
}

/** The margins an address is already cropped with (no crop: NO_CROP). */
export function readCrop(url: string): CropMargins {
  const hit = SEGMENT.exec(url);
  if (!hit) return { ...NO_CROP };
  const [x, y, w, h] = hit.slice(1).map(Number);
  return clampMargins({ left: x, top: y, right: 1 - x - w, bottom: 1 - y - h });
}

/**
 * For the outfit board (2026-12-15): the same picture with its empty border cut off (Cloudinary e_trim, after the
 * user's own crop), so a piece fills its place on the board instead of floating in transparent space.
 */
export function trimmedUrl(url: string): string {
  if (!url.includes('/upload/') || url.includes('/e_trim/')) return url;
  const crop = /\/upload\/(c_crop,[^/]+\/)?/.exec(url);
  return crop ? url.replace(crop[0], `${crop[0]}e_trim/`) : url;
}
