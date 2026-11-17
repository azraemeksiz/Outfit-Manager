import { describe, expect, it } from 'vitest';
import { STYLES, getStyle, paletteForStyle, patternScoreForStyle } from './styles';
import { DEFAULT_HARMONY_SCORES, scoreOutfitColor } from './colorHarmony';
import { scoreOutfitColorForPalette } from './colorStyle';
import type { Item } from './types';

const piece = (color: string): Item => ({ id: 1, name: 'x', category: 'top', selected_color: color });

const neutral = [piece('#000000'), piece('#ffffff')];
const complementary = [piece('#d62828'), piece('#28d6d6')];
const clash = [piece('#d62828'), piece('#28d628'), piece('#2828d6')];

describe('style tables', () => {
  it('defines the seven styles with unique ids (formal added for the Formal look, plan v4)', () => {
    expect(STYLES.map((s) => s.id)).toEqual(['minimal', 'smart', 'streetwear', 'everyday', 'sporty', 'maximalist', 'formal']);
  });

  it('gives every style a pattern profile, all values sensible', () => {
    for (const style of STYLES) {
      const { plain, free, half } = style.pattern;
      expect(plain, style.id).toBeGreaterThan(0);
      expect(plain, style.id).toBeLessThanOrEqual(1);
      expect(free, style.id).toBeGreaterThanOrEqual(0);
      expect(half, style.id).toBeGreaterThan(0);
    }
  });

  it('pattern tolerance differs: minimal dislikes patterns, maximalist likes them', () => {
    expect(patternScoreForStyle('minimal', 0)).toBeGreaterThan(patternScoreForStyle('minimal', 2));
    expect(patternScoreForStyle('maximalist', 2)).toBeGreaterThan(patternScoreForStyle('maximalist', 0));
    expect(patternScoreForStyle('minimal', 2)).toBeLessThan(patternScoreForStyle('maximalist', 2));
  });

  it('the more print, the lower the score for a calm style (no longer capped at 2 pieces)', () => {
    expect(patternScoreForStyle('sporty', 5)).toBeLessThan(patternScoreForStyle('sporty', 2));
  });

  it('vivid colour: streetwear and maximalist take it, minimal does not, sporty is in between', () => {
    const vivid = (id: Parameters<typeof getStyle>[0]) => getStyle(id)!.palette.vivid;
    expect(vivid('streetwear')).toBeGreaterThan(vivid('sporty'));
    expect(vivid('sporty')).toBeGreaterThan(vivid('minimal'));
    expect(vivid('maximalist')).toBeGreaterThan(vivid('minimal'));
  });

  it('neutral share: minimal wants the most neutral, maximalist the least (and caps it)', () => {
    const minNeutral = Math.min(...STYLES.map((s) => s.palette.neutralMin));
    const maxNeutral = Math.max(...STYLES.map((s) => s.palette.neutralMin));
    expect(getStyle('maximalist')!.palette.neutralMin).toBe(minNeutral);
    expect(getStyle('minimal')!.palette.neutralMin).toBe(maxNeutral);
    expect(getStyle('maximalist')!.palette.neutralMax).toBeLessThan(1);
  });

  it('clash is forgiven most by maximalist and not at all by minimal', () => {
    const clashOf = (id: Parameters<typeof getStyle>[0]) => getStyle(id)!.palette.clash;
    expect(clashOf('maximalist')).toBe(Math.max(...STYLES.map((s) => s.palette.clash)));
    expect(clashOf('minimal')).toBe(0);
  });

  it('gives every style a silhouette table, all five types, values in (0, 1]', () => {
    for (const style of STYLES) {
      expect(Object.keys(style.silhouetteScores).sort()).toEqual(['contrast', 'fitted', 'oversized', 'regular', 'relaxed']);
      for (const v of Object.values(style.silhouetteScores)) {
        expect(v, style.id).toBeGreaterThan(0);
        expect(v, style.id).toBeLessThanOrEqual(1);
      }
    }
  });

  it('silhouette preference differs: streetwear likes oversized, Everyday and minimal like regular', () => {
    expect(getStyle('streetwear')!.silhouetteScores.oversized).toBeGreaterThan(getStyle('streetwear')!.silhouetteScores.fitted);
    const e = getStyle('everyday')!.silhouetteScores;
    expect(e.regular).toBeGreaterThanOrEqual(Math.max(...Object.values(e)));
    expect(e.regular).toBeGreaterThan(e.oversized);
    const m = getStyle('minimal')!.silhouetteScores;
    expect(m.regular).toBeGreaterThanOrEqual(Math.max(...Object.values(m)));
  });

  it('streetwear accepts regular fits too: only fitted is clearly disliked', () => {
    const s = getStyle('streetwear')!.silhouetteScores;
    expect(s.regular).toBeGreaterThanOrEqual(0.75);
    expect(s.oversized).toBeGreaterThan(s.regular);
    expect(s.fitted).toBeLessThan(s.regular);
  });

  it('maximalist: silhouettes are nearly equal, looser ones slightly ahead', () => {
    const s = getStyle('maximalist')!.silhouetteScores;
    const values = Object.values(s);
    expect(Math.max(...values) - Math.min(...values)).toBeLessThanOrEqual(0.2);
    expect(s.oversized).toBeGreaterThan(s.fitted);
    expect(s.relaxed).toBeGreaterThan(s.regular);
  });

  it('sporty accepts a neutral base with a pop of colour', () => {
    const p = getStyle('sporty')!.palette;
    expect(p.neutralMin).toBeLessThanOrEqual(0.6);
    expect(p.vivid).toBeGreaterThanOrEqual(0.6);
  });

  it('no style scores any silhouette below 0.1, and a pattern score is never 0', () => {
    for (const style of STYLES) {
      expect(Math.min(...Object.values(style.silhouetteScores)), style.id).toBeGreaterThanOrEqual(0.1);
      for (const load of [0, 1, 2, 4, 8]) expect(patternScoreForStyle(style.id, load), `${style.id} ${load}`).toBeGreaterThan(0);
    }
  });

  it('returns no palette (universal rules only) when no style is selected', () => {
    expect(paletteForStyle(null)).toBeNull();
    expect(paletteForStyle(undefined)).toBeNull();
    expect(getStyle(null)).toBeNull();
  });
});

describe('style-dependent colour scoring', () => {
  const score = (items: Item[], style: Parameters<typeof paletteForStyle>[0]) =>
    scoreOutfitColorForPalette(items, paletteForStyle(style)).score;

  it('minimal prefers neutral over clashing by a wide margin', () => {
    expect(score(neutral, 'minimal') - score(clash, 'minimal')).toBeGreaterThan(0.6);
  });

  it('maximalist prefers colourful over all-neutral', () => {
    expect(score(complementary, 'maximalist')).toBeGreaterThan(score(neutral, 'maximalist'));
  });

  it('the same clashing outfit scores higher for maximalist than for minimal', () => {
    expect(score(clash, 'maximalist')).toBeGreaterThan(score(clash, 'minimal'));
  });

  it('without a style only the universal harmony table is used', () => {
    // the universal score (harmony type + light-dark contrast, plan v4), no style layer on top
    expect(score(neutral, null)).toBe(scoreOutfitColor(neutral).score);
    expect(score(neutral, null)).toBeGreaterThanOrEqual(DEFAULT_HARMONY_SCORES.neutral * 0.85);
  });
});
