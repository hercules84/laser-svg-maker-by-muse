// Calendars for the year (core/cal2.js): year plates, day cubes and month bars, slider, peg board and desk frame with cards.
// Checks: every month grid matches JavaScript's Date for many years and all three week starts; the two day cubes show
// every date 01 to 31; the month bars hold each month once; every piece fits the 400 x 400 bed; plates come out in one
// piece with joins about 2 mm wide or more; slots and peg holes are t + 0.2 wide less the kerf; the slider strips slide
// in their channels with play; each build is quick. Preview pictures go to /tmp/cal2-preview/ to look at.
import fs from 'fs';
import { initText, bboxOf } from '../public/core/text.js';
import { cal2Parts, monthGrid, weekdayOf, daysIn, CAL2_KINDS, CAL2_THEMES, CAL2_SCENES } from '../public/core/cal2.js';
import { finishProject } from '../public/core/projects.js';
import { finishedLook } from '../public/core/finished.js';
import { parsePath, flatten } from '../public/core/geom.js';

const here = new URL('.', import.meta.url).pathname;
const out = '/tmp/cal2-preview/';
fs.mkdirSync(out, { recursive: true });
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
const ctx = { text: async (txt, key) => { const F = await T.font(key); const r = T.shape(F, txt, 50); return { d: r.d, bbox: r.bbox }; } };
let Resvg = null;
try { ({ Resvg } = await import(process.env.RESVG || '/tmp/nm/node_modules/@resvg/resvg-js/index.js')); } catch { console.log('(no resvg: previews skipped)'); }
const png = (svg, file, w = 900) => { if (Resvg) fs.writeFileSync(out + file, new Resvg(svg, { fitTo: { mode: 'width', value: w }, background: 'white' }).render().asPng()); };
let bad = 0;
const fail = m => { console.log('FAIL', m); bad++; };
const rings = d => flatten(parsePath(d), 0.1).filter(r => r.length > 2);

// ---------- 1. month grids against Date
let grids = 0;
for (const y of [1900, 1999, 2000, 2023, 2024, 2025, 2026, 2027, 2028, 2031, 2100, 2200]) for (const ws of [0, 1, 6]) for (let m = 0; m < 12; m++) {
  const g = monthGrid(y, m, ws), n = new Date(y, m + 1, 0).getDate();
  if (g.days !== n || daysIn(y, m + 1) !== n) fail(`${y}-${m + 1}: ${g.days} days, Date says ${n}`);
  if (g.cells.length !== n) fail(`${y}-${m + 1}: ${g.cells.length} cells`);
  const lead = (new Date(y, m, 1).getDay() - ws + 7) % 7;
  for (const c of g.cells) {
    const wd = new Date(y, m, c.d).getDay();
    if (c.col !== (wd - ws + 7) % 7 || c.row !== Math.floor((lead + c.d - 1) / 7)) { fail(`${y}-${m + 1}-${c.d} week start ${ws}: row ${c.row} col ${c.col}`); break; }
    if (weekdayOf(y, m + 1, c.d) !== wd) { fail(`weekdayOf ${y}-${m + 1}-${c.d}`); break; }
  }
  if (g.rows !== Math.ceil((lead + n) / 7)) fail(`${y}-${m + 1}: ${g.rows} rows`);
  grids++;
}
if (weekdayOf(2027, 1, 1) !== 5) fail('1 January 2027 should be a Friday');
console.log(`month grids: ${grids} checked against Date`);

// ---------- 2. the two day cubes show every date; the bars hold each month once
{
  const A = [0, 1, 2, 3, 4, 5], B = [0, 1, 2, 6, 7, 8], onB = d => B.includes(d === 9 ? 6 : d);
  for (let d = 1; d <= 31; d++) { const t = Math.floor(d / 10), u = d % 10; if (!((A.includes(t) && onB(u)) || (onB(t) && A.includes(u)))) fail(`the cubes cannot show ${String(d).padStart(2, '0')}`); }
}

// ---------- 3. builds
const t = 3, kerf = 0.1, slotW = t + 0.2 - kerf;
const runs = [
  ['yearplate', {}], ['yearplate', { theme: 'floral', layout: 'tall', week: '1' }], ['yearplate', { theme: 'mountains', use: 'wall', size: 320 }],
  ['yearplate', { theme: 'sunflowers' }], ['yearplate', { theme: 'cats' }], ['yearplate', { theme: 'couple', name1: 'Saleem', name2: 'Maria', date: '2027-05-16' }],
  ['yearplate', { lang: 'ar', digits: 'arabic', theme: 'floral' }], ['yearplate', { lang: 'fr', layout: 'strip', size: 390 }], ['yearplate', { lang: 'ku' }],
  ['yearplate', { theme: 'floral', size: 520, use: 'wall', year: 2028 }],
  ['blocks', {}], ['blocks', { lang: 'ar', digits: 'arabic', size: 80 }], ['blocks', { lang: 'syr' }],
  ['slider', {}], ['slider', { slides: 'week', theme: 'cats', words: 'Our home' }], ['slider', { lang: 'ar', slides: 'week', theme: 'sunflowers', use: 'wall' }], ['slider', { theme: 'mountains', size: 240 }],
  ['pegboard', {}], ['pegboard', { slides: 'week', theme: 'floral', words: 'Family', peg: 'star' }], ['pegboard', { lang: 'ar', digits: 'arabic', theme: 'couple', use: 'wall', peg: 'flower' }], ['pegboard', { theme: 'mountains', size: 390 }],
  ...Object.keys(CAL2_SCENES).map(s => ['cube3d', { scene: s }]), ['cube3d', { lang: 'ar', digits: 'arabic', size: 240, date: '2027-03-21' }], ['cube3d', { lang: 'fr', size: 130, year: 2026 }],
];
let i = 0;
for (const [kind, o] of runs) {
  i++;
  const name = `${kind} ${JSON.stringify(o)}`, t0 = Date.now();
  let raw;
  try { raw = await cal2Parts({ kind, t, kerf, ...o }, ctx); } catch (e) { fail(`${name}: ${e.stack}`); continue; }
  const ms = Date.now() - t0;
  if (ms > 3500) fail(`${name}: build took ${ms} ms`);
  const res = finishProject({ kind: 'project', ...raw }, { bed: { w: 400, h: 400 } });
  if (res.warnings.length) fail(`${name}: ${res.warnings.join(' / ')}`);
  for (const p of res.pieces) {
    if (p.w > 394 || p.h > 394) fail(`${name}: ${p.name} is ${p.w} x ${p.h}`);
    if (!p.cut.length || !p.cut.join('').trim()) fail(`${name}: ${p.name} has no outline`);
  }
  const P = Object.fromEntries(res.pieces.map(p => [p.name, p]));
  const gapsAt = (ds, y) => { const xs = []; for (const r of ds.flatMap(rings)) for (let k = 0; k < r.length; k++) { const p = r[k], q = r[(k + 1) % r.length]; if ((p[1] <= y) !== (q[1] <= y)) xs.push(p[0] + (y - p[1]) * (q[0] - p[0]) / (q[1] - p[1])); } xs.sort((a, c) => a - c); const g = []; for (let k = 1; k + 1 < xs.length; k += 2) g.push(xs[k + 1] - xs[k]); return g; };
  // the slots in a base or foot are t + 0.2 less the kerf across
  const slotCheck = (pn, want, across = true) => {
    const p = P[pn]; if (!p) return;
    const ok = rawPart(pn).cut.slice(1).every(d => { const b = bboxOf([d]); return Math.abs(Math.min(b.w, b.h) - want) < 0.02; });
    if (!ok) fail(`${name}: ${pn} slot not ${want} mm wide`);
  };
  const rawPart = pn => raw.parts.find(q => q.name === pn);
  for (const p of raw.parts.filter(q => /^foot-/.test(q.name))) slotCheck(p.name, slotW);
  if (kind === 'blocks') {
    slotCheck('base', slotW);
    const cubes = raw.parts.filter(q => /^cube/.test(q.name)), bars = raw.parts.filter(q => /^bar\d-m/.test(q.name));
    if (cubes.length !== 12) fail(`${name}: ${cubes.length} cube sides`);
    const months = bars.map(q => +q.name.split('-m')[1]).sort((a, b) => a - b).join(',');
    if (months !== '1,2,3,4,5,6,7,8,9,10,11,12') fail(`${name}: month bars hold ${months}`);
  }
  if (kind === 'cube3d') {
    slotCheck('base', slotW);
    const cards = raw.parts.filter(q => /^card-/.test(q.name));
    if (cards.length !== 12) fail(`${name}: ${cards.length} cards`);
    const back = rawPart('back'), front = rawPart('front'), gap = 12 * t + 2;
    const fb = bboxOf(rawPart('base').cut.slice(1)); if (fb.h < gap) fail(`${name}: the card well is too narrow`);
    if (cards[0].w > front.w - 2 * t) fail(`${name}: cards wider than the space between the sides`);
  }
  if (kind === 'pegboard') {
    const hs = rawPart('front').cut.slice(1).map(d => bboxOf([d]));
    if (hs.length < 43 || hs.some(b => Math.abs(b.w - slotW) > 0.02 || Math.abs(b.h - slotW) > 0.02)) fail(`${name}: peg holes are not ${slotW} mm square (${hs.length})`);
    const st = rawPart('stem-1'); if (Math.abs(st.w - t) > 0.01) fail(`${name}: peg stem not ${t} mm`);
  }
  if (kind === 'slider') {
    // channel widths (cut) against the strips (cut): play of 0.8 mm less twice the kerf
    const sp = P.spacer, g = gapsAt(sp.cut, 3), strips = raw.parts.filter(q => /^strip-/.test(q.name)).map(q => bboxOf(q.cut.slice(0, 1)).w).sort((a, b) => a - b);
    const gs = g.slice().sort((a, b) => a - b);
    if (gs.length !== strips.length) fail(`${name}: ${gs.length} channels for ${strips.length} strips`);
    else gs.forEach((w, k) => { const play = w - strips[k]; if (play < 0.4 || play > 0.9) fail(`${name}: strip play ${play.toFixed(2)} mm`); });
    const back = rawPart('back'), front = rawPart('front'), spacer = rawPart('spacer');
    if (Math.abs(front.h - spacer.h) > 0.5) fail(`${name}: front and middle layer differ in height`);
  }
  // plates and fronts: one piece, no thin joins
  for (const pn of ['plate', 'front', 'back', 'spacer', 'plate-1']) {
    const p = P[pn]; if (!p) continue;
    const c = piecesOf(p.cut);
    if (c.n !== 1) fail(`${name}: ${pn} comes out in ${c.n} pieces`);
    else if (c.thin !== 1) fail(`${name}: ${pn} has a join thinner than 2 mm (${c.thin})`);
  }
  if (!raw.view?.layout?.length) fail(`${name}: no finished look`);
  if (i <= 30) {
    res.sheets.slice(0, 2).forEach((s, k) => png(s.svg.replace(/<\?xml[^>]*>/, ''), `${String(i).padStart(2, '0')}-${kind}-sheet${k + 1}.png`));
    try { const L = finishedLook(res, { t }); png(L.svg, `${String(i).padStart(2, '0')}-${kind}-look.png`, 700); } catch (e) { fail(`${name}: look ${e.message}`); }
  }
  console.log(`${bad ? '' : 'ok'} ${name}: ${raw.parts.length} parts, ${res.sheets.length} sheets, ${ms} ms`);
}

function piecesOf(ds, px = 3) {
  const rs = ds.flatMap(rings), b = bboxOf(ds), W = Math.ceil(b.w * px) + 4, H = Math.ceil(b.h * px) + 4;
  const edges = [];
  for (const r of rs) for (let k = 0; k < r.length; k++) { const p = r[k], q = r[(k + 1) % r.length]; edges.push([(p[0] - b.x0) * px + 2, (p[1] - b.y0) * px + 2, (q[0] - b.x0) * px + 2, (q[1] - b.y0) * px + 2]); }
  const m = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const sy = y + 0.5, xs = [];
    for (const [x0, y0, x1, y1] of edges) if ((y0 <= sy) !== (y1 <= sy)) xs.push(x0 + (sy - y0) * (x1 - x0) / (y1 - y0));
    xs.sort((a, c) => a - c);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.max(0, Math.ceil(xs[k] - 0.5)); x <= Math.min(W - 1, Math.ceil(xs[k + 1] - 0.5) - 1); x++) m[y * W + x] = 1;
  }
  const comps = (mm, minPx) => {
    const lab = new Int32Array(W * H).fill(-1), q = new Int32Array(W * H); let n = 0;
    for (let s = 0; s < W * H; s++) {
      if (!mm[s] || lab[s] >= 0) continue;
      let h = 0, tt = 0; q[tt++] = s; lab[s] = 0;
      while (h < tt) { const p = q[h++], x = p % W; for (const k of [p - 1, p + 1, p - W, p + W]) { if (k < 0 || k >= W * H || (k === p - 1 && x === 0) || (k === p + 1 && x === W - 1)) continue; if (mm[k] && lab[k] < 0) { lab[k] = 0; q[tt++] = k; } } }
      if (tt >= minPx) n++;
    }
    return n;
  };
  const dist = new Float32Array(W * H);
  for (let s = 0; s < W * H; s++) dist[s] = m[s] ? 1e9 : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = y * W + x; if (!dist[s]) continue; let d = dist[s]; if (x) d = Math.min(d, dist[s - 1] + 1); if (y) d = Math.min(d, dist[s - W] + 1); if (x && y) d = Math.min(d, dist[s - W - 1] + 1.414); if (y && x < W - 1) d = Math.min(d, dist[s - W + 1] + 1.414); dist[s] = d; }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const s = y * W + x; if (!dist[s]) continue; let d = dist[s]; if (x < W - 1) d = Math.min(d, dist[s + 1] + 1); if (y < H - 1) d = Math.min(d, dist[s + W] + 1); if (x < W - 1 && y < H - 1) d = Math.min(d, dist[s + W + 1] + 1.414); if (y < H - 1 && x) d = Math.min(d, dist[s + W - 1] + 1.414); dist[s] = d; }
  const e = new Uint8Array(W * H); for (let s = 0; s < W * H; s++) e[s] = dist[s] > 0.95 * px ? 1 : 0;
  return { n: comps(m, 5), thin: comps(e, px * px * 2) };
}

console.log(bad ? `cal2: ${bad} problem(s)` : 'cal2: all good');
process.exit(bad ? 1 : 0);
