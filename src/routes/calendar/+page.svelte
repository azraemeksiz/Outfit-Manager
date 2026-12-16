<script lang="ts">
  import Icon from '$lib/Icon.svelte';
  import OutfitBoard from '$lib/OutfitBoard.svelte';
  import { onMount } from 'svelte';
  import { supabase } from '$lib/supabase';

  const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const now = new Date();
  let currentYear = now.getFullYear();
  let currentMonth = now.getMonth();

  let outfits: any[] = [];
  let entries: Record<string, any> = {};
  let itemStatusMap: Record<number, string> = {};
  let loading = true;
  let selectedDate: string | null = null;
  let showModal = false;
  let saving = false;

  let showLaundryModal = false;
  let dirtyItemIds: Set<number> = new Set();
  let markingWorn = false;

  /** An outfit sent from Suggest ("Another date"): the next tapped day gets it (2026-12-16). */
  let assigning: any = null;
  let plannedNote = '';

  $: monthLabel = new Date(currentYear, currentMonth, 1).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric'
  });

  $: calendarDays = buildCalendarDays(currentYear, currentMonth);

  function buildCalendarDays(year: number, month: number): (string | null)[] {
    const firstDay = new Date(year, month, 1).getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();
    const days: (string | null)[] = [];
    for (let i = 0; i < firstDay; i++) days.push(null);
    for (let d = 1; d <= totalDays; d++) {
      days.push(`${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    }
    while (days.length % 7 !== 0) days.push(null);
    return days;
  }

  function getTodayStr() {
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  function dayNum(dateStr: string) {
    return parseInt(dateStr.split('-')[2]);
  }

  function formatDate(dateStr: string) {
    return new Date(dateStr + 'T12:00:00').toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric'
    });
  }

  function formatDateShort(dateStr: string) {
    return new Date(dateStr + 'T12:00:00').toLocaleString('en-US', { weekday: 'short' });
  }

  async function prevMonth() {
    if (currentMonth === 0) { currentMonth = 11; currentYear--; }
    else currentMonth--;
    await fetchEntries();
  }

  async function nextMonth() {
    if (currentMonth === 11) { currentMonth = 0; currentYear++; }
    else currentMonth++;
    await fetchEntries();
  }

  async function openDay(dateStr: string | null) {
    if (!dateStr) return;
    selectedDate = dateStr;
    if (assigning) {
      const outfit = assigning;
      await assignOutfit(outfit);
      assigning = null;
      plannedNote = `Planned for ${formatDate(dateStr)}.`;
      history.replaceState(history.state, '', '/calendar');
      return;
    }
    showModal = true;
  }

  function stopAssigning() {
    assigning = null;
    history.replaceState(history.state, '', '/calendar');
  }

  async function assignOutfit(outfit: any) {
    if (!selectedDate) return;
    saving = true;

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { saving = false; return; }

    const existing = entries[selectedDate];
    const payload = {
      user_id: user.id,
      date: selectedDate,
      outfit_id: outfit.id
    };

    if (existing) {
      await supabase.from('calendar_entries').update(payload).eq('id', existing.id);
    } else {
      await supabase.from('calendar_entries').insert([payload]);
    }

    
    await fetchEntries();
    saving = false;
    showModal = false;
  }

  async function removeEntry() {
    if (!selectedDate) return;
    const entry = entries[selectedDate];
    if (!entry) return;
    await supabase.from('calendar_entries').delete().eq('id', entry.id);
    const updated = { ...entries };
    delete updated[selectedDate];
    entries = updated;
    showModal = false;
  }

  async function fetchEntries() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const m = String(currentMonth + 1).padStart(2, '0');
    const endDay = new Date(currentYear, currentMonth + 1, 0).getDate();
    const { data } = await supabase
      .from('calendar_entries')
      .select('id, date, outfit_id, is_worn, outfits(id, name, item_list)')
      .eq('user_id', user.id)
      .gte('date', `${currentYear}-${m}-01`)
      .lte('date', `${currentYear}-${m}-${endDay}`);
    if (data) entries = Object.fromEntries(data.map(e => [e.date, e]));
  }

  onMount(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const [{ data: outfitData }, { data: itemData }] = await Promise.all([
        supabase.from('outfits').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
        supabase.from('items').select('id, status').eq('user_id', user.id),
        fetchEntries()
      ]);
      if (outfitData) outfits = outfitData;
      const sent = Number(new URLSearchParams(location.search).get('assign'));
      if (sent) assigning = outfits.find((o) => o.id === sent) ?? null;
      if (itemData) itemStatusMap = Object.fromEntries(itemData.map((i: any) => [i.id, i.status]));
    }
    loading = false;
  });

  function getDirtyItems(itemList: any[]): any[] {
    return itemList.filter(item => {
      const status = itemStatusMap[item.id];
      return status && status !== 'Clean';
    });
  }

  // clean or dirty (2026-12-15): the old 'Laundry' and 'Drying' also need washing
  function dirtyLabel(_status: string): string {
    return 'needs washing';
  }

  $: sortedEntries = Object.entries(entries).sort(([a], [b]) => a.localeCompare(b));

  function openLaundryModal() {
    const items = entries[selectedDate!]?.outfits?.item_list || [];
    const washableCategories = ['top', 'bottom', 'dress', 'outerwear'];
    dirtyItemIds = new Set(
      items.filter((i: any) => washableCategories.includes(i.category)).map((i: any) => i.id)
    );
    showLaundryModal = true;
  }

  function toggleDirty(id: number) {
    const updated = new Set(dirtyItemIds);
    if (updated.has(id)) updated.delete(id);
    else updated.add(id);
    dirtyItemIds = updated;
  }

  async function confirmWorn() {
    if (!selectedDate) return;
    markingWorn = true;

    const entry = entries[selectedDate];
    const items: any[] = entry?.outfits?.item_list || [];
    // The day the outfit was worn, not today: confirming yesterday's outfit must record yesterday.
    const wornDate = entry.date ?? selectedDate;

    await supabase
      .from('calendar_entries')
      .update({ is_worn: true })
      .eq('id', entry.id);

    for (const item of items) {
      // Never move last_worn_date backwards (confirming an older entry after a newer one).
      await supabase
        .from('items')
        .update({ last_worn_date: wornDate })
        .eq('id', item.id)
        .or(`last_worn_date.is.null,last_worn_date.lt.${wornDate}`);
      if (dirtyItemIds.has(item.id)) {
        await supabase.from('items').update({ status: 'Dirty' }).eq('id', item.id);
      }
    }

    await fetchEntries();
    markingWorn = false;
    showLaundryModal = false;
    showModal = false;
  }
</script>

<div class="min-h-screen bg-white pb-32 font-sans">
  <div class="max-w-2xl mx-auto px-4 pt-6">

    <header class="mb-6 flex items-end justify-between">
      <div>
        <h1 class="text-4xl font-semibold text-gray-900 tracking-tight">Calendar</h1>
        <p class="text-gray-400 mt-1 text-sm">Plan your outfits ahead of time.</p>
      </div>
      {#if !loading && sortedEntries.length > 0}
        <span class="text-xs font-semibold px-3 py-1.5 rounded-full mb-1"
          style="background: var(--surface); color: #333">
          {sortedEntries.length} planned
        </span>
      {/if}
    </header>

    {#if assigning}
      <div class="mb-5 flex items-center gap-3 rounded-lg border border-pink-600 p-3">
        <div class="w-16 shrink-0"><OutfitBoard items={assigning.item_list || []} /></div>
        <div class="flex-1">
          <p class="text-sm font-medium text-gray-900">Choose a day for this outfit</p>
          <p class="text-xs text-gray-500 mt-0.5">Tap a day in the calendar. The outfit is also in Outfits.</p>
        </div>
        <button on:click={stopAssigning} class="text-sm text-gray-400 hover:text-gray-700">Cancel</button>
      </div>
    {:else if plannedNote}
      <p class="mb-5 text-sm text-pink-700">{plannedNote}</p>
    {/if}

    {#if loading}
      <div class="flex justify-center py-32">
        <div class="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-[#2D60FF]"></div>
      </div>
    {:else}

      <div class="bg-white rounded-lg p-5 border border-gray-100">
        <div class="flex items-center justify-between mb-5">
          <button on:click={prevMonth}
            class="w-9 h-9 rounded-md bg-gray-50 hover:bg-gray-100 flex items-center justify-center transition-all text-lg font-medium text-gray-500">
            ‹
          </button>
          <h2 class="text-base font-semibold text-gray-900 tracking-wide">{monthLabel}</h2>
          <button on:click={nextMonth}
            class="w-9 h-9 rounded-md bg-gray-50 hover:bg-gray-100 flex items-center justify-center transition-all text-lg font-medium text-gray-500">
            ›
          </button>
        </div>

        <div class="grid grid-cols-7 mb-2">
          {#each WEEKDAYS as day}
            <div class="text-center text-[9px] font-semibold text-gray-300 py-1">{day}</div>
          {/each}
        </div>

        <div class="grid grid-cols-7 gap-1">
          {#each calendarDays as dateStr}
            {#if dateStr === null}
              <div class="aspect-[3/4]"></div>
            {:else}
              {@const entry = entries[dateStr]}
              {@const isToday = dateStr === getTodayStr()}
              <button
                on:click={() => openDay(dateStr)}
                data-date={dateStr}
                class="aspect-[3/4] rounded-xl relative overflow-hidden transition-all active:scale-95
                  {isToday ? 'ring-2 ring-pink-600 ring-offset-1' : ''}
                  {entry ? 'bg-white border border-gray-200' : 'bg-gray-50 hover:bg-gray-100'}"
              >
                {#if entry}
                  <span class="absolute top-1 left-1.5 text-[10px] font-semibold {isToday ? 'text-pink-600' : 'text-gray-500'} z-10">
                    {dayNum(dateStr)}
                  </span>
                  <div class="absolute inset-x-0.5 bottom-0.5 top-3.5">
                    <OutfitBoard items={entry.outfits?.item_list || []} bare />
                  </div>
                  {#if entry.is_worn}
                    <div class="absolute top-1 right-1 z-20">
                      <span class="text-[8px] font-semibold bg-white/90 text-emerald-600 px-1 rounded-full leading-4">✓</span>
                    </div>
                  {/if}
                {:else}
                  <span class="text-[11px] font-semibold {isToday ? 'text-pink-500' : 'text-gray-300'} absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
                    {dayNum(dateStr)}
                  </span>
                  {#if isToday}
                    <span class="absolute bottom-1.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-pink-500"></span>
                  {/if}
                {/if}
              </button>
            {/if}
          {/each}
        </div>
      </div>

      {#if sortedEntries.length > 0}
        <div class="mt-5 space-y-2.5">
          <p class="text-[10px] font-semibold text-gray-400 px-1 mb-3">Planned This Month</p>
          {#each sortedEntries as [dateStr, entry]}
            {@const items = entry.outfits?.item_list || []}
            <button
              on:click={() => openDay(dateStr)}
              class="w-full bg-white rounded-lg border border-gray-100 flex items-center gap-0 overflow-hidden transition-all text-left active:scale-[0.99]"
            >
              <div class="flex flex-col items-center justify-center w-16 py-4 flex-shrink-0 self-stretch"
                style="background: var(--surface)">
                <p class="text-xl font-semibold text-gray-800 leading-none">{dayNum(dateStr)}</p>
                <p class="text-[9px] text-pink-400 font-semibold mt-0.5">{formatDateShort(dateStr)}</p>
              </div>

              <div class="flex items-center px-3 gap-1.5 flex-shrink-0">
                {#each items.slice(0, 3) as item, idx}
                  <div class="rounded-xl overflow-hidden bg-gray-100 flex-shrink-0 border-2 border-white"
                    style="width:36px; height:36px; margin-left: {idx > 0 ? '-10px' : '0'}; z-index: {3 - idx}; position: relative">
                    {#if item.photo_url}
                      <img src={item.photo_url} alt={item.name} class="w-full h-full object-cover" />
                    {:else}
                      <div class="w-full h-full" style="background-color: {item.selected_color || '#e5e7eb'}"></div>
                    {/if}
                  </div>
                {/each}
                {#if items.length > 3}
                  <span class="text-[10px] font-semibold text-gray-400 ml-1">+{items.length - 3}</span>
                {/if}
              </div>

              <div class="flex-1 min-w-0 py-4 pr-3">
                <p class="font-semibold text-gray-900 text-sm truncate">{entry.outfits?.name || 'Outfit'}</p>
                <div class="flex items-center gap-2 mt-0.5 flex-wrap">
                  <p class="text-[11px] text-gray-400">{items.length} items</p>
                  {#if entry.is_worn}
                    <span class="text-[10px] font-semibold text-emerald-500 bg-emerald-50 px-1.5 py-0.5 rounded-full">Worn</span>
                  {:else}
                    {@const dirty = getDirtyItems(items)}
                    {#if dirty.length > 0}
                      <span class="text-[10px] font-semibold text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded-full">{dirty.length} dirty</span>
                    {/if}
                  {/if}
                </div>
              </div>

              <div class="pr-4 flex-shrink-0">
                <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7" />
                </svg>
              </div>
            </button>
          {/each}
        </div>
      {:else}
        <div class="mt-5 bg-white rounded-lg p-10 text-center border border-gray-100">
          <div class="flex justify-center mb-3 text-gray-300"><Icon name="plan" size={40} /></div>
          <p class="text-gray-600 font-semibold">Nothing planned yet</p>
          <p class="text-gray-400 text-sm mt-1">Tap a day to assign an outfit.</p>
        </div>
      {/if}

    {/if}
  </div>
</div>


{#if showModal && selectedDate}
  <div class="fixed inset-0 bg-black/30 z-[200] flex items-end justify-center" on:click|self={() => (showModal = false)} role="dialog" aria-modal="true" tabindex="-1">
    <div class="bg-white rounded-t-xl w-full max-w-lg px-5 pt-5 pb-6 max-h-[85vh] overflow-y-auto" style="padding-bottom: calc(1.5rem + env(safe-area-inset-bottom));">
      <div class="flex items-start justify-between mb-5">
        <div>
          <h2 class="text-2xl font-semibold text-gray-900">{formatDate(selectedDate)}</h2>
          <p class="text-sm text-gray-500 mt-0.5">
            {#if entries[selectedDate]?.is_worn}Worn on this day{:else if entries[selectedDate]}Planned. Tap another outfit to change it.{:else}Choose an outfit for this day.{/if}
          </p>
        </div>
        <button on:click={() => (showModal = false)} aria-label="Close" class="p-1 -mr-1 text-gray-400 hover:text-black">
          <svg class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </div>

      {#if outfits.length === 0}
        <div class="text-center py-12">
          <p class="text-gray-500">No saved outfits yet.</p>
          <a href="/outfits/create" class="text-pink-700 font-medium text-sm mt-2 inline-block hover:underline">Create your first outfit →</a>
        </div>
      {:else}
        <div class="grid grid-cols-2 gap-3">
          {#each outfits as outfit}
            {@const isAssigned = entries[selectedDate]?.outfit_id === outfit.id}
            {@const dirtyInOutfit = getDirtyItems(outfit.item_list || [])}
            <button
              on:click={() => assignOutfit(outfit)}
              disabled={saving || entries[selectedDate]?.is_worn}
              aria-pressed={isAssigned}
              class="relative text-left rounded-lg border p-2 transition-colors disabled:opacity-60 {isAssigned ? 'border-pink-600 ring-1 ring-pink-600' : 'border-gray-200 hover:border-gray-400'}"
            >
              <OutfitBoard items={outfit.item_list || []} bare />
              <p class="mt-1.5 text-sm font-medium text-gray-900 truncate">{outfit.name}</p>
              {#if dirtyInOutfit.length > 0}
                <p class="text-xs text-amber-700 truncate">{dirtyInOutfit.map((i) => i.name).join(', ')} {dirtyInOutfit.length === 1 ? dirtyLabel(itemStatusMap[dirtyInOutfit[0].id]) : 'need washing'}</p>
              {:else}
                <p class="text-xs text-gray-400">{outfit.item_list?.length || 0} pieces, all clean</p>
              {/if}
              {#if isAssigned}
                <span class="absolute top-2 right-2 w-5 h-5 rounded-full flex items-center justify-center text-white" style="background: var(--accent);">
                  <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" /></svg>
                </span>
              {/if}
            </button>
          {/each}
        </div>

        {#if entries[selectedDate]}
          <div class="flex gap-2 mt-5">
            {#if !entries[selectedDate].is_worn}
              <button on:click={openLaundryModal} class="flex-1 py-3 rounded-md text-white font-medium text-sm" style="background: var(--accent);">Wore it</button>
            {/if}
            <button on:click={removeEntry} class="px-4 py-3 rounded-md border border-gray-300 text-gray-700 font-medium text-sm hover:border-red-400 hover:text-red-600">
              Remove from this day
            </button>
          </div>
        {/if}
      {/if}
    </div>
  </div>
{/if}

{#if showLaundryModal && selectedDate}
  <div class="fixed inset-0 bg-black/30 z-[300] flex items-end justify-center" on:click|self={() => (showLaundryModal = false)} role="dialog" aria-modal="true" tabindex="-1">
    <div class="bg-white rounded-t-xl w-full max-w-lg px-5 pt-5 pb-6 max-h-[85vh] overflow-y-auto" style="padding-bottom: calc(1.5rem + env(safe-area-inset-bottom));">
      <h2 class="text-2xl font-semibold text-gray-900">Which pieces go to the wash?</h2>
      <p class="text-sm text-gray-500 mt-0.5 mb-4">Untick what is still clean.</p>

      <div class="divide-y divide-gray-100 border-y border-gray-100">
        {#each (entries[selectedDate]?.outfits?.item_list || []) as item}
          {@const isDirty = dirtyItemIds.has(item.id)}
          <label class="flex items-center gap-3 py-3 cursor-pointer">
            <input type="checkbox" checked={isDirty} on:change={() => toggleDirty(item.id)} class="rounded border-gray-300 text-pink-600 focus:ring-pink-600" />
            <div class="w-12 h-12 flex-shrink-0 flex items-center justify-center bg-white">
              {#if item.photo_url}
                <img src={item.photo_url} alt={item.name} class="max-w-full max-h-full object-contain" />
              {:else}
                <div class="w-9 h-9 rounded-md" style="background-color: {item.selected_color || '#e5e7eb'}"></div>
              {/if}
            </div>
            <div class="flex-1 min-w-0">
              <p class="text-sm text-gray-900 truncate">{item.name}</p>
              <p class="text-xs {isDirty ? 'text-gray-600' : 'text-gray-400'}">{isDirty ? 'To the wash' : 'Still clean'}</p>
            </div>
          </label>
        {/each}
      </div>

      <button on:click={confirmWorn} disabled={markingWorn} class="w-full mt-5 py-3 rounded-md text-white font-medium text-sm disabled:opacity-50" style="background: var(--accent);">
        {markingWorn ? 'Saving…' : 'Save'}
      </button>
    </div>
  </div>
{/if}
