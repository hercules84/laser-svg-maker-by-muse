// "I am ..." word crosses: every layout, reference style, end style and side builds, at small and tall heights
// (tall ones split into parts with a puzzle tab and splice plates); each cross part and each raised piece is one
// piece with no join thinner than about 1.9 mm (letter middles that fall out of a stencil reference are allowed);
// a split cross has as many parts as needed and the parts stack back to the full height; every cut path is closed;
// Arabic and Sureth lines shape and go to the left; every sheet fits the 400 x 400 bed.
// Preview pictures go to /tmp/wordcross-preview/.
import fs from 'fs';
import { initText, bboxOf } from '../public/core/text.js';
import { wordcrossParts, WORDCROSS_LAYOUTS, WORDCROSS_REFS, WORDCROSS_ENDS, WORDCROSS_LINES } from '../public/core/wordcross.js';
import { finishProject } from '../public/core/projects.js';
import { parsePath, flatten } from '../public/core/geom.js';

const here = new URL('.', import.meta.url).pathname;
const out = '/tmp/wordcross-preview/';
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
const closed = d => d.split(/(?=M)/).filter(s => s.trim()).every(s => /Z\s*$/i.test(s.trim()));

const t = 3, kerf = 0.1;
// the finished look: every piece where the view puts it
const look = (raw, res, file) => {
  const lay = raw.view.layout, g = [];
  let W = 0, H = 0;
  for (const l of lay) { const p = res.pieces.find(q => q.name === l.name); if (!p) continue; W = Math.max(W, l.x + p.w); H = Math.max(H, l.y + p.h);
    g.push(`<g transform="translate(${l.x} ${l.y})"><path d="${p.cut.join('')}" fill="${/splice/.test(p.name) ? '#b08860' : '#d9b48a'}" fill-rule="evenodd" stroke="#7a4a1a" stroke-width="0.4"/><path d="${p.eng || ''}" fill="#3a2410"/></g>`); }
  png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -6 ${W + 12} ${H + 12}">${g.join('')}</svg>`, file);
};
async function check(tag, o, file) {
  const raw = await wordcrossParts({ t, kerf, ...o }, ctx);
  if (raw.warnings?.length && !o.allowWarn) fail(`${tag} warns: ${raw.warnings.join(' ')}`);
  if (!raw.parts[0]?.main) fail(`${tag} main piece is not first`);
  const res = finishProject({ kind: 'project', ...raw }, { bed: { w: 400, h: 400 } });
  if (res.warnings.length && !o.allowWarn) fail(`${tag} finish warns: ${res.warnings.join(' ')}`);
  for (const s of res.sheets) if (s.preview.Wmm > 400 || s.preview.Hmm > 400) fail(`${tag} ${s.name} is bigger than the bed`);
  for (const p of res.pieces) {
    for (const d of p.cut) { if (!/^M/.test(d) || /NaN|Infinity/.test(d)) fail(`${tag} ${p.name} bad path`); if (!closed(d)) fail(`${tag} ${p.name} has an open cut path`); }
    if (/NaN|Infinity/.test(p.eng || '')) fail(`${tag} ${p.name} bad engraving`);
    if (p.w > 394 || p.h > 394) fail(`${tag} ${p.name} is ${p.w.toFixed(0)} x ${p.h.toFixed(0)} mm, too big for the bed`);
    const pc = pieces(p.cut, 60, 0.95, p.w * p.h > 60000 ? 4 : 5);
    if (pc.n !== 1) fail(`${tag} ${p.name} falls into ${pc.n} big pieces`);
    else if (pc.thin !== 1) fail(`${tag} ${p.name} has a join thinner than about 1.9 mm (${pc.thin} parts after shaving)`);
  }
  // a tall cross is split, and its parts stack back to the full height
  const H = Math.max(400, Math.min(1000, +o.H || 600));
  const crossParts = res.pieces.filter(p => /^cross/.test(p.name)), splices = res.pieces.filter(p => /^splice/.test(p.name));
  if (H > 385 && crossParts.length < 2) fail(`${tag} is ${H} mm tall but not split`);
  if (H <= 385 && crossParts.length !== 1) fail(`${tag} split though it fits the bed`);
  if (splices.length !== Math.max(0, crossParts.length - 1)) fail(`${tag} has ${splices.length} splice plates for ${crossParts.length} parts`);
  const lay = raw.view.layout, ys = crossParts.map(p => { const l = lay.find(q => q.name === p.name); return [l.y, l.y + p.h]; });
  const span = Math.max(...ys.map(v => v[1])) - Math.min(...ys.map(v => v[0]));
  if (Math.abs(span - H) > 1.5) fail(`${tag} parts stack to ${span.toFixed(1)} mm, not ${H}`);
  if (o.layout === 'raised') { const n = res.pieces.filter(p => /^line-|^heading/.test(p.name)).length, want = (o.lines ?? WORDCROSS_LINES).split('\n').filter(s => s.trim()).length + ((o.heading ?? 'I am') ? 1 : 0); if (n !== want) fail(`${tag} has ${n} raised pieces, want ${want}`); }
  else if ((o.ref || 'engrave') === 'engrave' && !(res.pieces[0].eng?.length > 100) && !crossParts.some(p => p.eng?.length > 100)) fail(`${tag} has no engraved references`);
  if (o.hang !== false && !res.pieces[0].hang) fail(`${tag} has no hanging hole`);
  if (file) look(raw, res, file);
  return raw;
}

for (const layout of Object.keys(WORDCROSS_LAYOUTS)) for (const ref of Object.keys(WORDCROSS_REFS)) {
  await check(`${layout}/${ref}`, { layout, ref, H: 380 }, `${layout}-${ref}.png`);
}
for (const ends of Object.keys(WORDCROSS_ENDS)) await check(`ends ${ends}`, { ends, H: 600, font: ends === 'round' ? 'pacifico' : 'lobster' }, `ends-${ends}.png`);
await check('tall 1000', { H: 1000, bar: 50, span: 50 }, 'tall-1000.png');
await check('tall raised 800', { H: 800, layout: 'raised', ref: 'stencil' }, 'tall-raised.png');
await check('8 lines', { H: 700, lines: WORDCROSS_LINES + '\nLoved | John 3:16\nFree | Galatians 5:1' }, 'eight.png');
await check('thin bar', { H: 450, bar: 25, span: 60 }, 'thin.png');
await check('wide bar', { H: 500, bar: 80, span: 70, ends: 'pointed' }, 'wide.png');
const ar = await check('arabic', { H: 500, heading: 'أنا', lines: 'قوي | فيلبي ٤:١٣\nقادر | مرقس ١٠:٢٧\nلست وحدي | متى ٢٨:٢٠', font: 'naskh' }, 'arabic.png');
if (!ar.notes.some(n => /left/.test(n))) fail('arabic lines are not on the left');
await check('sureth', { H: 450, heading: 'ܐܢܐ', lines: 'ܐܢܐ | 4:13', font: 'syrE', ref: 'engrave' }, 'sureth.png');
await check('left side', { H: 380, side: 'left', hang: false }, null);
await check('no heading', { H: 380, heading: '' }, null);
const many = await check('nine lines', { H: 600, allowWarn: true, lines: WORDCROSS_LINES + '\nA | B\nC | D\nE | F' }, null);
if (!many.warnings.length) fail('more than 8 lines gives no warning');
console.log(bad ? `${bad} problem(s)` : 'wordcross: all good');
process.exit(bad ? 1 : 0);
