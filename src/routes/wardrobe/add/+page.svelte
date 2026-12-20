<script lang="ts">
  import { supabase } from '$lib/supabase';
  import { goto } from '$app/navigation';
  import ColorPalette from '$lib/components/ColorPalette.svelte';
  import { autoName } from '$lib/autoName';
  import PhotoCrop from '$lib/components/PhotoCrop.svelte';
  import { cropRect, NO_CROP } from '$lib/photoCrop';
  import type { CropMargins } from '$lib/photoCrop';
  import PhotoTips from './PhotoTips.svelte';
  import { extractPalette } from '$lib/colorExtraction';
  import { paletteToSave } from '$lib/palette';
  import { fitError, tagError, typeError } from '$lib/tags';
  import { onMount } from 'svelte';
  import { suggestedTags, typesFor } from '$lib/garmentTypes';
  import { decideType, scoreTypes } from '$lib/typeGuess';
  import { embedPhoto, preloadTypeModel } from '$lib/typeModel';

  const CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
  const UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;

  let name = '';
  // filled in from the colour and type until the user types a name of their own
  let nameTouched = false;
  let category = 'top';
  // The colours found in the photo (1-4). All of them count in the colour theory.
  let palette: string[] = ['#3b82f6'];
  let seasons: string[] = [];
  let is_patterned = false;
  /** Switched on by the photo, not by the user: taken back when another photo or crop comes. */
  let patternSuggested = false;
  let fit: string | null = null;
  // Fit only makes sense for pieces that make up the silhouette.
  $: showFit = ['top', 'bottom', 'dress', 'outerwear'].includes(category);
  let photoFile: File | null = null;
  let photoPreview: string | null = null;
  let uploading = false;
  let loading = false;
  let message = '';
  let colorDetected = false;
  let detectedColors: string[] = [];

  // Garment type: suggested from the photo, the user confirms or changes it. Optional.
  let type: string | null = null;
  let typeTouched = false;
  let typeStatus: 'idle' | 'thinking' | 'done' | 'unavailable' = 'idle';
  let photoEmbedding: number[] | null = null;
  let categoryTouched = false;
  // All types compete first: the best one also tells the category (a legging photo is a bottom, not a top).
  $: overall = photoEmbedding ? decideType(scoreTypes(photoEmbedding)) : null;
  $: categoryAuto = overall?.mode === 'auto' && !categoryTouched;
  $: if (categoryAuto && overall && category !== overall.best.category) category = overall.best.category;
  $: typeOptions = typesFor(category);
  $: if (!nameTouched) name = photoPreview || type ? autoName(palette?.[0], typeOptions.find((t) => t.id === type)?.label, category) : '';
  // A type of another category (the category changed by itself) is dropped.
  $: if (type && !typeOptions.some((t) => t.id === type)) type = null;
  $: typeDecision = photoEmbedding ? decideType(scoreTypes(photoEmbedding, category)) : null;
  // Confident guess: filled in, unless the user already chose.
  $: if (typeDecision?.mode === 'auto' && !typeTouched && type === null) type = typeDecision.best.id;

  // The model download starts when the form opens, so it is ready by the time a photo is picked.
  onMount(() => preloadTypeModel());

  function chooseType(id: string) {
    typeTouched = true;
    type = type === id ? null : id;
  }

  function onCategoryChange() {
    // The user chose the category: it is no longer guessed. The types belong to it: start over
    // (the guess is recomputed from the same photo).
    categoryTouched = true;
    type = null;
    typeTouched = false;
    fit = null;
  }

  async function guessTypeFrom(src: string, token: number) {
    typeStatus = 'thinking';
    const embedding = await embedPhoto(src);
    if (token !== selectToken) return;
    photoEmbedding = embedding;
    typeStatus = embedding ? 'done' : 'unavailable';
  }

  // Seasons pre-selected from a confident type. Once the user touches them, they are theirs.
  // (Plan v4: no occasion tag any more; the look decides by type.)
  let seasonsTouched = false;
  let tagsSuggestedFor: string | null = null;
  $: confidentType = typeDecision?.mode === 'auto' && type === typeDecision.best.id ? type : null;
  $: if (confidentType && tagsSuggestedFor !== confidentType) {
    tagsSuggestedFor = confidentType;
    const s = suggestedTags(confidentType);
    if (!seasonsTouched && s.seasons.length) seasons = s.seasons;
  }
  $: seasonsSuggested = !!tagsSuggestedFor && !seasonsTouched && seasons.length > 0;

  function toggleSeason(s: string) {
    seasonsTouched = true;
    if (seasons.includes(s)) {
      seasons = seasons.filter(x => x !== s);
    } else {
      seasons = [...seasons, s];
    }
  }

  let uploadPromise: Promise<string> | null = null;
  let uploadStatus: 'idle' | 'uploading' | 'done' | 'error' = 'idle';
  // The cut-out Cloudinary returns: the colour picker reads from it, so the backdrop is not pickable.
  let cutoutUrl: string | null = null;
  // Bumped on every new photo, so a slow answer for an older photo is ignored.
  let selectToken = 0;

  // The photo is framed before it is uploaded (2026-12-19): the text and other pieces of a shop screenshot never reach
  // the background removal, the colours or the type guess. The chosen file is kept, so the frame can be changed.
  let source: { file: File; url: string; margins: CropMargins } | null = null;
  /** The photo in the open crop window; null when it is closed. */
  let framing: { file: File; url: string; margins: CropMargins } | null = null;

  function canShow(url: string): Promise<boolean> {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(true);
      img.onerror = () => resolve(false);
      img.src = url;
    });
  }

  async function handleFileSelect(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // the same file can be chosen again after Cancel
    if (!file) return;
    const photo = { file, url: URL.createObjectURL(file), margins: { ...NO_CROP } };
    // A format the browser cannot show cannot be framed either: it is uploaded whole, as before.
    if (await canShow(photo.url)) framing = photo;
    else void usePhoto(photo);
  }

  function closeFraming() {
    if (framing && framing.url !== source?.url) URL.revokeObjectURL(framing.url);
    framing = null;
  }

  function applyFrame(margins: CropMargins) {
    if (!framing) return;
    const photo = { ...framing, margins };
    framing = null;
    // The same photo with the same frame: nothing to upload again.
    if (photo.url === source?.url && uploadStatus !== 'error' && JSON.stringify(margins) === JSON.stringify(source.margins)) return;
    void usePhoto(photo);
  }

  // Phone photos are 3-5 MB; ~1000px WebP keeps the Cloudinary round trip short.
  // Only the part inside the frame is kept.
  function compressImage(file: File, margins: CropMargins): Promise<File> {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1000;
        const part = cropRect(margins, img.width, img.height);
        const scale = Math.min(1, maxDim / Math.max(part.w, part.h));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(part.w * scale));
        canvas.height = Math.max(1, Math.round(part.h * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) { resolve(file); return; }
        ctx.drawImage(img, part.x, part.y, part.w, part.h, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => {
          if (!blob) { resolve(file); return; }
          resolve(new File([blob], file.name.replace(/\.\w+$/, '') + '.webp', { type: 'image/webp' }));
        }, 'image/webp', 0.82);
      };
      img.onerror = () => resolve(file);
      img.src = URL.createObjectURL(file);
    });
  }

  // Reads the colours of an image. Resolves null when it cannot be read.
  function detectColors(src: string, crossOrigin: boolean): Promise<ReturnType<typeof extractPalette> | null> {
    return new Promise((resolve) => {
      const img = new Image();
      if (crossOrigin) img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          // Keep the photo's proportions (the old code squeezed it into a square).
          const maxSide = 320;
          const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) { resolve(null); return; }
          ctx.drawImage(img, 0, 0, w, h);
          resolve(extractPalette(ctx.getImageData(0, 0, w, h).data, w, h));
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  async function usePhoto(photo: { file: File; url: string; margins: CropMargins }) {
    const token = ++selectToken;
    if (source && source.url !== photo.url) URL.revokeObjectURL(source.url);
    source = photo;
    const file = await compressImage(photo.file, photo.margins);
    if (token !== selectToken) return;
    photoPreview = URL.createObjectURL(file);
    photoFile = null;
    colorDetected = false;
    uploadStatus = 'uploading';
    uploadPromise = null;
    cutoutUrl = null;
    photoEmbedding = null;
    typeStatus = 'idle';
    if (!typeTouched) type = null;
    categoryTouched = false; // a new photo: the category is guessed again
    // Tags that were only suggested are taken back; the ones the user chose stay.
    if (!seasonsTouched && tagsSuggestedFor) seasons = [];
    tagsSuggestedFor = null;
    if (patternSuggested) is_patterned = false;
    patternSuggested = false;
    // The colours are only filled in if the user has not corrected them meanwhile.
    const paletteAtSelect = JSON.stringify(palette);

    photoFile = file;

    // Upload now, in the background: Cloudinary removes the background on upload, and the
    // colours are read from that cut-out, so the plain backdrop never counts as a colour.
    const upload = uploadToCloudinary(file);
    uploadPromise = upload;
    upload
      .then(() => { if (token === selectToken) uploadStatus = 'done'; })
      .catch(() => { if (token === selectToken) uploadStatus = 'error'; });

    let result: ReturnType<typeof extractPalette> | null = null;
    try {
      const url = await upload;
      if (token === selectToken) {
        cutoutUrl = url;
        void guessTypeFrom(url, token); // in parallel with the colours
      }
      result = await detectColors(url, true);
    } catch {
      // Upload failed: fall back to the local photo below.
      if (token === selectToken) void guessTypeFrom(photoPreview, token);
    }
    if (token !== selectToken) return;
    if (!result || result.palette.length === 0) {
      result = await detectColors(photoPreview, false);
      if (token !== selectToken) return;
    }

    if (result && result.palette.length > 0 && JSON.stringify(palette) === paletteAtSelect) {
      palette = result.palette.map((p) => p.hex);
      detectedColors = palette;
      // Only ever switches ON: a user who set "Patterned" keeps it.
      if (result.suggestPatterned && !is_patterned) {
        is_patterned = true;
        patternSuggested = true;
      }
      colorDetected = true;
    }
  }

  async function uploadToCloudinary(file: File): Promise<string> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', UPLOAD_PRESET);
    formData.append('folder', 'outfix');

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`,
      { method: 'POST', body: formData }
    );

    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message || 'Upload failed');
    return data.secure_url;
  }

  async function handleAddItem() {
    // Season is required (weather); the type is required too: the looks decide by it.
    const tagProblem = tagError({ seasons }) ?? typeError(category, type);
    if (tagProblem) {
      message = `Error: ${tagProblem}`;
      return;
    }
    // Fit is required where it shapes the silhouette: the looks use it (Streetwear loose, Formal not very loose).
    const fitProblem = fitError(category, fit);
    if (fitProblem) {
      message = `Error: ${fitProblem}`;
      return;
    }
    loading = true;
    message = '';

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      message = 'Error: Please login first.';
      loading = false;
      return;
    }

    let photo_url: string | null = null;

    if (uploadPromise) {
      uploading = true;
      try {
        try {
          photo_url = await uploadPromise;
        } catch {
          // The background upload failed: try once more before giving up.
          if (!photoFile) throw new Error('no photo');
          photo_url = await uploadToCloudinary(photoFile);
        }
      } catch {
        message = 'Error: Photo upload failed.';
        loading = false;
        uploading = false;
        return;
      }
      uploading = false;
    }

    const { error } = await supabase.from('items').insert([{
      name,
      category,
      ...paletteToSave(palette),
      seasons,
      is_patterned,
      // Only sent when chosen, so adding items keeps working before the DB column exists.
      ...(showFit && fit ? { fit } : {}),
      // Same: only sent when set, so adding items works before the `type` column exists.
      ...(type ? { type } : {}),
      photo_url,
      user_id: user.id
    }]);

    if (error) {
      message = `Error: ${error.message}`;
    } else {
      message = 'Added to your closet.';
      setTimeout(() => goto('/wardrobe'), 1500);
    }
    loading = false;
  }
</script>

<div class="min-h-screen bg-white pb-32 px-5 pt-6">
  <div class="max-w-lg mx-auto">
    <header class="mb-6">
      <a href="/wardrobe" class="text-sm text-gray-500 hover:text-black">← Closet</a>
      <h1 class="text-4xl text-gray-900 mt-3">Add a piece</h1>
    </header>

    <form on:submit|preventDefault={handleAddItem} class="space-y-7">

      <!-- Photo -->
      <div>
        <label class="block cursor-pointer">
          <input id="item-photo" type="file" accept="image/*" on:change={handleFileSelect} class="hidden" />
          {#if photoPreview}
            <div class="relative w-full aspect-[4/3] rounded-lg border border-gray-200 bg-white overflow-hidden">
              <img src={cutoutUrl ?? photoPreview} alt="Preview" class="w-full h-full object-contain p-3" />
            </div>
          {:else}
            <div class="w-full aspect-[4/3] rounded-lg border border-dashed border-gray-300 flex flex-col items-center justify-center hover:border-gray-500 transition-colors">
              <svg xmlns="http://www.w3.org/2000/svg" class="w-8 h-8 text-gray-400 mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              <span class="text-sm text-gray-700">Add a photo</span>
              <span class="text-xs text-gray-400 mt-1">Laid flat or on a hanger, on a plain background</span>
            </div>
          {/if}
        </label>
        {#if photoPreview}
          <div class="flex items-center justify-between gap-3 mt-2 text-sm">
            <span class={uploadStatus === 'error' ? 'text-red-600' : 'text-gray-500'}>
              {#if uploadStatus === 'uploading'}Removing the background…
              {:else if uploadStatus === 'done'}Background removed
              {:else if uploadStatus === 'error'}The upload failed. Try another photo.
              {/if}
            </span>
            <span class="flex shrink-0 gap-4 text-pink-700 font-medium">
              <button type="button" on:click={() => (framing = source)} class="hover:underline">Crop</button>
              <label for="item-photo" class="cursor-pointer hover:underline">Change photo</label>
            </span>
          </div>
        {/if}
        {#if !photoPreview}<PhotoTips />{/if}
      </div>

      <!-- Name -->
      <div>
        <div class="flex items-baseline justify-between"><label for="item-name" class="field-label">Name</label>{#if !nameTouched && name}<span class="hint">From the colour and type, change it if you like</span>{/if}</div>
        <input id="item-name" bind:value={name} on:input={() => (nameTouched = true)} type="text" placeholder="e.g. Navy knit" required
          class="w-full rounded-md border-gray-300 px-3 py-2.5 focus:border-pink-600 focus:ring-pink-600 placeholder:text-gray-400" />
      </div>

      <!-- Category -->
      <div>
        <div class="flex items-baseline justify-between">
          <label for="item-category" class="field-label">Category</label>
          {#if typeStatus === 'thinking'}
            <span class="hint">Looking at the photo…</span>
          {:else if categoryAuto}
            <span class="hint">Suggested from the photo</span>
          {/if}
        </div>
        <select id="item-category" bind:value={category} on:change={onCategoryChange}
          class="w-full rounded-md border-gray-300 px-3 py-2.5 focus:border-pink-600 focus:ring-pink-600 cursor-pointer">
          <option value="top">Top</option>
          <option value="bottom">Bottom</option>
          <option value="dress">Dress</option>
          <option value="outerwear">Outerwear</option>
          <option value="shoes">Shoes</option>
        </select>
      </div>

      <!-- Type -->
      {#if typeOptions.length}
        <div>
          <div class="flex items-baseline justify-between gap-3">
            <span class="field-label">Type</span>
            {#if typeStatus === 'thinking'}
              <span class="hint">Looking at the photo…</span>
            {:else if typeDecision?.mode === 'auto' && !typeTouched}
              <span class="hint">Suggested from the photo</span>
            {:else if typeDecision?.mode === 'ask' && !typeTouched}
              <span class="hint">Not sure: {typeDecision.candidates.map((c) => c.label).join(' or ')}?</span>
            {/if}
          </div>
          <div class="grid grid-cols-2 gap-2">
            {#each typeOptions as t}
              {@const likely = typeDecision?.mode === 'ask' && typeDecision.candidates.some((c) => c.id === t.id)}
              <button type="button" on:click={() => chooseType(t.id)}
                class="option {type === t.id ? 'option-on' : likely && !typeTouched ? 'border-pink-600 text-pink-700' : ''}">
                {t.label}{#if t.hint}<span class="block text-xs font-normal opacity-75">{t.hint}</span>{/if}
              </button>
            {/each}
          </div>
        </div>
      {/if}

      <!-- Fit -->
      {#if showFit}
        <div>
          <span class="field-label">Fit</span>
          <div class="grid grid-cols-3 gap-2">
            {#each [['slim', 'Slim'], ['regular', 'Regular'], ['loose', 'Loose']] as [value, label]}
              <button type="button" on:click={() => (fit = fit === value ? null : value)} class="option {fit === value ? 'option-on' : ''}">
                {label}
              </button>
            {/each}
          </div>
          <p class="hint mt-1.5">Slim is close-fitting, loose is baggy or oversized.</p>
        </div>
      {/if}

      <!-- Season -->
      <div>
        <div class="flex items-baseline justify-between">
          <span class="field-label">Season</span>
          <span class="hint">{seasonsSuggested ? 'Suggested, change if needed' : 'At least one'}</span>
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

      <!-- Colour -->
      <div>
        <div class="flex items-baseline justify-between">
          <span class="field-label">Colour</span>
          {#if colorDetected}
            <span class="hint">Found in the photo</span>
          {:else if uploadStatus === 'uploading'}
            <span class="hint">Finding the colours…</span>
          {/if}
        </div>
        <ColorPalette bind:colors={palette} image={cutoutUrl ?? photoPreview} />
      </div>

      <!-- Pattern -->
      <div>
        <span class="field-label">Pattern</span>
        <div class="grid grid-cols-2 gap-2">
          <button type="button" on:click={() => { is_patterned = false; patternSuggested = false; }} class="option {!is_patterned ? 'option-on' : ''}">Plain</button>
          <button type="button" on:click={() => { is_patterned = true; patternSuggested = false; }} class="option {is_patterned ? 'option-on' : ''}">Patterned</button>
        </div>
        <p class="mt-1.5 text-xs text-gray-500">One colour is plain, also when it is sequin, satin, lace or knit. Stripes, checks, flowers and prints are patterned.</p>
      </div>

      {#if message}
        <p class="text-sm {message.includes('Error') ? 'text-red-600' : 'text-pink-700'}">{message}</p>
      {/if}

      <button type="submit" disabled={loading}
        class="w-full text-white py-3.5 rounded-md font-medium text-base active:opacity-90 transition-opacity disabled:opacity-50"
        style="background: var(--accent);">
        {#if uploading}
          Uploading the photo…
        {:else if loading}
          Saving…
        {:else}
          Add to closet
        {/if}
      </button>
    </form>
  </div>
</div>

{#if framing}
  <PhotoCrop
    src={framing.url}
    start={framing.margins}
    title="Frame the piece"
    hint="Drag the sides so that only the piece is inside."
    applyLabel="Use this part"
    wholeLabel="Use whole photo"
    on:apply={(e) => applyFrame(e.detail)}
    on:cancel={closeFraming}
  />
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
