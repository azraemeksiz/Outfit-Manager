// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { mount, unmount } from 'svelte';
import OutfitBoard from './OutfitBoard.svelte';

/** The outfit board (2026-12-15): top above bottom on the left, jacket right, shoes bottom right; a dress fills the left. */
let app: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (app) unmount(app);
  app = null;
  document.body.innerHTML = '';
});
const p = (id: number, category: string) => ({ id, name: category, category, photo_url: `https://x/${category}.png` });
const areaOf = (alt: string) => (document.querySelector(`img[alt="${alt}"]`)?.parentElement as HTMLElement | null)?.style.gridArea;

describe('outfit board', () => {
  it('places every piece in its area', () => {
    app = mount(OutfitBoard, { target: document.body, props: { items: [p(1, 'top'), p(2, 'bottom'), p(3, 'outerwear'), p(4, 'shoes')] } });
    expect(['top', 'bottom', 'outerwear', 'shoes'].map(areaOf)).toEqual(['top', 'bottom', 'outer', 'shoes']);
    expect(document.querySelector('.board')?.classList.contains('has-dress')).toBe(false);
  });
  it('a dress takes the whole left side; pieces without a photo show their colour', () => {
    app = mount(OutfitBoard, { target: document.body, props: { items: [p(1, 'dress'), { id: 4, name: 'boots', category: 'shoes', selected_color: '#111111' }] } });
    expect(areaOf('dress')).toBe('dress');
    expect(document.querySelector('.board')?.classList.contains('has-dress')).toBe(true);
    expect(document.querySelector('[title="boots"]')).toBeTruthy();
  });
});
