// Gears and bendy panels: gears have the right tooth count and a simple (non-crossing) outline; a pair turns through
// a whole tooth without the teeth running into each other and sits at m (z1 + z2) / 2 on the plate; decor chains mesh
// pair by pair and never touch other gears; hinge cuts stay inside the panel and the band with >= 2 mm wood to the edge.
// Previews go to /tmp/mech-preview/.
import fs from 'fs';
import { initText } from '../public/core/text.js';
import { mechParts, gearOutline, gearDims, hingeCuts, decorLayout, MECH_HINGES, MECH_HUBS, MECH_BORES } from '../public/core/mech.js';
import { finishProject } from '../public/core/projects.js';
import { finishedLook } from '../public/core/finished.js';
import { parsePath, flatten } from '../public/core/geom.js';

const here = new URL('.', import.meta.url).pathname;
const out = '/tmp/mech-preview/';
fs.mkdirSync(out, { recursive: true });
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
const ctx = { text: async (txt, key) => { const F = await T.font(key); const r = T.shape(F, txt, 50); return { d: r.d, bbox: r.bbox }; } };
let Resvg = null;
try { ({ Resvg } = await import(process.env.RESVG || '/tmp/nm/node_modules/@resvg/resvg-js/index.js')); } catch { console.log('(no resvg: previews skipped)'); }
const png = (svg, file, w = 900) => { if (Resvg) fs.writeFileSync(out + file, new Resvg(svg, { fitTo: { mode: 'width', value: w }, background: 'white' }).render().asPng()); };

let bad = 0, n = 0;
const fail = m => { console.log('FAIL', m); bad++; };
// every point of an M/L path (hinge cuts are often 2-point open lines, which flatten() leaves out)
const ptsOf = d => { const v = d.match(/-?[\d.]+/g).map(Number), o = []; for (let i = 0; i + 1 < v.length; i += 2) o.push([v[i], v[i + 1]]); return o; };
const ringsOf = d => flatten(parsePath(d), 0.05).filter(r => r.length > 2);
function inside(p, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) c = !c; } return c; }
function segDist(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, u = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0; return Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy); }
function distToPoly(p, poly) { let m = Infinity; for (let i = 0; i < poly.length; i++) m = Math.min(m, segDist(p, poly[i], poly[(i + 1) % poly.length])); return m; }

// ---- single gears: tooth count and a star-shaped (simple) outline
for (const z of [8, 10, 12, 17, 24, 40, 80]) for (const m of [1.5, 3, 5]) {
  if (m * (z + 2) > 390) continue;
  n++;
  const d = gearDims(z, m), ring = ringsOf(gearOutline(z, m))[0];
  let crossings = 0, prevA = null, total = 0;
  for (let i = 0; i < ring.length; i++) {
    const r0 = Math.hypot(...ring[i]), r1 = Math.hypot(...ring[(i + 1) % ring.length]);
    if (r0 < d.rp && r1 >= d.rp) crossings++;
    const a = Math.atan2(ring[i][1], ring[i][0]);
    if (prevA !== null) { let da = a - prevA; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; if (da < -0.003 / Math.hypot(...ring[i])) fail(`z${z} m${m}: outline turns back at point ${i} by ${da}`); total += da; }
    prevA = a;
    if (r0 > d.ra + 1e-3 || r0 < Math.min(d.rf, d.rb) - 1e-3) fail(`z${z} m${m}: point outside ra/rf (${r0})`);
  }
  if (crossings !== z) fail(`z${z} m${m}: ${crossings} teeth, want ${z}`);
  if (Math.abs(total - 2 * Math.PI) > 0.2) fail(`z${z} m${m}: outline wraps ${total}`);
}

// ---- a pair turns a whole tooth without running into each other
for (const [z1, z2, m] of [[24, 12, 3], [30, 18, 2], [40, 20, 2.5], [16, 16, 4], [50, 10, 2]]) {
  n++;
  const a = m * (z1 + z2) / 2;
  let minGap = Infinity, worst = 0;
  for (let s = 0; s < 12; s++) {
    const dl = 2 * Math.PI / z1 * s / 12;
    const A = ringsOf(gearOutline(z1, m, { phase: dl }))[0];
    const B = ringsOf(gearOutline(z2, m, { cx: a, phase: Math.PI + Math.PI / z2 - dl * z1 / z2 }))[0];
    for (const p of A) if (Math.hypot(p[0] - a, p[1]) < gearDims(z2, m).ra + 0.5) { if (inside(p, B)) worst = Math.max(worst, distToPoly(p, B)); else minGap = Math.min(minGap, distToPoly(p, B)); }
  }
  if (worst > 0.02) fail(`pair ${z1}/${z2} m${m}: teeth overlap by ${worst.toFixed(3)} mm`);
  if (minGap > 0.6) fail(`pair ${z1}/${z2} m${m}: teeth never come close (${minGap.toFixed(2)} mm): not meshing`);
  const r = await mechParts({ kind: 'gear', teeth: z1, teeth2: z2, module: m, pair: true, bore: 6, boreKind: 'round', hub: 'spokes', name: 'Saleem', font: 'cinzel', t: 3 }, ctx);
  if (Math.abs(r.fit.dist - a) > 1e-9) fail('fit dist');
  const plate = r.parts.find(p => p.name === 'plate');
  const holes = plate.cut.slice(1).map(d => { const rr = ringsOf(d)[0]; const xs = rr.map(p => p[0]); return (Math.min(...xs) + Math.max(...xs)) / 2; });
  if (Math.abs(holes[1] - holes[0] - a) > 0.01) fail(`pair ${z1}/${z2}: plate holes ${holes[1] - holes[0]} apart, want ${a}`);
  if (!r.parts[0].eng.length) fail(`pair ${z1}/${z2}: name not engraved`);
  const res = finishProject(r, { bed: { w: 400, h: 400 } });
  if (z1 === 24) { png(res.sheets[0].svg, 'pair-sheet.png'); png(finishedLook({ ...res, view: { kind: 'flat', ...r.view } }).svg || '', 'pair-look.png'); }
}

// ---- all hub and bore options build, fit, closed outlines
for (const hub of Object.keys(MECH_HUBS)) for (const boreKind of Object.keys(MECH_BORES)) {
  n++;
  const r = await mechParts({ kind: 'gear', teeth: 36, module: 3, hub, boreKind, bore: 8, t: 3 }, ctx);
  for (const p of r.parts) { if (p.w > 400 || p.h > 400) fail(`${hub}/${boreKind}: too big`); for (const d of p.cut) if (!/Z\s*$/.test(d)) fail(`${hub}/${boreKind}: open path`); }
  const cuts = r.parts[0].cut.length;
  if (hub !== 'solid' && cuts < (boreKind === 'none' ? 2 : 3)) fail(`${hub}/${boreKind}: no hub cut-outs`);
}

// ---- decor chains
for (const decor of ['gears', 'clock']) for (const count of [3, 4, 5]) for (const size of [200, 300, 390]) {
  n++;
  const r = await mechParts({ kind: 'decor', decor, count, size, bore: 4, name: 'Andraws', font: 'cinzel', t: 3 }, ctx);
  const L = r.fit.layout, m = r.fit.m;
  if (L.length !== count) fail(`decor ${decor}/${count}/${size}: ${L.length} gears`);
  for (let i = 1; i < L.length; i++) {
    const dd = Math.hypot(L[i].x - L[i - 1].x, L[i].y - L[i - 1].y), want = m * (L[i].z + L[i - 1].z) / 2;
    if (Math.abs(dd - want) > 1e-6) fail(`decor: gears ${i - 1}/${i} at ${dd}, want ${want}`);
    for (let j = 0; j < i - 1; j++) if (Math.hypot(L[i].x - L[j].x, L[i].y - L[j].y) < gearDims(L[i].z, m).ra + gearDims(L[j].z, m).ra + 2) fail(`decor: gears ${j} and ${i} touch`);
  }
  // actual teeth of each neighbour pair don't overlap
  for (let i = 1; i < L.length; i++) {
    const A = ringsOf(gearOutline(L[i - 1].z, m, { cx: L[i - 1].x, cy: L[i - 1].y, phase: L[i - 1].phase }))[0];
    const B = ringsOf(gearOutline(L[i].z, m, { cx: L[i].x, cy: L[i].y, phase: L[i].phase }))[0];
    let worst = 0; for (const p of A) if (inside(p, B)) worst = Math.max(worst, distToPoly(p, B));
    if (worst > 0.02) fail(`decor ${decor}/${count}: gears ${i - 1}/${i} overlap ${worst.toFixed(3)}`);
  }
  const back = r.parts.find(p => p.name === 'back');
  if (back.w > size + 0.01 || back.h > size + 0.01) fail(`decor ${decor}/${count}/${size}: plate ${back.w} x ${back.h}`);
  if (back.cut.length !== count + 2) fail(`decor: plate holes ${back.cut.length - 2}`);
  if (decor === 'clock' && !r.parts.find(p => p.name === 'gear-1').eng.length) fail('clock: no hour marks');
  if (count === 4 && size === 300) { const res = finishProject(r, { bed: { w: 400, h: 400 } }); png(res.sheets[0].svg, `decor-${decor}-sheet.png`); png(finishedLook({ ...res, view: { kind: 'flat', ...r.view } }).svg || '', `decor-${decor}-look.png`); }
}

// ---- hinge panels: every pattern, inside the frame and the band
for (const pattern of Object.keys(MECH_HINGES)) for (const zone of ['band', 'full']) for (const [W, H] of [[200, 120], [80, 60], [390, 300]]) {
  n++;
  const r = await mechParts({ kind: 'hinge', pattern, zone, W, H, band: 60, L: 18, gap: 3, pitch: 2.5, t: 3 }, ctx);
  const p = r.parts[0], f = r.fit;
  if (p.cut.length < 3) fail(`hinge ${pattern}/${zone}/${W}: only ${p.cut.length - 1} cuts`);
  for (const d of p.cut.slice(1)) for (const [x, y] of ptsOf(d)) {
    if (x < 2 || y < 2 || x > W - 2 || y > H - 2) { fail(`hinge ${pattern}/${zone}/${W}: cut at ${x.toFixed(1)},${y.toFixed(1)} within 2 mm of the edge`); break; }
    if (x < f.x0 - 3 || x > f.x1 + 3) { fail(`hinge ${pattern}/${zone}/${W}: cut at x ${x.toFixed(1)} outside the band ${f.x0}-${f.x1}`); break; }
  }
  // neighbouring holes of closed patterns keep about 2 mm of wood
  if (!f.open && W === 200 && zone === 'band') {
    const rings = p.cut.slice(1).map(d => ringsOf(d)[0]); let m = Infinity;
    for (let i = 0; i < rings.length; i++) for (let j = i + 1; j < rings.length; j++) {
      const a = rings[i][0], b = rings[j][0]; if (Math.abs(a[0] - b[0]) > 12 || Math.abs(a[1] - b[1]) > 40) continue;
      for (const q of rings[i]) m = Math.min(m, distToPoly(q, rings[j]));
    }
    if (m < 1.95) fail(`hinge ${pattern}: holes only ${m.toFixed(2)} mm apart`);
  }
  if (W === 200 && zone === 'band') { const res = finishProject(r, { bed: { w: 400, h: 400 } }); png(res.sheets[0].svg, `hinge-${pattern}.png`, 700); }
}
console.log(bad ? `${bad} problems in ${n} checks` : `mech OK (${n} checks)`);
process.exit(bad ? 1 : 0);
