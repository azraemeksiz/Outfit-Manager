// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount, unmount } from 'svelte';
import Page from './+page.svelte';

/** The laundry page (2026-12-15): every dirty piece in one place, washed one by one or all at once. */
const fake = vi.hoisted(() => ({
  items: [] as Record<string, unknown>[],
  updates: [] as { row: Record<string, unknown>; ids: number[] }[]
}));

vi.mock('$lib/supabase', () => {
  const query = () => {
    let result: unknown = { data: fake.items, error: null };
    let pending: Record<string, unknown> | null = null;
    const q: Record<string, unknown> = {
      select: () => q,
      eq: (col: string, v: number) => {
        if (pending && col === 'id') fake.updates.push({ row: pending, ids: [v] });
        return q;
      },
      in: (col: string, v: number[]) => {
        if (pending && col === 'id') fake.updates.push({ row: pending, ids: v });
        return q;
      },
      order: () => q,
      update: (row: Record<string, unknown>) => {
        pending = row;
        result = { data: null, error: null };
        return q;
      },
      then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => Promise.resolve(result).then(resolve, reject)
    };
    return q;
  };
  return { supabase: { auth: { getUser: () => Promise.resolve({ data: { user: { id: 'u1' } } }) }, from: query } };
});

const piece = (id: number, name: string, status: string | null) => ({ id, name, category: 'top', status, photo_url: null });
let app: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (app) unmount(app);
  app = null;
  document.body.innerHTML = '';
});
const text = () => document.body.textContent?.replace(/\s+/g, ' ') ?? '';
const buttons = (t: string) => [...document.querySelectorAll('button')].filter((b) => b.textContent?.replace(/\s+/g, ' ').includes(t));

describe('Laundry page', () => {
  it('lists dirty pieces (also the old "in the laundry" and "drying" ones), not the clean ones', async () => {
    fake.items = [piece(1, 'white tee', 'Dirty'), piece(2, 'jeans', 'Laundry'), piece(3, 'knit', 'Drying'), piece(4, 'shirt', 'Clean'), piece(5, 'skirt', null)];
    app = mount(Page, { target: document.body });
    await vi.waitFor(() => expect(text()).toContain('white tee'));
    expect(text()).toContain('jeans');
    expect(text()).toContain('knit');
    expect(text()).not.toContain('shirt');
    expect(text()).not.toContain('skirt');
    expect(text()).toContain('3 pieces to wash');
  });

  it('one piece is marked washed and leaves the list', async () => {
    fake.items = [piece(1, 'white tee', 'Dirty'), piece(2, 'jeans', 'Dirty')];
    fake.updates = [];
    app = mount(Page, { target: document.body });
    await vi.waitFor(() => expect(text()).toContain('white tee'));
    buttons('Washed')[0].click();
    await vi.waitFor(() => expect(fake.updates).toEqual([{ row: { status: 'Clean' }, ids: [1] }]));
    await vi.waitFor(() => expect(text()).not.toContain('white tee'));
    expect(text()).toContain('1 piece to wash');
  });

  it('everything is washed at once', async () => {
    fake.items = [piece(1, 'white tee', 'Dirty'), piece(2, 'jeans', 'Laundry')];
    fake.updates = [];
    app = mount(Page, { target: document.body });
    await vi.waitFor(() => expect(text()).toContain('white tee'));
    buttons('Everything is washed')[0].click();
    await vi.waitFor(() => expect(fake.updates).toEqual([{ row: { status: 'Clean' }, ids: [1, 2] }]));
    await vi.waitFor(() => expect(text()).toContain('Nothing to wash'));
  });
});
