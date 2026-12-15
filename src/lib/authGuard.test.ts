import { describe, expect, it } from 'vitest';
import { PUBLIC_ROUTES, needsLogin } from './authGuard';

/** 2026-12-16: a visitor who is not signed in is sent to the login page instead of seeing empty app pages. */
describe('needsLogin', () => {
  it('sends a signed-out visitor on an app page to the login page', () => {
    for (const path of ['/', '/wardrobe', '/wardrobe/edit/5', '/suggest', '/outfits', '/calendar', '/settings', '/laundry'])
      expect(needsLogin(path, false)).toBe(true);
  });

  it('lets a signed-out visitor use the login, register and password pages', () => {
    for (const path of PUBLIC_ROUTES) expect(needsLogin(path, false)).toBe(false);
    expect(needsLogin('/login/', false)).toBe(false);
  });

  it('never redirects a signed-in user', () => {
    for (const path of ['/', '/suggest', '/login']) expect(needsLogin(path, true)).toBe(false);
  });
});
