import type { SupabaseClient } from '@supabase/supabase-js';
import type { Item } from './types';

/** The snapshot of the pieces stored with an outfit. */
export const outfitItemList = (items: Item[]) =>
  items.map((item) => ({
    id: item.id,
    name: item.name,
    category: item.category,
    selected_color: item.selected_color,
    photo_url: item.photo_url,
    is_patterned: item.is_patterned
  }));

/**
 * Records in one step that the outfit was worn on `date`: the outfit, the calendar entry of that day (a plan for the
 * day is replaced, the calendar keeps one entry per day) and the day each piece was last worn.
 * Returns an error message, or null when everything was saved.
 */
export async function markWorn(
  client: SupabaseClient,
  userId: string,
  items: Pick<Item, 'id' | 'name' | 'category' | 'selected_color' | 'photo_url' | 'is_patterned'>[],
  date: string,
  savedOutfitId?: number
): Promise<string | null> {
  // a saved outfit (Outfits page) is used as it is; a suggestion is saved as a new outfit first
  let outfitId = savedOutfitId;
  if (outfitId === undefined) {
    const name = 'Worn on ' + new Date(date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const { data, error: outfitError } = await client
      .from('outfits')
      .insert([{ user_id: userId, name, item_list: outfitItemList(items as Item[]) }])
      .select()
      .single();
    if (outfitError || !data) return outfitError?.message || 'Could not save the outfit.';
    outfitId = data.id as number;
  }

  const { data: existing, error: lookupError } = await client
    .from('calendar_entries')
    .select('id')
    .eq('user_id', userId)
    .eq('date', date)
    .maybeSingle();
  if (lookupError) return lookupError.message;

  const { error: entryError } = existing
    ? await client.from('calendar_entries').update({ outfit_id: outfitId, is_worn: true }).eq('id', existing.id)
    : await client.from('calendar_entries').insert([{ user_id: userId, date, outfit_id: outfitId, is_worn: true }]);
  if (entryError) return entryError.message;

  const { error: itemsError } = await client
    .from('items')
    .update({ last_worn_date: date })
    .in('id', items.map((i) => i.id));
  return itemsError ? itemsError.message : null;
}

/** Sends pieces to the wash (they are not suggested until they are washed, see the laundry page). */
export async function sendToWash(client: SupabaseClient, ids: number[]): Promise<string | null> {
  if (!ids.length) return null;
  const { error } = await client.from('items').update({ status: 'Dirty' }).in('id', ids);
  return error ? error.message : null;
}
