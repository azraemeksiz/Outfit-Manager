<script lang="ts">
  import Icon from '$lib/Icon.svelte';
  import { onMount } from 'svelte';
  import { supabase } from '$lib/supabase';
  import { isDirty } from '$lib/laundry';

  /** Every dirty piece in one place (2026-12-15): marked washed one by one or all at once. */
  type Piece = { id: number; name: string; category: string; status: string | null; photo_url: string | null };
  let dirty: Piece[] = [];
  let loading = true;
  let saving = false;
  let error = '';

  onMount(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data } = await supabase.from('items').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
      dirty = ((data ?? []) as Piece[]).filter(isDirty);
    }
    loading = false;
  });

  async function markWashed(ids: number[]) {
    if (!ids.length) return;
    saving = true;
    error = '';
    const query = supabase.from('items').update({ status: 'Clean' });
    const { error: e } = await (ids.length === 1 ? query.eq('id', ids[0]) : query.in('id', ids));
    saving = false;
    if (e) {
      error = 'Could not save. Please try again.';
      return;
    }
    dirty = dirty.filter((p) => !ids.includes(p.id));
  }
</script>

<div class="min-h-screen bg-white pb-32 px-4 pt-6 font-sans">
  <div class="max-w-lg mx-auto">
    <header class="mb-6">
      <h1 class="text-4xl font-semibold text-[#1A1C1E] tracking-tight">Laundry</h1>
      <p class="text-gray-400 mt-1 text-sm">
        {#if loading}Loading...{:else if dirty.length === 0}Nothing to wash.{:else}{dirty.length === 1 ? '1 piece to wash' : `${dirty.length} pieces to wash`}. Dirty pieces are not suggested.{/if}
      </p>
    </header>

    {#if error}<p class="text-sm text-red-500 mb-4">{error}</p>{/if}

    {#if dirty.length > 0}
      <button
        on:click={() => markWashed(dirty.map((p) => p.id))}
        disabled={saving}
        class="w-full mb-6 py-4 rounded-lg bg-pink-500 text-white font-semibold active:scale-95 transition-all disabled:opacity-50"
      >
        Everything is washed
      </button>

      <div class="grid grid-cols-2 gap-4">
        {#each dirty as p (p.id)}
          <div class="bg-white rounded-lg overflow-hidden border border-gray-50">
            <div class="aspect-square bg-[#F1F4F9] flex items-center justify-center">
              {#if p.photo_url}
                <img src={p.photo_url} alt={p.name} class="w-full h-full object-contain" />
              {:else}
                <span class="text-gray-300"><Icon name="suggest" size={36} /></span>
              {/if}
            </div>
            <div class="p-3">
              <p class="text-sm font-semibold text-gray-800 truncate">{p.name}</p>
              <button
                on:click={() => markWashed([p.id])}
                disabled={saving}
                class="mt-2 w-full py-2 rounded-xl bg-green-50 text-green-700 text-xs font-semibold hover:bg-green-100 disabled:opacity-50"
              >
                ✓ Washed
              </button>
            </div>
          </div>
        {/each}
      </div>
    {/if}
  </div>
</div>
