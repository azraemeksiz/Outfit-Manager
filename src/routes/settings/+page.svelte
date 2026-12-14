<script lang="ts">
  import { onMount } from 'svelte';
  import { supabase } from '$lib/supabase';
  import { lightJacketLimit } from '$lib/comfortZones';
  import { buildTaste, describeTaste } from '$lib/personal';
  import type { FeedbackEntry } from '$lib/personal';

  /** Below this the user needs a warm coat. */
  let coldThreshold = 15;
  /** Above this it is warm for the user. */
  let heatThreshold = 25;
  /** The user's own light jacket limit; null until set (then it starts 5 degrees above the coat temperature). */
  let lightMax: number | null = null;
  let loading = true;
  let saving = false;
  let message = '';
  /** What the app has learned from the "worn" and "dislike" buttons, in plain words. */
  let learned: string[] = [];

  // Slider ends: wide enough for every climate the app is used in.
  const COLD_MIN = -15;
  const COLD_MAX = 25;
  const HEAT_MIN = 10;
  const HEAT_MAX = 40;

  // The light jacket limit always lies between the other two: it moves along when they move.
  $: lightLimit = lightJacketLimit(coldThreshold, heatThreshold, lightMax);
  $: span = Math.max(1, HEAT_MAX - COLD_MIN);
  const pos = (t: number) => `${(((t - COLD_MIN) / span) * 100).toFixed(1)}%`;

  onMount(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data } = await supabase
        .from('profiles')
        .select('cold_threshold_pref, heat_threshold_pref, light_outerwear_max_pref')
        .eq('id', user.id)
        .single();
      if (data) {
        coldThreshold = data.cold_threshold_pref ?? 15;
        heatThreshold = data.heat_threshold_pref ?? 25;
        lightMax = data.light_outerwear_max_pref ?? null;
      }
      const { data: feedback } = await supabase
        .from('outfit_feedback')
        .select('id, signal, look, outfit_key, items, created_at')
        .eq('user_id', user.id);
      if (feedback) learned = describeTaste(buildTaste(feedback as FeedbackEntry[]));
    }
    loading = false;
  });

  async function saveSettings() {
    message = '';
    if (coldThreshold >= heatThreshold) {
      message = 'Error: Your coat temperature must be lower than your warm temperature.';
      return;
    }
    saving = true;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { saving = false; return; }

    const { error } = await supabase
      .from('profiles')
      .update({
        cold_threshold_pref: coldThreshold,
        heat_threshold_pref: heatThreshold,
        // saved as shown: kept between the other two
        light_outerwear_max_pref: lightMax === null ? null : lightLimit
      })
      .eq('id', user.id);

    if (error) {
      message = `Error: ${error.message}`;
    } else {
      message = 'Settings saved!';
      setTimeout(() => message = '', 2000);
    }
    saving = false;
  }
</script>

<style>
  input[type='range'] {
    -webkit-appearance: none;
    appearance: none;
    width: 100%;
    height: 6px;
    border-radius: 9999px;
    outline: none;
    cursor: pointer;
  }

  input[type='range'].pink-range {
    background: linear-gradient(to right, #f9a8d4, #ec4899);
  }

  input[type='range'].pink-range::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 22px;
    height: 22px;
    border-radius: 9999px;
    background: #ec4899;
    border: 3px solid white;
    box-shadow: 0 2px 8px rgba(236, 72, 153, 0.4);
    cursor: pointer;
  }

  input[type='range'].pink-range::-moz-range-thumb {
    width: 22px;
    height: 22px;
    border-radius: 9999px;
    background: #ec4899;
    border: 3px solid white;
    box-shadow: 0 2px 8px rgba(236, 72, 153, 0.4);
    cursor: pointer;
  }
</style>

<div class="min-h-screen bg-[#FFF5F9] pb-24 p-6 font-sans">
  <div class="max-w-xl mx-auto">

    <header class="mb-8">
      <h1 class="text-4xl font-black text-gray-900 tracking-tight">Settings</h1>
      <p class="text-gray-500 mt-2">
        Everyone feels the cold differently. Tell the app which temperatures feel cold, cool and warm to you,
        and it picks your coat, jacket and shoes from that.
      </p>
    </header>

    {#if loading}
      <div class="flex justify-center py-16">
        <div class="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-pink-400"></div>
      </div>
    {:else}
      <div class="space-y-5">

        <!-- Your temperatures at a glance -->
        <div class="bg-white rounded-[24px] p-6 shadow-sm border border-pink-100">
          <p class="font-black text-gray-900 mb-4">Your temperatures at a glance</p>
          <div class="relative h-4 rounded-full overflow-hidden flex" aria-hidden="true">
            <div class="h-full bg-sky-300" style="width: {pos(coldThreshold)}"></div>
            <div class="h-full bg-teal-200" style="width: calc({pos(lightLimit)} - {pos(coldThreshold)})"></div>
            <div class="h-full bg-gray-200" style="width: calc({pos(heatThreshold)} - {pos(lightLimit)})"></div>
            <div class="h-full bg-amber-200 flex-1"></div>
          </div>
          <div class="flex justify-between text-[11px] text-gray-400 mt-1">
            <span>{COLD_MIN}°C</span>
            <span>{HEAT_MAX}°C</span>
          </div>
          <ul class="mt-4 space-y-2 text-sm text-gray-700">
            <li class="flex gap-2">
              <span class="mt-1.5 h-2.5 w-2.5 rounded-full bg-sky-300 shrink-0"></span>
              <span><b>Below {coldThreshold}°C:</b> a warm coat or puffer, boots, and a reminder to wear a warm layer and a hat.</span>
            </li>
            {#if lightLimit > coldThreshold}
              <li class="flex gap-2">
                <span class="mt-1.5 h-2.5 w-2.5 rounded-full bg-teal-200 shrink-0"></span>
                <span><b>{coldThreshold}°C to {lightLimit}°C:</b> a light jacket or cardigan over a T-shirt. A sweater needs no jacket.</span>
              </li>
            {/if}
            {#if heatThreshold > lightLimit}
              <li class="flex gap-2">
                <span class="mt-1.5 h-2.5 w-2.5 rounded-full bg-gray-200 shrink-0"></span>
                <span><b>{lightLimit}°C to {heatThreshold}°C:</b> no jacket.</span>
              </li>
            {/if}
            <li class="flex gap-2">
              <span class="mt-1.5 h-2.5 w-2.5 rounded-full bg-amber-200 shrink-0"></span>
              <span><b>Above {heatThreshold}°C:</b> warm for you. No sweaters, hoodies or winter pieces.</span>
            </li>
          </ul>
        </div>

        <!-- 1. Coat temperature -->
        <div class="bg-white rounded-[24px] p-6 shadow-sm border border-pink-100">
          <div class="flex items-start gap-3 mb-1">
            <div class="flex-1">
              <p class="font-black text-gray-900">1. When do you need a warm coat?</p>
              <p class="text-sm text-gray-500 mt-1">
                Below this temperature you get a long coat or a puffer and boots.
              </p>
            </div>
            <span class="text-2xl font-black text-pink-500">{coldThreshold}°C</span>
          </div>
          <input
            type="range"
            min={COLD_MIN}
            max={COLD_MAX}
            step="1"
            bind:value={coldThreshold}
            aria-label="Coat temperature"
            class="pink-range mt-5"
          />
          <div class="flex justify-between text-xs text-pink-300 mt-1.5 font-semibold">
            <span>{COLD_MIN}°C</span>
            <span>{COLD_MAX}°C</span>
          </div>
        </div>

        <!-- 2. Light jacket limit -->
        <div class="bg-white rounded-[24px] p-6 shadow-sm border border-pink-100">
          <div class="flex items-start gap-3 mb-1">
            <div class="flex-1">
              <p class="font-black text-gray-900">2. Up to which temperature do you still want a light jacket?</p>
              <p class="text-sm text-gray-500 mt-1">
                Between your coat temperature and this one you get a light jacket or cardigan instead of a coat.
                Warmer than this, no jacket.
              </p>
            </div>
            <span class="text-2xl font-black text-pink-500">{lightLimit}°C</span>
          </div>
          <input
            type="range"
            min={coldThreshold}
            max={heatThreshold}
            step="1"
            value={lightLimit}
            on:input={(e) => (lightMax = Number(e.currentTarget.value))}
            aria-label="Light jacket limit"
            class="pink-range mt-5"
          />
          <div class="flex justify-between text-xs text-pink-300 mt-1.5 font-semibold">
            <span>{coldThreshold}°C</span>
            <span>{heatThreshold}°C</span>
          </div>
          <p class="text-xs text-gray-400 mt-3">
            This slider starts at your coat temperature and ends at your warm temperature, because light jacket weather
            lies between the two. Move those and it moves along.
          </p>
        </div>

        <!-- 3. Warm temperature -->
        <div class="bg-white rounded-[24px] p-6 shadow-sm border border-pink-100">
          <div class="flex items-start gap-3 mb-1">
            <div class="flex-1">
              <p class="font-black text-gray-900">3. When is it warm for you?</p>
              <p class="text-sm text-gray-500 mt-1">
                Above this temperature you get no sweaters, hoodies or winter pieces.
              </p>
            </div>
            <span class="text-2xl font-black text-pink-500">{heatThreshold}°C</span>
          </div>
          <input
            type="range"
            min={HEAT_MIN}
            max={HEAT_MAX}
            step="1"
            bind:value={heatThreshold}
            aria-label="Warm temperature"
            class="pink-range mt-5"
          />
          <div class="flex justify-between text-xs text-pink-300 mt-1.5 font-semibold">
            <span>{HEAT_MIN}°C</span>
            <span>{HEAT_MAX}°C</span>
          </div>
        </div>

        <!-- What the app has learned -->
        <div class="bg-white rounded-[24px] p-6 shadow-sm border border-pink-100">
          <p class="font-black text-gray-900">What the app has learned about you</p>
          <p class="text-sm text-gray-500 mt-1">
            From the outfits you marked as worn or did not like. Older feedback slowly counts less, so this follows your taste when it changes.
          </p>
          {#if learned.length}
            <ul class="mt-4 space-y-2 text-sm text-gray-700 list-disc pl-5">
              {#each learned as line}<li>{line}</li>{/each}
            </ul>
          {:else}
            <p class="mt-4 text-sm text-gray-400">Nothing yet. Tap "I wore this today" or "I don't like this outfit" on a few suggestions and it shows up here.</p>
          {/if}
        </div>

        {#if message}
          <div class="p-4 rounded-2xl text-center text-sm font-bold {message.includes('Error') ? 'bg-red-50 text-red-500' : 'bg-pink-50 text-pink-500'}">
            {message}
          </div>
        {/if}

        <button
          on:click={saveSettings}
          disabled={saving}
          class="w-full py-5 rounded-2xl font-black text-lg text-white transition-all active:scale-95 disabled:opacity-50"
          style="background: linear-gradient(135deg, #f472b6, #ec4899); box-shadow: 0 8px 24px rgba(236,72,153,0.3);"
        >
          {saving ? 'SAVING...' : 'SAVE SETTINGS'}
        </button>

      </div>
    {/if}
  </div>
</div>
