// Prayer and text crosses: every style builds for every preset (English and Arabic) at small and tall heights. Each
// cross part is one piece with no join thinner than about 1.9 mm, a cross taller than the bed is split into parts
// that fit the 400 x 400 bed with splice plates, every cut path is closed, and the build stays quick.
// Preview pictures go to /tmp/textcross-preview/.
import fs from 'fs';
import { initText, bboxOf } from '../public/core/text.js';
import { textcrossParts, TEXTCROSS_PRESETS, TEXTCROSS_EDGES } from '../public/core/textcross.js';
import { finishProject } from '../public/core/projects.js';
import { parsePath, flatten } from '../public/core/geom.js';

const here = new URL('.', import.meta.url).pathname;
const out = '/tmp/textcross-preview/';
fs.mkdirSync(out, { recursive: true });
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
const ctx = { text: async (txt, key) => { const F = await T.font(key); const r = T.shape(F, txt, 50); return { d: r.d, bbox: r.bbox }; } };
let Resvg = null;
try { ({ Resvg } = await import(process.env.RESVG || '/tmp/nm/node_modules/@resvg/resvg-js/index.js')); } catch { console.log('(no resvg: previews skipped)'); }
const png = (svg, file, w = 900) => { if (Resvg) fs.writeFileSync(out + file, new Resvg(svg, { fitTo: { mode: 'width', value: w }, background: 'white' }).render().asPng()); };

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
function where(pc) {
  const { W, H, dist } = pc, px = 5, e = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) e[i] = dist[i] > 0.95 * px ? 1 : 0;
  const lab = new Int32Array(W * H).fill(-1), q = new Int32Array(W * H); const comps = [];
  for (let i = 0; i < W * H; i++) { if (!e[i] || lab[i] >= 0) continue; let h = 0, t = 0, x0 = 1e9, y0 = 1e9; q[t++] = i; lab[i] = 1;
    while (h < t) { const p = q[h++], x = p % W; x0 = Math.min(x0, x); y0 = Math.min(y0, (p / W) | 0); for (const k of [p - 1, p + 1, p - W, p + W]) { if (k < 0 || k >= W * H) continue; if (e[k] && lab[k] < 0) { lab[k] = 1; q[t++] = k; } } }
    comps.push([t, (x0 / px).toFixed(0), (y0 / px).toFixed(0)]); }
  comps.sort((a, b) => b[0] - a[0]); console.log('  parts after shaving (px, x mm, y mm):', comps.filter(c => c[0] > 12).slice(0, 8).map(c => c.join('@')).join(' '));
}
const closed = d => d.split(/(?=M)/).filter(s => s.trim()).every(s => /Z\s*$/i.test(s.trim()));

const t = 3, kerf = 0.1;
const look = (raw, res, file) => {
  const lay = raw.view.layout, g = [];
  let W = 0, H = 0;
  for (const l of lay) { const p = res.pieces.find(q => q.name === l.name); if (!p) continue; W = Math.max(W, l.x + p.w); H = Math.max(H, l.y + p.h);
    g.push(`<g transform="translate(${l.x} ${l.y})"><path d="${p.cut.join('')}" fill="${/splice/.test(p.name) ? '#b08860' : '#d9b48a'}" fill-rule="evenodd" stroke="#7a4a1a" stroke-width="0.3"/><path d="${p.eng || ''}" fill="#3a2410"/></g>`); }
  png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -6 ${W + 12} ${H + 12}">${g.join('')}</svg>`, file);
};
let slowest = 0;
async function check(tag, o, file) {
  const t0 = Date.now();
  const raw = await textcrossParts({ t, kerf, ...o }, ctx);
  const ms = Date.now() - t0; slowest = Math.max(slowest, ms);
  console.log(tag, ms + ' ms', raw.sizeText, raw.warnings.length ? '| WARN ' + raw.warnings.join(' ') : '');
  if (raw.warnings?.length && !o.allowWarn) fail(`${tag} warns: ${raw.warnings.join(' ')}`);
  if (!raw.parts[0]?.main) fail(`${tag} main piece is not first`);
  const res = finishProject({ kind: 'project', ...raw }, { bed: { w: 400, h: 400 } });
  for (const s of res.sheets) if (s.preview.Wmm > 400 || s.preview.Hmm > 400) fail(`${tag} ${s.name} is bigger than the bed`);
  for (const p of res.pieces) {
    for (const d of p.cut) { if (!/^M/.test(d) || /NaN|Infinity/.test(d)) fail(`${tag} ${p.name} bad path`); if (!closed(d)) fail(`${tag} ${p.name} has an open cut path`); }
    if (/NaN|Infinity/.test(p.eng || '')) fail(`${tag} ${p.name} bad engraving`);
    if (p.w > 396 || p.h > 396) fail(`${tag} ${p.name} is ${p.w.toFixed(0)} x ${p.h.toFixed(0)} mm, too big for the bed`);
    if (/^(cross|panel)/.test(p.name)) {
      const pc = pieces(p.cut, 30);
      if (pc.n !== 1) fail(`${tag} ${p.name} falls into ${pc.n} pieces`);
      else if (pc.thin !== 1) { fail(`${tag} ${p.name} has a join thinner than about 1.9 mm (${pc.thin} parts after shaving)`); if (process.env.WHERE) where(pc); }
    }
  }
  const crossParts = res.pieces.filter(p => /^cross/.test(p.name)), splices = res.pieces.filter(p => /^splice/.test(p.name));
  if (o.style !== 'round' && (o.H || 400) > 400 && crossParts.length < 2) fail(`${tag} is ${o.H} mm tall but not split`);
  if (splices.length !== Math.max(0, crossParts.length - 1)) fail(`${tag} has ${splices.length} splice plates for ${crossParts.length} parts`);
  if (o.how === 'engrave' && !crossParts[0].eng) fail(`${tag} engraves nothing`);
  if (ms > 9000) fail(`${tag} took ${ms} ms`);
  if (file) look(raw, res, file);
  return { raw, res };
}
const only = process.argv[2] || '';
const cases = [
  ['block lords 600', { style: 'block', preset: 'lords', H: 600, font: 'anton' }, 'block-lords-600.png'],
  ['block lords 400', { style: 'block', preset: 'lords', H: 390, font: 'anton' }, 'block-lords-390.png'],
  ['block hail 300', { style: 'block', preset: 'hail', H: 300, font: 'bebas' }, 'block-hail-300.png'],
  ['block psalm 450', { style: 'block', preset: 'psalm23', H: 450, font: 'anton' }, 'block-psalm-450.png'],
  ['block arabic 500', { style: 'block', preset: 'lordsAr', H: 500, font: 'lalezar' }, 'block-ar-500.png'],
  ['block small 200', { style: 'block', preset: 'hail', H: 200, font: 'anton', allowWarn: true }, 'block-200.png'],
  ['block marked', { style: 'block', preset: 'own', text: '*FAITH* hope and love abide, these three; but the greatest of these is *LOVE*', big: '', H: 300, font: 'anton', allowWarn: true }, 'block-marked.png'],
  ['round lords 300', { style: 'round', preset: 'lords', H: 300 }, 'round-lords-300.png'],
  ['round hail bebas', { style: 'round', preset: 'hail', H: 300, font: 'bebas', edge: 'both' }, 'round-hail.png'],
  ['round psalm both', { style: 'round', preset: 'psalm23', H: 340, font: 'anton', edge: 'both' }, 'round-psalm.png'],
  ['round arabic', { style: 'round', preset: 'lordsAr', H: 340, edge: 'both' }, 'round-ar.png'],
  ['round big 600', { style: 'round', preset: 'lords', H: 600 }, null],
  ['cal lords cut 400', { style: 'calligraphy', preset: 'lords', H: 390, how: 'cut', font: 'dancing' }, 'cal-lords-cut.png'],
  ['cal lords cut 600', { style: 'calligraphy', preset: 'lords', H: 600, how: 'cut', font: 'dancing' }, 'cal-lords-600.png'],
  ['cal hail engrave', { style: 'calligraphy', preset: 'hail', H: 350, how: 'engrave', font: 'greatvibes' }, 'cal-hail-eng.png'],
  ['cal psalm cut lobster', { style: 'calligraphy', preset: 'psalm23', H: 380, how: 'cut', font: 'lobster' }, 'cal-psalm-cut.png'],
  ['cal arabic engrave', { style: 'calligraphy', preset: 'lordsAr', H: 450, how: 'engrave', font: 'ruqaa' }, 'cal-ar-eng.png'],
  ['cal arabic cut', { style: 'calligraphy', preset: 'lordsAr', H: 380, how: 'cut', font: 'amiri' }, 'cal-ar-cut.png'],
];
for (const [tag, o, file] of cases) if (!only || tag.includes(only)) await check(tag, o, file);
console.log('slowest', slowest, 'ms');
console.log(bad ? `${bad} problem(s)` : 'textcross OK');
process.exit(bad ? 1 : 0);
