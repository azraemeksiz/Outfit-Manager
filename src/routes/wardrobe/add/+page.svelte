<script lang="ts">
  import { supabase } from '$lib/supabase';
  import { goto } from '$app/navigation';
  import ColorPalette from '$lib/components/ColorPalette.svelte';
  import { extractPalette } from '$lib/colorExtraction';
  import { paletteToSave } from '$lib/palette';
  import { OCCASION_TAGS, tagError } from '$lib/tags';
  import { occasionLabel } from '$lib/occasions';
  import { onMount } from 'svelte';
  import { suggestedTags, typesFor } from '$lib/garmentTypes';
  import { decideType, scoreTypes } from '$lib/typeGuess';
  import { embedPhoto, preloadTypeModel } from '$lib/typeModel';

  const CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
  const UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;

  let name = '';
  let category = 'top';
  // The colours found in the photo (1-4). All of them count in the colour theory.
  let palette: string[] = ['#3b82f6'];
  let seasons: string[] = [];
  let occasions: string[] = [];
  let is_patterned = false;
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

  // Tags pre-selected from a confident type. Once the user touches a group, it is theirs.
  let seasonsTouched = false;
  let occasionsTouched = false;
  let tagsSuggestedFor: string | null = null;
  $: confidentType = typeDecision?.mode === 'auto' && type === typeDecision.best.id ? type : null;
  $: if (confidentType && tagsSuggestedFor !== confidentType) {
    tagsSuggestedFor = confidentType;
    const s = suggestedTags(confidentType);
    if (!seasonsTouched && s.seasons.length) seasons = s.seasons;
    if (!occasionsTouched && s.occasions.length) occasions = s.occasions;
  }
  $: seasonsSuggested = !!tagsSuggestedFor && !seasonsTouched && seasons.length > 0;
  $: occasionsSuggested = !!tagsSuggestedFor && !occasionsTouched && occasions.length > 0;

  function toggleSeason(s: string) {
    seasonsTouched = true;
    if (seasons.includes(s)) {
      seasons = seasons.filter(x => x !== s);
    } else {
      seasons = [...seasons, s];
    }
  }

  function toggleOccasion(o: string) {
    occasionsTouched = true;
    if (occasions.includes(o)) {
      occasions = occasions.filter(x => x !== o);
    } else {
      occasions = [...occasions, o];
    }
  }

  let uploadPromise: Promise<string> | null = null;
  let uploadStatus: 'idle' | 'uploading' | 'done' | 'error' = 'idle';
  // The cut-out Cloudinary returns: the colour picker reads from it, so the backdrop is not pickable.
  let cutoutUrl: string | null = null;
  // Bumped on every new photo, so a slow answer for an older photo is ignored.
  let selectToken = 0;

  // Phone photos are 3-5 MB; ~1000px WebP keeps the Cloudinary round trip short.
  function compressImage(file: File): Promise<File> {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1000;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) { resolve(file); return; }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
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

  async function handleFileSelect(event: Event) {
    const input = event.target as HTMLInputElement;
    const original = input.files?.[0];
    if (!original) return;

    const token = ++selectToken;
    photoPreview = URL.createObjectURL(original);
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
    if (!occasionsTouched && tagsSuggestedFor) occasions = [];
    tagsSuggestedFor = null;
    // The colours are only filled in if the user has not corrected them meanwhile.
    const paletteAtSelect = JSON.stringify(palette);

    const file = await compressImage(original);
    if (token !== selectToken) return;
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
      if (result.suggestPatterned) is_patterned = true;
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
    // Season and occasion are required: an untagged piece would pass every weather and occasion filter.
    const tagProblem = tagError({ seasons, occasions });
    if (tagProblem) {
      message = `Error: ${tagProblem}`;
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
      occasions,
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
      message = 'Success! Adding to your wardrobe...';
      setTimeout(() => goto('/wardrobe'), 1500);
    }
    loading = false;
  }
</script>

<div class="min-h-screen bg-[#FFF5F9] pb-24 p-6 font-sans">
  <div class="bg-white w-full max-w-xl mx-auto rounded-[32px] shadow-sm border border-gray-100 p-8 md:p-12">
    <header class="mb-10">
      <a href="/wardrobe" class="text-pink-500 font-bold text-sm hover:opacity-80 transition">← Back to Wardrobe</a>
      <h1 class="text-4xl font-black text-gray-900 mt-4 tracking-tight">Add New Item</h1>
      <p class="text-gray-400 mt-2 text-lg">Bring a new piece into your digital closet.</p>
    </header>

    <form on:submit|preventDefault={handleAddItem} class="space-y-6">

      <div class="space-y-2">
        <label class="text-xs font-black uppercase tracking-widest text-gray-400 ml-1">Photo</label>
        <label class="block cursor-pointer">
          <input type="file" accept="image/*" on:change={handleFileSelect} class="hidden" />
          {#if photoPreview}
            <div class="relative w-full aspect-square rounded-2xl overflow-hidden bg-gray-50">
              <img src={photoPreview} alt="Preview" class="w-full h-full object-cover" />
              {#if uploadStatus === 'uploading'}
                <span class="absolute top-2 right-2 bg-black/60 text-white text-xs font-bold px-3 py-1 rounded-full">Removing background…</span>
              {:else if uploadStatus === 'done'}
                <span class="absolute top-2 right-2 bg-green-500/90 text-white text-xs font-bold px-3 py-1 rounded-full">Ready ✓</span>
              {:else if uploadStatus === 'error'}
                <span class="absolute top-2 right-2 bg-red-500/90 text-white text-xs font-bold px-3 py-1 rounded-full">Upload failed</span>
              {/if}
              <div class="absolute inset-0 bg-black/20 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
                <span class="text-white font-bold text-sm">Change Photo</span>
              </div>
            </div>
          {:else}
            <div class="w-full aspect-square rounded-2xl bg-gray-50 border-2 border-dashed border-gray-200 flex flex-col items-center justify-center hover:border-pink-300 hover:bg-pink-50 transition-all">
              <svg xmlns="http://www.w3.org/2000/svg" class="w-10 h-10 text-gray-300 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              <span class="text-sm font-bold text-gray-400">Click to upload photo</span>
              <span class="text-xs text-gray-300 mt-1">Optional</span>
            </div>
          {/if}
        </label>
      </div>

      <div class="space-y-2">
        <label class="text-xs font-black uppercase tracking-widest text-gray-400 ml-1">Item Name</label>
        <input bind:value={name} type="text" placeholder="e.g. Vintage Denim Jacket" required
          class="w-full bg-gray-50 border-none rounded-2xl p-4 focus:ring-2 focus:ring-pink-300 outline-none placeholder:text-gray-300" />
      </div>

      <div class="space-y-2">
        <div class="flex items-center justify-between ml-1">
          <label class="text-xs font-black uppercase tracking-widest text-gray-400">Category</label>
          {#if typeStatus === 'thinking'}
            <span class="text-xs font-bold text-gray-400">Looking at the photo…</span>
          {:else if categoryAuto}
            <span class="text-xs font-bold text-green-500">Suggested ✓ {Math.round((overall?.best.p ?? 0) * 100)}%</span>
          {/if}
        </div>
        <select bind:value={category} on:change={onCategoryChange} class="w-full bg-gray-50 border-none rounded-2xl p-4 focus:ring-2 focus:ring-pink-300 outline-none cursor-pointer">
          <option value="top">Top</option>
          <option value="bottom">Bottom</option>
          <option value="dress">Dress</option>
          <option value="outerwear">Outerwear</option>
          <option value="shoes">Shoes</option>
        </select>
      </div>

      {#if typeOptions.length}
        <div class="space-y-2">
          <div class="flex items-center justify-between ml-1">
            <label class="text-xs font-black uppercase tracking-widest text-gray-400">Type (Optional)</label>
            {#if typeStatus === 'thinking'}
              <span class="text-xs font-bold text-gray-400">Looking at the photo…</span>
            {:else if typeDecision?.mode === 'auto' && !typeTouched}
              <span class="text-xs font-bold text-green-500">Suggested ✓ {Math.round(typeDecision.best.p * 100)}%</span>
            {:else if typeStatus === 'unavailable'}
              <span class="text-xs font-bold text-gray-400">No suggestion (see console)</span>
            {:else if typeDecision?.mode === 'ask' && !typeTouched}
              <span class="text-xs font-bold text-pink-400">
                Not sure: {typeDecision.candidates.map((c) => `${c.label} ${Math.round(c.p * 100)}%`).join(' / ')}
              </span>
            {/if}
          </div>
          <div class="grid grid-cols-2 gap-2">
            {#each typeOptions as t}
              {@const likely = typeDecision?.mode === 'ask' && typeDecision.candidates.some((c) => c.id === t.id)}
              <button
                type="button"
                on:click={() => chooseType(t.id)}
                class="py-3 rounded-2xl font-bold text-sm transition-all {type === t.id ? 'bg-pink-500 text-white' : likely && !typeTouched ? 'bg-pink-50 text-pink-500 ring-1 ring-pink-300' : 'bg-gray-50 text-gray-400 hover:bg-gray-100'}"
              >
                {t.label}
              </button>
            {/each}
          </div>
        </div>
      {/if}

      {#if showFit}
        <div class="space-y-2">
          <label class="text-xs font-black uppercase tracking-widest text-gray-400 ml-1">Fit (Optional)</label>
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
        <label class="text-xs font-black uppercase tracking-widest text-gray-400 ml-1">Season <span class="normal-case tracking-normal font-bold text-pink-400">· pick at least one</span>
          {#if seasonsSuggested}<span class="normal-case tracking-normal font-bold text-green-500">· suggested ✓ change if needed</span>{/if}</label>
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

      <div class="space-y-2">
        <label class="text-xs font-black uppercase tracking-widest text-gray-400 ml-1">Occasion <span class="normal-case tracking-normal font-bold text-pink-400">· pick at least one</span>
          {#if occasionsSuggested}<span class="normal-case tracking-normal font-bold text-green-500">· suggested ✓ change if needed</span>{/if}</label>
        <div class="grid grid-cols-3 gap-2">
          {#each OCCASION_TAGS as o}
            <button
              type="button"
              on:click={() => toggleOccasion(o)}
              class="py-3 rounded-2xl font-bold text-sm transition-all {occasions.includes(o) ? 'bg-pink-500 text-white' : 'bg-gray-50 text-gray-400 hover:bg-gray-100'}"
            >
              {occasionLabel(o)}
            </button>
          {/each}
        </div>
      </div>

      <div class="space-y-2">
        <div class="flex items-center justify-between ml-1 mb-1">
          <label class="text-xs font-black uppercase tracking-widest text-gray-400">Color</label>
          {#if colorDetected}
            <span class="text-xs font-bold text-green-500">Auto-detected ✓</span>
          {:else if uploadStatus === 'uploading'}
            <span class="text-xs font-bold text-gray-400">Detecting…</span>
          {/if}
        </div>
        <ColorPalette bind:colors={palette} image={cutoutUrl ?? photoPreview} />
        <p class="text-xs text-gray-400 ml-1">
          Tip: photograph the piece laid flat or hanging on a plain background that is not the same color.
        </p>
      </div>

      <div class="space-y-2">
        <label class="text-xs font-black uppercase tracking-widest text-gray-400 ml-1">Pattern</label>
        <button
          type="button"
          on:click={() => (is_patterned = !is_patterned)}
          class="w-full bg-gray-50 rounded-2xl p-4 font-bold text-sm transition-all {is_patterned ? 'text-pink-500 ring-2 ring-pink-400' : 'text-gray-400'}"
        >
          {is_patterned ? '✓ Patterned' : 'Solid'}
        </button>
      </div>

      {#if message}
        <div class="p-4 rounded-2xl text-center text-sm font-bold {message.includes('Error') ? 'bg-red-50 text-red-500' : 'bg-green-50 text-green-500'}">
          {message}
        </div>
      {/if}

      <button type="submit" disabled={loading}
        class="w-full text-white py-5 rounded-2xl font-black text-lg hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-50"
        style="background: linear-gradient(135deg, #f472b6, #ec4899); box-shadow: 0 8px 24px rgba(236,72,153,0.3);">
        {#if uploading}
          UPLOADING PHOTO...
        {:else if loading}
          SAVING ITEM...
        {:else}
          CONFIRM ADDITION
        {/if}
      </button>
    </form>
  </div>
</div>