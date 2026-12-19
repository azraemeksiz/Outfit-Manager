import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** The type model runs in a background thread (2026-12-19); whatever goes wrong there, the form never keeps waiting. */
class FakeWorker {
  static made: FakeWorker[] = [];
  sent: { id: number; url: string | null }[] = [];
  onmessage: ((e: any) => void) | null = null;
  onerror: ((e: any) => void) | null = null;
  terminate = vi.fn();
  constructor() {
    FakeWorker.made.push(this);
  }
  postMessage(m: { id: number; url: string | null }) {
    this.sent.push(m);
  }
}

beforeEach(() => {
  vi.resetModules();
  FakeWorker.made = [];
  vi.stubGlobal('Worker', FakeWorker);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('type model in a worker', () => {
  it('one worker for everything; each photo gets its own answer, in any order', async () => {
    const { embedPhoto, preloadTypeModel } = await import('./typeModel');
    preloadTypeModel();
    const a = embedPhoto('blob:a');
    const b = embedPhoto('blob:b');
    expect(FakeWorker.made).toHaveLength(1);
    const w = FakeWorker.made[0];
    expect(w.sent.map((m) => m.url)).toEqual([null, 'blob:a', 'blob:b']);
    w.onmessage!({ data: { id: w.sent[2].id, vector: [2] } });
    w.onmessage!({ data: { id: w.sent[1].id, vector: [1] } });
    expect(await a).toEqual([1]);
    expect(await b).toEqual([2]);
  });

  it('an error in the model gives no suggestion', async () => {
    const { embedPhoto } = await import('./typeModel');
    const a = embedPhoto('blob:a');
    const w = FakeWorker.made[0];
    w.onmessage!({ data: { id: w.sent[0].id, error: 'no network' } });
    expect(await a).toBeNull();
  });

  it('a worker that cannot start frees the waiting photos, and the next photo tries a new one', async () => {
    const { embedPhoto } = await import('./typeModel');
    const a = embedPhoto('blob:a');
    FakeWorker.made[0].onerror!({ message: 'blocked' });
    expect(await a).toBeNull();
    void embedPhoto('blob:b');
    expect(FakeWorker.made).toHaveLength(2);
  });
});
