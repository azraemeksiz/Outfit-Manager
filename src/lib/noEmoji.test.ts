import { describe, expect, it } from 'vitest';

/** 2026-12-16: no picture emoji anywhere in the pages; line icons from Icon.svelte instead. A plain ✓ is allowed. */
const pages = import.meta.glob('../routes/**/*.svelte', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2728}\u{2B50}]/u;

describe('pages without emoji', () => {
  it('finds the pages', () => expect(Object.keys(pages).length).toBeGreaterThan(10));
  for (const [file, text] of Object.entries(pages))
    it(file, () => {
      const bad = text.split('\n').map((line, i) => [i + 1, line] as const).filter(([, line]) => EMOJI.test(line));
      expect(bad.map(([n, line]) => `${n}: ${line.trim()}`)).toEqual([]);
    });
});
