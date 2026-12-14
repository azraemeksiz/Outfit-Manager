<script lang="ts">
  import { onMount } from 'svelte';
  import { supabase } from '$lib/supabase';
  import { rankReplacements } from '$lib/recommender';
  import { outfitItemList } from '$lib/wornToday';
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

  async function deleteOutfit(id: number) {
    if (!confirm('Delete this outfit?')) return;
    deletingId = id;
    const { error } = await supabase.from('outfits').delete().eq('id', id);
    if (!error) outfits = outfits.filter(o => o.id !== id);
    deletingId = null;
  }
</script>

<div class="min-h-screen bg-[#FFF5F9] pb-28 font-sans">

  <div class="px-4 pt-6 max-w-lg mx-auto">
    <header class="flex items-center justify-between mb-6 gap-3">
      <div class="min-w-0">
        <h1 class="text-3xl font-black text-[#1A1C1E] tracking-tight">My Outfits</h1>
        <p class="text-gray-400 mt-1 text-sm">Your saved combinations</p>
      </div>
      <a href="/outfits/create"
        class="text-white px-4 py-2.5 rounded-2xl font-bold text-sm transition-all active:scale-95 flex-shrink-0 whitespace-nowrap" style="background: linear-gradient(135deg, #f472b6, #ec4899); box-shadow: 0 4px 14px rgba(236,72,153,0.25);">
        + Create
      </a>
    </header>

    {#if loading}
      <div class="flex flex-col items-center justify-center h-64 gap-4">
        <div class="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-pink-400"></div>
        <p class="text-gray-400 font-medium">Loading outfits...</p>
      </div>

    {:else if outfits.length === 0}
      <div class="flex flex-col items-center justify-center py-32 bg-white rounded-[32px] border border-dashed border-gray-200">
        <div class="text-6xl mb-6">👗</div>
        <h2 class="text-2xl font-bold text-gray-900">No outfits yet</h2>
        <p class="text-gray-400 mt-2 text-sm text-center max-w-xs">
          Create your first outfit by combining pieces from your wardrobe.
        </p>
        <a href="/outfits/create" class="mt-8 text-white px-8 py-3 rounded-2xl font-bold text-sm transition-all" style="background: linear-gradient(135deg, #f472b6, #ec4899);">
          Create Outfit
        </a>
      </div>

    {:else}
      <div class="space-y-4">
        {#each outfits as outfit}
          <div class="bg-white rounded-[24px] shadow-sm border border-gray-50 overflow-hidden hover:shadow-md transition-all">
            <div class="flex items-stretch">

              <div class="flex items-center gap-1.5 px-3 flex-shrink-0">
                {#each (outfit.item_list || []).slice(0, 3) as item}
                  <div class="w-10 h-10 rounded-xl overflow-hidden bg-pink-50 flex-shrink-0">
                    {#if item.photo_url}
                      <img src={item.photo_url} alt={item.name} class="w-full h-full object-cover" />
                    {:else}
                      <div class="w-full h-full" style="background-color: {item.selected_color || '#e5e7eb'}"></div>
                    {/if}
                  </div>
                {/each}
                {#if (outfit.item_list?.length || 0) > 3}
                  <span class="text-[10px] font-bold text-gray-400 ml-0.5">+{outfit.item_list.length - 3}</span>
                {/if}
              </div>

              <div class="flex-1 py-4 pr-2 flex flex-col justify-center min-w-0">
                <h3 class="text-sm font-black text-gray-900 truncate">{outfit.name}</h3>
                <p class="text-xs text-gray-400 mt-0.5">{outfit.item_list?.length || 0} items</p>
              </div>

              <!-- Edit -->
              <div class="flex items-center pr-2">
                <button
                  on:click={() => (editingId === outfit.id ? (editingId = null) : startEdit(outfit))}
                  class="px-3 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-xs font-bold text-gray-600 transition-all"
                >
                  {editingId === outfit.id ? 'Close' : 'Edit'}
                </button>
              </div>

              <!-- Delete -->
              <div class="flex items-center pr-5">
                <button
                  on:click={() => deleteOutfit(outfit.id)}
                  disabled={deletingId === outfit.id}
                  class="w-9 h-9 rounded-full bg-red-50 hover:bg-red-100 flex items-center justify-center text-red-400 hover:text-red-600 transition-all"
                >
                  {#if deletingId === outfit.id}
                    <div class="animate-spin w-3.5 h-3.5 border-2 border-red-400 border-t-transparent rounded-full"></div>
                  {:else}
                    <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  {/if}
                </button>
              </div>
            </div>

            {#if editingId === outfit.id}
              <div class="border-t border-gray-100 p-4">
                <p class="text-xs font-bold text-gray-500 mb-3">Tap a piece to change it.</p>
                <div class="grid grid-cols-2 gap-3">
                  {#each draft as item (item.id)}
                    <button
                      on:click={() => (choosingFor = choosingFor === item.id ? null : item.id)}
                      class="text-left rounded-2xl border-2 p-2 transition-all {choosingFor === item.id ? 'border-pink-400' : 'border-gray-100'}"
                    >
                      <div class="aspect-square rounded-xl overflow-hidden bg-pink-50 mb-2">
                        {#if item.photo_url}
                          <img src={item.photo_url} alt={item.name} class="w-full h-full object-cover" />
                        {:else}
                          <div class="w-full h-full" style="background-color: {item.selected_color || '#e5e7eb'}"></div>
                        {/if}
                      </div>
                      <p class="text-[11px] font-bold text-gray-400 uppercase">{CATEGORY_LABEL[item.category] ?? item.category}</p>
                      <p class="text-sm font-semibold text-gray-800 truncate">{item.name}</p>
                    </button>
                  {/each}
                </div>

                {#if choosingFor !== null}
                  {@const current = draft.find((i) => i.id === choosingFor)}
                  <div class="mt-4 rounded-2xl bg-gray-50 p-3">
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
                  <button on:click={saveEdit} disabled={savingEdit} class="flex-1 py-3 rounded-2xl bg-pink-500 text-white font-bold text-sm disabled:opacity-50">
                    {savingEdit ? 'Saving...' : 'Save changes'}
                  </button>
                  <button on:click={() => (editingId = null)} class="px-5 py-3 rounded-2xl bg-gray-100 text-gray-600 font-bold text-sm">Cancel</button>
                </div>
              </div>
            {/if}
          </div>
        {/each}
      </div>
    {/if}
  </div>
</div>
