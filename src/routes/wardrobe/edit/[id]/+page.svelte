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
      message = 'Saved.';
      setTimeout(() => goto('/wardrobe'), 1500);
    }
    saving = false;
  }
</script>

<div class="min-h-screen bg-white pb-32 px-5 pt-6">
  <div class="max-w-lg mx-auto">
    <header class="mb-6">
      <a href="/wardrobe" class="text-sm text-gray-500 hover:text-black">← Closet</a>
      <h1 class="text-4xl text-gray-900 mt-3">Edit piece</h1>
    </header>

    {#if loading}
      <p class="text-sm text-gray-500 py-10">Loading…</p>
    {:else}
      <form on:submit|preventDefault={handleUpdate} class="space-y-7">

        {#if photoUrl}
          <div>
            <div class="w-full aspect-[4/3] rounded-lg border border-gray-200 bg-white overflow-hidden flex items-center justify-center">
              <img src={photoUrl} alt={name} class="max-w-full max-h-full object-contain p-3" />
            </div>
            <div class="flex items-center justify-between mt-2 gap-3">
              <span class="text-xs text-gray-400">
                {#if photoUrl !== initialPhotoUrl}Crop changed. Save to keep it; check the colours below.{/if}
              </span>
              <button type="button" on:click={() => (cropping = true)} class="shrink-0 px-3 py-1.5 rounded-md border border-gray-300 text-sm text-gray-700 hover:border-gray-500">
                Crop photo
              </button>
            </div>
          </div>
        {/if}

        <div>
          <label for="item-name" class="field-label">Name</label>
          <input id="item-name" bind:value={name} type="text" required
            class="w-full rounded-md border-gray-300 px-3 py-2.5 focus:border-pink-600 focus:ring-pink-600" />
        </div>

        <div>
          <label for="item-category" class="field-label">Category</label>
          <select id="item-category" bind:value={category} class="w-full rounded-md border-gray-300 px-3 py-2.5 focus:border-pink-600 focus:ring-pink-600 cursor-pointer">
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
          <div>
            <span class="field-label">Type</span>
            <div class="grid grid-cols-2 gap-2">
              {#each typeOptions as t}
                <button type="button" on:click={() => (type = type === t.id ? null : t.id)} class="option {type === t.id ? 'option-on' : ''}">{t.label}{#if t.hint}<span class="block text-xs font-normal opacity-75">{t.hint}</span>{/if}</button>
              {/each}
            </div>
          </div>
        {/if}

        {#if showFit}
          <div>
            <span class="field-label">Fit</span>
            <div class="grid grid-cols-3 gap-2">
              {#each [['slim', 'Slim'], ['regular', 'Regular'], ['loose', 'Loose']] as [value, label]}
                <button type="button" on:click={() => (fit = fit === value ? null : value)} class="option {fit === value ? 'option-on' : ''}">{label}</button>
              {/each}
            </div>
            <p class="hint mt-1.5">Slim is close-fitting, loose is baggy or oversized.</p>
          </div>
        {/if}

        <div>
          <div class="flex items-baseline justify-between">
            <span class="field-label">Season</span>
            <span class="hint">At least one</span>
          </div>
          <div class="grid grid-cols-2 gap-2">
            {#each ['all-season', 'winter', 'summer', 'spring-fall'] as s}
              <button type="button" on:click={() => toggleSeason(s)} class="option {seasons.includes(s) ? 'option-on' : ''}">
                {s === 'all-season' ? 'All seasons' : s === 'spring-fall' ? 'Spring / Fall' : s.charAt(0).toUpperCase() + s.slice(1)}
              </button>
            {/each}
          </div>
          <p class="hint mt-1.5">When do you wear it? Winter also means: in the cold with tights or a layer.</p>
        </div>

        <div>
          <span class="field-label">Colour</span>
          <ColorPalette bind:colors={palette} image={photoUrl} />
        </div>

        <div>
          <span class="field-label">Pattern</span>
          <div class="grid grid-cols-2 gap-2">
            <button type="button" on:click={() => (is_patterned = false)} class="option {!is_patterned ? 'option-on' : ''}">Plain</button>
            <button type="button" on:click={() => (is_patterned = true)} class="option {is_patterned ? 'option-on' : ''}">Patterned</button>
          </div>
          <p class="mt-1.5 text-xs text-gray-500">One colour is plain, also when it is sequin, satin, lace or knit. Stripes, checks, flowers and prints are patterned.</p>
        </div>

        {#if message}
          <p class="text-sm {message.includes('Error') ? 'text-red-600' : 'text-pink-700'}">{message}</p>
        {/if}

        <button type="submit" disabled={saving}
          class="w-full text-white py-3.5 rounded-md font-medium text-base active:opacity-90 disabled:opacity-50" style="background: var(--accent);">
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </form>
    {/if}
  </div>
</div>

{#if cropping && photoUrl}
  <PhotoCrop src={photoUrl} on:apply={(e) => applyCrop(e.detail)} on:cancel={() => (cropping = false)} />
{/if}

<style>
  .field-label {
    display: block;
    font-size: 0.875rem;
    font-weight: 500;
    color: #374151;
    margin-bottom: 0.5rem;
  }
  .hint {
    font-size: 0.75rem;
    color: #9ca3af;
  }
  .option {
    padding: 0.6rem 0.75rem;
    border: 1px solid #d1d5db;
    border-radius: 0.375rem;
    font-size: 0.875rem;
    color: #374151;
    background: #fff;
    transition: border-color 0.15s;
  }
  .option:hover {
    border-color: #6b7280;
  }
  .option-on,
  .option-on:hover {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }
</style>
