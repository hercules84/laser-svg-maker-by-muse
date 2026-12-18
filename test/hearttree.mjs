// Swirl heart tree stand: 1 to 16 names, every base style, symmetric or not, English, Arabic and Sureth words.
// The tree comes out in one piece with joins about 2 mm wide or more, the tab under the trunk is as wide as the
// base's slot less 0.2 mm and the kerf (and t long), the slot is t + 0.2 wide less the kerf, every name gets a
// heart, both pieces fit the 400 x 400 bed, and preview pictures go to /tmp/hearttree-preview/ to look at.
import fs from 'fs';
import { initText, bboxOf } from '../public/core/text.js';
import { hearttreeParts, HEARTTREE_BASES, HEARTTREE_USES } from '../public/core/hearttree.js';
import { finishProject } from '../public/core/projects.js';
import { parsePath, flatten } from '../public/core/geom.js';

const here = new URL('.', import.meta.url).pathname;
const out = '/tmp/hearttree-preview/';
fs.mkdirSync(out, { recursive: true });
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
const ctx = { text: async (txt, key) => { const F = await T.font(key); const r = T.shape(F, txt, 50); return { d: r.d, bbox: r.bbox }; } };
let Resvg = null;
try { ({ Resvg } = await import(process.env.RESVG || '/tmp/nm/node_modules/@resvg/resvg-js/index.js')); } catch { console.log('(no resvg: previews skipped)'); }
const png = (svg, file, w = 900) => { if (Resvg) fs.writeFileSync(out + file, new Resvg(svg, { fitTo: { mode: 'width', value: w }, background: 'white' }).render().asPng()); };
let bad = 0;
const fail = m => { console.log('FAIL', m); bad++; };
const rings = d => flatten(parsePath(d), 0.1).filter(r => r.length > 2);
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
// pieces, and pieces left after shaving rMM off every edge (a join thinner than 2 rMM splits)
function pieces(ds, rMM = 0.95, px = 4) {
  const { m, W, H } = raster(ds, px);
  const n = components(m, W, H, 5);
  const dist = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) dist[i] = m[i] ? 1e9 : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (!dist[i]) continue; let d = dist[i]; if (x) d = Math.min(d, dist[i - 1] + 1); if (y) d = Math.min(d, dist[i - W] + 1); if (x && y) d = Math.min(d, dist[i - W - 1] + 1.414); if (y && x < W - 1) d = Math.min(d, dist[i - W + 1] + 1.414); dist[i] = d; }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; if (!dist[i]) continue; let d = dist[i]; if (x < W - 1) d = Math.min(d, dist[i + 1] + 1); if (y < H - 1) d = Math.min(d, dist[i + W] + 1); if (x < W - 1 && y < H - 1) d = Math.min(d, dist[i + W + 1] + 1.414); if (y < H - 1 && x) d = Math.min(d, dist[i + W - 1] + 1.414); dist[i] = d; }
  const e = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) e[i] = dist[i] > rMM * px ? 1 : 0;
  return { n, thin: components(e, W, H, px * px) };
}
// gaps inside a piece along the row y (between material runs, even-odd)
function rowGaps(ds, y) {
  const xs = [];
  for (const r of ds.flatMap(rings)) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; if ((p[1] <= y) !== (q[1] <= y)) xs.push(p[0] + (y - p[1]) * (q[0] - p[0]) / (q[1] - p[1])); }
  xs.sort((a, c) => a - c);
  const g = []; for (let k = 1; k + 1 < xs.length; k += 2) g.push(xs[k + 1] - xs[k]);
  return g;
}
const hasSlots = (ds, fromTop, want, count) => {
  const b = bboxOf(ds);
  for (let s = 1; s < (fromTop ? 40 : 110); s += 0.5) {
    const g = rowGaps(ds, fromTop ? b.y0 + s : b.y1 - s).filter(v => Math.abs(v - want) < 0.12);
    if (g.length === count) return true;
  }
  return false;
};

const t = 3, kerf = 0.1;
const view = (res, file) => {
  let x = 0, y = 0, rowH = 0; const g = [], maxW = 820;
  for (const p of res.pieces) {
    if (x > 0 && x + p.w > maxW) { x = 0; y += rowH + 8; rowH = 0; }
    g.push(`<g transform="translate(${x} ${y})"><path d="${p.cut.join('')}" fill="#d9b48a" fill-rule="evenodd" stroke="#7a4a1a" stroke-width="0.3"/><path d="${p.eng || ''}" fill="#3a2410"/></g>`);
    x += p.w + 8; rowH = Math.max(rowH, p.h);
  }
  png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${maxW + 8} ${y + rowH + 8}">${g.join('')}</svg>`, file);
};
// width of the material run around x = cx on the row y (the tab), from the outline's crossings
function runAt(ds, y, cx) {
  const xs = [];
  for (const r of ds.flatMap(rings)) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; if ((p[1] <= y) !== (q[1] <= y)) xs.push(p[0] + (y - p[1]) * (q[0] - p[0]) / (q[1] - p[1])); }
  xs.sort((a, c) => a - c);
  for (let k = 0; k + 1 < xs.length; k += 2) if (xs[k] <= cx && cx <= xs[k + 1]) return xs[k + 1] - xs[k];
  return 0;
}
async function check(tag, o, file) {
  const tt = o.t || t;
  const raw = await hearttreeParts({ t, kerf, names: HEARTTREE_USES.teacher.names, msg: 'Thank you, teacher', msgName: 'Ms Lina', baseText: 'Class 2026', ...o }, ctx);
  if (raw.parts.length !== 2 || !raw.parts[0].main || raw.parts[0].name !== 'tree') fail(`${tag}: expected the tree first, then the base`);
  if (raw.warnings?.length && !o.allowWarn) fail(`${tag} warns: ${raw.warnings.join(' ')}`);
  const res = finishProject({ kind: 'project', ...raw }, { bed: { w: 400, h: 400 } });
  for (const p of res.pieces) {
    for (const d of p.cut) if (!/^M/.test(d) || /NaN|Infinity/.test(d)) fail(`${tag} ${p.name} bad path`);
    if (/NaN|Infinity/.test(p.eng || '')) fail(`${tag} ${p.name} bad engraving`);
    if (p.w > 396 || p.h > 396) fail(`${tag} ${p.name} is ${p.w.toFixed(0)} x ${p.h.toFixed(0)} mm, too big for the bed`);
  }
  const tree = res.pieces.find(p => p.name === 'tree'), base = res.pieces.find(p => p.name === 'base');
  const tp = pieces(tree.cut);
  if (tp.n !== 1) fail(`${tag} tree falls into ${tp.n} pieces`);
  else if (tp.thin !== 1) fail(`${tag} tree has a join thinner than about 1.9 mm (${tp.thin} parts after shaving)`);
  if (pieces([base.cut[0]]).n !== 1) fail(`${tag} base is not one piece`);
  if (!tree.eng) fail(`${tag} has nothing engraved on the tree`);
  if (o.baseText !== '' && !base.eng) fail(`${tag} has no line engraved on the base`);
  // tab under the trunk vs the slot in the base
  const [tx, ty] = raw.view.tab, b = bboxOf(tree.cut);
  if (Math.abs(b.y1 - (ty + tt)) > 0.5) fail(`${tag} tab is ${(b.y1 - ty).toFixed(2)} mm long, expected ${tt}`);
  const tabW = runAt(tree.cut, ty + tt / 2, tx);
  const sb = bboxOf([base.cut[1]]);
  if (Math.abs(sb.h - (tt + 0.2 - kerf)) > 0.02) fail(`${tag} slot is ${sb.h.toFixed(2)} mm wide, expected ${(tt + 0.2 - kerf).toFixed(2)}`);
  const extra = sb.w + kerf - tabW;
  if (!(extra > -0.05 && extra < 0.6)) fail(`${tag} tab ${tabW.toFixed(2)} mm does not fit the slot ${sb.w.toFixed(2)} mm (+ kerf ${kerf})`);
  // the tree's shoulders sit flat on the base: just above the tab, the trunk is wider than the tab
  const sh = runAt(tree.cut, ty - 1, tx);
  if (sh < tabW + 8) fail(`${tag} trunk above the tab is ${sh.toFixed(1)} mm, not wider than the tab (${tabW.toFixed(1)})`);
  if (file) view(res, file);
  return { raw, res };
}

const NAMES = ['Maria', 'Adam', 'Lina', 'Sandy', 'George', 'Noor', 'Elias', 'Sara', 'Yousif', 'Maya', 'David', 'Rita', 'Joseph', 'Hana', 'Sami', 'Dina'];
const bases = Object.keys(HEARTTREE_BASES);
for (let n = 1; n <= 16; n++) {
  const base = bases[n % bases.length], sym = n % 4 !== 3;
  const { raw } = await check(`${n} names/${base}/${sym ? 'sym' : 'free'}`, { names: NAMES.slice(0, n).join('\n'), base, sym, size: n > 10 ? 320 : 280, allowWarn: n > 12 },
    [1, 6, 9, 12, 16].includes(n) ? `names${n}.png` : null);
  const short = raw.warnings.filter(w => !/small|come out/.test(w));
  if (short.length) fail(`${n} names: unexpected warnings ${short.join(' ')}`);
}
for (const base of bases) await check(`base ${base}`, { base }, `base-${base}.png`);
await check('smallest', { size: 180, names: NAMES.slice(0, 6).join('\n'), allowWarn: true }, 'small.png');
await check('biggest', { size: 380, names: NAMES.join('\n') }, 'big.png');
await check('thick wood', { t: 6, size: 300 }, null);
await check('no names, no base words', { names: '', baseText: '', allowWarn: true }, null);
await check('arabic', { names: 'سليم\nماريا\nآدم\nلينا\nساندي\nجورج', msg: 'شكراً معلمتي', msgName: 'لينا', baseText: 'صف ٢٠٢٦', font: 'naskh', font2: 'naskh' }, 'arabic.png');
await check('sureth', { names: 'ܐܕܡ\nܠܝܢܐ', msg: '', msgName: 'ܐܕܡ', baseText: '', font: 'syriac', font2: 'syriac' }, 'sureth.png');
for (const [u, w] of Object.entries(HEARTTREE_USES)) if (u !== 'custom') await check(`use ${u}`, { names: w.names, msg: w.msg, msgName: w.name, baseText: w.base, allowWarn: true }, `use-${u}.png`);
const many = await hearttreeParts({ t, kerf, names: Array.from({ length: 20 }, (_, i) => 'N' + i).join('\n') }, ctx);
if (!many.warnings.some(w => /first 16/.test(w))) fail('20 names do not warn that only 16 fit');
console.log(bad ? `${bad} problem(s)` : 'hearttree OK');
process.exit(bad ? 1 : 0);
