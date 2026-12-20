// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, tick, unmount } from 'svelte';
import Page from './+page.svelte';

/** 2026-12-16: Settings shows who is signed in and has a sign-out button. */
const fake = vi.hoisted(() => ({
  signOut: vi.fn(async () => ({ error: null })),
  feedback: [] as unknown[],
  items: [] as unknown[],
  calendar: [] as unknown[],
  updates: [] as Record<string, unknown>[],
  updateError: null as { message: string } | null
}));

vi.mock('$lib/supabase', () => {
  const query = (table: string) => {
  const q: Record<string, unknown> = {};
  const rows = () => (table === 'items' ? fake.items : table === 'calendar_entries' ? fake.calendar : fake.feedback);
  Object.assign(q, {
    select: () => q,
    eq: () => Object.assign(Promise.resolve({ data: rows(), error: null }), q),
    gte: () => q,
    lte: () => Promise.resolve({ data: rows(), error: null }),
    update: (row: Record<string, unknown>) => {
      fake.updates.push(row);
      return { eq: async () => ({ error: fake.updateError }) };
    },
    single: async () => ({ data: null, error: null })
  });
  return q;
  };
  return {
    supabase: {
      auth: { getUser: async () => ({ data: { user: { id: 'u1', email: 'someone@example.com' } } }), signOut: fake.signOut },
      from: query
    }
  };
});

let app: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (app) unmount(app);
  app = null;
  document.body.innerHTML = '';
});

it('shows the signed-in email and signs out', async () => {
  const assign = vi.fn();
  vi.stubGlobal('location', { ...window.location, assign });
  app = mount(Page, { target: document.body });
  await vi.waitFor(() => expect(document.body.textContent).toContain('someone@example.com'));
  const button = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Sign out')!;
  expect(button).toBeTruthy();
  button.click();
  await vi.waitFor(() => expect(fake.signOut).toHaveBeenCalled());
  await tick();
  expect(assign).toHaveBeenCalledWith('/login');
  vi.unstubAllGlobals();
});

it('a piece worn again and again in the calendar is listed as a favourite', async () => {
  const day = (n: number) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const list = [{ id: 1, name: 'x', category: 'top' }, { id: 2, name: 'y', category: 'bottom' }];
  fake.items = [{ id: 1, name: 'pink sweater', category: 'top', selected_color: '#f27ab5' }];
  fake.calendar = [3, 8, 13].map((n) => ({ date: day(n), is_worn: true, outfits: { item_list: list } }));
  app = mount(Page, { target: document.body });
  await vi.waitFor(() => expect(document.body.textContent).toContain('A favourite of yours: pink sweater'));
  fake.items = [];
  fake.calendar = [];
});

describe('what the app has learned can be removed', () => {
  const piece = (id: number, category: string, color: string) => ({ id, category, type: null, selected_color: color, colors: [color] });
  const remove = () => document.querySelector<HTMLButtonElement>('[aria-label="Remove: You do not like burgundy with olive"]')!;
  beforeEach(() => {
    fake.updates = [];
    fake.updateError = null;
    fake.feedback = [{ signal: 'dislike', reason: 'colours', colours: ['#5a141c', '#5a5a3a'], look: 'everyday', outfit_key: '1-2', created_at: new Date(Date.now() - 1000).toISOString(), items: [piece(1, 'top', '#5a141c'), piece(2, 'bottom', '#5a5a3a')] }];
  });
  it('× takes it off the list and saves that at once', async () => {
    app = mount(Page, { target: document.body });
    await vi.waitFor(() => expect(remove()).toBeTruthy());
    remove().click();
    await vi.waitFor(() => expect(fake.updates).toHaveLength(1));
    expect(Object.keys(fake.updates[0].taste_edits as object)).toEqual(['shade:#5a141c+#5a5a3a']);
    expect(document.body.textContent).not.toContain('burgundy with olive');
  });
  it('before the database change: says what to run and keeps it', async () => {
    fake.updateError = { message: "Could not find the 'taste_edits' column of 'profiles'" };
    app = mount(Page, { target: document.body });
    await vi.waitFor(() => expect(remove()).toBeTruthy());
    remove().click();
    await vi.waitFor(() => expect(document.body.textContent).toContain('20261219_taste_edits.sql'));
    expect(remove()).toBeTruthy();
  });
});
