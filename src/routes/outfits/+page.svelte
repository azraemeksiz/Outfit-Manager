<script lang="ts">
  import { onMount } from 'svelte';
  import { supabase } from '$lib/supabase';
  import { rankReplacements } from '$lib/recommender';
  import { markWorn, outfitItemList, sendToWash } from '$lib/wornToday';
  import type { Item } from '$lib/types';

  let outfits: any[] = [];
  let loading = true;
  let deletingId: number | null = null;

  // Editing one outfit: its pieces as full wardrobe items, the piece being replaced and what can replace it.
  let wardrobe: Item[] = [];
  let editingId: number | null = null;
  let draft: Item[] = [];
  let choosingFor: number | null = null;
  let savingEdit = false;
  let editError = '';
  const CATEGORY_LABEL: Record<string, string> = { top: 'Top', bottom: 'Bottom', dress: 'Dress', outerwear: 'Jacket / coat', shoes: 'Shoes' };
  $: options = choosingFor !== null ? rankReplacements(draft, choosingFor, wardrobe) : [];

  function startEdit(outfit: any) {
    wearingId = null;
    const byId = new Map(wardrobe.map((i) => [i.id, i]));
    // a piece deleted from the wardrobe stays as it was saved
    draft = (outfit.item_list || []).map((p: any) => byId.get(p.id) ?? p);
    editingId = outfit.id;
    choosingFor = null;
    editError = '';
  }

  function replace(oldId: number, item: Item) {
    draft = draft.map((i) => (i.id === oldId ? item : i));
    choosingFor = null;
  }

  function removePiece(id: number) {
    draft = draft.filter((i) => i.id !== id);
    choosingFor = null;
  }

  async function saveEdit() {
    if (editingId === null) return;
    savingEdit = true;
    const item_list = outfitItemList(draft);
    const { error } = await supabase.from('outfits').update({ item_list }).eq('id', editingId);
    savingEdit = false;
    if (error) {
      editError = error.message;
      return;
    }
    outfits = outfits.map((o) => (o.id === editingId ? { ...o, item_list } : o));
    editingId = null;
  }

  onMount(async () => {
    await fetchOutfits();
  });

  async function fetchOutfits() {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data, error } = await supabase
        .from('outfits')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
      if (!error) outfits = data;
      const { data: items } = await supabase.from('items').select('*').eq('user_id', user.id);
      if (items) wardrobe = items as Item[];
    }
    loading = false;
  }

  // "Wore it today" (2026-12-15): the day goes into the calendar and the chosen pieces into the wash.
  let wearingId: number | null = null;
  let wearPieces: Item[] = [];
  let washIds = new Set<number>();
  let savingWorn = false;
  let wearError = '';
  let wornNote: Record<number, string> = {};

  function startWearing(outfit: any) {
    editingId = null;
    wearError = '';
    wearPieces = (outfit.item_list || [])
      .map((p: { id: number }) => wardrobe.find((w) => w.id === p.id))
      .filter((p: Item | undefined): p is Item => !!p);
    washIds = new Set(wearPieces.map((p) => p.id));
    wearingId = outfit.id;
  }

  function toggleWash(id: number) {
    washIds.has(id) ? washIds.delete(id) : washIds.add(id);
    washIds = new Set(washIds);
  }

  const todayIso = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  async function saveWorn(outfit: any) {
    savingWorn = true;
    wearError = '';
    const { data: { user } } = await supabase.auth.getUser();
    const error = user
      ? (await markWorn(supabase, user.id, wearPieces, todayIso(), outfit.id)) ?? (await sendToWash(supabase, [...washIds]))
      : 'Please log in again.';
    savingWorn = false;
    if (error) {
      wearError = error;
      return;
    }
    const washed = washIds.size;
    wardrobe = wardrobe.map((w) => (washIds.has(w.id) ? { ...w, status: 'Dirty' } : w));
    wornNote = { ...wornNote, [outfit.id]: `Worn today${washed ? `, ${washed === 1 ? '1 piece' : `${washed} pieces`} in the wash` : ''}.` };
    wearingId = null;
  }

  async function deleteOutfit(id: number) {
    if (!confirm('Delete this outfit?')) return;
    deletingId = id;
    const { error } = await supabase.from('outfits').delete().eq('id', id);
    if (!error) outfits = outfits.filter(o => o.id !== id);
    deletingId = null;
  }
</script>

<div class="min-h-screen bg-white pb-36 font-sans">

  <div class="px-4 pt-6 max-w-lg mx-auto">
    <header class="flex items-center justify-between mb-6 gap-3">
      <div class="min-w-0">
        <h1 class="text-3xl font-semibold text-[#1A1C1E] tracking-tight">My Outfits</h1>
        <p class="text-gray-400 mt-1 text-sm">Your saved combinations</p>
      </div>
      <a href="/outfits/create"
        class="text-white px-4 py-2.5 rounded-lg font-bold text-sm transition-all active:scale-95 flex-shrink-0 whitespace-nowrap" style="background: var(--accent);">
        + Create
      </a>
    </header>

    {#if loading}
      <div class="flex flex-col items-center justify-center h-64 gap-4">
        <div class="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-pink-400"></div>
        <p class="text-gray-400 font-medium">Loading outfits...</p>
      </div>

    {:else if outfits.length === 0}
      <div class="flex flex-col items-center justify-center py-32 bg-white rounded-lg border border-dashed border-gray-200">
        <div class="text-6xl mb-6">👗</div>
        <h2 class="text-2xl font-bold text-gray-900">No outfits yet</h2>
        <p class="text-gray-400 mt-2 text-sm text-center max-w-xs">
          Create your first outfit by combining pieces from your wardrobe.
        </p>
        <a href="/outfits/create" class="mt-8 text-white px-8 py-3 rounded-lg font-bold text-sm transition-all" style="background: var(--accent);">
          Create Outfit
        </a>
      </div>

    {:else}
      <div class="space-y-4">
        {#each outfits as outfit}
          <div class="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <div class="flex items-center gap-3 p-3">
              <div class="flex items-center gap-1.5 flex-shrink-0">
                {#each (outfit.item_list || []).slice(0, 4) as item}
                  <div class="w-12 h-12 rounded-md overflow-hidden bg-gray-50 flex-shrink-0">
                    {#if item.photo_url}
                      <img src={item.photo_url} alt={item.name} class="w-full h-full object-cover" />
                    {:else}
                      <div class="w-full h-full" style="background-color: {item.selected_color || '#e5e7eb'}"></div>
                    {/if}
                  </div>
                {/each}
                {#if (outfit.item_list?.length || 0) > 4}
                  <span class="text-xs text-gray-400 ml-0.5">+{outfit.item_list.length - 4}</span>
                {/if}
              </div>
              <div class="min-w-0">
                <h3 class="text-sm font-semibold text-gray-900 truncate">{outfit.name}</h3>
                <p class="text-xs text-gray-400 mt-0.5">{outfit.item_list?.length || 0} pieces</p>
              </div>
            </div>

            <!-- always visible actions -->
            <div class="flex items-center gap-2 px-3 pb-3">
              <button
                on:click={() => (wearingId === outfit.id ? (wearingId = null) : startWearing(outfit))}
                class="flex-1 py-2 rounded-md text-sm font-semibold text-white"
                style="background: var(--accent);"
              >
                {wearingId === outfit.id ? 'Close' : 'Wore it today'}
              </button>
              <button
                on:click={() => (editingId === outfit.id ? (editingId = null) : startEdit(outfit))}
                class="flex-1 py-2 rounded-md text-sm font-semibold border border-gray-300 text-gray-700 hover:border-gray-500"
              >
                {editingId === outfit.id ? 'Close' : 'Edit'}
              </button>
              <button
                on:click={() => deleteOutfit(outfit.id)}
                disabled={deletingId === outfit.id}
                aria-label="Delete outfit"
                class="w-10 h-9 rounded-md border border-gray-200 flex items-center justify-center text-gray-400 hover:text-red-600 hover:border-red-300"
              >
                <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </button>
            </div>

            {#if wornNote[outfit.id]}<p class="px-3 pb-3 text-sm text-pink-700">✓ {wornNote[outfit.id]}</p>{/if}

            {#if wearingId === outfit.id}
              <div class="border-t border-gray-100 p-4">
                <p class="text-sm text-gray-700 mb-3">Which pieces go to the wash?</p>
                <div class="space-y-2">
                  {#each wearPieces as piece}
                    <label class="flex items-center gap-3 text-sm cursor-pointer">
                      <input type="checkbox" checked={washIds.has(piece.id)} on:change={() => toggleWash(piece.id)} class="rounded text-pink-600 focus:ring-pink-600" />
                      {piece.name}
                    </label>
                  {/each}
                </div>
                {#if wearError}<p class="mt-3 text-sm text-red-600">{wearError}</p>{/if}
                <button on:click={() => saveWorn(outfit)} disabled={savingWorn} class="mt-4 w-full py-2.5 rounded-md text-sm font-semibold text-white disabled:opacity-50" style="background: var(--accent);">
                  {savingWorn ? 'Saving...' : 'Save'}
                </button>
              </div>
            {/if}

            {#if editingId === outfit.id}
              <div class="border-t border-gray-100 p-4">
                <p class="text-xs font-bold text-gray-500 mb-3">Tap a piece to change it.</p>
                <div class="grid grid-cols-2 gap-3">
                  {#each draft as item (item.id)}
                    <button
                      on:click={() => (choosingFor = choosingFor === item.id ? null : item.id)}
                      class="text-left rounded-lg border-2 p-2 transition-all {choosingFor === item.id ? 'border-pink-400' : 'border-gray-100'}"
                    >
                      <div class="aspect-square rounded-xl overflow-hidden bg-pink-50 mb-2">
                        {#if item.photo_url}
                          <img src={item.photo_url} alt={item.name} class="w-full h-full object-cover" />
                        {:else}
                          <div class="w-full h-full" style="background-color: {item.selected_color || '#e5e7eb'}"></div>
                        {/if}
                      </div>
                      <p class="text-[11px] font-bold text-gray-400">{CATEGORY_LABEL[item.category] ?? item.category}</p>
                      <p class="text-sm font-semibold text-gray-800 truncate">{item.name}</p>
                    </button>
                  {/each}
                </div>

                {#if choosingFor !== null}
                  {@const current = draft.find((i) => i.id === choosingFor)}
                  <div class="mt-4 rounded-lg bg-gray-50 p-3">
                    <p class="text-sm font-bold text-gray-700 mb-3">Instead of {current?.name}: best match first</p>
                    {#if options.length === 0}
                      <p class="text-sm text-gray-500">No other piece of this kind goes with the rest of this outfit.</p>
                    {:else}
                      <div class="grid grid-cols-3 gap-2">
                        {#each options as option (option.item.id)}
                          <button on:click={() => replace(choosingFor ?? -1, option.item)} class="text-left rounded-xl bg-white border border-gray-200 p-1.5 hover:border-pink-300">
                            <div class="aspect-square rounded-lg overflow-hidden bg-pink-50 mb-1">
                              {#if option.item.photo_url}
                                <img src={option.item.photo_url} alt={option.item.name} class="w-full h-full object-cover" />
                              {:else}
                                <div class="w-full h-full" style="background-color: {option.item.selected_color || '#e5e7eb'}"></div>
                              {/if}
                            </div>
                            <p class="text-xs font-semibold text-gray-700 truncate">{option.item.name}</p>
                            {#if option.inLaundry}<p class="text-[10px] font-bold text-amber-600">In the laundry</p>{/if}
                          </button>
                        {/each}
                      </div>
                    {/if}
                    {#if current && (current.category === 'outerwear' || current.category === 'shoes')}
                      <button on:click={() => removePiece(choosingFor ?? -1)} class="mt-3 text-xs font-bold text-red-500 hover:underline">
                        Remove {current.name} from this outfit
                      </button>
                    {/if}
                  </div>
                {/if}

                {#if editError}<p class="mt-3 text-sm font-bold text-red-500">{editError}</p>{/if}
                <div class="mt-4 flex gap-2">
                  <button on:click={saveEdit} disabled={savingEdit} class="flex-1 py-3 rounded-lg bg-pink-500 text-white font-bold text-sm disabled:opacity-50">
                    {savingEdit ? 'Saving...' : 'Save changes'}
                  </button>
                  <button on:click={() => (editingId = null)} class="px-5 py-3 rounded-lg bg-gray-100 text-gray-600 font-bold text-sm">Cancel</button>
                </div>
              </div>
            {/if}
          </div>
        {/each}
      </div>
    {/if}
  </div>
</div>
