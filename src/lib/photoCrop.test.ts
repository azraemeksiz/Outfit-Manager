import { describe, expect, it } from 'vitest';
import { NO_CROP, clampMargins, cropRect, cropSegment, isCropped, originalUrl, readCrop, withCrop } from './photoCrop';
import { flatPhotoUrl } from './typeGuess';

const URL = 'https://res.cloudinary.com/demo/image/upload/v1777478729/outfix/abc.png';

describe('cropSegment', () => {
  it('is null when nothing is cut off', () => {
    expect(cropSegment(NO_CROP)).toBeNull();
    expect(isCropped(NO_CROP)).toBe(false);
  });

  it('keeps the part inside the margins, as fractions of the image (not pixels)', () => {
    // 30% off the bottom: width stays 1.0, height 0.7. Both w and h are always given
    // (Cloudinary keeps the aspect ratio when only one is).
    expect(cropSegment({ top: 0, bottom: 0.3, left: 0, right: 0 })).toBe('c_crop,g_north_west,x_0.0,y_0.0,w_1.0,h_0.7');
    expect(cropSegment({ top: 0.1, bottom: 0, left: 0.05, right: 0.15 })).toBe(
      'c_crop,g_north_west,x_0.05,y_0.1,w_0.8,h_0.9'
    );
  });
});

describe('withCrop / readCrop / originalUrl', () => {
  const m = { top: 0, bottom: 0.3, left: 0.1, right: 0.1 };

  it('puts the crop right after /upload/ and reads it back', () => {
    const cropped = withCrop(URL, m);
    expect(cropped).toBe(
      'https://res.cloudinary.com/demo/image/upload/c_crop,g_north_west,x_0.1,y_0.0,w_0.8,h_0.7/v1777478729/outfix/abc.png'
    );
    const back = readCrop(cropped);
    expect(back.bottom).toBeCloseTo(0.3, 3);
    expect(back.left).toBeCloseTo(0.1, 3);
    expect(back.right).toBeCloseTo(0.1, 3);
    expect(back.top).toBeCloseTo(0, 3);
  });

  it('replaces an earlier crop instead of stacking a second one', () => {
    const again = withCrop(withCrop(URL, m), { top: 0.2, bottom: 0, left: 0, right: 0 });
    expect(again.match(/c_crop/g)?.length).toBe(1);
    expect(readCrop(again).top).toBeCloseTo(0.2, 3);
  });

  it('no crop gives back the original address', () => {
    expect(withCrop(withCrop(URL, m), NO_CROP)).toBe(URL);
    expect(originalUrl(withCrop(URL, m))).toBe(URL);
    expect(readCrop(URL)).toEqual(NO_CROP);
  });

  it('leaves addresses that are not Cloudinary alone', () => {
    expect(withCrop('blob:http://localhost/abc', m)).toBe('blob:http://localhost/abc');
  });

  it('still works when the type model asks Cloudinary for a small white-background JPEG', () => {
    // The crop is relative, so the order of the transformations does not matter.
    expect(flatPhotoUrl(withCrop(URL, m))).toContain('/upload/b_white,w_448,f_jpg/c_crop,g_north_west,');
  });
});

describe('clampMargins', () => {
  it('never keeps less than a tenth of the image and never goes negative', () => {
    const c = clampMargins({ top: 0.7, bottom: 0.7, left: -1, right: 2 });
    expect(c.top + c.bottom).toBeLessThanOrEqual(0.9 + 1e-9);
    expect(c.left).toBe(0);
    expect(c.left + c.right).toBeLessThanOrEqual(0.9 + 1e-9);
    expect(c.top).toBeGreaterThanOrEqual(0);
  });

  it('leaves sensible margins as they are', () => {
    const m = { top: 0.1, bottom: 0.2, left: 0, right: 0.05 };
    expect(clampMargins(m)).toEqual(m);
  });
});

describe('trimmedUrl (outfit board)', () => {
  it('cuts the empty border, after the own crop; other addresses stay', async () => {
    const { trimmedUrl } = await import('./photoCrop');
    expect(trimmedUrl('https://res.cloudinary.com/a/image/upload/v1/x.png')).toBe('https://res.cloudinary.com/a/image/upload/e_trim/v1/x.png');
    expect(trimmedUrl('https://res.cloudinary.com/a/image/upload/c_crop,g_north_west,x_0.1,y_0.0,w_0.8,h_1.0/v1/x.png')).toBe(
      'https://res.cloudinary.com/a/image/upload/c_crop,g_north_west,x_0.1,y_0.0,w_0.8,h_1.0/e_trim/v1/x.png'
    );
    expect(trimmedUrl('https://example.com/x.png')).toBe('https://example.com/x.png');
    const once = trimmedUrl('https://res.cloudinary.com/a/image/upload/v1/x.png');
    expect(trimmedUrl(once)).toBe(once);
  });
});

describe('cropRect (a photo cut before the upload)', () => {
  it('is the whole picture without a frame', () => {
    expect(cropRect(NO_CROP, 1080, 2400)).toEqual({ x: 0, y: 0, w: 1080, h: 2400 });
  });
  it('is the part inside the frame, in whole pixels, never outside the picture', () => {
    expect(cropRect({ top: 0.25, bottom: 0.25, left: 0.1, right: 0.4 }, 1000, 2000)).toEqual({ x: 100, y: 500, w: 500, h: 1000 });
    const r = cropRect({ top: 0.333, bottom: 0.333, left: 0.9, right: 0.9 }, 333, 777);
    expect(r.w).toBeGreaterThan(0);
    expect(r.x + r.w).toBeLessThanOrEqual(333);
    expect(r.y + r.h).toBeLessThanOrEqual(777);
  });
});
