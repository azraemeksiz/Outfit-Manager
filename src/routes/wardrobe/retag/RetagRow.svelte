<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import { supabase } from '$lib/supabase';
  import { typesFor } from '$lib/garmentTypes';
  import { FITS, SEASON_TAGS, fitError, needsFit, seasonLabel, tagError, typeError } from '$lib/tags';
  import type { PieceSuggestion } from '$lib/typeGuess';
  import type { Item } from '$lib/types';

  /**
   * One existing piece: the model's suggestion next to what is saved. The user fixes it and saves.
   * Saved seasons are never overwritten silently: a piece that already has seasons keeps them, and the suggested
   * ones are one tap away ("Use suggested seasons"). Empty seasons are filled with the suggestion.
   * Plan v4: no occasion tag (the look decides by type); old occasion tags stay untouched in the database.
   */
  export let item: Item;
  export let suggestion: PieceSuggestion | null = null;
  export let status: 'waiting' | 'thinking' | 'done' | 'unavailable' = 'waiting';

  const dispatch = createEventDispatcher<{ saved: Item }>();
  const CATEGORIES = ['top', 'bottom', 'dress', 'outerwear', 'shoes'];

  let category = item.category;
  let type: string | null = item.type ?? null;
  let seasons: string[] = [...(item.seasons ?? [])];
  // Fit cannot be read from a flat photo: the user picks it (required for clothes, not for shoes).
  let fit: string | null = item.fit ?? null;
  let applied = false;
  let saving = false;
  let saved = false;
  let error = '';

  // The first time a suggestion arrives: take its category and type, fill the seasons only when EMPTY.
  $: if (suggestion && !applied) {
    applied = true;
    category = suggestion.category;
    if (!type && suggestion.type) type = suggestion.type;
    if (!seasons.length) seasons = [...suggestion.seasons];
  }

  $: typeOptions = typesFor(category);
  $: if (type && !typeOptions.some((t) => t.id === type)) type = null;
  $: sameSeasons = !!suggestion && JSON.stringify([...seasons].sort()) === JSON.stringify([...suggestion.seasons].sort());

  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  async function save() {
    error = tagError({ seasons }) ?? typeError(category, type) ?? fitError(category, fit) ?? '';
    if (error) return;
    saving = true;
    const changes = { category, type, seasons, fit: needsFit(category) ? fit : null };
    const { error: e } = await supabase.from('items').update(changes).eq('id', item.id);
    saving = false;
    if (e) {
      error = e.message.includes('type') ? 'The "type" column is missing: run the SQL migration first.' : e.message;
      return;
    }
    saved = true;
    dispatch('saved', { ...item, ...changes });
  }

  const chip = (on: boolean) =>
    `px-3 py-1.5 rounded-xl font-bold text-xs transition-all ${on ? 'bg-pink-500 text-white' : 'bg-gray-50 text-gray-400 hover:bg-gray-100'}`;
</script>

<div class="bg-white rounded-[24px] p-4 shadow-sm border border-gray-50 {saved ? 'opacity-60' : ''}">
  <div class="flex gap-3 items-start">
    <div class="w-20 h-24 rounded-xl overflow-hidden bg-white border border-gray-100 flex-shrink-0">
      {#if item.photo_url}
        <img src={item.photo_url} alt={item.name} class="w-full h-full object-contain" />
      {/if}
    </div>
    <div class="flex-1 min-w-0">
      <p class="font-bold text-gray-800 truncate">{item.name}</p>
      <p class="text-xs mt-0.5 {status === 'unavailable' ? 'text-gray-400' : 'text-gray-500'}">
        {#if status === 'thinking'}
          Looking at the photo…
        {:else if status === 'unavailable'}
          No suggestion (no photo or the model could not run)
        {:else if suggestion?.decision}
          {#if suggestion.decision.mode === 'auto'}
            Suggested: <b>{suggestion.decision.best.label}</b> {Math.round(suggestion.decision.best.p * 100)}%
          {:else}
            Not sure: {suggestion.decision.candidates.map((c) => `${c.label} ${Math.round(c.p * 100)}%`).join(' / ')}
          {/if}
        {:else if status === 'waiting'}
          Waiting…
        {/if}
      </p>
      <select bind:value={category} class="mt-2 w-full bg-gray-50 border-none rounded-xl p-2 text-sm">
        {#each CATEGORIES as c}<option value={c}>{c}</option>{/each}
        {#if category === 'accessory'}<option value="accessory">accessory</option>{/if}
      </select>
    </div>
  </div>

  {#if typeOptions.length}
    <p class="text-[11px] font-black uppercase tracking-widest text-gray-400 mt-3 mb-1">Type</p>
    <div class="flex flex-wrap gap-1.5">
      {#each typeOptions as t}
        <button type="button" class={chip(type === t.id)} on:click={() => (type = type === t.id ? null : t.id)}>{t.label}</button>
      {/each}
    </div>
  {/if}

  {#if needsFit(category)}
    <p class="text-[11px] font-black uppercase tracking-widest text-gray-400 mt-3 mb-1">Fit</p>
    <div class="flex flex-wrap gap-1.5">
      {#each FITS as f}
        <button type="button" class={chip(fit === f)} on:click={() => (fit = fit === f ? null : f)}>{f}</button>
      {/each}
    </div>
  {/if}

  <p class="text-[11px] font-black uppercase tracking-widest text-gray-400 mt-3 mb-1">Season</p>
  <div class="flex flex-wrap gap-1.5">
    {#each SEASON_TAGS as s}
      <button type="button" class={chip(seasons.includes(s))} on:click={() => (seasons = toggle(seasons, s))}>{seasonLabel(s)}</button>
    {/each}
  </div>

  {#if suggestion && !sameSeasons && suggestion.seasons.length}
    <button type="button" on:click={() => suggestion && (seasons = [...suggestion.seasons])} class="mt-3 text-xs font-bold text-pink-500">
      Use suggested seasons: {suggestion.seasons.map(seasonLabel).join(', ')}
    </button>
  {/if}

  {#if error}<p class="mt-2 text-xs font-bold text-red-500">{error}</p>{/if}

  <button
    type="button"
    on:click={save}
    disabled={saving || saved}
    class="mt-3 w-full py-2.5 rounded-xl font-bold text-sm text-white disabled:opacity-60"
    style="background: linear-gradient(135deg, #f472b6, #ec4899);"
  >
    {saved ? 'Saved ✓' : saving ? 'Saving…' : 'Save'}
  </button>
</div>
