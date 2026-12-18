// Wedding, gift and Ramadan stand-up signs: couples under arches, lifting couple with initials, double hearts,
// roses, a Ramadan crescent with a star lattice and mosque, and an Eid lantern.
// All art is drawn here as our own vector shapes (ideas only, nothing traced). Art is drawn in a box about 100 units
// wide (y down) as filled outlines; every string is filled on its own and all are joined (holes sit in the same
// string as the outline around them). Names are cut as part of the piece and welded to rails or frames, and any
// loose bit (an i dot, Arabic dots) gets a short bridge, so each piece comes out of the laser in one piece.
// weddingParts() returns raw project parts for finishProject() in core/projects.js.
import { D } from './shapes.js';
import { moveD, parsePath, transformCmds, cmdsToD, flatten, rasterize } from './geom.js';
import { bboxOf } from './text.js';
import { fitArt } from './templates.js';

export const WED_STYLES = {
  swirl: 'Couple under a swirl arch, names with a heart and the date',
  leafy: 'Couple under a leafy arch with a ribbon banner',
  lift: 'Lifting couple with big initials and the date',
  hearts: 'Double heart: names in the big heart, date or years in the small one',
  rose: 'Rose with a heart and swirls',
  stem: 'Single long-stem rose',
  ramadan: 'Ramadan crescent with star lattice, mosque and greeting',
  lantern: 'Eid / Ramadan lantern with greeting',
};
export const WED_USES = {
  stand: 'Stand-up sign with tabs in a slotted base',
  cake: 'Cake topper with spikes',
  hang: 'Hanging ornament with a loop',
  plain: 'Plain piece (no base, spikes or loop)',
};

// ---------------- drawing helpers (unit box) ----------------
const TAU = 2 * Math.PI;
const circ = (cx, cy, r, n = 32) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(TAU * i / n), cy + r * Math.sin(TAU * i / n)]);
const ell = (cx, cy, rx, ry, a = 0, n = 40) => Array.from({ length: n }, (_, i) => { const t = TAU * i / n, x = rx * Math.cos(t), y = ry * Math.sin(t); return [cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a)]; });
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const qb = (p0, p1, p2, n = 10) => Array.from({ length: n }, (_, i) => { const t = (i + 1) / n, u = 1 - t; return [u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]]; });
const cb = (p0, p1, p2, p3, n = 16) => Array.from({ length: n }, (_, i) => { const t = (i + 1) / n, u = 1 - t; return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]; });
// a point list from a start point and segments: [x, y] is a line, [[c1], [c2], [end]] a cubic curve
const path = (start, ...segs) => { const pts = [start]; let cur = start; for (const s of segs) { if (typeof s[0] === 'number') { pts.push(s); cur = s; } else { pts.push(...cb(cur, s[0], s[1], s[2])); cur = s[2]; } } return pts; };
const curve = (p0, p1, p2, p3, n = 24) => [p0, ...cb(p0, p1, p2, p3, n)];
const flipX = (pts, m) => pts.map(([x, y]) => [2 * m - x, y]).reverse();
const move = (pts, dx, dy, s = 1) => pts.map(([x, y]) => [x * s + dx, y * s + dy]);
const rot = (pts, a, cx = 0, cy = 0) => { const c = Math.cos(a), s = Math.sin(a); return pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]); };
const area = r => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
function offsetPoly(pts, d) {
  const s = Math.sign(area(pts)) || 1, n = pts.length, N = [];
  for (let i = 0; i < n; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % n], L = Math.hypot(x1 - x0, y1 - y0) || 1; N.push([s * (y1 - y0) / L, -s * (x1 - x0) / L]); }
  return pts.map((p, i) => { const a = N[(i - 1 + n) % n], b = N[i], k = Math.max(0.3, 1 + a[0] * b[0] + a[1] * b[1]); return [p[0] + d * (a[0] + b[0]) / k, p[1] + d * (a[1] + b[1]) / k]; });
}
// a line of width w (or tapering from w0 to w1) as one outline, with round ends
function stroke(pts, w0, w1 = w0, caps = true) {
  const n = pts.length, L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    const w = (w0 + (w1 - w0) * i / Math.max(1, n - 1)) / 2, nx = -dy / l * w, ny = dx / l * w;
    L.push([pts[i][0] + nx, pts[i][1] + ny]); R.push([pts[i][0] - nx, pts[i][1] - ny]);
  }
  const out = [D([...L, ...R.reverse()])];
  if (caps) out.push(D(circ(pts[0][0], pts[0][1], w0 / 2, 16)), D(circ(pts[n - 1][0], pts[n - 1][1], w1 / 2, 16)));
  return out;
}
// a spiral curl that starts at `from` and winds inwards around c, ending in a small ball
function curl(from, c, turns, dir, w0, w1) {
  const r0 = Math.hypot(from[0] - c[0], from[1] - c[1]), a0 = Math.atan2(from[1] - c[1], from[0] - c[0]), n = Math.ceil(40 * turns), pts = [];
  for (let i = 0; i <= n; i++) { const u = i / n, a = a0 + dir * TAU * turns * u, r = r0 * (1 - 0.74 * u); pts.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); }
  const s = stroke(pts, w0, w1);
  s.push(D(circ(pts[n][0], pts[n][1], w1 * 0.95, 16)));
  return s;
}
function heartPts(cx, top, w, n = 96) {
  const k = w / 32, pts = [];
  for (let i = 0; i < n; i++) { const t = TAU * i / n; pts.push([cx + k * 16 * Math.sin(t) ** 3, top + k * (11.8 - (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)))]); }
  return pts; // height is about 0.9 w
}
const starPts = (cx, cy, R, ri = R * 0.45, n = 5, a0 = -Math.PI / 2) => Array.from({ length: 2 * n }, (_, i) => { const a = a0 + Math.PI * i / n, r = i % 2 ? ri : R; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
function roundRect(x0, y0, x1, y1, r, n = 8) {
  r = Math.max(0, Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2));
  const c = [[x1 - r, y0 + r, -Math.PI / 2], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, Math.PI / 2], [x0 + r, y0 + r, Math.PI]], out = [];
  for (const [cx, cy, a0] of c) for (let i = 0; i <= n; i++) { const a = a0 + Math.PI / 2 * i / n; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return out;
}
// an arched opening: flat bottom, round top
function archPts(x0, x1, yb, yt, n = 16) {
  const r = (x1 - x0) / 2, cx = x0 + r, pts = [[x0, yb], [x1, yb], [x1, yt + r]];
  for (let i = 1; i < n; i++) { const a = Math.PI * i / n; pts.push([cx + r * Math.cos(a), yt + r - r * Math.sin(a)]); }
  pts.push([x0, yt + r]);
  return pts;
}
// a pointed (ogee-like) arch opening
function pointArch(x0, x1, yb, ys, yt) {
  const cx = (x0 + x1) / 2;
  return [[x0, yb], [x1, yb], [x1, ys], ...qb([x1, ys], [x1, (ys + yt) / 2 + 1], [cx, yt], 10), ...qb([cx, yt], [x0, (ys + yt) / 2 + 1], [x0, ys], 10).slice(0, -1)];
}
// a filled leaf from base to tip, with a cut slit along the middle vein and two side veins
// a leaf joined to its stem by a short stalk as wide as the stem, so the join is never a thin point
function leafOn(base, tip, wid, side, w) {
  const a = [base[0] + (tip[0] - base[0]) * 0.28, base[1] + (tip[1] - base[1]) * 0.28];
  return [leaf(base, tip, wid, side), ...stroke([base, a], w, w * 0.8)];
}
function leaf(base, tip, wid, side = 1, veins = true) {
  const [bx, by] = base, [tx, ty] = tip, L = Math.hypot(tx - bx, ty - by), a = Math.atan2(ty - by, tx - bx);
  const loc = [];
  const n = 18;
  for (let i = 0; i <= n; i++) { const u = i / n; loc.push([u * L, -wid / 2 * Math.sin(Math.PI * u ** 0.8) * (1 + 0.08 * side)]); }
  for (let i = n - 1; i > 0; i--) { const u = i / n; loc.push([u * L, wid / 2 * Math.sin(Math.PI * u ** 0.8)]); }
  const T = p => p.map(([x, y]) => [bx + x * Math.cos(a) - y * Math.sin(a), by + x * Math.sin(a) + y * Math.cos(a)]);
  if (!veins) return D(T(loc));
  const sw = Math.max(0.55, wid * 0.07), holes = [];
  // middle vein slit
  const mid = []; for (let i = 0; i <= 10; i++) { const u = 0.16 + 0.62 * i / 10; mid.push([u * L, -sw / 2 * Math.sin(Math.PI * i / 10)]); }
  for (let i = 9; i > 0; i--) { const u = 0.16 + 0.62 * i / 10; mid.push([u * L, sw / 2 * Math.sin(Math.PI * i / 10)]); }
  holes.push(T(mid));
  // side vein slits, angled forwards
  for (const [u, s] of [[0.36, -1], [0.5, 1], [0.6, -1]]) {
    const p0 = [u * L, s * wid * 0.1], p1 = [(u + 0.16) * L, s * wid * 0.3], v = [];
    for (let i = 0; i <= 6; i++) { const t = i / 6; v.push([p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t - sw * 0.45 * Math.sin(Math.PI * t)]); }
    for (let i = 5; i > 0; i--) { const t = i / 6; v.push([p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t + sw * 0.45 * Math.sin(Math.PI * t)]); }
    holes.push(T(v));
  }
  return D(T(loc), ...holes);
}

// ---------------- couples ----------------
// Groom faces right on the left, bride faces left on the right. Ground at y = 98. Returns { cut, eng }.
function groom(lw, armTo = null) {
  const cut = [], eng = [];
  cut.push(D(ell(37, 11, 5.3, 6.6, 0.12)), D([[41.6, 9.2], [44, 12.6], [41.6, 14]]));
  cut.push(D(path([31.6, 9.6], [[31.8, 5.6], [35, 3.6], [38.4, 4]], [[41.2, 4.4], [42.6, 6.4], [42.4, 8.4]], [36, 8.6], [34.6, 11.4], [32.6, 13]))); // hair
  cut.push(D(rect(34.6, 15.5, 38.8, 22)));
  cut.push(D(path([29.4, 22], [[27.6, 27], [27.2, 36], [28, 44]], [[28.4, 48], [28, 51], [28.2, 53.6]], [43.8, 53], [[44, 45], [44.4, 34], [43.4, 26.4]], [[42.8, 23.4], [41, 21.6], [38.6, 21]], [34.6, 21])));
  cut.push(...stroke(curve([30.6, 24], [29, 33], [28.4, 41], [30.2, 49]), 4.6, 3.4));
  const arm = armTo ? curve([40.4, 24.6], [44.6, 30], [armTo[0] - 4, armTo[1] - 2], armTo) : curve([40.4, 24.6], [44.2, 30], [45, 37.6], [49, 43.8]);
  cut.push(...stroke(arm, 4.4, 3.2));
  // legs
  cut.push(D(path([28.4, 52], [[29.2, 62], [29.6, 76], [29.4, 92]], [28, 95.4], [[27.6, 97], [28.6, 98], [30.6, 98]], [35.8, 98], [35.4, 93.6], [[35.8, 80], [36, 64], [36, 53]])));
  cut.push(D(path([37.4, 53], [[38.2, 64], [39.4, 80], [40.2, 93.4]], [39.6, 98], [46.6, 98], [[46.8, 96.4], [45.8, 95.2], [44.6, 94.8]], [[44.2, 82], [43.8, 64], [43.6, 52.6]])));
  // engraved details: lapels, bow tie, buttons, trouser crease
  const e = Math.max(0.45, lw * 0.28);
  eng.push(...stroke([[35, 22.4], [37.6, 31], [41.6, 23]], e), ...stroke([[37.6, 31], [37.6, 51]], e));
  eng.push(D([[35.2, 23.2], [37, 24.4], [38.8, 23], [38.8, 26], [37, 24.8], [35.2, 26]]));
  eng.push(D(circ(38.6, 38, 0.6, 12)), D(circ(38.6, 43, 0.6, 12)));
  return { cut, eng };
}
function bride(lw, dx = 0, armTo = null, bouquet = true) {
  const cut = [], eng = [], M = p => move(p, dx, 0);
  cut.push(D(M(ell(61.2, 12.6, 5, 6.3, -0.12))), D(M([[56.8, 11], [54.6, 14.6], [56.8, 15.4]])));
  cut.push(D(M(ell(64.4, 10.6, 3.8, 5.2, 0.4))), D(M(circ(66.6, 7.6, 3.5))));
  cut.push(D(M(rect(59.2, 17.4, 63.2, 23.4))));
  cut.push(D(M(path([55.6, 23.6], [[55, 30], [56.8, 36], [57.4, 41]], [65.8, 41], [[66.2, 36], [67.6, 30], [67, 23.8]], [[64.6, 22.4], [61, 22.2], [58.4, 22.6]]))));
  const arm = armTo ? curve(M([[56.6, 25]])[0], M([[54, 31]])[0], [armTo[0] + 4, armTo[1] + 2], armTo) : M(curve([56.6, 25], [54.2, 31], [53.6, 38], [51, 44]));
  cut.push(...stroke(arm, 3.6, 2.8));
  // gown and veil
  cut.push(D(M(path([57.2, 40], [[55, 58], [50.4, 80], [48.6, 98]], [93.6, 98], [[88, 94], [80, 86], [74.4, 74]], [[70.4, 64], [66.8, 52], [66, 40]]))));
  cut.push(D(M(path([65.6, 6.4], [[76, 13], [82.6, 40], [86.4, 76]], [[82, 70], [77.6, 62], [74, 56]], [[70, 42], [68.4, 24], [64.6, 13.4]]))));
  if (bouquet) {
    cut.push(D(M(circ(55.4, 45.4, 2.7, 20))), D(M(circ(53.2, 47.6, 2.2, 18))), D(M(circ(57.8, 47.8, 2.3, 18))), D(M(circ(55.6, 49.4, 2.1, 18))));
    cut.push(...stroke(M([[55.6, 50], [54.6, 55.6]]), 1.6, 1.2));
  }
  const e = Math.max(0.45, lw * 0.28);
  eng.push(...stroke(M(curve([57.6, 40.6], [60, 41.8], [63, 41.8], [65.6, 40.6])), e));
  // gown folds
  eng.push(...stroke(M(curve([60.4, 44], [59.4, 60], [57.4, 78], [56.4, 94])), e * 0.9), ...stroke(M(curve([63.6, 44], [64.4, 60], [67, 78], [70, 94])), e * 0.9));
  return { cut, eng };
}
function couple(pose, lw) {
  if (pose === 'lift') return liftCouple(lw);
  if (pose === 'embrace') {
    const g = groom(lw, [55.6, 40]), b = bride(lw, -9.5, [41.4, 25.4], false);
    return { cut: [...g.cut, ...b.cut], eng: [...g.eng, ...b.eng] };
  }
  const g = groom(lw), b = bride(lw);
  return { cut: [...g.cut, ...b.cut], eng: [...g.eng, ...b.eng] };
}
// groom holds the bride up; she leans down to him with her legs kicked back. Drawn with the groom facing right,
// then mirrored so he faces left and the bride's legs kick out to the left. Box about 8..72 wide, ground y = 98.
function liftCouple(lw) {
  const cut = [], eng = [];
  // groom: head tipped back, face at her waist
  cut.push(D(ell(42.6, 30.4, 4.3, 5.3, -0.3)), D([[46.2, 26.8], [48.4, 28.6], [46.4, 30.4]]));
  cut.push(D(path([38.4, 31.4], [[37.8, 27.4], [39.6, 24.6], [42.6, 24.8]], [[44.8, 25], [46.2, 26], [46.4, 27.2]], [41.8, 28.4], [40.8, 31.4], [39.6, 33.6]))); // hair
  cut.push(D(rect(40.4, 34, 44, 40.4)));
  cut.push(D(path([35, 40.6], [[33.6, 46], [33.6, 56], [34.4, 66]], [48.6, 65.6], [[49, 57], [49.2, 48], [48.2, 42.4]], [[47.4, 40.6], [45.8, 39.6], [44.2, 39.4]], [40.2, 39.4])));
  // his arms around her thighs
  cut.push(...stroke(curve([46.6, 42], [52, 41], [55.4, 39.8], [57.4, 39.4]), 4.2, 3.4));
  cut.push(...stroke(curve([36.6, 42.4], [35.8, 39.6], [37.6, 37.6], [42, 37.4]), 3.8, 3));
  cut.push(D(path([34.6, 65], [[35, 73], [35.4, 82], [35.2, 92.6]], [33.8, 95.6], [[33.4, 97], [34.4, 98], [36.4, 98]], [41.2, 98], [40.8, 93.6], [[41.2, 82], [41.6, 73], [41.6, 65.4]])));
  cut.push(D(path([42.6, 65.4], [[43.4, 73], [44.6, 82], [45.6, 93.6]], [45, 98], [51.8, 98], [[52, 96.4], [51, 95.2], [49.8, 94.8]], [[49.4, 82], [49, 73], [48.6, 65.4]])));
  // bride: held up by her thighs, leaning down to kiss him
  cut.push(D(ell(46.2, 5.4, 3.8, 4.7, 0.62)), D([[43.2, 6.8], [42.2, 9.6], [44.4, 9.2]]));
  cut.push(D(ell(48, 3.2, 3.3, 3.1, 0.4)), D(circ(50.2, 1.6, 2.4)));
  cut.push(D(rect(46.8, 7.8, 50.2, 12.2).map(([x, y]) => [x + (y - 8) * 0.25, y])));
  cut.push(D(path([47, 11.4], [[49, 10], [53.4, 9.8], [55.6, 11]], [[56.8, 16], [57, 22], [56.4, 29.4]], [49.4, 29.6], [[49.8, 22], [48.8, 16], [47, 11.4]])));
  // her arm round his neck
  cut.push(...stroke(curve([48.2, 12.8], [43.2, 15.6], [39.4, 21], [39, 27.6]), 3, 2.4));
  // flared skirt
  cut.push(D(path([49.2, 28.6], [56.8, 28.6], [[59.6, 32], [62.4, 37], [64, 41.6]], [[58, 43.4], [52, 43.2], [46.4, 41.4]], [[47, 36.4], [47.8, 32], [49.2, 28.6]])));
  // legs: one bent with the foot kicked up behind, one hanging
  cut.push(...stroke(curve([59.4, 40.8], [62.4, 43.4], [64.6, 45.6], [66.6, 47.6]), 3.2, 2.7));
  cut.push(...stroke(curve([66.6, 47.6], [69.4, 44.6], [71.6, 40.6], [73.4, 36.4]), 2.7, 2));
  cut.push(D([[72, 36.8], [74, 32.4], [75.8, 32.6], [74.8, 37.2]]));
  cut.push(...stroke(curve([55.4, 42.4], [57.6, 47.4], [60, 52.4], [62.6, 57]), 3, 2.2));
  cut.push(D([[61.4, 56], [66.2, 59], [65.4, 60.6], [61, 58.2]]));
  const e = Math.max(0.45, lw * 0.28);
  eng.push(...stroke([[40.8, 40], [42.4, 47], [45, 40.2]], e), ...stroke([[42.4, 47], [42.4, 64.6]], e));
  eng.push(...stroke(curve([49.4, 29.2], [51.8, 30], [54.4, 30], [56.6, 29.2]), e));
  // mirror: groom faces left, her legs kick out to the left
  const flip = ds => ds.map(d => cmdsToD(transformCmds(parsePath(d), [-1, 0, 0, 1, 88, 0])));
  return { cut: flip(cut), eng: flip(eng) };
}

// ---------------- arches, banners and ornaments ----------------
// a swirl arch: a round-topped frame line with scrolls on the outside and a heart at the top
function swirlArch(x0, x1, yb, yTop, lw) {
  const cx = (x0 + x1) / 2, r = (x1 - x0) / 2, ys = yTop + r;
  const line = [[x0, yb], [x0, ys]];
  for (let i = 1; i < 40; i++) { const a = Math.PI + Math.PI * i / 40; line.push([cx + r * Math.cos(a), ys + r * Math.sin(a)]); }
  line.push([x1, ys], [x1, yb]);
  const out = [...stroke(line, lw * 1.25)];
  const inner = [[x0 + 3.4, yb], [x0 + 3.4, ys]];
  for (let i = 1; i < 40; i++) { const a = Math.PI + Math.PI * i / 40; inner.push([cx + (r - 3.4) * Math.cos(a), ys + (r - 3.4) * Math.sin(a)]); }
  inner.push([x1 - 3.4, ys], [x1 - 3.4, yb]);
  out.push(...stroke(inner, lw * 0.9));
  // scrolls along the outside of each side, mirrored
  const side = [];
  const scr = (from, c, turns, dir, w0, w1) => side.push(...curl(from, c, turns, dir, w0, w1));
  const sw = lw * 1.1, ew = lw * 0.75;
  const h = yb - ys;
  for (const [f, s] of [[0.12, 1], [0.36, -1], [0.6, 1], [0.84, -1]]) {
    const y = yb - h * f;
    scr([x0, y], [x0 - 4.6, y - 3.4 * s], 1.05, s > 0 ? 1 : -1, sw, ew);
  }
  // scrolls on the shoulders of the arch
  for (const [a, s] of [[200, 1], [232, -1]]) {
    const rad = a * Math.PI / 180, p = [cx + r * Math.cos(rad), ys + r * Math.sin(rad)], n = [Math.cos(rad), Math.sin(rad)];
    scr(p, [p[0] + n[0] * 4.6 - n[1] * 3 * s, p[1] + n[1] * 4.6 + n[0] * 3 * s], 1.05, s, sw, ew);
  }
  // inner small curls hanging from the inner line near the top
  side.push(...curl([cx - (r - 3.4) * Math.cos(Math.PI * 0.22), ys - (r - 3.4) * Math.sin(Math.PI * 0.22)], [cx - (r - 8) * Math.cos(Math.PI * 0.2), ys - (r - 8.2) * Math.sin(Math.PI * 0.2)], 0.9, -1, lw * 0.9, lw * 0.7));
  out.push(...side, ...side.map(d => cmdsToD(transformCmds(parsePath(d), [-1, 0, 0, 1, 2 * cx, 0]))));
  // heart at the top with a little curl each side
  out.push(D(heartPts(cx, yTop - 8.4, 9.6)));
  out.push(...curl([cx - 3.4, yTop - 1], [cx - 7.4, yTop - 5], 0.9, 1, lw * 0.9, lw * 0.7));
  out.push(...curl([cx + 3.4, yTop - 1], [cx + 7.4, yTop - 5], 0.9, -1, lw * 0.9, lw * 0.7));
  return out;
}
// a leafy arch: thin round-topped frame with vines of leaves climbing both sides (more on the left)
function leafyArch(x0, x1, yb, yTop, lw, withHearts = true) {
  const cx = (x0 + x1) / 2, r = (x1 - x0) / 2, ys = yTop + r;
  const pt = s => { // s from 0 (bottom left) to 1 (bottom right) along the arch
    const L1 = yb - ys, L2 = Math.PI * r, tot = 2 * L1 + L2, d = s * tot;
    if (d < L1) return [x0, yb - d, -Math.PI / 2];
    if (d < L1 + L2) { const a = Math.PI + (d - L1) / r; return [cx + r * Math.cos(a), ys + r * Math.sin(a), a + Math.PI / 2]; }
    return [x1, ys + (d - L1 - L2), Math.PI / 2];
  };
  const line = []; for (let i = 0; i <= 80; i++) { const [x, y] = pt(i / 80); line.push([x, y]); }
  const out = [...stroke(line, lw * 1.2)];
  const eng = [];
  // a vine weaving along the arch with leaves on both sides
  const vine = (s0, s1, amp, n) => {
    const pts = [];
    for (let i = 0; i <= n * 6; i++) { const s = s0 + (s1 - s0) * i / (n * 6), [x, y, a] = pt(s), w = amp * Math.sin(i / 6 * Math.PI); pts.push([x + Math.cos(a - Math.PI / 2) * w, y + Math.sin(a - Math.PI / 2) * w]); }
    out.push(...stroke(pts, lw * 0.95));
    for (let i = 0; i < n * 2; i++) {
      const s = s0 + (s1 - s0) * (i + 0.5) / (n * 2), [x, y, a] = pt(s), side = i % 2 ? 1 : -1;
      const dir = a + side * 0.75 + (s1 > s0 ? 0 : Math.PI), Lf = 14.5 - 3 * Math.abs(Math.sin(i * 1.7));
      const base = [x + Math.cos(a - Math.PI / 2) * side * 1.2, y + Math.sin(a - Math.PI / 2) * side * 1.2];
      out.push(leaf(base, [base[0] + Math.cos(dir) * Lf, base[1] + Math.sin(dir) * Lf], Lf * 0.42, side, false));
      eng.push(...stroke([base, [base[0] + Math.cos(dir) * Lf * 0.75, base[1] + Math.sin(dir) * Lf * 0.75]], Math.max(0.45, lw * 0.25)));
    }
  };
  vine(0.04, 0.6, 2, 6);
  vine(0.96, 0.76, 2, 2);
  if (withHearts) for (const [s, d, w] of [[0.62, 5.6, 4.4], [0.7, 4.4, 3.4], [0.8, 7.2, 3.6]]) {
    const [x, y, a] = pt(s), p = [x + Math.cos(a + Math.PI / 2) * d, y + Math.sin(a + Math.PI / 2) * d];
    out.push(D(heartPts(p[0], p[1] - w * 0.45, w)), ...stroke([[x, y], [p[0], p[1] - w * 0.2]], Math.max(1.1, lw * 0.6), Math.max(1.1, lw * 0.6), false));
  }
  return { cut: out, eng };
}
// a ribbon banner: a gently curved band with folded swallow-tail ends. Returns { cut, eng, rect } (rect is the band face)
function ribbon(x0, x1, y, h, lw) {
  const cx = (x0 + x1) / 2, sag = h * 0.28, tail = h * 1.05, fold = h * 0.5;
  const yAt = x => y + sag * (1 - ((x - cx) / ((x1 - x0) / 2)) ** 2) * 0; // flat face, curved tails
  const face = [[x0 + tail, y], [x1 - tail, y], [x1 - tail, y + h], [x0 + tail, y + h]];
  const tl = [[x0 + tail + 1, y + fold * 0.4], [x0 + tail - fold * 0.4, y + fold * 0.6], [x0, y + fold * 0.55], [x0 + tail * 0.42, y + fold * 0.55 + h * 0.5], [x0, y + fold * 0.55 + h], [x0 + tail - fold * 0.4, y + fold * 0.55 + h], [x0 + tail + 1, y + h]];
  const tr = flipX(tl, cx);
  const cut = [D(face), D(tl), D(tr)];
  // folds: small dark triangles where the band turns back
  const eng = [D([[x0 + tail, y + h], [x0 + tail - fold * 0.4, y + fold * 0.55 + h], [x0 + tail, y + fold * 0.55 + h - 0.6]]), D(flipX([[x0 + tail, y + h], [x0 + tail - fold * 0.4, y + fold * 0.55 + h], [x0 + tail, y + fold * 0.55 + h - 0.6]], cx))];
  const e = Math.max(0.4, lw * 0.22);
  eng.push(...stroke([[x0 + tail + 1.6, y + 1.2], [x1 - tail - 1.6, y + 1.2]], e), ...stroke([[x0 + tail + 1.6, y + h - 1.2], [x1 - tail - 1.6, y + h - 1.2]], e));
  void yAt;
  return { cut, eng, rect: { x0: x0 + tail + 2, y0: y + 2.2, x1: x1 - tail - 2, y1: y + h - 2.2 } };
}

// ---------------- roses ----------------
// a rose head about 40 wide centred at (cx, cy) (s scales it): a solid bloom with the petal edges cut as thin slits
function slit(pts, w) {
  const n = pts.length, L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    const h = w / 2 * Math.sin(Math.PI * i / (n - 1)) ** 0.6;
    L.push([pts[i][0] - dy / l * h, pts[i][1] + dx / l * h]); R.push([pts[i][0] + dy / l * h, pts[i][1] - dx / l * h]);
  }
  return [...L, ...R.reverse().slice(1, -1)];
}
function roseHead(cx, cy, s, lw) {
  const T = pts => move(pts, cx, cy, s), sw = Math.max(1.2, lw * 0.62) / s;
  const bloom = path([0, 21], [[-9, 20.6], [-17.6, 11], [-18.4, -1]], [[-21.4, -4], [-21.6, -9.6], [-17.4, -12.6]], [[-14.6, -17.8], [-8, -20.6], [-2.4, -17.8]], [[2, -20.8], [11, -20.4], [15.4, -15.4]], [[18.8, -12.4], [21.6, -6], [18.4, -1.6]], [[17.6, 11], [9, 20.6], [0, 21]]);
  const holes = [
    curve([-15.4, -1.2], [-9.6, 9.8], [9.6, 9.8], [15.4, -2.2]),
    curve([-11.2, -5.6], [-6.4, 2], [6.6, 2], [11.4, -6.6]),
    curve([-14.6, -4.4], [-15.4, -9.6], [-13, -13.4], [-7.4, -15]),
    curve([14.8, -5.2], [15.4, -10.4], [12.6, -14], [6.6, -15.4]),
    curve([-10, 11.6], [-6, 16], [3, 16.6], [8.6, 12.6]),
  ].map(p => slit(p, sw));
  // the bud: a spiral slit
  const sp = []; for (let i = 0; i <= 44; i++) { const u = i / 44, a = -2.6 + u * 1.55 * TAU, r = 6 * (1 - 0.72 * u); sp.push([-0.4 + r * Math.cos(a), -9.4 + r * Math.sin(a)]); }
  holes.push(slit(sp, sw));
  return [D(T(bloom), ...holes.map(T))];
}
function thorn(p, a, len, w) { return D([[p[0] + Math.cos(a + 1.57) * w, p[1] + Math.sin(a + 1.57) * w], [p[0] + Math.cos(a) * len, p[1] + Math.sin(a) * len], [p[0] - Math.cos(a + 1.57) * w, p[1] - Math.sin(a + 1.57) * w]]); }

// ---------------- Ramadan ----------------
// crescent: big circle (cx, cy, R) minus a circle (ix, iy, r). Returns the outline points.
function crescentPts(cx, cy, R, ix, iy, r, n = 120) {
  const d = Math.hypot(ix - cx, iy - cy), phi = Math.atan2(iy - cy, ix - cx), psi = phi + Math.PI;
  const al = Math.acos((R * R + d * d - r * r) / (2 * R * d)), be = Math.acos((r * r + d * d - R * R) / (2 * r * d));
  const outer = []; for (let i = 0; i <= n; i++) { const a = phi + al + (TAU - 2 * al) * i / n; outer.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]); }
  const inner = []; for (let i = 1; i < n; i++) { const a = psi - be + 2 * be * i / n; inner.push([ix + r * Math.cos(a), iy + r * Math.sin(a)]); }
  const last = outer[outer.length - 1];
  const d0 = Math.hypot(inner[0][0] - last[0], inner[0][1] - last[1]), d1 = Math.hypot(inner[inner.length - 1][0] - last[0], inner[inner.length - 1][1] - last[1]);
  return [...outer, ...(d0 < d1 ? inner : inner.reverse())];
}
// 8-point star holes on a grid with small squares between, kept where `ok` says the whole hole fits
function starLattice(x0, y0, x1, y1, step, ok) {
  const holes = [];
  for (let y = y0; y <= y1; y += step) for (let x = x0; x <= x1; x += step) {
    const s = starPts(x, y, step * 0.4, step * 0.27, 8, -Math.PI / 2 + Math.PI / 8);
    if (s.every(ok)) holes.push(s);
    const q = rot(rect(x + step / 2 - step * 0.1, y + step / 2 - step * 0.1, x + step / 2 + step * 0.1, y + step / 2 + step * 0.1), Math.PI / 4, x + step / 2, y + step / 2);
    if (q.every(ok)) holes.push(q);
  }
  return holes;
}
function onion(cx, yb, w, h) {
  // an onion dome: base width w at yb, bulges out, then to a point h above
  return path([cx - w / 2, yb], [[cx - w * 0.78, yb - h * 0.34], [cx - w * 0.36, yb - h * 0.62], [cx, yb - h]], [[cx + w * 0.36, yb - h * 0.62], [cx + w * 0.78, yb - h * 0.34], [cx + w / 2, yb]]);
}
// mosque skyline between x0 and x1 standing on y = g, about h tall. Returns { cut: [solid strings with holes] }
function mosque(x0, x1, g, h, lw) {
  const W = x1 - x0, cx = (x0 + x1) / 2, cut = [], eng = [];
  const bodyTop = g - h * 0.3, drumTop = g - h * 0.42;
  // main hall with door and windows cut out
  const door = archPts(cx - W * 0.055, cx + W * 0.055, g - lw * 0.0 - 0.01, g - h * 0.2);
  const wins = [-0.22, -0.13, 0.13, 0.22].map(f => archPts(cx + W * f - W * 0.026, cx + W * f + W * 0.026, g - h * 0.06, g - h * 0.22));
  door[0][1] = g - lw * 1.2; door[1][1] = g - lw * 1.2; // keep a strip under the door so the hall stays joined
  cut.push(D(rect(x0 + W * 0.12, bodyTop, x1 - W * 0.12, g), door, ...wins));
  // drum and central dome with a finial
  cut.push(D(rect(cx - W * 0.16, drumTop, cx + W * 0.16, bodyTop + 0.5), ...[-0.09, 0, 0.09].map(f => archPts(cx + W * f - W * 0.02, cx + W * f + W * 0.02, bodyTop - h * 0.025, drumTop + h * 0.03))));
  cut.push(D(onion(cx, drumTop + 0.4, W * 0.36, h * 0.4)));
  const e = Math.max(0.45, lw * 0.25);
  for (const f of [-0.5, 0, 0.5]) eng.push(...stroke(curve([cx + f * W * 0.15, drumTop - 0.6], [cx + f * W * 0.2, drumTop - h * 0.14], [cx + f * W * 0.12, drumTop - h * 0.28], [cx, drumTop - h * 0.37]), e));
  eng.push(...stroke([[cx - W * 0.15, drumTop + h * 0.02], [cx + W * 0.15, drumTop + h * 0.02]], e), ...stroke([[x0 + W * 0.13, bodyTop + h * 0.03], [x1 - W * 0.13, bodyTop + h * 0.03]], e));
  const ft = drumTop - h * 0.4;
  cut.push(...stroke([[cx, ft + h * 0.07], [cx, ft - h * 0.07]], lw * 0.8), D(circ(cx, ft - h * 0.035, lw * 0.85, 16)));
  cut.push(D(crescentPts(cx, ft - h * 0.1, h * 0.05 + lw * 0.6, cx + h * 0.03, ft - h * 0.115, h * 0.045 + lw * 0.3, 40)));
  // side domes on the wings
  for (const s of [-1, 1]) {
    const dx = cx + s * W * 0.27;
    cut.push(D(rect(dx - W * 0.08, bodyTop - h * 0.06, dx + W * 0.08, bodyTop + 0.5)));
    cut.push(D(onion(dx, bodyTop - h * 0.06 + 0.4, W * 0.15, h * 0.2)));
    cut.push(...stroke([[dx, bodyTop - h * 0.19], [dx, bodyTop - h * 0.31]], lw * 0.75), D(circ(dx, bodyTop - h * 0.315, lw * 0.75, 14)));
  }
  // two minarets with balconies and pointed caps
  for (const s of [-1, 1]) {
    const mx = cx + s * W * 0.44, mw = Math.max(lw * 2.2, W * 0.05), top = g - h * 0.82;
    cut.push(D(rect(mx - mw / 2, top, mx + mw / 2, g), ...[0.3, 0.55].map(f => archPts(mx - mw * 0.2, mx + mw * 0.2, g - h * f, g - h * (f + 0.07)))));
    for (const f of [0.62, 0.78]) cut.push(D(roundRect(mx - mw * 0.85, g - h * f - lw * 0.7, mx + mw * 0.85, g - h * f + lw * 0.7, lw * 0.5, 4)));
    cut.push(D([[mx - mw * 0.62, top + 0.4], [mx + mw * 0.62, top + 0.4], [mx, top - h * 0.12]]));
    cut.push(...stroke([[mx, top - h * 0.05], [mx, top - h * 0.16]], lw * 0.75), D(circ(mx, top - h * 0.165, lw * 0.75, 14)));
  }
  // the ground strip that joins it all
  cut.push(D(rect(x0, g - lw * 1.3, x1, g)));
  return { cut, eng };
}
// an Eid lantern (fanous) about 46 wide, top of its ring at y0. Returns { cut, eng, bottom }
function lantern(cx, y0, lw) {
  const cut = [], eng = [];
  // hanging ring and cap
  const rr = 4.2;
  cut.push(D(circ(cx, y0 + rr, rr, 28), circ(cx, y0 + rr, rr - Math.max(1.8, lw * 1.2), 24)));
  cut.push(D(path([cx - 9, y0 + 22], [[cx - 9, y0 + 15], [cx - 3, y0 + 10], [cx, y0 + 7.6]], [[cx + 3, y0 + 10], [cx + 9, y0 + 15], [cx + 9, y0 + 22]])));
  cut.push(D(roundRect(cx - 14, y0 + 21, cx + 14, y0 + 26, 2)));
  // the body: widens, then narrows to a pointed bottom
  const top = y0 + 26, mid = y0 + 56, bot = y0 + 74;
  const body = path([cx - 13, top], [cx + 13, top], [[cx + 21, top + 10], [cx + 23, mid - 10], [cx + 21, mid]], [[cx + 18, mid + 8], [cx + 10, bot - 6], [cx + 6, bot]], [cx - 6, bot], [[cx - 10, bot - 6], [cx - 18, mid + 8], [cx - 21, mid]], [[cx - 23, mid - 10], [cx - 21, top + 10], [cx - 13, top]]);
  // three arched windows, the side ones narrower, and a star in the middle window's top
  const wins = [
    pointArch(cx - 5, cx + 5, mid + 2, top + 14, top + 6),
    pointArch(cx - 15.4, cx - 8.4, mid - 1, top + 15, top + 9),
    pointArch(cx + 8.4, cx + 15.4, mid - 1, top + 15, top + 9),
  ];
  const dots = [-12, -6, 0, 6, 12].map(dx => rot(rect(cx + dx - 1.3, mid + 7 - 1.3, cx + dx + 1.3, mid + 7 + 1.3), Math.PI / 4, cx + dx, mid + 7));
  const lower = [rot(rect(cx - 2, bot - 9.6, cx + 2, bot - 5.6), Math.PI / 4, cx, bot - 7.6)];
  cut.push(D(body, ...wins, dots[1], dots[3], ...lower));
  // a star hanging in the middle window and a crescent in each side window, joined by thin rods
  cut.push(D(starPts(cx, mid - 12, 4.2, 2, 8)), ...stroke([[cx, top + 6], [cx, mid - 12]], lw * 0.8), ...stroke([[cx, mid - 12], [cx, mid + 4.5]], lw * 0.8));
  for (const s of [-1, 1]) cut.push(...stroke([[cx + s * 11.9, top + 9], [cx + s * 11.9, mid - 1]], lw * 0.75));
  // bottom finial
  cut.push(D([[cx - 4, bot - 0.5], [cx + 4, bot - 0.5], [cx + 1.2, bot + 5], [cx, bot + 8], [cx - 1.2, bot + 5]]), D(circ(cx, bot + 3, 2.2, 18)));
  eng.push(...stroke(curve([cx - 18, top + 11], [cx - 10, top + 8.6], [cx + 10, top + 8.6], [cx + 18, top + 11]), Math.max(0.45, lw * 0.25)));
  return { cut, eng, bottom: bot + 8 };
}

// ---------------- the styles ----------------
// Each returns { cut, eng, texts, foot: { x0, x1, y }, top: [x, y], base }
// texts: { kind: 'weld' (cut, standing on a rail at y = base) | 'eng' (engraved in rect), role, ... }
function styleSwirl(lw) {
  const cut = [], eng = [];
  cut.push(...swirlArch(14, 86, 98, 10, lw));
  const c = couple('embrace', lw);
  const cp = ds => moveD(ds, 50 - 52 * 0.86, 22, 0.86); // fit the couple inside the arch
  cut.push(...cp(c.cut)); eng.push(...cp(c.eng));
  // ground rail, names window, then a band with the date
  cut.push(D(roundRect(4, 105.6, 96, 108.4, 1.4)));
  cut.push(...stroke([[4.4, 105.8], [4.4, 133]], lw * 1.3), ...stroke([[95.6, 105.8], [95.6, 133]], lw * 1.3));
  cut.push(D(roundRect(2, 124, 98, 135, 3)));
  return {
    cut, eng, foot: { x0: 2, x1: 98, y: 135 }, top: [50, 0.6], base: 'oval',
    texts: [
      { kind: 'weld', role: 'names', sep: 'heart', x0: 9, x1: 91, base: 124.4, maxH: 14.6 },
      { kind: 'eng', role: 'date', rect: { x0: 20, y0: 126.6, x1: 80, y1: 132.6 } },
    ],
  };
}
function styleLeafy(lw) {
  const cut = [], eng = [];
  const a = leafyArch(16, 84, 98, 4, lw);
  cut.push(...a.cut); eng.push(...a.eng);
  const c = couple('facing', lw);
  const cp = ds => moveD(ds, 50 - 57 * 0.88, 12.4, 0.88);
  cut.push(...cp(c.cut)); eng.push(...cp(c.eng));
  const r = ribbon(4, 96, 72, 13, lw);
  cut.push(...r.cut); eng.push(...r.eng);
  cut.push(D(roundRect(10, 97, 90, 108, 3)));
  return {
    cut, eng, foot: { x0: 10, x1: 90, y: 108 }, top: [50, 3.4], base: 'rect',
    texts: [
      { kind: 'eng', role: 'names', rect: r.rect, sep: '&' },
      { kind: 'eng', role: 'date', rect: { x0: 24, y0: 99.6, x1: 76, y1: 105.4 } },
    ],
  };
}
function styleLift(lw) {
  const cut = [], eng = [];
  const c = couple('lift', lw);
  cut.push(...c.cut); eng.push(...c.eng);
  // rails for the initials and the two lines of the date, joined to the groom
  cut.push(...stroke([[44, 50], [97, 50]], lw * 1.15), ...stroke([[42, 75], [97, 75]], lw * 1.15));
  cut.push(D(roundRect(2, 98, 98, 104, 3)));
  return {
    cut, eng, foot: { x0: 2, x1: 98, y: 104 }, top: [40, 0], base: 'round',
    texts: [
      { kind: 'weld', role: 'initials', x0: 49, x1: 97, base: 50.4, maxH: 44 },
      { kind: 'weld', role: 'date1', x0: 52, x1: 96, base: 75.4, maxH: 19 },
      { kind: 'weld', role: 'date2', x0: 52, x1: 96, base: 98.4, maxH: 19 },
    ],
  };
}
function styleHearts(lw) {
  const cut = [], eng = [];
  const big = heartPts(40, 4, 78), ringW = lw * 2.1, inner = offsetPoly(big, -ringW);
  cut.push(D(big, inner));
  const small = heartPts(81, 44, 31);
  cut.push(D(small));
  cut.push(D(roundRect(14, 72, 96, 80, 3)));
  // names stand on two swash rails across the big heart
  const chord = (poly, y) => { const xs = []; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; if ((p[1] - y) * (q[1] - y) < 0) xs.push(p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1])); } return [Math.min(...xs), Math.max(...xs)]; };
  const sw = (y, x1max) => { const [a, b] = chord(inner, y); const x1 = Math.min(b, x1max); cut.push(...stroke(curve([a - 0.6, y], [a + (x1 - a) * 0.3, y + 1.4], [a + (x1 - a) * 0.7, y + 1.4], [x1 + 0.6, y]), lw * 1.05)); return [a, x1]; };
  const [a1, b1] = sw(32, 99), [a2, b2] = sw(50, chord(small, 50)[0] + 1);
  return {
    cut, eng, foot: { x0: 14, x1: 96, y: 80 }, top: [24, 6], base: 'round',
    texts: [
      { kind: 'weld', role: 'name1', x0: a1 + 4, x1: b1 - 4, base: 32.6, maxH: 15 },
      { kind: 'weld', role: 'name2amp', x0: a2 + 1, x1: b2 - 1, base: 50.6, maxH: 13 },
      { kind: 'eng', role: 'small', rect: { x0: 71, y0: 51, x1: 91, y1: 63 } },
      { kind: 'eng', role: 'dateIfLine', rect: { x0: 30, y0: 73.6, x1: 80, y1: 78.6 } },
    ],
  };
}
function styleRose(lw) {
  const cut = [], eng = [];
  cut.push(...roseHead(50, 22, 1.05, lw * 1.05));
  const stem = curve([50, 42], [48, 58], [52.6, 74], [50, 96]);
  cut.push(...stroke(stem, lw * 1.4, lw * 1.2));
  cut.push(...leafOn([49.4, 52], [30, 46], 10.6, -1, lw), ...leafOn([51.2, 60], [70.6, 52.6], 10.6, 1, lw));
  cut.push(...curl([50.6, 66], [60, 67.6], 1.15, 1, lw * 1.1, lw * 0.8), ...curl([49.6, 47.6], [42, 56.4], 1.1, -1, lw * 1.05, lw * 0.8));
  const ht = heartPts(50, 70, 30);
  cut.push(D(ht));
  cut.push(...curl([38, 76], [33, 84], 1.1, -1, lw, lw * 0.8), ...curl([62, 76], [67, 84], 1.1, 1, lw, lw * 0.8));
  cut.push(D(roundRect(38, 95, 62, 101, 2.6)));
  return {
    cut, eng, foot: { x0: 38, x1: 62, y: 101 }, top: [50, 3], base: 'oval',
    texts: [{ kind: 'eng', role: 'heartNames', rect: { x0: 40, y0: 74, x1: 60, y1: 86 } }],
  };
}
function styleStem(lw) {
  const cut = [], eng = [];
  cut.push(...roseHead(30, 24, 1.2, lw * 1.05));
  const stem = curve([30, 46], [26, 90], [34, 130], [30, 176]);
  cut.push(...stroke(stem, lw * 1.5, lw * 1.25));
  // sepals under the head
  cut.push(D([[22, 44], [30, 40.6], [38, 44], [34, 46.4], [30, 50], [26, 46.4]]));
  cut.push(...leafOn([29.4, 72], [6, 62], 13, -1, lw), ...leafOn([31.2, 92], [55, 82.6], 13, 1, lw), ...stroke(curve([29.4, 72], [24, 69], [16, 66], [12, 64.6]), lw * 0.8, lw * 0.6));
  for (const [i, s] of [[0.28, 1], [0.42, -1], [0.58, 1], [0.7, -1], [0.82, 1]]) {
    const k = Math.round(i * (stem.length - 1)), p = stem[k], q = stem[Math.min(stem.length - 1, k + 1)], a = Math.atan2(q[1] - p[1], q[0] - p[0]);
    cut.push(thorn([p[0] + Math.cos(a + s * 1.57) * lw * 0.55, p[1] + Math.sin(a + s * 1.57) * lw * 0.55], a + s * 1.0 - 0.5, 4.2, 1.6));
  }
  cut.push(D(roundRect(20, 175, 40, 181, 2.6)));
  return { cut, eng, foot: { x0: 20, x1: 40, y: 181 }, top: [30, 3.6], base: 'oval', texts: [] };
}
function styleRamadan(lw) {
  const cut = [], eng = [];
  const C = [50, 50, 46], I = [66, 46, 40];
  const cres = crescentPts(C[0], C[1], C[2], I[0], I[1], I[2]);
  const m = lw * 1.3;
  const ok = ([x, y]) => Math.hypot(x - C[0], y - C[1]) < C[2] - m && Math.hypot(x - I[0], y - I[1]) > I[2] + m;
  const holes = starLattice(4, 6, 80, 96, 6.6, ok);
  cut.push(D(cres, ...holes));
  // mosque in the opening, its ground strip joined to the crescent; greeting on a rail below
  const g = 62;
  const mq = mosque(36, 96, g, 44, lw);
  cut.push(...mq.cut); eng.push(...mq.eng);
  cut.push(...stroke([[24, g - 0.6], [96, g - 0.6]], lw * 1.2));
  cut.push(...stroke([[38, 82], [96, 82]], lw * 1.2), ...stroke([[96, g], [96, 82]], lw * 1.2), ...stroke([[70, 82], [70, 88]], lw * 1.2));
  cut.push(D(roundRect(24, 92, 76, 100, 3)));
  return {
    cut, eng, foot: { x0: 24, x1: 76, y: 100 }, top: [50, 4], base: 'rect',
    texts: [{ kind: 'weld', role: 'greeting', x0: 46, x1: 92, base: 82.4, maxH: 15.6, rtl: true }],
  };
}
function styleLantern(lw) {
  const cut = [], eng = [];
  const L = lantern(50, 0, lw);
  cut.push(...L.cut); eng.push(...L.eng);
  // a small crescent and star either side, hung from the cap
  for (const s of [-1, 1]) {
    const x = 50 + s * 30;
    cut.push(...stroke(curve([50 + s * 13, 23.4], [50 + s * 20, 22], [x, 22], [x, s < 0 ? 31 : 35.6]), lw * 0.8));
    if (s < 0) cut.push(D(crescentPts(x, 36, 6.4, x + 3, 34.6, 5.4, 50)));
    else cut.push(D(starPts(x, 35.6, 6.2, 2.8, 5)));
  }
  // greeting plaque: a frame with the words cut and welded to its lower rail
  const y0 = L.bottom - 1.2;
  cut.push(D(roundRect(8, y0, 92, y0 + 3, 1.4)), ...stroke([[9.4, y0 + 1], [9.4, y0 + 30]], lw * 1.3), ...stroke([[90.6, y0 + 1], [90.6, y0 + 30]], lw * 1.3));
  cut.push(...curl([8, y0 + 8], [3, y0 + 12], 1, -1, lw * 1.1, lw * 0.8), ...curl([92, y0 + 8], [97, y0 + 12], 1, 1, lw * 1.1, lw * 0.8));
  cut.push(D(roundRect(6, y0 + 24, 94, y0 + 33, 3)));
  return {
    cut, eng, foot: { x0: 6, x1: 94, y: y0 + 33 }, top: [50, 0], base: 'rect', hasLoop: true,
    texts: [
      { kind: 'weld', role: 'greeting', x0: 14, x1: 86, base: y0 + 24.4, maxH: 18.4, rtl: true },
      { kind: 'eng', role: 'date', rect: { x0: 26, y0: y0 + 26, x1: 74, y1: y0 + 31 } },
    ],
  };
}
const STYLE_FN = { swirl: styleSwirl, leafy: styleLeafy, lift: styleLift, hearts: styleHearts, rose: styleRose, stem: styleStem, ramadan: styleRamadan, lantern: styleLantern };

// ---------------- motifs for the motif picker ----------------
const fit100 = ds => fitArt(ds, { x0: 2, y0: 2, x1: 98, y1: 98 });
const M_LW = 2.2;
export const WED_MOTIFS = {
  wedfacing: { label: 'Bride and groom holding hands', group: 'occasions3', get d() { return fit100(couple('facing', M_LW).cut); } },
  wedembrace: { label: 'Bride and groom embracing', group: 'occasions3', get d() { return fit100(couple('embrace', M_LW).cut); } },
  wedlift: { label: 'Groom lifting the bride', group: 'occasions3', get d() { return fit100(couple('lift', M_LW).cut); } },
  swirlarch: { label: 'Swirl arch with a heart', group: 'occasions3', get d() { return fit100(swirlArch(14, 86, 98, 10, M_LW)); } },
  leafyarch: { label: 'Leafy arch with hearts', group: 'occasions3', get d() { return fit100(leafyArch(16, 84, 98, 4, M_LW).cut); } },
  ribbonbanner: { label: 'Ribbon banner', group: 'occasions3', get d() { return fit100(ribbon(4, 96, 40, 14, M_LW).cut); } },
  roseline: { label: 'Rose (line art)', group: 'occasions3', get d() { return fit100(roseHead(50, 50, 2, M_LW * 1.6)); } },
  rosestem: { label: 'Long-stem rose', group: 'occasions3', get d() { return fit100(styleStem(M_LW).cut); } },
  roseheart: { label: 'Rose with a heart and swirls', group: 'occasions3', get d() { return fit100(styleRose(M_LW).cut); } },
  doubleheart: { label: 'Double heart', group: 'occasions3', get d() { return fit100([D(heartPts(40, 4, 78), offsetPoly(heartPts(40, 4, 78), -5)), D(heartPts(77, 40, 36))]); } },
  mosque: { label: 'Mosque skyline', group: 'occasions3', get d() { return fit100(mosque(4, 96, 90, 80, M_LW).cut); } },
  crescentlattice: { label: 'Crescent with star lattice', group: 'occasions3', get d() { const C = [50, 50, 46], I = [66, 46, 40], m = M_LW * 1.3; return fit100([D(crescentPts(50, 50, 46, 66, 46, 40), ...starLattice(4, 6, 80, 96, 6.6, ([x, y]) => Math.hypot(x - C[0], y - C[1]) < C[2] - m && Math.hypot(x - I[0], y - I[1]) > I[2] + m))]); } },
  starlattice: { label: 'Islamic star lattice panel', group: 'occasions3', get d() { return fit100([D(rect(2, 2, 98, 98), ...starLattice(9, 9, 92, 92, 10, ([x, y]) => x > 5 && x < 95 && y > 5 && y < 95))]); } },
  eidlantern: { label: 'Eid lantern', group: 'occasions3', get d() { return fit100(lantern(50, 2, M_LW).cut); } },
};
export const WED_GROUP = { occasions3: 'Weddings, gifts and Ramadan' };

// ---------------- text ----------------
const AR_FONTS = new Set(['amiri', 'naskh', 'kufi', 'vazir', 'reemkufi', 'harmattan', 'lateef', 'scheher', 'ruqaa', 'mirza', 'jomhuria', 'cairo', 'lalezar', 'rakkas']);
const isArabic = s => /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/.test(s || '');
// split a date in two lines at the last separator: '14.12.2026' -> ['14.12', '2026'], 'July 22, 2023' -> ['July 22,', '2023']
function splitDate(s) {
  const m = (s || '').trim().match(/^(.*\S)[\s./\-,]+(\S+)$/);
  if (!m) return [s || '', ''];
  return [m[1].replace(/[./\-]$/, ''), m[2]];
}
const initialOf = s => { const t = (s || '').trim(); if (!t) return ''; return isArabic(t) ? t.split(/\s+/)[0] : Array.from(t)[0].toUpperCase(); };

// ---------------- welding: bridge any loose bit to the main piece ----------------
// Rasterises the filled strings and shaves `neck` mm off every edge, so a part that hangs on by a join thinner than
// 2 x neck counts as loose. Each loose part gets a bar of width wMM to the nearest point of the main piece.
function weldBridges(ds, wMM, neck = 1.02) {
  const b = bboxOf(ds); if (!b) return [];
  const m = wMM * 2, r = Math.min(8, Math.sqrt(2.5e6 / ((b.w + 2 * m) * (b.h + 2 * m))));
  const W = Math.ceil((b.w + 2 * m) * r), H = Math.ceil((b.h + 2 * m) * r), ox = b.x0 - m, oy = b.y0 - m, N = W * H;
  const cov = new Float32Array(N);
  for (const d of ds) rasterize(flatten(transformCmds(parsePath(d), [r, 0, 0, r, -ox * r, -oy * r]), 0.2), W, H, 1, cov);
  // distance to the nearest empty pixel (chamfer), then keep what is further in than the neck
  const dist = new Float32Array(N);
  for (let i = 0; i < N; i++) dist[i] = cov[i] >= 0.5 ? 1e9 : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (!dist[i]) continue; let v = dist[i]; if (x) v = Math.min(v, dist[i - 1] + 1); if (y) { v = Math.min(v, dist[i - W] + 1); if (x) v = Math.min(v, dist[i - W - 1] + 1.414); if (x < W - 1) v = Math.min(v, dist[i - W + 1] + 1.414); } dist[i] = v; }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; if (!dist[i]) continue; let v = dist[i]; if (x < W - 1) v = Math.min(v, dist[i + 1] + 1); if (y < H - 1) { v = Math.min(v, dist[i + W] + 1); if (x < W - 1) v = Math.min(v, dist[i + W + 1] + 1.414); if (x) v = Math.min(v, dist[i + W - 1] + 1.414); } dist[i] = v; }
  const core = new Uint8Array(N), cut = neck * r; for (let i = 0; i < N; i++) core[i] = dist[i] > cut ? 1 : 0;
  const lab = new Int32Array(N).fill(-1), sizes = [], q = new Int32Array(N);
  const nb = (p, f) => { const x = p % W; if (x > 0) f(p - 1); if (x < W - 1) f(p + 1); if (p >= W) f(p - W); if (p < N - W) f(p + W); };
  for (let i = 0; i < N; i++) {
    if (!core[i] || lab[i] >= 0) continue;
    const id = sizes.length; let h = 0, t = 0; q[t++] = i; lab[i] = id;
    while (h < t) nb(q[h++], n => { if (core[n] && lab[n] < 0) { lab[n] = id; q[t++] = n; } });
    sizes.push(t);
  }
  if (sizes.length < 2) return [];
  const main = sizes.indexOf(Math.max(...sizes)), minPx = Math.max(2, r * r * 0.25);
  // grow outwards from the main core through everything; the first touch of each other core gives its bridge
  const src = new Int32Array(N).fill(-1);
  let h = 0, t = 0;
  for (let i = 0; i < N; i++) if (lab[i] === main) { q[t++] = i; src[i] = i; }
  const done = new Set([main]), out = [];
  for (let k = 0; k < sizes.length; k++) if (sizes[k] < minPx) done.add(k); // specks: not worth a bridge
  while (h < t && done.size < sizes.length) {
    const p = q[h++];
    nb(p, n => {
      if (src[n] >= 0) return;
      const l = lab[n];
      if (l >= 0 && l !== main) {
        if (done.has(l)) { src[n] = src[p]; q[t++] = n; return; }
        done.add(l);
        const sp = src[p], P = [(sp % W + 0.5) / r + ox, (Math.floor(sp / W) + 0.5) / r + oy], Q = [(n % W + 0.5) / r + ox, (Math.floor(n / W) + 0.5) / r + oy];
        out.push(...stroke([P, Q], wMM));
        // the loose part is joined now: grow on from it too
        for (let i = 0; i < N; i++) if (lab[i] === l) { src[i] = i; q[t++] = i; }
        return;
      }
      src[n] = src[p]; q[t++] = n;
    });
  }
  return out;
}

// ---------------- the parts ----------------
const f1 = v => Math.round(v * 10) / 10;
const ringD = r => 'M' + r.map(([x, y]) => `${+x.toFixed(3)} ${+y.toFixed(3)}`).join('L') + 'Z';
const outline = (pts, kerf) => ringD(offsetPoly(pts, kerf / 2));
const hole = (pts, kerf) => ringD(offsetPoly(pts, -kerf / 2));

export async function weddingParts(opts = {}, ctx = {}) {
  const style = STYLE_FN[opts.style] ? opts.style : 'swirl';
  const use = WED_USES[opts.use] ? opts.use : 'stand';
  const W = Math.max(70, Math.min(380, +opts.W || 200)), t = +opts.t || 3, kerf = opts.kerf ?? 0.1;
  const name1 = (opts.name1 ?? 'Saleem').trim(), name2 = (opts.name2 ?? '').trim(), date = (opts.date ?? '14.12.2026').trim();
  const defLine = style === 'ramadan' ? 'أهلاً رمضان' : style === 'lantern' ? 'عيد مبارك' : '';
  const line = (opts.line ?? '').trim() || defLine;
  const font = opts.font || 'lobster', font2 = opts.font2 || 'cinzel', fontAr = opts.fontAr || 'naskh';
  const notes = [], steps = [];
  const BED = 390;

  // room the joints take below the foot and the loop above the top
  const spikeL = Math.max(28, Math.min(45, W * 0.22));
  const below = use === 'cake' ? spikeL : use === 'stand' ? t : 0;
  // scale: W wide unless that makes it too tall for the bed (or the H the user asked for)
  let lw = 1.6, A = STYLE_FN[style](lw), ab = bboxOf(A.cut);
  const above = use === 'hang' && !A.hasLoop ? 12 : 0;
  const maxH = Math.min(BED - below - above, +opts.H || BED);
  let k = Math.min(W / ab.w, maxH / ab.h);
  // lines are lw wide and taper to 0.75 lw at most, so keep 0.75 lw at 2.3 mm or more
  lw = Math.max(1.6, 3.1 / k);
  if (lw > 1.6) { A = STYLE_FN[style](lw); ab = bboxOf(A.cut); k = Math.min(W / ab.w, maxH / ab.h); }
  if (lw * k * 0.75 < 2.2) notes.push('The design is small: the thinnest parts are under 2.2 mm, so cut slowly or make it bigger.');
  const ox = -ab.x0 * k, oy = -ab.y0 * k + above;
  const X = x => ox + x * k, Y = y => oy + y * k;
  const cut = moveD(A.cut, ox, oy, k), eng = A.eng.length ? moveD(A.eng, ox, oy, k) : [];
  const pw = ab.w * k, ph = ab.h * k + above;
  const lwmm = Math.max(2.3, lw * k);

  // ---- words ----
  const shape = async (s, f) => {
    if (!s) return null;
    if (!ctx.text) return null;
    const fk = isArabic(s) && !AR_FONTS.has(f) ? fontAr : f;
    boldMM = Math.max(0, opts.bold ?? THIN[fk] ?? 1);
    try { const tx = await ctx.text(s, fk); return tx?.d?.length ? tx : null; } catch (e) { notes.push('The words could not be shaped: ' + e.message); return null; }
  };
  if (!ctx.text) notes.push('No text engine: the words were left out.');
  const nameFont = (isArabic(name1) || isArabic(name2)) ? fontAr : font;
  const amp = (isArabic(name1) || isArabic(name2)) ? ' و ' : ' & ';
  // put shaped text on a baseline (mm), fitting between x0 and x1 and at most hMax tall above the baseline
  const onRail = (tx, x0, x1, base, hMax, extraW = 0) => {
    const b = bboxOf(tx.d), up = Math.max(1, -b.y0);
    const s = Math.min((x1 - x0 - extraW) / b.w, hMax / up);
    return { s, w: b.w * s, b };
  };
  // welded words get a thin band round every outline so hairlines come out at least about 2 mm wide
  const THIN = { greatvibes: 1.9, sacramento: 2.1, dancing: 1.3, amatic: 1.6, playfair: 1.2, amiri: 1.3, scheher: 1.2, ruqaa: 1.2, berkshire: 1.1 };
  let boldMM = 1;
  const bolden = ds => boldMM ? ds.flatMap(d => flatten(parsePath(d), 0.05).filter(r => r.length > 2).flatMap(r => stroke([...r, r[0], r[1]], boldMM, boldMM, false))) : [];
  const place = (tx, s, x, base) => { const b = bboxOf(tx.d), ds = moveD(tx.d, x - b.x0 * s, base, s); return [...ds, ...bolden(ds)]; };
  const [d1, d2] = splitDate(date);
  for (const T of A.texts) {
    if (T.kind === 'weld') {
      const x0 = X(T.x0), x1 = X(T.x1), base = Y(T.base), hMax = T.maxH * k;
      if (T.role === 'names' && T.sep === 'heart') {
        const a = await shape(name1, nameFont), c = await shape(name2, nameFont);
        if (!a && !c) continue;
        const ba = a ? bboxOf(a.d) : { w: 0, y0: -1 }, bc = c ? bboxOf(c.d) : { w: 0, y0: -1 };
        // one name only: no heart between, the name sits in the middle (an empty field is left out)
        const both = !!(a && c), up = Math.max(-ba.y0, -bc.y0, 1), gapU = both ? up * 0.18 : 0, heartU = both ? up * 0.62 : 0;
        const s = Math.min((x1 - x0) / (ba.w + bc.w + 2 * gapU + heartU), hMax / up);
        let x = (x0 + x1) / 2 - (ba.w + bc.w + 2 * gapU + heartU) * s / 2;
        if (a) { cut.push(...place(a, s, x, base)); x += ba.w * s; }
        x += gapU * s;
        const hw = heartU * s; if (both) cut.push(D(heartPts(x + hw / 2, base - hw * 0.84, hw)));
        x += hw + gapU * s;
        if (c) cut.push(...place(c, s, x, base));
        continue;
      }
      const str = T.role === 'initials' ? [name1, name2].filter(Boolean).map(initialOf).join(isArabic(name1 || name2) ? ' و ' : '&')
        : T.role === 'date1' ? d1 : T.role === 'date2' ? d2 : T.role === 'name1' ? name1 : T.role === 'name2amp' ? (name2 ? (name1 ? amp.trim() + ' ' : '') + name2 : '')
          : T.role === 'greeting' ? line : '';
      const f = T.role.startsWith('date') ? font2 : T.role === 'greeting' ? (isArabic(line) ? fontAr : font) : nameFont;
      const tx = await shape(str, f);
      if (!tx) continue;
      const { s, w } = onRail(tx, x0, x1, base, hMax);
      const x = T.role === 'initials' ? (x0 + x1) / 2 - w / 2 : (x0 + x1) / 2 - w / 2;
      cut.push(...place(tx, s, x, base));
    } else {
      const R = { x0: X(T.rect.x0), y0: Y(T.rect.y0), x1: X(T.rect.x1), y1: Y(T.rect.y1) };
      let str = '', f = font2;
      if (T.role === 'date') str = [date, style !== 'ramadan' && style !== 'lantern' && line ? line : ''].filter(Boolean).join('  ·  ');
      else if (T.role === 'names') { str = [name1, name2].filter(Boolean).join(amp); f = nameFont; }
      else if (T.role === 'heartNames') { str = [name1, name2].filter(Boolean).join(amp); f = nameFont; }
      else if (T.role === 'small') { str = line || date; f = isArabic(str) ? fontAr : line ? font : font2; }
      else if (T.role === 'dateIfLine') { str = line ? date : ''; }
      if (!str) continue;
      // two lines for long words in a tall box
      const tall = (R.y1 - R.y0) / (R.x1 - R.x0) > 0.4;
      const words = str.split(/\s+/);
      if (tall && words.length > 1 && str.length > 8) {
        const mid = Math.ceil(words.length / 2), l1 = words.slice(0, mid).join(' '), l2 = words.slice(mid).join(' ');
        const t1 = await shape(l1, f), t2 = await shape(l2, f);
        const hh = (R.y1 - R.y0) / 2;
        if (t1) eng.push(...fitArt(t1.d, { ...R, y1: R.y0 + hh - 0.6 }));
        if (t2) eng.push(...fitArt(t2.d, { ...R, y0: R.y0 + hh + 0.6 }));
      } else {
        const tx = await shape(str, f);
        if (tx) eng.push(...fitArt(tx.d, R));
      }
    }
  }

  // ---- loop, joints and the main piece ----
  const fx0 = X(A.foot.x0), fx1 = X(A.foot.x1), fy = Y(A.foot.y), fw = fx1 - fx0;
  let hangPt = null;
  if (use === 'hang') {
    if (A.hasLoop) hangPt = [X(A.top[0]), Y(A.top[1]) + 4.2 * k];
    else {
      const tx = X(A.top[0]), ty = Y(A.top[1]), rr = 5.2;
      cut.push(D(circ(tx, ty - 7, rr, 32), circ(tx, ty - 7, 2.6, 24)), ...stroke([[tx, ty - 7 + rr - 0.6], [tx, ty + 2]], Math.max(3, lwmm)));
      hangPt = [tx, ty - 7];
    }
  }
  const nTabs = fw >= 60 ? 2 : 1;
  const tabW = nTabs === 2 ? Math.max(10, Math.min(18, fw * 0.12)) : Math.max(8, Math.min(16, fw * 0.4));
  const tabX = nTabs === 2 ? [fx0 + fw * 0.22, fx1 - fw * 0.22] : [(fx0 + fx1) / 2];
  if (use === 'stand') for (const x of tabX) cut.push(D(rect(x - tabW / 2, fy - 1, x + tabW / 2, fy + t)));
  if (use === 'cake') {
    const sx = fw >= 50 ? [fx0 + fw * 0.28, fx1 - fw * 0.28] : [(fx0 + fx1) / 2];
    for (const x of sx) cut.push(D([[x - 4.5, fy - 1], [x + 4.5, fy - 1], [x + 1.6, fy + spikeL - 1.5], [x, fy + spikeL], [x - 1.6, fy + spikeL - 1.5]]));
  }
  // anything loose (an i dot, Arabic dots, a word that does not touch its rail) gets a bridge
  const bridges = weldBridges(cut, lwmm);
  if (bridges.length) cut.push(...bridges);

  const mainName = { stand: 'sign', cake: 'topper', hang: 'ornament', plain: 'piece' }[use];
  const pieceH = Math.max(ph, fy + below);
  const parts = [{
    name: mainName, label: { stand: 'Decorated sign', cake: 'Cake topper', hang: 'Hanging ornament', plain: 'Decorated piece' }[use],
    w: pw, h: pieceH, cut: [], cutUnion: cut, eng, score: [], res: 12, main: true, ...(hangPt ? { hang: hangPt } : {}),
  }];

  if (use === 'stand') {
    // base: round, oval or rounded rectangle, with a slot under each tab
    const shapeB = A.base;
    const span = tabX[tabX.length - 1] - tabX[0] + tabW;
    const bw = shapeB === 'round' ? Math.min(BED, Math.max(span + 40, 90)) : Math.min(BED, fw + (shapeB === 'oval' ? 34 : 20));
    const bh = shapeB === 'round' ? bw : Math.max(42, Math.min(80, pw * 0.36));
    let pts;
    if (shapeB === 'round') pts = circ(bw / 2, bh / 2, bw / 2, 120);
    else if (shapeB === 'oval') pts = ell(bw / 2, bh / 2, bw / 2, bh / 2, 0, 120);
    else pts = roundRect(0, 0, bw, bh, 8);
    const base = { name: 'base', label: shapeB === 'round' ? 'Round slotted base' : shapeB === 'oval' ? 'Oval slotted base' : 'Slotted base', w: bw, h: bh, cut: [outline(pts, kerf)], eng: [], score: [] };
    const sy = bh / 2 - t / 2, shift = bw / 2 - (fx0 + fx1) / 2;
    for (const x of tabX) base.cut.push(hole(rect(shift + x - tabW / 2 - 0.2 - kerf / 2, sy - kerf / 2, shift + x + tabW / 2 + 0.2 + kerf / 2, sy + t + kerf / 2), kerf));
    base.slots = { count: tabX.length, w: t, len: tabW + 0.4 };
    parts.push(base);
    steps.push('Sand the burn marks off the sign.', `Push the ${tabX.length > 1 ? 'two tabs' : 'tab'} into the ${tabX.length > 1 ? 'slots' : 'slot'} of the base and glue from below.`);
    notes.push(`Slots are ${f1(t + kerf)} × ${f1(tabW + 0.4)} mm once cut, for ${f1(t)} mm material.`);
  } else if (use === 'cake') {
    steps.push('Sand the burn marks off, and seal the wood with a food-safe finish.', 'Wrap the spikes in cling film or food-safe tape, then push them into the cake.');
    notes.push(`Spikes are ${f1(spikeL)} mm long. Use food-safe wood or acrylic for the parts that touch the cake.`);
  } else if (use === 'hang') {
    steps.push('Sand the burn marks off.', 'Tie a ribbon through the loop to hang it.');
  } else steps.push('Sand the burn marks off.');
  if (bridges.length) notes.push(`${bridges.length / 3} small bridge${bridges.length > 3 ? 's join' : ' joins'} loose bits of the letters, so the piece stays in one piece.`);
  if (style === 'ramadan' || style === 'lantern') notes.push(`The greeting "${line}" is cut into the sign; change it in the text box.`);
  const sizeText = `${f1(pw)} × ${f1(pieceH)} mm ${WED_USES[use].toLowerCase()}`;
  return { parts, notes, steps, sizeText, title: WED_STYLES[style] };
}

// drawing helpers shared with core/events2.js
export const WED_HELPERS = { stroke, circ, ell, rect, heartPts, starPts, roundRect, offsetPoly, weldBridges, roseHead, leaf, crescentPts, cb, path, curve, move, rot, flipX };

// the standing couple (groom and bride) in a 100 box with the ground at y = 98, for other projects: { cut, eng }
export const WED_COUPLE = (lw = 2.2, pose = 'stand') => couple(pose, lw);
