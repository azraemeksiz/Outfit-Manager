// Adds text vectors only for garment types that have none yet in src/lib/typeVectors.json, keeping the others
// as they are (so pieces already typed are guessed the same way). For a full rebuild use buildTypeVectors.mjs.
//   node --experimental-strip-types scripts/addTypeVectors.mjs
import fs from 'node:fs';
import * as tf from '@huggingface/transformers';
import { GARMENT_TYPES } from '../src/lib/garmentTypes.ts';

const file = new URL('../src/lib/typeVectors.json', import.meta.url);
const out = JSON.parse(fs.readFileSync(file, 'utf8'));
const missing = Object.values(GARMENT_TYPES).flat().filter((t) => !out[t.id] && !t.pickedByHand);
if (missing.length) {
  const MODEL_ID = 'Marqo/marqo-fashionCLIP';
  const tokenizer = await tf.AutoTokenizer.from_pretrained(MODEL_ID);
  const textModel = await tf.CLIPTextModelWithProjection.from_pretrained(MODEL_ID, { dtype: 'int8' });
  for (const t of missing) {
    // several texts for one type: their average, scaled back to length 1 (as in buildTypeVectors.mjs)
    const inputs = tokenizer([t.prompt].flat().map((p) => `a photo of ${p}`), { padding: 'max_length', truncation: true });
    const vectors = (await textModel(inputs)).text_embeds.normalize().tolist();
    const sum = vectors[0].map((_, i) => vectors.reduce((s, v) => s + v[i], 0));
    const length = Math.hypot(...sum);
    out[t.id] = sum.map((x) => Math.round((x / length) * 1e4) / 1e4);
  }
  fs.writeFileSync(file, JSON.stringify(out));
}
console.log(`added: ${missing.map((t) => t.id).join(', ') || 'none'}`);
