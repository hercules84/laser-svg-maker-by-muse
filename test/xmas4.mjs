// Door lantern and gingerbread houses (xmas4): every kind, scene, roof and side pattern, with and without a base
// and tea light opening, small and big, thin and thick wood. Each piece comes out in one piece with joins about
// 2 mm wide or more and fits the 400 x 400 bed; slots are t + 0.2 wide less the kerf and the tabs fit them; the
// door's pins fit their round holes. Sheets and finished looks go to /tmp/xmas4-preview/ to look at.
import fs from 'fs';
import { initText, bboxOf } from '../public/core/text.js';
import { xmas4Parts, XMAS4_KINDS, XMAS4_SCENES, XMAS4_ROOFS, XMAS4_SIDES } from '../public/core/xmas4.js';
import { finishProject } from '../public/core/projects.js';
import { finishedLook } from '../public/core/finished.js';
import { parsePath, flatten } from '../public/core/geom.js';

const here = new URL('.', import.meta.url).pathname;
const out = '/tmp/xmas4-preview/';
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

// width of the material run around x = cx on the row y (the tab), from the outline's crossings
function runAt(ds, y, cx) {
  const xs = [];
  for (const r of ds.flatMap(rings)) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; if ((p[1] <= y) !== (q[1] <= y)) xs.push(p[0] + (y - p[1]) * (q[0] - p[0]) / (q[1] - p[1])); }
  xs.sort((a, c) => a - c);
  for (let k = 0; k + 1 < xs.length; k += 2) if (xs[k] <= cx && cx <= xs[k + 1]) return xs[k + 1] - xs[k];
  return 0;
}
const view = (res, file) => {
  let x = 0, y = 0, rowH = 0; const g = [], maxW = 900;
  for (const p of res.pieces) {
    if (x > 0 && x + p.w > maxW) { x = 0; y += rowH + 8; rowH = 0; }
    g.push(`<g transform="translate(${x} ${y})"><path d="${p.cut.join('')}" fill="#d9b48a" fill-rule="evenodd" stroke="#7a4a1a" stroke-width="0.3"/><path d="${p.eng || ''}" fill="#3a2410"/></g>`);
    x += p.w + 8; rowH = Math.max(rowH, p.h);
  }
  png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${maxW + 8} ${y + rowH + 8}">${g.join('')}</svg>`, file, 1400);
};
const slotW = (t, k) => t + 0.2 - k;
const near = (a, b, e = 0.03) => Math.abs(a - b) < e;
async function check(tag, o, file) {
  const t = o.t ?? 3, k = o.kerf ?? 0.1, t0 = Date.now();
  const raw = await xmas4Parts({ t, kerf: k, ...o }, ctx);
  const ms = Date.now() - t0;
  if (ms > 6000) fail(`${tag}: took ${ms} ms`);
  if (!raw.parts[0].main) fail(`${tag}: main part is not first`);
  if (raw.warnings?.length) fail(`${tag} warns: ${raw.warnings.join(' ')}`);
  if (!raw.steps?.length || !raw.notes?.length || !raw.sizeText || !raw.view) fail(`${tag}: missing steps, notes, size or view`);
  const names = new Set();
  for (const p of raw.parts) { if (names.has(p.name)) fail(`${tag}: two parts named ${p.name}`); names.add(p.name); }
  for (const f of raw.view.faces) { const nm = f.name || f.glow; if (!names.has(nm)) fail(`${tag}: the look names a missing part ${nm}`); }
  const res = finishProject({ kind: 'project', ...raw }, { bed: { w: 400, h: 400 } });
  for (const p of res.pieces) {
    for (const d of p.cut) if (!/^M/.test(d) || /NaN|Infinity/.test(d)) fail(`${tag} ${p.name} bad path`);
    if (/NaN|Infinity/.test(p.eng || '')) fail(`${tag} ${p.name} bad engraving`);
    if (p.w > 396 || p.h > 396) fail(`${tag} ${p.name} is ${p.w.toFixed(0)} x ${p.h.toFixed(0)} mm, too big for the bed`);
    const pc = pieces(p.cut);
    if (pc.n !== 1) fail(`${tag} ${p.name} falls into ${pc.n} pieces`);
    else if (pc.thin !== 1 && p.w > 12 && p.h > 12) fail(`${tag} ${p.name} has a join thinner than about 1.9 mm (${pc.thin} parts after shaving)`);
  }
  const P = n => raw.parts.find(p => p.name === n);
  const bb = d => bboxOf([d]);
  if (o.kind === 'doorlantern') {
    const top = P('top'), bot = P('bottom'), door = P('door');
    if (top.cut.length < 1 + 10 + 1 + 6 + 1 + 6) fail(`${tag}: top plate has only ${top.cut.length - 1} holes`);
    // the stem slot is the only one lying along x: t+0.2-k wide
    const stems = top.cut.slice(1).map(bb).filter(b => near(b.h, slotW(t, k)) && b.w > b.h);
    if (!stems.length) fail(`${tag}: no stem slot ${slotW(t, k).toFixed(2)} mm wide in the top plate`);
    // wall tabs fit the plate slots: the side 3 slots (straight up, across y) are t+0.2-k across x
    const s3 = bot.cut.slice(1).map(bb).filter(b => near(b.h, slotW(t, k)) && b.w > b.h);
    if (s3.length !== 2) fail(`${tag}: expected 2 slots of side 3 (straight) in the bottom plate, found ${s3.length}`);
    const side = P('side-3'), sb = bboxOf(side.cut.slice(0, 1)), tabW = runAt(side.cut.slice(0, 1), sb.y0 + t / 2, side.w * 0.27);
    if (s3.length && !near(s3[0].w + 2 * k - tabW, 0.2, 0.05)) fail(`${tag}: side tab ${tabW.toFixed(2)} vs slot ${s3[0].w.toFixed(2)}`);
    // door pins fit their round holes
    const db = bboxOf(door.cut.slice(0, 1)), pinW = runAt(door.cut.slice(0, 1), db.y0 + t / 2, (db.x0 + 4));
    const holes = bot.cut.slice(1).map(bb).filter(b => near(b.w, b.h, 0.05) && b.w > t + 0.5);
    if (!holes.length) fail(`${tag}: no round pin hole in the bottom plate`);
    else if (Math.hypot(pinW - k, t) > holes[0].w + k + 0.05) fail(`${tag}: door pin ${pinW.toFixed(2)} x ${t} does not turn in a ${holes[0].w.toFixed(2)} mm hole`);
    if (!door.eng.length) fail(`${tag}: nothing engraved on the door`);
  } else {
    const pre = o.kind === 'gingervillage' ? 'h2-' : '';
    const front = P(pre + 'front'), roof = P(pre + 'roof-1');
    if (!front.eng.length) fail(`${tag}: nothing engraved on the front`);
    if (front.cut.length < 2) fail(`${tag}: no windows in the front`);
    const rs = roof.cut.slice(1).filter(d => { const b = bb(d); return near(b.w, slotW(t, k)); });
    if (rs.length !== 4) fail(`${tag}: roof 1 has ${rs.length} slots ${slotW(t, k).toFixed(2)} mm wide, expected 4`);
    const base = P('base');
    if ((o.base ?? true) || o.kind === 'gingervillage') {
      if (!base) fail(`${tag}: no base plate`);
      else {
        const sl = base.cut.slice(1).map(bb).filter(b => near(b.h, slotW(t, k)) && b.w > b.h);
        if (sl.length < 2) fail(`${tag}: base has ${sl.length} wall slots across`);
        const fb = bboxOf(front.cut.slice(0, 1));
        // the front's tabs: material runs just above its bottom edge
        const ys = fb.y1 - t / 2, xsAll = [];
        for (const r of front.cut.slice(0, 1).flatMap(rings)) for (let i = 0; i < r.length; i++) { const a = r[i], c = r[(i + 1) % r.length]; if ((a[1] <= ys) !== (c[1] <= ys)) xsAll.push(a[0] + (ys - a[1]) * (c[0] - a[0]) / (c[1] - a[1])); }
        xsAll.sort((a, c) => a - c);
        const tabs = []; for (let i = 0; i + 1 < xsAll.length; i += 2) tabs.push(xsAll[i + 1] - xsAll[i]);
        if (!tabs.length) fail(`${tag}: front has no tabs under it`);
        else if (!tabs.every(w => sl.some(b => near(b.w + 2 * k - w, 0.2, 0.05)))) fail(`${tag}: front tabs ${tabs.map(v => v.toFixed(2))} fit no base slot (${sl.map(b => b.w.toFixed(2))})`);
      }
    } else if (base) fail(`${tag}: a base plate though none was asked for`);
  }
  if (file) {
    view(res, file + '-sheet.png');
    try { const L = finishedLook(res, { t }); png(L.svg, file + '-look.png', 800); } catch (e) { fail(`${tag}: look ${e.message}`); }
  }
  return raw;
}

for (const sc of Object.keys(XMAS4_SCENES)) await check(`lantern ${sc}`, { kind: 'doorlantern', scene: sc, name: sc === 'mix' ? 'Noah' : '' }, `lantern-${sc}`);
await check('lantern small', { kind: 'doorlantern', size: 150, scene: 'deer' }, 'lantern-small');
await check('lantern big thick', { kind: 'doorlantern', size: 300, t: 6, kerf: 0.2, scene: 'mix', name: 'Merry Christmas' }, 'lantern-big');
await check('lantern thin', { kind: 'doorlantern', size: 200, t: 2, kerf: 0 }, null);
for (const kind of ['ginger1', 'ginger2']) {
  for (const roof of Object.keys(XMAS4_ROOFS)) for (const side of Object.keys(XMAS4_SIDES))
    await check(`${kind} ${roof}/${side}`, { kind, roof, side, name: roof === 'snow' ? 'Lara' : '' }, roof === 'tiles' || side === 'candy' ? `${kind}-${roof}-${side}` : null);
  await check(`${kind} no base`, { kind, base: false, light: false }, `${kind}-nobase`);
  await check(`${kind} small`, { kind, size: 70, height: 60, light: true }, `${kind}-small`);
  await check(`${kind} big thick`, { kind, size: 200, height: kind === 'ginger1' ? 220 : 180, t: 6, kerf: 0.2, name: 'The Andersons' }, `${kind}-big`);
}
await check('village', { kind: 'gingervillage', name: 'Bakery\nNoah\nPost' }, 'village');
await check('village big', { kind: 'gingervillage', size: 230, roof: 'snow', side: 'windows' }, 'village-big');
await check('village small thin', { kind: 'gingervillage', size: 120, t: 2 }, null);
await check('arabic name', { kind: 'ginger1', name: 'سليم', font: 'naskh' }, null);
console.log(bad ? `${bad} problem(s)` : 'xmas4 OK');
process.exit(bad ? 1 : 0);
