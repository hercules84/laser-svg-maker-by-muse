// Kids' name rulers: every theme at every length, one and two layers, builds; the mm ticks are exactly 1 mm apart
// (L + 1 of them, cm ticks longest) and sit on the wood; every cut path is closed; the outline is one piece with
// no join thinner than about 2 mm (letter middles that fall out of a cut-through name are allowed); the hanging
// hole has 2 mm of wood round it; Arabic and Sureth names shape; pieces fit the 400 x 400 bed.
// Preview pictures go to /tmp/ruler-preview/.
import fs from 'fs';
import { initText, bboxOf } from '../public/core/text.js';
import { rulerParts, RULER_THEMES, RULER_LENGTHS, RULER_TICKS } from '../public/core/rulers.js';
import { finishProject } from '../public/core/projects.js';
import { parsePath, flatten } from '../public/core/geom.js';

const here = new URL('.', import.meta.url).pathname;
const out = '/tmp/ruler-preview/';
fs.mkdirSync(out, { recursive: true });
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
const ctx = { text: async (txt, key) => { const F = await T.font(key); const r = T.shape(F, txt, 50); return { d: r.d, bbox: r.bbox }; } };
let Resvg = null;
try { ({ Resvg } = await import(process.env.RESVG || '/tmp/nm/node_modules/@resvg/resvg-js/index.js')); } catch { console.log('(no resvg: previews skipped)'); }
const png = (svg, file, w = 1100) => { if (Resvg) fs.writeFileSync(out + file, new Resvg(svg, { fitTo: { mode: 'width', value: w }, background: 'white' }).render().asPng()); };

let bad = 0;
const fail = m => { console.log('FAIL', m); bad++; };
const rings = d => flatten(parsePath(d), 0.05).filter(r => r.length > 2);
function raster(ds, px, b = bboxOf(ds)) {
  const rs = ds.flatMap(rings), W = Math.ceil(b.w * px) + 4, H = Math.ceil(b.h * px) + 4;
  const edges = [];
  for (const r of rs) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; edges.push([(p[0] - b.x0) * px + 2, (p[1] - b.y0) * px + 2, (q[0] - b.x0) * px + 2, (q[1] - b.y0) * px + 2]); }
  const m = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const sy = y + 0.5, xs = [];
    for (const [x0, y0, x1, y1] of edges) if ((y0 <= sy) !== (y1 <= sy)) xs.push(x0 + (sy - y0) * (x1 - x0) / (y1 - y0));
    xs.sort((a, c) => a - c);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.max(0, Math.ceil(xs[k] - 0.5)); x <= Math.min(W - 1, Math.ceil(xs[k + 1] - 0.5) - 1); x++) m[y * W + x] = 1;
  }
  return { m, W, H, b, px };
}
function components(m, W, H, minPx = 1) {
  const lab = new Int32Array(W * H).fill(-1), q = new Int32Array(W * H); let big = 0;
  for (let i = 0; i < W * H; i++) {
    if (!m[i] || lab[i] >= 0) continue;
    let h = 0, t = 0; q[t++] = i; lab[i] = 1;
    while (h < t) { const p = q[h++], x = p % W; for (const k of [p - 1, p + 1, p - W, p + W]) { if (k < 0 || k >= W * H || (k === p - 1 && x === 0) || (k === p + 1 && x === W - 1)) continue; if (m[k] && lab[k] < 0) { lab[k] = 1; q[t++] = k; } } }
    if (t >= minPx) big++;
  }
  return big;
}
// pieces bigger than minMM2, and the same after shaving rMM off every edge (a join thinner than 2 rMM splits)
function pieces(ds, minMM2 = 60, rMM = 0.95, px = 5) {
  const { m, W, H } = raster(ds, px);
  const n = components(m, W, H, minMM2 * px * px);
  const dist = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) dist[i] = m[i] ? 1e9 : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (!dist[i]) continue; let d = dist[i]; if (x) d = Math.min(d, dist[i - 1] + 1); if (y) d = Math.min(d, dist[i - W] + 1); if (x && y) d = Math.min(d, dist[i - W - 1] + 1.414); if (y && x < W - 1) d = Math.min(d, dist[i - W + 1] + 1.414); dist[i] = d; }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; if (!dist[i]) continue; let d = dist[i]; if (x < W - 1) d = Math.min(d, dist[i + 1] + 1); if (y < H - 1) d = Math.min(d, dist[i + W] + 1); if (x < W - 1 && y < H - 1) d = Math.min(d, dist[i + W + 1] + 1.414); if (y < H - 1 && x) d = Math.min(d, dist[i + W - 1] + 1.414); dist[i] = d; }
  const e = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) e[i] = dist[i] > rMM * px ? 1 : 0;
  return { n, thin: components(e, W, H, minMM2 * px * px * 0.5), m, W, H, dist };
}
const closed = d => d.split(/(?=M)/).filter(s => s.trim()).every(s => /Z\s*$/i.test(s.trim()));

const t = 3, kerf = 0.1;
const view = (res, file) => {
  let y = 0; const g = [], maxW = Math.max(...res.pieces.map(p => p.w));
  for (const p of res.pieces) { g.push(`<g transform="translate(0 ${y})"><path d="${p.cut.join('')}" fill="#d9b48a" fill-rule="evenodd" stroke="#7a4a1a" stroke-width="0.3"/><path d="${p.eng || ''}" fill="#3a2410"/></g>`); y += p.h + 6; }
  png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${maxW + 8} ${y + 4}">${g.join('')}</svg>`, file);
};
async function check(tag, o, file) {
  const raw = await rulerParts({ t, kerf, name: 'Adam', ...o }, ctx);
  if (raw.warnings?.length && !o.allowWarn) fail(`${tag} warns: ${raw.warnings.join(' ')}`);
  const top = raw.parts[0];
  if (!top?.main) { fail(`${tag} main piece is not first`); return raw; }
  // the ticks: exact, 1 mm apart, L + 1 of them, longest at each cm
  const L = (+o.length || 20) * 10, tk = top.engExact[0].split('M').filter(Boolean).map(s => s.match(/-?[\d.]+/g).map(Number));
  if (tk.length !== L + 1) fail(`${tag} has ${tk.length} ticks, expected ${L + 1}`);
  const xs = tk.map(n => n[0] + RULER_TICKS.w / 2), hs = tk.map(n => n[5] - n[1]);
  for (let i = 1; i < xs.length; i++) if (Math.abs(xs[i] - xs[i - 1] - 1) > 0.002) { fail(`${tag} tick ${i} is ${(xs[i] - xs[i - 1]).toFixed(3)} mm from the last`); break; }
  if (Math.abs(xs[xs.length - 1] - xs[0] - L) > 0.002) fail(`${tag} scale is ${(xs[xs.length - 1] - xs[0]).toFixed(3)} mm long, not ${L}`);
  for (let i = 0; i < hs.length; i++) { const want = i % 10 === 0 ? RULER_TICKS.cm : i % 5 === 0 ? RULER_TICKS.half : RULER_TICKS.mm; if (Math.abs(hs[i] - want) > 0.002) { fail(`${tag} tick ${i} is ${hs[i]} long, want ${want}`); break; } }
  if (Math.abs(top.scale.zero - xs[0]) > 0.002) fail(`${tag} zero tick not where the scale says`);
  const res = finishProject({ kind: 'project', ...raw }, { bed: { w: 400, h: 400 } });
  for (const p of res.pieces) {
    for (const d of p.cut) { if (!/^M/.test(d) || /NaN|Infinity/.test(d)) fail(`${tag} ${p.name} bad path`); if (!closed(d)) fail(`${tag} ${p.name} has an open cut path`); }
    if (/NaN|Infinity/.test(p.eng || '')) fail(`${tag} ${p.name} bad engraving`);
    if (p.w > 394 || p.h > 394) fail(`${tag} ${p.name} is ${p.w.toFixed(0)} x ${p.h.toFixed(0)} mm, too big for the bed`);
  }
  const front = res.pieces.find(p => p.name === (o.layers === 'two' ? 'top' : 'ruler'));
  if (!front) { fail(`${tag} no main piece`); return raw; }
  const pc = pieces(front.cut);
  if (pc.n !== 1) fail(`${tag} main piece falls into ${pc.n} big pieces`);
  else if (pc.thin !== 1) fail(`${tag} main piece has a join thinner than about 1.9 mm (${pc.thin} parts after shaving)`);
  // ticks lie on the wood: the middle of each tick is inside the piece (the main piece was not moved)
  const b = bboxOf(front.cut);
  if (Math.abs(b.x0) > 0.6 || Math.abs(b.y0) > 0.6) fail(`${tag} piece moved by ${b.x0.toFixed(2)}, ${b.y0.toFixed(2)}`);
  const inside = (x, y) => { const X = Math.floor((x - b.x0) * 5 + 2), Y = Math.floor((y - b.y0) * 5 + 2); return pc.m[Y * pc.W + X] === 1; };
  for (const n of tk) if (!inside(n[0] + RULER_TICKS.w / 2, n[1] + 1.5)) { fail(`${tag} a tick at ${n[0].toFixed(1)} is off the wood`); break; }
  // the hanging hole: 2 mm of wood all round (distance field at 5 px/mm, measured at the hole's edge)
  if (!front.hang) fail(`${tag} has no hanging hole`);
  else {
    let minWood = Infinity;
    for (let a = 0; a < 64; a++) {
      const x = front.hang[0] + 2.6 * Math.cos(a / 64 * 2 * Math.PI), y = front.hang[1] + 2.6 * Math.sin(a / 64 * 2 * Math.PI);
      // walk outwards until leaving the wood
      let r = 0.3; while (r < 30 && inside(x + r * Math.cos(a / 64 * 2 * Math.PI), y + r * Math.sin(a / 64 * 2 * Math.PI))) r += 0.1;
      minWood = Math.min(minWood, r);
    }
    if (minWood < 2) fail(`${tag} only ${minWood.toFixed(1)} mm of wood round the hanging hole`);
  }
  if (o.layers === 'two') {
    const back = res.pieces.find(p => p.name === 'back');
    if (!back) fail(`${tag} no backing`);
    else { if (pieces(back.cut).n !== 1) fail(`${tag} backing not one piece`); if (Math.abs(back.w - front.w) > 0.6 || Math.abs(back.h - front.h) > 0.6) fail(`${tag} backing is not the same size as the top`); }
    if (front.cut.length < 3) fail(`${tag} top layer has no name cut through`);
  } else if (!front.eng || front.eng.length < 200) fail(`${tag} has no engraving`);
  if (file) view(res, file);
  return raw;
}

const themes = Object.keys(RULER_THEMES), lens = Object.keys(RULER_LENGTHS);
for (const theme of themes) for (const length of lens) for (const layers of ['one', 'two']) {
  await check(`${theme}/${length}/${layers}`, { theme, length, layers, name: layers === 'two' ? 'Lina' : 'Adam' }, length === '20' ? `${theme}-${layers}.png` : null);
}
await check('no hearts', { theme: 'owl', hearts: false, name: 'Maryam' }, null);
await check('long name', { theme: 'rocket', length: 15, name: 'Christopher Andraws' }, 'long.png');
await check('arabic', { theme: 'flowers', name: 'سليم', layers: 'two', font: 'naskh' }, 'arabic.png');
await check('sureth', { theme: 'butterflies', name: 'ܐܕܡ', font: 'syrE' }, 'sureth.png');
await check('wide', { theme: 'ship', width: 45, length: 30, layers: 'two' }, null);
await check('narrow', { theme: 'planets', width: 28, length: 15 }, null);
const r = await check('no name', { theme: 'round', name: '', allowWarn: true }, null);
if (!r.warnings.length) fail('an empty name gives no warning');
console.log(bad ? `${bad} problem(s)` : 'ruler: all good');
process.exit(bad ? 1 : 0);
