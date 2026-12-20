import { outfitKey } from './personal';
import type { FeedbackEntry, FeedbackPiece } from './personal';
import type { CalendarEntry, Item } from './types';

/** A planned day that passed without "worn": the user chose the outfit, but it is not sure that they wore it. */
export const PASSED_PLAN_WEIGHT = 0.5;

const DAY_MS = 86400000;
const noon = (date: string) => new Date(date + 'T12:00:00');

/**
 * What the calendar says about the user's taste: an outfit marked as worn counts like "I wore this today", a plan counts
 * half once its day has passed, and a plan for today or later says nothing yet. The calendar does not know the look, so
 * only colours and favourite pieces are learned, and they count in every look.
 * A day that was already saved from the Suggest page ("I wore this today") is not counted twice.
 * `wardrobe` gives the pieces as they are now: the calendar only keeps a short copy of them.
 */
export function calendarFeedback(entries: CalendarEntry[], wardrobe: Item[], feedback: FeedbackEntry[], today: string): FeedbackEntry[] {
  const byId = new Map(wardrobe.map((i) => [i.id, i]));
  const out: FeedbackEntry[] = [];
  for (const e of entries) {
    const list = e.outfits?.item_list ?? [];
    if (!list.length || !e.date || e.date > today || (!e.is_worn && e.date === today)) continue;
    const items = list.map((i): FeedbackPiece => {
      const { id, category, type, selected_color, colors, fit, is_patterned } = { ...i, ...byId.get(i.id) } as FeedbackPiece;
      return { id, category, type, selected_color, colors, fit, is_patterned };
    });
    const key = outfitKey(items);
    const day = noon(e.date).getTime();
    const known = feedback.some(
      (f) => f.signal === 'worn' && f.outfit_key === key && (!f.created_at ? e.date === today : Math.abs(Date.parse(f.created_at) - day) < DAY_MS)
    );
    if (known || Number.isNaN(day)) continue;
    out.push({ signal: 'worn', look: null, outfit_key: key, items, created_at: new Date(day).toISOString(), ...(e.is_worn ? {} : { weight: PASSED_PLAN_WEIGHT }) });
  }
  return out;
}
