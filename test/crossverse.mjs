// Cross with a verse: every preset, cross style, line pattern and hole choice builds as ONE connected piece with no
// join thinner than about 1.9 mm (letter middles that fall out of the cut-through reference are allowed); every
// cut path is closed; Arabic (cross on the right) and Sureth lines shape; a sign over 400 mm warns.
// Preview pictures go to /tmp/crossverse-preview/.
import fs from 'fs';
import { initText, bboxOf } from '../public/core/text.js';
import { crossverseParts, CV_STYLES, CV_PRESETS, CV_PATTERNS } from '../public/core/crossverse.js';
import { finishProject } from '../public/core/projects.js';
import { parsePath, flatten } from '../public/core/geom.js';

const here = new URL('.', import.meta.url).pathname;
const out = '/tmp/crossverse-preview/';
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

const view = (res, file) => {
  const p = res.pieces[0];
  png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${p.w + 8} ${p.h + 8}"><path d="${p.cut.join('')}" fill="#d9b48a" fill-rule="evenodd" stroke="#7a4a1a" stroke-width="0.4"/><path d="${p.eng || ''}" fill="#3a2410"/></svg>`, file, 700);
};
async function check(tag, o, file) {
  const raw = await crossverseParts({ preset: 'joshua', ...o }, ctx);
  if (raw.warnings?.length && !o.allowWarn) fail(`${tag} warns: ${raw.warnings.join(' ')}`);
  const top = raw.parts[0];
  if (!top?.main) { fail(`${tag} main piece is not first`); return raw; }
  const res = finishProject({ kind: 'project', ...raw }, { bed: { w: 400, h: 400 } });
  const p = res.pieces[0];
  for (const d of p.cut) { if (!/^M/.test(d) || /NaN|Infinity/.test(d)) fail(`${tag} bad path`); if (!closed(d)) fail(`${tag} has an open cut path`); }
  if (/NaN|Infinity/.test(p.eng || '')) fail(`${tag} bad engraving`);
  const pc = pieces(p.cut, 60, 0.95, 4);
  if (pc.n !== 1) fail(`${tag} falls into ${pc.n} big pieces`);
  else if (pc.thin !== 1) fail(`${tag} has a join thinner than about 1.9 mm (${pc.thin} parts after shaving)`);
  if (o.holes === 'two' && !p.hang) fail(`${tag} has no hanging hole`);
  if (o.refHow === 'engrave' && !(p.eng && p.eng.length > 50)) fail(`${tag} has no engraved reference`);
  if (file) view(res, file);
  return { raw, p };
}
for (const preset of Object.keys(CV_PRESETS).filter(k => k !== 'own')) await check(preset, { preset, height: 380 }, preset + '.png');
for (const style of Object.keys(CV_STYLES)) for (const holes of ['none', 'two', 'key']) await check(`${style}/${holes}`, { style, holes, height: 360 }, holes === 'two' ? 'style-' + style + '.png' : null);
for (const pattern of Object.keys(CV_PATTERNS)) await check(pattern, { pattern, preset: 'psalm23', height: 320 }, null);
await check('engrave', { refHow: 'engrave', preset: 'john316', height: 300 }, 'engrave.png');
await check('plain plate', { refHow: 'none', preset: 'phil413', height: 300 }, null);
await check('own words', { preset: 'own', verse: 'Bless\nthis\nhome', ref: 'Alqosh 2027', style: 'east' }, 'own.png');
const ar = await check('arabic', { preset: 'own', verse: 'أما أنا\nوبيتي\nفنعبد\nالرب', ref: 'يشوع ٢٤:١٥', style: 'budded' }, 'arabic.png');
if (ar.raw && !ar.raw.notes.some(n => /spelling/.test(n))) fail('arabic gives no spelling note');
await check('arabic left', { preset: 'own', side: 'left', verse: 'أما أنا\nوبيتي', ref: '' }, null);
await check('sureth', { preset: 'own', verse: 'ܐܒܘܢ\nܕܒܫܡܝܐ', ref: '', style: 'east' }, 'sureth.png');
await check('english right', { side: 'right', height: 340 }, 'right.png');
const big = await check('big', { height: 560, allowWarn: true }, null);
if (!big.raw.warnings.length) fail('a 560 mm sign gives no bed warning');
const small = await check('small', { height: 250 }, null);
if (Math.max(small.p.w, small.p.h) < 295) fail('height under 300 is not raised to 300');
console.log(bad ? `${bad} problem(s)` : 'crossverse: all good');
process.exit(bad ? 1 : 0);
