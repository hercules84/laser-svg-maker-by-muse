// Serving tray: every handle x wall lace x base picture builds; every cut path is closed; sizes match the inside
// size plus the walls; holes in the walls keep 2 mm of wood (or more) between them and from the outline; the hand
// slot is where it should be; words in Arabic and Sureth shape; everything fits a 400 mm bed (and the default size
// fits 300 mm). Finished-look pictures go to /tmp/tray-preview/ to look at.
import fs from 'fs';
import { initText } from '../public/core/text.js';
import { trayParts, TRAY_HANDLES, TRAY_WALLS, TRAY_BASES } from '../public/core/tray.js';
import { finishProject } from '../public/core/projects.js';
import { finishedLook } from '../public/core/finished.js';
import { parsePath, flatten } from '../public/core/geom.js';

const here = new URL('.', import.meta.url).pathname;
const out = '/tmp/tray-preview/';
fs.mkdirSync(out, { recursive: true });
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
const ctx = { text: async (txt, key) => { const F = await T.font(key); const r = T.shape(F, txt, 50); return { d: r.d, bbox: r.bbox }; } };
let Resvg = null;
try { ({ Resvg } = await import(process.env.RESVG || '/tmp/nm/node_modules/@resvg/resvg-js/index.js')); } catch { console.log('(no resvg: previews skipped)'); }
const png = (svg, file, w = 900) => { if (Resvg) fs.writeFileSync(out + file, new Resvg(svg, { fitTo: { mode: 'width', value: w }, background: 'white' }).render().asPng()); };

let bad = 0, n = 0;
const fail = m => { console.log('FAIL', m); bad++; };
const rings = d => flatten(parsePath(d), 0.1).filter(r => r.length > 2);
const bbox = r => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of r) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return { x0, y0, x1, y1 }; };
function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, u = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
  return Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy);
}
function ringDist(A, B) {
  let m = Infinity;
  for (const p of A) for (let i = 0; i < B.length; i++) { const d = segDist(p, B[i], B[(i + 1) % B.length]); if (d < m) m = d; }
  for (const p of B) for (let i = 0; i < A.length; i++) { const d = segDist(p, A[i], A[(i + 1) % A.length]); if (d < m) m = d; }
  return m;
}
// smallest wood bridge in a piece: between any two holes, and between a hole and the outline
function minBridge(part) {
  const holes = part.cut.slice(1).flatMap(rings), outline = rings(part.cut[0]);
  const bs = holes.map(bbox); let m = Infinity;
  for (let i = 0; i < holes.length; i++) {
    for (let j = i + 1; j < holes.length; j++) {
      const a = bs[i], b = bs[j]; if (a.x0 > b.x1 + 3 || b.x0 > a.x1 + 3 || a.y0 > b.y1 + 3 || b.y0 > a.y1 + 3) continue;
      m = Math.min(m, ringDist(holes[i], holes[j]));
    }
    for (const o of outline) m = Math.min(m, ringDist(holes[i], o));
  }
  return m;
}

const t = 3, kerf = 0.1;
for (const handles of Object.keys(TRAY_HANDLES)) for (const wall of Object.keys(TRAY_WALLS)) for (const base of Object.keys(TRAY_BASES)) {
  const words = base === 'plain' || wall === 'stars' ? 'Welcome' : '', words2 = base === 'mandala' ? 'Andraws family' : '';
  const L = 260, W = 170, H = 40, rise = 32;
  const r = await trayParts({ L, W, H, handles, rise, wall, base, words, words2, font: 'lobster', font2: 'cinzel', t, kerf }, ctx);
  n++;
  const tag = `${handles}/${wall}/${base}`;
  const by = Object.fromEntries(r.parts.map(p => [p.name, p]));
  for (const nm of ['bottom', 'front', 'back', 'left', 'right']) if (!by[nm]) fail(`${tag}: no ${nm}`);
  for (const p of r.parts) for (const d of p.cut) if (!/Z\s*$/.test(d) || !d.startsWith('M')) fail(`${tag} ${p.name}: open cut path`);
  if (Math.abs(by.bottom.w - (L + 2 * t)) > 0.01 || Math.abs(by.bottom.h - (W + 2 * t)) > 0.01) fail(`${tag}: base ${by.bottom.w} x ${by.bottom.h}`);
  const R = handles === 'arch' ? rise : 0;
  if (Math.abs(by.left.h - (H + t + R)) > 0.01) fail(`${tag}: end wall height ${by.left.h}`);
  for (const p of [by.left, by.front]) {
    const ob = bbox(rings(p.cut[0]).flat());
    if (ob.x0 < -0.2 || ob.y0 < -0.2 || ob.x1 > p.w + 0.2 || ob.y1 > p.h + 0.2) fail(`${tag} ${p.name}: outline outside its box`);
    const mb = minBridge(p); if (mb < 2) fail(`${tag} ${p.name}: wood bridge ${mb.toFixed(2)} mm`);
  }
  if (wall !== 'none' && by.front.cut.length < 4) fail(`${tag}: front wall has no lace`);
  if (handles !== 'none') {
    const slot = rings(by.left.cut[1])[0], sb = bbox(slot);
    if (sb.x1 - sb.x0 < 40 || sb.y1 - sb.y0 < 14) fail(`${tag}: hand slot ${sb.x1 - sb.x0} x ${sb.y1 - sb.y0}`);
    if (Math.abs((sb.x0 + sb.x1) / 2 - by.left.w / 2) > 0.5) fail(`${tag}: slot not centred`);
  }
  if (!by.bottom.eng.length && base !== 'plain') fail(`${tag}: base has no picture`);
  if ((words || words2) && !by.bottom.engExact?.length) fail(`${tag}: words missing`);
  const res = finishProject({ parts: r.parts, notes: r.notes, steps: r.steps, view: r.view }, { bed: { w: 300, h: 300 } });
  if (res.warnings.some(w => /fit|big/i.test(w))) fail(`${tag}: ${res.warnings.join(' ')}`);
  if (wall === 'leaves' || (handles === 'arch' && base === 'mandala') || (handles === 'slot' && wall === 'vines' && base === 'floral') || (handles === 'none' && wall === 'lattice' && base === 'border')) {
    const look = finishedLook(res); if (!look?.svg) fail(`${tag}: no finished look`); else png(look.svg, `${handles}-${wall}-${base}.png`);
    png(res.sheets[0].svg.replace(/<\?xml[^>]*>/, ''), `sheet-${handles}-${wall}-${base}.png`, 700);
  }
}
// tall walls (two rows of lace), a small tray, a big tray for the 400 mm bed, and other scripts
for (const [o, tag] of [[{ H: 90, wall: 'stars' }, 'tall stars'], [{ H: 90, wall: 'vines' }, 'tall vines'], [{ H: 90, wall: 'leaves' }, 'tall leaves'], [{ H: 70, wall: 'hearts' }, 'tall hearts'], [{ H: 80, wall: 'waves' }, 'tall waves'],
  [{ L: 120, W: 80, H: 25, wall: 'lattice', handles: 'slot' }, 'small'], [{ L: 380, W: 260, H: 50, wall: 'leaves', base: 'floral' }, 'big'],
  [{ words: 'أهلاً وسهلاً', words2: 'عائلة اندراوس', base: 'leaves' }, 'arabic'], [{ words: 'ܫܠܵܡܵܐ', base: 'mandala' }, 'sureth']]) {
  const r = await trayParts({ L: 260, W: 170, H: 40, handles: 'arch', wall: 'leaves', base: 'border', t, kerf, font: 'lobster', ...o }, ctx);
  n++;
  for (const p of r.parts) { for (const d of p.cut) if (!/Z\s*$/.test(d)) fail(`${tag} ${p.name}: open path`); }
  for (const p of r.parts.filter(p => p.name !== 'bottom')) { const mb = minBridge(p); if (mb < 2) fail(`${tag} ${p.name}: wood bridge ${mb.toFixed(2)} mm`); }
  if (o.words && !r.parts[0].engExact?.length) fail(`${tag}: words did not shape`);
  const res = finishProject({ parts: r.parts, notes: r.notes, steps: r.steps, view: r.view }, { bed: { w: 400, h: 400 } });
  if (res.warnings.some(w => /fit|big/i.test(w))) fail(`${tag}: ${res.warnings.join(' ')}`);
  if (tag === 'small' && r.notes.some(s => /hand slot/.test(s))) console.log('  (small tray: ' + r.notes.find(s => /hand slot/.test(s)) + ')');
  const look = finishedLook(res); png(look.svg, `extra-${tag.replace(/\s/g, '-')}.png`);
  if (/tall|big|arabic/.test(tag)) png(res.sheets[0].svg.replace(/<\?xml[^>]*>/, ''), `sheet-extra-${tag.replace(/\s/g, '-')}.png`, 700);
}
console.log(bad ? `tray: ${bad} problems in ${n} builds` : `tray: all good (${n} builds)`);
process.exit(bad ? 1 : 0);
