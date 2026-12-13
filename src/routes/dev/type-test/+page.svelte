<script lang="ts">
  /**
   * EXPERIMENT (branch stage-v4-type-experiment, not for main): does FashionCLIP guess the garment type
   * of the user's own photos? Runs in the browser, no server and no API key. For every item the type is
   * chosen among the types of its category only. You mark each guess right or wrong; the page counts.
   */
  import { onMount } from 'svelte';
  import { supabase } from '$lib/supabase';
  import { typesFor } from '$lib/garmentTypes';

  const MODEL_ID = 'Marqo/marqo-fashionCLIP';

  interface Row {
    id: number;
    name: string;
    category: string;
    occasions: string[];
    photo: string;
    guess: { label: string; formality: number; p: number }[];
    ms: number;
    verdict: 'ok' | 'wrong' | null;
    error?: string;
  }

  let items: any[] = [];
  let rows: Row[] = [];
  let status = 'Loading items...';
  let running = false;
  let loadMs = 0;

  onMount(async () => {
    const {
      data: { user }
    } = await supabase.auth.getUser();
    if (!user) {
      status = 'Please log in first.';
      return;
    }
    const { data } = await supabase.from('items').select('*').eq('user_id', user.id);
    items = (data ?? []).filter((i) => i.photo_url && typesFor(i.category).length);
    status = `${items.length} items with a photo. Press "Run".`;
  });

  // Plan B: download the item list as a file; scripts/typeTest.mjs runs the model on it outside the browser.
  function exportItems() {
    const list = items.map((i) => ({
      id: i.id,
      name: i.name,
      category: i.category,
      occasions: i.occasions ?? [],
      seasons: i.seasons ?? [],
      photo_url: i.photo_url
    }));
    const url = URL.createObjectURL(new Blob([JSON.stringify(list, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'items.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  // Cloudinary: flatten the transparent cut-out onto white, small JPEG.
  const flat = (url: string) => (url.includes('/upload/') ? url.replace('/upload/', '/upload/b_white,w_448,f_jpg/') : url);

  async function run() {
    running = true;
    rows = [];
    const t0 = performance.now();
    status = 'Loading the library...';
    try {
    const tf = await import('@huggingface/transformers');

    // Download progress, so a slow download is not mistaken for a hang.
    const progress_callback = (p: any) => {
      if (p.status === 'progress' && p.file) status = `Downloading ${p.file}: ${Math.round(p.progress ?? 0)}%`;
      else if (p.status === 'ready') status = 'Model ready...';
    };
    const opts = { dtype: 'int8' as const, progress_callback };

    status = 'Loading the tokenizer...';
    const tokenizer = await tf.AutoTokenizer.from_pretrained(MODEL_ID, { progress_callback });
    status = 'Loading the text model...';
    const textModel = await tf.CLIPTextModelWithProjection.from_pretrained(MODEL_ID, opts);
    status = 'Loading the image processor...';
    const processor = await tf.AutoProcessor.from_pretrained(MODEL_ID, { progress_callback });
    status = 'Loading the image model...';
    const visionModel = await tf.CLIPVisionModelWithProjection.from_pretrained(MODEL_ID, opts);
    status = 'Preparing the type texts...';

    // One text vector per type, computed once.
    const categories = [...new Set(items.map((i) => i.category))];
    const textVectors: Record<string, number[][]> = {};
    for (const cat of categories) {
      const types = typesFor(cat);
      const inputs = tokenizer(
        types.map((t) => `a photo of ${t.prompt}`),
        { padding: 'max_length', truncation: true }
      );
      const { text_embeds } = await textModel(inputs);
      textVectors[cat] = text_embeds.normalize().tolist();
    }
    loadMs = performance.now() - t0;

    for (let n = 0; n < items.length; n++) {
      const item = items[n];
      status = `Photo ${n + 1} / ${items.length}`;
      const row: Row = {
        id: item.id,
        name: item.name,
        category: item.category,
        occasions: item.occasions ?? [],
        photo: flat(item.photo_url),
        guess: [],
        ms: 0,
        verdict: null
      };
      try {
        const t1 = performance.now();
        const image = await tf.RawImage.read(row.photo);
        const { image_embeds } = await visionModel(await processor(image));
        const v = image_embeds.normalize().tolist()[0] as number[];
        const types = typesFor(item.category);
        const probs = tf.softmax(textVectors[item.category].map((t) => 100 * tf.dot(v, t)));
        row.guess = types
          .map((t, i) => ({ label: t.label, formality: t.formality, p: probs[i] }))
          .sort((a, b) => b.p - a.p)
          .slice(0, 2);
        row.ms = performance.now() - t1;
      } catch (e) {
        row.error = String(e);
      }
      rows = [...rows, row];
    }
    status = 'Done. Mark each guess right or wrong.';
    } catch (e) {
      status = `ERROR: ${e instanceof Error ? e.message : String(e)}`;
      console.error(e);
    } finally {
      running = false;
    }
  }

  $: judged = rows.filter((r) => r.verdict);
  $: right = judged.filter((r) => r.verdict === 'ok').length;
  $: avgMs = rows.length ? rows.reduce((a, r) => a + r.ms, 0) / rows.length : 0;
  $: byCategory = Object.entries(
    judged.reduce<Record<string, { ok: number; n: number }>>((acc, r) => {
      acc[r.category] ??= { ok: 0, n: 0 };
      acc[r.category].n++;
      if (r.verdict === 'ok') acc[r.category].ok++;
      return acc;
    }, {})
  );
  $: confidentOk = judged.filter((r) => r.guess[0]?.p >= 0.7);
</script>

<div class="p-4 max-w-2xl mx-auto">
  <h1 class="text-xl font-bold mb-1">Type guess test (FashionCLIP)</h1>
  <p class="text-sm text-gray-500 mb-3">{status}</p>

  <button
    class="px-4 py-2 rounded-xl text-white bg-pink-500 disabled:opacity-50"
    disabled={running || !items.length}
    on:click={run}>Run</button
  >
  <button class="px-4 py-2 rounded-xl bg-gray-100 disabled:opacity-50" disabled={!items.length} on:click={exportItems}
    >Download items.json</button
  >

  {#if rows.length}
    <div class="my-3 p-3 bg-gray-50 rounded-xl text-sm">
      <div>Model load: {(loadMs / 1000).toFixed(1)} s · per photo: {avgMs.toFixed(0)} ms</div>
      <div>
        Judged: {judged.length} / {rows.length} · right: {right}
        {#if judged.length}({Math.round((100 * right) / judged.length)}%){/if}
      </div>
      {#each byCategory as [cat, s]}
        <div>{cat}: {s.ok} / {s.n}</div>
      {/each}
      {#if confidentOk.length}
        <div>
          Guesses with p ≥ 0.7: {confidentOk.filter((r) => r.verdict === 'ok').length} / {confidentOk.length} right
        </div>
      {/if}
    </div>
  {/if}

  {#each rows as r (r.id)}
    <div class="flex gap-3 items-center border-b py-2">
      <img src={r.photo} alt="" class="w-16 h-16 object-contain bg-white rounded-lg border" crossorigin="anonymous" />
      <div class="flex-1 text-sm">
        <div class="font-medium">{r.name} <span class="text-gray-400">({r.category})</span></div>
        {#if r.error}
          <div class="text-red-500">{r.error}</div>
        {:else}
          <div>
            1. {r.guess[0].label} <b>{Math.round(r.guess[0].p * 100)}%</b> · 2. {r.guess[1]?.label}
            {Math.round((r.guess[1]?.p ?? 0) * 100)}%
          </div>
          <div class="text-gray-500">
            formality {r.guess[0].formality} · your occasions: {r.occasions.join(', ') || '-'}
          </div>
        {/if}
      </div>
      <button
        class="px-2 py-1 rounded-lg {r.verdict === 'ok' ? 'bg-green-500 text-white' : 'bg-gray-100'}"
        on:click={() => (r.verdict = 'ok')}>✓</button
      >
      <button
        class="px-2 py-1 rounded-lg {r.verdict === 'wrong' ? 'bg-red-500 text-white' : 'bg-gray-100'}"
        on:click={() => (r.verdict = 'wrong')}>✗</button
      >
    </div>
  {/each}
</div>
