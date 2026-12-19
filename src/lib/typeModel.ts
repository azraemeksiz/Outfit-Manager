import { flatPhotoUrl } from './typeGuess';

/**
 * Runs the image model (Marqo-FashionCLIP, Apache-2.0, int8 about 87 MB) in the browser: no server, no API key,
 * the photo never leaves the device. The model is downloaded once and then comes from the browser cache.
 * It works in a background thread (typeModel.worker.ts), so the page stays usable meanwhile.
 * Every failure resolves to null: the form keeps working without a suggestion.
 */
type Answer = { id: number; vector?: number[] | null; error?: string };

let worker: Worker | null = null;
let nextId = 1;
const waiting = new Map<number, (vector: number[] | null) => void>();

/** No suggestion when the user asked the browser to save data (87 MB). */
function allowed(): boolean {
  return typeof navigator === 'undefined' || !(navigator as any).connection?.saveData;
}

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./typeModel.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<Answer>) => {
      // The form keeps working without a suggestion; the reason is in the browser console (F12).
      if (e.data.error) console.warn('[type guess] could not run:', e.data.error);
      waiting.get(e.data.id)?.(e.data.vector ?? null);
      waiting.delete(e.data.id);
    };
    worker.onerror = (e) => {
      // The thread itself could not start: nobody keeps waiting, the next photo tries again.
      console.warn('[type guess] could not run:', e.message);
      worker?.terminate();
      worker = null;
      waiting.forEach((done) => done(null));
      waiting.clear();
    };
  }
  return worker;
}

function ask(url: string | null): Promise<number[] | null> {
  return new Promise((resolve) => {
    const id = nextId++;
    waiting.set(id, resolve);
    try {
      getWorker().postMessage({ id, url });
    } catch (e) {
      console.warn('[type guess] could not run:', e);
      waiting.delete(id);
      resolve(null);
    }
  });
}

/** Starts the download in the background (call it when the add form opens), so it is ready when the photo is. */
export function preloadTypeModel(): void {
  if (allowed()) void ask(null);
}

/** Normalised image vector of a photo, or null when the model is not available. */
export async function embedPhoto(url: string): Promise<number[] | null> {
  return allowed() ? ask(flatPhotoUrl(url)) : null;
}
