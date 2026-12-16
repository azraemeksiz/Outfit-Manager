<script lang="ts">
  import { LOOKS } from '$lib/looks';
  import type { LookId } from '$lib/looks';

  /** One choice for the day: the look (it sets both the occasion filter and the style, see looks.ts). All looks visible at once in a grid (2026-12-16). */
  export let look: LookId;
</script>

<div class="mb-4">
  <p class="text-sm text-gray-500 mb-2">Look</p>
  <div class="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Look">
    {#each LOOKS as l}
      <button
        role="radio"
        aria-checked={look === l.id}
        on:click={() => (look = l.id)}
        class="px-2 py-2 rounded-md border text-sm transition-colors {look === l.id ? 'bg-pink-600 border-pink-600 text-white' : 'bg-white border-gray-300 text-gray-700 hover:border-gray-500'}"
      >
        {l.label}
      </button>
    {/each}
  </div>
</div>
