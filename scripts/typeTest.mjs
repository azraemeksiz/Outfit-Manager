// EXPERIMENT (branch stage-v4-type-experiment): guess the garment type of the photos in items.json with
// Marqo-FashionCLIP, outside the browser. Writes an HTML report where you mark each guess right or wrong.
// Usage: node scripts/typeTest.mjs [items.json] [report.html]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as tf from '@huggingface/transformers';

const MODEL_ID = 'Marqo/marqo-fashionCLIP';
const input = process.argv[2] ?? path.join(os.homedir(), 'Downloads', 'items.json');
const output = process.argv[3] ?? path.join(os.homedir(), 'Downloads', 'type-report.html');

// Same lists as src/lib/garmentTypes.ts (kept in sync by hand: this is a throw-away script).
const TYPES = {
  top: [['T-shirt', 'a t-shirt'], ['Shirt / blouse', 'a button-up shirt or blouse'], ['Sweater / knit', 'a knitted sweater'], ['Hoodie / sweatshirt', 'a hoodie or sweatshirt'], ['Tank / crop top', 'a tank top or crop top']],
  bottom: [['Jeans', 'a pair of jeans'], ['Trousers', 'a pair of tailored trousers'], ['Sweatpants / joggers', 'a pair of sweatpants or joggers'], ['Shorts', 'a pair of shorts'], ['Skirt', 'a skirt'], ['Leggings', 'a pair of leggings']],
  dress: [['Casual dress', 'a casual everyday dress'], ['Smart dress', 'a neat midi dress for work'], ['Evening dress', 'an elegant evening dress']],
  outerwear: [['Blazer', 'a blazer'], ['Long coat', 'a long wool coat'], ['Puffer jacket', 'a puffer jacket'], ['Denim jacket', 'a denim jacket'], ['Leather jacket', 'a leather jacket'], ['Cardigan', 'a cardigan']],
  shoes: [['Sneakers', 'a pair of sneakers'], ['Heels', 'a pair of high heels'], ['Ballet flats', 'a pair of ballet flats'], ['Loafers', 'a pair of loafers'], ['Boots', 'a pair of boots'], ['Sandals', 'a pair of sandals']]
};

const items = JSON.parse(fs.readFileSync(input, 'utf8')).filter((i) => i.photo_url && TYPES[i.category]);
console.log(`${items.length} items with a photo`);

const t0 = Date.now();
const tokenizer = await tf.AutoTokenizer.from_pretrained(MODEL_ID);
const textModel = await tf.CLIPTextModelWithProjection.from_pretrained(MODEL_ID, { dtype: 'int8' });
const processor = await tf.AutoProcessor.from_pretrained(MODEL_ID);
const visionModel = await tf.CLIPVisionModelWithProjection.from_pretrained(MODEL_ID, { dtype: 'int8' });
console.log('model loaded in', ((Date.now() - t0) / 1000).toFixed(1), 's');

const textVectors = {};
for (const [cat, list] of Object.entries(TYPES)) {
  const { text_embeds } = await textModel(tokenizer(list.map(([, p]) => `a photo of ${p}`), { padding: 'max_length', truncation: true }));
  textVectors[cat] = text_embeds.normalize().tolist();
}

// Cloudinary: flatten the transparent cut-out onto white, small JPEG.
const flat = (u) => (u.includes('/upload/') ? u.replace('/upload/', '/upload/b_white,w_448,f_jpg/') : u);

const rows = [];
let n = 0;
for (const item of items) {
  n++;
  const photo = flat(item.photo_url);
  try {
    const image = await tf.RawImage.read(photo);
    const { image_embeds } = await visionModel(await processor(image));
    const v = image_embeds.normalize().tolist()[0];
    const probs = tf.softmax(textVectors[item.category].map((t) => 100 * tf.dot(v, t)));
    const guess = TYPES[item.category].map(([label], i) => ({ label, p: probs[i] })).sort((a, b) => b.p - a.p);
    rows.push({ ...item, photo, guess: guess.slice(0, 2) });
  } catch (e) {
    rows.push({ ...item, photo, error: String(e.message ?? e) });
  }
  if (n % 10 === 0 || n === items.length) console.log(`${n} / ${items.length}`);
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const html = `<!doctype html><meta charset="utf-8"><title>Type test</title>
<style>body{font:15px system-ui;max-width:720px;margin:auto;padding:12px}.r{display:flex;gap:12px;align-items:center;border-bottom:1px solid #eee;padding:8px 0}
img{width:80px;height:80px;object-fit:contain;border:1px solid #ddd;border-radius:8px}.b{padding:4px 10px;border:0;border-radius:8px;background:#eee;cursor:pointer}
.ok{background:#22c55e;color:#fff}.no{background:#ef4444;color:#fff}#s{position:sticky;top:0;background:#fff;padding:8px 0;border-bottom:2px solid #ec4899}</style>
<div id="s">Judged 0 / ${rows.length}</div>
${rows.map((r, i) => `<div class="r" data-c="${esc(r.category)}"><img src="${esc(r.photo)}"><div style="flex:1"><b>${esc(r.name)}</b> (${esc(r.category)})<br>
${r.error ? `<span style="color:red">${esc(r.error)}</span>` : `1. ${esc(r.guess[0].label)} <b>${Math.round(r.guess[0].p * 100)}%</b> &middot; 2. ${esc(r.guess[1]?.label ?? '-')} ${Math.round((r.guess[1]?.p ?? 0) * 100)}%`}<br>
<small>your occasions: ${esc((r.occasions ?? []).join(', ') || '-')}</small></div>
<button class="b" onclick="v(this,1)">✓</button><button class="b" onclick="v(this,0)">✗</button></div>`).join('\n')}
<script>
function v(btn,ok){const r=btn.parentElement;r.dataset.v=ok;r.querySelectorAll('.b').forEach(b=>b.className='b');btn.className='b '+(ok?'ok':'no');u();}
function u(){const rs=[...document.querySelectorAll('.r[data-v]')];const ok=rs.filter(r=>r.dataset.v==='1').length;
const by={};rs.forEach(r=>{const c=r.dataset.c;by[c]=by[c]||[0,0];by[c][1]++;if(r.dataset.v==='1')by[c][0]++;});
document.getElementById('s').innerHTML='Judged '+rs.length+' / ${rows.length} &middot; right '+ok+(rs.length?' ('+Math.round(100*ok/rs.length)+'%)':'')+'<br><small>'+Object.entries(by).map(([c,x])=>c+': '+x[0]+'/'+x[1]).join(' &middot; ')+'</small>';}
</script>`;
fs.writeFileSync(output, html);
console.log('report:', output);
