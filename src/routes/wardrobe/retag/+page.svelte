<script lang="ts">
  import { onMount } from 'svelte';
  import { supabase } from '$lib/supabase';
  import { suggestForPiece } from '$lib/typeGuess';
  import type { PieceSuggestion } from '$lib/typeGuess';
  import { embedPhoto, preloadTypeModel } from '$lib/typeModel';
  import type { Item } from '$lib/types';
  import RetagRow from './RetagRow.svelte';

  /**
   * Review the pieces added before garment types existed: the type model looks at every photo and suggests
   * category, type and seasons (the user adds the fit); the user fixes each piece and saves it. Nothing is saved without a tap.
   */
  let items: Item[] = [];
  let loading = true;
  let missingColumn = false;
  let onlyUntyped = true;
  let running = false;
  let progress = '';
  let suggestions: Record<number, PieceSuggestion | null> = {};
  let statuses: Record<number, 'waiting' | 'thinking' | 'done' | 'unavailable'> = {};

  // Pieces saved in this visit stay in the list (with "Saved ✓") instead of jumping away.
  let savedIds = new Set<number>();
  $: shown = onlyUntyped ? items.filter((i) => !i.type || savedIds.has(i.id)) : items;

  onMount(async () => {
    preloadTypeModel(); // the download starts now, so it is ready when "Analyse" is pressed
    const {
      data: { user }
    } = await supabase.auth.getUser();
    if (user) {
      const { data } = await supabase.from('items').select('*').eq('user_id', user.id).order('created_at', { ascending: true });
      items = (data ?? []) as Item[];
      // select('*') returns every column: without the migration there is no "type" key at all.
      missingColumn = items.length > 0 && !('type' in items[0]);
    }
    loading = false;
  });

  async function analyse() {
    running = true;
    const list = shown.filter((i) => statuses[i.id] !== 'done' && !savedIds.has(i.id));
    for (let n = 0; n < list.length; n++) {
      const item = list[n];
      progress = `Photo ${n + 1} / ${list.length}`;
      if (!item.photo_url) {
        statuses = { ...statuses, [item.id]: 'unavailable' };
        continue;
      }
      statuses = { ...statuses, [item.id]: 'thinking' };
      const embedding = await embedPhoto(item.photo_url);
      if (embedding) {
        suggestions = { ...suggestions, [item.id]: suggestForPiece(embedding, item.category) };
        statuses = { ...statuses, [item.id]: 'done' };
      } else {
        statuses = { ...statuses, [item.id]: 'unavailable' };
      }
    }
    progress = 'Done. Check every piece and press Save.';
    running = false;
  }

  function onSaved(updated: Item) {
    savedIds = new Set(savedIds).add(updated.id);
    items = items.map((i) => (i.id === updated.id ? updated : i));
  }
</script>

<div class="min-h-screen bg-[#FFF5F9] pb-24 px-4 pt-6 font-sans">
  <div class="max-w-lg mx-auto">
    <a href="/wardrobe" class="text-pink-500 font-bold text-sm">← Back to Wardrobe</a>
    <h1 class="text-3xl font-black text-gray-900 mt-3 tracking-tight">Review your pieces</h1>
    <p class="text-gray-400 mt-1 text-sm">
      The app looks at each photo and suggests the type, category and seasons. Pick the fit, fix what is wrong and press Save.
      The first time it downloads a model (about 90 MB).
    </p>

    {#if missingColumn}
      <p class="mt-4 text-sm font-bold text-amber-700 bg-amber-50 rounded-2xl p-4">
        The database has no "type" column yet. Run <code>supabase/migrations/20261117_items_type.sql</code> in the Supabase SQL editor, then reload.
      </p>
    {/if}

    {#if loading}
      <p class="mt-6 text-gray-400">Loading your pieces…</p>
    {:else}
      <div class="mt-4 flex items-center justify-between gap-2">
        <label class="text-sm font-bold text-gray-500 flex items-center gap-2">
          <input type="checkbox" bind:checked={onlyUntyped} class="accent-pink-500" />
          Only pieces without a type ({items.filter((i) => !i.type).length})
        </label>
        <button
          on:click={analyse}
          disabled={running || !shown.length}
          class="px-4 py-2 rounded-xl font-bold text-sm text-white disabled:opacity-50"
          style="background: linear-gradient(135deg, #f472b6, #ec4899);"
        >
          {running ? 'Analysing…' : 'Analyse photos'}
        </button>
      </div>
      {#if progress}<p class="mt-2 text-xs font-bold text-gray-400">{progress}</p>{/if}

      {#if !shown.length}
        <p class="mt-6 text-gray-400">Every piece has a type. 🎉</p>
      {/if}

      <div class="mt-4 space-y-3">
        {#each shown as item (item.id)}
          <RetagRow
            {item}
            suggestion={suggestions[item.id] ?? null}
            status={statuses[item.id] ?? 'waiting'}
            on:saved={(e) => onSaved(e.detail)}
          />
        {/each}
      </div>
    {/if}
  </div>
</div>
