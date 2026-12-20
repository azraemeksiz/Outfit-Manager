<script lang="ts">
  import OutfitBoard from '$lib/OutfitBoard.svelte';
  import { createEventDispatcher } from 'svelte';
  import type { Suggestion } from '$lib/types';
  import { outfitColours, shadeName } from '$lib/personal';
  import type { DislikeReason } from '$lib/personal';
  import { explainOutfit } from '$lib/explain';
  import { scoreLabel } from '$lib/scoreLabel';
  /** One suggested outfit: score, score breakdown chips, its pieces and the "Add to Calendar" button. */
  export let suggestion: Suggestion;
  export let index: number;
  /** Name of the chosen look, shown on the occasion chip. */
  export let lookLabel: string;
  /** True once this outfit has been saved to the calendar. */
  export let saved = false;
  /** True once this outfit has been recorded as worn today. */
  export let worn = false;
  /** True when the user said they do not like this outfit: the card only offers Undo. */
  export let disliked = false;
  /** Why the user did not like it (shown on the card afterwards). */
  export let dislikedReason: DislikeReason | null = null;
  /** The colours the user named, when only some of them were wrong. */
  export let dislikedColours: string[] | null = null;
  /** A note after a piece was swapped. */
  export let swapNote = '';
  /** True while the last piece swap on this card can be taken back. */
  export let canUndoSwap = false;
  /** Today's temperature, for "Right for 14°C". */
  export let temperature: number | null = null;
  /** The points per criterion are behind a button. */
  let showDetails = false;
  $: reasons = explainOutfit(suggestion, { temperature, lookLabel });

  const dispatch = createEventDispatcher<{ add: void; worn: void; dislike: { reason: DislikeReason | null; feel?: 'cold' | 'warm'; colours?: string[] }; undo: void; swap: number; undoSwap: void }>();
  /** The dislike button first asks why: 'reasons', then for one piece 'pieces', for the colours 'colours'. */
  let asking: 'reasons' | 'colours' | 'pieces' | 'weather' | null = null;
  const REASONS: { id: DislikeReason; label: string }[] = [
    { id: 'colours', label: 'The colours' },
    { id: 'style', label: 'The style' }
  ];
  const say = (reason: DislikeReason | null, feel?: 'cold' | 'warm') => {
    asking = null;
    dispatch('dislike', feel ? { reason, feel } : { reason });
  };
  $: colours = outfitColours(suggestion.items);
  let picked: string[] = [];
  const togglePicked = (hex: string) => (picked = picked.includes(hex) ? picked.filter((h) => h !== hex) : [...picked, hex]);
  function sayReason(reason: DislikeReason) {
    // with one colour there is nothing to choose
    if (reason !== 'colours' || colours.length < 2) return say(reason);
    picked = [];
    asking = 'colours';
  }
  function sayColours(hexes: string[]) {
    asking = null;
    dispatch('dislike', hexes.length ? { reason: 'colours', colours: hexes } : { reason: 'colours' });
  }
  $: namedText = dislikedColours?.length
    ? `Got it: ${dislikedColours.map(shadeName).join(' with ')} is not for you. We won't suggest this outfit for the next 30 days.`
    : null;
  const dislikedText: Record<string, string> = {
    colours: "Got it: these colours together are not for you. We won't suggest this outfit for the next 30 days.",
    style: "Got it: this style is not for you in this look. We won't suggest it in this look for the next 30 days.",
    weather: 'Got it: not for this weather. It can come back on another day.'
  };

  const silhouetteLabels: Record<string, string> = {
    fitted: 'Fitted',
    regular: 'Regular',
    relaxed: 'Relaxed',
    oversized: 'Oversized',
    contrast: 'Volume contrast'
  };

  const harmonyLabels: Record<string, string> = {
    neutral: 'All neutrals',
    accent: 'Neutrals + one accent',
    monochrome: 'Monochrome',
    analogous: 'Analogous colors',
    complementary: 'Complementary colors',
    'complementary-loud': 'Two bright opposites',
    mixed: 'Mixed colors',
    clash: 'Bold clash'
  };
</script>

{#if disliked}
<div class="rounded-lg border border-gray-200 p-4 flex items-center justify-between gap-3">
  <p class="text-sm text-gray-500">{namedText ?? dislikedText[dislikedReason ?? ''] ?? "We won't suggest this outfit for the next 30 days."}</p>
  <button on:click={() => dispatch('undo')} class="text-sm text-pink-700 hover:underline">Undo</button>
</div>
{:else}
<div class="rounded-lg border border-gray-200 p-4">
  <div class="flex items-baseline justify-between mb-3">
    <span class="text-lg font-semibold text-gray-900">Outfit {index + 1}</span>
    <span class="text-xs text-gray-500">{scoreLabel(suggestion.score)}</span>
  </div>

  <OutfitBoard items={suggestion.items} />
  <p class="mt-2 text-sm text-gray-700">{suggestion.items.map((i) => i.name).join(' · ')}</p>

  {#if reasons.length}
    <ul class="mt-3 space-y-1 text-sm text-gray-600">
      {#each reasons as r}<li class="flex gap-2"><span class="text-gray-300">–</span><span>{r}</span></li>{/each}
    </ul>
  {/if}

  <!-- notes: plain lines, amber only for what needs attention -->
  <div class="mt-3 space-y-1 text-sm">
    {#if suggestion.restedPick}<p class="text-pink-700">Something you haven't worn in a while</p>{/if}
    {#if suggestion.scoreBreakdown.combinationStatus === 'recent_repeat'}<p class="text-gray-500">Worn recently</p>{/if}
    {#if suggestion.scoreBreakdown.offStyle}<p class="text-amber-700">Off-style: too much print or colour for this style</p>{/if}
    {#if suggestion.coatOffLook}<p class="text-amber-700">Your coat does not quite match this outfit, but you need one today</p>{/if}
    {#if suggestion.layersHint}<p class="text-amber-700">Cold day: wear a warm layer underneath and take a hat</p>{/if}
    {#if suggestion.tightsHint}<p class="text-amber-700">Wear tights underneath</p>{/if}
    {#if suggestion.outerwearMissing}<p class="text-red-600">It's cold, and you have no clean coat that suits this look</p>{/if}
    {#if suggestion.jacketMissing}<p>It's cool: take a light jacket (none in your closet fits this outfit)</p>{/if}
    {#if suggestion.shoesMissing}<p class="text-red-600">No suitable shoes in your wardrobe for this look</p>{/if}
  </div>

  <button on:click={() => (showDetails = !showDetails)} class="mt-2 text-xs text-gray-400 hover:text-gray-700">
    {showDetails ? 'Hide score details' : 'Score details'}
  </button>
  {#if showDetails}
    <div class="flex gap-1.5 flex-wrap mt-2">
      <span class="inline-block text-xs text-gray-600 border border-gray-200 rounded-md px-2 py-0.5">Total {suggestion.score}/100</span>
      {#if suggestion.scoreBreakdown.max.weather > 0}
        <span class="inline-block text-xs text-gray-600 border border-gray-200 rounded-md px-2 py-0.5">Weather {suggestion.scoreBreakdown.weather}/{suggestion.scoreBreakdown.max.weather}</span>
      {/if}
      <span class="inline-block text-xs text-gray-600 border border-gray-200 rounded-md px-2 py-0.5">Color {suggestion.scoreBreakdown.color}/{suggestion.scoreBreakdown.max.color}</span>
      <span class="inline-block text-xs text-gray-600 border border-gray-200 rounded-md px-2 py-0.5">Pattern {suggestion.scoreBreakdown.pattern}/{suggestion.scoreBreakdown.max.pattern}</span>
      {#if suggestion.scoreBreakdown.max.occasion > 0}
        <span class="inline-block text-xs text-gray-600 border border-gray-200 rounded-md px-2 py-0.5">{lookLabel} {suggestion.scoreBreakdown.occasion}/{suggestion.scoreBreakdown.max.occasion}</span>
      {/if}
      {#if suggestion.scoreBreakdown.max.silhouette > 0}
        <span class="inline-block text-xs text-gray-600 border border-gray-200 rounded-md px-2 py-0.5">Fit {suggestion.scoreBreakdown.silhouette}/{suggestion.scoreBreakdown.max.silhouette}{suggestion.scoreBreakdown.silhouetteType ? ` · ${silhouetteLabels[suggestion.scoreBreakdown.silhouetteType]}` : ' · not tagged'}</span>
      {/if}
      <span class="inline-block text-xs text-gray-600 border border-gray-200 rounded-md px-2 py-0.5">Freshness {suggestion.scoreBreakdown.history}/{suggestion.scoreBreakdown.max.history}</span>
      {#if suggestion.scoreBreakdown.personal !== 0}
        <span class="inline-block text-xs text-gray-600 border border-gray-200 rounded-md px-2 py-0.5">Your taste {suggestion.scoreBreakdown.personal > 0 ? '+' : ''}{suggestion.scoreBreakdown.personal}</span>
      {/if}
      {#if suggestion.scoreBreakdown.colorHarmony}
        <span class="inline-block text-xs text-gray-600 border border-gray-200 rounded-md px-2 py-0.5">{harmonyLabels[suggestion.scoreBreakdown.colorHarmony]}</span>
      {/if}
    </div>
  {/if}

  <div class="grid grid-cols-2 gap-2 mt-4">
    {#if worn}
      <p class="py-2.5 rounded-md border border-pink-600 text-pink-700 text-sm text-center">✓ Worn today</p>
    {:else}
      <button on:click={() => dispatch('worn')} class="py-2.5 rounded-md text-white text-sm" style="background: var(--accent);">I wore this today</button>
    {/if}
    {#if saved}
      <a href="/calendar" class="py-2.5 rounded-md border border-gray-300 text-gray-700 text-sm text-center hover:border-gray-500">✓ Saved to Calendar →</a>
    {:else}
      <button on:click={() => dispatch('add')} class="py-2.5 rounded-md border border-gray-300 text-gray-700 text-sm hover:border-gray-500">Add to Calendar</button>
    {/if}
  </div>

  {#if swapNote}
    <p class="mt-3 text-xs text-gray-500 text-center">
      {swapNote}
      {#if canUndoSwap}
        <button on:click={() => dispatch('undoSwap')} class="ml-1 text-pink-700 hover:underline">Undo</button>
      {/if}
    </p>
  {/if}

  {#if !worn}
    {#if asking === 'reasons'}
      <div class="mt-3 border-t border-gray-100 pt-3">
        <p class="text-sm text-gray-600 mb-2">What don't you like? Your answer shapes the next suggestions.</p>
        <div class="flex flex-wrap gap-2">
          {#each REASONS as r}
            <button on:click={() => sayReason(r.id)} class="px-3 py-1.5 rounded-md bg-white border border-gray-300 text-sm text-gray-700 hover:border-gray-500">{r.label}</button>
          {/each}
          <button on:click={() => (asking = 'weather')} class="px-3 py-1.5 rounded-md bg-white border border-gray-300 text-sm text-gray-700 hover:border-gray-500">Not for today's weather</button>
          <button on:click={() => (asking = 'pieces')} class="px-3 py-1.5 rounded-md bg-white border border-gray-300 text-sm text-gray-700 hover:border-gray-500">One piece</button>
          <button on:click={() => say(null)} class="px-3 py-1.5 text-sm text-gray-400 hover:text-gray-700">Skip</button>
          <button on:click={() => (asking = null)} class="px-3 py-1.5 text-sm text-gray-400 hover:text-gray-700">Cancel</button>
        </div>
      </div>
    {:else if asking === 'colours'}
      <div class="mt-3 border-t border-gray-100 pt-3">
        <p class="text-sm text-gray-600 mb-2">Which colours? Pick one, or the ones that do not go together.</p>
        <div class="flex flex-wrap gap-2">
          {#each colours as c}
            <button on:click={() => togglePicked(c.hex)} aria-pressed={picked.includes(c.hex)}
              class="px-3 py-1.5 rounded-md bg-white border text-sm text-gray-700 inline-flex items-center gap-2 {picked.includes(c.hex) ? 'border-gray-900 font-medium' : 'border-gray-300 hover:border-gray-500'}">
              <span class="w-3.5 h-3.5 rounded-full border border-gray-200" style="background: {c.hex}"></span>{c.name}
            </button>
          {/each}
        </div>
        <div class="flex flex-wrap gap-2 mt-3">
          <button on:click={() => sayColours(picked)} disabled={!picked.length} class="px-3 py-1.5 rounded-md text-white text-sm disabled:opacity-40" style="background: var(--accent);">Done</button>
          <button on:click={() => sayColours([])} class="px-3 py-1.5 rounded-md bg-white border border-gray-300 text-sm text-gray-700 hover:border-gray-500">All together</button>
          <button on:click={() => (asking = 'reasons')} class="px-3 py-1.5 text-sm text-gray-400 hover:text-gray-700">Back</button>
        </div>
      </div>
    {:else if asking === 'weather'}
      <div class="mt-3 border-t border-gray-100 pt-3">
        <p class="text-sm text-gray-600 mb-2">In this outfit today you would be...</p>
        <div class="flex flex-wrap gap-2">
          <button on:click={() => say('weather', 'cold')} class="px-3 py-1.5 rounded-md bg-white border border-gray-300 text-sm text-gray-700 hover:border-gray-500">Too cold</button>
          <button on:click={() => say('weather', 'warm')} class="px-3 py-1.5 rounded-md bg-white border border-gray-300 text-sm text-gray-700 hover:border-gray-500">Too warm</button>
          <button on:click={() => say('weather')} class="px-3 py-1.5 rounded-md bg-white border border-gray-300 text-sm text-gray-700 hover:border-gray-500">Something else (rain, wind)</button>
          <button on:click={() => (asking = 'reasons')} class="px-3 py-1.5 text-sm text-gray-400 hover:text-gray-700">Back</button>
        </div>
      </div>
    {:else if asking === 'pieces'}
      <div class="mt-3 border-t border-gray-100 pt-3">
        <p class="text-sm text-gray-600 mb-2">Which piece doesn't go with this outfit? It is swapped for another.</p>
        <div class="flex flex-wrap gap-2">
          {#each suggestion.items as item}
            <button on:click={() => { asking = null; dispatch('swap', item.id); }} class="px-3 py-1.5 rounded-md bg-white border border-gray-300 text-sm text-gray-700 hover:border-gray-500">{item.name}</button>
          {/each}
          <button on:click={() => (asking = 'reasons')} class="px-3 py-1.5 text-sm text-gray-400 hover:text-gray-700">Back</button>
        </div>
      </div>
    {:else}
      <button on:click={() => (asking = 'reasons')} class="w-full mt-2 py-2 text-sm text-gray-400 hover:text-gray-700">
        I don't like this outfit
      </button>
    {/if}
  {/if}
</div>
{/if}
