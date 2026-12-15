// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cached, clearCache, readCache, writeCache } from './cache';

describe('cache while the app is open', () => {
  beforeEach(() => clearCache());

  it('loads once, then answers from the cache until it is too old', async () => {
    const load = vi.fn(async () => 7);
    expect(await cached('w', 1000, load)).toBe(7);
    expect(await cached('w', 1000, load)).toBe(7);
    expect(load).toHaveBeenCalledTimes(1);
    expect(readCache('w', 1000, Date.now() + 5000)).toBeNull();
  });
  it('keeps the value in sessionStorage (a reload in the same tab)', () => {
    writeCache('n', { total: 3 }, 100);
    expect(JSON.parse(sessionStorage.getItem('cache:n')!).value).toEqual({ total: 3 });
  });
  it('a failed load (null) is not cached', async () => {
    const load = vi.fn(async () => null);
    await cached('p', 1000, load);
    await cached('p', 1000, load);
    expect(load).toHaveBeenCalledTimes(2);
  });
});
