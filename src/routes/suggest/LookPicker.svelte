<script lang="ts">
  import { LOOKS } from '$lib/looks';
  import type { LookId } from '$lib/looks';

  /** One choice for the day: the look (it sets both the occasion filter and the style, see looks.ts). */
  export let look: LookId;
</script>

<div class="bg-white rounded-[24px] p-6 mb-6 shadow-sm border border-gray-50">
  <p class="text-xs font-black uppercase tracking-widest text-gray-400 mb-3">Today's look</p>
  <div class="flex gap-2 flex-wrap">
    {#each LOOKS as l}
      <button
        on:click={() => (look = l.id)}
        class="px-4 py-2 rounded-2xl font-bold text-sm transition-all {look === l.id ? 'bg-pink-500 text-white' : 'bg-gray-50 text-gray-500 hover:bg-gray-100'}"
      >
        {l.emoji} {l.label}
      </button>
    {/each}
  </div>
</div>
