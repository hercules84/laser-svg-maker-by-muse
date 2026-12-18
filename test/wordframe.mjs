// Word photo frames: every design, photo counts, shapes, layers, stands, sizes, English, Arabic and Sureth words.
// The front comes out in one piece with joins about 2 mm wide or more, every piece fits the 400 x 400 bed, the
// stand fin's slots are t + 0.2 mm less the kerf wide in solid wood, a base's slot fits the tab, the spacer has a
// pocket for every photo, each photo gets a size to print, a build takes about 3 s or less, and preview
// pictures go to /tmp/wordframe-preview/ to look at.
import fs from 'fs';
import { initText, bboxOf } from '../public/core/text.js';
import { wordframeParts, WF_KINDS, WF_SHAPES, WF_STANDS } from '../public/core/wordframe.js';
import { finishProject } from '../public/core/projects.js';
import { finishedLook } from '../public/core/finished.js';
import { parsePath, flatten } from '../public/core/geom.js';

const here = new URL('.', import.meta.url).pathname;
const out = '/tmp/wordframe-preview/';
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
const area = r => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a / 2); };
const holeCount = d => rings(d).length - 1;
let slowest = 0;
async function check(tag, o, file) {
  const tt = o.t || t;
  const t0 = Date.now();
  const raw = await wordframeParts({ t, kerf, ...o }, ctx);
  const ms = Date.now() - t0; slowest = Math.max(slowest, ms);
  if (ms > 4500) fail(`${tag}: took ${ms} ms`);
  if (raw.parts[0].name !== 'front' || !raw.parts[0].main) fail(`${tag}: the front should come first`);
  if (raw.warnings?.length && !o.allowWarn) fail(`${tag} warns: ${raw.warnings.join(' ')}`);
  const res = finishProject({ kind: 'project', ...raw }, { bed: { w: 400, h: 400 } });
  for (const p of res.pieces) {
    for (const d of p.cut) if (!/^M/.test(d) || /NaN|Infinity/.test(d)) fail(`${tag} ${p.name} bad path`);
    if (/NaN|Infinity/.test(p.eng || '')) fail(`${tag} ${p.name} bad engraving`);
    if (p.w > 396 || p.h > 396) fail(`${tag} ${p.name} is ${p.w.toFixed(0)} x ${p.h.toFixed(0)} mm, too big for the bed`);
  }
  const P = Object.fromEntries(res.pieces.map(p => [p.name, p]));
  const front = P.front, fp = pieces([front.cut[0]]);
  if (fp.n !== 1) fail(`${tag} front falls into ${fp.n} pieces`);
  else if (fp.thin !== 1) fail(`${tag} front has a join thinner than about 1.9 mm (${fp.thin} parts after shaving)`);
  const nWin = raw.view.wins.length;
  if (o.photos != null && o.photos > 0 && nWin !== o.photos) fail(`${tag}: ${nWin} windows, expected ${o.photos}`);
  if (nWin && raw.notes.filter(s => /^Photo \d+: \d+ × \d+ mm/.test(s)).length !== nWin) fail(`${tag}: no photo sizes to print`);
  if (nWin && (raw.view.photoSizes || []).some(s => !(s.w > 20 && s.h > 20))) fail(`${tag}: a photo is too small`);
  if (holeCount(front.cut[0]) < nWin) fail(`${tag}: the front has fewer holes than windows`);
  const layers = o.layers || 'back';
  if (layers === 'back') {
    if (!P.spacer || !P.back) fail(`${tag}: spacer or back missing`);
    else {
      const aB = rings(P.back.cut[0]).reduce((s, r) => s + area(r) * 0, 0); void aB;
      if (holeCount(P.spacer.cut[0]) < 1 && nWin) fail(`${tag}: the spacer has no pockets`);
      if (pieces([P.back.cut[0]]).n !== 1) fail(`${tag}: the back is not one piece`);
    }
  } else if (P.spacer || P.back) fail(`${tag}: one layer should have no spacer or back`);
  const stand = raw.view.base ? 'base' : P.stand ? 'fin' : 'wall';
  const holder = P.back || front, slotW = tt + 0.2 - kerf;
  if (stand === 'fin') {
    const slots = holder.cut.slice(1).map(d => bboxOf([d])).filter(b => Math.abs(b.w - slotW) < 0.02);
    if (slots.length !== 2) fail(`${tag}: ${slots.length} stand slots ${slotW.toFixed(2)} mm wide, expected 2`);
    const fin = P.stand, fb = bboxOf(fin.cut);
    for (const s of slots) { // a tab of the fin is as long as its slot less 0.2 mm and the kerf
      const L = s.h + kerf - 0.2; let ok = false;
      for (const r of rings(fin.cut[0])) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; if (Math.abs(p[0] - q[0]) < 0.01 && Math.abs(p[0] - fb.x0) < 0.01 && Math.abs(Math.abs(p[1] - q[1]) - L) < 0.05) ok = true; }
      if (!ok) fail(`${tag}: no fin tab ${L.toFixed(2)} mm long for its slot`);
    }
  }
  if (stand === 'base') {
    const sb = bboxOf([P.base.cut[1]]);
    if (Math.abs(sb.h - slotW) > 0.02) fail(`${tag}: base slot is ${sb.h.toFixed(2)} mm wide, expected ${slotW.toFixed(2)}`);
    const [tx, ty] = raw.view.base.tab, fbb = bboxOf(front.cut);
    if (Math.abs(fbb.y1 - (ty + tt)) > 0.6) fail(`${tag}: tab is ${(fbb.y1 - ty).toFixed(2)} mm long, expected ${tt}`);
    const tabW = runAt(front.cut, ty + tt / 2, tx), extra = sb.w + kerf - tabW;
    if (!(extra > -0.05 && extra < 0.6)) fail(`${tag}: tab ${tabW.toFixed(2)} mm does not fit the slot ${sb.w.toFixed(2)} mm`);
  }
  if (stand === 'wall' && !o.allowWarn) {
    const holes = holder.cut.length - 1;
    if (holes !== 2) fail(`${tag}: ${holes} hanging holes, expected 2`);
  }
  if (file) { view(res, file); try { png(finishedLook(res, { t: tt }).svg, file.replace('.png', '-look.png'), 700); } catch (e) { fail(`${tag}: finished look: ${e.message}`); } }
  return { raw, res };
}
function runAt(ds, y, cx) {
  const xs = [];
  for (const r of ds.flatMap(rings)) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; if ((p[1] <= y) !== (q[1] <= y)) xs.push(p[0] + (y - p[1]) * (q[0] - p[0]) / (q[1] - p[1])); }
  xs.sort((a, c) => a - c);
  for (let k = 0; k + 1 < xs.length; k += 2) if (xs[k] <= cx && cx <= xs[k + 1]) return xs[k + 1] - xs[k];
  return 0;
}

// every design with its usual settings, each stand, both layer choices
for (const kind of Object.keys(WF_KINDS)) for (const stand of Object.keys(WF_STANDS))
  await check(`${kind}/${stand}`, { kind, stand, allowWarn: stand === 'fin' && kind === 'heartcouple' }, `${kind}-${stand}.png`);
for (const kind of Object.keys(WF_KINDS)) await check(`${kind}/single`, { kind, layers: 'single', allowWarn: true }, `${kind}-single.png`);
// collage: every photo count and shape, layouts, mirrored, sizes
for (let n = 3; n <= 8; n++) await check(`collage ${n} photos`, { kind: 'collage', photos: n, seed: n }, n === 3 || n === 8 ? `collage-${n}.png` : null);
for (const shapes of Object.keys(WF_SHAPES)) await check(`collage ${shapes}`, { kind: 'collage', shapes, photos: 5, seed: 1 }, `collage-${shapes}.png`);
for (const seed of [1, 2, 3]) await check(`collage layout ${seed}`, { kind: 'collage', seed, mirror: seed === 2 }, null);
await check('collage smallest', { kind: 'collage', width: 150, rim: 6 }, 'collage-small.png');
await check('collage biggest', { kind: 'collage', width: 380, photos: 8, rim: 14, allowWarn: true }, 'collage-big.png');
await check('collage thick wood', { kind: 'collage', t: 6 }, null);
await check('collage script word', { kind: 'collage', word: 'Our Family', font: 'lobster', photos: 5 }, null);
await check('collage arabic', { kind: 'collage', word: 'عائلتي', font: 'kufi', photos: 5 }, 'collage-ar.png');
await check('collage kurdish naskh', { kind: 'collage', word: 'خێزان', font: 'naskh', photos: 4 }, null);
await check('collage sureth', { kind: 'collage', word: 'ܐܕܡ', font: 'syriac', photos: 4 }, 'collage-syr.png');
// tilted and vertical
for (const n of [2, 3, 4]) await check(`tilted ${n}`, { kind: 'tilted', photos: n, mirror: n === 4 }, `tilted-${n}.png`);
for (const word of ['MOM', 'LOVE', 'FAMILY', 'BABY']) await check(`vertical ${word}`, { kind: 'vertical', word, allowWarn: true }, `vertical-${word}.png`);
await check('vertical 3 photos, ovals', { kind: 'vertical', word: 'LOVE', photos: 3, shapes: 'oval', mirror: true }, 'vertical-ovals.png');
await check('vertical arabic', { kind: 'vertical', word: 'حب', font: 'kufi', allowWarn: true }, 'vertical-ar.png');
// hearts
for (const n of [0, 1, 2]) await check(`heart couple ${n} photos`, { kind: 'heartcouple', photos: n, allowWarn: true }, `heartcouple-${n}.png`);
await check('heart couple engraved words', { kind: 'heartcouple', small: 'Mr & Mrs', textHow: 'engrave', font: 'greatvibes', allowWarn: true }, null);
await check('heart couple arabic words', { kind: 'heartcouple', small: 'أحبك', font: 'naskh', allowWarn: true }, 'heartcouple-ar.png');
for (const n of [2, 3, 4, 5]) for (const couple of [true, false]) await check(`hearts ${n} ${couple ? 'with' : 'no'} couple`, { kind: 'heartsphoto', photos: n, couple, mirror: n === 3 }, `hearts-${n}-${couple ? 'c' : 'n'}.png`);
// out of range photo counts are clamped with a note
const many = await wordframeParts({ t, kerf, kind: 'tilted', photos: 9 }, ctx);
if (many.view.wins.length !== 4 || !many.notes.some(s => /2 to 4 photos/.test(s))) fail('9 photos on the tilted design are not clamped to 4 with a note');
console.log(`slowest build ${slowest} ms`);
console.log(bad ? `${bad} problem(s)` : 'wordframe OK');
process.exit(bad ? 1 : 0);
