<script lang="ts" module>
  import type { Sky as SkyKind } from './dayWeather';
  /** Icon colour per kind of weather (also used by the one-line weather on the suggest page). */
  export const SKY_COLOR: Record<SkyKind, string> = {
    clear: '#d99a1e',
    cloudy: '#7b8794',
    fog: '#8a939c',
    rain: '#3f6fa8',
    snow: '#6c9bd2',
    storm: '#5b5f86'
  };
</script>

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

  /** A soft background per kind of weather, so the card is not just black on white. */
  const TINT: Record<Sky, { bg: string }> = {
    clear: { bg: 'linear-gradient(160deg, #fff6df 0%, #ffffff 70%)' },
    cloudy: { bg: 'linear-gradient(160deg, #eef1f4 0%, #ffffff 70%)' },
    fog: { bg: 'linear-gradient(160deg, #eef0f2 0%, #ffffff 70%)' },
    rain: { bg: 'linear-gradient(160deg, #e6eef8 0%, #ffffff 70%)' },
    snow: { bg: 'linear-gradient(160deg, #eef4fb 0%, #ffffff 70%)' },
    storm: { bg: 'linear-gradient(160deg, #e7e8f0 0%, #ffffff 70%)' }
  };
  const iconColor = (s: Sky) => SKY_COLOR[s];
</script>

<section class="rounded-lg border border-gray-200 p-5" style="background: {sky ? TINT[sky].bg : '#fff'};">
  <div class="flex items-start justify-between gap-4">
    <div>
      {#if place}<p class="text-base text-gray-800">{place}</p>{/if}
      <p class="text-5xl font-light text-gray-900 mt-1 tabular-nums">{temperature}°C</p>
      <p class="text-sm text-gray-500 mt-1">
        {note}{#if sky} · {SKY_TEXT[sky]}{/if}
      </p>
      {#if range}<p class="text-sm text-gray-500">H {range.high}° · L {range.low}°</p>{/if}
    </div>
    {#if sky}<span class="mt-1" style="color: {iconColor(sky)}"><Icon name={sky} size={52} /></span>{/if}
  </div>

  {#if hours.length}
    <div class="flex gap-5 overflow-x-auto mt-5 pt-4 border-t border-black/5 -mx-5 px-5" aria-label="Coming hours">
      {#each hours as h, i}
        <div class="flex flex-col items-center gap-1.5 shrink-0 text-sm">
          <span class="text-gray-500">{i === 0 ? 'Now' : String(h.hour).padStart(2, '0')}</span>
          <span style="color: {iconColor(h.sky)}"><Icon name={h.sky} size={22} /></span>
          <span class="text-gray-900 tabular-nums">{h.temperature}°</span>
          <span class="text-xs h-4 text-sky-700">{h.rainChance >= 30 ? `${h.rainChance}%` : ''}</span>
        </div>
      {/each}
    </div>
  {/if}
</section>
