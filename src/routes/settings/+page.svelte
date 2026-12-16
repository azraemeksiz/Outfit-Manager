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
  /** The signed-in account, shown above the sign-out button. */
  let email = '';
  let signingOut = false;

  // A full page load after signing out, so nothing of this account stays in memory (weather, home numbers).
  async function signOut() {
    signingOut = true;
    await supabase.auth.signOut();
    window.location.assign('/login');
  }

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
      email = user.email ?? '';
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
        .select('*')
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
  /* Thin slider: grey line, the part up to the value in the accent colour, a small round handle. */
  input[type='range'] {
    -webkit-appearance: none;
    appearance: none;
    width: 100%;
    height: 2px;
    background: linear-gradient(to right, var(--accent) var(--fill, 0%), #d1d5db var(--fill, 0%));
    outline: none;
    cursor: pointer;
  }
  input[type='range']::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 20px;
    height: 20px;
    border-radius: 9999px;
    background: #fff;
    border: 2px solid var(--accent);
    cursor: pointer;
  }
  input[type='range']::-moz-range-thumb {
    width: 18px;
    height: 18px;
    border-radius: 9999px;
    background: #fff;
    border: 2px solid var(--accent);
    cursor: pointer;
  }
</style>

<div class="min-h-screen bg-white pb-32 px-5 pt-6">
  <div class="max-w-lg mx-auto">
    <header class="mb-8">
      <a href="/" class="text-sm text-gray-500 hover:text-black">← Home</a>
      <h1 class="text-4xl text-gray-900 mt-3">Settings</h1>
    </header>

    {#if loading}
      <p class="text-sm text-gray-500 py-10">Loading…</p>
    {:else}
      <section>
        <h2 class="text-2xl font-semibold text-gray-900">Temperature</h2>
        <p class="text-sm text-gray-500 mt-1 mb-6">
          Everyone feels the cold differently. The suggestions pick the coat, jacket and shoes from these values
          (feels-like temperature).
        </p>

        <div class="space-y-7">
          <div>
            <div class="flex items-baseline justify-between gap-4">
              <label for="cold" class="text-sm font-medium text-gray-800">A warm coat below</label>
              <span class="text-2xl font-light text-gray-900 tabular-nums">{coldThreshold}°</span>
            </div>
            <input id="cold" type="range" min={COLD_MIN} max={COLD_MAX} step="1" bind:value={coldThreshold}
              aria-label="Coat temperature" class="mt-3"
              style="--fill: {((coldThreshold - COLD_MIN) / (COLD_MAX - COLD_MIN)) * 100}%" />
            <div class="flex justify-between text-xs text-gray-400 mt-1.5"><span>{COLD_MIN}°</span><span>{COLD_MAX}°</span></div>
          </div>

          <div>
            <div class="flex items-baseline justify-between gap-4">
              <label for="light" class="text-sm font-medium text-gray-800">A light jacket up to</label>
              <span class="text-2xl font-light text-gray-900 tabular-nums">{lightLimit}°</span>
            </div>
            <input id="light" type="range" min={coldThreshold} max={heatThreshold} step="1" value={lightLimit}
              on:input={(e) => (lightMax = Number(e.currentTarget.value))}
              aria-label="Light jacket limit" class="mt-3"
              style="--fill: {heatThreshold > coldThreshold ? ((lightLimit - coldThreshold) / (heatThreshold - coldThreshold)) * 100 : 0}%" />
            <div class="flex justify-between text-xs text-gray-400 mt-1.5"><span>{coldThreshold}°</span><span>{heatThreshold}°</span></div>
          </div>

          <div>
            <div class="flex items-baseline justify-between gap-4">
              <label for="warm" class="text-sm font-medium text-gray-800">Warm above</label>
              <span class="text-2xl font-light text-gray-900 tabular-nums">{heatThreshold}°</span>
            </div>
            <input id="warm" type="range" min={HEAT_MIN} max={HEAT_MAX} step="1" bind:value={heatThreshold}
              aria-label="Warm temperature" class="mt-3"
              style="--fill: {((heatThreshold - HEAT_MIN) / (HEAT_MAX - HEAT_MIN)) * 100}%" />
            <div class="flex justify-between text-xs text-gray-400 mt-1.5"><span>{HEAT_MIN}°</span><span>{HEAT_MAX}°</span></div>
          </div>
        </div>

        <!-- what the values mean, in one small table -->
        <dl class="mt-8 border-t border-gray-200 text-sm">
          <div class="flex gap-4 py-2.5 border-b border-gray-100">
            <dt class="w-24 shrink-0 text-gray-500 tabular-nums">below {coldThreshold}°</dt>
            <dd class="text-gray-800">Warm coat or puffer, boots</dd>
          </div>
          {#if lightLimit > coldThreshold}
            <div class="flex gap-4 py-2.5 border-b border-gray-100">
              <dt class="w-24 shrink-0 text-gray-500 tabular-nums">{coldThreshold}° – {lightLimit}°</dt>
              <dd class="text-gray-800">Light jacket or cardigan; none over a sweater</dd>
            </div>
          {/if}
          {#if heatThreshold > lightLimit}
            <div class="flex gap-4 py-2.5 border-b border-gray-100">
              <dt class="w-24 shrink-0 text-gray-500 tabular-nums">{lightLimit}° – {heatThreshold}°</dt>
              <dd class="text-gray-800">No jacket</dd>
            </div>
          {/if}
          <div class="flex gap-4 py-2.5 border-b border-gray-100">
            <dt class="w-24 shrink-0 text-gray-500 tabular-nums">above {heatThreshold}°</dt>
            <dd class="text-gray-800">No sweaters, hoodies or winter pieces</dd>
          </div>
        </dl>
      </section>

      <section class="mt-10">
        <h2 class="text-2xl font-semibold text-gray-900">What the app has learned</h2>
        <p class="text-sm text-gray-500 mt-1">
          From the outfits you wore or did not like. Older feedback counts less over time.
        </p>
        {#if learned.length}
          <ul class="mt-4 border-t border-gray-200 text-sm text-gray-800">
            {#each learned as line}<li class="py-2.5 border-b border-gray-100">{line}</li>{/each}
          </ul>
        {:else}
          <p class="mt-4 text-sm text-gray-400">Nothing yet. Mark a few suggestions as worn or not liked.</p>
        {/if}
      </section>

      {#if message}
        <p class="mt-8 text-sm {message.includes('Error') ? 'text-red-600' : 'text-pink-700'}">{message}</p>
      {/if}

      <button on:click={saveSettings} disabled={saving}
        class="w-full mt-8 py-3.5 rounded-md text-white font-medium disabled:opacity-50" style="background: var(--accent);">
        {saving ? 'Saving…' : 'Save'}
      </button>

      <section class="mt-12 border-t border-gray-200 pt-6">
        <h2 class="text-2xl font-semibold text-gray-900">Account</h2>
        {#if email}<p class="text-sm text-gray-500 mt-1">Signed in as {email}</p>{/if}
        <button on:click={signOut} disabled={signingOut}
          class="w-full mt-4 py-3 rounded-md border border-gray-300 text-gray-700 hover:border-gray-500 disabled:opacity-50">
          Sign out
        </button>
      </section>
    {/if}
  </div>
</div>
