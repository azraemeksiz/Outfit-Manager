<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import { OCCASION_TAGS, SEASON_TAGS, seasonLabel, tagError } from '$lib/tags';

  /** One untagged piece: choose its seasons and occasions, then save or skip. */
  export let item: {
    id: number;
    name: string;
    category: string;
    photo_url?: string | null;
    seasons?: string[] | null;
    occasions?: string[] | null;
  };
  /** How many untagged pieces are still waiting (this one included). */
  export let remaining = 1;
  /** Error from the last save, shown under the buttons. */
  export let error = '';
  export let saving = false;

  const dispatch = createEventDispatcher<{ save: { seasons: string[]; occasions: string[] }; skip: void }>();

  // Tags the piece already has stay selected.
  let seasons: string[] = (item.seasons ?? []).filter((s) => (SEASON_TAGS as readonly string[]).includes(s));
  let occasions: string[] = (item.occasions ?? []).filter((o) => (OCCASION_TAGS as readonly string[]).includes(o));
  let problem = '';

  const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);

  function save() {
    problem = tagError({ seasons, occasions }) ?? '';
    if (problem) return;
    dispatch('save', { seasons, occasions });
  }
</script>

<div class="bg-white rounded-[24px] p-5 shadow-sm border border-amber-100">
  <div class="flex items-center gap-3 mb-4">
    <div class="w-16 h-20 rounded-2xl overflow-hidden bg-gray-50 flex items-center justify-center shrink-0">
      {#if item.photo_url}
        <img src={item.photo_url} alt={item.name} class="w-full h-full object-cover" />
      {:else}
        <span class="text-[10px] font-bold uppercase text-gray-400">{item.category}</span>
      {/if}
    </div>
    <div class="min-w-0 flex-1">
      <h3 class="font-black text-gray-900 truncate">{item.name}</h3>
      <p class="text-xs text-gray-400 capitalize">{item.category}</p>
    </div>
    <span class="text-xs font-bold text-amber-600 shrink-0">{remaining} left</span>
  </div>

  <p class="text-xs font-black uppercase tracking-widest text-gray-400 mb-2">Season</p>
  <div class="grid grid-cols-2 gap-2 mb-4">
    {#each SEASON_TAGS as s}
      <button
        type="button"
        on:click={() => (seasons = toggle(seasons, s))}
        class="py-2.5 rounded-xl font-bold text-sm transition-all {seasons.includes(s) ? 'bg-pink-500 text-white' : 'bg-gray-50 text-gray-400'}"
      >{seasonLabel(s)}</button>
    {/each}
  </div>

  <p class="text-xs font-black uppercase tracking-widest text-gray-400 mb-2">Occasion</p>
  <div class="grid grid-cols-3 gap-2 mb-4">
    {#each OCCASION_TAGS as o}
      <button
        type="button"
        on:click={() => (occasions = toggle(occasions, o))}
        class="py-2.5 rounded-xl font-bold text-sm transition-all {occasions.includes(o) ? 'bg-pink-500 text-white' : 'bg-gray-50 text-gray-400'}"
      >{o}</button>
    {/each}
  </div>

  {#if problem || error}
    <p class="text-xs font-bold text-red-500 mb-3">{problem || error}</p>
  {/if}

  <div class="flex gap-2">
    <button
      type="button"
      on:click={save}
      disabled={saving}
      class="flex-1 text-white py-3 rounded-xl font-black text-sm disabled:opacity-50"
      style="background: linear-gradient(135deg, #f472b6, #ec4899)"
    >Save &amp; next</button>
    <button type="button" on:click={() => dispatch('skip')} class="px-4 py-3 rounded-xl font-bold text-sm text-gray-400 bg-gray-50">Skip</button>
  </div>
</div>
