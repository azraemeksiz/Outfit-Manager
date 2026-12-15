<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import WeatherPanel from '$lib/WeatherPanel.svelte';
  import type { HourWeather } from '$lib/dayWeather';

  /** Current weather (as on the home page) and the slider for trying another temperature. The page fetches the weather. */
  export let temperature: number | null;
  /** Set by the user to try the app at another temperature; null = use the real weather. */
  export let manualTemperature: number | null = null;
  export let weatherLoading = false;
  export let weatherError = '';
  export let locationAsked = false;
  export let coldThreshold = 15;
  export let heatThreshold = 25;
  export let place: string | null = null;
  export let hours: HourWeather[] = [];
  export let range: { low: number; high: number } | null = null;

  const dispatch = createEventDispatcher<{ retry: void }>();
  let trying = false;
  $: real = manualTemperature === null;
  $: feel = temperature === null ? '' : temperature < coldThreshold ? 'Cold' : temperature > heatThreshold ? 'Warm' : 'Mild';
</script>

<div class="mb-5">
  {#if real && weatherLoading}
    <p class="rounded-lg border border-gray-200 p-5 text-sm text-gray-500">Fetching weather...</p>
  {:else if real && weatherError}
    <div class="rounded-lg border border-gray-200 p-5">
      <p class="text-sm text-red-600">{weatherError}</p>
      <p class="text-sm text-gray-500 mt-1">Suggestions will be based on color and preferences only.</p>
      <button on:click={() => dispatch('retry')} class="mt-2 text-sm text-pink-700 hover:underline">Try again</button>
    </div>
  {:else if temperature !== null}
    <WeatherPanel
      place={real ? place : null}
      {temperature}
      note={real ? 'feels like' : 'manual'}
      sky={real ? (hours[0]?.sky ?? null) : null}
      range={real ? range : null}
      hours={real ? hours : []}
    />
    <p class="text-sm text-gray-600 mt-2">{feel} for you: the outfits below are picked for {temperature}°C.</p>
  {:else}
    <p class="rounded-lg border border-gray-200 p-5 text-sm text-gray-500">{locationAsked ? 'Detecting location...' : 'Allow location access to see the weather.'}</p>
  {/if}

  <!-- trying the suggestions at another temperature -->
  <div class="mt-2 flex items-center justify-between">
    <button on:click={() => (trying = !trying)} class="text-sm text-gray-500 hover:text-black">
      {trying ? 'Hide' : 'Try another temperature'}
    </button>
    {#if !real}
      <button on:click={() => (manualTemperature = null)} class="text-sm text-pink-700 hover:underline">Use real weather</button>
    {/if}
  </div>
  {#if trying || !real}
    <div class="mt-2">
      <input
        type="range"
        min="-10"
        max="45"
        step="1"
        value={manualTemperature ?? temperature ?? 20}
        on:input={(e) => (manualTemperature = Number(e.currentTarget.value))}
        aria-label="Try another temperature"
        class="w-full accent-pink-600"
      />
      <div class="flex justify-between text-xs text-gray-400 mt-1">
        <span>-10°</span>
        <span>{manualTemperature !== null ? `${manualTemperature}° (manual)` : 'drag to try'}</span>
        <span>45°</span>
      </div>
    </div>
  {/if}
</div>
