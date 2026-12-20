// Computes one text vector per garment type (Marqo-FashionCLIP text model) and writes src/lib/typeVectors.json,
// so the app only has to download the image model (the text model is not needed at run time).
// Run again whenever a type or its prompt in src/lib/garmentTypes.ts changes:
//   node --experimental-strip-types scripts/buildTypeVectors.mjs
import fs from 'node:fs';
import * as tf from '@huggingface/transformers';
import { GARMENT_TYPES } from '../src/lib/garmentTypes.ts';

const MODEL_ID = 'Marqo/marqo-fashionCLIP';
const tokenizer = await tf.AutoTokenizer.from_pretrained(MODEL_ID);
const textModel = await tf.CLIPTextModelWithProjection.from_pretrained(MODEL_ID, { dtype: 'int8' });

/** One vector for several texts: their average, scaled back to length 1. */
function average(vectors) {
  const sum = vectors[0].map((_, i) => vectors.reduce((s, v) => s + v[i], 0));
  const length = Math.hypot(...sum);
  return sum.map((x) => x / length);
}

const out = {};
for (const t of Object.values(GARMENT_TYPES).flat().filter((t) => !t.pickedByHand)) {
  const inputs = tokenizer([t.prompt].flat().map((p) => `a photo of ${p}`), { padding: 'max_length', truncation: true });
  const { text_embeds } = await textModel(inputs);
  out[t.id] = average(text_embeds.normalize().tolist()).map((x) => Math.round(x * 1e4) / 1e4);
}
fs.writeFileSync(new URL('../src/lib/typeVectors.json', import.meta.url), JSON.stringify(out));
console.log(`${Object.keys(out).length} type vectors written`);
