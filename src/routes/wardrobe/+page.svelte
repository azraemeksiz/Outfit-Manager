<script lang="ts">
  import { trimmedUrl } from '$lib/photoCrop';
  import { onMount } from 'svelte';
  import { supabase } from '$lib/supabase';
  import { paletteForItem } from '$lib/palette';
  import { isDirty } from '$lib/laundry';

  let items: any[] = [];
  let loading = true;
  let deletingId: number | null = null;
  let activeFilter = 'All';

  // Accessories are no longer added or suggested; old ones stay visible under "All".
  const filters = ['All', 'Top', 'Bottom', 'Dress', 'Outerwear', 'Shoes'];

  // Clean or dirty (2026-12-15); old 'Laundry' and 'Drying' pieces count as dirty. Washing many at once: /laundry.
  const statusColors: Record<string, string> = {
    Clean: 'bg-green-100 text-green-700',
    Dirty: 'bg-red-100 text-red-600'
  };
  const shownStatus = (item: any) => (isDirty(item) ? 'Dirty' : 'Clean');
  $: dirtyCount = items.filter(isDirty).length;

  $: filteredItems = activeFilter === 'All'
    ? items
    : items.filter(i => i.category === activeFilter.toLowerCase());

  onMount(async () => {
    await fetchItems();
  });

  async function fetchItems() {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data, error } = await supabase
        .from('items')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
      if (!error) items = data;
    }
    loading = false;
  }

  async function deleteItem(id: number) {
    if (!confirm('Are you sure you want to delete this item?')) return;
    deletingId = id;
    const { error } = await supabase.from('items').delete().eq('id', id);
    if (!error) items = items.filter(item => item.id !== id);
    deletingId = null;
  }

  async function cycleStatus(item: any) {
    const nextStatus = isDirty(item) ? 'Clean' : 'Dirty';
    const { error } = await supabase
      .from('items')
      .update({ status: nextStatus })
      .eq('id', item.id);
    if (!error) {
      items = items.map(i => i.id === item.id ? { ...i, status: nextStatus } : i);
    }
  }
</script>

<div class="min-h-screen bg-white pb-32 px-4 pt-6 font-sans">
  <div class="max-w-lg mx-auto">

    <header class="flex justify-between items-center mb-6">
      <div>
        <h1 class="text-4xl font-semibold text-[#1A1C1E] tracking-tight">My Wardrobe</h1>
        <p class="text-gray-400 mt-1 text-sm">Your collection{#if dirtyCount > 0} · <a href="/laundry" class="text-pink-500 font-semibold hover:underline">🧺 {dirtyCount} to wash</a>{/if}</p>
      </div>
      <a href="/wardrobe/add" class="text-white px-4 py-2.5 rounded-lg font-medium text-sm transition-all active:scale-95 flex-shrink-0" style="background: var(--accent);">
        + Add
      </a>
    </header>

    {#if !loading && items.some((i) => !i.type && i.category !== 'accessory')}
      <a href="/wardrobe/retag" class="block mb-5 text-sm font-medium text-pink-600 bg-pink-50 rounded-lg px-4 py-3">
        ✨ {items.filter((i) => !i.type && i.category !== 'accessory').length} pieces have no type yet. Review them with suggestions →
      </a>
    {/if}

    <div class="flex gap-2 overflow-x-auto -mx-4 px-4 pb-1 mb-5">
      {#each filters as filter}
        <button
          on:click={() => activeFilter = filter}
          class="flex-shrink-0 px-3.5 py-1.5 rounded-md border text-sm transition-colors {activeFilter === filter ? 'bg-pink-600 border-pink-600 text-white' : 'bg-white border-gray-300 text-gray-700 hover:border-gray-500'}"
        >
          {filter}
        </button>
      {/each}
    </div>

    {#if loading}
      <div class="flex flex-col items-center justify-center h-64 space-y-4">
        <div class="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-pink-400"></div>
        <p class="text-gray-400 font-medium">Fetching your items...</p>
      </div>

    {:else if items.length === 0}
      <div class="flex flex-col items-center justify-center py-32 bg-white rounded-lg border border-dashed border-gray-200">
        <div class="bg-pink-50 p-6 rounded-full mb-6">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-12 w-12 text-pink-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
          </svg>
        </div>
        <h2 class="text-2xl font-semibold text-gray-900">Your wardrobe is empty</h2>
        <p class="text-gray-500 mt-2 max-w-xs text-center">Start adding your favorite clothes to see them here.</p>
        <a href="/wardrobe/add" class="mt-8 text-pink-500 font-semibold hover:underline">Add your first item</a>
      </div>

    {:else if filteredItems.length === 0}
      <div class="flex flex-col items-center justify-center py-32 bg-white rounded-lg border border-dashed border-gray-200">
        <h2 class="text-2xl font-semibold text-gray-900">No {activeFilter.toLowerCase()} items</h2>
        <p class="text-gray-500 mt-2">Add some {activeFilter.toLowerCase()} items to your wardrobe.</p>
      </div>

    {:else}
      <div class="grid grid-cols-2 gap-4">
        {#each filteredItems as item}
          <div class="group bg-white rounded-lg overflow-hidden border border-gray-200">

            <div class="aspect-[3/4] bg-white flex items-center justify-center transition-transform duration-500 relative overflow-hidden">
              {#if item.photo_url}
                <a href="/wardrobe/edit/{item.id}" class="w-full h-full flex items-center justify-center" aria-label="Edit {item.name}">
                  <img src={trimmedUrl(item.photo_url)} alt={item.name} class="max-w-full max-h-full object-contain p-4"
                    on:error={(e) => { const img = e.currentTarget as HTMLImageElement; if (item.photo_url && img.src !== item.photo_url) img.src = item.photo_url; }} />
                </a>
              {:else}
                <span class="text-gray-400 font-semibold text-xs">{item.category}</span>
              {/if}

              <div class="absolute bottom-4 left-4 bg-white/80 backdrop-blur-md px-3 py-1 rounded-full text-[10px] font-semibold text-gray-600">
                {item.seasons?.[0] || 'All Season'}
              </div>

              <button on:click={() => cycleStatus(item)} class="absolute bottom-4 right-4 px-3 py-1 rounded-full text-[10px] font-semibold transition-all {statusColors[shownStatus(item)]}">
                {shownStatus(item)}
              </button>

              <a href="/wardrobe/edit/{item.id}" aria-label="Edit" class="absolute top-2 right-2 bg-white border border-gray-200 text-gray-600 hover:text-black hover:border-gray-400 w-8 h-8 rounded-md flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6" d="M15.232 5.232l3.536 3.536M9 13l6.586-6.586a2 2 0 012.828 2.828L11.828 15.828a2 2 0 01-1.414.586H9v-2a2 2 0 01.586-1.414z" />
                </svg>
              </a>

              <button on:click={() => deleteItem(item.id)} disabled={deletingId === item.id} aria-label="Delete" class="absolute top-2 left-2 bg-white border border-gray-200 text-gray-400 hover:text-red-600 hover:border-red-300 w-8 h-8 rounded-md flex items-center justify-center">
                {#if deletingId === item.id}
                  <div class="animate-spin w-3 h-3 border-2 border-red-400 border-t-transparent rounded-full"></div>
                {:else}
                  <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                {/if}
              </button>
            </div>

            <div class="p-3">
              <h3 class="text-sm font-semibold text-gray-900 mb-1 truncate"><a href="/wardrobe/edit/{item.id}" class="hover:underline">{item.name}</a></h3>
              <div class="flex items-center justify-between">
                <p class="text-sm text-gray-500 capitalize">{item.category}</p>
                <div class="flex items-center -space-x-1">
                  {#each paletteForItem(item.selected_color, item.colors) as c}
                    <div class="w-4 h-4 rounded-full border border-white" style="background-color: {c}"></div>
                  {/each}
                </div>
              </div>
            </div>

          </div>
        {/each}
      </div>
    {/if}

  </div>
</div>