// Decorated stand-up pieces: napkin holders, wedding toppers on a slotted base and cake toppers.
// All art is drawn here as our own vector shapes (ideas only, nothing traced). Art is drawn in a box
// 100 units wide (y down) as filled outlines; every string is filled on its own and all are joined,
// so a hole sits in the same string as the outline around it (D() winds it the other way).
// standParts() turns the art into raw project parts for finishProject() in core/projects.js.
import { D } from './shapes.js';
import { moveD, parsePath, transformCmds, cmdsToD } from './geom.js';
import { bboxOf } from './text.js';
import { fitArt } from './templates.js';

export const STAND_STYLES = {
  doves: 'Napkin holder: two doves with a heart',
  couple: 'Couple in a heart with swirls (wedding topper)',
  hearts: 'Napkin holder: hearts and swirls',
  trees: 'Napkin holder: Christmas trees and star',
  names: 'Napkin holder with your names',
  church: 'Church with a cross (Alqosh, baptism, first communion)',
  ramadan: 'Ramadan arch with crescent and lantern',
};
export const STAND_USES = {
  napkin: 'Napkin holder (two sides and a base)',
  topper: 'Stand-up topper on a slotted base',
  cake: 'Cake topper with spikes',
};

// ---------------- drawing helpers (unit box) ----------------
const circ = (cx, cy, r, n = 32) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(2 * Math.PI * i / n), cy + r * Math.sin(2 * Math.PI * i / n)]);
const ell = (cx, cy, rx, ry, n = 36, a = 0) => Array.from({ length: n }, (_, i) => { const t = 2 * Math.PI * i / n, x = rx * Math.cos(t), y = ry * Math.sin(t); return [cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a)]; });
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const qb = (p0, p1, p2, n = 10) => Array.from({ length: n }, (_, i) => { const t = (i + 1) / n, u = 1 - t; return [u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]]; });
const cb = (p0, p1, p2, p3, n = 14) => Array.from({ length: n }, (_, i) => { const t = (i + 1) / n, u = 1 - t; return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]; });
// a point list from a start point and segments: [x, y] is a line, [[c1], [c2], [end]] a cubic curve
const path = (start, ...segs) => { const pts = [start]; let cur = start; for (const s of segs) { if (typeof s[0] === 'number') { pts.push(s); cur = s; } else { pts.push(...cb(cur, s[0], s[1], s[2])); cur = s[2]; } } return pts; };
const mirror = (pts, m = 50) => pts.map(([x, y]) => [2 * m - x, y]).reverse();
const move = (pts, dx, dy, s = 1) => pts.map(([x, y]) => [x * s + dx, y * s + dy]);
const area = r => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
function offsetPoly(pts, d) {
  const s = Math.sign(area(pts)) || 1, n = pts.length, N = [];
  for (let i = 0; i < n; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % n], L = Math.hypot(x1 - x0, y1 - y0) || 1; N.push([s * (y1 - y0) / L, -s * (x1 - x0) / L]); }
  return pts.map((p, i) => { const a = N[(i - 1 + n) % n], b = N[i], k = Math.max(0.3, 1 + a[0] * b[0] + a[1] * b[1]); return [p[0] + d * (a[0] + b[0]) / k, p[1] + d * (a[1] + b[1]) / k]; });
}
// a line of width w (or tapering from w0 to w1) as one outline
function stroke(pts, w0, w1 = w0, capEnd = true) {
  const n = pts.length, L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    const w = (w0 + (w1 - w0) * i / (n - 1)) / 2, nx = -dy / l * w, ny = dx / l * w;
    L.push([pts[i][0] + nx, pts[i][1] + ny]); R.push([pts[i][0] - nx, pts[i][1] - ny]);
  }
  const out = [D([...L, ...R.reverse()])];
  // round ends so joins look smooth
  out.push(D(circ(pts[0][0], pts[0][1], w0 / 2, 16)));
  if (capEnd) out.push(D(circ(pts[n - 1][0], pts[n - 1][1], w1 / 2, 16)));
  return out;
}
// a spiral curl: starts at `from` (on whatever it hangs from) and winds inwards around c
function curl(from, c, turns, dir, w0, w1) {
  const r0 = Math.hypot(from[0] - c[0], from[1] - c[1]), a0 = Math.atan2(from[1] - c[1], from[0] - c[0]), n = Math.ceil(40 * turns), pts = [];
  for (let i = 0; i <= n; i++) { const u = i / n, a = a0 + dir * 2 * Math.PI * turns * u, r = r0 * (1 - 0.78 * u); pts.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); }
  const s = stroke(pts, w0, w1);
  s.push(D(circ(pts[n][0], pts[n][1], w1 * 0.9, 16))); // a little ball at the end of the curl
  return s;
}
function heartPts(cx, top, w, n = 90) {
  // the classic heart curve, scaled to width w, top of the lobes at `top`
  const k = w / 32, pts = [];
  for (let i = 0; i < n; i++) { const t = 2 * Math.PI * i / n; pts.push([cx + k * 16 * Math.sin(t) ** 3, top + k * (11.8 - (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)))]); }
  return pts; // height is about 0.9 w
}
const starPts = (cx, cy, R, ri = R * 0.45, n = 5, a0 = -Math.PI / 2) => Array.from({ length: 2 * n }, (_, i) => { const a = a0 + Math.PI * i / n, r = i % 2 ? ri : R; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });

// ---------------- the art ----------------
// Each style returns { art: [path strings], sink, textRect? } in the unit box: 100 wide, bottom of the art at its largest y.
// lw is the thinnest line in units (so it is at least about 2.2 mm once scaled).

// a dove facing right, beak tip at (44, 11), wings raised
function dovePts() {
  const body = path([44, 11], [[41.5, 8.6], [40, 5], [36.5, 5]], [[33, 5], [31.4, 8], [32, 11]], [[32.5, 14], [30, 16], [26, 17]],
    [[18, 18.5], [10, 18.5], [2, 16.5]], [0, 20.5], [3.5, 21.6], [0.8, 24.6], [[8, 25.5], [12, 27.5], [16, 29.5]],
    [[22, 33], [30, 33], [35, 27.5]], [[38, 23.5], [38.6, 17.5], [40.2, 14.6]], [[41.5, 13.2], [43, 12.6], [44, 11]]);
  // raised wing: leading edge up from the shoulder, scalloped feather tips coming back down
  const tips = [[12, -3], [9.5, 3], [11, 8.5], [14.5, 13], [20, 16.5]];
  const wing = path([32, 14], [[31.5, 7], [25, -1.5], [12, -3]]);
  for (let i = 0; i < tips.length - 1; i++) { const a = tips[i], b = tips[i + 1], m = [(a[0] + b[0]) / 2 - 3, (a[1] + b[1]) / 2 + 1]; wing.push(...qb(a, m, b, 6)); }
  wing.push([26, 17]);
  // feather lines on the wing as thin slits (holes): they make it read as a wing
  return { body, wing, eye: [38.6, 8.4] };
}
function artDoves(lw) {
  const dv = dovePts(), dx = 2.6, dy = 4.5;
  const L = { body: move(dv.body, dx, dy), wing: move(dv.wing, dx, dy), eye: [dv.eye[0] + dx, dv.eye[1] + dy] };
  const slits = [[[24, 3.5], [16.5, 7.5]], [[26, 7.5], [17, 11.5]], [[27.5, 11.5], [20, 15]]].map(s => move(s, dx, dy));
  const slitHole = ([a, b]) => { const w = 0.75, dX = b[0] - a[0], dY = b[1] - a[1], l = Math.hypot(dX, dY), nx = -dY / l * w, ny = dX / l * w; return [[a[0] + nx, a[1] + ny], [b[0], b[1]], [a[0] - nx, a[1] - ny]]; };
  const art = [];
  for (const side of [0, 1]) {
    const f = p => (side ? mirror(p) : p);
    const eye = side ? [100 - L.eye[0], L.eye[1]] : L.eye;
    art.push(D(f(L.body), circ(eye[0], eye[1], Math.max(1.1, lw * 0.45), 14)));
    art.push(D(f(L.wing), ...slits.map(s => f(slitHole(s)))));
  }
  // heart held between the beaks
  art.push(D(heartPts(50, 8.5 + dy - 4, 12)));
  // the branch they sit on, with legs and leaves
  const by = 41.5;
  art.push(...stroke(path([3, by + 0.5], [[25, by - 2.5], [75, by - 2.5], [97, by + 0.5]]), lw * 1.1));
  art.push(D([[4, by + 0.5], ...cb([4, by + 0.5], [25, by - 2], [75, by - 2], [96, by + 0.5]), [96, by + 5], [4, by + 5]])); // fill under the branch down to the stand
  for (const x of [22, 29]) { art.push(...stroke([[x, 34], [x + 0.6, by - 1.2]], lw * 0.7)); art.push(...stroke([[100 - x, 34], [100 - x - 0.6, by - 1.2]], lw * 0.7)); }
  for (const [x, a] of [[6, -0.9], [11, -0.5], [89, 0.5], [94, 0.9], [47, -0.25], [53, 0.25]]) art.push(D(ell(x, by - 3.4, 1.6, 3.6, 20, a)));
  return { art, sink: 5.5 };
}

function couplePts() {
  // local box: about 30..92 wide, 6..100 tall; groom on the left facing right, bride on the right facing left
  const s = [];
  // groom: head with short hair, nose, neck, jacket with tails, two legs with a gap, shoes
  // faces in profile meet at the lips (the kiss); foreheads and chins keep a gap so it reads
  const face = [[40, 23], ...cb([40, 23], [35, 21], [34.5, 8], [42, 6.4]), ...cb([42, 6.4], [45.5, 6], [47.6, 8.5], [47.8, 11.4]), [49.3, 14.3], [48.2, 15.2],
    [49.6, 16.2], [48.7, 17], [49.3, 17.8], ...cb([49.3, 17.8], [49, 19.6], [48.2, 20.6], [46.6, 21]), [45.6, 23]];
  s.push(D(face));
  s.push(D(path([35.4, 13.5], [[35, 6.6], [41, 5], [45, 5.8]], [[47.6, 6.4], [48.4, 8.2], [48, 9.4]], [[45, 8.8], [42, 9.2], [40.5, 11.5]], [38.6, 15.5]))); // his hair
  // hers: the same profile turned round and a little smaller, lips on his lips
  const herFace = mirror(face, 49.6).map(([x, y]) => [49.6 + (x - 49.6) * 0.92, 16.3 + (y - 16.3) * 0.92 + 0.6]);
  s.push(D(herFace));
  s.push(D(rect(40, 20, 45.4, 28)));
  s.push(D(path([31.6, 32], [[32.5, 27], [46, 25.5], [51.5, 29.5]], [53, 44], [51, 60], [[50, 64], [46, 66], [44, 66]], [34, 68], [33.4, 60], [31, 46])));
  s.push(D(rect(34.4, 60, 41.6, 96)), D(rect(42.8, 60, 50, 96)));
  s.push(D(path([34, 93.5], [41.8, 93.5], [[44, 96], [43.5, 100], [41, 100]], [34, 100])), D(path([42.6, 93.5], [50.4, 93.5], [[53.5, 96], [53, 100], [50.4, 100]], [42.6, 100])));
  s.push(...stroke([[49.5, 32], [56, 41], [61, 42.5]], 4.6)); // his arm around her waist
  // bride: head with a bun, nose, neck, bodice, wide gown with a train, veil
  s.push(D(path([52, 9], [[54, 4.6], [61, 4.8], [63, 9.5]], [[64, 14], [62, 19], [57.5, 21]], [[57, 16], [55, 11.5], [52, 9]]))); // her hair
  s.push(D(circ(63.5, 8.6, 3.6, 24))); // bun
  s.push(D(rect(53.8, 21, 58.2, 30)));
  s.push(D(path([53.5, 31], [[56, 28], [62, 28], [65, 31]], [64, 46], [62, 50], [56, 50], [54, 46])));
  s.push(D(path([55.5, 48], [62.5, 48], [[66, 64], [76, 84], [93, 99]], [94, 100], [46, 100], [[48, 84], [53, 66], [55.5, 48]])));
  s.push(D(path([64, 6], [[73, 12], [80, 36], [90, 64]], [[86, 66], [83, 66], [80, 64]], [[74, 44], [69, 24], [62, 14]])));
  return s;
}
function artCouple(lw) {
  const hw = 98, hp = heartPts(50, 1, hw), band = Math.max(3.4, lw * 1.25), inner = offsetPoly(hp, -band);
  const art = [D(hp, inner)], mid = offsetPoly(hp, -band / 2);
  const onRing = (x, y) => mid.reduce((b, p) => (Math.hypot(p[0] - x, p[1] - y) < Math.hypot(b[0] - x, b[1] - y) ? p : b));
  const hb = bboxOf(art), bottom = hb.y1, floorY = bottom - 16;
  // the floor they stand on: a chord across the heart
  const yIn = y => { const xs = []; for (let i = 0; i < inner.length; i++) { const a = inner[i], b = inner[(i + 1) % inner.length]; if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) xs.push(a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])); } return [Math.min(...xs), Math.max(...xs)]; };
  const [fx0, fx1] = yIn(floorY + band * 0.45);
  art.push(D(rect(fx0 - band * 0.5, floorY, fx1 + band * 0.5, floorY + band * 0.9)));
  // the couple, standing on the floor
  const cs = 0.52, couple = moveD(couplePts(), 50 - 58 * cs, floorY + 0.6 - 100 * cs, cs);
  art.push(...couple);
  // swirls hanging in both lobes, and one rising from the floor on each side
  for (const sd of [1, -1]) {
    const X = x => (sd > 0 ? x : 100 - x);
    art.push(...curl(onRing(X(4), 34), [X(16), 35], 1.3, sd > 0 ? 1 : -1, lw * 1.05, lw * 0.75));
    art.push(...curl(onRing(X(22), 3), [X(26), 15], 1.1, sd > 0 ? -1 : 1, lw * 0.95, lw * 0.7));
    art.push(...curl(onRing(X(14), floorY - 6), [X(22), floorY - 6.5], 1.2, sd > 0 ? 1 : -1, lw * 0.9, lw * 0.7));
  }
  // a small heart under the floor, joined to the tip
  art.push(D(heartPts(50, floorY + band + 3.5, 13)));
  art.push(...stroke([[50, floorY + band + 13], [50, bottom - 2]], lw));
  return { art, sink: 7 };
}

function artHearts(lw) {
  const band = Math.max(3, lw * 1.2), art = [];
  // two linked heart rings in the middle
  for (const [cx, w] of [[42, 40], [58, 40]]) { const h = heartPts(cx, 0, w); art.push(D(h, offsetPoly(h, -band))); }
  art.push(D(rect(36, 33.5, 64, 38.6))); // a little plinth under the heart tips
  // swirls on both sides and a small heart at each end
  for (const sd of [1, -1]) {
    const X = x => (sd > 0 ? x : 100 - x);
    art.push(...stroke(path([X(26), 30], [[X(20), 22], [X(12), 22], [X(10), 28]]), lw, lw * 0.85, false));
    art.push(...curl([X(10), 28], [X(14.5), 30], 1.1, sd > 0 ? -1 : 1, lw * 0.85, lw * 0.7));
    art.push(D(heartPts(X(5.5), 29.6, 10)));
    art.push(D(heartPts(X(22), 7, 9)));
    art.push(...stroke(path([X(22), 15], [[X(23), 22], [X(26), 26], [X(29), 28]]), lw * 0.8));
  }
  return { art, sink: 1.2 };
}

function treePts(cx, top, w, h, tiers = 3) {
  // stacked tiers with drooping points (one outline each, they overlap) and a short trunk
  const out = [], tierH = h * 0.86 / tiers;
  for (let i = 0; i < tiers; i++) {
    const y0 = top + i * tierH * 0.82, y1 = y0 + tierH * (i ? 1.25 : 1.05), half = w / 2 * (0.5 + 0.5 * (i + 1) / tiers);
    const right = [...qb([cx, y0], [cx + half * 0.55, y0 + (y1 - y0) * 0.65], [cx + half, y1], 8), ...qb([cx + half, y1], [cx + half * 0.6, y1 - tierH * 0.12], [cx, y1 - tierH * 0.1], 5)];
    out.push(D([[cx, y0], ...right.slice(0, -1), ...mirror(right.slice(0, -1), cx)]));
  }
  const tw = w * 0.09;
  out.push(D(rect(cx - tw, top + h * 0.8, cx + tw, top + h)));
  return out;
}
function artTrees(lw) {
  const art = [], base = 72;
  // ornament holes on each tree
  const dots = (cx, top, w, h) => [[0, 0.42], [-0.18, 0.62], [0.2, 0.68], [-0.26, 0.86], [0.05, 0.85], [0.28, 0.86]].map(([u, v]) => circ(cx + u * w, top + v * h * 0.86, Math.max(1.3, lw * 0.55), 16));
  const holes = [];
  for (const [cx, w, h] of [[23, 34, 46], [77, 34, 46]]) { art.push(...treePts(cx, base - h, w, h)); holes.push(...dots(cx, base - h, w, h).map(c => D(c))); }
  const ch = 62, cw = 44;
  art.push(...treePts(50, base - ch, cw, ch, 4)); holes.push(...dots(50, base - ch, cw, ch).map(c => D(c)));
  // star on top of the middle tree, with a star-shaped window
  art.push(D(starPts(50, base - ch - 1.5, 7.5, 3.4), starPts(50, base - ch - 1.2, 3.2, 1.5)));
  // little snowflakes joined to the side trees by thin twigs
  const flake = (x, y, R) => { const out = []; for (let k = 0; k < 3; k++) { const a = Math.PI / 3 * k; out.push(...stroke([[x - R * Math.cos(a), y - R * Math.sin(a)], [x + R * Math.cos(a), y + R * Math.sin(a)]], lw * 0.62)); } return out; };
  art.push(...flake(8, 20, 4.6), ...flake(92, 20, 4.6));
  art.push(...stroke(path([10.3, 24], [[11, 30], [12, 34], [16.5, 36]]), lw * 0.6), ...stroke(path([89.7, 24], [[89, 30], [88, 34], [83.5, 36]]), lw * 0.6));
  return { art, holes, sink: 1.5 };
}

function artNames(lw) {
  // an arched plaque for the names, scrolls on its shoulders and a heart on top
  const x0 = 12, x1 = 88, top = 16, bot = 60, r = (x1 - x0) / 2, art = [];
  const pl = [[x0, bot], [x0, top + r * 0.55], ...cb([x0, top + r * 0.55], [x0, top - 2], [x1, top - 2], [x1, top + r * 0.55], 30), [x1, bot]];
  art.push(D(pl));
  art.push(D(heartPts(50, 8, 14)));
  for (const sd of [1, -1]) {
    const X = x => (sd > 0 ? x : 100 - x);
    art.push(...stroke(path([X(44), 21], [[X(36), 9], [X(22), 7], [X(14), 12]]), lw, lw * 0.8, false));
    art.push(...curl([X(14), 12], [X(18), 13.5], 1.1, sd > 0 ? -1 : 1, lw * 0.8, lw * 0.65));
    art.push(...curl([X(12.5), 44], [X(5.5), 41], 1.2, sd > 0 ? 1 : -1, lw * 0.9, lw * 0.7));
    art.push(D(heartPts(X(4.5), 53, 7)));
    art.push(...stroke([[X(6), 56], [X(12.5), 55]], lw * 0.8));
  }
  // engraved border inside the plaque
  const inner = offsetPoly(pl, -2.6), border = offsetPoly(pl, -3.6);
  return { art, sink: 1, eng: [D(inner, border)], textRect: { x0: x0 + 5, y0: top + 9, x1: x1 - 5, y1: bot - 4 } };
}

function artChurch(lw) {
  const art = [], base = 70;
  // tower with a pointed roof and a cross, the nave on both sides
  const tw = [42, 58], roofTop = 12;
  const tower = [[tw[0], base], [tw[0], 30], [tw[0] - 2, 30], [50, roofTop], [tw[1] + 2, 30], [tw[1], 30], [tw[1], base]];
  const rose = circ(50, 37, 3.6, 24);
  const doorH = arch(46, 54, base - 1.5, base - 13);
  art.push(D(tower, rose, doorH));
  const nave = [[12, base], [12, 47], [8.5, 47], [tw[0], 33], [tw[0], base]];
  const winL = [[17, 54], [24, 54], [31, 52]].map(([x, y]) => arch(x - 2.2, x + 2.2, base - 6, y));
  art.push(D(nave, ...winL), D(mirror(nave), ...winL.map(w => mirror(w))));
  // the cross on top
  const cw = Math.max(2.2, lw * 0.9);
  art.push(D(rect(50 - cw / 2, 0, 50 + cw / 2, roofTop + 3)), D(rect(45, 4, 55, 4 + cw)));
  // steps in front
  art.push(D(rect(40, base - 1.5, 60, base + 1)));
  return { art, sink: 1.2 };
}
function arch(x0, x1, yb, yt, n = 14) { const r = (x1 - x0) / 2, cx = (x0 + x1) / 2, ys = yt + r; return [[x0, yb], [x0, ys], ...Array.from({ length: n - 1 }, (_, i) => { const a = Math.PI + Math.PI * (i + 1) / n; return [cx + r * Math.cos(a), ys + r * Math.sin(a)]; }), [x1, ys], [x1, yb]]; }

function artRamadan(lw) {
  const art = [], base = 74, band = Math.max(3.2, lw * 1.2);
  // a pointed (Islamic) arch on two pillars
  const outer = [[10, base], [10, 34], ...cb([10, 34], [10, 16], [36, 12], [50, 0], 20), ...cb([50, 0], [64, 12], [90, 16], [90, 34], 20), [90, base]];
  const innerPts = [[10 + band, base + 2], [10 + band, 34], ...cb([10 + band, 34], [10 + band, 19], [36, 15.5], [50, band + 1.8], 20), ...cb([50, band + 1.8], [64, 15.5], [90 - band, 19], [90 - band, 34], 20), [90 - band, base + 2]];
  art.push(D(outer, innerPts));
  // crescent moon in the top left, a star in its arms
  const moon = D(circ(30, 29, 11, 48), circ(35, 25.5, 9.4, 48));
  art.push(moon);
  art.push(D(starPts(37, 31.5, 4.6, 2.1)));
  // the lantern hanging from the top of the arch
  art.push(...stroke([[50, band + 1], [50, 22]], lw * 0.75));
  art.push(D(circ(50, 22, 2.4, 16)));
  const cap = [[44, 30], [47, 24], [53, 24], [56, 30]];
  art.push(D(cap));
  const body = [[43, 30], [57, 30], [59, 34], [59, 46], [55, 52], [45, 52], [41, 46], [41, 34]];
  art.push(D(body, arch(47.3, 52.7, 46.5, 35)));
  art.push(D([[46, 52], [54, 52], [50, 57]]));
  // small stars on the right, joined to the arch
  art.push(D(starPts(73, 26, 4, 1.8)), ...stroke([[73, 22], [76, 16.5]], lw * 0.6));
  art.push(D(starPts(80, 38, 3.2, 1.5)), ...stroke([[82.5, 38], [90 - band + 0.5, 38]], lw * 0.6));
  // a low wall with arches between the pillars, under the lantern
  art.push(D(rect(10, base - 9, 90, base + 1), ...[22, 36, 50, 64, 78].map(x => arch(x - 3.2, x + 3.2, base - 2, base - 7.4))));
  return { art, sink: 1.2 };
}

const ART = { doves: artDoves, couple: artCouple, hearts: artHearts, trees: artTrees, names: artNames, church: artChurch, ramadan: artRamadan };

// motifs for the motif picker: the same drawings fitted in the 100 x 100 box
const fit100 = ds => fitArt(ds, { x0: 2, y0: 2, x1: 98, y1: 98 });
const doveOne = () => { const d = dovePts(); return fit100([D(d.body, circ(d.eye[0], d.eye[1], 1.1, 14)), D(d.wing)]); };
export const XSTAND_MOTIFS = {
  twodoves: { label: 'Two doves with a heart', group: 'occasions2', get d() { return fit100(artDoves(2.2).art); } },
  dovewing: { label: 'Dove with raised wings', group: 'occasions2', get d() { return doveOne(); } },
  coupleheart: { label: 'Couple in a heart with swirls', group: 'occasions2', get d() { return fit100(artCouple(2.2).art); } },
  couplekiss: { label: 'Bride and groom kissing', group: 'occasions2', get d() { return fit100(couplePts()); } },
  linkedhearts: { label: 'Linked hearts with swirls', group: 'occasions2', get d() { return fit100(artHearts(2.2).art); } },
  threetrees: { label: 'Christmas trees with a star', group: 'occasions2', get d() { return fit100(artTrees(2.2).art); } },
  churchcross: { label: 'Church with a cross', group: 'occasions2', get d() { return fit100(artChurch(2.2).art); } },
  ramadanarch: { label: 'Ramadan arch, crescent and lantern', group: 'occasions2', get d() { return fit100(artRamadan(2.2).art); } },
  swirlcurl: { label: 'Swirl', group: 'occasions2', get d() { return fit100(curl([10, 50], [50, 50], 1.6, 1, 9, 5)); } },
};

// ---------------- the parts ----------------
const f1 = v => Math.round(v * 10) / 10;
const ringD = r => 'M' + r.map(([x, y]) => `${+x.toFixed(3)} ${+y.toFixed(3)}`).join('L') + 'Z';
const rectPts = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
function roundRectPts(x0, y0, x1, y1, r, n = 8) {
  r = Math.max(0, Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2));
  const c = [[x1 - r, y0 + r, -Math.PI / 2], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, Math.PI / 2], [x0 + r, y0 + r, Math.PI]], out = [];
  for (const [cx, cy, a0] of c) for (let i = 0; i <= n; i++) { const a = a0 + Math.PI / 2 * i / n; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return out;
}
const outline = (pts, kerf) => ringD(offsetPoly(pts, kerf / 2));
const hole = (pts, kerf) => ringD(offsetPoly(pts, -kerf / 2));

const DEFAULT_WORDS = { names: 'Saleem Andraws' };

export async function standParts(opts = {}, ctx = {}) {
  const style = ART[opts.style] ? opts.style : 'doves', use = STAND_USES[opts.use] ? opts.use : (style === 'couple' ? 'topper' : 'napkin');
  const W = Math.max(80, +opts.W || 180), H = Math.max(60, +opts.H || 120), t = +opts.t || 3, kerf = opts.kerf ?? 0.1, gap = Math.max(15, +opts.gap || 40);
  const font = opts.font || 'lobster';
  const words = (opts.words ?? DEFAULT_WORDS[style] ?? '').trim();
  const notes = [], steps = [];

  // stage (the band the art stands on) and the joints under it
  const onStage = words && style !== 'names';
  const sh = onStage ? Math.max(12, Math.min(18, H * 0.12)) : 8;
  const curved = use !== 'napkin', bulge = curved ? Math.min(5, sh * 0.35) : 0;
  const tabW = Math.max(10, Math.min(18, W * 0.09)), tabX = [W / 2 - W * 0.3, W / 2 + W * 0.3];
  const spikeL = Math.max(28, Math.min(45, H * 0.3)), spikeX = [W / 2 - W * 0.2, W / 2 + W * 0.2];
  const below = use === 'cake' ? spikeL : t;
  const stageTop = H - sh;

  // the art, scaled so its thinnest lines stay 2.2 mm or more
  const k0 = W / 100, lw = Math.max(1.6, 2.3 / k0);
  const A = ART[style](lw);
  const ab = bboxOf(A.art);
  const k = Math.min((W * 0.98) / ab.w, (stageTop + A.sink * k0) / ab.h);
  const ax = W / 2 - (ab.x0 + ab.w / 2) * k, ay = stageTop + A.sink * k - ab.y1 * k;
  const art = moveD(A.art, ax, ay, k);
  if (lw * k < 2.15) notes.push('The design is small: the thinnest parts are under 2.2 mm, so cut slowly or make it bigger.');

  // stage outline: flat bottom, rounded ends, top raised in the middle for toppers
  // stage outline: flat bottom, rounded ends, top raised in the middle for toppers
  const r = Math.min(sh / 2, 6), sb = H, stp = stageTop, stage = [];
  const topAt = x => stp - bulge * Math.sin(Math.PI * x / W);
  stage.push([0, sb - r], ...qb([0, sb - r], [0, sb], [r, sb], 5), [W - r, sb], ...qb([W - r, sb], [W, sb], [W, sb - r], 5));
  stage.push(...qb([W, sb - r], [W, topAt(W)], [W - r, topAt(W - r)], 5));
  for (let i = 1; i < 40; i++) { const x = W - r - i * (W - 2 * r) / 40; stage.push([x, topAt(x)]); }
  stage.push([r, topAt(r)], ...qb([r, topAt(r)], [0, topAt(0)], [0, sb - r], 5).slice(0, -1));
  const joints = [];
  if (use === 'cake') for (const x of spikeX) joints.push([[x - 4.5, sb - 1], [x + 4.5, sb - 1], [x + 1.6, sb + spikeL - 1.5], [x, sb + spikeL], [x - 1.6, sb + spikeL - 1.5]]);
  else for (const x of tabX) joints.push(rectPts(x - tabW / 2, sb - 1, x + tabW / 2, sb + t));

  const pieceArt = [...art, D(stage), ...joints.map(j => D(j))], pieceHoles = A.holes ? moveD(A.holes, ax, ay, k) : [];
  const eng = [];
  if (A.eng) eng.push(...moveD(A.eng, ax, ay, k));
  // words: engraved on the stage, or on the plaque for the names style
  if (words) {
    const sr = A.textRect && !onStage ? { x0: ax + A.textRect.x0 * k, y0: ay + A.textRect.y0 * k, x1: ax + A.textRect.x1 * k, y1: ay + A.textRect.y1 * k }
      : { x0: r + 3, y0: stp + 2.2, x1: W - r - 3, y1: sb - 2.2 };
    if (ctx.text) {
      try { const tx = await ctx.text(words, font); if (tx?.d?.length) eng.push(...fitArt(tx.d, sr)); } catch (e) { notes.push('The words could not be shaped: ' + e.message); }
    } else notes.push('No text engine: the words were left out.');
  }

  const parts = [];
  const piece = (name, label, mirrorIt, main) => ({
    name, label, w: W, h: H + below, cut: [], cutUnion: mirrorIt ? mirrorDs(pieceArt, W) : pieceArt.slice(),
    ...(pieceHoles.length ? { cutArt: mirrorIt ? mirrorDs(pieceHoles, W) : pieceHoles.slice() } : {}),
    eng: eng.slice(), score: [], res: 12, ...(main ? { main: true } : {}),
  });
  if (use === 'napkin') {
    parts.push(piece('side-1', 'Decorated side (front)', false, true));
    // with words the back side stays the same (mirrored words would read backwards); without, it is the mirror image
    parts.push(piece('side-2', words ? 'Decorated side (back)' : 'Decorated side (back, mirror image)', !words, false));
    const ext = 10, bw = W + 2 * ext, bh = gap + 2 * t + 2 * ext;
    const base = { name: 'base', label: 'Base', w: bw, h: bh, cut: [outline(roundRectPts(0, 0, bw, bh, 8), kerf)], eng: [], score: [] };
    for (const yy of [ext, ext + t + gap]) for (const x of tabX) base.cut.push(hole(rectPts(ext + x - tabW / 2 - 0.2 - kerf / 2, yy - kerf / 2, ext + x + tabW / 2 + 0.2 + kerf / 2, yy + t + kerf / 2), kerf));
    base.slots = { count: 4, w: t, len: tabW + 0.4 };
    parts.push(base);
    steps.push('Sand the burn marks off both decorated sides.', 'Push the two tabs of each side into a row of slots on the base, decorated faces outwards.', 'Glue the tabs from under the base if the fit is loose.', `Stand the napkins in the ${gap} mm space between the sides.`);
    notes.push(`Napkin space ${gap} mm. Slots are ${f1(t + kerf)} × ${f1(tabW + 0.4)} mm once cut, for ${f1(t)} mm material.`);
  } else if (use === 'topper') {
    parts.push(piece('topper', 'Decorated topper', false, true));
    const bw = W + 16, bh = Math.max(40, Math.min(70, H * 0.32)), sy = bh / 2 - t / 2;
    // a long rounded base (a stretched oval)
    const ov = Array.from({ length: 96 }, (_, i) => { const a = 2 * Math.PI * i / 96, c = Math.cos(a), s = Math.sin(a); return [bw / 2 + bw / 2 * Math.sign(c) * Math.abs(c) ** 0.45, bh / 2 + bh / 2 * Math.sign(s) * Math.abs(s) ** 0.8]; });
    const base = { name: 'base', label: 'Slotted base', w: bw, h: bh, cut: [outline(ov, kerf)], eng: [], score: [] };
    for (const x of tabX) base.cut.push(hole(rectPts(8 + x - tabW / 2 - 0.2 - kerf / 2, sy - kerf / 2, 8 + x + tabW / 2 + 0.2 + kerf / 2, sy + t + kerf / 2), kerf));
    base.slots = { count: 2, w: t, len: tabW + 0.4 };
    parts.push(base);
    steps.push('Sand the burn marks off the topper.', 'Push the two tabs into the slots of the base and glue them from below.');
    notes.push(`Slots are ${f1(t + kerf)} × ${f1(tabW + 0.4)} mm once cut, for ${f1(t)} mm material.`);
  } else {
    parts.push(piece('topper', 'Cake topper', false, true));
    steps.push('Sand the burn marks off, and seal the wood with a food-safe finish.', 'Wrap the spikes in cling film or food-safe tape, then push them into the cake.');
    notes.push(`Spikes are ${f1(spikeL)} mm long. Use food-safe wood or acrylic for the parts that touch the cake.`);
  }
  if (words) notes.push(style === 'names' && !onStage ? `"${words}" is engraved on the plaque.` : `"${words}" is engraved on the band at the bottom.`);
  const sizeText = `${f1(W)} × ${f1(H)} mm ${STAND_USES[use].toLowerCase()}` + (use === 'napkin' ? `, ${gap} mm napkin space` : '');
  return { parts, notes, steps, sizeText, title: STAND_STYLES[style] };
}

function mirrorDs(ds, W) {
  // flip left to right inside 0..W; reversing the direction does not matter, holes still wind against their outline
  return ds.map(d => cmdsToD(transformCmds(parsePath(d), [-1, 0, 0, 1, W, 0])));
}
