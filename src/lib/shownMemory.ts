import type { Suggestion } from './types';

/**
 * Variety over days: the main pieces of the first three cards are kept on the device for a week, one memory per look
 * (date -> piece ids). On the next days they step back a little (recommender: recentlyShown).
 */
export type ShownStore = Record<string, number[]>;

const noon = (iso: string) => new Date(iso + 'T12:00:00').getTime();

/**
 * Piece id -> days since it was in the first cards. Today's own entry is left out: it is saved for tomorrow and must
 * not change today's list when it is made again.
 */
export function daysSinceShown(store: ShownStore, today: string): Record<number, number> {
  const out: Record<number, number> = {};
  for (const [date, ids] of Object.entries(store)) {
    if (date === today) continue;
    const days = Math.round((noon(today) - noon(date)) / 86400000);
    if (days < 0) continue;
    for (const id of ids) if (out[id] === undefined || days < out[id]) out[id] = days;
  }
  return out;
}

/** The store with the main pieces of the first three cards added under today, and entries older than a week dropped. */
export function addShown(store: ShownStore, today: string, list: Suggestion[]): ShownStore {
  const ids = new Set(store[today] ?? []);
  for (const s of list.slice(0, 3)) for (const i of s.items) if (['top', 'bottom', 'dress'].includes(i.category)) ids.add(i.id);
  const out: ShownStore = {};
  for (const [date, list] of Object.entries(store)) if (noon(today) - noon(date) <= 7 * 86400000) out[date] = list;
  out[today] = [...ids];
  return out;
}
