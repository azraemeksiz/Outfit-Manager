<script lang="ts">
  import { tick } from 'svelte';
  import { MAX_COLORS_PER_ITEM } from '$lib/colorHarmony';
  import { sampleColor } from '$lib/pickColor';

  /**
   * The colours of a piece: one to four round swatches.
   * Tap a swatch to correct it, tap the + to add one; both open the photo, and the colour is
   * picked by touching the photo (eyedropper). The × removes a colour.
   * No presets, no "main colour": all colours are equal and all of them count.
   */
  export let colors: string[] = ['#3b82f6'];
  /** Photo to pick from (the cut-out when there is one). Without it the system colour picker is used. */
  export let image: string | null = null;

  const ADD = -1;
  /** null = closed, ADD = adding a new colour, otherwise the index of the colour being replaced. */
  let target: number | null = null;
  let canvas: HTMLCanvasElement | undefined;
  let pixels: ImageData | null = null;
  let loadError = false;
  let preview: string | null = null;
  let picking = false;
  let marker: { x: number; y: number } | null = null;

  function setColor(i: number, value: string) {
    colors = colors.map((c, k) => (k === i ? value : c));
  }

  function addColor(value: string) {
    if (colors.length >= MAX_COLORS_PER_ITEM || colors.some((c) => c.toLowerCase() === value.toLowerCase())) return;
    colors = [...colors, value];
  }

  function remove(i: number) {
    if (colors.length <= 1) return;
    colors = colors.filter((_, k) => k !== i);
    if (target === i) close();
  }

  function close() {
    target = null;
    preview = null;
    picking = false;
    marker = null;
    pixels = null;
  }

  async function open(which: number) {
    if (target === which) return close();
    target = which;
    preview = null;
    marker = null;
    loadError = false;
    pixels = null;
    await tick();
    if (!canvas || !image) return;
    const img = new Image();
    // Only a remote (Cloudinary) picture needs CORS to be readable; a local blob does not.
    if (/^https?:/.test(image)) img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!canvas) return;
      const scale = Math.min(1, 480 / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      try {
        pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      } catch {
        loadError = true; // picture could not be read (cross-origin): use the manual picker
      }
    };
    img.onerror = () => (loadError = true);
    img.src = image;
  }

  function point(e: PointerEvent) {
    if (!canvas || !pixels) return;
    const rect = canvas.getBoundingClientRect();
    const hex = sampleColor(
      pixels.data,
      pixels.width,
      pixels.height,
      ((e.clientX - rect.left) * canvas.width) / rect.width,
      ((e.clientY - rect.top) * canvas.height) / rect.height
    );
    // The ring sits above the finger so the finger does not hide the colour being picked.
    marker = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    if (hex) preview = hex;
  }

  function down(e: PointerEvent) {
    if (!canvas || !pixels) return;
    canvas.setPointerCapture(e.pointerId);
    picking = true;
    point(e);
  }

  function move(e: PointerEvent) {
    if (picking) point(e);
  }

  function up() {
    if (!picking) return;
    picking = false;
    marker = null;
  }

  function confirm() {
    if (preview === null || target === null) return;
    if (target === ADD) addColor(preview);
    else setColor(target, preview);
    close();
  }

  function manual(value: string) {
    if (target === null) return;
    if (target === ADD) addColor(value);
    else setColor(target, value);
    close();
  }
</script>

<div class="bg-gray-50 rounded-2xl p-4" style="touch-action: pan-y;">
  <div class="flex items-center gap-4 flex-wrap">
    {#each colors as c, i}
      <div class="relative">
        {#if image}
          <button
            type="button"
            on:click={() => open(i)}
            class="block w-12 h-12 rounded-full border-2 shadow-sm cursor-pointer {target === i ? 'border-pink-400 ring-2 ring-pink-300' : 'border-white'}"
            style="background-color: {c}"
            title="Tap to pick this colour from the photo"
            aria-label="Change color {i + 1}"
          ></button>
        {:else}
          <label
            class="block w-12 h-12 rounded-full border-2 border-white shadow-sm cursor-pointer overflow-hidden"
            style="background-color: {c}"
            title="Tap to change this color"
          >
            <input
              type="color"
              value={c}
              on:input={(e) => setColor(i, e.currentTarget.value)}
              class="sr-only"
              aria-label="Change color {i + 1}"
            />
          </label>
        {/if}
        {#if colors.length > 1}
          <button
            type="button"
            on:click={() => remove(i)}
            aria-label="Remove color {i + 1}"
            class="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-white text-gray-400 text-xs font-semibold shadow hover:text-red-400"
          >×</button>
        {/if}
      </div>
    {/each}

    {#if colors.length < MAX_COLORS_PER_ITEM}
      {#if image}
        <button
          type="button"
          on:click={() => open(ADD)}
          aria-label="Add a color"
          title="Add a color from the photo"
          class="w-12 h-12 rounded-full border-2 border-dashed flex items-center justify-center text-2xl font-semibold leading-none {target === ADD ? 'border-pink-400 text-pink-500 bg-pink-50' : 'border-gray-300 text-gray-400'}"
        >+</button>
      {:else}
        <label
          title="Add a color"
          class="w-12 h-12 rounded-full border-2 border-dashed border-gray-300 text-gray-400 flex items-center justify-center text-2xl font-semibold leading-none cursor-pointer"
        >
          +
          <input type="color" value="#808080" on:change={(e) => addColor(e.currentTarget.value)} class="sr-only" aria-label="Add a color" />
        </label>
      {/if}
    {/if}

    <span class="text-xs text-gray-400 flex-1 min-w-[8rem]">
      {colors.length > 1 ? `${colors.length} colors. Tap one to correct it, or + to add.` : 'Tap the color to correct it, or + to add.'}
    </span>
  </div>

  {#if target !== null && image}
    <div class="mt-4 space-y-3">
      <div class="relative rounded-2xl overflow-hidden bg-gray-200 select-none">
        <canvas
          bind:this={canvas}
          class="block w-full h-auto max-h-80 mx-auto object-contain cursor-crosshair"
          style="touch-action: none; -webkit-touch-callout: none; -webkit-user-select: none;"
          on:pointerdown|preventDefault={down}
          on:pointermove|preventDefault={move}
          on:pointerup={up}
          on:pointercancel={up}
          on:contextmenu|preventDefault
        ></canvas>
        {#if picking && marker}
          <div
            class="absolute w-10 h-10 rounded-full border-4 border-white shadow-lg pointer-events-none"
            style="left: {marker.x - 20}px; top: {marker.y - 70}px; background-color: {preview ?? 'transparent'}"
          ></div>
        {/if}
      </div>

      {#if loadError}
        <p class="text-xs text-red-400">The photo could not be read here. Use the manual picker below.</p>
      {:else}
        <p class="text-xs text-gray-400">
          {target === ADD ? 'Touch the photo to pick the new colour.' : 'Touch the photo to pick the replacement colour.'}
          Slide your finger to adjust, then press Use.
        </p>
      {/if}

      <div class="flex items-center gap-3">
        <span
          class="w-10 h-10 rounded-full border-2 border-white shadow-sm shrink-0"
          style="background-color: {preview ?? '#e5e7eb'}"
          aria-hidden="true"
        ></span>
        <button
          type="button"
          on:click={confirm}
          disabled={preview === null}
          class="px-4 py-2 rounded-xl text-sm font-semibold text-white disabled:opacity-40"
          style="background: linear-gradient(135deg, #f472b6, #ec4899)"
        >Use this color</button>
        <button type="button" on:click={close} class="px-3 py-2 rounded-xl text-sm font-semibold text-gray-400">Cancel</button>
        <label class="ml-auto text-xs font-semibold text-gray-400 underline cursor-pointer">
          Manual
          <input type="color" value={preview ?? (target !== null && target >= 0 ? colors[target] : '#808080')} on:change={(e) => manual(e.currentTarget.value)} class="sr-only" aria-label="Choose a color manually" />
        </label>
      </div>
    </div>
  {/if}
</div>
