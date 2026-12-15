<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import type { Suggestion } from '$lib/types';
  import type { DislikeReason } from '$lib/personal';
  import { explainOutfit } from '$lib/explain';
  import { scoreBadgeColor, scoreLabel } from '$lib/scoreLabel';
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
  /** A note after a piece was swapped. */
  export let swapNote = '';
  /** True while the last piece swap on this card can be taken back. */
  export let canUndoSwap = false;
  /** Today's temperature, for "Right for 14°C". */
  export let temperature: number | null = null;
  /** The points per criterion are behind a button. */
  let showDetails = false;
  $: reasons = explainOutfit(suggestion, { temperature, lookLabel });

  const dispatch = createEventDispatcher<{ add: void; worn: void; dislike: { reason: DislikeReason | null; feel?: 'cold' | 'warm' }; undo: void; swap: number; undoSwap: void }>();
  /** The dislike button first asks why: 'reasons', then for one piece 'pieces'. */
  let asking: 'reasons' | 'pieces' | 'weather' | null = null;
  const REASONS: { id: DislikeReason; label: string }[] = [
    { id: 'colours', label: '🎨 The colours' },
    { id: 'style', label: '👗 The style' }
  ];
  const say = (reason: DislikeReason | null, feel?: 'cold' | 'warm') => {
    asking = null;
    dispatch('dislike', feel ? { reason, feel } : { reason });
  };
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
<div class="bg-white rounded-lg p-6 border border-gray-50 flex items-center justify-between gap-3">
  <p class="text-sm font-semibold text-gray-500">{dislikedText[dislikedReason ?? ''] ?? "We won't suggest this outfit for the next 30 days."}</p>
  <button on:click={() => dispatch('undo')} class="text-sm font-semibold text-pink-500 hover:underline">Undo</button>
</div>
{:else}
<div class="bg-white rounded-lg p-6 border border-gray-50">
  <div class="flex items-center justify-between mb-3">
    <span class="text-xs font-semibold text-gray-400">Outfit {index + 1}</span>
    <div class="flex items-center gap-2">
      <span class="text-xs font-semibold px-2.5 py-1 rounded-full {scoreBadgeColor(suggestion.score)}">
        {scoreLabel(suggestion.score)}
      </span>
    </div>
  </div>

  {#if reasons.length}
    <ul class="mb-3 space-y-1 text-sm text-gray-700">
      {#each reasons as r}<li class="flex gap-2"><span class="text-gray-300">•</span><span>{r}</span></li>{/each}
    </ul>
  {/if}

  <div class="flex gap-2 flex-wrap mb-4">
    {#if suggestion.restedPick}
      <span class="text-[11px] font-semibold bg-emerald-50 text-emerald-600 px-2.5 py-1 rounded-full">
        ✨ Something you haven't worn in a while
      </span>
    {/if}
    {#if suggestion.scoreBreakdown.combinationStatus === 'recent_repeat'}
      <span class="text-[11px] font-semibold bg-red-50 text-red-400 px-2.5 py-1 rounded-full">
        🔁 Worn recently
      </span>
    {/if}
    {#if suggestion.scoreBreakdown.offStyle}
      <span class="text-[11px] font-semibold bg-orange-50 text-orange-600 px-2.5 py-1 rounded-full">
        ⚠ Off-style: too much print or colour for this style
      </span>
    {/if}
    {#if suggestion.coatOffLook}
      <span class="text-[11px] font-semibold bg-amber-50 text-amber-600 px-2.5 py-1 rounded-full">
        🧥 Your coat is louder than {lookLabel} likes, but you need one today
      </span>
    {/if}
    {#if suggestion.layersHint}
      <span class="text-[11px] font-semibold bg-amber-50 text-amber-600 px-2.5 py-1 rounded-full">
        🧣 Cold day: wear a warm layer underneath and take a hat
      </span>
    {/if}
    {#if suggestion.tightsHint}
      <span class="text-[11px] font-semibold bg-amber-50 text-amber-600 px-2.5 py-1 rounded-full">
        🧦 Cool day: wear tights underneath
      </span>
    {/if}
    {#if suggestion.outerwearMissing}
      <span class="text-[11px] font-semibold bg-red-50 text-red-500 px-2.5 py-1 rounded-full">
        🧥 It's cold, but no suitable coat in your wardrobe
      </span>
    {/if}
    {#if suggestion.shoesMissing}
      <span class="text-[11px] font-semibold bg-red-50 text-red-500 px-2.5 py-1 rounded-full">
        👞 No suitable shoes in your wardrobe for this look
      </span>
    {/if}
  </div>

  <button on:click={() => (showDetails = !showDetails)} class="text-xs font-semibold text-gray-400 hover:text-gray-600 mb-3">
    {showDetails ? 'Hide score details' : 'Score details'}
  </button>
  {#if showDetails}
    <div class="flex gap-2 flex-wrap mb-4">
      <span class="text-[11px] font-semibold bg-gray-100 text-gray-600 px-2.5 py-1 rounded-full">Total {suggestion.score}/100</span>
      {#if suggestion.scoreBreakdown.max.weather > 0}
      <span class="text-[11px] font-semibold bg-sky-50 text-sky-600 px-2.5 py-1 rounded-full">
        🌤 Weather {suggestion.scoreBreakdown.weather}/{suggestion.scoreBreakdown.max.weather}
      </span>
      {/if}
      <span class="text-[11px] font-semibold bg-purple-50 text-purple-600 px-2.5 py-1 rounded-full">
        🎨 Color {suggestion.scoreBreakdown.color}/{suggestion.scoreBreakdown.max.color}
      </span>
      <span class="text-[11px] font-semibold bg-pink-50 text-pink-600 px-2.5 py-1 rounded-full">
        🌀 Pattern {suggestion.scoreBreakdown.pattern}/{suggestion.scoreBreakdown.max.pattern}
      </span>
      {#if suggestion.scoreBreakdown.max.occasion > 0}
        <span class="text-[11px] font-semibold bg-orange-50 text-orange-600 px-2.5 py-1 rounded-full">
          🎯 {lookLabel} {suggestion.scoreBreakdown.occasion}/{suggestion.scoreBreakdown.max.occasion}
        </span>
      {/if}
      {#if suggestion.scoreBreakdown.max.silhouette > 0}
        <span class="text-[11px] font-semibold bg-teal-50 text-teal-600 px-2.5 py-1 rounded-full">
          👖 Fit {suggestion.scoreBreakdown.silhouette}/{suggestion.scoreBreakdown.max.silhouette}{suggestion.scoreBreakdown.silhouetteType ? ` · ${silhouetteLabels[suggestion.scoreBreakdown.silhouetteType]}` : ' · not tagged'}
        </span>
      {/if}
      <span class="text-[11px] font-semibold bg-green-50 text-green-600 px-2.5 py-1 rounded-full">
        ⏱ Freshness {suggestion.scoreBreakdown.history}/{suggestion.scoreBreakdown.max.history}
      </span>
      {#if suggestion.scoreBreakdown.personal !== 0}
        <span class="text-[11px] font-semibold bg-rose-50 text-rose-500 px-2.5 py-1 rounded-full">
          💗 Your taste {suggestion.scoreBreakdown.personal > 0 ? '+' : ''}{suggestion.scoreBreakdown.personal}
        </span>
      {/if}
      {#if suggestion.scoreBreakdown.colorHarmony}
        <span class="text-[11px] font-semibold bg-yellow-50 text-yellow-600 px-2.5 py-1 rounded-full">
          🎨 {harmonyLabels[suggestion.scoreBreakdown.colorHarmony]}
        </span>
      {/if}
    </div>
  {/if}

  <div class="grid grid-cols-4 gap-3 mb-4">
    {#each suggestion.items as item}
      <div class="text-center">
        <div class="aspect-square rounded-lg overflow-hidden bg-[#F1F4F9] mb-2 flex items-center justify-center">
          {#if item.photo_url}
            <img src={item.photo_url} alt={item.name} class="w-full h-full object-cover" />
          {:else}
            <div class="w-full h-full" style="background-color: {item.selected_color || '#e5e7eb'}"></div>
          {/if}
        </div>
        <p class="text-xs font-semibold text-gray-700 truncate">{item.name}</p>
        <p class="text-[10px] text-gray-400 capitalize">{item.category}</p>
      </div>
    {/each}
  </div>

  {#if worn}
    <p class="w-full py-3 mb-2 rounded-lg bg-green-50 text-green-600 font-semibold text-sm text-center">✓ Worn today</p>
  {:else}
    <button
      on:click={() => dispatch('worn')}
      class="w-full py-3 mb-2 rounded-lg bg-pink-500 text-white font-semibold text-sm hover:bg-pink-600 active:scale-95 transition-all"
    >
      👕 I wore this today
    </button>
  {/if}

  {#if saved}
    <a href="/calendar" class="flex items-center justify-center gap-2 w-full py-3 rounded-lg bg-green-50 text-green-600 font-medium text-sm text-center hover:bg-green-100 transition-all">
      ✓ Saved to Calendar <span class="text-green-400">→</span>
    </a>
  {:else}
    <button
      on:click={() => dispatch('add')}
      class="w-full py-3 rounded-lg bg-[#F1F4F9] text-gray-600 font-medium text-sm hover:bg-[#e8ecf4] active:scale-95 transition-all"
    >
      📅 Add to Calendar
    </button>
  {/if}

  {#if swapNote}
    <p class="mt-3 text-xs font-semibold text-gray-500 text-center">
      🔄 {swapNote}
      {#if canUndoSwap}
        <button on:click={() => dispatch('undoSwap')} class="ml-1 font-semibold text-pink-500 hover:underline">Undo</button>
      {/if}
    </p>
  {/if}

  {#if !worn}
    {#if asking === 'reasons'}
      <div class="mt-3 rounded-lg bg-gray-50 p-3">
        <p class="text-xs font-semibold text-gray-500 mb-2">What don't you like? The app learns only that.</p>
        <div class="flex flex-wrap gap-2">
          {#each REASONS as r}
            <button on:click={() => say(r.id)} class="px-3 py-1.5 rounded-full bg-white border border-gray-200 text-xs font-semibold text-gray-600 hover:border-pink-300">{r.label}</button>
          {/each}
          <button on:click={() => (asking = 'weather')} class="px-3 py-1.5 rounded-full bg-white border border-gray-200 text-xs font-semibold text-gray-600 hover:border-pink-300">🌦️ Not for today's weather</button>
          <button on:click={() => (asking = 'pieces')} class="px-3 py-1.5 rounded-full bg-white border border-gray-200 text-xs font-semibold text-gray-600 hover:border-pink-300">🔄 One piece</button>
          <button on:click={() => say(null)} class="px-3 py-1.5 rounded-full text-xs font-semibold text-gray-400 hover:text-gray-600">Skip</button>
          <button on:click={() => (asking = null)} class="px-3 py-1.5 rounded-full text-xs font-semibold text-gray-400 hover:text-gray-600">Cancel</button>
        </div>
      </div>
    {:else if asking === 'weather'}
      <div class="mt-3 rounded-lg bg-gray-50 p-3">
        <p class="text-xs font-semibold text-gray-500 mb-2">In this outfit today you would be...</p>
        <div class="flex flex-wrap gap-2">
          <button on:click={() => say('weather', 'cold')} class="px-3 py-1.5 rounded-full bg-white border border-gray-200 text-xs font-semibold text-gray-600 hover:border-pink-300">🥶 Too cold</button>
          <button on:click={() => say('weather', 'warm')} class="px-3 py-1.5 rounded-full bg-white border border-gray-200 text-xs font-semibold text-gray-600 hover:border-pink-300">🥵 Too warm</button>
          <button on:click={() => say('weather')} class="px-3 py-1.5 rounded-full bg-white border border-gray-200 text-xs font-semibold text-gray-600 hover:border-pink-300">Something else (rain, wind)</button>
          <button on:click={() => (asking = 'reasons')} class="px-3 py-1.5 rounded-full text-xs font-semibold text-gray-400 hover:text-gray-600">Back</button>
        </div>
      </div>
    {:else if asking === 'pieces'}
      <div class="mt-3 rounded-lg bg-gray-50 p-3">
        <p class="text-xs font-semibold text-gray-500 mb-2">Which piece doesn't go with this outfit? It is swapped for another.</p>
        <div class="flex flex-wrap gap-2">
          {#each suggestion.items as item}
            <button on:click={() => { asking = null; dispatch('swap', item.id); }} class="px-3 py-1.5 rounded-full bg-white border border-gray-200 text-xs font-semibold text-gray-600 hover:border-pink-300">{item.name}</button>
          {/each}
          <button on:click={() => (asking = 'reasons')} class="px-3 py-1.5 rounded-full text-xs font-semibold text-gray-400 hover:text-gray-600">Back</button>
        </div>
      </div>
    {:else}
      <button on:click={() => (asking = 'reasons')} class="w-full mt-2 py-2 text-xs font-semibold text-gray-400 hover:text-gray-600 transition-all">
        👎 I don't like this outfit
      </button>
    {/if}
  {/if}
</div>
{/if}
