<script lang="ts">
  import { LOOKS } from '$lib/looks';
  import type { LookId } from '$lib/looks';

  /** One choice for the day: the look (it sets both the occasion filter and the style, see looks.ts). A compact list. */
  export let look: LookId;
</script>

<label class="flex items-center gap-3 mb-4">
  <span class="text-sm text-gray-500">Look</span>
  <select
    bind:value={look}
    aria-label="Look"
    class="flex-1 rounded-md border-gray-300 text-base focus:border-pink-600 focus:ring-pink-600"
  >
    {#each LOOKS as l}
      <option value={l.id}>{l.label}</option>
    {/each}
  </select>
</label>
