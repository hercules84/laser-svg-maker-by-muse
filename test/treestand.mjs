// Standing family tree: 1 to 12 names with both name styles, both base shapes, the family name cut through,
// engraved or left off, with and without the cross foot, small and big, Arabic and Sureth. The tree comes out in
// one piece with no join thinner than about 1.9 mm, the plates don't overlap, the tree's tab(s) fit the base's
// slot(s) (slots t + 0.2 wide once the kerf opens them, a little longer than the tab), the cross foot and the trunk
// each have a half-way slot, every piece fits the 400 x 400 bed, and preview pictures go to /tmp/treestand-preview/.
import fs from 'fs';
import { initText, bboxOf } from '../public/core/text.js';
import { treestandParts, TREESTAND_NAMEHOW, TREESTAND_BASES, TREESTAND_FAMILY } from '../public/core/treestand.js';
import { finishProject } from '../public/core/projects.js';
import { finishedLook } from '../public/core/finished.js';
import { parsePath, flatten } from '../public/core/geom.js';

const here = new URL('.', import.meta.url).pathname;
const out = '/tmp/treestand-preview/';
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
// crossings of a horizontal (or vertical) line with the outline, sorted: material runs are [0,1], [2,3], ...
function cross(ds, v, vertical = false) {
  const xs = [];
  for (const r of ds.flatMap(rings)) for (let i = 0; i < r.length; i++) {
    let p = r[i], q = r[(i + 1) % r.length]; if (vertical) { p = [p[1], p[0]]; q = [q[1], q[0]]; }
    if ((p[1] <= v) !== (q[1] <= v)) xs.push(p[0] + (v - p[1]) * (q[0] - p[0]) / (q[1] - p[1]));
  }
  return xs.sort((a, c) => a - c);
}
const runs = (ds, y) => { const xs = cross(ds, y), r = []; for (let k = 0; k + 1 < xs.length; k += 2) r.push(xs[k + 1] - xs[k]); return r; };
const gaps = (ds, v, vertical) => { const xs = cross(ds, v, vertical), g = []; for (let k = 1; k + 1 < xs.length; k += 2) g.push([xs[k], xs[k + 1]]); return g; };

const view = (res, file) => {
  let x = 0, y = 0, rowH = 0; const g = [], maxW = 820;
  for (const p of res.pieces) {
    if (x > 0 && x + p.w > maxW) { x = 0; y += rowH + 8; rowH = 0; }
    g.push(`<g transform="translate(${x} ${y})"><path d="${p.cut.join('')}" fill="#d9b48a" fill-rule="evenodd" stroke="#7a4a1a" stroke-width="0.3"/><path d="${p.eng || ''}" fill="#3a2410"/></g>`);
    x += p.w + 8; rowH = Math.max(rowH, p.h);
  }
  png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${maxW + 8} ${y + rowH + 8}">${g.join('')}</svg>`, file);
  const look = finishedLook(res, { t: 3 });
  if (!look?.svg || /NaN/.test(look.svg)) fail(`${file}: finished look is broken`);
  else png(look.svg, file.replace('.png', '-look.png'), 700);
};

const kerf = 0.1;
async function check(tag, o, file) {
  const t = o.t || 3;
  const raw = await treestandParts({ t, kerf, ...o }, ctx);
  const nNames = Math.min(12, String(o.names).split('\n').filter(s => s.trim()).length);
  if (raw.parts[0]?.name !== 'tree' || !raw.parts[0].main) fail(`${tag} tree is not the first, main part`);
  if (raw.warnings?.length && !o.allowWarn) fail(`${tag} warns: ${raw.warnings.join(' ')}`);
  if (raw.fit.plates.length !== nNames && !o.allowWarn) fail(`${tag} has ${raw.fit.plates.length} plates for ${nNames} names`);
  // plates apart from each other
  const P = raw.fit.plates;
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
    const [a, b] = [P[i], P[j]], dx = Math.max(b[0] - a[2], a[0] - b[2]), dy = Math.max(b[1] - a[3], a[1] - b[3]);
    if (Math.max(dx, dy) < 4) fail(`${tag} plates ${i + 1} and ${j + 1} overlap or touch`);
  }
  const res = finishProject({ kind: 'project', ...raw }, { bed: { w: 400, h: 400 } });
  if (res.sheets.length > 2) fail(`${tag} needs ${res.sheets.length} sheets`);
  for (const p of res.pieces) {
    for (const d of p.cut) if (!/^M/.test(d) || /NaN|Infinity/.test(d)) fail(`${tag} ${p.name} bad path`);
    if (/NaN|Infinity/.test(p.eng || '')) fail(`${tag} ${p.name} bad engraving`);
    if (p.w > 394 || p.h > 394) fail(`${tag} ${p.name} is ${p.w.toFixed(0)} x ${p.h.toFixed(0)} mm, too big for the bed`);
  }
  const by = n => res.pieces.find(p => p.name === n);
  const tree = by('tree'), base = by('base'), foot = by('foot');
  if (!tree || !base) { fail(`${tag} misses the tree or the base`); return raw; }
  const tp = pieces(tree.cut);
  if (tp.n !== 1) fail(`${tag} tree falls into ${tp.n} pieces`);
  else if (tp.thin !== 1) fail(`${tag} tree has a join thinner than about 1.9 mm (${tp.thin} parts after shaving)`);
  if (pieces(base.cut).n !== 1) fail(`${tag} base is not one piece`);
  if (raw.fit.nameHow === 'engrave' && !tree.eng) fail(`${tag} has no names engraved`);
  const fam = o.familyHow || 'stencil';
  if (fam === 'engrave' && !base.eng) fail(`${tag} has no family name engraved`);
  if (fam === 'stencil' && base.cut.length < 3 + raw.fit.tabs) fail(`${tag} has no family name cut through`);
  // the tabs: as many as asked, as wide as said, t deep (the mound is wide just above them)
  const F = raw.fit, tb = bboxOf(tree.cut);
  const tabRuns = runs(tree.cut, tb.y1 - t / 2);
  if (tabRuns.length !== F.tabs || tabRuns.some(w => Math.abs(w - F.tabW) > 0.15)) fail(`${tag} tabs ${tabRuns.map(w => w.toFixed(2))} expected ${F.tabs} x ${F.tabW}`);
  if (!runs(tree.cut, tb.y1 - t - 0.6).some(w => w > F.tabW + 10)) fail(`${tag} tabs are not ${t} mm deep under the mound`);
  // the base's slots: t + 0.2 wide once the kerf opens them, a little longer than the tabs
  if (Math.abs(F.slotW + kerf - (t + 0.2)) > 0.011) fail(`${tag} slot is drawn ${F.slotW}, not t + 0.2 - kerf`);
  const sg = gaps(base.cut, F.ys).filter(([a, b]) => Math.abs(b - a - F.slotL) < 0.05);
  const f1 = v => Math.round(v * 10) / 10;
  if (sg.length !== F.tabs) fail(`${tag} base has ${sg.length} tab slots, expected ${F.tabs}`);
  if (F.slotL - F.tabW < 0.2 - kerf - 0.01 || F.slotL - F.tabW > 0.5) fail(`${tag} slot ${F.slotL} does not fit tab ${F.tabW}`);
  for (const [a, b] of sg) { const w = gaps(base.cut, (a + b) / 2, true).filter(([c, d]) => Math.abs(d - c - F.slotW) < 0.05 && c < F.ys && d > F.ys); if (w.length !== 1) fail(`${tag} a tab slot is not ${F.slotW} mm wide`); }
  // the tree's tabs line up with the slots
  const xsT = cross(tree.cut, tb.y1 - t / 2), off = raw.view.layout[1].x, cS = sg.map(([a, b]) => (a + b) / 2);
  const cT = []; for (let k = 0; k + 1 < xsT.length; k += 2) cT.push((xsT[k] + xsT[k + 1]) / 2 + off);
  if (cT.length !== cS.length || cT.some((c, i) => Math.abs(c - cS[i]) > 0.6)) fail(`${tag} tabs ${cT.map(f1)} don't line up with the slots ${cS.map(f1)}`);
  if (o.foot === 'cross') {
    if (!foot) { fail(`${tag} has no cross foot`); return raw; }
    if (pieces(foot.cut).n !== 1) fail(`${tag} foot is not one piece`);
    const fb = bboxOf(foot.cut);
    if (!gaps(foot.cut, fb.y0 + 1).some(([a, b]) => Math.abs(b - a - F.slotW) < 0.05)) fail(`${tag} foot has no slot ${F.slotW} from the top`);
    if (!gaps(foot.cut, fb.y0 + F.footH / 2 - 1).some(([a, b]) => Math.abs(b - a - F.slotW) < 0.05)) fail(`${tag} foot slot is not half way down`);
    if (gaps(foot.cut, fb.y0 + F.footH / 2 + 1).some(([a, b]) => Math.abs(b - a - F.slotW) < 0.05)) fail(`${tag} foot slot goes more than half way`);
    if (!gaps(tree.cut, tb.y1 - t - F.footH / 2 + 1).some(([a, b]) => Math.abs(b - a - F.slotW) < 0.12)) fail(`${tag} trunk has no slot ${F.slotW} from the bottom, half the foot's height`);
    const ft = runs(foot.cut, fb.y1 - t / 2);
    if (ft.length !== 1 || Math.abs(ft[0] - F.footTab) > 0.05) fail(`${tag} foot tab is ${ft}, expected ${F.footTab}`);
    if (!gaps(base.cut, F.baseX, true).some(([a, b]) => Math.abs(b - a - F.footSlot) < 0.05)) fail(`${tag} base has no slot for the foot's tab`);
    if (F.footSlot - F.footTab < 0.2 - kerf - 0.01) fail(`${tag} foot slot is too short`);
  } else if (foot) fail(`${tag} has a cross foot it should not have`);
  if (file) view(res, file);
  return raw;
}

const NAMES = ['Michael', 'Kate', 'Kieran', 'Nathaniel', 'Saleem', 'Maria', 'Adam', 'Lina', 'Sandy', 'George', 'Christopher', 'Rita'];
const hows = Object.keys(TREESTAND_NAMEHOW), bases = Object.keys(TREESTAND_BASES), fams = Object.keys(TREESTAND_FAMILY), sizes = [300, 240, 340, 280, 380, 200];
for (let n = 1; n <= 12; n++) {
  const o = { names: NAMES.slice(0, n).join('\n'), family: 'The Bendells', nameHow: hows[n % 2], base: bases[(n >> 1) % 2], familyHow: fams[n % 3], foot: n % 4 === 3 ? 'cross' : 'none', leaves: n % 5 === 4 ? 'hearts' : 'leafy', size: sizes[n % sizes.length], seed: n };
  await check(`${n} names/${o.nameHow}/${o.base}/${o.familyHow}/${o.foot}/${o.size}`, o, [1, 4, 7, 12].includes(n) ? `names${n}.png` : null);
}
{ const r = await check('smallest, 12 names, foot', { size: 200, names: NAMES.join('\n'), foot: 'cross', nameHow: 'cut' }, 'small12.png');
  if (r && (r.fit.nameHow !== 'engrave' || !r.notes.some(n => /engraved/.test(n)))) fail('small plates should switch cut names to engraved and say so'); }
await check('biggest, foot, round', { size: 380, names: NAMES.slice(0, 6).join('\n'), foot: 'cross', base: 'round', family: 'The Andraws Family' }, 'big.png');
await check('arabic', { names: 'سليم\nماريا\nآدم\nلينا', family: 'عائلة سليم', font: 'naskh', famFont: 'naskh', nameHow: 'cut' }, 'arabic.png');
await check('sureth', { names: 'ܐܕܡ\nܠܝܢܐ', family: 'ܐܠܩܘܫ', font: 'syriac', famFont: 'syriac', nameHow: 'engrave' }, 'sureth.png');
await check('thick wood', { t: 6, names: 'Adam\nLina\nSandy', foot: 'cross' }, null);
const many = await treestandParts({ t: 3, kerf, names: [...NAMES, 'Extra', 'More'].join('\n') }, ctx);
if (many.fit.plates.length !== 12 || !many.notes.some(s => /first 12/.test(s))) fail('14 names should keep the first 12 and say so');
console.log(bad ? `${bad} problem(s)` : 'treestand OK');
process.exit(bad ? 1 : 0);
