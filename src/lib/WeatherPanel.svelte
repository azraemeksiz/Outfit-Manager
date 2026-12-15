<script lang="ts">
  import Icon from './Icon.svelte';
  import { SKY_TEXT } from './dayWeather';
  import type { HourWeather, Sky } from './dayWeather';

  /**
   * The weather like a phone's weather app (2026-12-15): the place, the feels-like temperature now, today's low and
   * high, and a row of the coming hours. Used on the home page and on the suggest page.
   */
  export let place: string | null = null;
  export let temperature: number;
  /** "feels like" for the real weather, "manual" when the user tries another temperature. */
  export let note = 'feels like';
  export let sky: Sky | null = null;
  export let range: { low: number; high: number } | null = null;
  export let hours: HourWeather[] = [];
</script>

<section class="rounded-lg border border-gray-200 p-5">
  <div class="flex items-start justify-between gap-4">
    <div>
      {#if place}<p class="text-sm font-medium text-gray-800">{place}</p>{/if}
      <p class="text-5xl font-light text-gray-900 mt-1 tabular-nums">{temperature}°C</p>
      <p class="text-sm text-gray-500 mt-1">
        {note}{#if sky} · {SKY_TEXT[sky]}{/if}
      </p>
      {#if range}<p class="text-sm text-gray-500">H {range.high}° · L {range.low}°</p>{/if}
    </div>
    {#if sky}<span class="text-gray-700 mt-1"><Icon name={sky} size={44} /></span>{/if}
  </div>

  {#if hours.length}
    <div class="flex gap-5 overflow-x-auto mt-5 pt-4 border-t border-gray-100 -mx-5 px-5" aria-label="Coming hours">
      {#each hours as h, i}
        <div class="flex flex-col items-center gap-1.5 shrink-0 text-sm">
          <span class="text-gray-500">{i === 0 ? 'Now' : String(h.hour).padStart(2, '0')}</span>
          <span class="text-gray-700"><Icon name={h.sky} size={20} /></span>
          <span class="text-gray-900 tabular-nums">{h.temperature}°</span>
          <span class="text-[11px] h-3.5 text-sky-700">{h.rainChance >= 30 ? `${h.rainChance}%` : ''}</span>
        </div>
      {/each}
    </div>
  {/if}
</section>
