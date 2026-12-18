// Line-art wall panels: every picture at its smallest, default and largest size, with each way of hanging and with a
// caption in English and Arabic. Each panel must be one piece, fit the 400 x 400 bed, have no wood link thinner than
// about 2 mm (lines are drawn 2.5 mm or more), keep its holes, and build in a few seconds. Previews go to
// /tmp/wallart-preview/ to look at.
import fs from 'fs';
import { initText, bboxOf } from '../public/core/text.js';
import { wallartParts, WALLART_KINDS, WALLART_HANG, WALLART_SIZES } from '../public/core/wallart.js';
import { finishProject } from '../public/core/projects.js';
import { rasterizePaths } from '../public/core/geom.js';
import { fieldToMask, components, open } from '../public/core/mask.js';
import { renderPNG } from './render.mjs';

const here = new URL('.', import.meta.url).pathname;
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
const ctx = { text: async (s, k) => { const r = T.shape(await T.font(k || 'cinzel'), s, 50); return { d: r.d, bbox: r.bbox }; } };
const out = process.env.OUT || '/tmp/wallart-preview/'; fs.mkdirSync(out, { recursive: true });
const only = process.argv[2] || '';
let bad = 0, n = 0;

function checkPart(p) {
  const msgs = [];
  const d = p.cut.join('');
  const b = bboxOf([d]);
  if (!b) return ['empty'];
  if (b.w > 400 || b.h > 400) msgs.push(`too big ${b.w.toFixed(0)}x${b.h.toFixed(0)}`);
  const res = Math.min(8, Math.sqrt(6e6 / ((b.w + 4) * (b.h + 4))));
  const W = Math.ceil((b.w + 4) * res), H = Math.ceil((b.h + 4) * res);
  const m = fieldToMask(rasterizePaths([d], W, H, res, b.x0 - 2, b.y0 - 2, 2), 0.5);
  const c = components(m, W, H).n;
  if (c !== 1) msgs.push(`${c} pieces`);
  const n2 = components(open(m, W, H, 0.95 * res), W, H);
  const big = n2.areas.filter((a, i) => i && a > 4 * res * res).length;
  if (big > 1) {
    const at = n2.areas.map((a, i) => [a, i]).filter(([a, i]) => i && a > 4 * res * res).sort((x, y) => y[0] - x[0]).slice(1, 6).map(([, i]) => { const q = n2.bbox[i]; return `(${(q.x0 / res + b.x0 - 2).toFixed(0)},${(q.y0 / res + b.y0 - 2).toFixed(0)})`; });
    msgs.push(`thin link (<2 mm) splits it into ${big} at ${at.join(' ')}`);
  }
  return msgs;
}
async function run(tag, o) {
  if (only && !tag.includes(only)) return;
  n++;
  const t0 = Date.now();
  let r;
  try { r = await wallartParts({ t: 3, kerf: 0.1, ...o }, ctx); } catch (e) { bad++; console.log('FAIL', tag, e.stack); return; }
  const ms = Date.now() - t0;
  const msgs = r.parts.flatMap(p => checkPart(p).map(m => `${p.name}: ${m}`));
  if (r.parts.length !== 1 || !r.parts[0].main) msgs.push('expected one main panel');
  if (o.caption && !r.parts[0].eng?.length) msgs.push('caption not engraved');
  const holes = (r.parts[0].cut[0].match(/M/g) || []).length;
  if (holes < 12) msgs.push(`only ${holes} outlines: the picture is missing`);
  if (ms > 4000) msgs.push(`slow: ${ms} ms`);
  const res = finishProject({ parts: r.parts }, { bed: { w: 400, h: 400 } });
  if (res.sheets.length !== 1) msgs.push(`${res.sheets.length} sheets`);
  if (msgs.length) { bad++; console.log('FAIL', tag, msgs.join('; ')); }
  else console.log('ok  ', tag.padEnd(30), r.sizeText.padEnd(20), `| ${holes} outlines | ${ms} ms`);
  res.sheets.forEach(s => renderPNG(s.preview, `${out}${tag}.png`, +(process.env.SCALE || 2.5)));
}

for (const kind of Object.keys(WALLART_KINDS)) {
  const [lo, hi, def] = WALLART_SIZES[kind];
  await run(`${kind}-${def}`, { kind, size: def });
  await run(`${kind}-small`, { kind, size: lo, hang: 'holes' });
  await run(`${kind}-big`, { kind, size: hi, hang: 'none' });
}
for (const hang of Object.keys(WALLART_HANG)) await run(`dove-hang-${hang}`, { kind: 'dove', size: 260, hang });
await run('lastsupper-caption', { kind: 'lastsupper', size: 380, caption: 'Give us this day our daily bread' });
await run('mary-caption-ar', { kind: 'mary', size: 340, caption: 'مريم', font: 'naskh' });
await run('hands-caption', { kind: 'prayinghands', size: 320, caption: 'Pray without ceasing' });
await run('too-small', { kind: 'lastsupper', size: 120 });
await run('too-big', { kind: 'mary', size: 900 });

console.log(bad ? `${bad} of ${n} FAILED` : `all ${n} ok`);
process.exit(bad ? 1 : 0);
