// 3D ball ornaments (2 to 4 lace discs with a ring, 4 half discs) and the sleigh with reindeer (xmas5.js).
// Every piece comes out in one piece with joins about 2 mm wide or more, fits the 400 x 400 bed, the slots are
// drawn t + 0.2 wide less the kerf, the tabs under the reindeer fit the track's slots, antlers stay at least
// 2.4 mm wide, a design builds in under about 3 s, and preview pictures go to /tmp/xmas5-preview/ to look at.
import fs from 'fs';
import { initText, bboxOf } from '../public/core/text.js';
import { xmas5Parts, XMAS5_KINDS, XMAS5_PATTERNS } from '../public/core/xmas5.js';
import { finishProject } from '../public/core/projects.js';
import { finishedLook } from '../public/core/finished.js';
import { parsePath, flatten, transformCmds, cmdsToD } from '../public/core/geom.js';

const here = new URL('.', import.meta.url).pathname;
const out = '/tmp/xmas5-preview/';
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
// material runs and the gaps between them along the row y (even-odd)
function rowX(ds, y) {
  const xs = [];
  for (const r of ds.flatMap(rings)) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; if ((p[1] <= y) !== (q[1] <= y)) xs.push(p[0] + (y - p[1]) * (q[0] - p[0]) / (q[1] - p[1])); }
  return xs.sort((a, c) => a - c);
}
const rowGaps = (ds, y) => { const xs = rowX(ds, y), g = []; for (let k = 1; k + 1 < xs.length; k += 2) g.push(xs[k + 1] - xs[k]); return g; };
const rowRuns = (ds, y) => { const xs = rowX(ds, y), g = []; for (let k = 0; k + 1 < xs.length; k += 2) g.push(xs[k + 1] - xs[k]); return g; };
const turn = ds => ds.map(d => cmdsToD(transformCmds(parsePath(d), [0, 1, 1, 0, 0, 0]), 3)); // swap x and y
// a slot of width `want` open at the top (or bottom) edge: some row near that edge has `count` such gaps
const hasSlots = (ds, fromTop, want, count = 1, reach = 60) => {
  const b = bboxOf(ds);
  for (let s = 0.5; s < reach; s += 0.25) {
    const g = rowGaps(ds, fromTop ? b.y0 + s : b.y1 - s).filter(v => Math.abs(v - want) < 0.08);
    if (g.length >= count) return true;
  }
  return false;
};
// closed rectangles (slots through a piece) of a given size, either way round
const rects = (ds, a, b) => ds.flatMap(d => String(d).match(/M[^M]*/g) || []).map(d => bboxOf([d])).filter(q => q && ((Math.abs(q.w - a) < 0.03 && Math.abs(q.h - b) < 0.03) || (Math.abs(q.w - b) < 0.03 && Math.abs(q.h - a) < 0.03))).length;

const view = (res, file, maxW = 820) => {
  let x = 0, y = 0, rowH = 0; const g = [];
  for (const p of res.pieces) {
    if (x > 0 && x + p.w > maxW) { x = 0; y += rowH + 8; rowH = 0; }
    g.push(`<g transform="translate(${x} ${y})"><path d="${p.cut.join('')}" fill="#d9b48a" fill-rule="evenodd" stroke="#7a4a1a" stroke-width="0.3"/><path d="${p.eng || ''}" fill="#3a2410"/></g>`);
    x += p.w + 8; rowH = Math.max(rowH, p.h);
  }
  png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${maxW + 8} ${y + rowH + 8}">${g.join('')}</svg>`, file, 1400);
  const look = finishedLook(res, { t: 3 });
  if (look?.svg) png(look.svg, file.replace('.png', '-look.png'), 800);
};

const t = 3, kerf = 0.1;
async function check(tag, o, file) {
  const tt = o.t || t, kk = o.kerf ?? kerf, s = tt + 0.2 - kk;
  const t0 = Date.now();
  const raw = await xmas5Parts({ t, kerf, ...o }, ctx);
  const ms = Date.now() - t0;
  if (ms > 3500) fail(`${tag}: took ${ms} ms to build`);
  if (!raw.parts[0].main) fail(`${tag}: the main piece is not first`);
  if (raw.warnings?.length) fail(`${tag} warns: ${raw.warnings.join(' ')}`);
  if (!raw.view?.faces?.length) fail(`${tag}: no finished look`);
  if (!raw.steps?.length || !raw.notes?.length) fail(`${tag}: no steps or notes`);
  const res = finishProject({ kind: 'project', ...raw }, { bed: { w: 400, h: 400 } });
  for (const p of res.pieces) {
    for (const d of p.cut) if (!/^M/.test(d) || /NaN|Infinity/.test(d)) fail(`${tag} ${p.name} bad path`);
    if (/NaN|Infinity/.test(p.eng || '')) fail(`${tag} ${p.name} bad engraving`);
    if (p.w > 396 || p.h > 396) fail(`${tag} ${p.name} is ${p.w.toFixed(0)} x ${p.h.toFixed(0)} mm, too big for the bed`);
  }
  for (const p of raw.parts) {
    const b = bboxOf(p.cut);
    if (b.x0 < -0.6 || b.y0 < -0.6 || b.x1 > p.w + 0.6 || b.y1 > p.h + 0.6) fail(`${tag} ${p.name} drawing spills out of its ${p.w} x ${p.h} box`);
    const pc = pieces(p.cut, p.name.startsWith('deer') ? 1.2 : 0.95);
    if (pc.n !== 1) fail(`${tag} ${p.name} falls into ${pc.n} pieces`);
    else if (pc.thin !== 1) fail(`${tag} ${p.name} has a join thinner than about ${p.name.startsWith('deer') ? '2.4' : '1.9'} mm (${pc.thin} parts after shaving)`);
  }
  const P = Object.fromEntries(raw.parts.map(p => [p.name, p]));
  if (o.kind === 'ball3d') {
    const n = o.count || 2;
    for (let j = 0; j < n; j++) {
      const d = P[`disc-${j + 1}`].cut;
      if (j > 0 && !hasSlots(d, true, s, 1, 25)) fail(`${tag} disc ${j + 1}: no ${s.toFixed(2)} mm slot from the top`);
      if (j < n - 1 && !hasSlots(d, false, s, 1, 25)) fail(`${tag} disc ${j + 1}: no ${s.toFixed(2)} mm slot from the bottom`);
      if (o.ring !== 'none' && !hasSlots(turn(d), true, s, 1, 15)) fail(`${tag} disc ${j + 1}: no ring notch at the side`);
    }
    if (o.ring !== 'none' && !(P['ring-1'] && P['ring-2'])) fail(`${tag}: ring halves missing`);
    if (o.top === 'cap' && !hasSlots(P.cap.cut, false, s, 1, 12)) fail(`${tag}: cap has no ${s.toFixed(2)} mm slot`);
  }
  if (o.kind === 'halfball') {
    for (const nm of ['front-top', 'side-top', 'side-bottom', 'front-bottom']) {
      const d = P[nm].cut;
      if (!hasSlots(d, true, s, 1, 60) && !hasSlots(d, false, s, 1, 60)) fail(`${tag} ${nm}: no ${s.toFixed(2)} mm slot`);
    }
  }
  if (o.kind === 'sleighteam') {
    const nD = o.count || 3, side = P['side-1'].cut;
    for (const nm of ['side-1', 'side-2', 'bottom', 'dash', 'back', 'seat', 'riser', 'bar-1', 'bar-2', 'bar-3', 'pole']) if (!P[nm]) fail(`${tag}: no ${nm}`);
    // through slots in the side: every slot is t + 0.2 - kerf across
    const sideSlots = (String(side.join(' ')).match(/M[^M]*/g) || []).map(d => bboxOf([d])).filter(q => q && (Math.abs(q.w - s) < 0.03 || Math.abs(q.h - s) < 0.03) && Math.max(q.w, q.h) < 80);
    if (sideSlots.length < 10) fail(`${tag}: only ${sideSlots.length} slots ${s.toFixed(2)} mm wide in the side`);
    if (!hasSlots(P['bar-1'].cut, false, s, 1, 12)) fail(`${tag}: front bar has no slot for the pole`);
    if (!hasSlots(P.pole.cut, true, s, 1, 12)) fail(`${tag}: pole has no slot for the front bar`);
    // reindeer: a tab under each pair of hooves, t long, fitting the track's slots
    const tracks = raw.parts.filter(p => p.name.startsWith('track'));
    const deer = raw.parts.filter(p => p.name.startsWith('deer'));
    if (deer.length !== nD) fail(`${tag}: ${deer.length} reindeer, expected ${nD}`);
    let tabL = 0;
    for (const d of deer) {
      const b = bboxOf(d.cut), runs = rowRuns(d.cut, b.y1 - tt / 2);
      if (runs.length !== 2) { fail(`${tag} ${d.name}: ${runs.length} tabs under the hooves, expected 2`); continue; }
      tabL = runs[0];
      if (Math.abs(runs[0] - runs[1]) > 0.2) fail(`${tag} ${d.name}: tabs ${runs.map(v => v.toFixed(2)).join(' / ')} mm differ`);
      const above = rowRuns(d.cut, b.y1 - tt - 1.5);
      if (above.length < 2 || Math.min(...above) < tabL + 4) fail(`${tag} ${d.name}: hoof pads not wider than the tabs (${above.map(v => v.toFixed(1)).join(' ')})`);
    }
    const slotsAll = tracks.flatMap(p => (String(p.cut.join(' ')).match(/M[^M]*/g) || []).slice(1).map(d => bboxOf([d])));
    if (slotsAll.length !== 2 * nD + 1) fail(`${tag}: track has ${slotsAll.length} slots, expected ${2 * nD + 1}`);
    for (const q of slotsAll) if (Math.abs(q.h - s) > 0.03) fail(`${tag}: track slot ${q.h.toFixed(2)} mm across, expected ${s.toFixed(2)}`);
    const deerSlots = slotsAll.filter(q => Math.abs(q.w + kk - (tabL + 0.2)) < 0.3);
    if (deerSlots.length !== 2 * nD + 1) fail(`${tag}: ${deerSlots.length} track slots fit the ${tabL.toFixed(2)} mm tabs, expected ${2 * nD + 1}`);
    if ((o.size || 300) > 330 && nD === 4 && tracks.length < 2) fail(`${tag}: long track not split`);
  }
  if (o.name && o.kind !== 'halfball' && !raw.parts.some(p => p.eng.length)) fail(`${tag}: name not engraved`);
  if (file) view(res, file);
  console.log(`${tag}: ${raw.parts.length} parts, ${res.sheets?.length ?? '?'} sheet(s), ${ms} ms`);
  return raw;
}

for (const n of [2, 3, 4]) for (const pattern of Object.keys(XMAS5_PATTERNS.ball3d))
  await check(`ball ${n} discs ${pattern}`, { kind: 'ball3d', count: n, pattern, name: pattern === 'name' ? 'Noah' : '', size: 60 + n * 25, ring: n === 4 && pattern === 'hearts' ? 'none' : 'ring', top: n === 3 ? 'cap' : 'loop' }, n === 3 || pattern === 'name' ? `ball${n}-${pattern}.png` : null);
await check('ball smallest', { kind: 'ball3d', size: 60, count: 4, pattern: 'snowflake', top: 'cap' }, 'ball-small.png');
await check('ball biggest', { kind: 'ball3d', size: 200, count: 2, pattern: 'holly' }, 'ball-big.png');
await check('ball arabic name', { kind: 'ball3d', size: 120, count: 2, pattern: 'name', name: 'سليم', font: 'naskh', ring: 'none' }, 'ball-arabic.png');
await check('ball two names', { kind: 'ball3d', size: 120, count: 2, pattern: 'name', name: 'Adam Lina' }, null);
await check('ball thick wood', { kind: 'ball3d', size: 120, count: 3, pattern: 'stars', t: 6 }, null);
for (const pattern of Object.keys(XMAS5_PATTERNS.halfball)) for (const top of ['loop', 'cap'])
  await check(`half ${pattern} ${top}`, { kind: 'halfball', pattern, top, size: top === 'cap' ? 80 : 140 }, top === 'loop' ? `half-${pattern}.png` : null);
await check('half biggest', { kind: 'halfball', pattern: 'holly', size: 200 }, null);
for (const [n, size, pattern, name] of [[1, 200, 'plain', ''], [2, 260, 'swirls', 'Emma'], [3, 300, 'swirls', ''], [4, 380, 'snowflake', ''], [3, 340, 'plain', 'The Smiths'], [4, 240, 'snowflake', 'Noah']])
  await check(`sleigh ${size} ${pattern} ${n} deer${name ? ' named' : ''}`, { kind: 'sleighteam', count: n, size, pattern, name }, `sleigh-${size}-${pattern}.png`);
await check('sleigh arabic name', { kind: 'sleighteam', count: 2, size: 280, pattern: 'swirls', name: 'سليم', font: 'naskh' }, null);
await check('sleigh thick wood', { kind: 'sleighteam', count: 2, size: 300, pattern: 'swirls', t: 6 }, null);
// odd inputs clamp
const odd = await xmas5Parts({ kind: 'nope', size: 9999, count: 99, pattern: 'x', t, kerf }, ctx);
if (odd.parts.length < 2 || odd.parts.some(p => p.w > 400 || p.h > 400)) fail('odd input not clamped');
if (Object.keys(XMAS5_KINDS).length !== 3) fail('expected three builds');
console.log(bad ? `${bad} problem(s)` : 'xmas5 OK');
process.exit(bad ? 1 : 0);
