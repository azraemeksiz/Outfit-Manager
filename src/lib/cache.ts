/**
 * A small cache that lives while the app is open (2026-12-15): switching tabs no longer fetches the weather, the
 * place name and the home numbers again each time. Kept in memory and in sessionStorage, so it also survives a
 * page reload in the same tab, and it is gone when the tab is closed.
 */
interface Entry<T> {
  at: number;
  value: T;
}

const memory = new Map<string, Entry<unknown>>();

function stored<T>(key: string): Entry<T> | null {
  const hit = memory.get(key) as Entry<T> | undefined;
  if (hit) return hit;
  try {
    const raw = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(`cache:${key}`) : null;
    if (!raw) return null;
    const entry = JSON.parse(raw) as Entry<T>;
    memory.set(key, entry);
    return entry;
  } catch {
    return null;
  }
}

/** The value saved under `key` if it is younger than `maxAgeMs`, else null. */
export function readCache<T>(key: string, maxAgeMs: number, now = Date.now()): T | null {
  const e = stored<T>(key);
  return e && now - e.at <= maxAgeMs ? e.value : null;
}

export function writeCache<T>(key: string, value: T, now = Date.now()): void {
  const entry = { at: now, value };
  memory.set(key, entry);
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(`cache:${key}`, JSON.stringify(entry));
  } catch {
    /* storage full or blocked: memory is enough */
  }
}

/** The cached value when fresh enough, otherwise `load()` (whose result is cached). */
export async function cached<T>(key: string, maxAgeMs: number, load: () => Promise<T>): Promise<T> {
  const hit = readCache<T>(key, maxAgeMs);
  if (hit !== null) return hit;
  const value = await load();
  if (value !== null && value !== undefined) writeCache(key, value);
  return value;
}

export function clearCache(): void {
  memory.clear();
  try {
    if (typeof sessionStorage !== 'undefined')
      Object.keys(sessionStorage).filter((k) => k.startsWith('cache:')).forEach((k) => sessionStorage.removeItem(k));
  } catch {
    /* nothing to clear */
  }
}

export const WEATHER_MAX_AGE = 10 * 60 * 1000;
export const PLACE_MAX_AGE = 6 * 60 * 60 * 1000;
