<script lang="ts">
  import { onMount } from 'svelte';
  import { supabase } from '$lib/supabase';
  import { isDirty } from '$lib/laundry';
  import { greeting, nextHours, placeName, skyOf, todayRange } from '$lib/dayWeather';
  import type { HourWeather, HourlyWeather } from '$lib/dayWeather';
  import { cached, readCache, writeCache, PLACE_MAX_AGE, WEATHER_MAX_AGE } from '$lib/cache';
  import WeatherPanel from '$lib/WeatherPanel.svelte';
  import Icon from '$lib/Icon.svelte';

  /** Home (2026-12-15): the date, the weather now and later today, the way to today's outfits. */
  let totalItems = 0;
  let dirtyItems = 0;
  let hours: HourWeather[] = [];
  let range: { low: number; high: number } | null = null;
  let place: string | null = null;
  let weatherMessage = 'Loading the weather...';

  const now0 = new Date();
  const today = `${now0.toLocaleDateString('en-GB', { weekday: 'long' })}, ${now0.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`;

  function showWeather(hourly: HourlyWeather) {
    hours = nextHours(hourly, new Date().getHours());
    range = todayRange(hourly);
    weatherMessage = hours.length ? '' : 'The weather could not be loaded.';
  }

  async function loadWeather(lat: number, lon: number) {
    try {
      const hourly = await cached<HourlyWeather>('weather:hourly', WEATHER_MAX_AGE, async () => {
        const res = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=apparent_temperature,precipitation_probability,weather_code&timezone=auto&forecast_days=2`
        );
        return (await res.json()).hourly;
      });
      showWeather(hourly);
    } catch {
      weatherMessage = 'The weather could not be loaded.';
    }
    place = await cached('place', PLACE_MAX_AGE, () => placeName(lat, lon));
  }

  onMount(async () => {
    // switching tabs: what was loaded a few minutes ago is shown at once, without asking for the location again
    const hourly = readCache<HourlyWeather>('weather:hourly', WEATHER_MAX_AGE);
    place = readCache<string>('place', PLACE_MAX_AGE);
    if (hourly) showWeather(hourly);
    else if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => loadWeather(pos.coords.latitude, pos.coords.longitude),
        () => (weatherMessage = 'Allow location access to see the weather.'),
        { timeout: 10000, maximumAge: 600000 }
      );
    } else {
      weatherMessage = 'This browser cannot share its location.';
    }

    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const key = `home:counts:${user.id}`;
      const last = readCache<{ total: number; dirty: number }>(key, Infinity);
      if (last) ({ total: totalItems, dirty: dirtyItems } = last);
      // the numbers are always fetched again (pieces change), but the old ones show meanwhile
      const { data } = await supabase.from('items').select('status').eq('user_id', user.id);
      if (data) {
        totalItems = data.length;
        dirtyItems = data.filter(isDirty).length;
        writeCache(key, { total: totalItems, dirty: dirtyItems });
      }
    }
  });
</script>

<div class="min-h-screen bg-white pb-32 px-5 pt-8 font-sans text-[#111]">
  <div class="max-w-lg mx-auto">
    <header class="flex justify-between items-start mb-6">
      <div>
        <p class="text-sm text-gray-500">{today}</p>
        <h1 class="text-4xl mt-1">{greeting(new Date().getHours())}</h1>
      </div>
      <a href="/settings" class="flex items-center gap-1.5 px-2.5 py-1.5 -mr-1 rounded-md border border-gray-200 text-sm text-gray-700 hover:border-gray-400">
        <Icon name="settings" size={18} /> Settings
      </a>
    </header>

    <div class="mb-5">
      {#if hours.length}
        <WeatherPanel {place} temperature={hours[0].temperature} sky={hours[0].sky} {range} {hours} />
      {:else}
        <p class="rounded-lg border border-gray-200 p-5 text-sm text-gray-500">{weatherMessage}</p>
      {/if}
    </div>

    <a href="/suggest" class="block rounded-lg px-5 py-4 text-white mb-5 active:opacity-90" style="background: var(--accent);">
      <p class="text-lg font-medium">What should I wear today?</p>
      <p class="text-sm opacity-80 mt-0.5">Outfits for the feels-like temperature, from your clean pieces</p>
    </a>

    <div class="grid grid-cols-2 gap-3">
      <a href="/wardrobe" class="border border-gray-200 rounded-lg p-4 hover:border-gray-400">
        <p class="text-xs text-gray-500">In your closet</p>
        <p class="text-2xl mt-1">{totalItems}</p>
      </a>
      <a href="/laundry" class="border border-gray-200 rounded-lg p-4 hover:border-gray-400">
        <p class="text-xs text-gray-500 flex items-center gap-1"><Icon name="basket" size={14} /> To wash</p>
        <p class="text-2xl mt-1">{dirtyItems}</p>
      </a>
    </div>
  </div>
</div>
