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

const out = {};
for (const list of Object.values(GARMENT_TYPES)) {
  const inputs = tokenizer(list.map((t) => `a photo of ${t.prompt}`), { padding: 'max_length', truncation: true });
  const { text_embeds } = await textModel(inputs);
  const vectors = text_embeds.normalize().tolist();
  list.forEach((t, i) => {
    out[t.id] = vectors[i].map((x) => Math.round(x * 1e4) / 1e4);
  });
}
fs.writeFileSync(new URL('../src/lib/typeVectors.json', import.meta.url), JSON.stringify(out));
console.log(`${Object.keys(out).length} type vectors written`);
