// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { mount, unmount } from 'svelte';
import LookPicker from './LookPicker.svelte';
import { LOOKS } from '$lib/looks';

let app: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (app) unmount(app);
  app = null;
  document.body.innerHTML = '';
});

/** 2026-12-16: all looks are visible at once in a grid, nothing scrolls sideways. */
it('shows every look in a grid that does not scroll sideways', () => {
  app = mount(LookPicker, { target: document.body, props: { look: LOOKS[0].id } });
  const group = document.querySelector('[role="radiogroup"]') as HTMLElement;
  expect(group.querySelectorAll('[role="radio"]').length).toBe(LOOKS.length);
  expect(group.className).toContain('grid');
  expect(group.className).not.toContain('overflow-x');
});
