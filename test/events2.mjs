// Party toppers and occasion signs: every kind x use builds (English and Arabic), the decorated piece comes out in
// one piece with joins about 2 mm wide or more, slots fit the material, everything fits the 400 x 400 bed, and
// preview pictures go to /tmp/events2-preview/ to look at.
import fs from 'fs';
import { initText, bboxOf } from '../public/core/text.js';
import { events2Parts, EV2_KINDS, EV2_TYPE_USES, EV2_THEMES, EV2_MOTIFS } from '../public/core/events2.js';
import { finishProject } from '../public/core/projects.js';
import { parsePath, flatten } from '../public/core/geom.js';

const here = new URL('.', import.meta.url).pathname;
const out = '/tmp/events2-preview/';
fs.mkdirSync(out, { recursive: true });
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
const ctx = { text: async (txt, key) => { const F = await T.font(key); const r = T.shape(F, txt, 50); return { d: r.d, bbox: r.bbox }; } };
let Resvg = null;
try { ({ Resvg } = await import('/tmp/nm/node_modules/@resvg/resvg-js/index.js')); } catch { console.log('(no resvg: previews skipped)'); }
const png = (svg, file, w = 700) => { if (Resvg) fs.writeFileSync(out + file, new Resvg(svg, { fitTo: { mode: 'width', value: w }, background: 'white' }).render().asPng()); };

let bad = 0;
const fail = m => { console.log('FAIL', m); bad++; };
const rings = d => flatten(parsePath(d), 0.1).filter(r => r.length > 2);
const slotSizes = d => rings(d).map(r => { if (r.length <= 5) { const e = r.map((p, i) => Math.hypot(r[(i + 1) % r.length][0] - p[0], r[(i + 1) % r.length][1] - p[1])).filter(v => v > 1e-6).sort((a, c) => a - c); return [e[0], e[e.length - 1]]; } const b = bboxOf([`M${r.map(p => p.join(' ')).join('L')}Z`]); return [Math.min(b.w, b.h), Math.max(b.w, b.h)]; });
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
function pieces(ds, rMM = 0.95, px = 5) {
  const { m, W, H } = raster(ds, px);
  const n = components(m, W, H, 5);
  const dist = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) dist[i] = m[i] ? 1e9 : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (!dist[i]) continue; let d = dist[i]; if (x) d = Math.min(d, dist[i - 1] + 1); if (y) d = Math.min(d, dist[i - W] + 1); if (x && y) d = Math.min(d, dist[i - W - 1] + 1.414); if (y && x < W - 1) d = Math.min(d, dist[i - W + 1] + 1.414); dist[i] = d; }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; if (!dist[i]) continue; let d = dist[i]; if (x < W - 1) d = Math.min(d, dist[i + 1] + 1); if (y < H - 1) d = Math.min(d, dist[i + W] + 1); if (x < W - 1 && y < H - 1) d = Math.min(d, dist[i + W + 1] + 1.414); if (y < H - 1 && x) d = Math.min(d, dist[i + W - 1] + 1.414); dist[i] = d; }
  const e = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) e[i] = dist[i] > rMM * px ? 1 : 0;
  return { n, thin: components(e, W, H, px * px) };
}

const t = 3, kerf = 0.1;
const view = (res, file, w) => {
  let x = 0, y = 0, rowH = 0; const g = [], maxW = 600;
  for (const p of res.pieces) {
    if (x > 0 && x + p.w > maxW) { x = 0; y += rowH + 8; rowH = 0; }
    g.push(`<g transform="translate(${x} ${y})"><path d="${p.cut.join('')}" fill="#d9b48a" fill-rule="evenodd" stroke="#7a4a1a" stroke-width="0.3"/><path d="${p.eng || ''}" fill="#3a2410"/></g>`);
    x += p.w + 8; rowH = Math.max(rowH, p.h);
  }
  const Wt = Math.max(...res.pieces.map(p => p.w), Math.min(maxW, res.pieces.reduce((s, p) => s + p.w + 8, 0)));
  png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${Wt + 8} ${y + rowH + 8}">${g.join('')}</svg>`, file, w);
};
const OFFSHOOT = new Set(['box', 'clock', 'plate', 'house', 'countdown']); // single plates or boxes: one piece by construction, checked anyway
async function check(tag, o, file) {
  const raw = await events2Parts({ t, kerf, ...o }, ctx);
  if (!raw.parts.length || !raw.parts[0].main) fail(`${tag} decorated piece is not first`);
  const res = finishProject({ kind: 'project', ...raw }, { bed: { w: 400, h: 400 } });
  if (res.sheets.length > 1) fail(`${tag} needs ${res.sheets.length} sheets`);
  for (const p of res.pieces) {
    for (const d of p.cut) if (!/^M/.test(d) || /NaN|Infinity/.test(d)) fail(`${tag} ${p.name} bad path`);
    if (/NaN|Infinity/.test(p.eng || '')) fail(`${tag} ${p.name} bad engraving`);
    if (p.w > 394 || p.h > 394) fail(`${tag} ${p.name} is ${p.w.toFixed(0)} x ${p.h.toFixed(0)} mm, too big for the bed`);
  }
  const K = EV2_KINDS[o.kind];
  const mains = K.type === 'picks' ? res.pieces : [res.pieces[0]];
  for (const m of mains) {
    const { n, thin } = pieces(m.cut);
    if (n !== 1) fail(`${tag} ${m.name} falls into ${n} pieces`);
    else if (thin !== 1) fail(`${tag} ${m.name} has a join thinner than about 2 mm (${thin} parts after shaving)`);
  }
  const base = raw.parts.find(p => p.slots);
  if (base) {
    // drawn at t wide (the beam widens it to t + kerf)
    const sl = base.cut.flatMap(slotSizes).filter(([a, b]) => Math.abs(a - t) < 0.03 && Math.abs(b - base.slots.len) < 0.06);
    if (sl.length !== base.slots.count) fail(`${tag} ${base.name}: ${sl.length} slots of ${t} x ${base.slots.len}, expected ${base.slots.count}`);
  }
  if (raw.parts.some(p => p.eng?.length === 0) && ['plate', 'clock', 'house'].includes(K.type) && !raw.parts[0].eng.length) fail(`${tag} has no engraving`);
  if (file) view(res, file);
  return raw;
}

for (const [kind, K] of Object.entries(EV2_KINDS)) {
  for (const use of EV2_TYPE_USES[K.type]) {
    if (K.type === 'picks') continue;
    await check(`${kind}/${use}`, { kind, use }, use === EV2_TYPE_USES[K.type][0] ? `${kind}.png` : `${kind}-${use}.png`);
  }
}
for (const theme of Object.keys(EV2_THEMES)) await check(`cupcakes/${theme}`, { kind: 'cupcakes', theme, list: theme.startsWith('n') || theme.startsWith('i') ? 'Maria\nAdam Andraws\nLina\nسارة' : '' }, `cupcakes-${theme}.png`);
// Arabic
await check('birthday arabic', { kind: 'birthday', line1: 'عيد ميلاد سعيد', name: 'سارة' }, 'birthday-ar.png');
await check('eid english', { kind: 'eid', line1: 'Eid Mubarak', name: 'Andraws family' }, 'eid-en.png');
await check('number 50', { kind: 'number', number: '50', line1: 'Happy', name: 'Birthday Dad' }, 'number-50.png');
await check('ramadan 29', { kind: 'ramadancount', number: '29' }, 'ramadan-29.png');
await check('doorsign arabic', { kind: 'doorsign', line1: 'عيادة الأسنان', name: 'د. سليم اندراوس' }, 'doorsign-ar.png');
await check('big topper', { kind: 'anniversary', W: 300 }, null);
await check('small topper', { kind: 'birthday', W: 90 }, 'birthday-small.png');

// the pictures: a contact sheet
const keys = Object.keys(EV2_MOTIFS), cols = 6, g = [];
keys.forEach((k, i) => { const d = EV2_MOTIFS[k].d; if (!d?.length) fail(`motif ${k} is empty`); g.push(`<g transform="translate(${(i % cols) * 110} ${Math.floor(i / cols) * 120})"><rect width="104" height="104" fill="none" stroke="#ccc"/><g transform="translate(2 2)"><path d="${d.join('')}" fill="#333" fill-rule="nonzero"/></g><text x="52" y="116" font-size="8" text-anchor="middle">${k}</text></g>`); });
png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-5 -5 ${cols * 110 + 5} ${Math.ceil(keys.length / cols) * 120 + 10}">${g.join('')}</svg>`, 'motifs.png', 900);

console.log(bad ? `${bad} problem(s)` : 'events2 OK');
process.exit(bad ? 1 : 0);
