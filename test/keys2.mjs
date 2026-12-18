// More keychains: name on a raised outline (one piece and two layers, English, Arabic, Sureth),
// big letters A to Z with the name along them, and a family photo keychain from a made-up picture.
// Each must give one wood piece with a hole, fit the 400 x 400 bed, and previews go to /tmp/keys2-preview/.
import fs from 'fs';
import { initText, bboxOf } from '../public/core/text.js';
import { outlineKey, letterKey, photoKey, letterLine } from '../public/core/keys2.js';
import { finishProject } from '../public/core/projects.js';

const here = new URL('.', import.meta.url).pathname;
const out = '/tmp/keys2-preview/'; fs.mkdirSync(out, { recursive: true });
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
const ctx = { text: async (txt, key) => { const F = await T.font(key); const r = T.shape(F, txt, 50); return { d: r.d, bbox: r.bbox }; } };
let Resvg = null; try { ({ Resvg } = await import(process.env.RESVG || '/tmp/nm/node_modules/@resvg/resvg-js/index.js')); } catch {}
const png = (svg, file) => { if (Resvg) fs.writeFileSync(out + file, new Resvg(svg, { fitTo: { mode: 'width', value: 700 }, background: 'white' }).render().asPng()); };
let bad = 0; const fail = m => { console.log('FAIL', m); bad++; };
const opts = { bed: { w: 400, h: 400 } };
function check(raw, id, { pieces = 1 } = {}) {
  if (!raw?.parts?.length) return fail(id + ': nothing made');
  const res = finishProject(raw, opts);
  if (res.pieces.length < pieces) fail(`${id}: ${res.pieces.length} pieces`);
  const p = res.pieces[0];
  if (!p.cut.join('')) fail(id + ': no cut');
  if (!p.hang) fail(id + ': no hole');
  for (const q of res.pieces) if (q.w > 390 || q.h > 390) fail(id + ': too big');
  if (res.sheets.length !== 1) fail(id + ': ' + res.sheets.length + ' sheets');
  png(res.sheets[0].svg, id + '.png');
  console.log('ok', id, res.pieces.map(q => `${q.label} ${Math.round(q.w)}x${Math.round(q.h)}`).join(' | '));
  return res;
}
for (const [name, font] of [['Emily', 'lobster'], ['SARAH', 'alfa'], ['سليم', 'naskh'], ['ܐܠܩܘܫ', 'syriac']])
  for (const how of ['two', 'one']) {
    const r = await outlineKey({ name, font, W: 70, off: 3, how }, ctx);
    check(r && { parts: r.parts, notes: [] }, `outline-${how}-${name}`, { pieces: how === 'two' ? 2 : 1 });
    if (r && how === 'two' && r.parts.length !== 2) fail('two layers expected');
  }
for (const line of ['B Bailey', 'P Primrose', 'C Charlotte', 'V Violet', 'H Hamish', 'I Ivy', 'A', 'Mia']) {
  const { letter, name } = letterLine(line);
  const r = await letterKey({ letter, name, letterFont: 'alfa', nameFont: 'alfa', H: 60 }, ctx);
  check(r && { parts: r.parts, notes: r.notes }, `letter-${letter}-${name || 'none'}`);
  if (r?.notes?.length) console.log('   note:', r.notes.join(' '));
  if (name && !r?.parts?.[0]?.eng?.length) fail(`letter ${line}: name not placed`);
}
// a made-up "family photo": four dark round shapes (people) on a light background
const w = 300, h = 240, gray = new Uint8Array(w * h).fill(235);
for (const [cx, cy, rx, ry] of [[80, 120, 45, 90], [150, 100, 40, 100], [215, 150, 35, 70], [255, 160, 30, 60]])
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2; if (d < 1) gray[y * w + x] = 40 + 120 * ((x * 7 + y * 3) % 50) / 50; }
for (const style of ['lines', 'halftone', 'trace']) {
  const r = photoKey({ gray, w, h }, { W: 50, style });
  if (r.failed) fail('photo ' + style + ' failed'); else check(r, 'photo-' + style);
}
console.log(bad ? `keys2: ${bad} problems` : 'keys2: all good');
process.exit(bad ? 1 : 0);
