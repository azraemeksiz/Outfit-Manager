// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import Page from './+page.svelte';

/**
 * Registering (2026-12-15): with email confirmation turned off in Supabase, signUp already returns a session,
 * so the new user goes straight into the app; with confirmation on, the page asks them to check their email.
 */
const fake = vi.hoisted(() => ({ session: null as unknown, goto: vi.fn() }));

vi.mock('$lib/supabase', () => ({
  supabase: { auth: { signUp: async () => ({ data: { user: { id: 'u1' }, session: fake.session }, error: null }) } }
}));
vi.mock('$app/navigation', () => ({ goto: fake.goto }));

let app: ReturnType<typeof mount> | null = null;
afterEach(() => {
  if (app) unmount(app);
  app = null;
  document.body.innerHTML = '';
  fake.goto.mockReset();
});

async function register() {
  app = mount(Page, { target: document.body });
  await tick();
  const [email, password, confirm] = [...document.querySelectorAll('input')] as HTMLInputElement[];
  for (const [input, value] of [[email, 'a@b.c'], [password, 'secret1'], [confirm, 'secret1']] as const) {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }
  flushSync();
  const button = [...document.querySelectorAll('button')].find((b) => /create|sign up|register/i.test(b.textContent ?? ''))!;
  button.click();
  for (let i = 0; i < 5; i++) await tick();
}

describe('register page', () => {
  it('goes straight to the home page when signUp returns a session (confirmation off)', async () => {
    fake.session = { access_token: 't' };
    await register();
    expect(fake.goto).toHaveBeenCalledWith('/');
    expect(document.body.textContent).not.toContain('check your email');
  });

  it('asks to check the email when there is no session yet (confirmation on)', async () => {
    fake.session = null;
    await register();
    expect(fake.goto).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('check your email');
  });
});
