// Wedding, gift and Ramadan signs: every style x use builds, each piece comes out in one piece, every join is at
// least about 2 mm wide, slots fit the material, it fits the 400 x 400 bed, and preview pictures go to
// /tmp/weddings-preview/ to look at.
import fs from 'fs';
import { initText, bboxOf } from '../public/core/text.js';
import { weddingParts, WED_STYLES, WED_USES, WED_MOTIFS } from '../public/core/weddings.js';
import { finishProject } from '../public/core/projects.js';
import { parsePath, flatten } from '../public/core/geom.js';

const here = new URL('.', import.meta.url).pathname;
const out = '/tmp/weddings-preview/';
fs.mkdirSync(out, { recursive: true });
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
const ctx = { text: async (txt, key) => { const F = await T.font(key); const r = T.shape(F, txt, 50); return { d: r.d, bbox: r.bbox }; } };
let Resvg = null;
try { ({ Resvg } = await import('/tmp/nm/node_modules/@resvg/resvg-js/index.js')); } catch { console.log('(no resvg: previews skipped)'); }
const png = (svg, file, w = 700) => { if (Resvg) fs.writeFileSync(out + file, new Resvg(svg, { fitTo: { mode: 'width', value: w }, background: 'white' }).render().asPng()); };

let bad = 0;
const fail = m => { console.log('FAIL', m); bad++; };
const rings = d => flatten(parsePath(d), 0.1).filter(r => r.length > 2);
const slotSizes = d => rings(d).map(r => { const b = bboxOf([`M${r.map(p => p.join(' ')).join('L')}Z`]); return [Math.min(b.w, b.h), Math.max(b.w, b.h)]; });

// even-odd raster of the cut lines at px per mm
function raster(ds, px) {
  const rs = ds.flatMap(rings), b = bboxOf(ds), W = Math.ceil(b.w * px) + 4, H = Math.ceil(b.h * px) + 4;
  const edges = [];
  for (const r of rs) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; edges.push([(p[0] - b.x0) * px + 2, (p[1] - b.y0) * px + 2, (q[0] - b.x0) * px + 2, (q[1] - b.y0) * px + 2]); }
  const m = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const sy = y + 0.5, xs = [];
    for (const [x0, y0, x1, y1] of edges) if ((y0 <= sy) !== (y1 <= sy)) xs.push(x0 + (sy - y0) * (x1 - x0) / (y1 - y0));
    xs.sort((a, c) => a - c);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.max(0, Math.ceil(xs[k] - 0.5)); x <= Math.min(W - 1, Math.ceil(xs[k + 1] - 0.5) - 1); x++) m[y * W + x] = 1;
  }
  return { m, W, H };
}
// connected parts of a mask (4-neighbours); parts under minPx pixels are raster noise and not counted
function components(m, W, H, minPx = 1) {
  const lab = new Int32Array(W * H).fill(-1), q = new Int32Array(W * H); let n = 0, big = 0;
  for (let i = 0; i < W * H; i++) {
    if (!m[i] || lab[i] >= 0) continue;
    let h = 0, t = 0; q[t++] = i; lab[i] = n;
    while (h < t) { const p = q[h++], x = p % W; for (const k of [p - 1, p + 1, p - W, p + W]) { if (k < 0 || k >= W * H || (k === p - 1 && x === 0) || (k === p + 1 && x === W - 1)) continue; if (m[k] && lab[k] < 0) { lab[k] = n; q[t++] = k; } } }
    n++; if (t >= minPx) big++;
  }
  return minPx > 1 ? big : n;
}
// pieces in the cut (specks under 0.2 mm² are raster noise), and pieces left after shaving rMM off every edge (a join thinner than 2 rMM splits it)
function pieces(ds, rMM = 0.95, px = 5) {
  const { m, W, H } = raster(ds, px);
  const n = components(m, W, H, 5);
  const dist = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) dist[i] = m[i] ? 1e9 : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (!dist[i]) continue; let d = dist[i]; if (x) d = Math.min(d, dist[i - 1] + 1); if (y) d = Math.min(d, dist[i - W] + 1); if (x && y) d = Math.min(d, dist[i - W - 1] + 1.414); if (y && x < W - 1) d = Math.min(d, dist[i - W + 1] + 1.414); dist[i] = d; }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; if (!dist[i]) continue; let d = dist[i]; if (x < W - 1) d = Math.min(d, dist[i + 1] + 1); if (y < H - 1) d = Math.min(d, dist[i + W] + 1); if (x < W - 1 && y < H - 1) d = Math.min(d, dist[i + W + 1] + 1.414); if (y < H - 1 && x) d = Math.min(d, dist[i + W - 1] + 1.414); dist[i] = d; }
  const e = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) e[i] = dist[i] > rMM * px ? 1 : 0;
  return { n, thin: components(e, W, H, px * px) }; // a core under 1 mm² is a hairline tail tip, not a part
}

const t = 3, kerf = 0.1;
const view = (res, file, w) => {
  let x = 0; const g = [];
  for (const p of res.pieces) { g.push(`<g transform="translate(${x} 0)"><path d="${p.cut.join('')}" fill="#d9b48a" fill-rule="evenodd" stroke="#7a4a1a" stroke-width="0.3"/><path d="${p.eng || ''}" fill="#3a2410"/></g>`); x += p.w + 8; }
  const Hh = Math.max(...res.pieces.map(p => p.h));
  png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${x + 4} ${Hh + 8}">${g.join('')}</svg>`, file, w);
};
async function check(tag, o, file) {
  const raw = await weddingParts({ t, kerf, ...o }, ctx);
  if (!raw.parts.length || !raw.parts[0].main) fail(`${tag} decorated piece is not first`);
  const res = finishProject({ kind: 'project', ...raw }, { bed: { w: 400, h: 400 } });
  if (res.sheets.length !== 1 && (o.W || 200) < 300) fail(`${tag} needs ${res.sheets.length} sheets`);
  if (res.sheets.length > 1) console.log(`  (${tag}: ${res.sheets.length} sheets)`);
  for (const p of res.pieces) {
    for (const d of p.cut) if (!/^M/.test(d) || /NaN|Infinity/.test(d)) fail(`${tag} ${p.name} bad path`);
    if (p.w > 394 || p.h > 394) fail(`${tag} ${p.name} is ${p.w.toFixed(0)} x ${p.h.toFixed(0)} mm, too big for the bed`);
  }
  const main = res.pieces[0];
  const { n, thin } = pieces(main.cut);
  if (n !== 1) fail(`${tag} falls into ${n} pieces`);
  if (thin !== 1) fail(`${tag} has a join under 2 mm (${thin} parts after shaving 0.95 mm)`);
  const base = raw.parts.find(p => p.name === 'base');
  if ((o.use === 'stand') !== !!base) fail(`${tag} base ${base ? 'not wanted' : 'missing'}`);
  if (base) {
    const slots = base.cut.slice(1).flatMap(slotSizes);
    if (!slots.length || slots.length !== base.slots.count) fail(`${tag} base has ${slots.length} slots`);
    for (const [w, l] of slots) { if (Math.abs(w - t) > 0.02) fail(`${tag} slot drawn ${w.toFixed(3)} mm wide, wants ${t} (cuts to ${t + kerf})`); if (Math.abs(l - base.slots.len) > 0.05) fail(`${tag} slot ${l.toFixed(2)} long, wants ${base.slots.len}`); }
    const bp = res.pieces.find(p => p.name === 'base');
    if (bp && pieces(bp.cut).n !== 1) fail(`${tag} base is not one piece`);
  }
  if (o.use === 'hang' && !raw.parts[0].hang) fail(`${tag} no hanging point`);
  if (file) view(res, file, 1000);
  return { raw, res, n, thin };
}

for (const style of Object.keys(WED_STYLES)) for (const use of Object.keys(WED_USES)) {
  const tag = `${style}/${use}`;
  const { raw } = await check(tag, { style, use }, `${style}-${use}.png`);
  const eng = raw.parts[0].eng;
  if (style !== 'stem' && !eng.length) fail(`${tag} nothing engraved`);
  console.log(`  ${tag}: ${raw.parts.map(p => p.name).join(', ')} · ${raw.sizeText}${raw.notes.some(n => /bridge/.test(n)) ? ' · ' + raw.notes.find(n => /bridge/.test(n)) : ''}`);
}
// other words, fonts and sizes still give one piece
const extra = [
  ['swirl arabic names', { style: 'swirl', name1: 'سليم', name2: 'ماريا', W: 160 }],
  ['hearts years', { style: 'hearts', line: '2 years together', font: 'greatvibes' }],
  ['lift other date', { style: 'lift', use: 'cake', name1: 'Anna', name2: 'Joseph', date: 'July 22, 2023' }],
  ['ramadan kareem', { style: 'ramadan', line: 'رمضان كريم', fontAr: 'amiri' }],
  ['ramadan english', { style: 'ramadan', line: 'Ramadan Kareem', W: 150 }],
  ['lantern eid', { style: 'lantern', use: 'hang', line: 'Eid Mubarak' }],
  ['swirl small', { style: 'swirl', W: 110, name1: 'Lilian', name2: 'Brigitte' }],
  ['leafy wide', { style: 'leafy', W: 300, font: 'dancing' }],
  ['rose small', { style: 'rose', W: 90 }],
];
for (const [tag, o] of extra) { await check(tag, { use: 'stand', ...o }, tag.replace(/\s+/g, '-') + '.png'); console.log(`  ${tag}: ok`); }

// motifs: each a non-empty drawing in the 100 box
for (const [k, m] of Object.entries(WED_MOTIFS)) {
  const b = bboxOf(m.d);
  if (!m.d.length || !b || b.x0 < -0.5 || b.y0 < -0.5 || b.x1 > 100.5 || b.y1 > 100.5) fail(`motif ${k} not in the 100 box`);
  if (m.group !== 'occasions3') fail(`motif ${k} group`);
}
if (Resvg) {
  const keys = Object.keys(WED_MOTIFS), rows = Math.ceil(keys.length / 5);
  const cells = keys.map((k, i) => `<g transform="translate(${(i % 5) * 110} ${Math.floor(i / 5) * 110})"><path d="${WED_MOTIFS[k].d.join('')}" fill="#333" fill-rule="nonzero"/></g>`).join('');
  png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-5 -5 555 ${rows * 110 + 5}">${cells}</svg>`, 'motifs.png', 1100);
}
console.log(bad ? `weddings: ${bad} problems` : 'weddings: all good');
process.exit(bad ? 1 : 0);
