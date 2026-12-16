// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, tick, unmount } from 'svelte';
import Page from './+page.svelte';

/** 2026-12-16: "Another date" on a suggestion opens the calendar with ?assign=<outfit id>; one tap on a day plans it. */
const fake = vi.hoisted(() => ({
  inserts: [] as { table: string; rows: unknown }[],
  outfits: [{ id: 7, name: 'Suggested Outfit', item_list: [{ id: 1, name: 'White tee', category: 'top', photo_url: null }] }]
}));

vi.mock('$lib/supabase', () => {
  const chain = (table: string) => {
    const result = { data: table === 'outfits' ? fake.outfits : [], error: null };
    const q: Record<string, unknown> = {};
    for (const k of ['select', 'eq', 'gte', 'lte', 'order', 'update']) q[k] = () => q;
    q.insert = async (rows: unknown) => {
      fake.inserts.push({ table, rows });
      return { error: null };
    };
    q.then = (res: (v: unknown) => unknown) => Promise.resolve(result).then(res);
    return q;
  };
  return { supabase: { auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) }, from: chain } };
});

let app: ReturnType<typeof mount> | null = null;
beforeEach(() => (fake.inserts = []));
afterEach(() => {
  if (app) unmount(app);
  app = null;
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
});

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const text = () => document.body.textContent?.replace(/\s+/g, ' ') ?? '';

describe('calendar: plan an outfit from a suggestion', () => {
  it('asks for a day and plans the outfit with one tap', async () => {
    history.replaceState(null, '', '/calendar?assign=7');
    app = mount(Page, { target: document.body });
    await vi.waitFor(() => expect(text()).toContain('Choose a day for this outfit'));
    const day = iso(new Date(new Date().getFullYear(), new Date().getMonth(), 15));
    (document.querySelector(`[data-date="${day}"]`) as HTMLButtonElement).click();
    await vi.waitFor(() => expect(fake.inserts).toHaveLength(1));
    expect(fake.inserts[0]).toMatchObject({ table: 'calendar_entries', rows: [{ user_id: 'u1', date: day, outfit_id: 7 }] });
    await tick();
    expect(text()).not.toContain('Choose a day for this outfit');
    expect(location.search).toBe('');
  });

  it('without ?assign the calendar works as before', async () => {
    app = mount(Page, { target: document.body });
    await vi.waitFor(() => expect(text()).toContain('Calendar'));
    expect(text()).not.toContain('Choose a day for this outfit');
  });
});
