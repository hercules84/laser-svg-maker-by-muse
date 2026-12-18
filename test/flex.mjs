// Builds a flexible box for every shape and checks the pieces. Previews go to /tmp/flex/<kind>.svg
import { mkdirSync, writeFileSync } from 'node:fs';
import { FLEX_SHAPES, flexShape, flexBox, outlineFromDs, polyArea, polyLength } from '../public/core/flex.js';
import { bboxOf } from '../public/core/text.js';

mkdirSync('/tmp/flex', { recursive: true });
let fail = 0;
const check = (ok, msg) => { if (!ok) { fail++; console.log('  FAIL', msg); } };

function minRadius(p) {
  // smallest circumradius over 3 points about 3 mm apart (rough curvature check)
  const n = p.length, step = 3; let min = Infinity;
  for (let i = 0; i < n; i++) {
    const a = p[(i - step + n) % n], b = p[i], c = p[(i + step) % n];
    const ab = Math.hypot(b[0] - a[0], b[1] - a[1]), bc = Math.hypot(c[0] - b[0], c[1] - b[1]), ca = Math.hypot(a[0] - c[0], a[1] - c[1]);
    const area2 = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    if (area2 < 1e-6) continue;
    const R = ab * bc * ca / (2 * area2); if (R < min) min = R;
  }
  return min;
}

function preview(name, box) {
  const show = box.parts.filter(p => ['bottom', 'lid', 'lid-lip', 'wall-1'].includes(p.name));
  let y = 5, body = '', W = 0;
  for (const p of show) {
    body += `<g transform="translate(5 ${y})"><path d="${p.cut.join('')}" fill="none" stroke="#ff0000" stroke-width="0.3"/>` +
      (p.artRect ? `<rect x="${p.artRect.x0}" y="${p.artRect.y0}" width="${p.artRect.x1 - p.artRect.x0}" height="${p.artRect.y1 - p.artRect.y0}" fill="none" stroke="#0000ff" stroke-width="0.3"/>` : '') + '</g>';
    y += p.h + 8; W = Math.max(W, p.w + 10);
  }
  writeFileSync(`/tmp/flex/${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${y}mm" viewBox="0 0 ${W} ${y}">${body}</svg>`);
}

function testBox(name, pts, H = 60) {
  const t0 = Date.now(), box = flexBox({ pts, H });
  for (const p of box.parts) {
    const b = bboxOf(p.cut);
    check(b && b.x0 > -0.6 && b.y0 > -0.6 && b.x1 < p.w + 0.6 && b.y1 < p.h + 0.6, `${name} ${p.name} outside its box ${JSON.stringify(b)} w=${p.w} h=${p.h}`);
    if (p.artRect) check(p.artRect.x1 > p.artRect.x0 && p.artRect.y1 > p.artRect.y0, `${name} ${p.name} empty artRect`);
  }
  const lid = box.parts.find(p => p.name === 'lid'), bot = box.parts.find(p => p.name === 'bottom'), lip = box.parts.find(p => p.name === 'lid-lip');
  check(Math.abs(lid.w - bot.w - 2 * 3.3) < 0.5, `${name} lid width ${lid.w} vs bottom ${bot.w}`);
  check(Math.abs(bot.w - lip.w - 0.6) < 0.4, `${name} lip width ${lip.w} vs bottom ${bot.w}`);
  const wall = box.parts.filter(p => p.name.startsWith('wall'));
  check(wall.every(w => w.w <= 380.01), `${name} strip too long`);
  preview(name, box);
  return { box, ms: Date.now() - t0 };
}

for (const kind of Object.keys(FLEX_SHAPES)) {
  const pts = flexShape(kind, 100);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
  check(Math.abs(w - 100) < 0.6, `${kind} width ${w}`);
  check(Math.min(...xs) > -0.01 && Math.min(...ys) > -0.01, `${kind} not at 0,0`);
  check(polyArea(pts) > 0, `${kind} orientation`);
  const rmin = minRadius(pts);
  const { box, ms } = testBox(kind, pts);
  console.log(`${kind.padEnd(9)} ${w.toFixed(1)} x ${h.toFixed(1)}  pts ${pts.length}  minR~${rmin.toFixed(1)}  perim ${box.perimeter}  strips ${box.strips}  hinge cols ${box.hinge.columns}  ${ms} ms`);
  check(rmin > 4.5, `${kind} tight corner r=${rmin.toFixed(1)}`);
}

// stretched height
{ const p = flexShape('oval', 120, 50), ys = p.map(q => q[1]); check(Math.abs(Math.max(...ys) - 50) < 0.6, 'oval Hs'); }

// glyph-like paths: an L, an O with a hole, and two pieces (i with its dot)
const L = 'M0 0L20 0L20 80L60 80L60 100L0 100Z';
const O = 'M50 0C77.6 0 100 22.4 100 50C100 77.6 77.6 100 50 100C22.4 100 0 77.6 0 50C0 22.4 22.4 0 50 0Z M50 25C36.2 25 25 36.2 25 50C25 63.8 36.2 75 50 75C63.8 75 75 63.8 75 50C75 36.2 63.8 25 50 25Z';
const I = ['M0 30L20 30L20 100L0 100Z', 'M2 0L18 0L18 16L2 16Z'];
for (const [name, ds] of [['glyph-L', [L]], ['glyph-O', [O]], ['glyph-i', I]]) {
  const pts = outlineFromDs(ds, 6);
  check(pts && pts.length > 20, `${name} outline`);
  const rmin = minRadius(pts);
  const { box } = testBox(name, pts, 50);
  console.log(`${name.padEnd(9)} pts ${pts.length} perim ${box.perimeter} minR~${rmin.toFixed(1)} len ${polyLength(pts).toFixed(1)}`);
}

// long wall splits
{ const box = flexBox({ pts: flexShape('round', 250), H: 80 }); check(box.strips >= 3, 'big round splits'); console.log('round 250: strips', box.strips, 'each', box.stripLength, 'parts', box.parts.map(p => p.name).join(' ')); }

console.log(fail ? `${fail} problem(s)` : 'flex: all good');
process.exit(fail ? 1 : 0);
