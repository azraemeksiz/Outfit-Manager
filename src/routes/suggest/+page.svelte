<script lang="ts">
  import Icon from '$lib/Icon.svelte';
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { supabase } from '$lib/supabase';
  import { buildUserStyleProfile, diagnoseEmpty, filterItems, generateOutfitCombinations, swapPiece } from '$lib/recommender';
  import type { RecommenderContext } from '$lib/recommender';
  import CalendarModal from './CalendarModal.svelte';
  import LookPicker from './LookPicker.svelte';
  import SuggestionCard from './SuggestionCard.svelte';
  import WeatherCard from './WeatherCard.svelte';
  import type { StyleId } from '$lib/styles';
  import { DEFAULT_LOOK, getLook, lookContext } from '$lib/looks';
  import { GARMENT_TYPES } from '$lib/garmentTypes';
  import { markWorn, outfitItemList } from '$lib/wornToday';
  import { buildTaste, feedbackEntry, parseForgotten } from '$lib/personal';
  import { calendarFeedback } from '$lib/calendarTaste';
  import { dayOutlook } from '$lib/forecast';
  import { nextHours } from '$lib/dayWeather';
  import { cached, readCache, WEATHER_MAX_AGE } from '$lib/cache';
  import { addShown, daysSinceShown } from '$lib/shownMemory';
  import { limitAdvice } from '$lib/comfortAdvice';
  import type { LimitAdvice } from '$lib/comfortAdvice';
  import type { HourlyForecast, Outlook } from '$lib/forecast';
  import type { ShownStore } from '$lib/shownMemory';
  import type { DislikeReason, FeedbackEntry, FeedbackSignal, Forgotten } from '$lib/personal';
  import type { LookId } from '$lib/looks';
  import type { CalendarEntry, Item, Suggestion, UserStyleProfile } from '$lib/types';

  let items: Item[] = [];
  let wornHistory: CalendarEntry[] = [];
  let userProfile: UserStyleProfile = {
    patternAffinity: 0.5,
    colorAffinities: []
  };
  // One choice: the look (plan v4). Its garment-type table filters and scores;
  let look: LookId = DEFAULT_LOOK;
  let occasion = '';
  let style: StyleId | null = null;
  $: ({ occasion, style } = lookContext(look));
  let emptyMessage = '';
  let loading = false;
  let weatherLoading = false;
  let liveTemperature: number | null = null;
  let manualTemperature: number | null = null;
  $: temperature = manualTemperature ?? liveTemperature;
  /** The hourly forecast, kept so the outlook follows the settings. */
  let forecast: HourlyForecast | null = null;
  let forecastHour = 0;
  $: weatherHours = forecast ? nextHours(forecast, forecastHour) : [];
  /** Rain and getting colder in the coming hours (only from the real forecast). */
  let outlook: Outlook | null = null;
  $: outlook = forecast
    ? dayOutlook(forecast, forecastHour, { coldThreshold: Math.min(coldThreshold, heatThreshold), heatThreshold, lightOuterwearMax })
    : null;
  /** Set by the user to say it does or does not rain; null = as the forecast says. */
  let rainOverride: boolean | null = null;
  $: rain = rainOverride ?? !!outlook?.rain;
  const hourText = (h: number) => `${String(h).padStart(2, '0')}:00`;
  let weatherError = '';
  let suggestions: Suggestion[] = [];
  let wornIndex: number | null = null;
  let wornError = '';
  // What the user has told the app so far; the taste is learned from it.
  let feedback: FeedbackEntry[] = [];
  /** Learned preferences the user removed in Settings. */
  let forgotten: Forgotten = {};
  /** What the calendar taught: worn outfits, and plans whose day has passed. */
  let fromCalendar: FeedbackEntry[] = [];
  $: taste = buildTaste([...feedback, ...fromCalendar], Date.now(), forgotten);
  /** Card index -> id of the saved dislike, so it can be undone. */
  let dislikedCards: Record<number, number> = {};
  /** Card index -> the reason given, for the text on the card. */
  let dislikedReasons: Record<number, DislikeReason | null> = {};
  let dislikedColours: Record<number, string[] | null> = {};
  /** Card index -> a short note after a piece was swapped (or could not be). */
  let swapNotes: Record<number, string> = {};
  /** Card index -> the outfit before the swap and the saved feedback row, so the swap can be undone. */
  let swapUndo: Record<number, { previous: Suggestion; feedbackId: number | undefined }> = {};
  let generated = false;
  // What the list on screen was built for: once there is a list, it follows the look and the temperature.
  let shownFor: string | null = null;
  $: wantedFor = `${look}|${temperature}|${rain}`;
  $: if (shownFor !== null && shownFor !== wantedFor) generate();
  let coldThreshold = 15;
  let heatThreshold = 25;
  let lightOuterwearMax: number | null = null;
  /** Old pieces without a garment type wait until the user sets one: they are never suggested. */
  $: untyped = items.filter((i) => !i.type && (GARMENT_TYPES[i.category as keyof typeof GARMENT_TYPES]?.length ?? 0) > 0);

  // K4: a proposal to change one personal limit, from "too cold / too warm" feedback. Never applied by itself.
  const DISMISSED_KEY = 'limitAdviceDismissed';
  let dismissedAdvice: string[] = [];
  $: advice = limitAdvice(feedback, { coldThreshold: Math.min(coldThreshold, heatThreshold), heatThreshold, lightOuterwearMax });
  $: adviceKey = advice ? `${advice.setting}:${advice.feel}:${advice.to}` : '';
  $: showAdvice = !!advice && !dismissedAdvice.includes(adviceKey);
  const ADVICE_TEXT: Record<string, (a: LimitAdvice) => string> = {
    'light:cold': (a) => `${a.count} times you said you would be cold without a jacket. Take a light jacket up to ${a.to}°C (now ${a.from}°C)?`,
    'cold:cold': (a) => `${a.count} times you said you would be cold in a light jacket. Take a warm coat below ${a.to}°C (now ${a.from}°C)?`,
    'light:warm': (a) => `${a.count} times you said a jacket was too warm. Take a light jacket only up to ${a.to}°C (now ${a.from}°C)?`,
    'cold:warm': (a) => `${a.count} times you said a coat was too warm. Take a warm coat only below ${a.to}°C (now ${a.from}°C)?`,
    'heat:warm': (a) => `${a.count} times you said you would be too warm. Count it as warm from ${a.to}°C (now ${a.from}°C)?`
  };
  const PROFILE_COLUMN = { cold: 'cold_threshold_pref', light: 'light_outerwear_max_pref', heat: 'heat_threshold_pref' } as const;

  async function applyAdvice() {
    if (!advice) return;
    const a = advice;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await supabase.from('profiles').update({ [PROFILE_COLUMN[a.setting]]: a.to }).eq('id', user.id);
    if (error) {
      wornError = error.message;
      return;
    }
    if (a.setting === 'cold') coldThreshold = a.to;
    else if (a.setting === 'light') lightOuterwearMax = a.to;
    else heatThreshold = a.to;
    adviceNote = 'Changed. You can move it again in Settings.';
    if (shownFor !== null) generate();
  }

  function dismissAdvice() {
    dismissedAdvice = [...dismissedAdvice, adviceKey];
    try {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(dismissedAdvice));
    } catch {
      /* private mode: only for this visit */
    }
  }
  let adviceNote = '';

  let locationAsked = false;

  let showCalendarModal = false;
  let activeCalendarSuggestion: Suggestion | null = null;
  let calendarDate = '';
  let savingToCalendar = false;
  let calendarSavedIndex: number | null = null;
  let calendarSaveError = '';

  /**
   * Only on the developer's computer (npm run dev), for trying the notes without waiting for real weather:
   * /suggest?rainIn=3 -> rain from 3 hours from now; /suggest?colderIn=2&colderTo=8 -> 8 degrees from 2 hours from now.
   */
  function withTestWeather(hourly: HourlyForecast, hour: number): HourlyForecast {
    const q = new URL(window.location.href).searchParams;
    const rainIn = q.get('rainIn');
    const colderIn = q.get('colderIn');
    if (rainIn === null && colderIn === null) return hourly;
    const temps = [...hourly.apparent_temperature];
    const probs = [...(hourly.precipitation_probability ?? temps.map(() => 0))];
    if (rainIn !== null) for (let h = hour + Number(rainIn); h < probs.length; h++) probs[h] = 80;
    if (colderIn !== null) {
      const to = Number(q.get('colderTo') ?? 5);
      for (let h = hour + Number(colderIn); h < temps.length; h++) temps[h] = to;
    }
    return { ...hourly, apparent_temperature: temps, precipitation_probability: probs };
  }

  function showForecast(hourly: HourlyForecast) {
    const hour = new Date().getHours();
    liveTemperature = Math.round(hourly.apparent_temperature[hour]);
    forecast = import.meta.env.DEV ? withTestWeather(hourly, hour) : hourly;
    forecastHour = hour;
    weatherError = '';
  }

  async function fetchWeather(lat: number, lon: number) {
    try {
      const data = {
        hourly: await cached<HourlyForecast>('weather:hourly', WEATHER_MAX_AGE, async () => {
          const res = await fetch(
            `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=apparent_temperature,precipitation_probability,weather_code&timezone=auto&forecast_days=2`
          );
          return (await res.json()).hourly;
        })
      };
      showForecast(data.hourly);
    } catch {
      weatherError = 'Could not fetch weather data.';
    }
    weatherLoading = false;
  }

  async function requestLocation() {
    locationAsked = true;
    weatherLoading = true;
    weatherError = '';

    // weather loaded a few minutes ago (home page or an earlier visit): no need to ask for the location again
    const recent = readCache<HourlyForecast>('weather:hourly', WEATHER_MAX_AGE);
    if (recent) {
      showForecast(recent);
      weatherLoading = false;
      return;
    }

    if (!navigator.geolocation) {
      weatherError = 'Geolocation not supported.';
      weatherLoading = false;
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        await fetchWeather(pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        weatherError = 'Location access denied.';
        weatherLoading = false;
      },
      { timeout: 10000, enableHighAccuracy: false, maximumAge: 60000 }
    );
  }

  onMount(async () => {
    try {
      dismissedAdvice = JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? '[]');
    } catch {
      dismissedAdvice = [];
    }
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('cold_threshold_pref, heat_threshold_pref, light_outerwear_max_pref')
        .eq('id', user.id)
        .single();
      if (profile) {
        coldThreshold = profile.cold_threshold_pref ?? 15;
        heatThreshold = profile.heat_threshold_pref ?? 25;
        lightOuterwearMax = profile.light_outerwear_max_pref ?? null;
      }
      // a query of its own: before the migration this column is missing, and the temperatures must still load
      const { data: own } = await supabase.from('profiles').select('taste_edits').eq('id', user.id).single();
      forgotten = parseForgotten(own?.taste_edits);
      const { data } = await supabase
        .from('items')
        .select('*')
        .eq('user_id', user.id);
      // A piece without a status is clean, as the wardrobe page shows it; Dirty, Laundry and Drying are not.
      if (data) items = data.filter((i) => !i.status || i.status === 'Clean');

      const { data: savedFeedback } = await supabase
        .from('outfit_feedback')
        .select('*')
        .eq('user_id', user.id);
      if (savedFeedback) feedback = savedFeedback as FeedbackEntry[];

      const sixMonthsAgo = new Date();
      sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
      const { data: histData } = await supabase
        .from('calendar_entries')
        .select('date, is_worn, outfits(item_list)')
        .eq('user_id', user.id)
        .gte('date', sixMonthsAgo.toISOString().split('T')[0])
        .lte('date', todayIso());
      if (histData) {
        // supabase infers outfits as an array, but the many-to-one join returns a single object
        const calendar = histData as unknown as CalendarEntry[];
        wornHistory = calendar.filter((e) => e.is_worn);
        fromCalendar = calendarFeedback(calendar, (data ?? []) as Item[], feedback, todayIso());
        userProfile = buildUserStyleProfile(wornHistory);
      }
    }
    requestLocation();
  });

  const todayIso = () => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  };

  /** Saves one tap; returns the saved row, or null with the reason in `wornError`. */
  async function saveFeedback(
    signal: FeedbackSignal,
    suggestion: Suggestion,
    why: { reason?: DislikeReason | null; pieceId?: number | null; feel?: 'cold' | 'warm' | null; colours?: string[] } = {}
  ): Promise<FeedbackEntry | null> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    // the temperature of the day goes with the feedback (K4 learns how the user feels it)
    const entry = feedbackEntry(signal, suggestion.items, look, { ...why, temperature });
    let { data, error } = await supabase.from('outfit_feedback').insert([{ ...entry, user_id: user.id }]).select().single();
    if (error && /reason|piece_id|feel|temperature|colours/.test(error.message)) {
      // The newer columns are not in the database yet: save the plain row, keep the details for this visit.
      const { reason: _r, piece_id: _p, feel: _f, temperature: _t, colours: _c, ...plain } = entry;
      ({ data, error } = await supabase.from('outfit_feedback').insert([{ ...plain, user_id: user.id }]).select().single());
      if (!error) wornError = 'Some details are not remembered after a reload yet: run the newest files in supabase/migrations in the Supabase SQL editor.';
    }
    if (error || !data) {
      wornError = error?.message.includes('outfit_feedback')
        ? 'Feedback cannot be saved yet: run supabase/migrations/20261119_outfit_feedback.sql in the Supabase SQL editor.'
        : error?.message || 'Could not save your feedback.';
      return null;
    }
    const saved = { ...entry, id: data.id };
    feedback = [...feedback, saved];
    return saved;
  }

  async function dislikeOutfit(suggestion: Suggestion, index: number, reason: DislikeReason | null, feel?: 'cold' | 'warm', colours?: string[]) {
    wornError = '';
    const saved = await saveFeedback('dislike', suggestion, { reason, feel, colours });
    if (saved?.id !== undefined) {
      dislikedCards = { ...dislikedCards, [index]: saved.id };
      dislikedReasons = { ...dislikedReasons, [index]: reason };
      dislikedColours = { ...dislikedColours, [index]: colours ?? null };
    }
  }

  /** "Not this piece with this outfit": remembered, and the card shows the outfit with another piece right away. */
  async function swapOutfitPiece(suggestion: Suggestion, index: number, pieceId: number) {
    wornError = '';
    const saved = await saveFeedback('dislike', suggestion, { reason: 'piece', pieceId });
    if (!saved) return;
    swapUndo = { ...swapUndo, [index]: { previous: suggestion, feedbackId: saved.id } };
    const ctx = { ...currentContext(), taste: buildTaste([...feedback, ...fromCalendar], Date.now(), forgotten) };
    const swapped = swapPiece(suggestion, pieceId, filterItems(items, ctx), ctx);
    const old = suggestion.items.find((i) => i.id === pieceId);
    if (swapped) {
      suggestions = suggestions.map((s, i) => (i === index ? swapped : s));
      // "saved" and "worn" belonged to the old outfit on this card
      if (calendarSavedIndex === index) calendarSavedIndex = null;
      if (wornIndex === index) wornIndex = null;
      const now = swapped.items.find((i) => i.category === old?.category);
      swapNotes = { ...swapNotes, [index]: `Swapped ${old?.name ?? 'the piece'} for ${now?.name ?? 'another one'}.` };
    } else {
      swapNotes = { ...swapNotes, [index]: `Noted. No other piece of this kind goes with this outfit, so ${old?.name ?? 'it'} stays for now.` };
    }
  }

  /** Takes the swap back: the old outfit returns and the "not this piece" row is deleted. */
  async function undoSwap(index: number) {
    const undo = swapUndo[index];
    if (!undo) return;
    if (undo.feedbackId !== undefined) {
      const { error } = await supabase.from('outfit_feedback').delete().eq('id', undo.feedbackId);
      if (error) {
        wornError = error.message;
        return;
      }
      feedback = feedback.filter((e) => e.id !== undo.feedbackId);
    }
    suggestions = suggestions.map((s, i) => (i === index ? undo.previous : s));
    const { [index]: _u, ...restUndo } = swapUndo;
    swapUndo = restUndo;
    const { [index]: _n, ...restNotes } = swapNotes;
    swapNotes = restNotes;
  }

  async function undoDislike(index: number) {
    const id = dislikedCards[index];
    const { error } = await supabase.from('outfit_feedback').delete().eq('id', id);
    if (error) {
      wornError = error.message;
      return;
    }
    feedback = feedback.filter((e) => e.id !== id);
    const { [index]: _undone, ...rest } = dislikedCards;
    dislikedCards = rest;
  }

  // One tap: the outfit counts as worn today, so tomorrow's suggestions move on.
  async function wornToday(suggestion: Suggestion, index: number) {
    wornError = '';
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const date = todayIso();
    const error = await markWorn(supabase, user.id, suggestion.items, date);
    if (error) {
      wornError = error;
      return;
    }
    wornIndex = index;
    const wornIds = new Set(suggestion.items.map((i) => i.id));
    const markWornDate = (i: Item) => (wornIds.has(i.id) ? { ...i, last_worn_date: date } : i);
    items = items.map(markWornDate);
    // the cards read the same pieces: "You haven't worn ... yet" must not stay after this
    suggestions = suggestions.map((s) => ({ ...s, items: s.items.map(markWornDate) }));
    wornHistory = [...wornHistory, { date, is_worn: true, outfits: { item_list: outfitItemList(suggestion.items) } }];
    await saveFeedback('worn', suggestion);
  }

  function generate() {
    shownFor = wantedFor;
    loading = true;
    generated = false;
    calendarSavedIndex = null;
    wornIndex = null;
    wornError = '';
    dislikedCards = {};
    dislikedReasons = {};
    dislikedColours = {};
    swapNotes = {};
    swapUndo = {};
    const ctx = currentContext();
    suggestions = generateOutfitCombinations(filterItems(items, ctx), ctx);
    rememberShown(suggestions);
    emptyMessage = suggestions.length === 0 ? diagnoseEmpty(items, ctx).message : '';
    generated = true;
    loading = false;
  }

  /**
   * Variety over days: the main pieces of the first three cards are kept on this device for a week; on the next days
   * they step back a little (recommender: shownStepBack, rested picks).
   */
  // one memory per look: browsing other looks does not push tomorrow's pieces back
  const shownKey = () => `shownTop:${look}`;
  function readShown(): ShownStore {
    try {
      return JSON.parse(localStorage.getItem(shownKey()) ?? '{}');
    } catch {
      return {};
    }
  }
  function recentlyShown(): Record<number, number> {
    return daysSinceShown(readShown(), todayIso());
  }
  function rememberShown(list: Suggestion[]) {
    try {
      localStorage.setItem(shownKey(), JSON.stringify(addShown(readShown(), todayIso(), list)));
    } catch {
      /* private mode */
    }
  }

  /** What the recommender needs to know about now: the look, the weather, the user's limits and taste. */
  function currentContext(): RecommenderContext {
    return {
      occasion,
      temperature,
      // Settings validate cold < heat; this guards old saved values that overlap.
      coldThreshold: Math.min(coldThreshold, heatThreshold),
      heatThreshold,
      lightOuterwearMax,
      rain,
      style,
      look,
      taste,
      userProfile,
      wornHistory,
      recentlyShown: recentlyShown()
    };
  }

  function openCalendarModal(suggestion: Suggestion) {
    activeCalendarSuggestion = suggestion;
    calendarDate = todayIso();
    showCalendarModal = true;
  }

  /** "Another date": the outfit is saved, then the calendar opens to choose the day there. */
  async function planOnCalendar() {
    if (!activeCalendarSuggestion) return;
    savingToCalendar = true;
    calendarSaveError = '';
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { savingToCalendar = false; return; }
    const { data, error } = await supabase
      .from('outfits')
      .insert([{ user_id: user.id, name: 'Suggested Outfit', item_list: outfitItemList(activeCalendarSuggestion.items) }])
      .select()
      .single();
    if (error || !data) {
      calendarSaveError = error?.message || 'Could not save outfit.';
      savingToCalendar = false;
      return;
    }
    savingToCalendar = false;
    showCalendarModal = false;
    goto(`/calendar?assign=${data.id}`);
  }

  async function saveToCalendar() {
    if (!calendarDate || !activeCalendarSuggestion) return;
    savingToCalendar = true;
    calendarSaveError = '';

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { savingToCalendar = false; return; }

    const dateObj = new Date(calendarDate + 'T12:00:00');
    const outfitName = 'Suggested Outfit – ' + dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

    const itemList = outfitItemList(activeCalendarSuggestion.items);

    const { data: outfitData, error: outfitError } = await supabase
      .from('outfits')
      .insert([{ user_id: user.id, name: outfitName, item_list: itemList }])
      .select()
      .single();

    if (outfitError || !outfitData) {
      calendarSaveError = outfitError?.message || 'Could not save outfit.';
      savingToCalendar = false;
      return;
    }

    const { error: entryError } = await supabase.from('calendar_entries').insert([{
      user_id: user.id,
      date: calendarDate,
      outfit_id: outfitData.id,
      is_worn: false
    }]);

    if (entryError) {
      calendarSaveError = entryError.message || 'Could not save calendar entry.';
      savingToCalendar = false;
      return;
    }

    calendarSavedIndex = suggestions.indexOf(activeCalendarSuggestion);
    savingToCalendar = false;
    showCalendarModal = false;
  }
</script>

<div class="min-h-screen bg-white px-5 pt-6 pb-32 font-sans">
  <div class="max-w-lg mx-auto">
    <header class="mb-3">
      <h1 class="text-4xl text-gray-900">Suggestions</h1>
    </header>

    <WeatherCard
      {temperature}
      bind:manualTemperature
      {weatherLoading}
      {weatherError}
      {locationAsked}
      {coldThreshold}
      {heatThreshold}
      hours={weatherHours}
      on:retry={requestLocation}
    />

    {#if showAdvice && advice}
      <div class="rounded-lg p-4 mb-4 border border-amber-200">
        <p class="text-sm text-gray-800">{ADVICE_TEXT[`${advice.setting}:${advice.feel}`](advice)}</p>
        <div class="flex gap-2 mt-3">
          <button on:click={applyAdvice} class="px-4 py-2 rounded-md bg-pink-500 text-white text-xs font-medium">Yes, change it</button>
          <button on:click={dismissAdvice} class="px-4 py-2 rounded-md bg-gray-100 text-gray-600 text-xs font-medium">Not now</button>
        </div>
      </div>
    {:else if adviceNote}
      <p class="text-sm font-semibold text-gray-500 mb-6">✓ {adviceNote}</p>
    {/if}

    {#if temperature !== null}
      <!-- rain and getting colder: plain lines, only what matters today -->
      <div class="mb-4 space-y-1 text-sm">
        {#if rain && outlook?.rain && rainOverride === null}
          <p class="text-sky-800">Rain is likely from {hourText(outlook.rain.fromHour)}. Take an umbrella.</p>
        {:else if rain}
          <p class="text-sky-800">Rain: take an umbrella.</p>
        {/if}
        {#if outlook?.colder && manualTemperature === null}
          <p class="text-gray-700">
            It gets colder: {outlook.colder.temperature}°C at {hourText(outlook.colder.atHour)}.
            {outlook.colder.needs === 'coat' ? 'Take a warm coat along.' : 'Take a light jacket along.'}
          </p>
        {/if}
        <label class="flex items-center gap-2 text-xs text-gray-400 cursor-pointer">
          <input type="checkbox" checked={rain} on:change={(e) => (rainOverride = e.currentTarget.checked)} class="rounded border-gray-300 text-pink-600 focus:ring-pink-600" />
          Rain in the next hours {rainOverride === null ? (forecast ? '(from the forecast)' : '') : '(set by you)'}
          {#if rainOverride !== null && forecast}
            <button on:click|preventDefault={() => (rainOverride = null)} class="ml-1 text-pink-700 hover:underline">Use the forecast again</button>
          {/if}
        </label>
      </div>
    {/if}

    {#if untyped.length > 0}
      <a href="/wardrobe/retag" class="block rounded-lg p-4 mb-4 border border-amber-200 hover:border-amber-400">
        <p class="text-sm text-gray-800">
          {untyped.length === 1 ? '1 piece is' : `${untyped.length} pieces are`} never suggested because the type is missing
          ({untyped.slice(0, 3).map((i) => i.name).join(', ')}{untyped.length > 3 ? ', ...' : ''}).
          <span class="text-pink-500 font-semibold">Set the type →</span>
        </p>
      </a>
    {/if}


    <LookPicker bind:look />

    <button on:click={generate} disabled={loading}
      class="w-full bg-pink-600 text-white py-4 rounded-md font-medium text-base active:opacity-90 transition-all disabled:opacity-50 mb-8">
      {loading ? 'Finding outfits...' : 'Suggest outfits'}
    </button>

    {#if generated}
      {#if suggestions.length === 0}
        <div class="bg-white rounded-lg p-8 text-center border border-gray-50">
          <div class="flex justify-center mb-2 text-gray-300"><Icon name="suggest" size={40} /></div>
          <p class="font-semibold text-gray-700">No suitable outfits found.</p>
          <p class="text-gray-400 text-sm mt-1">{emptyMessage || 'Try adding more clean items or choosing another look.'}</p>
        </div>
      {:else}
        {#if wornError}
          <p class="text-sm font-semibold text-red-500 bg-red-50 rounded-lg px-4 py-3 mb-4">{wornError}</p>
        {/if}
        <div class="space-y-4">
          {#each suggestions as suggestion, i}
            <SuggestionCard
              {suggestion}
              index={i}
              lookLabel={getLook(look).label}
              saved={calendarSavedIndex === i}
              worn={wornIndex === i}
              disliked={dislikedCards[i] !== undefined}
              dislikedReason={dislikedReasons[i] ?? null}
              dislikedColours={dislikedColours[i] ?? null}
              swapNote={swapNotes[i] ?? ''}
              {temperature}
              on:add={() => openCalendarModal(suggestion)}
              on:worn={() => wornToday(suggestion, i)}
              on:dislike={(e) => dislikeOutfit(suggestion, i, e.detail.reason, e.detail.feel, e.detail.colours)}
              on:swap={(e) => swapOutfitPiece(suggestion, i, e.detail)}
              on:undoSwap={() => undoSwap(i)}
              canUndoSwap={swapUndo[i] !== undefined}
              on:undo={() => undoDislike(i)}
            />
          {/each}
        </div>
      {/if}
    {/if}

  </div>
</div>

{#if showCalendarModal && activeCalendarSuggestion}
  <CalendarModal
    suggestion={activeCalendarSuggestion}
    saving={savingToCalendar}
    error={calendarSaveError}
    on:close={() => (showCalendarModal = false)}
    on:save={(e) => {
      calendarDate = e.detail;
      saveToCalendar();
    }}
    on:later={planOnCalendar}
  />
{/if}
