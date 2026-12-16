<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import type { Suggestion } from '$lib/types';
  import OutfitBoard from '$lib/OutfitBoard.svelte';

  /**
   * Bottom sheet for saving a suggested outfit to a day of the calendar (2026-12-16): the next seven days are one tap
   * each, a later day is under "Another date". Saving itself is done by the page.
   */
  export let suggestion: Suggestion;
  export let saving = false;
  export let error = '';

  const dispatch = createEventDispatcher<{ close: void; save: string }>();

  const iso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const days = Array.from({ length: 7 }, (_, n) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    const label = n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' });
    return { date: iso(d), label };
  });

  let chosen = '';
  let otherOpen = false;
  let otherDate = '';

  function pick(date: string) {
    if (saving) return;
    chosen = date;
    dispatch('save', date);
  }
</script>

<div
  class="fixed inset-0 bg-black/30 z-[200] flex items-end justify-center"
  on:click|self={() => dispatch('close')}
  role="dialog"
  aria-modal="true"
  aria-label="Add to calendar"
>
  <div class="bg-white rounded-t-xl w-full max-w-lg p-5 pb-10">
    <div class="flex items-center justify-between mb-4">
      <h3 class="text-lg text-gray-900">Which day?</h3>
      <button on:click={() => dispatch('close')} aria-label="Close" class="w-8 h-8 text-xl leading-none text-gray-400 hover:text-gray-700">×</button>
    </div>

    <div class="w-32 mx-auto mb-4">
      <OutfitBoard items={suggestion.items} />
    </div>

    <div class="grid grid-cols-4 gap-2">
      {#each days as day (day.date)}
        <button
          data-day={day.date}
          on:click={() => pick(day.date)}
          disabled={saving}
          class="py-2.5 rounded-md border text-sm transition-colors disabled:opacity-50
            {saving && chosen === day.date ? 'bg-pink-600 border-pink-600 text-white' : 'bg-white border-gray-300 text-gray-700 hover:border-gray-500'}"
        >
          {day.label}
        </button>
      {/each}
      <button
        on:click={() => (otherOpen = !otherOpen)}
        class="py-2.5 rounded-md border text-sm transition-colors {otherOpen ? 'border-gray-500 text-gray-900' : 'border-gray-300 text-gray-500 hover:border-gray-500'}"
      >
        Another date
      </button>
    </div>

    {#if otherOpen}
      <div class="mt-3 flex gap-2">
        <input
          type="date"
          bind:value={otherDate}
          min={days[0].date}
          class="flex-1 rounded-md border-gray-300 px-3 py-2 text-sm focus:border-pink-600 focus:ring-pink-600"
        />
        <button
          on:click={() => otherDate && pick(otherDate)}
          disabled={saving || !otherDate}
          class="px-5 rounded-md text-white text-sm disabled:opacity-40"
          style="background: var(--accent);"
        >
          Save
        </button>
      </div>
    {/if}

    {#if saving}
      <p class="mt-3 text-sm text-gray-500">Saving…</p>
    {/if}
    {#if error}
      <p class="mt-3 text-sm text-red-600">{error}</p>
    {/if}
  </div>
</div>
