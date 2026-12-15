// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import Page from './+page.svelte';

/** Create outfit (2026-12-16): tap pieces, they appear on the white outfit board, save. No emoji, no drag and drop. */
const fake = vi.hoisted(() => ({
  items: [
    { id: 1, name: 'White tee', category: 'top', photo_url: 'https://res.cloudinary.com/x/image/upload/v1/a.png', status: 'Clean' },
    { id: 2, name: 'Blue jeans', category: 'bottom', photo_url: 'https://res.cloudinary.com/x/image/upload/v1/b.png', status: 'Clean' },
    { id: 3, name: 'Red dress', category: 'dress', photo_url: null, selected_color: '#c00', status: 'Clean' },
    { id: 4, name: 'Dirty shirt', category: 'top', photo_url: null, status: 'Dirty' }
  ] as Record<string, unknown>[],
  inserts: [] as unknown[],
  goto: vi.fn()
}));

vi.mock('$lib/supabase', () => {
  const q: Record<string, unknown> = {};
  Object.assign(q, {
    select: () => q,
    eq: () => q,
    order: async () => ({ data: fake.items, error: null }),
    insert: async (rows: unknown) => {
      fake.inserts.push(rows);
      return { error: null };
    }
  });
  return { supabase: { auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) }, from: () => q } };
});
vi.mock('$app/navigation', () => ({ goto: fake.goto }));

let app: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (app) unmount(app);
  app = null;
  document.body.innerHTML = '';
  fake.inserts = [];
});

const settle = async () => {
  for (let i = 0; i < 6; i++) await tick();
};
const piece = (name: string) => document.querySelector(`[data-piece="${name}"]`) as HTMLElement | null;
const board = () => document.querySelector('[data-testid="create-board"]') as HTMLElement;

async function open() {
  app = mount(Page, { target: document.body });
  await settle();
}

describe('create outfit page', () => {
  it('shows only clean pieces and no emoji', async () => {
    await open();
    expect(piece('White tee')).not.toBeNull();
    expect(piece('Dirty shirt')).toBeNull();
    expect(/[\u{1F300}-\u{1FAFF}]/u.test(document.body.textContent ?? '')).toBe(false);
  });

  it('puts tapped pieces on the white board and lists them', async () => {
    await open();
    piece('White tee')!.click();
    piece('Blue jeans')!.click();
    await settle();
    expect(board().querySelectorAll('[data-area]').length).toBe(2);
    expect(board().textContent).not.toContain('Tap pieces');
    expect(document.querySelector('[aria-label="Remove White tee"]')).not.toBeNull();
  });

  it('a dress replaces top and bottom, and a piece can be taken off again', async () => {
    await open();
    piece('White tee')!.click();
    piece('Red dress')!.click();
    await settle();
    expect(document.querySelector('[aria-label="Remove White tee"]')).toBeNull();
    (document.querySelector('[aria-label="Remove Red dress"]') as HTMLElement).click();
    await settle();
    expect(board().textContent).toContain('Tap pieces');
  });

  it('saves the outfit with its pieces', async () => {
    await open();
    piece('White tee')!.click();
    piece('Blue jeans')!.click();
    const name = document.querySelector('#outfit-name') as HTMLInputElement;
    name.value = 'Monday';
    name.dispatchEvent(new Event('input'));
    flushSync();
    await settle();
    const save = [...document.querySelectorAll('button')].find((b) => /save outfit/i.test(b.textContent ?? ''))!;
    save.click();
    await settle();
    const rows = fake.inserts[0] as { name: string; item_list: { id: number }[] }[];
    expect(rows[0].name).toBe('Monday');
    expect(rows[0].item_list.map((i) => i.id).sort()).toEqual([1, 2]);
  });
});
