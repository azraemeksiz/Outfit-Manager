// Adds text vectors only for garment types that have none yet in src/lib/typeVectors.json, keeping the others
// as they are (so pieces already typed are guessed the same way). For a full rebuild use buildTypeVectors.mjs.
//   node --experimental-strip-types scripts/addTypeVectors.mjs
import fs from 'node:fs';
import * as tf from '@huggingface/transformers';
import { GARMENT_TYPES } from '../src/lib/garmentTypes.ts';

const file = new URL('../src/lib/typeVectors.json', import.meta.url);
const out = JSON.parse(fs.readFileSync(file, 'utf8'));
const missing = Object.values(GARMENT_TYPES).flat().filter((t) => !out[t.id]);
if (missing.length) {
  const MODEL_ID = 'Marqo/marqo-fashionCLIP';
  const tokenizer = await tf.AutoTokenizer.from_pretrained(MODEL_ID);
  const textModel = await tf.CLIPTextModelWithProjection.from_pretrained(MODEL_ID, { dtype: 'int8' });
  const inputs = tokenizer(missing.map((t) => `a photo of ${t.prompt}`), { padding: 'max_length', truncation: true });
  const { text_embeds } = await textModel(inputs);
  text_embeds.normalize().tolist().forEach((v, i) => {
    out[missing[i].id] = v.map((x) => Math.round(x * 1e4) / 1e4);
  });
  fs.writeFileSync(file, JSON.stringify(out));
}
console.log(`added: ${missing.map((t) => t.id).join(', ') || 'none'}`);
