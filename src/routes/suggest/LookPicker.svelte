<script lang="ts">
  import { LOOKS } from '$lib/looks';
  import type { LookId } from '$lib/looks';

  /** One choice for the day: the look (it sets both the occasion filter and the style, see looks.ts). One row that scrolls sideways. */
  export let look: LookId;
</script>

<div class="mb-4">
  <p class="text-sm text-gray-500 mb-2">Look</p>
  <div class="flex gap-2 overflow-x-auto -mx-5 px-5 pb-1" role="radiogroup" aria-label="Look">
    {#each LOOKS as l}
      <button
        role="radio"
        aria-checked={look === l.id}
        on:click={() => (look = l.id)}
        class="flex-shrink-0 px-3.5 py-1.5 rounded-md border text-sm transition-colors {look === l.id ? 'bg-pink-600 border-pink-600 text-white' : 'bg-white border-gray-300 text-gray-700 hover:border-gray-500'}"
      >
        {l.label}
      </button>
    {/each}
  </div>
</div>
