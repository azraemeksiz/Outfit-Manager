import { AutoProcessor, CLIPVisionModelWithProjection, RawImage } from '@huggingface/transformers';

/**
 * The image model in its own thread (2026-12-19): on the page itself it blocked every click for seconds.
 * Messages in: { id, url } (url null: only load the model). Out: { id, vector } or { id, error }.
 */
const MODEL_ID = 'Marqo/marqo-fashionCLIP';

let loading: Promise<{ processor: any; vision: any }> | null = null;

function load() {
  if (!loading) {
    loading = (async () => {
      const processor = await AutoProcessor.from_pretrained(MODEL_ID);
      const vision = await CLIPVisionModelWithProjection.from_pretrained(MODEL_ID, { dtype: 'int8' });
      return { processor, vision };
    })();
    loading.catch(() => (loading = null)); // a failed download can be tried again
  }
  return loading;
}

self.onmessage = async (e: MessageEvent<{ id: number; url: string | null }>) => {
  const { id, url } = e.data;
  try {
    const { processor, vision } = await load();
    let vector: number[] | null = null;
    if (url) {
      const { image_embeds } = await vision(await processor(await RawImage.read(url)));
      vector = image_embeds.normalize().tolist()[0];
    }
    self.postMessage({ id, vector });
  } catch (err) {
    self.postMessage({ id, error: String(err) });
  }
};
