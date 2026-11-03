// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, tick, unmount } from 'svelte';
import Page from './+page.svelte';

/** Wardrobe page: pieces without season/occasion tags are flagged and can be tagged one by one. */

const fake = vi.hoisted(() => ({
  items: [] as Record<string, unknown>[],
  updates: [] as { id: unknown; values: Record<string, unknown> }[],
  updateError: null as { message: string } | null
}));

vi.mock('$lib/supabase', () => {
  const query = () => {
    let pendingUpdate: Record<string, unknown> | null = null;
    const q: Record<string, unknown> = {
      select: () => q,
      order: () => Promise.resolve({ data: fake.items, error: null }),
      update: (values: Record<string, unknown>) => {
        pendingUpdate = values;
        return q;
      },
      eq: (column: string, value: unknown) => {
        if (pendingUpdate) {
          const values = pendingUpdate;
          pendingUpdate = null;
          fake.updates.push({ id: value, values });
          return Promise.resolve({ error: fake.updateError });
        }
        return q;
      }
    };
    return q;
  };
  return {
    supabase: {
      auth: { getUser: () => Promise.resolve({ data: { user: { id: 'u1' } } }) },
      from: query
    }
  };
});

const piece = (id: number, over: Record<string, unknown>) => ({
  id,
  name: `piece ${id}`,
  category: 'top',
  status: 'Clean',
  photo_url: null,
  selected_color: '#808080',
  colors: null,
  seasons: [],
  occasions: [],
  ...over
});

let app: ReturnType<typeof mount> | null = null;
const text = () => document.body.textContent?.replace(/\s+/g, ' ') ?? '';
const buttonWith = (t: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === t) as HTMLButtonElement;
const press = async (t: string) => {
  const b = buttonWith(t);
  expect(b, `button "${t}"`).toBeTruthy();
  b.click();
  await tick();
};
const waitForText = (t: string | RegExp) =>
  vi.waitFor(() => (typeof t === 'string' ? expect(text()).toContain(t) : expect(text()).toMatch(t)));

async function open() {
  app = mount(Page, { target: document.body });
  await waitForText('My Wardrobe');
}

beforeEach(() => {
  fake.updates = [];
  fake.updateError = null;
});

afterEach(() => {
  if (app) unmount(app);
  app = null;
  document.body.innerHTML = '';
});

describe('Wardrobe page: untagged pieces', () => {
  it('shows no banner when every piece has a season and an occasion', async () => {
    fake.items = [piece(1, { seasons: ['summer'], occasions: ['Casual'] })];
    await open();
    await waitForText('piece 1');
    expect(text()).not.toContain('need tags');
  });

  it('flags untagged pieces: a banner with the count, and "Needs tags" on the card instead of a fake "All Season"', async () => {
    fake.items = [
      piece(1, { seasons: ['summer'], occasions: ['Casual'] }),
      piece(2, {}),
      piece(3, { seasons: ['winter'], occasions: [] })
    ];
    await open();
    await waitForText('2 pieces need tags');
    expect(text()).toContain('Needs tags');
    expect(text()).not.toContain('All Season');
  });

  it('quick tagging: choose a season and an occasion, save, and the next untagged piece appears', async () => {
    fake.items = [piece(2, { name: 'first' }), piece(3, { name: 'second' })];
    await open();
    await waitForText('2 pieces need tags');
    await press('Tag them now');
    await waitForText('first');

    await press('Summer');
    await press('Casual');
    await press('Save & next');

    await vi.waitFor(() => expect(fake.updates.length).toBe(1));
    expect(fake.updates[0].id).toBe(2);
    expect(fake.updates[0].values).toEqual({ seasons: ['summer'], occasions: ['Casual'] });
    await waitForText('second');
    expect(text()).toContain('1 left');

    await press('Winter');
    await press('Formal');
    await press('Save & next');
    await waitForText('All tagged');
    expect(fake.updates.map((u) => u.id)).toEqual([2, 3]);
  });

  it('will not save without both a season and an occasion', async () => {
    fake.items = [piece(2, { name: 'first' })];
    await open();
    await waitForText('Tag them now');
    await press('Tag them now');
    await waitForText('first');
    await press('Summer');
    await press('Save & next');
    await waitForText('Pick at least one occasion.');
    expect(fake.updates.length).toBe(0);
  });

  it('skipping moves on without saving; when nothing is left it says how many were skipped', async () => {
    fake.items = [piece(2, { name: 'only' })];
    await open();
    await waitForText('Tag them now');
    await press('Tag them now');
    await waitForText('only');
    await press('Skip');
    await waitForText('1 skipped');
    expect(fake.updates.length).toBe(0);
  });

  it('a failed save keeps the piece on screen and shows the error', async () => {
    fake.items = [piece(2, { name: 'first' })];
    fake.updateError = { message: 'boom' };
    await open();
    await waitForText('Tag them now');
    await press('Tag them now');
    await waitForText('first');
    await press('Winter');
    await press('Party');
    await press('Save & next');
    await waitForText('boom');
    expect(text()).toContain('first');
  });
});
