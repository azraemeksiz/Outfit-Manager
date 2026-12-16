// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { mount, unmount } from 'svelte';
import PhotoTips from './PhotoTips.svelte';

let app: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (app) unmount(app);
  app = null;
  document.body.innerHTML = '';
});

/** 2026-12-16: short tips for a photo the background removal handles well, including shop photos without a model. */
it('gives the photo tips, the shop photo one included', () => {
  app = mount(PhotoTips, { target: document.body });
  const text = document.body.textContent ?? '';
  expect(document.querySelectorAll('li').length).toBeGreaterThanOrEqual(3);
  expect(text).toMatch(/one piece/i);
  expect(text).toMatch(/without a model/i);
});
