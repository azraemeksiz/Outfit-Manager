<script lang="ts">
  import { onMount } from 'svelte';
  import { supabase } from '$lib/supabase';
  import { goto } from '$app/navigation';
  import OutfitBoard from '$lib/OutfitBoard.svelte';
  import { trimmedUrl } from '$lib/photoCrop';

  /**
   * Build an outfit by hand (2026-12-16): tap pieces, they appear on the same white board as on the Outfits page,
   * then save. One piece per category; a dress replaces top and bottom.
   */
  const FILTERS = ['All', 'Top', 'Bottom', 'Dress', 'Outerwear', 'Shoes'];
  const ORDER = ['outerwear', 'top', 'dress', 'bottom', 'shoes', 'accessory'];

  let outfitName = '';
  let items: any[] = [];
  let loading = true;
  let saving = false;
  let message = '';
  let activeFilter = 'All';
  let slots: Record<string, any> = {};

  $: filteredItems = activeFilter === 'All' ? items : items.filter((i) => i.category === activeFilter.toLowerCase());
  $: chosen = ORDER.map((c) => slots[c]).filter(Boolean);

  onMount(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data } = await supabase.from('items').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
      // A piece without a status is clean, as the wardrobe page shows it.
      if (data) items = data.filter((i) => !i.status || i.status === 'Clean');
    }
    loading = false;
  });

  function toggle(item: any) {
    const cat = item.category;
    if (slots[cat]?.id === item.id) {
      const { [cat]: _removed, ...rest } = slots;
      slots = rest;
    } else if (cat === 'dress') {
      const { top: _t, bottom: _b, ...rest } = slots;
      slots = { ...rest, dress: item };
    } else if (cat === 'top' || cat === 'bottom') {
      const { dress: _d, ...rest } = slots;
      slots = { ...rest, [cat]: item };
    } else {
      slots = { ...slots, [cat]: item };
    }
    message = '';
  }

  const isChosen = (item: any) => slots[item.category]?.id === item.id;

  async function saveOutfit() {
    if (!outfitName.trim()) { message = 'Please give the outfit a name.'; return; }
    if (!chosen.length) { message = 'Choose at least one piece.'; return; }
    saving = true;
    message = '';
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { saving = false; return; }
    const item_list = chosen.map((item: any) => ({
      id: item.id,
      name: item.name,
      category: item.category,
      photo_url: item.photo_url,
      selected_color: item.selected_color,
      is_patterned: item.is_patterned
    }));
    const { error } = await supabase.from('outfits').insert([{ user_id: user.id, name: outfitName.trim(), item_list }]);
    if (error) {
      message = error.message;
      saving = false;
    } else {
      goto('/outfits');
    }
  }
</script>

<div class="min-h-screen bg-white pb-32">
  <div class="max-w-lg mx-auto p-6">
    <header class="mb-5">
      <a href="/outfits" class="text-sm text-pink-700 hover:underline">← Outfits</a>
      <h1 class="text-3xl text-gray-900 mt-2">New outfit</h1>
    </header>

    <div class="relative" data-testid="create-board">
      <OutfitBoard items={chosen} />
      {#if !chosen.length}
        <p class="absolute inset-0 flex items-center justify-center px-10 text-center text-sm text-gray-400">
          Tap pieces below to build the outfit
        </p>
      {/if}
    </div>

    {#if chosen.length}
      <ul class="mt-3 flex flex-wrap gap-2">
        {#each chosen as item (item.id)}
          <li class="flex items-center gap-1.5 rounded-md border border-gray-300 pl-3 pr-1 py-1 text-sm text-gray-700">
            {item.name}
            <button on:click={() => toggle(item)} aria-label="Remove {item.name}" class="px-1.5 text-gray-400 hover:text-gray-700">×</button>
          </li>
        {/each}
      </ul>
    {/if}

    <label for="outfit-name" class="block mt-5 mb-2 text-sm font-medium text-gray-700">Name</label>
    <input id="outfit-name" bind:value={outfitName} type="text" placeholder="e.g. Monday office"
      class="w-full rounded-md border-gray-300 px-3 py-2.5 focus:border-pink-600 focus:ring-pink-600 placeholder:text-gray-400" />

    {#if message}
      <p class="mt-3 text-sm text-red-600">{message}</p>
    {/if}

    <button on:click={saveOutfit} disabled={saving || !chosen.length}
      class="w-full mt-4 py-3 rounded-md text-white disabled:opacity-40" style="background: var(--accent);">
      {saving ? 'Saving…' : 'Save outfit'}
    </button>

    <h2 class="mt-8 mb-3 text-lg text-gray-900">Your closet</h2>
    <div class="flex gap-2 overflow-x-auto pb-2 mb-3">
      {#each FILTERS as filter}
        <button on:click={() => (activeFilter = filter)}
          class="flex-shrink-0 px-3.5 py-1.5 rounded-md border text-sm transition-colors {activeFilter === filter ? 'bg-pink-600 border-pink-600 text-white' : 'bg-white border-gray-300 text-gray-700 hover:border-gray-500'}">
          {filter}
        </button>
      {/each}
    </div>

    {#if loading}
      <p class="py-10 text-center text-sm text-gray-400">Loading…</p>
    {:else if !filteredItems.length}
      <p class="py-10 text-center text-sm text-gray-400">No clean pieces here.</p>
    {:else}
      <div class="grid grid-cols-3 gap-3">
        {#each filteredItems as item (item.id)}
          <button on:click={() => toggle(item)} data-piece={item.name} aria-pressed={isChosen(item)}
            class="text-left rounded-lg border transition-colors {isChosen(item) ? 'border-pink-600 ring-1 ring-pink-600' : 'border-gray-200 hover:border-gray-400'}">
            <div class="aspect-square p-3 flex items-center justify-center">
              {#if item.photo_url}
                <img src={trimmedUrl(item.photo_url)} alt={item.name} class="max-w-full max-h-full object-contain" loading="lazy"
                  on:error={(e) => {
                    const img = e.currentTarget as HTMLImageElement;
                    if (img.src !== item.photo_url) img.src = item.photo_url;
                  }} />
              {:else}
                <div class="w-3/4 h-3/4 rounded-md" style="background-color: {item.selected_color || '#e5e7eb'}"></div>
              {/if}
            </div>
            <p class="px-2 pb-2 text-xs text-gray-700 truncate">{item.name}</p>
          </button>
        {/each}
      </div>
    {/if}
  </div>
</div>
