import { flatPhotoUrl } from './typeGuess';

/**
 * Runs the image model (Marqo-FashionCLIP, Apache-2.0, int8 about 87 MB) in the browser: no server, no API key,
 * the photo never leaves the device. The model is downloaded once and then comes from the browser cache.
 * Every failure resolves to null: the form keeps working without a suggestion.
 */
const MODEL_ID = 'Marqo/marqo-fashionCLIP';

interface Loaded {
  tf: typeof import('@huggingface/transformers');
  processor: any;
  vision: any;
}

let loading: Promise<Loaded> | null = null;

/** No suggestion when the user asked the browser to save data (87 MB). */
function allowed(): boolean {
  return typeof navigator === 'undefined' || !(navigator as any).connection?.saveData;
}

function load(): Promise<Loaded> {
  if (!loading) {
    loading = (async () => {
      const tf = await import('@huggingface/transformers');
      const processor = await tf.AutoProcessor.from_pretrained(MODEL_ID);
      const vision = await tf.CLIPVisionModelWithProjection.from_pretrained(MODEL_ID, { dtype: 'int8' });
      return { tf, processor, vision };
    })();
    loading.catch(() => (loading = null)); // a failed download can be tried again
  }
  return loading;
}

/** Starts the download in the background (call it when the add form opens), so it is ready when the photo is. */
export function preloadTypeModel(): void {
  if (allowed()) load().catch(() => {});
}

/** Normalised image vector of a photo, or null when the model is not available. */
export async function embedPhoto(url: string): Promise<number[] | null> {
  if (!allowed()) return null;
  try {
    const { tf, processor, vision } = await load();
    const image = await tf.RawImage.read(flatPhotoUrl(url));
    const { image_embeds } = await vision(await processor(image));
    return image_embeds.normalize().tolist()[0] as number[];
  } catch (e) {
    // The form keeps working without a suggestion; the reason is in the browser console (F12).
    console.warn('[type guess] could not run:', e);
    return null;
  }
}
