<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import Icon from '$lib/Icon.svelte';
  import { SKY_COLOR } from '$lib/WeatherPanel.svelte';
  import type { HourWeather } from '$lib/dayWeather';

  /** The weather in one line (the full weather is on the home page) and the slider for trying another temperature. The page fetches the weather. */
  export let temperature: number | null;
  /** Set by the user to try the app at another temperature; null = use the real weather. */
  export let manualTemperature: number | null = null;
  export let weatherLoading = false;
  export let weatherError = '';
  export let locationAsked = false;
  export let coldThreshold = 15;
  export let heatThreshold = 25;
  export let hours: HourWeather[] = [];

  const dispatch = createEventDispatcher<{ retry: void }>();
  $: real = manualTemperature === null;
  $: feel = temperature === null ? '' : temperature < coldThreshold ? 'Cold' : temperature > heatThreshold ? 'Warm' : 'Mild';
</script>

<div class="mb-4">
  {#if real && weatherLoading}
    <p class="text-sm text-gray-500">Fetching weather...</p>
  {:else if real && weatherError}
    <p class="text-sm text-red-600">
      {weatherError} Suggestions will be based on color and preferences only.
      <button on:click={() => dispatch('retry')} class="ml-1 text-pink-700 hover:underline">Try again</button>
    </p>
  {:else if temperature !== null}
    <!-- one line: the full weather is on the home page (2026-12-15) -->
    <div class="flex items-center gap-2 text-gray-800">
      {#if real && hours[0]}<span style="color: {SKY_COLOR[hours[0].sky]}"><Icon name={hours[0].sky} size={22} /></span>{/if}
      <span class="text-lg tabular-nums">{temperature}°C</span>
      <span class="text-sm text-gray-500">{real ? 'feels like' : 'manual'} · {feel} for you</span>
    </div>
  {:else}
    <p class="text-sm text-gray-500">{locationAsked ? 'Detecting location...' : 'Allow location access to see the weather.'}</p>
  {/if}

  <!-- the temperature slider, always visible (user request 2026-12-15); also the way on when the weather fails -->
  <div class="mt-3">
    <div class="flex items-center justify-between text-xs text-gray-500 mb-1">
      <span>Try another temperature</span>
      {#if !real}
        <button on:click={() => (manualTemperature = null)} class="text-pink-700 hover:underline">Use real weather</button>
      {/if}
    </div>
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
</div>
