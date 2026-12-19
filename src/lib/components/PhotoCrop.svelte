<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import { clampMargins, isCropped, originalUrl, readCrop } from '$lib/photoCrop';
  import type { CropMargins } from '$lib/photoCrop';

  /**
   * Cuts away the edges of a photo (feet, floor, a second item). A frame lies over the photo; each of its four
   * sides is dragged with a finger or the mouse (2026-12-15, was four sliders). The photo itself is not changed:
   * the parent stores the crop in the address (see photoCrop.ts).
   */
  export let src: string;
  /** The frame to start with, when the crop is not part of the address (a photo that is not uploaded yet). */
  export let start: CropMargins | null = null;
  export let title = 'Crop photo';
  export let hint = 'Drag the sides of the frame. What is outside the frame is cut away.';
  /** The main button: with a frame, and when nothing is cut away. */
  export let applyLabel = 'Apply';
  export let wholeLabel = 'No crop';

  const dispatch = createEventDispatcher<{ apply: CropMargins; cancel: void }>();

  // Always works on the whole original; an existing crop is the starting frame.
  const original = originalUrl(src);
  let margins: CropMargins = start ?? readCrop(src);
  let box: HTMLDivElement;
  let dragging: keyof CropMargins | null = null;

  function grab(side: keyof CropMargins, e: PointerEvent) {
    dragging = side;
    e.preventDefault();
  }

  function move(e: PointerEvent) {
    if (!dragging || !box) return;
    const r = box.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    const value = { top: y, bottom: 1 - y, left: x, right: 1 - x }[dragging];
    margins = clampMargins({ ...margins, [dragging]: value });
  }

  const pct = (v: number) => `${(v * 100).toFixed(2)}%`;
  const SIDES: (keyof CropMargins)[] = ['top', 'bottom', 'left', 'right'];
</script>

<svelte:window on:pointermove={move} on:pointerup={() => (dragging = null)} on:pointercancel={() => (dragging = null)} />

<div class="fixed inset-0 z-[300] bg-black/40 flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={title}>
  <div class="bg-white w-full max-w-md rounded-t-xl sm:rounded-xl px-5 pt-5 max-h-[95dvh] overflow-y-auto" style="padding-bottom: calc(1.25rem + env(safe-area-inset-bottom));">
    <h2 class="text-2xl font-semibold text-gray-900">{title}</h2>
    <p class="text-sm text-gray-500 mt-0.5 mb-4">{hint}</p>

    <div bind:this={box} class="crop-area relative mx-auto w-fit select-none touch-none">
      <img src={original} alt="The piece to crop" class="block w-auto h-auto max-w-full sm:max-w-[300px] max-h-[calc(100dvh-15rem)] pointer-events-none" draggable="false" />
      <!-- shade outside the frame -->
      <div class="absolute left-0 right-0 top-0 bg-white/75" style="height: {pct(margins.top)}"></div>
      <div class="absolute left-0 right-0 bottom-0 bg-white/75" style="height: {pct(margins.bottom)}"></div>
      <div class="absolute left-0 bg-white/75" style="top: {pct(margins.top)}; bottom: {pct(margins.bottom)}; width: {pct(margins.left)}"></div>
      <div class="absolute right-0 bg-white/75" style="top: {pct(margins.top)}; bottom: {pct(margins.bottom)}; width: {pct(margins.right)}"></div>
      <!-- the frame and its four handles -->
      <div class="absolute border-2 pointer-events-none" style="border-color: var(--accent); top: {pct(margins.top)}; bottom: {pct(margins.bottom)}; left: {pct(margins.left)}; right: {pct(margins.right)};"></div>
      {#each SIDES as side}
        {@const vertical = side === 'top' || side === 'bottom'}
        <button
          type="button"
          aria-label="Move the {side} side"
          data-side={side}
          on:pointerdown={(e) => grab(side, e)}
          class="handle absolute flex items-center justify-center {vertical ? 'cursor-ns-resize' : 'cursor-ew-resize'}"
          style={vertical
            ? `left: calc(${pct(margins.left)} + (100% - ${pct(margins.left)} - ${pct(margins.right)}) / 2 - 22px); ${side}: calc(${pct(margins[side])} - 22px); width: 44px; height: 44px;`
            : `top: calc(${pct(margins.top)} + (100% - ${pct(margins.top)} - ${pct(margins.bottom)}) / 2 - 22px); ${side}: calc(${pct(margins[side])} - 22px); width: 44px; height: 44px;`}
        >
          <span class="block rounded-full" style="background: var(--accent); {vertical ? 'width: 28px; height: 6px;' : 'width: 6px; height: 28px;'}"></span>
        </button>
      {/each}
    </div>

    <div class="mt-5 flex gap-2">
      <button type="button" on:click={() => dispatch('cancel')} class="px-4 py-3 rounded-md border border-gray-300 text-sm text-gray-700">Cancel</button>
      <button type="button" on:click={() => (margins = clampMargins({ top: 0, bottom: 0, left: 0, right: 0 }))} class="px-4 py-3 rounded-md text-sm text-gray-500 hover:text-black">Reset</button>
      <button type="button" on:click={() => dispatch('apply', margins)} class="flex-1 py-3 rounded-md text-sm text-white" style="background: var(--accent);">
        {isCropped(margins) ? applyLabel : wholeLabel}
      </button>
    </div>
  </div>
</div>

<style>
  /* a light check pattern, so the cut-out piece is visible on it */
  .crop-area {
    background-color: #fff;
    background-image: linear-gradient(45deg, #f1f1f1 25%, transparent 25%), linear-gradient(-45deg, #f1f1f1 25%, transparent 25%),
      linear-gradient(45deg, transparent 75%, #f1f1f1 75%), linear-gradient(-45deg, transparent 75%, #f1f1f1 75%);
    background-size: 16px 16px;
    background-position: 0 0, 0 8px, 8px -8px, -8px 0;
  }
</style>
