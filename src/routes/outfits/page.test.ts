// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount, tick, unmount } from 'svelte';
import Page from './+page.svelte';

/** Editing a saved outfit (2026-12-14): tap a piece, pick a replacement (best match first), save. */
const fake = vi.hoisted(() => ({
  items: [] as Record<string, unknown>[],
  outfits: [] as Record<string, unknown>[],
  updates: [] as { table: string; row: Record<string, unknown> }[]
}));

vi.mock('$lib/supabase', () => {
  const query = (table: string) => {
    let result: unknown = { data: table === 'items' ? fake.items : table === 'outfits' ? fake.outfits : null, error: null };
    const q: Record<string, unknown> = {
      select: () => q,
      eq: () => q,
      order: () => q,
      update: (row: Record<string, unknown>) => {
        fake.updates.push({ table, row });
        result = { data: null, error: null };
        return q;
      },
      then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => Promise.resolve(result).then(resolve, reject)
    };
    return q;
  };
  return { supabase: { auth: { getUser: () => Promise.resolve({ data: { user: { id: 'u1' } } }) }, from: query } };
});

const piece = (id: number, name: string, category: string, type: string, color: string, over: Record<string, unknown> = {}) => ({
  id, name, category, type, selected_color: color, colors: [color], fit: category === 'shoes' ? null : 'regular',
  seasons: ['all-season'], status: 'Clean', occasions: [], is_patterned: false, photo_url: null, ...over
});

let app: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (app) unmount(app);
  app = null;
  document.body.innerHTML = '';
});
const text = () => document.body.textContent?.replace(/\s+/g, ' ') ?? '';
const button = (t: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.replace(/\s+/g, ' ').includes(t)) as HTMLButtonElement;
const click = async (t: string) => {
  const b = button(t);
  expect(b, t).toBeTruthy();
  b.click();
  await tick();
};

describe('Outfits page: editing a saved outfit', () => {
  it('replaces the jacket with another one and saves the outfit', async () => {
    fake.items = [
      piece(1, 'white tee', 'top', 'tshirt', '#f5f5f5'),
      piece(2, 'navy jeans', 'bottom', 'jeans', '#1b2a4a'),
      piece(3, 'denim jacket', 'outerwear', 'denim-jacket', '#4a6fa5'),
      piece(4, 'beige trench', 'outerwear', 'trench', '#d9c3a0'),
      piece(5, 'white sneakers', 'shoes', 'sneakers', '#f5f5f5')
    ];
    fake.outfits = [{ id: 10, name: 'Monday', item_list: [1, 2, 3, 5].map((id) => ({ id, name: fake.items[id - 1].name, category: fake.items[id - 1].category })) }];
    fake.updates = [];
    app = mount(Page, { target: document.body });
    await vi.waitFor(() => expect(text()).toContain('Monday'));
    await click('Edit');
    await click('denim jacket');
    expect(text()).toContain('Instead of denim jacket');
    await click('beige trench');
    await click('Save changes');
    await vi.waitFor(() => expect(fake.updates.length).toBe(1));
    const saved = (fake.updates[0].row.item_list as { id: number }[]).map((i) => i.id);
    expect(saved.sort()).toEqual([1, 2, 4, 5]);
  });

  it('a jacket can be removed from the outfit', async () => {
    fake.updates = [];
    app = mount(Page, { target: document.body });
    await vi.waitFor(() => expect(text()).toContain('Monday'));
    await click('Edit');
    await click('denim jacket');
    await click('Remove denim jacket');
    await click('Save changes');
    await vi.waitFor(() => expect(fake.updates.length).toBe(1));
    expect((fake.updates[0].row.item_list as { id: number }[]).map((i) => i.id).sort()).toEqual([1, 2, 5]);
  });
});
