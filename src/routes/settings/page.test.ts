// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { mount, tick, unmount } from 'svelte';
import Page from './+page.svelte';

/** 2026-12-16: Settings shows who is signed in and has a sign-out button. */
const fake = vi.hoisted(() => ({ signOut: vi.fn(async () => ({ error: null })) }));

vi.mock('$lib/supabase', () => {
  const q: Record<string, unknown> = {};
  Object.assign(q, {
    select: () => q,
    eq: () => Object.assign(Promise.resolve({ data: [], error: null }), q),
    single: async () => ({ data: null, error: null })
  });
  return {
    supabase: {
      auth: { getUser: async () => ({ data: { user: { id: 'u1', email: 'someone@example.com' } } }), signOut: fake.signOut },
      from: () => q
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
