<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import { clampMargins, isCropped, originalUrl, readCrop } from '$lib/photoCrop';
  import type { CropMargins } from '$lib/photoCrop';

  /**
   * Cuts away the edges of a photo with four sliders (top, bottom, left, right), e.g. the feet of
   * a photo taken while wearing the piece. Works with touch and mouse alike. The photo itself is not changed:
   * the parent stores the crop in the address (see photoCrop.ts).
   */
  export let src: string;

  const dispatch = createEventDispatcher<{ apply: CropMargins; cancel: void }>();

  // Always works on the whole original; an existing crop is the starting position of the sliders.
  const original = originalUrl(src);
  let margins: CropMargins = readCrop(src);

  const SIDES: { key: keyof CropMargins; label: string }[] = [
    { key: 'top', label: 'Top' },
    { key: 'bottom', label: 'Bottom' },
    { key: 'left', label: 'Left' },
    { key: 'right', label: 'Right' }
  ];

  function set(key: keyof CropMargins, percent: number) {
    margins = clampMargins({ ...margins, [key]: percent / 100 });
  }

  const pct = (v: number) => `${(v * 100).toFixed(2)}%`;
</script>

<div class="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label="Crop photo">
  <div class="bg-white w-full max-w-md rounded-t-[32px] sm:rounded-[32px] p-6 max-h-[95vh] overflow-y-auto">
    <h2 class="text-xl font-semibold text-gray-900 mb-1">Crop photo</h2>
    <p class="text-sm text-gray-400 mb-4">Cut away what is not the piece (feet, floor, a second item). The dark area is removed.</p>

    <div class="relative mx-auto rounded-2xl overflow-hidden border border-gray-100 bg-white" style="max-width: 320px;">
      <img src={original} alt="The piece to crop" class="block w-full h-auto select-none" crossorigin="anonymous" draggable="false" />
      <!-- The four dark bars show what is cut away. -->
      <div class="absolute left-0 right-0 top-0 bg-black/55" style="height: {pct(margins.top)}"></div>
      <div class="absolute left-0 right-0 bottom-0 bg-black/55" style="height: {pct(margins.bottom)}"></div>
      <div class="absolute left-0 bg-black/55" style="top: {pct(margins.top)}; bottom: {pct(margins.bottom)}; width: {pct(margins.left)}"></div>
      <div class="absolute right-0 bg-black/55" style="top: {pct(margins.top)}; bottom: {pct(margins.bottom)}; width: {pct(margins.right)}"></div>
    </div>

    <div class="mt-4 space-y-3">
      {#each SIDES as side}
        <label class="flex items-center gap-3 text-sm font-semibold text-gray-500">
          <span class="w-14">{side.label}</span>
          <input
            type="range"
            min="0"
            max="90"
            step="1"
            value={Math.round(margins[side.key] * 100)}
            on:input={(e) => set(side.key, Number(e.currentTarget.value))}
            class="flex-1 accent-pink-500"
          />
          <span class="w-10 text-right text-gray-400">{Math.round(margins[side.key] * 100)}%</span>
        </label>
      {/each}
    </div>

    <div class="mt-5 grid grid-cols-3 gap-2">
      <button type="button" on:click={() => dispatch('cancel')} class="py-3 rounded-2xl font-semibold text-sm bg-gray-50 text-gray-400">Cancel</button>
      <button type="button" on:click={() => (margins = clampMargins({ top: 0, bottom: 0, left: 0, right: 0 }))} class="py-3 rounded-2xl font-semibold text-sm bg-gray-50 text-gray-500">Reset</button>
      <button
        type="button"
        on:click={() => dispatch('apply', margins)}
        class="py-3 rounded-2xl font-semibold text-sm text-white"
        style="background: linear-gradient(135deg, #f472b6, #ec4899);"
      >
        {isCropped(margins) ? 'Apply' : 'No crop'}
      </button>
    </div>
  </div>
</div>
