<script lang="ts">
  import { onMount } from 'svelte';
  import { supabase } from '$lib/supabase';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import ColorPalette from '$lib/components/ColorPalette.svelte';
  import { paletteForItem, paletteToSave } from '$lib/palette';
  import { fitError, tagError, typeError } from '$lib/tags';
  import { typesFor } from '$lib/garmentTypes';
  import PhotoCrop from '$lib/components/PhotoCrop.svelte';
  import { withCrop } from '$lib/photoCrop';
  import type { CropMargins } from '$lib/photoCrop';

  const id = $page.params.id;

  let name = '';
  let category = 'top';
  // The colours of the piece (1-4). All of them count in the colour theory.
  let palette: string[] = ['#3b82f6'];
  let photoUrl: string | null = null;
  let initialPhotoUrl: string | null = null;
  let cropping = false;
  let seasons: string[] = [];
  let is_patterned = false;
  let fit: string | null = null;
  let initialFit: string | null = null;
  $: showFit = ['top', 'bottom', 'dress', 'outerwear'].includes(category);
  // Garment type (plan v4: required, the looks decide by it). Old occasion tags stay untouched in the database.
  let type: string | null = null;
  let initialType: string | null = null;
  $: typeOptions = typesFor(category);
  $: if (type && !typeOptions.some((t) => t.id === type)) type = null;
  let loading = true;
  let saving = false;
  let message = '';

  function toggleSeason(s: string) {
    if (seasons.includes(s)) {
      seasons = seasons.filter(x => x !== s);
    } else {
      seasons = [...seasons, s];
    }
  }

  onMount(async () => {
    const { data, error } = await supabase
      .from('items')
      .select('*')
      .eq('id', id)
      .single();

    if (!error && data) {
      name = data.name;
      category = data.category;
      is_patterned = data.is_patterned || false;
      palette = paletteForItem(data.selected_color, data.colors);
      photoUrl = data.photo_url ?? null;
      initialPhotoUrl = photoUrl;
      seasons = data.seasons || [];
      fit = data.fit ?? null;
      initialFit = fit;
      type = data.type ?? null;
      initialType = type;
    }
    loading = false;
  });

  function applyCrop(margins: CropMargins) {
    if (photoUrl) photoUrl = withCrop(photoUrl, margins);
    cropping = false;
  }

  async function handleUpdate() {
    // Season is required (weather); the type is required too: the looks decide by it.
    const tagProblem = tagError({ seasons }) ?? typeError(category, type);
    if (tagProblem) {
      message = `Error: ${tagProblem}`;
      return;
    }
    const fitProblem = fitError(category, fit);
    if (fitProblem) {
      message = `Error: ${fitProblem}`;
      return;
    }
    saving = true;
    message = '';

    // Fit is only sent when it changed, so saving keeps working before the DB column exists.
    const nextFit = showFit ? fit : null;
    const { error } = await supabase
      .from('items')
      .update({
        name,
        category,
        ...paletteToSave(palette),
        seasons,
        is_patterned,
        ...(nextFit !== initialFit ? { fit: nextFit } : {}),
        ...(type !== initialType ? { type } : {}),
        // The crop is part of the photo address; the original picture stays on Cloudinary.
        ...(photoUrl !== initialPhotoUrl ? { photo_url: photoUrl } : {})
      })
      .eq('id', id);

    if (error) {
      message = `Error: ${error.message}`;
    } else {
      message = 'Saved! Returning to wardrobe...';
      setTimeout(() => goto('/wardrobe'), 1500);
    }
    saving = false;
  }
</script>

<div class="min-h-screen bg-[#FFF5F9] p-6 pb-24 font-sans">
  <div class="bg-white w-full max-w-xl mx-auto rounded-[32px] shadow-sm border border-gray-100 p-8 md:p-12">
    <header class="mb-10">
      <a href="/wardrobe" class="text-pink-500 font-bold text-sm hover:opacity-80 transition">← Back to Wardrobe</a>
      <h1 class="text-4xl font-black text-gray-900 mt-4 tracking-tight">Edit Item</h1>
      <p class="text-gray-400 mt-2 text-lg">Update your item details.</p>
    </header>

    {#if loading}
      <div class="flex justify-center py-16">
        <div class="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-blue-600"></div>
      </div>
    {:else}
      <form on:submit|preventDefault={handleUpdate} class="space-y-6">

        {#if photoUrl}
          <div class="space-y-2">
            <span class="text-xs font-black uppercase tracking-widest text-gray-400 ml-1">Photo</span>
            <div class="w-full aspect-square rounded-2xl overflow-hidden bg-white border border-gray-100">
              <img src={photoUrl} alt={name} class="w-full h-full object-contain" />
            </div>
            <button
              type="button"
              on:click={() => (cropping = true)}
              class="w-full py-3 rounded-2xl font-bold text-sm bg-gray-50 text-gray-500 hover:bg-gray-100 transition-all"
            >
              ✂️ Crop photo
            </button>
            {#if photoUrl !== initialPhotoUrl}
              <p class="text-xs text-gray-400 ml-1">Crop changed: press "Save changes" to keep it. The colours below were not changed; fix them if the crop removed something coloured (feet, shoes).</p>
            {/if}
          </div>
        {/if}

        <div class="space-y-2">
          <label class="text-xs font-black uppercase tracking-widest text-gray-400 ml-1">Item Name</label>
          <input bind:value={name} type="text" required
            class="w-full bg-gray-50 border-none rounded-2xl p-4 focus:ring-2 focus:ring-pink-300 outline-none" />
        </div>

        <div class="space-y-2">
          <label class="text-xs font-black uppercase tracking-widest text-gray-400 ml-1">Category</label>
          <select bind:value={category} class="w-full bg-gray-50 border-none rounded-2xl p-4 focus:ring-2 focus:ring-pink-300 outline-none cursor-pointer">
            <option value="top">Top</option>
            <option value="bottom">Bottom</option>
            <option value="dress">Dress</option>
            <option value="outerwear">Outerwear</option>
            <option value="shoes">Shoes</option>
            {#if category === 'accessory'}
              <!-- Old items only: accessories are no longer added or used in suggestions. -->
              <option value="accessory">Accessory (not used in suggestions)</option>
            {/if}
          </select>
        </div>

        {#if typeOptions.length}
          <div class="space-y-2">
            <label class="text-xs font-black uppercase tracking-widest text-gray-400 ml-1">Type <span class="normal-case tracking-normal font-bold text-pink-400">· pick one</span></label>
            <div class="grid grid-cols-2 gap-2">
              {#each typeOptions as t}
                <button
                  type="button"
                  on:click={() => (type = type === t.id ? null : t.id)}
                  class="py-3 rounded-2xl font-bold text-sm transition-all {type === t.id ? 'bg-pink-500 text-white' : 'bg-gray-50 text-gray-400 hover:bg-gray-100'}"
                >
                  {t.label}
                </button>
              {/each}
            </div>
          </div>
        {/if}

        {#if showFit}
          <div class="space-y-2">
            <label class="text-xs font-black uppercase tracking-widest text-gray-400 ml-1">Fit <span class="normal-case tracking-normal font-bold text-pink-400">· pick one</span></label>
            <div class="grid grid-cols-3 gap-2">
              {#each [['slim', 'Slim'], ['regular', 'Regular'], ['loose', 'Loose']] as [value, label]}
                <button
                  type="button"
                  on:click={() => (fit = fit === value ? null : value)}
                  class="py-3 rounded-2xl font-bold text-sm transition-all {fit === value ? 'bg-pink-500 text-white' : 'bg-gray-50 text-gray-400 hover:bg-gray-100'}"
                >
                  {label}
                </button>
              {/each}
            </div>
            <p class="text-xs text-gray-400 ml-1">How it sits on the body: slim = close-fitting, loose = baggy or oversized.</p>
          </div>
        {/if}

        <div class="space-y-2">
          <label class="text-xs font-black uppercase tracking-widest text-gray-400 ml-1">Season <span class="normal-case tracking-normal font-bold text-pink-400">· pick at least one</span></label>
          <div class="grid grid-cols-2 gap-2">
            {#each ['all-season', 'winter', 'summer', 'spring-fall'] as s}
              <button
                type="button"
                on:click={() => toggleSeason(s)}
                class="py-3 rounded-2xl font-bold text-sm transition-all {seasons.includes(s) ? 'bg-pink-500 text-white' : 'bg-gray-50 text-gray-400 hover:bg-gray-100'}"
              >
                {s === 'all-season' ? 'All Season' : s === 'spring-fall' ? 'Spring/Fall' : s.charAt(0).toUpperCase() + s.slice(1)}
              </button>
            {/each}
          </div>
        </div>

        <div class="space-y-2 mb-2">
          <label class="text-xs font-black uppercase tracking-widest text-gray-400 ml-1">Pattern</label>
          <button
            type="button"
            on:click={() => (is_patterned = !is_patterned)}
            class="w-full bg-gray-50 rounded-2xl p-4 font-bold text-sm transition-all {is_patterned ? 'text-pink-500 ring-2 ring-pink-400' : 'text-gray-400'}"
          >
            {is_patterned ? '✓ Patterned' : 'Solid'}
          </button>
        </div>

        <div class="space-y-2">
          <label class="text-xs font-black uppercase tracking-widest text-gray-400 ml-1">Color</label>
          <ColorPalette bind:colors={palette} image={photoUrl} />
        </div>

        {#if message}
          <div class="p-4 rounded-2xl text-center text-sm font-bold {message.includes('Error') ? 'bg-red-50 text-red-500' : 'bg-green-50 text-green-500'}">
            {message}
          </div>
        {/if}

        <button type="submit" disabled={saving}
          class="w-full bg-[#2D60FF] text-white py-5 rounded-2xl font-black text-lg shadow-xl shadow-blue-100 hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-50">
          {saving ? 'SAVING...' : 'SAVE CHANGES'}
        </button>
      </form>
    {/if}
  </div>
</div>

{#if cropping && photoUrl}
  <PhotoCrop src={photoUrl} on:apply={(e) => applyCrop(e.detail)} on:cancel={() => (cropping = false)} />
{/if}