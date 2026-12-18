// Checks for public/core/laserjob.js: DXF, job order, G-code with tabs, perforation, lead-in and anchors,
// stats, preview, material test card and focus test.
import { MACHINES } from '../public/core/machine.js';
import { MATERIALS, withMaterial, toDXF, optimizeJob, toGcodePlus, jobStats, previewPath, testGrid, focusTest, numberRings } from '../public/core/laserjob.js';

let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } };
const rect = (x, y, w, h) => ({ pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], closed: true });
const circle = (cx, cy, r, n = 48) => ({ pts: Array.from({ length: n + 1 }, (_, i) => [cx + r * Math.cos(i / n * 2 * Math.PI), cy + r * Math.sin(i / n * 2 * Math.PI)]), closed: true });
// two pieces, each with a hole, plus a hole far away listed first, an open score line and an engraved square
const job = {
  W: 200, H: 120, engRule: 'evenodd', raster: null,
  eng: [rect(20, 20, 30, 20)],
  score: [{ pts: [[10, 100], [190, 100]], closed: false }],
  cut: [rect(5, 5, 90, 80), circle(150, 40, 10), rect(105, 5, 90, 80), circle(50, 60, 8)],
};
const m = withMaterial(MACHINES.x20pro, 'birch3');

// ---- materials
ok(Object.keys(MATERIALS).length >= 10, 'ten materials');
for (const [k, v] of Object.entries(MATERIALS)) ok(v.label && v.engrave && /test first/i.test(v.note), 'material ' + k);
ok(withMaterial(MACHINES.x20pro, 'slate').cut.passes === 0, 'slate cuts nothing');

// ---- DXF
const dxf = toDXF(job);
for (const w of ['SECTION', 'ENTITIES', 'EOF', 'AC1009', 'POLYLINE', 'SEQEND', 'LINE', 'CUT', 'ENGRAVE', 'SCORE']) ok(dxf.includes(w), 'dxf has ' + w);
ok(!/LWPOLYLINE/.test(dxf), 'dxf has no LWPOLYLINE');
ok(dxf.trim().endsWith('EOF'), 'dxf ends with EOF');
// y flipped: the engraved rect at y 20..40 becomes 80..100
ok(/\r\n20\r\n100\r\n/.test(dxf) && /\r\n20\r\n80\r\n/.test(dxf), 'dxf y flipped');

// ---- optimize: every hole before the outline holding it
const oj = optimizeJob(job);
const idx = pred => oj.cut.findIndex(pred);
const holeA = idx(r => Math.abs(r.pts[0][0] - 50) < 9 && Math.abs(r.pts[0][1] - 60) < 9);
const outA = idx(r => r.pts.length <= 5 && r.pts.every(p => p[0] < 100));
const holeB = idx(r => Math.abs(r.pts[0][0] - 150) < 11 && Math.abs(r.pts[0][1] - 40) < 11);
const outB = idx(r => r.pts.length <= 5 && r.pts.every(p => p[0] > 100));
ok(holeA >= 0 && outA >= 0 && holeA < outA, `hole A before outline A (${holeA}, ${outA})`);
ok(holeB >= 0 && outB >= 0 && holeB < outB, `hole B before outline B (${holeB}, ${outB})`);
ok(oj.cut.find(r => r.depth === 1), 'depth set on holes');

// ---- G-code checks
function checkGcode(text, label) {
  let power = 0, laserOn = false, z = 0, gapMoves = 0;
  for (const raw of text.split('\n')) {
    const l = raw.split(';')[0].trim(); if (!l) continue;
    const S = l.match(/S(\d+)/); if (S) power = +S[1];
    if (/^M[34]/.test(l)) laserOn = true;
    if (/^M5/.test(l)) laserOn = false;
    if (/^G0\b/.test(l)) { ok(power === 0 || !laserOn, `${label}: G0 with power on: ${l}`); gapMoves++; }
  }
  return gapMoves;
}
const plain = toGcodePlus(job, m, {});
const g0plain = checkGcode(plain.text, 'plain');
ok(/^M4 S0$/m.test(plain.text) && /G92 X0 Y0/.test(plain.text) && /M2/.test(plain.text), 'plain header/footer');
ok(plain.seconds > 0, 'plain time');

const tabbed = toGcodePlus(job, m, { tabs: { count: 4, sizeMM: 1 } });
const g0tabs = checkGcode(tabbed.text, 'tabs');
ok(g0tabs >= g0plain + 8, `tabs add G0 gaps (${g0plain} -> ${g0tabs})`); // 2 outlines × 4 tabs
// a tab gap: the G0 right after a burn must be short (≈ 1 mm)
{
  const lines = tabbed.text.split('\n'); let prev = null, short = 0;
  for (const l of lines) {
    const mm = l.match(/^G([01]) X(-?[\d.]+) Y(-?[\d.]+)/);
    if (mm) { const p = [+mm[2], +mm[3]]; if (mm[1] === '0' && prev && Math.hypot(p[0] - prev[0], p[1] - prev[1]) < 1.2 && Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 0.8) short++; prev = p; }
  }
  ok(short >= 8, `tab gaps are 1 mm G0 moves (${short})`);
}
// holes get no tabs: count gaps on the circle cut (depth 1) = none -> total short gaps exactly 8
const perf = toGcodePlus({ ...job, cut: [], eng: [] }, m, { perforate: { cutMM: 3, skipMM: 2, on: 'score' } });
const g0perf = checkGcode(perf.text, 'perforate');
ok(g0perf >= 30, `perforation adds many G0 skips (${g0perf})`);
const lead = toGcodePlus(job, m, { leadInMM: 2 });
checkGcode(lead.text, 'lead-in');
ok(lead.lines > plain.lines, 'lead-in adds moves');
const z = toGcodePlus(job, { ...m, cut: { ...m.cut, passes: 3 } }, { zStepMM: 0.5 });
ok((z.text.match(/G0 Z-0.5/g) || []).length === 2 * 4, 'z step twice per cut');
const m3 = toGcodePlus(job, m, { dynamic: false });
ok(/^M3 S0$/m.test(m3.text) && !/^M4/m.test(m3.text), 'M3 option');
const cross = toGcodePlus(job, m, { crossHatch: true });
ok(cross.lines > plain.lines && /cross-hatch/.test(cross.text), 'cross-hatch');
checkGcode(cross.text, 'cross');
// anchors: centre anchor makes the engraved square's coordinates relative to the job centre
const cen = toGcodePlus(job, m, { anchor: 'c' });
ok(/X-\d/.test(cen.text) && /Y-\d/.test(cen.text), 'centre anchor gives negative coordinates');
const tr = toGcodePlus(job, m, { anchor: 'tr' });
{ const xs = [...tr.text.matchAll(/X(-?[\d.]+)/g)].map(a => +a[1]); ok(Math.max(...xs) <= 0.01 + 1.5, 'top-right anchor: all X <= 0 (overscan aside)'); }
const home = toGcodePlus(job, m, { origin: 'home', anchor: 'c' });
ok(!/G92 X0/.test(home.text), 'home origin has no G92');

// ---- stats and preview
const st = jobStats(job, m);
ok(st.cutMM > 0 && st.engraveMM > 0 && st.travelMM > 0 && st.seconds > 0 && st.minutesText, 'stats ' + JSON.stringify(st));
const pv = previewPath(job);
ok(pv.travel.startsWith('M') && pv.order.length === 1 + 1 + 4 && pv.travelMM > 0, 'preview path');

// ---- test grid and focus
for (const mode of ['engrave', 'cut']) {
  const tg = testGrid({ material: 'birch3', m: MACHINES.x20pro, mode });
  ok(/^<\?xml/.test(tg.svg) && /<\/svg>\s*$/.test(tg.svg) && (tg.svg.match(/<g /g) || []).length === (tg.svg.match(/<\/g>/g) || []).length, 'grid svg ' + mode);
  ok(tg.cells.length === 25 && tg.W > 60 && tg.H > 60, 'grid size ' + mode);
  ok(new Set(tg.cells.map(c => c.power)).size === 5 && new Set(tg.cells.map(c => c.speed)).size === 5, 'grid settings ' + mode);
  checkGcode(tg.gcode, 'grid ' + mode);
  ok(/G92 X0 Y0/.test(tg.gcode) && /M2/.test(tg.gcode) && (tg.gcode.match(/; square/g) || []).length === 25, 'grid gcode ' + mode);
  ok(toDXF(tg.job).includes('EOF'), 'grid job to dxf');
}
const ft = focusTest({ m: MACHINES.x20pro });
ok(/<svg/.test(ft.svg) && ft.job.score.length === 12 && /M2/.test(ft.gcode), 'focus test');
checkGcode(ft.gcode, 'focus');
const fz = focusTest({ useZ: true, count: 6 });
ok((fz.gcode.match(/G0 Z/g) || []).length === 7, 'focus with Z');
ok(numberRings('1234567890', 0, 0).length > 30, 'number font');

console.log(fails ? `laserjob: ${fails} failed` : 'laserjob: all good');
process.exit(fails ? 1 : 0);
