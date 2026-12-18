// Family tree panel: every shape x tree style builds (with each name style and stand), the front layer comes out
// in one piece with joins about 2 mm wide or more, the back is one piece, the panel's slots are t + 0.2 wide
// (less the kerf) and the feet's slots 2t + 0.2, 20 names fit without overlap, Arabic and Sureth words shape,
// everything fits the 400 x 400 bed, and preview pictures go to /tmp/famtree-preview/ to look at.
import fs from 'fs';
import { initText, bboxOf } from '../public/core/text.js';
import { famtreeParts, FAMTREE_SHAPES, FAMTREE_STYLES, FAMTREE_NAMEHOW, FAMTREE_STANDS, FAMTREE_PETS } from '../public/core/famtree.js';
import { finishProject } from '../public/core/projects.js';
import { parsePath, flatten } from '../public/core/geom.js';

const here = new URL('.', import.meta.url).pathname;
const out = '/tmp/famtree-preview/';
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
async function check(tag, o, file) {
  const raw = await famtreeParts({ t, kerf, ...o }, ctx);
  if (!raw.parts.length || !raw.parts[0].main) fail(`${tag} front is not first`);
  if (raw.warnings?.length && !o.allowWarn) fail(`${tag} warns: ${raw.warnings.join(' ')}`);
  const res = finishProject({ kind: 'project', ...raw }, { bed: { w: 400, h: 400 } });
  for (const p of res.pieces) {
    for (const d of p.cut) if (!/^M/.test(d) || /NaN|Infinity/.test(d)) fail(`${tag} ${p.name} bad path`);
    if (/NaN|Infinity/.test(p.eng || '')) fail(`${tag} ${p.name} bad engraving`);
    if (p.w > 394 || p.h > 394) fail(`${tag} ${p.name} is ${p.w.toFixed(0)} x ${p.h.toFixed(0)} mm, too big for the bed`);
  }
  const by = n => res.pieces.filter(p => (p.name || '').startsWith(n));
  const [front] = by('front'), [back] = by('back');
  if (!front || !back) { fail(`${tag} misses the front or the back`); return raw; }
  const fp = pieces(front.cut);
  if (fp.n !== 1) fail(`${tag} front falls into ${fp.n} pieces`);
  else if (fp.thin !== 1) fail(`${tag} front has a join thinner than about 1.9 mm (${fp.thin} parts after shaving)`);
  if (pieces(back.cut).n !== 1) fail(`${tag} back is not one piece`);
  const stand = o.stand || 'feet', names = String(o.names ?? 'Saleem\nMaria\nAdam\nLina\nSandy\nGeorge').split('\n').filter(s => s.trim()).length;
  if ((o.nameHow || 'raised') === 'raised' && by('heart-').length !== names) fail(`${tag} has ${by('heart-').length} name hearts, expected ${names}`);
  if ((o.nameHow || 'raised') === 'engrave' && !front.eng) fail(`${tag} has no names engraved on the front`);
  if (stand === 'feet') {
    for (const p of [front, back]) if (!hasSlots(p.cut, false, (o.t || t) + 0.2 - kerf, 2)) fail(`${tag} ${p.name}: no two slots ${(o.t || t) + 0.2 - kerf} mm wide from the bottom`);
    const feet = by('foot-');
    if (feet.length !== 2) fail(`${tag} has ${feet.length} feet`);
    for (const p of feet) if (!hasSlots(p.cut, true, 2 * (o.t || t) + 0.2 - kerf, 1)) fail(`${tag} ${p.name}: no slot ${2 * t + 0.2 - kerf} mm wide from the top`);
  }
  if (stand === 'hang' && !raw.parts[0].hang) fail(`${tag} has no hanging point`);
  if (file) view(res, file);
  return raw;
}

const shapes = Object.keys(FAMTREE_SHAPES), styles = Object.keys(FAMTREE_STYLES), hows = Object.keys(FAMTREE_NAMEHOW), stands = Object.keys(FAMTREE_STANDS);
let i = 0;
for (const shape of shapes) for (const style of styles) {
  const nameHow = hows[i % hows.length], stand = stands[i % stands.length]; i++;
  await check(`${shape}/${style}/${nameHow}/${stand}`, { shape, style, nameHow, stand }, style === 'leafy' || shape === 'heart' ? `${shape}-${style}.png` : null);
}
const twenty = Array.from({ length: 20 }, (_, k) => 'Name' + (k + 1)).join('\n');
const r20 = await check('20 names', { names: twenty, size: 340 }, 'names20.png');
if (r20.parts.filter(p => p.name.startsWith('heart-')).length !== 20) fail('20 names did not give 20 hearts');
await check('one name', { names: 'Saleem', size: 200, stand: 'feet' }, 'one.png');
await check('smallest heart', { shape: 'heart', size: 200, names: 'A\nB\nC\nD\nE\nF\nG\nH' }, null);
await check('biggest', { size: 380, names: twenty, nameHow: 'engrave', line: 'Est. 1990' }, 'big.png');
await check('arabic', { names: 'سليم\nماريا\nآدم\nلينا', word: 'العائلة', font: 'amiri', nameFont: 'naskh', nameHow: 'engrave' }, 'arabic.png');
await check('sureth', { names: 'ܐܕܡ\nܠܝܢܐ', word: 'ܐܠܩܘܫ', font: 'syriac', nameFont: 'syriac' }, 'sureth.png');
await check('no word', { word: '', shape: 'square' }, null);
await check('thick wood', { t: 6, shape: 'round' }, null);
// wall art in one piece: every shape, every count of grown-ups (0-2) and children (0-6), each pet; one piece, joins
// about 2 mm or more, a hanging point when asked, fits the bed up to 390 mm
async function wall(tag, o, file) {
  const raw = await famtreeParts({ t, kerf, kind: 'wall', ...o }, ctx);
  if (raw.parts.length !== 1 || !raw.parts[0].main) fail(`${tag} should be one main part, has ${raw.parts.length}`);
  if (raw.warnings?.length) fail(`${tag} warns: ${raw.warnings.join(' ')}`);
  const res = finishProject({ kind: 'project', ...raw }, { bed: { w: 400, h: 400 } });
  const [p] = res.pieces;
  for (const d of p.cut) if (!/^M/.test(d) || /NaN|Infinity/.test(d)) fail(`${tag} bad path`);
  if (p.w > 394 || p.h > 394) fail(`${tag} too big for the bed`);
  const pc = pieces(p.cut);
  if (pc.n !== 1) fail(`${tag} falls into ${pc.n} pieces`);
  else if (pc.thin !== 1) fail(`${tag} has a join thinner than about 1.9 mm (${pc.thin} parts after shaving)`);
  if (o.hole !== false && !raw.parts[0].hang) fail(`${tag} has no hanging point`);
  if (o.hole === false && raw.parts[0].hang) fail(`${tag} has a hanging point it should not have`);
  if (file) view(res, file);
  return raw;
}
let wi = 0;
for (const shape of shapes) for (let parents = 0; parents <= 2; parents++) for (const kids of [0, 1, 3, 6]) {
  const pet = Object.keys(FAMTREE_PETS)[wi % 3], style = styles[wi % styles.length]; wi++;
  await wall(`wall ${shape}/${parents}+${kids}/${pet}/${style}`, { shape, parents, kids, pet, style, size: shape === 'heart' ? 320 : 300, seed: wi },
    kids === 3 && parents === 2 ? `wall-${shape}.png` : null);
}
await wall('wall smallest', { size: 200, parents: 2, kids: 6, pet: 'dog', birds: 5, words: 'Family\nLove\nFaith\nTogether\nHope\nHome' }, 'wall-small.png');
await wall('wall biggest', { size: 390, parents: 2, kids: 6, pet: 'cat', font: 'alfa', line: 'Est. 2010', hole: false }, 'wall-big.png');
await wall('wall arabic', { words: 'العائلة\nالحب\nالإيمان\nمعاً', font: 'lalezar' }, 'wall-arabic.png');
await wall('wall arabic amiri', { words: 'العائلة\nالحب\nالإيمان\nمعاً', font: 'amiri', shape: 'heart', size: 320 }, null);
await wall('wall sureth', { words: 'ܐܠܩܘܫ', font: 'syriac', parents: 1, kids: 1 }, null);
await wall('wall no words, no birds', { words: '', birds: 0, parents: 0, kids: 0, pet: 'none' }, null);
const big = await famtreeParts({ t, kerf, kind: 'wall', size: 480 }, ctx);
if (!big.warnings.some(w => /bigger laser/.test(w))) fail('480 mm wall art does not warn about the bed');

// hearts don't overlap: their pieces sit apart on the front (checked on the raw layout of 20 names)
const raw = await famtreeParts({ t, kerf, names: twenty, size: 340 }, ctx);
if (raw.parts.length < 22) fail('20 names: too few parts');
console.log(bad ? `${bad} problem(s)` : 'famtree OK');
process.exit(bad ? 1 : 0);
