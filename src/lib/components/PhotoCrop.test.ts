// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount, tick, unmount } from 'svelte';
import PhotoCrop from './PhotoCrop.svelte';

/** Cropping by dragging the sides of a frame (2026-12-15). */
let app: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (app) unmount(app);
  app = null;
  document.body.innerHTML = '';
});

const pointer = (type: string, x: number, y: number) => {
  const e = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
  return e;
};

describe('photo crop', () => {
  it('dragging the bottom side up to 80% cuts away the lowest 20%; Apply sends it', async () => {
    const applied = vi.fn();
    app = mount(PhotoCrop, {
      target: document.body,
      props: { src: 'https://res.cloudinary.com/a/image/upload/v1/x.png' },
      events: { apply: (e: CustomEvent) => applied(e.detail) }
    });
    await tick(); // the drag listeners are attached after the first update
    const area = document.querySelector('.crop-area') as HTMLElement;
    area.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 400, right: 200, bottom: 400, x: 0, y: 0, toJSON: () => ({}) });
    document.querySelector('[data-side="bottom"]')!.dispatchEvent(pointer('pointerdown', 100, 400));
    window.dispatchEvent(pointer('pointermove', 100, 320));
    window.dispatchEvent(pointer('pointerup', 100, 320));
    await tick();
    [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Apply')!.click();
    expect(applied).toHaveBeenCalledTimes(1);
    expect(applied.mock.calls[0][0].bottom).toBeCloseTo(0.2, 5);
    expect(applied.mock.calls[0][0].top).toBe(0);
  });

  it('opens above the tab bar, so its buttons are never hidden', () => {
    app = mount(PhotoCrop, { target: document.body, props: { src: 'https://x/y.png' } });
    expect(document.querySelector('[role="dialog"]')?.className).toContain('z-[300]');
  });

  /** 2026-12-16: a tall photo (screenshot, full-length shot) fits the screen height, so the bottom side can be reached. */
  it('fits a tall photo to the visible screen height', () => {
    app = mount(PhotoCrop, { target: document.body, props: { src: 'https://x/y.png' } });
    const img = document.querySelector('.crop-area img') as HTMLImageElement;
    expect(img.className).toMatch(/max-h-\[calc\(100dvh/);
    expect((document.querySelector('.crop-area') as HTMLElement).className).toContain('w-fit');
  });

  /** 2026-12-19: the add form frames a photo before the upload, with its own words and the earlier frame. */
  it('starts with a given frame and uses the given button words', async () => {
    const applied = vi.fn();
    app = mount(PhotoCrop, {
      target: document.body,
      props: { src: 'blob:x', start: { top: 0.1, bottom: 0.2, left: 0, right: 0 }, applyLabel: 'Use this part', wholeLabel: 'Use whole photo' },
      events: { apply: (e: CustomEvent) => applied(e.detail) }
    });
    const button = (label: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
    button('Use this part')!.click();
    expect(applied.mock.calls[0][0]).toEqual({ top: 0.1, bottom: 0.2, left: 0, right: 0 });
    button('Reset')!.click();
    await tick();
    expect(button('Use whole photo')).toBeTruthy();
  });
});
