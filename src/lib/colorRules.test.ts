import { describe, expect, it } from 'vitest';
import { classifyHarmony, scoreOutfitColor } from './colorHarmony';
import { scoreOutfitColorForPalette } from './colorStyle';
import { getStyle } from './styles';
import type { Item } from './types';

/**
 * Plan v4 colour rules (sources: Schloss & Palmer 2011; O'Donovan et al. 2011, see SOURCES.md):
 * 1. Opposite colours are only a problem when BOTH are bright (bright red + bright green). When one of them is
 *    dark, muted or light (burgundy + emerald, yellow + lilac) the pair is fine. Maximalist forgives it anyway.
 * 2. Light-dark contrast between the pieces adds to the colour score.
 * 3. Several bright warm colours together (red + yellow) score a little lower than bright cool ones.
 */
let nextId = 1;
const piece = (color: string, category = 'top'): Item => ({ id: nextId++, name: color, category, selected_color: color, colors: [color] });
const score = (colors: string[]) => scoreOutfitColor(colors.map((c, i) => piece(c, ['top', 'bottom', 'shoes'][i] ?? 'top'))).score;
const harmony = (colors: string[]) => classifyHarmony(colors);

const BRIGHT_RED = '#d62828';
const BRIGHT_GREEN = '#28c040';
const BURGUNDY = '#7a1022';
const EMERALD = '#1f9e5c';
const YELLOW = '#f2c41c';
const LILAC = '#c8a2d8';
const BLUE = '#1f6feb';
const CYAN = '#1fb6eb';
const BLACK = '#111111';
const WHITE = '#f5f5f5';
const GREY = '#808080';

describe('opposite colours: only two bright ones are a problem', () => {
  it('bright red + bright green is a loud opposite pair', () => {
    expect(harmony([BRIGHT_RED, BRIGHT_GREEN])).toBe('complementary-loud');
  });

  it('burgundy (dark) + emerald and yellow + lilac (light) stay ordinary opposites', () => {
    expect(harmony([BURGUNDY, EMERALD])).toBe('complementary');
    expect(harmony([YELLOW, LILAC])).toBe('complementary');
  });

  it('the loud pair scores clearly below the softened ones', () => {
    expect(score([BURGUNDY, EMERALD]) - score([BRIGHT_RED, BRIGHT_GREEN])).toBeGreaterThanOrEqual(0.2);
    expect(score([YELLOW, LILAC]) - score([BRIGHT_RED, BRIGHT_GREEN])).toBeGreaterThanOrEqual(0.2);
  });

  it('Maximalist forgives the loud pair, Minimal does not', () => {
    const loud = [piece(BRIGHT_RED), piece(BRIGHT_GREEN, 'bottom')];
    expect(scoreOutfitColorForPalette(loud, getStyle('maximalist')!.palette).score).toBeGreaterThanOrEqual(0.8);
    expect(scoreOutfitColorForPalette(loud, getStyle('minimal')!.palette).score).toBeLessThan(0.6);
  });
});

describe('light-dark contrast', () => {
  it('black + white scores above grey + grey (both all neutral)', () => {
    expect(score([BLACK, WHITE])).toBeGreaterThan(score([GREY, GREY]));
  });

  it('it is a small term: an all-neutral outfit without contrast still scores well', () => {
    expect(score([GREY, GREY])).toBeGreaterThanOrEqual(0.8);
  });
});

describe('warm vs cool', () => {
  it('two bright warm neighbours (red + yellow) score below two bright cool neighbours (blue + cyan)', () => {
    expect(harmony([BRIGHT_RED, YELLOW])).toBe('analogous');
    expect(harmony([BLUE, CYAN])).toBe('analogous');
    expect(score([BRIGHT_RED, YELLOW])).toBeLessThan(score([BLUE, CYAN]));
  });
});
