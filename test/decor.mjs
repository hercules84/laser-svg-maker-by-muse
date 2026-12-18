// Builds every decor kind (chalice and vase stands, Ramadan lantern, Islamic plaques, ornate tissue and
// napkin boxes) with a few sizes and words; checks each part is one piece, fits the 400 x 400 bed and has
// no wood link thinner than 2 mm, and renders previews into /tmp/decor-preview/.
import fs from 'fs';
import { initText, bboxOf } from '../public/core/text.js';
import { decorParts, DECOR_KINDS } from '../public/core/decor.js';
import { finishProject } from '../public/core/projects.js';
import { rasterizePaths } from '../public/core/geom.js';
import { fieldToMask, components, open } from '../public/core/mask.js';
import { renderPNG } from './render.mjs';

const here = new URL('.', import.meta.url).pathname;
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
const ctx = { text: async (s, k) => { const r = T.shape(await T.font(k || 'cinzel'), s, 50); return { d: r.d, bbox: r.bbox }; } };
const out = process.env.OUT || '/tmp/decor-preview/'; fs.mkdirSync(out, { recursive: true });
const only = process.argv[2] || '';
let bad = 0, n = 0;

function checkPart(p) {
  const msgs = [];
  const d = p.cut.join('');
  const b = bboxOf([d]);
  if (!b) return ['empty'];
  if (b.w > 390 || b.h > 390) msgs.push(`too big ${b.w.toFixed(0)}x${b.h.toFixed(0)}`);
  const res = Math.min(8, Math.sqrt(3e6 / ((b.w + 4) * (b.h + 4))));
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
  let raw;
  try { raw = await decorParts(o, ctx); } catch (e) { bad++; console.log('FAIL', tag, e.stack); return; }
  const ms = Date.now() - t0;
  const msgs = raw.parts.flatMap(p => checkPart(p).map(m => `${p.name}: ${m}`));
  if (!raw.parts[0]?.main) msgs.push('first part is not main');
  if ((o.text1 || ['medallions', 'cartouche', 'lantern', 'trio'].includes(o.kind)) && !raw.parts.some(p => p.eng?.length)) msgs.push('words not engraved');
  if (o.name && !raw.parts.some(p => p.eng?.length)) msgs.push('name not engraved');
  const res = finishProject(raw, { bed: { w: 400, h: 400 } });
  if (!res.sheets.length) msgs.push('no sheet');
  if (msgs.length) { bad++; console.log('FAIL', tag, msgs.join('; ')); }
  else console.log('ok  ', tag.padEnd(26), raw.sizeText.padEnd(28), `| ${raw.parts.map(p => `${p.name} ${Math.round(p.w)}x${Math.round(p.h)}`).join(', ')} | ${ms} ms`);
  res.sheets.forEach((s, i) => renderPNG(s.preview, `${out}${tag}${res.sheets.length > 1 ? '_' + (i + 1) : ''}.png`, +(process.env.SCALE || 2)));
}

for (const kind of Object.keys(DECOR_KINDS)) await run(kind, { kind });
await run('chalice-name', { kind: 'chalice', size: 260, name: 'Maria\nFirst Communion 2027' });
await run('chalice-small', { kind: 'chalice', size: 150 });
await run('vase-big', { kind: 'vase', size: 300, name: 'Saleem & Maria' });
await run('lantern-big', { kind: 'lantern', size: 260, text1: 'عيد مبارك', text2: 'Eid Mubarak', font: 'reemkufi', name: 'Andraws' });
await run('medallions-kufi', { kind: 'medallions', size: 220, font: 'reemkufi' });
await run('cartouche-naskh', { kind: 'cartouche', size: 320, font: 'naskh' });
await run('trio-cut', { kind: 'trio', how: 'cut', size: 300 });
await run('trio-naskh', { kind: 'trio', font: 'naskh', size: 380 });
await run('trio-three', { kind: 'trio', pieces: 'three', size: 450, font: 'ruqaa' });
await run('trio-kufi-cut', { kind: 'trio', font: 'reemkufi', size: 250, how: 'cut' });
await run('tissue-name', { kind: 'tissue', name: 'Dr. Saleem Andraws' });
await run('napkin-small', { kind: 'napkin', size: 140, t: 4 });
console.log(bad ? `${bad} of ${n} failed` : `all ${n} decor builds ok`);
process.exit(bad ? 1 : 0);
