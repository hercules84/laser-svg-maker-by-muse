// Editable Christmas ornament templates: name bands, big script names, little scenes, family photo plates,
// baubles with a bow and layered 3D ornaments. Every drawing here is our own, made in code.
// Pieces are built as masks (so a front object can have a thin gap around it, holes can be punched, and
// loose bits are dropped), then traced into one clean cut outline per piece. Text goes in as vector paths.
import * as M from './mask.js';
import { traceField, ringsToPath } from './trace.js';
import { rasterizePaths, moveD, circleD, ellipseD, roundRectD, parsePath, transformCmds, cmdsToD, flatten, ringArea } from './geom.js';
import { bboxOf } from './text.js';

export const XORN_STYLES = {
  nameband: 'Name on a band, snowflakes above and below',
  script: 'Big script name across the circle',
  scene: 'Scene with the name on a band',
  family: 'Family photo ornament (words, year, photo)',
  bauble: 'Bauble with bow, words, trees and snowflakes',
  layered: 'Layered 3D ornament (4 layers)',
};
export const XORN_SCENES = {
  deer: 'Deer, mountains and pines under a star',
  sleigh: 'Santa sleigh and reindeer over the trees',
  village: 'Snowy village and church',
  nativity: 'Nativity under the star',
  forest: 'Pine forest and star',
  snowman: 'Snowman family',
  church: 'Church in the snow with pines',
};
export const XORN_TOPS = { none: 'Plain loop', bow: 'Bow', star: 'Star', holly: 'Holly leaves', 'bauble-cap': 'Bauble cap' };

// ---------------- small drawing helpers (100 x 100 box, y down) ----------------
const f2 = v => +v.toFixed(2);
const P = pts => 'M' + pts.map(([x, y]) => `${f2(x)} ${f2(y)}`).join('L') + 'Z';
const Prev = pts => P(pts.slice().reverse());
const R = (x0, y0, x1, y1) => P([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
const C = (cx, cy, r) => circleD(cx, cy, r);
const Crev = (cx, cy, r) => Prev(arcPts(cx, cy, r, r, 0, Math.PI * 2, 48));
const E = (cx, cy, rx, ry) => ellipseD(cx, cy, rx, ry);
function arcPts(cx, cy, rx, ry, a0, a1, n = 24) { const p = []; for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * i / n; p.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); } return p; }
function rotPts(pts, a, cx, cy) { const c = Math.cos(a), s = Math.sin(a); return pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]); }
function starPts(n, ro, ri, cx, cy, a0 = -Math.PI / 2) { const p = []; for (let i = 0; i < 2 * n; i++) { const a = a0 + Math.PI * i / n, r = i % 2 ? ri : ro; p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return p; }
// thick polyline: one quad per segment and a disc at every joint
function stroke(pts, w) {
  const out = [], h = w / 2;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L * h, ny = (x1 - x0) / L * h;
    out.push(P([[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]]));
  }
  for (const [x, y] of pts) out.push(C(x, y, h));
  return out;
}
// smooth curve through points (Catmull-Rom), sampled
function spline(pts, n = 8) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(j => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3))); }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
// an outline with holes: each hole is wound against the outline, so it stays open under the non-zero rule
function withHoles(outer, ...holes) {
  const ringsOf = d => flatten(parsePath(d), 0.2);
  const sign = Math.sign(ringsOf(outer).reduce((a, r) => Math.abs(ringArea(r)) > Math.abs(a) ? ringArea(r) : a, 0)) || 1;
  return outer + holes.flatMap(h => (typeof h === 'string' ? ringsOf(h) : [h])).map(r => P(Math.sign(ringArea(r)) === sign ? r.slice().reverse() : r)).join('');
}
const xf = (ds, m) => ds.map(d => cmdsToD(transformCmds(parsePath(d), m)));
// place art drawn in a box (bx0,by0,bw,bh) so that it fills rect, keeping proportions; align bottom or centre
function fitBox(ds, box, rect, align = 'bottom') {
  const k = Math.min((rect.x1 - rect.x0) / box.w, (rect.y1 - rect.y0) / box.h);
  const x = (rect.x0 + rect.x1) / 2 - box.w * k / 2 - box.x * k;
  const y = align === 'bottom' ? rect.y1 - box.h * k - box.y * k : (rect.y0 + rect.y1) / 2 - box.h * k / 2 - box.y * k;
  return { ds: moveD(ds, x, y, k), k, x, y };
}
const at = (ds, x, y, k) => moveD(ds, x, y, k); // art from its 100-box: top-left at (x,y), scale k

// ---------------- our own drawings ----------------
// snowflake: 6 arms with two pairs of side branches. arm = arm width as a share of the radius.
function flake(cx, cy, r, arm = 0.2, a0 = -Math.PI / 2) {
  const out = [P(arcPts(cx, cy, r * 0.27, r * 0.27, a0, a0 + Math.PI * 2, 6))];
  const w = r * arm, bw = w * 0.85;
  for (let k = 0; k < 6; k++) {
    const a = a0 + k * Math.PI / 3, ca = Math.cos(a), sa = Math.sin(a), px = -sa, py = ca;
    const pt = (t, o) => [cx + ca * t + px * o, cy + sa * t + py * o];
    out.push(P([pt(0, -w / 2), pt(r * 0.86, -w / 2), pt(r, 0), pt(r * 0.86, w / 2), pt(0, w / 2)]));
    for (const [t, L] of [[0.5, 0.25], [0.74, 0.15]]) for (const sg of [-1, 1]) {
      const b = a + sg * Math.PI / 4, cb = Math.cos(b), sb = Math.sin(b), qx = -sb, qy = cb;
      const [bx, by] = pt(r * t, 0), q = (u, o) => [bx + cb * u + qx * o, by + sb * u + qy * o];
      out.push(P([q(-bw, -bw / 2), q(r * L, -bw / 2), q(r * L + bw * 0.4, 0), q(r * L, bw / 2), q(-bw, bw / 2)]));
    }
  }
  return out;
}
// spruce: tiered, with drooping tips. In the 100 box: apex (50,top), trunk to y=bottom.
function spruce(cx = 50, top = 3, bottom = 98, w = 64, tiers = 5, trunk = 0.13) {
  const h = bottom - top, foot = top + h * 0.86, right = [];
  for (let i = 0; i < tiers; i++) {
    const yb = top + (foot - top) * (i + 1) / tiers, hw = w / 2 * (0.32 + 0.68 * (i + 1) / tiers);
    const yt = i ? top + (foot - top) * i / tiers + h * 0.01 : null, inw = i ? w / 2 * (0.32 + 0.68 * i / tiers) * 0.55 : 0;
    if (i) right.push([cx + inw, yt]);
    right.push([cx + hw * 0.7, yb - h * 0.035], [cx + hw, yb + h * 0.012]);
  }
  const tw = w * trunk / 2, pts = [[cx, top], ...right, [cx + tw, foot], [cx + tw, bottom], [cx - tw, bottom], [cx - tw, foot], ...right.slice().reverse().map(([x, y]) => [2 * cx - x, y])];
  return [P(pts)];
}
function deer() {
  // stag standing, facing left
  const d = [];
  d.push('M33 49C36 41 50 39 63 40C74 41 84 42 86 50C88 58 84 65 78 67L40 67C34 65 31 57 33 49Z'); // body
  d.push(P([[33, 54], [46, 45], [33, 22], [22, 25]]));                                          // neck
  d.push(P([[30, 15], [37, 21], [33, 30], [19, 34], [7, 34], [5, 29], [17, 23]]));               // head
  d.push(P([[31, 17], [43, 10], [37, 22]]));                                                    // ear
  d.push(...stroke([[29, 18], [26, 10], [29, 1]], 7), ...stroke([[27, 11], [17, 6]], 6.5), ...stroke([[28, 5], [36, 0]], 6));
  d.push(...stroke([[34, 16], [40, 8], [47, 3]], 6.5), ...stroke([[40, 9], [49, 10]], 6));
  d.push(...stroke([[40, 62], [38, 80], [39, 96]], 8), ...stroke([[49, 63], [51, 80], [49, 96]], 8));
  d.push(...stroke([[76, 60], [83, 77], [78, 96]], 8.5), ...stroke([[67, 62], [70, 79], [66, 96]], 8));
  d.push(...stroke([[85, 47], [90, 42]], 6));
  return d;
}
function reindeerLeap(cx, cy, s = 1) {
  // small flying reindeer, facing right, cx/cy = body centre
  const T = pts => pts.map(([x, y]) => [cx + x * s, cy + y * s]);
  const d = [P(T([[-9, -2], [-3, -5], [6, -5], [10, -2], [9, 3], [2, 5], [-6, 5], [-10, 2]]))];
  d.push(P(T([[6, -4], [10, -11], [14, -12], [11, -3]])));                     // neck
  d.push(P(T([[10, -13], [15, -14], [19, -12], [18, -10], [12, -9]])));         // head
  d.push(...stroke(T([[12, -13], [10, -19], [7, -22]]), 2.4 * s), ...stroke(T([[11, -17], [15, -21]]), 2.2 * s));
  d.push(...stroke(T([[7, 3], [12, 6], [15, 3]]), 2.6 * s), ...stroke(T([[4, 4], [8, 8], [11, 7]]), 2.6 * s));
  d.push(...stroke(T([[-6, 3], [-12, 6], [-17, 6]]), 2.8 * s), ...stroke(T([[-8, 2], [-13, 2], [-18, 0]]), 2.6 * s));
  d.push(...stroke(T([[-9, -2], [-12, -5]]), 2.2 * s));
  return d;
}
function sleigh() {
  // Santa in his sleigh pulled by two reindeer, flying right. Drawn in y 24..76 of the box.
  const d = [];
  d.push('M4 40C4 35 9 34 11 38L16 52L44 52C46 46 50 44 53 46C55 48 53 52 50 54L46 62C44 64 40 65 36 65L14 65C8 65 4 58 4 50Z');
  d.push(...stroke(spline([[8, 71], [30, 71], [46, 71], [53, 67], [54, 62]], 4), 3.4));          // runner with front curl
  d.push(...stroke([[16, 64], [14, 71]], 3), ...stroke([[38, 64], [40, 71]], 3));
  d.push(C(26, 45, 8.5), C(29, 34, 4.8));                                                            // Santa body, head
  d.push(P([[24, 33], [33, 31], [30, 26], [21, 24]]), C(19, 26, 2.6));                               // hat and bobble
  d.push(C(12, 43, 6.5));                                                                            // sack
  d.push(...stroke([[32, 44], [60, 42], [78, 41]], 2.4));                                           // reins
  d.push(...reindeerLeap(64, 43, 1), ...reindeerLeap(86, 37, 1));
  d.push(...stroke([[73, 41], [77, 38]], 2.2));
  return d;
}
function mountains(holes = true) {
  const pts = [[0, 104], [0, 84], [16, 40], [24, 48], [44, 16], [58, 36], [66, 28], [84, 50], [92, 44], [100, 54], [100, 104]];
  let d = P(pts);
  if (holes) { // snow-line slots under the peaks (stop short of the slopes so the caps stay joined)
    const slot = (x0, x1, y, amp) => { const top = [], n = 6; for (let i = 0; i <= n; i++) top.push([x0 + (x1 - x0) * i / n, y + (i % 2 ? amp : 0)]);
      return [...top, ...top.slice().reverse().map(([x, yy]) => [x, yy + 2.6])]; };
    d = withHoles(d, slot(39, 50, 26, 3), slot(63, 70, 34, 2), slot(13, 20, 47, 2));
  }
  return [d];
}
function pinebranch() {
  // a pine branch lying left to right, needles pointing forward
  const d = [], stem = spline([[3, 56], [30, 50], [60, 48], [96, 42]], 6);
  d.push(...stroke(stem, 4));
  for (let i = 2; i < stem.length - 1; i += 2) {
    const [x, y] = stem[i], [x2, y2] = stem[i + 1], a = Math.atan2(y2 - y, x2 - x), L = 16 - i * 0.25;
    for (const sg of [-1, 1]) { const b = a + sg * 0.75; d.push(...stroke([[x, y], [x + L * Math.cos(b), y + L * Math.sin(b)]], 3.6)); }
  }
  d.push(...stroke([[96, 42], [99, 41]], 3.6));
  // a pine cone hanging from the middle
  d.push(E(58, 62, 6, 9), ...stroke([[57, 50], [58, 54]], 3));
  return d;
}
function bow() {
  // knot at (50,38); loops with openings; two tails with notched ends
  const d = [];
  d.push(withHoles('M44 35C34 14 6 10 6 28C6 44 30 46 44 42Z', spline([[38, 37], [26, 23], [14, 23], [13, 31], [24, 38], [38, 39]], 5)));
  d.push(withHoles('M56 35C66 14 94 10 94 28C94 44 70 46 56 42Z', spline([[62, 37], [74, 23], [86, 23], [87, 31], [76, 38], [62, 39]], 5)));
  d.push(P([[45, 40], [53, 44], [36, 90], [30, 82], [22, 92]]));
  d.push(P([[55, 40], [47, 44], [64, 90], [70, 82], [78, 92]]));
  d.push(roundRectD(42, 30, 58, 47, 4));
  return d;
}
function house(x, y, w, h, roofH, win = true, chimney = false) {
  // walls from (x, y) to (x+w, y+h) with a pitched roof above; window holes in the walls
  let walls = P([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
  if (win) {
    const ww = Math.max(4.5, w * 0.24), wh = Math.max(5.5, h * 0.3);
    walls = withHoles(walls, [[x + w * 0.16, y + h * 0.2], [x + w * 0.16 + ww, y + h * 0.2], [x + w * 0.16 + ww, y + h * 0.2 + wh], [x + w * 0.16, y + h * 0.2 + wh]],
      [[x + w * 0.6, y + h * 0.42], [x + w * 0.6 + ww, y + h * 0.42], [x + w * 0.6 + ww, y + h - 3], [x + w * 0.6, y + h - 3]]);
  }
  const d = [walls, P([[x - w * 0.14, y + 2], [x + w / 2, y - roofH], [x + w * 1.14, y + 2]])];
  if (chimney) d.push(R(x + w * 0.66, y - roofH * 0.95, x + w * 0.8, y - roofH * 0.3));
  return d;
}
function church(x = 20, y = 40, w = 60) {
  // nave with an arched door and a round window, a tower with a spire and cross
  const s = w / 60, d = [];
  const nave = withHoles(P([[x, y + 14 * s], [x + 38 * s, y + 14 * s], [x + 38 * s, y + 56 * s], [x, y + 56 * s]]),
    [[x + 10 * s, y + 52 * s], [x + 10 * s, y + 42 * s], ...arcPts(x + 15 * s, y + 42 * s, 5 * s, 5 * s, Math.PI, Math.PI * 2, 8), [x + 20 * s, y + 42 * s], [x + 20 * s, y + 52 * s]], C(x + 29 * s, y + 30 * s, 3.6 * s));
  d.push(nave, P([[x - 4 * s, y + 16 * s], [x + 19 * s, y - 2 * s], [x + 42 * s, y + 16 * s]]));
  const tower = withHoles(P([[x + 38 * s, y + 6 * s], [x + 56 * s, y + 6 * s], [x + 56 * s, y + 56 * s], [x + 38 * s, y + 56 * s]]),
    [[x + 43 * s, y + 26 * s], ...arcPts(x + 47 * s, y + 18 * s, 4 * s, 4 * s, Math.PI, Math.PI * 2, 8), [x + 51 * s, y + 18 * s], [x + 51 * s, y + 26 * s]]);
  d.push(tower, P([[x + 35 * s, y + 8 * s], [x + 47 * s, y - 22 * s], [x + 59 * s, y + 8 * s]]));
  d.push(R(x + 45.6 * s, y - 34 * s, x + 48.4 * s, y - 20 * s), R(x + 42 * s, y - 30 * s, x + 52 * s, y - 27.4 * s));
  return d;
}
function village() {
  const d = [];
  d.push(...house(4, 66, 22, 30, 14, true, true), ...house(64, 70, 18, 26, 11, true, false), ...house(84, 72, 14, 24, 10, false, true));
  d.push(...church(28, 44, 34));
  return d;
}
function nativity() {
  const d = [];
  d.push(...stroke([[8, 44], [50, 22], [92, 44]], 7));                    // roof
  d.push(...stroke([[15, 42], [15, 98]], 6), ...stroke([[85, 42], [85, 98]], 6));
  d.push(...stroke([[20, 46], [50, 32], [80, 46]], 3.5));               // roof beam
  // star of Bethlehem, its long ray resting on the roof peak
  d.push(P(starPts(4, 12, 3.2, 50, 7)), P(rotPts(starPts(4, 7, 2.6, 50, 7), Math.PI / 4, 50, 7)), R(48.6, 7, 51.4, 22));
  // Mary kneeling (left), facing the manger
  d.push(C(33, 55, 5.5), 'M28 52C24 58 22 70 22 84L22 98L44 98C44 90 40 86 36 84C38 76 40 66 38 58Z');
  // manger with the baby
  d.push(P([[41, 80], [59, 80], [56, 88], [44, 88]]), ...stroke([[44, 87], [41, 98]], 3.4), ...stroke([[56, 87], [59, 98]], 3.4));
  d.push(E(50, 77.5, 7, 4.2), C(44.5, 75.5, 3.2));
  // Joseph standing (right) with his staff
  d.push(C(67, 50, 5.5), 'M62 57L72 57C74 70 76 84 78 98L58 98C60 84 61 70 62 57Z', ...stroke([[78, 48], [77, 98]], 3.4), ...stroke([[78, 48], [80, 44]], 3));
  return d;
}
function snowman(cx, base, s = 1, hat = 'top') {
  const r1 = 13 * s, r2 = 9.5 * s, r3 = 6.8 * s, y1 = base - r1, y2 = y1 - r1 - r2 * 0.7, y3 = y2 - r2 - r3 * 0.7;
  const body = C(cx, y1, r1), mid = withHoles(C(cx, y2, r2), C(cx, y2 - r2 * 0.3, 1.7 * s), C(cx, y2 + r2 * 0.25, 1.7 * s));
  const head = withHoles(C(cx, y3, r3), C(cx - r3 * 0.36, y3 - r3 * 0.12, 1.4 * s), C(cx + r3 * 0.36, y3 - r3 * 0.12, 1.4 * s));
  const d = [body, mid, head];
  d.push(...stroke([[cx - r2 * 0.8, y2 - r2 * 0.1], [cx - r2 * 1.9, y2 - r2 * 0.9], [cx - r2 * 2.2, y2 - r2 * 1.5]], 2.8 * s));
  d.push(...stroke([[cx + r2 * 0.8, y2 - r2 * 0.1], [cx + r2 * 1.9, y2 - r2 * 0.9]], 2.8 * s));
  d.push(...stroke([[cx - r3 * 0.9, y3 + r3 * 0.85], [cx + r3 * 0.9, y3 + r3 * 0.85], [cx + r3 * 1.1, y3 + r3 * 2]], 3.2 * s));
  if (hat === 'top') d.push(R(cx - r3 * 1.15, y3 - r3 * 0.9, cx + r3 * 1.15, y3 - r3 * 0.6), R(cx - r3 * 0.75, y3 - r3 * 2.2, cx + r3 * 0.75, y3 - r3 * 0.7));
  else d.push(P([[cx - r3 * 1.05, y3 - r3 * 0.6], [cx + r3 * 1.05, y3 - r3 * 0.6], [cx + r3 * 0.3, y3 - r3 * 2.2]]), C(cx + r3 * 0.25, y3 - r3 * 2.3, r3 * 0.35));
  return d;
}
function snowmen() { return [...snowman(26, 98, 1.25, 'top'), ...snowman(60, 98, 1, 'bobble'), ...snowman(84, 98, 0.72, 'bobble')]; }
function forest() { return [...spruce(14, 30, 98, 26, 4), ...spruce(34, 10, 98, 34, 5), ...spruce(56, 22, 98, 30, 5), ...spruce(76, 6, 98, 36, 5), ...spruce(92, 34, 98, 22, 4)]; }
function starburst() {
  return [P(starPts(8, 48, 13, 50, 50)), P(rotPts(starPts(8, 30, 12, 50, 50), Math.PI / 8, 50, 50)), C(50, 50, 13)];
}
function holly() {
  // two spiky leaves and three berries
  // leaf: three spikes on each side with curved notches between them, a point at the tip
  const leaf = (cx, cy, L, a) => {
    const w = t => 0.21 * L * Math.pow(Math.sin(Math.PI * t), 0.7), x = t => -L / 2 + L * t, n = 4;
    const side = sg => { const p = [];
      for (let j = 0; j <= n; j++) { const t = 0.12 + 0.76 * j / n; p.push([x(t) + 0.03 * L, sg * w(t) * 1.18]);
        if (j < n) { const tm = t + 0.38 / n; p.push([x(tm - 0.06), sg * w(tm) * 0.72], [x(tm + 0.02), sg * w(tm) * 0.6], [x(tm + 0.08), sg * w(tm + 0.08) * 0.72]); } }
      return p; };
    const pts = [[-L / 2, 0], ...side(-1), [L / 2 + L * 0.05, 0], ...side(1).reverse()];
    return P(rotPts(pts.map(([px, py]) => [cx + px, cy + py]), a, cx, cy)); };
  return [leaf(30, 58, 48, Math.PI + 0.55), leaf(70, 58, 48, -0.55), C(43, 46, 7.5), C(57, 46, 7.5), C(50, 35, 7.5)];
}

export const XMAS_MOTIFS = {
  xflake: { label: 'Snowflake (chunky)', group: 'christmas2', d: flake(50, 50, 48, 0.2) },
  deer: { label: 'Deer (stag)', group: 'christmas2', d: deer() },
  mountains: { label: 'Snowy mountains', group: 'christmas2', d: mountains(true) },
  pine: { label: 'Pine tree', group: 'christmas2', d: spruce(50, 3, 98, 66, 5) },
  pinebranch: { label: 'Pine branch with cone', group: 'christmas2', d: pinebranch() },
  forest: { label: 'Pine forest', group: 'christmas2', d: forest() },
  sleigh: { label: 'Santa sleigh and reindeer', group: 'christmas2', d: sleigh() },
  bow: { label: 'Ribbon bow', group: 'christmas2', d: bow() },
  village: { label: 'Snowy village', group: 'christmas2', d: village() },
  church2: { label: 'Church with spire', group: 'christmas2', d: church(20, 44, 60) },
  nativity: { label: 'Nativity stable', group: 'christmas2', d: nativity() },
  starburst: { label: 'Star burst', group: 'christmas2', d: starburst() },
  snowmen: { label: 'Snowman family', group: 'christmas2', d: snowmen() },
  holly2: { label: 'Holly sprig', group: 'christmas2', d: holly() },
};

// ---------------- scenes: { back, front, holes } in a 100 x 60 box, standing on y = 60 ----------------
// back: shapes behind (a thin gap is cut around front shapes); front: shapes in front; holes: cut through.
function scene(key) {
  const B = (ds, x, y, k) => at(ds, x, y, k);
  switch (key) {
    case 'sleigh': return {
      back: [C(50, 24, 38)], hang: [[50, -13]], // a big full moon with Santa's sleigh cut out of it
      holes: B(sleigh(), 17, 3, 0.6),
      front: [...B(spruce(50, 3, 98, 40, 4), -14, 34, 0.3), ...B(spruce(50, 3, 98, 40, 4), -2, 28, 0.34), ...B(spruce(50, 3, 98, 40, 4), 68, 28, 0.34), ...B(spruce(50, 3, 98, 40, 4), 82, 36, 0.27)],
    };
    case 'village': return {
      back: [P([[0, 64], [0, 46], [30, 40], [60, 44], [100, 38], [100, 64]])],
      front: [...B(village(), 15, -7, 0.7), ...B(spruce(50, 3, 98, 40, 4), -16, 22, 0.4), ...B(spruce(50, 3, 98, 40, 4), 84, 18, 0.44)],
    };
    case 'nativity': return { back: [], front: B(nativity(), 12, -1, 0.62) };
    case 'forest': return {
      back: xf(mountains(false), [1, 0, 0, 0.42, 0, 20]),
      front: [...B(forest(), 0, 10, 0.52), ...B(forest(), 50, 6, 0.56)],
    };
    case 'snowman': return {
      back: [],
      front: [...B(snowmen(), 14, 4, 0.56), ...B(spruce(50, 3, 98, 40, 4), -12, 14, 0.48), ...B(spruce(50, 3, 98, 40, 4), 70, 18, 0.44)],
    };
    case 'church': return {
      back: [P([[0, 64], [0, 50], [40, 44], [100, 50], [100, 64]])],
      front: [...B(church(20, 44, 60), 14, -14, 0.7), ...B(spruce(50, 3, 98, 40, 4), -10, 16, 0.46), ...B(spruce(50, 3, 98, 40, 4), 62, 22, 0.4), ...B(spruce(50, 3, 98, 40, 4), 76, 12, 0.5)],
    };
    case 'deer': default: {
      const m = xf(mountains(true), [1, 0, 0, 0.5, 0, 10]);
      return {
        back: m,
        front: [...B(deer(), 28, 2, 0.58), ...B(spruce(50, 3, 98, 40, 5), -12, 6, 0.56), ...B(spruce(50, 3, 98, 40, 4), 70, 14, 0.48), ...B(spruce(50, 3, 98, 40, 4), 82, 24, 0.37)],
      };
    }
  }
}
// far trees for the second layer of the layered ornament
function farScene() {
  const hills = [P([[-50, 64], [-50, 46], [-24, 40], [0, 50], [22, 44], [44, 50], [66, 40], [86, 46], [110, 38], [150, 48], [150, 64]])];
  const trees = [];
  for (const [x, h] of [[-30, 30], [-14, 40], [2, 30], [16, 46], [30, 28], [70, 34], [86, 50], [102, 32], [118, 42], [134, 28]]) { const k = h / 95; trees.push(...at(spruce(50, 3, 98, 44, 4, 0.2), x - 50 * k, 60 - 98 * k, k)); }
  return { back: hills, front: trees };
}

// ---------------- mask canvas ----------------
class Canvas {
  constructor(x0, y0, x1, y1, r) { this.r = r; this.ox = x0; this.oy = y0; this.W = Math.ceil((x1 - x0) * r); this.H = Math.ceil((y1 - y0) * r); }
  m(ds) { const z = new Uint8Array(this.W * this.H); if (!ds?.length) return z; return M.fieldToMask(rasterizePaths(ds.filter(Boolean), this.W, this.H, this.r, this.ox, this.oy, 2), 0.5); }
  or(...a) { return a.reduce((p, q) => M.or(p, q)); }
  and(a, b) { return M.and(a, b); }
  sub(a, b) { return M.andNot(a, b); }
  dil(a, mm) { return M.dilate(a, this.W, this.H, mm * this.r); }
  rows(y0, y1) { const z = new Uint8Array(this.W * this.H), a = Math.max(0, Math.round((y0 - this.oy) * this.r)), b = Math.min(this.H, Math.round((y1 - this.oy) * this.r)); z.fill(1, a * this.W, Math.max(a, b) * this.W); return z; }
  // tidy the wood: fill pin holes, drop loose bits (keeps the piece that holds `keep` or the biggest), trace
  // make every part hold on by at least ~2.2 mm: a body that only hangs on a thin neck (a trunk, a leg, a star
  // tip on the rim) gets a 2.3 mm bridge along the shortest way through the wood to the main piece
  strengthen(mask, keep) {
    const { W, H, r } = this, R = 1.08 * r, N = W * H;
    let m = mask;
    const ki = Math.round((keep[1] - this.oy) * r) * W + Math.round((keep[0] - this.ox) * r);
    const par = new Int32Array(N), q = new Int32Array(N);
    for (let it = 0; it < 4; it++) {
      const e = M.erode(m, W, H, R), ce = M.components(e, W, H);
      let main = ce.labels[ki] || 0;
      if (!main) for (let l = 1; l <= ce.n; l++) if (!main || ce.areas[l] > ce.areas[main]) main = l;
      const loose = [];
      for (let l = 1; l <= ce.n; l++) if (l !== main && ce.areas[l] > 1.2 * r * r) loose.push(l);
      if (!loose.length) break;
      const mainE = new Uint8Array(N); for (let i = 0; i < N; i++) if (ce.labels[i] === main) mainE[i] = 1;
      const target = M.and(M.dilate(mainE, W, H, R), m);
      m = Uint8Array.from(m);
      loose.sort((a, b) => ce.areas[b] - ce.areas[a]);
      for (const l of loose.slice(0, 40)) {
        par.fill(-1); let qh = 0, qt = 0, hit = -1;
        const b = ce.bbox[l];
        for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) { const i = y * W + x; if (ce.labels[i] === l) { par[i] = i; q[qt++] = i; } }
        while (qh < qt && hit < 0) {
          const p = q[qh++], x = p % W, y = (p - x) / W;
          for (let dy = -1; dy <= 1 && hit < 0; dy++) { const yy = y + dy; if (yy < 0 || yy >= H) continue;
            for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; if (xx < 0 || xx >= W) continue; const n = yy * W + xx;
              if (!mask[n] || par[n] >= 0) continue; par[n] = p; if (target[n]) { hit = n; break; } q[qt++] = n; } }
        }
        if (hit < 0) continue;
        for (let p = hit, k = 0; par[p] !== p; p = par[p], k++) if (k % 2 === 0) { const x = p % W, y = (p - x) / W; M.drawDisc(m, W, H, x + 0.5, y + 0.5, 1.16 * r); }
      }
    }
    return m;
  }
  finish(mask, keep) {
    const { W, H, r } = this;
    let m = this.strengthen(M.close(mask, W, H, 0.3 * r), keep); // no hairline slits; thin necks get a bridge
    m = M.fillHoles(M.open(M.fillHoles(m, W, H, 1.4 * r * r), W, H, 0.3 * r), W, H, 1.4 * r * r); // no pin holes, no slivers
    const cp = M.components(m, W, H);
    let main = 0;
    if (keep) { const i = Math.round((keep[1] - this.oy) * r) * W + Math.round((keep[0] - this.ox) * r); main = cp.labels[i] || 0; }
    if (!main) for (let l = 1; l <= cp.n; l++) if (!main || cp.areas[l] > cp.areas[main]) main = l;
    let dropped = 0; const out = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) { if (cp.labels[i] === main) out[i] = 1; else if (m[i]) dropped++; }
    out.dropped = dropped / (r * r);
    return out;
  }
  trace(mask) {
    const f = M.blur(M.maskToField(mask), this.W, this.H, 0.45);
    return ringsToPath(traceField(f, this.W, this.H, 0.5), this.r, this.ox, this.oy, { curves: true, tol: 0.03, minArea: 0.3, dp: 2 });
  }
}

// ---------------- ornament pieces ----------------
const DEF = { style: 'nameband', W: 80, name: 'Saleem', line1: '', line2: '', nameFont: 'lobster', lineFont: '', scene: 'deer', top: 'none', how: 'cut', snow: true, t: 3, photo: null };
const HOLE = 2; // 4 mm hanging hole

// decoration over the loop; returns art to add, holes to cut and the hanging point
function topDecor(top, cx, y0, W) {
  const s = W / 80;
  switch (top) {
    case 'bow': { const k = 0.32 * W / 100, y = y0 - 0.11 * W; const art = at(bow(), cx - 50 * k, y - 38 * k, k); const hy = y - 8 * k - 2.6;
      return { add: [...art, C(cx, hy, 5)], holes: [], hang: [cx, hy] }; }
    case 'star': { const Ro = 0.12 * W, cy = y0 - 0.035 * W; return { add: [P(starPts(5, Ro, Ro * 0.5, cx, cy))], holes: [], hang: [cx, cy + 0.6] }; }
    case 'holly': { const k = 0.46 * W / 100, y = y0 - 0.07 * W - 54 * k; const art = at(holly(), cx - 50 * k, y, k); const hy = y + 34 * k - 7.5 * k - 1.8;
      return { add: [...art, C(cx, hy, 5)], holes: [], hang: [cx, hy] }; }
    case 'bauble-cap': { const cw = 0.13 * W, ct = y0 - 0.075 * W, cb = y0 + 0.03 * W, hy = ct - 2.4;
      const slots = [0.35, 0.65].map(t => { const y = ct + (cb - ct) * t * 0.85; return Prev([[cx - cw * 0.72, y - 0.6], [cx + cw * 0.72, y - 0.6], [cx + cw * 0.72, y + 0.6], [cx - cw * 0.72, y + 0.6]]); });
      return { add: [roundRectD(cx - cw, ct, cx + cw, cb, 1.4 * s), C(cx, hy, 5)], holes: slots, hang: [cx, hy] }; }
    default: return { add: [C(cx, y0 - 0.5, 5)], holes: [], hang: [cx, y0 - 0.5] };
  }
}

// where snowflake holes fit in a flat-bottomed (or flat-topped) part of the disc
function flakesIn(cx, cy, ri, y0, y1, gap, maxR) {
  const fits = (x, y, s) => ri - Math.hypot(x - cx, y - cy) >= s + gap && y - s >= y0 + gap && y + s <= y1 - gap;
  const out = [], ym = (y0 + y1) / 2;
  let s = Math.min(maxR, (y1 - y0) / 2 - gap);
  while (s > 3 && !fits(cx, ym, s)) s -= 0.25;
  if (s <= 3) return out;
  out.push([cx, ym, s]);
  let x = cx, prev = s;
  for (let side = 0; side < 3; side++) {
    let s2 = prev * 0.72, placed = false;
    while (s2 >= 3) { const xx = x + prev + s2 + gap * 1.1; const yy = ym + (y1 < cy ? (s - s2) * 0.6 : -(s - s2) * 0.6);
      if (fits(xx, yy, s2)) { out.push([xx, yy, s2], [2 * cx - xx, yy, s2]); x = xx; prev = s2; placed = true; break; } s2 -= 0.25; }
    if (!placed) break;
  }
  return out;
}

async function txt(ctx, s, font) {
  if (!s || !String(s).trim()) return null;
  const t = await ctx.text(String(s), font);
  const d = (t?.d || []).filter(Boolean); if (!d.length) return null;
  const b = bboxOf(d); return b ? { d, b } : null;
}
// place shaped text (em 50, baseline 0) at scale k with its box centred on x and its baseline at y
const putText = (t, k, cx, base) => moveD(t.d, cx - (t.b.x0 + t.b.w / 2) * k, base, k);

// a band holding words as wood: words stand on a bar at their baseline
function bandLayout(t, W, cy, maxH, maxW) {
  const k = Math.min(maxH / t.b.h, maxW / t.b.w), em = 50 * k;
  const th = t.b.h * k, desc = Math.max(0, t.b.y1 * k), barH = Math.max(2.2, 0.03 * W);
  // stack: gap, glyph top .. baseline, bar, descender room
  const above = -t.b.y0 * k, below = barH + Math.max(1.6, desc - barH + 1.2);
  const yA0 = -above - 1.3, yB0 = below;
  const base = cy - (yA0 + yB0) / 2;
  return { k, em, base, yA: base + yA0, yB: base + yB0, barTop: base - 0.09 * em, barBot: base + barH, th };
}

function ringParts(cv, W, cx, cy, Rr, rimW) {
  const disc = cv.m([C(cx, cy, Rr)]), inner = cv.m([C(cx, cy, Rr - rimW)]);
  return { disc, inner, ring: cv.sub(disc, inner) };
}

// ---------- style builders. Each returns { wood, eng:[], holes:[], hang, w, h, label } ----------
async function buildNameband(o, ctx, name, cv, g) {
  const { W, cx, cy, Rr, rimW, ri } = g;
  const t = await txt(ctx, name, o.nameFont);
  const lay = t ? bandLayout(t, W, cy, 0.3 * W, 1.78 * ri) : { yA: cy - 6, yB: cy + 6, base: cy, barTop: cy, barBot: cy };
  const { disc, inner, ring } = ringParts(cv, W, cx, cy, Rr, rimW);
  const letters = t ? putText(t, lay.k, cx, lay.base) : [];
  const holes = [], eng = [];
  for (const [x, y, s] of [...flakesIn(cx, cy, ri, cy - ri, lay.yA, 2.2, 0.15 * W), ...flakesIn(cx, cy, ri, lay.yB, cy + ri, 2.2, 0.13 * W)]) holes.push(...flake(x, y, s, 0.2, -Math.PI / 2));
  let wood;
  if (o.how === 'engrave') {
    wood = disc; eng.push(...letters);
    const ch = y => { const h = Math.sqrt(Math.max(0, ri * ri - (y - cy) ** 2)) - 1.5; return R(cx - h, y - 0.35, cx + h, y + 0.35); };
    eng.push(ch(lay.yA + 0.8), ch(lay.yB - 0.8));
  } else {
    const segs = cv.and(inner, cv.or(cv.rows(-1e3, lay.yA), cv.rows(lay.yB, 1e3)));
    const bar = cv.and(inner, cv.rows(lay.barTop, lay.barBot));
    wood = cv.or(ring, segs, bar, cv.and(inner, cv.m(letters)));
  }
  return { wood, eng, holes };
}

async function buildScript(o, ctx, name, cv, g) {
  const { W, cx, cy, Rr, rimW, ri } = g;
  const t = await txt(ctx, name, o.nameFont);
  const { disc, inner, ring } = ringParts(cv, W, cx, cy, Rr, rimW);
  const eng = [], holes = [];
  let letters = [], base = cy, k = 1;
  if (t) { k = Math.min((2 * ri + rimW) / t.b.w, 0.42 * W / t.b.h); base = cy - (t.b.y0 + t.b.h / 2) * k; letters = putText(t, k, cx, base); }
  const sF = 0.11 * W, flakes = [];
  for (const a of [-120, -60, 60, 120].map(v => v * Math.PI / 180)) {
    const d = ri - sF + 1.8, fx = cx + d * Math.cos(a), fy = cy + d * Math.sin(a);
    flakes.push(...flake(fx, fy, sF, 0.26, a));
  }
  if (o.how === 'engrave') {
    eng.push(...letters, ...flakes);
    return { wood: disc, eng, holes };
  }
  const em = 50 * k, barH = Math.max(2.2, 0.03 * W);
  const L = cv.m(letters), weld = M.close(cv.dil(L, 0.35), cv.W, cv.H, 0.9 * cv.r);
  const bar = cv.and(inner, cv.rows(base - 0.08 * em, base + barH));
  const words = cv.or(weld, bar);
  const fl = cv.sub(cv.m(flakes), cv.dil(words, 1.3));
  return { wood: cv.or(ring, cv.and(inner, cv.or(words, fl))), eng, holes };
}

// rect: where the scene goes; its foot (box y = 60) lands 1.6 mm above rect.y1, so it sinks into the ground below
function sceneMasks(cv, key, rect, keepIn) {
  const sc = key === '__far' ? farScene() : scene(key);
  const box = { x: 0, y: -12, w: 100, h: 72 }, R1 = { ...rect, y1: rect.y1 - 1.6 };
  const place = ds => fitBox(ds, box, R1, 'bottom').ds;
  const { k, x, y } = fitBox([], box, R1, 'bottom');
  const front = cv.m(place(sc.front || []));
  let back = cv.m(place(sc.back || []));
  if (sc.holes?.length) back = cv.sub(back, cv.m(place(sc.holes))); // holes only go through what is behind
  // a thin gap around the front shapes, except near the foot where they stand in the snow and join the ground
  const halo = cv.and(cv.dil(front, 1.2), cv.rows(-1e3, y + 52 * k));
  let m = cv.or(cv.sub(back, halo), front);
  m = cv.sub(m, cv.sub(M.fillHoles(front, cv.W, cv.H), front)); // windows and doors stay open
  // sky things hang from the rim on a cord
  for (const [hx, hy] of sc.hang || []) { const px = x + hx * k, py = y + hy * k; m = cv.or(m, cv.m(stroke([[px, py + 1.5], [px, py - 400]], 2.4))); }
  return cv.and(m, keepIn);
}

async function buildScene(o, ctx, name, cv, g) {
  const { W, cx, cy, Rr, rimW, ri } = g;
  const t = await txt(ctx, name, o.nameFont);
  const { disc, inner, ring } = ringParts(cv, W, cx, cy, Rr, rimW);
  const lay = t ? bandLayout(t, W, cy + 0.27 * W, 0.17 * W, 1.45 * ri) : { yA: cy + 0.2 * W, yB: cy + 0.22 * W, barTop: cy + 0.2 * W, barBot: cy + 0.22 * W, base: cy };
  const letters = t ? putText(t, lay.k, cx, lay.base) : [];
  const eng = [], holes = [];
  // ground: a snow drift whose top is a soft wave, ending on the band
  const gTop = lay.yA - 0.035 * W, wave = [];
  for (let i = 0; i <= 24; i++) { const x = cx - Rr + 2 * Rr * i / 24; wave.push([x, gTop + Math.sin(i * 0.9) * 0.6 + (i % 5 === 0 ? -0.4 : 0)]); }
  const ground = cv.and(inner, cv.m([P([...wave, [cx + Rr, lay.yA + 1], [cx - Rr, lay.yA + 1]])]));
  const sky = rimW + 0.07 * W;
  const art = sceneMasks(cv, o.scene, { x0: cx - ri, y0: sky, x1: cx + ri, y1: gTop + 1.6 }, disc);
  // stars hanging from the rim
  const stars = [];
  if (o.scene !== 'sleigh' && o.scene !== 'nativity') stars.push(P(starPts(5, 0.075 * W, 0.032 * W, cx, rimW + 0.055 * W)));
  for (const a of [-140, -40]) { const ar = a * Math.PI / 180, d = ri - 0.025 * W, x = cx + d * Math.cos(ar), y = cy + d * Math.sin(ar); stars.push(P(starPts(5, 0.04 * W, 0.017 * W, x, y))); }
  const starM = cv.sub(cv.and(disc, cv.m(stars)), cv.dil(art, 1.2));
  for (const [x, y, s] of flakesIn(cx, cy, ri, lay.yB, cy + ri, 2, 0.1 * W)) holes.push(...flake(x, y, s, 0.2));
  if (o.how === 'engrave') {
    const below = cv.and(inner, cv.rows(lay.yA, 1e3));
    eng.push(...letters);
    return { wood: cv.or(ring, art, ground, starM, below), eng, holes };
  }
  const lower = cv.and(inner, cv.rows(lay.yB, 1e3)), bar = cv.and(inner, cv.rows(lay.barTop, lay.barBot));
  return { wood: cv.or(ring, art, ground, starM, lower, bar, cv.and(inner, cv.m(letters))), eng, holes };
}

async function buildFamily(o, ctx, name, cv, g) {
  const { W, cx, cy, Rr, ri } = g;
  const eng = [], holes = [];
  const t1 = await txt(ctx, o.line1 || 'Our Family', o.nameFont);
  const t2 = await txt(ctx, o.line2 || String(new Date().getFullYear()), o.lineFont || 'cinzel');
  if (t1) { const k = Math.min(1.25 * ri / t1.b.w, 0.15 * W / t1.b.h); const yc = cy - 0.3 * W; eng.push(...putText(t1, k, cx, yc - (t1.b.y0 + t1.b.h / 2) * k)); }
  const ry = 0.2 * W, rx = 0.25 * W, wy = cy + 0.02 * W;
  if (t2) { const k = Math.min(0.32 * W / t2.b.w, 0.075 * W / t2.b.h), yc = cy + 0.33 * W, hw = t2.b.w * k / 2;
    eng.push(...putText(t2, k, cx, yc - (t2.b.y0 + t2.b.h / 2) * k), R(cx - hw - 0.15 * W, yc - 0.3, cx - hw - 0.03 * W, yc + 0.3), R(cx + hw + 0.03 * W, yc - 0.3, cx + hw + 0.15 * W, yc + 0.3)); }
  // photo window: a double frame, and the picture itself when there is one
  eng.push(E(cx, wy, rx, ry) + Prev(arcPts(cx, wy, rx - 0.9, ry - 0.9, 0, Math.PI * 2, 64)));
  if (o.photo?.ds?.length) {
    const iw = (rx - 1.6) * Math.SQRT2, ih = (ry - 1.6) * Math.SQRT2;
    const pw = o.photo.w || bboxOf(o.photo.ds)?.w, ph = o.photo.h || bboxOf(o.photo.ds)?.h;
    // the oval follows the picture's shape a little, then the picture fills the oval's inner box
    eng.push(...fitBox(o.photo.ds, { x: 0, y: 0, w: pw, h: ph }, { x0: cx - iw / 2, y0: wy - ih / 2, x1: cx + iw / 2, y1: wy + ih / 2 }, 'center').ds);
  } else eng.push(E(cx, wy, rx - 2.4, ry - 2.4) + Prev(arcPts(cx, wy, rx - 2.9, ry - 2.9, 0, Math.PI * 2, 64)));
  // small trees and snowflakes at the sides
  for (const sg of [-1, 1]) {
    const tx = cx + sg * 0.385 * W, th = 0.17 * W;
    eng.push(...at(spruce(50, 3, 98, 60, 4), tx - 50 * th / 100, wy - th * 0.3, th / 100));
    eng.push(...flake(cx + sg * 0.3 * W, cy - 0.12 * W, 0.04 * W, 0.2), ...flake(cx + sg * 0.33 * W, cy + 0.24 * W, 0.03 * W, 0.2));
  }
  const { disc } = ringParts(cv, W, cx, cy, Rr, 1);
  return { wood: disc, eng, holes, note: o.photo?.ds?.length ? null : 'The photo window is empty: load a picture in the Picture tab first and it is engraved inside the oval.' };
}

async function buildBauble(o, ctx, name, cv, g) {
  const { W, cx, cy, Rr, rimW, ri } = g;
  const eng = [], holes = [];
  const { disc, inner, ring } = ringParts(cv, W, cx, cy, Rr, rimW);
  const t1 = await txt(ctx, o.line1 || 'Merry', o.nameFont), t2 = await txt(ctx, o.line2 || 'Christmas', o.lineFont || (o.how === 'engrave' ? 'alfa' : 'poppins'));
  // garland: three swags hanging from the rim, with a little bauble under each dip
  const garland = [], gw = Math.max(2.4, 0.032 * W), ang = [-146, -112, -68, -34].map(v => v * Math.PI / 180), rr = ri + rimW * 0.4;
  for (let i = 0; i < 3; i++) {
    const p0 = [cx + rr * Math.cos(ang[i]), cy + rr * Math.sin(ang[i])], p1 = [cx + rr * Math.cos(ang[i + 1]), cy + rr * Math.sin(ang[i + 1])];
    const mid = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2 + 0.075 * W];
    garland.push(...stroke(spline([p0, [p0[0] * 0.55 + mid[0] * 0.45, p0[1] * 0.4 + mid[1] * 0.6], mid, [p1[0] * 0.55 + mid[0] * 0.45, p1[1] * 0.4 + mid[1] * 0.6], p1], 6), gw));
    const br = 0.038 * W, by = mid[1] + gw / 2 + 0.02 * W + br;
    garland.push(...stroke([[mid[0], mid[1]], [mid[0], by - br]], 1.8), roundRectD(mid[0] - br * 0.45, by - br - 1.6, mid[0] + br * 0.45, by - br + 0.8, 0.5), C(mid[0], by, br));
  }
  for (const a of ang.slice(1, 3)) garland.push(C(cx + (ri - 0.3) * Math.cos(a), cy + (ri - 0.3) * Math.sin(a), gw * 1.15));
  // words: 'Merry' stands on the first bar, 'Christmas' hangs from it and stands on the second
  const barH = Math.max(2.2, 0.03 * W);
  let k1 = 1, k2 = 1, b1 = cy - 0.02 * W, b2 = cy + 0.15 * W, L1 = [], L2 = [];
  if (t2) { k2 = Math.min(1.6 * ri / t2.b.w, 0.13 * W / t2.b.h); }
  const cap2 = t2 ? -t2.b.y0 * k2 : 0.1 * W;
  if (t1) { k1 = Math.min(1.2 * ri / t1.b.w, 0.22 * W / t1.b.h); }
  b1 = cy + 0.04 * W; b2 = b1 + barH + cap2 + 1.4;
  if (t1) L1 = putText(t1, k1, cx, b1);
  if (t2) L2 = putText(t2, k2, cx, b2);
  // trees on a snow drift at the bottom, snowflakes hanging under the words
  const dTop = b2 + barH + 0.17 * W, trees = [], flakes = [];
  for (const [dx, h] of [[0, 0.2], [-0.2, 0.15], [0.2, 0.15]]) { const th = h * W; trees.push(...at(spruce(50, 3, 98, 66, 4, 0.18), cx + dx * W - 50 * th / 100, dTop + 1.2 - th, th / 100)); }
  for (const sg of [-1, 1]) flakes.push(...flake(cx + sg * 0.1 * W, b2 + barH + 0.035 * W, 0.04 * W, 0.26, Math.PI / 2), ...stroke([[cx + sg * 0.1 * W, b2 + barH - 0.5], [cx + sg * 0.1 * W, b2 + barH + 0.02 * W]], 1.6));
  if (o.how === 'engrave') {
    eng.push(...garland, ...L1, ...L2, ...trees, ...flakes);
    return { wood: disc, eng, holes };
  }
  const bars = cv.and(inner, cv.or(cv.rows(b1 - 0.09 * 50 * k1, b1 + barH), cv.rows(b2 - 0.09 * 50 * k2, b2 + barH)));
  const drift = cv.and(inner, cv.rows(dTop, 1e3));
  const words = cv.or(cv.m(L1), cv.m(L2), bars);
  const gar = cv.sub(cv.and(inner, cv.m(garland)), cv.dil(words, 1));
  const tr = cv.m(trees), fl = cv.sub(cv.m(flakes), cv.dil(tr, 1.2));
  for (const [x, y, s] of flakesIn(cx, cy, ri, dTop, cy + ri, 1.8, 0.05 * W)) holes.push(...flake(x, y, s, 0.22));
  return { wood: cv.or(ring, cv.and(inner, cv.or(words, gar, tr, fl, drift))), eng, holes };
}

async function buildLayer(o, ctx, name, cv, g, layer) {
  const { W, cx, cy, Rr, rimW, ri } = g;
  const { disc, inner, ring } = ringParts(cv, W, cx, cy, Rr, rimW);
  const eng = [], holes = [];
  if (layer === 1) return { wood: disc, eng, holes };
  if (layer === 2) {
    const art = sceneMasks(cv, '__far', { x0: cx - Rr, y0: cy - 0.12 * W, x1: cx + Rr, y1: cy + 0.3 * W }, disc);
    const low = cv.and(inner, cv.rows(cy + 0.3 * W - 1.2, 1e3));
    // a crescent moon hanging from the rim
    const mx = cx + 0.2 * W, my = cy - 0.24 * W, mr = 0.08 * W;
    const moon = cv.and(inner, cv.sub(cv.m([C(mx, my, mr)]), cv.m([C(mx - mr * 0.45, my - mr * 0.25, mr * 0.85)])));
    const tie = cv.and(inner, cv.m(stroke([[mx + mr * 0.5, my - mr * 0.7], [mx + mr * 0.9, my - mr * 1.8]], 2.4)));
    const sa = -2.2, sd = ri - 0.02 * W, st = cv.and(disc, cv.m([P(starPts(5, 0.045 * W, 0.019 * W, cx + sd * Math.cos(sa), cy + sd * Math.sin(sa)))]));
    return { wood: cv.or(ring, art, low, moon, tie, st), eng, holes };
  }
  if (layer === 3) {
    const art = sceneMasks(cv, o.scene, { x0: cx - ri, y0: cy - ri, x1: cx + ri, y1: cy + 0.36 * W }, disc);
    const low = cv.and(inner, cv.rows(cy + 0.36 * W - 1.2, 1e3));
    return { wood: cv.or(ring, art, low), eng, holes };
  }
  // front: a wide ring, a snow drift with small trees, and the name standing in the snow
  const rw = Math.max(rimW, 0.085 * W), inn = cv.m([C(cx, cy, Rr - rw)]);
  const fr = cv.sub(disc, inn);
  const dTop = cy + 0.33 * W, wave = [];
  for (let i = 0; i <= 24; i++) { const x = cx - Rr + 2 * Rr * i / 24; wave.push([x, dTop - Math.cos((i - 12) * 0.22) * 1.6 + Math.sin(i * 1.3) * 0.5]); }
  const drift = cv.and(inn, cv.m([P([...wave, [cx + Rr, cy + Rr], [cx - Rr, cy + Rr]])]));
  const trees = [];
  for (const sg of [-1, 1]) for (const [dx, h] of [[0.3, 0.2], [0.21, 0.13]]) { const th = h * W; trees.push(...at(spruce(50, 3, 98, 60, 4), cx + sg * dx * W - 50 * th / 100, dTop + 1.5 - th, th / 100)); }
  const t = await txt(ctx, name, o.nameFont);
  let words = new Uint8Array(cv.W * cv.H);
  if (t) {
    const k = Math.min(0.15 * W / t.b.h, 0.48 * W / t.b.w), base = dTop + 1.2;
    const L = putText(t, k, cx, base);
    if (o.how === 'engrave') { // a little plaque in the snow with the name engraved
      const b = bboxOf(L), pad = 1.8;
      words = cv.m([roundRectD(b.x0 - pad, b.y0 - pad, b.x1 + pad, base + 2, 1.5)]); eng.push(...L);
    } else words = cv.m(L);
  }
  const tr = cv.sub(cv.m(trees), cv.dil(words, 1));
  return { wood: cv.or(fr, cv.and(inn, cv.or(drift, tr, words))), eng, holes };
}

// ---------------- main entry ----------------
export async function xornParts(opts = {}, ctx) {
  const o = { ...DEF, ...opts };
  if (!XORN_STYLES[o.style]) o.style = 'nameband';
  if (!XORN_SCENES[o.scene]) o.scene = 'deer';
  if (!XORN_TOPS[o.top]) o.top = 'none';
  const W = Math.max(40, Math.min(300, +o.W || 80)), s = W / 80;
  const names = String(o.name ?? '').split(/\r?\n/).map(v => v.trim()).filter(Boolean);
  const list = (o.style === 'family' || o.style === 'bauble') ? [''] : (names.length ? names : ['']);
  const rimW = Math.max(2.6, 0.05 * W), parts = [], notes = [], steps = [];
  let dropped = 0;
  const r = Math.max(5, Math.min(14, Math.sqrt(1.6e6 / (W * W * 1.6))));
  const top = o.style === 'bauble' ? (o.top === 'none' ? 'bow' : o.top) : o.top;
  for (const [ni, name] of list.entries()) {
    const layers = o.style === 'layered' ? [4, 3, 2, 1] : [0];
    for (const layer of layers) {
      const capH = o.style === 'bauble' ? 0.09 * W : 0;
      const g = { W, s, Rr: W / 2, cx: W / 2, cy: capH + W / 2, rimW, ri: W / 2 - rimW };
      const cv = new Canvas(-3, -0.4 * W, W + 3, g.cy + W / 2 + 3, r);
      const b = o.style === 'nameband' ? await buildNameband(o, ctx, name, cv, g)
        : o.style === 'script' ? await buildScript(o, ctx, name, cv, g)
        : o.style === 'scene' ? await buildScene(o, ctx, name, cv, g)
        : o.style === 'family' ? await buildFamily(o, ctx, name, cv, g)
        : o.style === 'bauble' ? await buildBauble(o, ctx, name, cv, g)
        : await buildLayer(o, ctx, name, cv, g, layer);
      // the loop and what sits over it (the same on every layer, so the loops line up)
      let deco;
      if (o.style === 'bauble') {
        const cw = 0.12 * W, cap = [roundRectD(g.cx - cw, 0.5, g.cx + cw, capH + 2.5, 1.2 * s)];
        const slots = [0.35, 0.7].map(t => { const y = 0.5 + capH * t; return Prev([[g.cx - cw * 0.72, y - 0.6], [g.cx + cw * 0.72, y - 0.6], [g.cx + cw * 0.72, y + 0.6], [g.cx - cw * 0.72, y + 0.6]]); });
        deco = topDecor(top, g.cx, 0.5, W);
        deco.add.push(...cap); deco.holes.push(...slots);
      } else deco = topDecor(top, g.cx, 0, W);
      let wood = cv.or(b.wood, cv.m(deco.add));
      const hl = [...(b.holes || []), ...deco.holes];
      if (hl.length) wood = cv.sub(wood, cv.m(hl));
      const fin = cv.finish(wood, [g.cx, g.cy + g.Rr - rimW / 2]);
      dropped += fin.dropped;
      const cut = cv.trace(fin);
      const hang = deco.hang;
      const label = o.style === 'layered' ? `Layer ${layer}${layer === 1 ? ' (back)' : layer === 4 ? ' (front)' : ''}${name ? ': ' + name : ''}`
        : `${XORN_STYLES[o.style].split(',')[0].split('(')[0].trim()}${name ? ': ' + name : ''}`;
      parts.push({ name: o.style === 'layered' ? `ornament-${ni + 1}-layer-${layer}` : `ornament-${ni + 1}`, label, w: W, h: g.cy + g.Rr,
        cut: [cut, circleD(hang[0], hang[1], HOLE)], eng: b.eng || [], score: [], hang, res: 16, main: parts.length === 0 });
      if (b.note && !notes.includes(b.note)) notes.push(b.note);
    }
  }
  if (dropped > 4) notes.push('A few tiny loose bits were left out so the ornament stays in one piece.');
  const eng = parts.some(p => p.eng.length);
  if (o.style === 'layered') {
    steps.push('Cut the 4 layers. Sand the edges lightly.',
      'Glue layer 1 (the plain back) to layer 2, then layer 3, then layer 4 (the front), with the loops lined up. A toothpick through the loops keeps them in line.',
      'Paint or stain the layers in different tones before gluing for more depth (optional).', 'Thread a ribbon through the loop.');
  } else {
    if (eng) steps.push('Engrave first, then cut.');
    steps.push('Sand the back lightly, add a ribbon through the loop.');
  }
  const n = parts.length / (o.style === 'layered' ? 4 : 1);
  const sizeText = `${n > 1 ? n + ' ornaments, each ' : 'Ornament '}<b>${Math.round(W)} mm</b> across${o.style === 'layered' ? `, 4 layers (${Math.round(4 * o.t)} mm thick)` : `, ${o.t} mm wood`}`;
  return { parts, notes, steps, sizeText };
}
