// Christmas lights, advent calendars and 3D builds (public/core/xmas3.js): every build with its scenes, counts,
// stand or wall, the smallest and biggest size, 3 and 4 mm wood. Every piece comes out in one piece with joins
// about 2 mm wide or more, fits the 400 x 400 bed, every closed slot is t + 0.2 wide less the kerf, the village's
// end slots and the countdown board's foot notches too, and each build is quick. Previews go to /tmp/xmas3-preview/.
import fs from 'fs';
import { initText, bboxOf } from '../public/core/text.js';
import { xmas3Parts, XMAS3_KINDS, XMAS3_DEFAULTS, XMAS3_SCENES } from '../public/core/xmas3.js';
import { finishProject } from '../public/core/projects.js';
import { finishedLook } from '../public/core/finished.js';
import { parsePath, flatten } from '../public/core/geom.js';

const here = new URL('.', import.meta.url).pathname;
const out = '/tmp/xmas3-preview/';
fs.mkdirSync(out, { recursive: true });
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
const ctx = { text: async (txt, key) => { const F = await T.font(key); const r = T.shape(F, txt, 50); return { d: r.d, bbox: r.bbox }; } };
let Resvg = null;
try { ({ Resvg } = await import(process.env.RESVG || '/tmp/nm/node_modules/@resvg/resvg-js/index.js')); } catch { console.log('(no resvg: previews skipped)'); }
const png = (svg, file, w = 900) => { if (Resvg) fs.writeFileSync(out + file, new Resvg(svg, { fitTo: { mode: 'width', value: w }, background: 'white' }).render().asPng()); };
let bad = 0;
const fail = m => { console.log('FAIL', m); bad++; };
const closed = d => /z\s*$/i.test(d.trim());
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
function pieces(ds, rMM = 0.9, px = 4) {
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
// a closed slot: a single axis-aligned rectangle that is long and narrow
function slotOf(d) {
  if (!closed(d) || (d.match(/M/g) || []).length !== 1) return null;
  const r = rings(d)[0]; if (!r) return null;
  const pts = r.filter((p, i) => i === 0 || Math.hypot(p[0] - r[i - 1][0], p[1] - r[i - 1][1]) > 1e-6);
  if (pts.length < 4 || pts.length > 5) return null;
  if (!pts.every((p, i) => { const q = pts[(i + 1) % pts.length]; return Math.abs(p[0] - q[0]) < 1e-6 || Math.abs(p[1] - q[1]) < 1e-6; })) return null;
  const b = bboxOf([d]);
  return { short: Math.min(b.w, b.h), long: Math.max(b.w, b.h) };
}
const view = (res, file) => {
  let x = 0, y = 0, rowH = 0; const g = [], maxW = 1300;
  for (const p of res.pieces.slice(0, 40)) {
    if (x > 0 && x + p.w > maxW) { x = 0; y += rowH + 8; rowH = 0; }
    g.push(`<g transform="translate(${x} ${y})"><path d="${p.cut.join('')}" fill="#d9b48a" fill-rule="evenodd" stroke="#7a4a1a" stroke-width="0.3"/><path d="${p.eng || ''}" fill="#3a2410"/></g>`);
    x += p.w + 8; rowH = Math.max(rowH, p.h);
  }
  png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${maxW + 8} ${y + rowH + 8}">${g.join('')}</svg>`, file);
};
const checked = new Set();
async function check(tag, o, file) {
  const t = o.t || 3, kerf = o.kerf ?? 0.1, sw = t + 0.2 - kerf;
  const t0 = Date.now();
  const raw = await xmas3Parts({ t, kerf, name: 'Noah', ...o }, ctx);
  const ms = Date.now() - t0;
  if (ms > 3000) fail(`${tag}: took ${ms} ms`);
  if (!raw.parts.length || !raw.parts[0].main) fail(`${tag}: no main piece first`);
  if (!raw.steps?.length || !raw.notes?.length) fail(`${tag}: no steps or notes`);
  if (raw.view?.kind !== 'iso' || !raw.view.faces?.length) fail(`${tag}: no finished look`);
  const names = new Set(); for (const p of raw.parts) { if (names.has(p.name)) fail(`${tag}: two pieces called ${p.name}`); names.add(p.name); }
  const res = finishProject({ kind: 'project', ...raw }, { bed: { w: 400, h: 400 } });
  let slots = 0;
  for (const p of res.pieces) {
    for (const d of p.cut) if (!/^M/.test(d) || /NaN|Infinity/.test(d)) fail(`${tag} ${p.name} bad path`);
    if (/NaN|Infinity/.test(p.eng || '')) fail(`${tag} ${p.name} bad engraving`);
    if (p.w > 396 || p.h > 396) fail(`${tag} ${p.name} is ${p.w.toFixed(0)} x ${p.h.toFixed(0)} mm, too big for the bed`);
    const cl = p.cut.filter(closed);
    // identical pieces (24 drawers) are checked once
    const key = cl.join('|');
    if (!checked.has(key)) {
      checked.add(key);
      const big = Math.max(p.w, p.h), pc = pieces(cl, 0.9, big > 250 ? 3 : 4);
      if (pc.n !== 1) fail(`${tag} ${p.name} falls into ${pc.n} pieces`);
      else if (pc.thin !== 1) fail(`${tag} ${p.name} has a join thinner than about 1.8 mm (${pc.thin} parts after shaving)`);
    }
    for (const d of cl.slice(1)) {
      const s = slotOf(d);
      if (!s || s.short > t + 1) continue;
      if (Math.abs(s.short - sw) <= 0.02) { slots++; continue; }
      if (s.long >= 5 && s.long / s.short >= 2.2) fail(`${tag} ${p.name} slot is ${s.short.toFixed(2)} mm wide, expected ${sw.toFixed(2)}`);
    }
  }
  if (['trilight', 'advtree', 'candlearch', 'sleigh', 'mailbox', 'countdown'].includes(o.kind) && !slots) fail(`${tag}: no slots found`);
  // slots that open from an edge
  if (o.kind === 'village') {
    for (const p of res.pieces) {
      const b = bboxOf(p.cut), gs = [];
      for (let y = b.y0 + 1; y < b.y1 - 1; y += 0.5) gs.push(...rowGaps(p.cut.filter(closed).slice(0, 1), y).filter(g => g < t + 1.5));
      if (!gs.some(g => Math.abs(g - sw) < 0.03)) fail(`${tag} ${p.name}: no end slot ${sw.toFixed(2)} mm wide`);
    }
  }
  if (o.kind === 'countdown' && o.mount !== 'wall') {
    const bd = res.pieces.find(p => p.name === 'board'), b = bboxOf(bd.cut);
    const g = rowGaps([bd.cut[0]], b.y1 - 2).filter(v => v < t + 1.5);
    if (g.length !== 2 || g.some(v => Math.abs(v - sw) > 0.03)) fail(`${tag}: foot notches ${g.map(v => v.toFixed(2))} not ${sw.toFixed(2)}`);
  }
  // the finished look draws
  const look = finishedLook({ ...res, kind: 'project', view: { project: 'xmas3', t, ...raw.view } }, { t });
  if (!look || !/<svg/.test(look.svg || look)) fail(`${tag}: finished look did not draw`);
  if (file) { view(res, file); if (look) png(look.svg || look, file.replace('.png', '-look.png'), 700); }
  console.log(`${tag}: ${res.pieces.length} pieces, ${slots} slots, ${ms} ms`);
  return { raw, res };
}

// warm up the fonts
await ctx.text('0123456789', 'lobster');
for (const kind of Object.keys(XMAS3_KINDS)) {
  const d = XMAS3_DEFAULTS[kind];
  for (const scene of Object.keys(XMAS3_SCENES[kind])) await check(`${kind}/${scene}`, { kind, scene }, `${kind}-${scene}.png`);
  await check(`${kind}/smallest`, { kind, size: d.min, t: 3, kerf: 0.15 });
  await check(`${kind}/biggest`, { kind, size: d.max, t: 4, kerf: 0.1, words: 'Merry Christmas', name: 'Noah\nLara\nAdam' }, `${kind}-big.png`);
  if (d.count) for (const c of [d.cmin, d.cmax]) await check(`${kind}/count ${c}`, { kind, count: c });
  if (d.mount) await check(`${kind}/wall`, { kind, mount: 'wall', scene: kind === 'advtree' ? 'pegs' : undefined }, `${kind}-wall.png`);
  await check(`${kind}/no words`, { kind, words: '', name: '' });
}
console.log(bad ? `${bad} problem(s)` : 'xmas3 OK');
process.exit(bad ? 1 : 0);
