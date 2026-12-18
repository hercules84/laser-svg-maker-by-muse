// Christmas trees and figures to cut from wood: word trees, swirl trees, a nativity story tree, a star tree,
// a 3D layered angel and Santa. All drawings are our own, built in code from simple shapes.
// Each piece is composed on a fine grid (wood added, windows cut away), small floating bits are joined
// with short wood bridges, and the result is traced once into one exact cut outline with its holes.
import { rasterizePaths, circleD, ellipseD, roundRectD, moveD, parsePath, transformCmds, cmdsToD } from './geom.js';
import { fieldToMask, maskToField, or, and, andNot, close, components, blur, fillHoles, removeSmall, drawDisc, erode, dilate, edt, not, count } from './mask.js';
import { traceField, ringsToPath } from './trace.js';
import { bboxOf } from './text.js';
import { MOTIFS } from './motifs.js';
import { XMAS_MOTIFS } from './xmas.js';
import { XMAS2_MOTIFS } from './xmas2.js';

export const TREE2_STYLES = {
  words: 'Word tree (your words stacked into a tree)',
  swirl: 'Swirl tree with stars',
  swirlyear: 'Swirl tree with the year',
  scenes: 'Nativity story tree (star, angel, nativity, wise men, town)',
  stars: 'Star-filled tree',
  wordsblock: 'Bold word tree (We wish you a Merry Christmas)',
  nativitytri: 'Nativity triangle (Mary, Joseph, manger, star)',
  deerforest: 'Deer in the forest',
  ribbonflakes: 'Ribbons of snowflakes',
  ribbonwords: 'Ribbon tree with words (Merry Christmas)',
  sleighvillage: 'Santa sleigh over the village',
  hollystars: 'Stars, holly and baubles tree',
  angels: 'Angels and the holy family',
  engraved: 'Engraved tree (garlands, deer, gifts)',
  yearblock: 'Big year with winter scenes (2027)',
};
export const TREE2_STANDS = {
  plate: 'Long base plate with a slot',
  plate2: 'Two-layer base plate with a slot',
  round: 'Round base with a slot',
  cross: 'Two pieces slotted in a cross',
  feet: 'Flat foot to slide into a slotted base',
  none: 'No stand (hanging or wall)',
};
export const FIGURES = {
  angel3d: '3D layered angel on a slotted base',
  santa: 'Santa cut-out',
  santaStand: 'Santa standing on a base',
};

// ---------------------------------------------------------------- drawing helpers (units are mm or box units, y down)
const f = v => +v.toFixed(2);
const TAU = Math.PI * 2;
const poly = pts => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
const rect = (x0, y0, x1, y1) => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
const disc = (x, y, r, n = 20) => poly(Array.from({ length: n }, (_, i) => [x + r * Math.cos(TAU * i / n), y + r * Math.sin(TAU * i / n)]));
function starPts(cx, cy, R, r = R * 0.42, n = 5, a0 = -Math.PI / 2) {
  const p = [];
  for (let i = 0; i < 2 * n; i++) { const a = a0 + Math.PI * i / n, q = i % 2 ? r : R; p.push([cx + q * Math.cos(a), cy + q * Math.sin(a)]); }
  return p;
}
const star = (cx, cy, R, r, n, a0) => poly(starPts(cx, cy, R, r, n, a0));
// Star of Bethlehem: four long rays and four short ones
function bethStar(cx, cy, R) {
  const p = [];
  for (let i = 0; i < 16; i++) {
    const a = -Math.PI / 2 + Math.PI * i / 8;
    const q = i % 2 ? R * 0.16 : (i % 4 === 0 ? (i === 8 ? R * 1.25 : R) : R * 0.5);
    p.push([cx + q * Math.cos(a), cy + q * Math.sin(a)]);
  }
  return poly(p);
}
// cubic bezier points
function bez(p0, p1, p2, p3, n = 24) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
  }
  return out;
}
// spiral points: angle a0 -> a0 + dir*turns*2pi, radius r0 -> r1
function spiral(cx, cy, r0, r1, a0, turns, dir = 1, n = 60) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = a0 + dir * t * turns * TAU, r = r0 + (r1 - r0) * Math.pow(t, 0.8);
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return out;
}
// a stroke along a polyline, width going from w0 to w1 (separate convex pieces, filled together)
function stroke(pts, w0, w1 = w0, cap = true) {
  const ds = [], n = pts.length;
  let L = 0; const acc = [0];
  for (let i = 1; i < n; i++) { L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); acc.push(L); }
  const wAt = i => w0 + (w1 - w0) * (L ? acc[i] / L : 0);
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    const l = Math.hypot(x1 - x0, y1 - y0) || 1e-6, nx = -(y1 - y0) / l, ny = (x1 - x0) / l;
    const a = wAt(i) / 2, b = wAt(i + 1) / 2;
    ds.push(poly([[x0 + nx * a, y0 + ny * a], [x1 + nx * b, y1 + ny * b], [x1 - nx * b, y1 - ny * b], [x0 - nx * a, y0 - ny * a]]));
    if (i > 0 || cap) ds.push(disc(x0, y0, a, 14));
  }
  if (cap) ds.push(disc(pts[n - 1][0], pts[n - 1][1], wAt(n - 1) / 2, 14));
  return ds;
}
// a leaf / frond: closed shape along a curve, widest at 35%, pointed at the tip
function leafAlong(pts, wMax) {
  const n = pts.length, L = [], R = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[Math.min(n - 1, i + 1)], o = pts[Math.max(0, i - 1)];
    const dx = q[0] - o[0], dy = q[1] - o[1], l = Math.hypot(dx, dy) || 1;
    const t = i / (n - 1), w = wMax * (t < 0.35 ? 0.35 + 0.65 * t / 0.35 : Math.pow((1 - t) / 0.65, 0.8)) / 2;
    L.push([p[0] - dy / l * w, p[1] + dx / l * w]); R.push([p[0] + dy / l * w, p[1] - dx / l * w]);
  }
  return poly([...L, ...R.reverse()]);
}

function flipX(ds, cx) { // x -> 2cx - x
  return ds.map(d => d.replace(/(-?\d*\.?\d+(?:e-?\d+)?)\s+(-?\d*\.?\d+(?:e-?\d+)?)/g, (m, x, y) => `${f(2 * cx - +x)} ${y}`));
}
const place = (ds, x, y, k) => moveD(ds, x, y, k);

// ---------------------------------------------------------------- the composer
// layers: [{ add: [ds] } | { sub: [ds] } | { fn: (mask, C) => mask }], in order.
// Returns one traced outline (outer edge + holes) with its box, moved so the box starts at 0,0.
export function compose(layers, { pad = 3, res = 0, bridge = 2.6, minIsland = 1.2, minHole = 0.8, smooth = 0.22, connect = true, engFn = null, trim = 30 } = {}) {
  const adds = layers.flatMap(l => l.add || []);
  const b = bboxOf(adds);
  if (!b) return { d: '', w: 0, h: 0, dx: 0, dy: 0 };
  const ox = b.x0 - pad, oy = b.y0 - pad, Wmm = b.w + 2 * pad, Hmm = b.h + 2 * pad;
  res = res || Math.min(9, Math.max(4, Math.sqrt(3.2e6 / (Wmm * Hmm))));
  const W = Math.ceil(Wmm * res), H = Math.ceil(Hmm * res);
  const C = { W, H, res, ox, oy, raster: ds => fieldToMask(rasterizePaths(ds, W, H, res, ox, oy, 2), 0.5) };
  const sized = (x, g) => !g ? x : g > 0 ? dilate(x, W, H, g * res) : erode(x, W, H, -g * res);
  let m = new Uint8Array(W * H);
  for (const l of layers) {
    if (l.fn) m = l.fn(m, C) || m;
    else if (l.add?.length) { let a = sized(C.raster(l.add), l.grow); if (l.clip) a = and(a, sized(C.raster(l.clip), l.clipGrow)); m = or(m, a); }
    else if (l.sub?.length) { let s = sized(C.raster(l.sub), l.grow); if (l.solid) s = fillHoles(s, W, H); if (l.clip) s = and(s, sized(C.raster(l.clip), l.clipGrow)); m = andNot(m, s); }
  }
  m = removeSmall(m, W, H, minIsland * res * res);
  if (connect) m = bridgeIslands(m, W, H, res, bridge);
  if (connect && trim) { m = trimThin(m, W, H, res, trim, bridge); m = bridgeIslands(removeSmall(m, W, H, minIsland * res * res), W, H, res, bridge); }
  m = fillHoles(m, W, H, minHole * res * res);
  let fld = blur(maskToField(m), W, H, smooth * res);
  if (connect) { // smoothing can leave a crumb inside a hole: drop crumbs, re-join anything bigger
    const m2 = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) m2[i] = fld[i] > 0.5 ? 1 : 0;
    let m3 = m2;
    if (components(m2, W, H).n > 1) m3 = bridgeIslands(removeSmall(m2, W, H, 8 * res * res), W, H, res, bridge);
    if (trim) m3 = trimThin(m3, W, H, res, trim, bridge, 1.05);
    if (m3 !== m2) { m = bridgeIslands(removeSmall(m3, W, H, 8 * res * res), W, H, res, bridge); fld = blur(maskToField(m), W, H, 0.4 * smooth * res); }
  }
  const rings = traceField(fld, W, H, 0.5);
  let d = ringsToPath(rings, res, ox, oy, { tol: 0.03, curves: true, minArea: 0.3 });
  const bb = bboxOf([d]) || { x0: 0, y0: 0, w: 0, h: 0 };
  d = moveD([d], -bb.x0, -bb.y0)[0];
  let engD = '';
  if (engFn) { // engraving worked out on the same grid (e.g. a line inside the border), clipped to the wood
    const e = engFn(m, C);
    if (e) engD = moveD([ringsToPath(traceField(blur(maskToField(and(e, m)), W, H, 0.6 * smooth * res), W, H, 0.5), res, ox, oy, { tol: 0.03, curves: true, minArea: 0.2 })], -bb.x0, -bb.y0)[0];
  }
  return { d, engD, w: bb.w, h: bb.h, dx: -bb.x0, dy: -bb.y0, pieces: components(m, W, H).n };
}

// Wood held on by a link thinner than about 2 mm breaks off: small bits on such a link are dropped,
// bigger ones get a proper bridge to the rest.
function trimThin(m, W, H, res, trimMM2, bridge, rMM = 1.2) {
  const r = rMM * res; // a bit over 1 mm: the smoothing after this thins narrow necks a little
  const O = dilate(erode(m, W, H, r), W, H, r);
  const c = components(O, W, H);
  if (c.n <= 1) return m;
  let main = 1; for (let i = 2; i <= c.n; i++) if (c.areas[i] > c.areas[main]) main = i;
  const small = new Uint8Array(W * H), keep = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) { const l = c.labels[i]; if (!l) continue; if (l !== main && c.areas[l] < trimMM2 * res * res) small[i] = 1; else keep[i] = 1; }
  let out = andNot(m, andNot(dilate(small, W, H, r + 1.5), dilate(keep, W, H, r)));
  const joined = bridgeIslands(keep, W, H, res, bridge);
  return or(out, andNot(joined, keep));
}

// Join every floating island to its nearest neighbour with a straight wood bridge of width wMM.
function bridgeIslands(m, W, H, res, wMM) {
  for (let round = 0; round < 4; round++) {
    const c = components(m, W, H);
    if (c.n <= 1) return m;
    // boundary pixels per label
    const bnd = Array.from({ length: c.n + 1 }, () => []);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, l = c.labels[i]; if (!l) continue;
      if (!m[i - 1] || !m[i + 1] || !m[i - W] || !m[i + W]) bnd[l].push(i);
    }
    const parent = Array.from({ length: c.n + 1 }, (_, i) => i);
    const find = a => { while (parent[a] !== a) a = parent[a] = parent[parent[a]]; return a; };
    let main = 1; for (let i = 2; i <= c.n; i++) if (c.areas[i] > c.areas[main]) main = i;
    // islands from smallest distance outward: repeat until all joined
    let left = c.n - 1, guard = 0;
    while (left > 0 && guard++ < c.n * 2) {
      // pick an island not yet in main's set, closest to anything else
      let best = null;
      for (let l = 1; l <= c.n; l++) {
        if (find(l) === find(main)) continue;
        const r = nearest(l, bnd, c, find, W, res);
        if (r && (!best || r.d < best.d)) best = { ...r, l };
      }
      if (!best) break;
      drawBridge(m, W, H, best.p, best.q, wMM * res / 2);
      parent[find(best.l)] = find(c.labels[best.q]);
      left--;
    }
  }
  return m;
}
function nearest(l, bnd, c, find, W, res) {
  const mine = bnd[l], me = find(l);
  if (!mine.length) return null;
  const step = Math.max(1, Math.floor(mine.length / 250));
  const bb = c.bbox[l];
  for (let R = 15 * res; R < 1e5; R *= 2) {
    const x0 = bb.x0 - R, x1 = bb.x1 + R, y0 = bb.y0 - R, y1 = bb.y1 + R;
    const others = [];
    for (let k = 1; k < bnd.length; k++) {
      if (find(k) === me) continue;
      const b = c.bbox[k];
      if (b.x1 < x0 || b.x0 > x1 || b.y1 < y0 || b.y0 > y1) continue;
      const s = Math.max(1, Math.floor(bnd[k].length / 4000));
      for (let j = 0; j < bnd[k].length; j += s) others.push(bnd[k][j]);
    }
    if (!others.length) { if (R > 4000) return null; continue; }
    let best = null, bd = Infinity, bp = 0, bq = 0;
    const n = others.length, ox = new Int32Array(n), oy = new Int32Array(n);
    for (let j = 0; j < n; j++) { const q = others[j], qx = q % W; ox[j] = qx; oy[j] = (q - qx) / W; }
    for (let a = 0; a < mine.length; a += step) {
      const p = mine[a], px = p % W, py = (p - px) / W;
      for (let j = 0; j < n; j++) {
        const dx = ox[j] - px, dy = oy[j] - py, d = dx * dx + dy * dy;
        if (d < bd) { bd = d; bp = p; bq = others[j]; }
      }
    }
    if (bd < Infinity) best = { d: bd, p: bp, q: bq };
    if (best && Math.sqrt(best.d) <= R) return best;
    if (best && R > 4000) return best;
  }
  return null;
}
function drawBridge(m, W, H, p, q, r) {
  const px = p % W + 0.5, py = (p - p % W) / W + 0.5, qx = q % W + 0.5, qy = (q - q % W) / W + 0.5;
  const L = Math.hypot(qx - px, qy - py) || 1, ux = (qx - px) / L, uy = (qy - py) / L;
  const a = -r * 0.8, bEnd = L + r * 0.8;
  for (let s = a; s <= bEnd; s += 0.5) drawDisc(m, W, H, px + ux * s, py + uy * s, r);
}

// ---------------------------------------------------------------- figures drawn in a 100 x 100 box (feet at y = 100)
// Each returns { add: [ds], sub: [ds] }; sub are windows cut through the figure.
export const FIG = {
  // kneeling Mary facing right, hands together
  mary: () => ({ add: [
    'M48 27C55 27 59 32 59 38C59 42 57 44 56 46L63 49L68 46.5L69.5 50L63 57L62 62C64 67 64 72 66 76C72 80 76 88 76 100L24 100C25 86 30 70 34 56C36 48 37 40 40 33C42 29 45 27 48 27Z',
  ], sub: [] }),
  // Joseph standing with a shepherd's staff, facing left
  joseph: () => ({ add: [
    'M47 8C39 8 35 14 35 21L34 27C29 32 28 42 29 54L25 100L65 100L61 60C63 50 62 40 58 32L58 22C58 14 54 8 47 8Z',
    ...stroke([[19, 100], [19, 22]], 4.2), ...stroke(spiral(24, 21, 5, 4.5, Math.PI, 0.55, 1, 16), 4.2),
    ...stroke([[33, 44], [20, 47]], 6),
  ], sub: [] }),
  // manger with the baby
  manger: () => ({ add: [
    poly([[22, 70], [78, 70], [70, 84], [30, 84]]),
    ...stroke([[32, 82], [64, 99]], 5), ...stroke([[68, 82], [36, 99]], 5),
    ellipseD(52, 67, 17, 6.5), circleD(36, 63.5, 6),
    ...stroke(bez([28, 60], [28, 50], [44, 50], [44, 60], 14), 3.6),
  ], sub: [] }),
  // three-quarter view wise man with crown and gift, facing right
  wiseman: () => ({ add: [
    circleD(45, 23, 7.5),
    poly([[37, 19], [36.5, 6], [41, 12], [45, 3], [49, 12], [53.5, 6], [53, 19]]),
    'M37 29C32 36 29 52 27 70L22 100L68 100L62 70C60 52 58 37 53 29Z',
    ...stroke([[52, 42], [63, 48]], 7), rect(60, 38, 71, 49), rect(59, 35, 72, 39),
    poly([[40, 27], [50, 27], [45, 38]]),
  ], sub: [] }),
  // camel walking right with a rider
  camel: () => ({ add: [
    'M14 50C14 40 22 35 30 37C34 24 46 21 53 30C57 36 63 39 67 43C71 47 73 53 71 58C68 63 62 64 57 64L25 64C18 64 14 58 14 50Z',
    ...stroke(bez([64, 50], [77, 53], [78, 36], [84, 28], 16), 9, 6, true),
    ellipseD(88, 27.5, 7.5, 4.6), poly([[83, 24], [84, 19.5], [86.5, 24]]),
    ...stroke([[23, 60], [21, 81], [24, 100]], 5, 3.8), ...stroke([[31, 61], [33, 82], [31, 100]], 5, 3.8),
    ...stroke([[58, 60], [60, 81], [58, 100]], 5, 3.8), ...stroke([[65, 58], [68, 80], [68, 100]], 5, 3.8),
    ...stroke([[15, 50], [10, 62]], 3),
    // rider on the hump
    circleD(44, 14, 5.5), poly([[38.5, 11], [38, 3], [41.5, 7], [44, 1], [46.5, 7], [50, 3], [49.5, 11]]),
    'M39 18L49 18C53 23 55 29 56 36L36 36C36 29 37 23 39 18Z', ...stroke([[50, 24], [58, 30]], 4.5),
  ], sub: [] }),
  // palm tree
  palm: () => {
    const top = [52, 30];
    const add = [...stroke(bez([46, 100], [50, 76], [48, 50], top, 20), 6.5, 3.6)];
    for (const [ex, ey, cx2, cy2] of [[14, 40, 30, 18], [22, 56, 34, 34], [88, 42, 74, 18], [82, 58, 72, 36], [40, 10, 44, 14], [70, 12, 62, 12]]) {
      add.push(leafAlong(bez(top, [cx2, cy2], [(cx2 + ex) / 2, (cy2 + ey) / 2 - 4], [ex, ey], 18), 8.5));
    }
    add.push(circleD(49, 34, 3.2), circleD(55, 35, 3.2));
    return { add, sub: [] };
  },
  // Bethlehem town: flat-roofed houses, a dome and a tower, with windows cut through
  town: () => {
    const add = [rect(0, 62, 20, 100), rect(1.5, 58, 18.5, 63), rect(18, 52, 46, 100), circleD(32, 52, 13), rect(31, 34, 33, 40), circleD(32, 34, 2),
      rect(45, 30, 59, 100), circleD(52, 30, 7), rect(50.5, 17, 53.5, 25), rect(58, 60, 82, 100), rect(57, 56, 83, 61), rect(80, 70, 100, 100), poly([[79, 70], [90, 62], [101, 70]])];
    const arch = (x, y, w, h) => [rect(x - w / 2, y, x + w / 2, y + h), circleD(x, y, w / 2)];
    const sub = [...arch(10, 72, 6, 9), ...arch(10, 88, 5, 12), ...arch(26, 66, 5, 8), ...arch(38, 66, 5, 8), ...arch(32, 84, 8, 16),
      ...arch(52, 44, 4, 8), ...arch(52, 64, 4, 8), ...arch(70, 70, 6, 8), ...arch(70, 88, 7, 12), ...arch(90, 80, 5, 7)];
    return { add, sub };
  },
  // front-facing angel with wings and halo
  angel: () => {
    const wing = 'M45 38C38 26 26 18 10 18C12 24 9 28 14 32C9 35 11 40 17 42C14 46 18 50 24 50C23 55 29 58 34 56C36 61 42 62 46 58Z';
    return { add: [
      wing, ...flipX([wing], 50),
      circleD(50, 25, 8.5), rect(46, 31, 54, 36),
      'M42 34C47 33 53 33 58 34C62 50 66 76 72 100L28 100C34 76 38 50 42 34Z',
      ...stroke(spiral(50, 25, 12.5, 12.5, -Math.PI * 0.95, 0.4, 1, 24), 3.2),
    ], sub: [] };
  },
  // nativity: stable roof over Joseph, the manger and Mary
  nativity: () => {
    const add = [
      ...stroke([[3, 44], [50, 6], [97, 44]], 5.5), ...stroke([[9, 40], [9, 100]], 4.5), ...stroke([[91, 40], [91, 100]], 4.5),
      ...stroke([[20, 31], [80, 31]], 3),
      ...place(FIG.joseph().add, 2, 38, 0.62), ...place(FIG.manger().add, 30, 58, 0.42),
      ...place(flipX(FIG.mary().add, 50), 46, 40, 0.6),
      ...stroke([[2, 99], [98, 99]], 3),
    ];
    return { add, sub: [] };
  },
};

// ---------------------------------------------------------------- shared shapes for the trees
// tiered fir outline, apex at (0, y0), base at y1, half width hw at the base
function firOutline(y0, y1, hw, tiers = 4) {
  const th = (y1 - y0) / tiers, right = [[0, y0]];
  for (let i = 0; i < tiers; i++) {
    const a = (i + 1) / tiers, yb = y0 + th * (i + 1), w = hw * (0.38 + 0.62 * a);
    right.push(...bez(right[right.length - 1], [w * 0.35, yb - th * 0.5], [w * 0.8, yb - th * 0.1], [w, yb], 10).slice(1));
    if (i < tiers - 1) right.push([w * 0.62, yb - th * 0.12]);
  }
  const left = right.slice(1).reverse().map(([x, y]) => [-x, y]);
  return [...right, ...left];
}
// smooth triangle half width at y between apex y0 and base y1
const triW = (y, y0, y1, hw) => Math.max(0, hw * (y - y0) / (y1 - y0));

// stand pieces and the bottom block they need on the tree; returns { add, sub, parts, notes, steps }
// footW = width of the tree's own bottom edge (a trunk, a bell foot or a whole flat bottom).
// ownFoot = the tree already ends in a solid foot (no block is added; the cross slot goes up into it).
function standFor(stand, { yb, trunkW, footW, Wt, t, kerf, label, ownFoot = false }) {
  const out = { add: [], sub: [], parts: [], notes: [], steps: [], tabW: 0, tabH: t, slotY: 0 };
  const slotW = +(t + 2 * kerf).toFixed(2);
  footW = footW || trunkW;
  const wide = footW >= 40 || ownFoot;
  if (stand === 'round' || stand === 'feet' || stand === 'plate' || stand === 'plate2') {
    const two = stand === 'plate2', tabH = two ? 2 * t : t;
    let tabW;
    if (wide) tabW = Math.max(20, Math.min(footW * 0.62, 160, footW - 8));
    else { const bw = Math.max(trunkW + 12, 30), bh = 8; tabW = bw - 10; out.add.push(roundRectD(-bw / 2, yb - bh, bw / 2, yb, 2)); }
    out.add.push(rect(-tabW / 2, yb - 1, tabW / 2, yb + tabH));
    out.tabW = tabW; out.tabH = tabH;
    const slot = (cy = 0) => rect(-(tabW + 0.2) / 2, cy - slotW / 2, (tabW + 0.2) / 2, cy + slotW / 2);
    if (stand === 'round') {
      const D = Math.min(380, Math.max(tabW + 34, Math.max(80, Math.min(190, Wt * 0.6))));
      out.parts.push({ name: 'base', label: 'Round base', add: [circleD(0, 0, D / 2)], sub: [slot()], slot: [0, 0] });
      out.notes.push(`Round base ${Math.round(D)} mm with a ${slotW} × ${f(tabW + 0.2)} mm slot for the tree's tab.`);
    } else if (stand === 'feet') {
      const L = Math.min(380, Math.max(tabW + 34, footW + 10, Math.max(90, Math.min(220, Wt * 0.7)))), Dp = 60;
      out.parts.push({ name: 'base', label: 'Slotted base', add: [roundRectD(-L / 2, -Dp / 2, L / 2, Dp / 2, 8)], sub: [slot()], slot: [0, 0] });
      out.notes.push(`Flat base ${Math.round(L)} × ${Dp} mm with a ${slotW} mm slot; the tree's foot slides in.`);
    } else {
      // a long plate like a shelf sign stand, a little wider than the tree; the slot sits a little behind the middle
      const L = Math.min(two ? 366 : 380, Math.max(tabW + 30, Wt * 0.86, 90, footW + 14)), Dp = Math.max(44, Math.min(72, Wt * 0.3)), cy = -Dp * 0.06;
      out.parts.push({ name: 'base', label: two ? 'Top base plate' : 'Base plate', add: [roundRectD(-L / 2, -Dp / 2, L / 2, Dp / 2, Math.min(10, Dp * 0.18))], sub: [slot(cy)], slot: [0, cy] });
      if (two) {
        const L2 = L + 14, D2 = Dp + 14;
        out.parts.push({ name: 'base2', label: 'Bottom base plate', add: [roundRectD(-L2 / 2, -D2 / 2, L2 / 2, D2 / 2, Math.min(12, D2 * 0.18))], sub: [slot(cy)], slot: [0, cy] });
        out.notes.push(`Two base plates (${Math.round(L)} × ${Math.round(Dp)} mm on ${Math.round(L2)} × ${Math.round(D2)} mm) with the same ${slotW} × ${f(tabW + 0.2)} mm slot; the tab is ${f(tabH)} mm long so it goes through both.`);
      } else out.notes.push(`Base plate ${Math.round(L)} × ${Math.round(Dp)} mm with a ${slotW} × ${f(tabW + 0.2)} mm slot for the tree's tab.`);
    }
    out.steps.push(two ? `Glue the top base plate on the bottom plate with the slots lined up, then push the tab at the bottom of the ${label} through both.`
      : `Push the tab at the bottom of the ${label} into the slot in the base. A drop of wood glue makes it permanent.`);
  } else if (stand === 'cross') {
    // a half-moon foot crosses the tree's bottom; both have a slot halfway
    const L = Math.max(70, Math.min(170, Math.max(Wt * 0.55, footW * 1.5))), fh = Math.max(24, Math.min(40, L * 0.3));
    if (!ownFoot) {
      const Lb = Math.max(L * 0.9, Math.min(footW, Wt) * 0.7), bh = fh * 0.9;
      out.add.push(roundRectD(-Lb / 2, yb - bh, Lb / 2, yb, 3), ...stroke([[-Lb / 2 + 4, yb - bh + 2], [-trunkW / 2, yb - bh - 10]], 4), ...stroke([[Lb / 2 - 4, yb - bh + 2], [trunkW / 2, yb - bh - 10]], 4));
      out.sub.push(ellipseD(0, yb, Lb * 0.26, bh * 0.32));
    }
    out.sub.push(rect(-slotW / 2, yb - fh / 2, slotW / 2, yb + 1));
    const moon = [], n = 40;
    for (let i = 0; i <= n; i++) { const a = Math.PI * i / n; moon.push([-L / 2 * Math.cos(a), fh - fh * Math.pow(Math.sin(a), 0.75)]); }
    const foot = { name: 'foot', label: 'Cross foot', add: [poly(moon)], sub: [rect(-slotW / 2, -1, slotW / 2, fh / 2)], slot: [0, 0] };
    out.parts.push(foot); out.cross = { L, fh };
    out.notes.push(`Half-moon cross foot ${Math.round(L)} × ${Math.round(fh)} mm. Both slots are ${slotW} mm wide and go halfway, so the two pieces lock in a cross.`);
    out.steps.push(`Hold the cross foot with its slot pointing up, then slide the ${label}'s bottom slot down into it until the bottoms are level.`);
  } else {
    out.steps.push(`Hang the ${label} by the ring at the top, or fix it flat to a wall or window.`);
  }
  return out;
}
// hanging ring centred at (x, y)
const ringAt = (x, y) => ({ add: [circleD(x, y, 5)], sub: [circleD(x, y, 2.3)] });

// ---------------------------------------------------------------- trees
// for the app: when a style is picked, its usual font, words and stand
export const TREE2_DEFAULTS = {
  words: { font: 'lobster', words: 'Faith\nPeace\nLove\nFamily\nJoy', stand: 'round' },
  wordsblock: { font: 'alfa', words: 'WE\nWISH\nYOU A\nMERRY\nCHRISTMAS', stand: 'plate2', H: 240 },
  swirl: { font: 'lobster', stand: 'cross' },
  swirlyear: { font: 'playfair', stand: 'cross', H: 260 },
  scenes: { font: 'lobster', stand: 'round', H: 260 },
  stars: { font: 'lobster', stand: 'round' },
  nativitytri: { stand: 'plate2', H: 260 },
  deerforest: { stand: 'plate2', H: 260 },
  ribbonflakes: { stand: 'plate2', H: 250 },
  ribbonwords: { font: 'lobster', words: 'Merry\nChristmas', stand: 'plate2', H: 270 },
  sleighvillage: { stand: 'plate2', H: 270 },
  hollystars: { stand: 'plate2', H: 250 },
  angels: { stand: 'plate2', H: 270 },
  engraved: { stand: 'plate2', H: 260 },
  yearblock: { font: 'fredoka', stand: 'plate2', H: 180 },
};
const WORD_DEFAULTS = Object.values(TREE2_DEFAULTS).map(d => d.words).filter(Boolean).map(s => s.replace(/\s+/g, ' ').trim().toLowerCase());
const MIN_H = { scenes: 180, nativitytri: 180, deerforest: 180, angels: 190, sleighvillage: 180, ribbonwords: 180, engraved: 160, yearblock: 110 };

export async function tree2Parts(opts = {}, ctx = {}) {
  const o = { style: 'words', H: 220, words: 'Faith\nPeace\nLove\nFamily\nJoy', year: '2027', font: 'lobster', stand: 'round', t: 3, kerf: 0.1, ...opts };
  const notes = [], steps = [];
  const style = TREE2_STYLES[o.style] ? o.style : 'words';
  // the words box still holds another style's sample words: use this style's own sample
  const dflt = TREE2_DEFAULTS[style];
  if (dflt.words && WORD_DEFAULTS.includes(String(o.words || '').replace(/\s+/g, ' ').trim().toLowerCase())) o.words = dflt.words;
  let H = +o.H || 220;
  if (H > 380) { H = 380; notes.push('Height limited to 380 mm so the tree fits the 400 × 400 mm bed.'); }
  if (H < 80) { H = 80; notes.push('Height raised to 80 mm so the details stay strong enough to cut.'); }
  const t = +o.t || 3, kerf = +o.kerf || 0;
  if (MIN_H[style] && H < MIN_H[style]) { H = MIN_H[style]; notes.push(`This tree needs at least ${H} mm so its little figures stay strong.`); }
  const stand = TREE2_STANDS[o.stand] ? o.stand : 'round';
  const yBase = H; // bottom of the tree (top of the tab)
  const make = {
    words: () => wordTree(o, H, ctx), wordsblock: () => blockWordTree(o, H, ctx),
    swirl: () => swirlTree(o, H, ctx, false), swirlyear: () => swirlTree(o, H, ctx, true),
    stars: () => starTree(o, H), scenes: () => sceneTree(o, H),
    nativitytri: () => nativityTri(o, H), deerforest: () => deerForest(o, H), ribbonflakes: () => ribbonFlakes(o, H),
    ribbonwords: () => ribbonWords(o, H, ctx), sleighvillage: () => sleighVillage(o, H), hollystars: () => hollyStars(o, H),
    angels: () => angelsTree(o, H), engraved: () => engravedTree(o, H), yearblock: () => yearBlock(o, H, ctx),
  }[style];
  const tr = await make();
  const { layers, Wt, trunkW } = tr;
  const st = standFor(stand, { yb: yBase, trunkW, footW: tr.footW, Wt, t, kerf, label: 'tree', ownFoot: tr.ownFoot });
  if (stand === 'none') { const r = ringAt(0, tr.ringY ?? -3); layers.push({ add: r.add }); layers.push({ sub: r.sub }); }
  layers.splice(1, 0, { add: st.add });
  if (st.sub.length) layers.push({ sub: st.sub });
  const tree = compose(layers, { engFn: tr.engFn, res: tr.res || 0 });
  const label = TREE2_STYLES[style].split(' (')[0];
  const treePart = { name: 'tree', label, w: f(tree.w), h: f(tree.h), cut: [tree.d] };
  if (tree.engD) treePart.engExact = [tree.engD];
  if (tr.eng?.length) treePart.eng = moveD(tr.eng, tree.dx, tree.dy);
  const parts = [treePart];
  const based = {};
  for (const p of st.parts) {
    const c = compose([{ add: p.add }, { sub: p.sub }], { connect: false });
    parts.push({ name: p.name, label: p.label, w: f(c.w), h: f(c.h), cut: [c.d] });
    based[p.name] = [f(p.slot[0] + c.dx), f(p.slot[1] + c.dy)];
  }
  notes.push(...(tr.notes || []), ...st.notes, `Cut from ${t} mm plywood or MDF. All wood links are at least 2 mm wide.`);
  if (style === 'scenes') notes.push('The figures are wood silhouettes inside cut-through windows: they read best against a light or a window.');
  if (tr.eng?.length || tree.engD) notes.push('The black parts are engraved, not cut: run the engraving before the cut.');
  steps.unshift('Cut the tree' + (parts.length > 1 ? ' and the stand' : '') + '. Sand off any burn marks with fine paper.');
  steps.push(...st.steps, 'Optional: paint or stain before assembly, or add a small LED behind it.');
  let view = null;
  const tab = [f(tree.dx), f(yBase + tree.dy)];
  if (based.base) view = { kind: 'stand', t, front: 'tree', base: 'base', tab, slot: based.base, ...(based.base2 ? { base2: 'base2', slot2: based.base2 } : {}) };
  else if (based.foot) view = { kind: 'stand', t, front: 'tree', base: 'foot', cross: true, tab, slot: based.foot };
  return { parts, notes, steps, view, sizeText: `${Math.round(tree.w)} × ${Math.round(tree.h)} mm tree` };
}

async function shapeText(ctx, s, font) {
  if (!ctx.text) throw new Error('Text tool not ready');
  const r = await ctx.text(s, font);
  const b = r.bbox && r.bbox.w ? r.bbox : bboxOf(r.d);
  return { d: r.d, b: { x0: b.x0, y0: b.y0, w: b.w, h: b.h } };
}

async function wordTree(o, H, ctx) {
  const words = String(o.words || '').split(/\n|,/).map(s => s.trim()).filter(Boolean).slice(0, 9);
  if (!words.length) words.push('Joy');
  const shaped = [];
  for (const w of words) shaped.push({ w, ...(await shapeText(ctx, w, o.font)) });
  // short words at the top, long words at the bottom
  shaped.sort((a, b) => a.b.w - b.b.w);
  const Wt = H * 0.66, starR = H * 0.075, trunkW = Math.max(14, H * 0.08), trunkH = H * 0.07;
  const yTop = starR * 1.55, yBot = H - trunkH; // rows live between these
  const bar = Math.max(2.4, H * 0.011), lap = 1.0;
  const tw = (y, ap) => Math.max(0, (Wt / 2) * (y - ap) / (yBot - ap));
  const layout = (ap, k) => { // ap = where the triangle would meet in a point, k = share of its width each word uses
    let y = yTop; const rows = [];
    for (const s of shaped) {
      const a = s.b.w / s.b.h; let h = 10;
      for (let i = 0; i < 8; i++) { const w = k * 2 * tw(y + h * 0.6, ap); h = Math.max(4, w / a); }
      const sc = h / s.b.h, base = y - s.b.y0 * sc; // baseline y
      rows.push({ s, sc, y, h, base });
      const desc = (s.b.y0 + s.b.h) * sc; // below baseline
      y = Math.max(base + bar * 0.65, base + desc) - lap;
    }
    return { rows, end: y + lap };
  };
  const kW = 0.9;
  let apex = yTop - 2, L = layout(apex, kW);
  if (L.end > yBot) { // even the narrowest triangle overflows: make the words narrower
    let lo = 0.15, hi = kW;
    for (let i = 0; i < 30; i++) { const k = (lo + hi) / 2; if (layout(apex, k).end > yBot) hi = k; else lo = k; }
    L = layout(apex, lo);
  } else { // widen the top until the words fill the height
    let lo = -4 * H, hi = apex;
    if (layout(lo, kW).end < yBot) apex = lo;
    else { for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (layout(m, kW).end > yBot) lo = m; else hi = m; } apex = hi; }
    L = layout(apex, kW);
  }
  const shift = yBot - L.end; // push down so the last bar sits on the trunk
  const add = [], text = [];
  for (const r of L.rows) {
    const k = r.sc, y = r.base + shift;
    text.push(...moveD(r.s.d, -(r.s.b.x0 + r.s.b.w / 2) * k, y, k));
    const hw = Math.max(tw(y, apex), r.s.b.w * k / 2 + 3);
    add.push(roundRectD(-hw, y - bar * 0.35, hw, y + bar * 0.65, bar / 2));
    const sr = Math.max(3.8, bar * 2.2);
    add.push(star(-hw, y + bar * 0.15, sr, sr * 0.45), star(hw, y + bar * 0.15, sr, sr * 0.45));
  }
  // star on top, joined to the first word by a short stem
  const firstTop = L.rows[0].y + shift;
  add.push(star(0, starR * 1.05, starR, starR * 0.44), rect(-1.6, starR * 1.2, 1.6, firstTop + 2));
  add.push(rect(-trunkW / 2, yBot - 2, trunkW / 2, H));
  return { layers: [{ add }, { add: text, grow: 0.25 }], Wt, trunkW };
}

// ---- scroll work: a branch going out from (x0, y0) to P, then rolling down into a curl
// s = side (+1 right, -1 left). Returns the centre line points and the curl's centre and radius.
function scrollLine(x0, y0, P, rc, s, turns = 1.2, bow = 0.25) {
  const dx = P[0] - x0, dy = P[1] - y0;
  const arc = bez([x0, y0], [x0 + dx * 0.25, y0 + dy * (0.15 - bow)], [x0 + dx * 0.65, P[1] - Math.abs(dx) * 0.04], P, 22);
  const sp = spiral(P[0], P[1] + rc, rc, rc * 0.24, -Math.PI / 2, turns, s, 44);
  return { arc, sp, all: [...arc, ...sp.slice(1)], c: [P[0], P[1] + rc] };
}
// a leaf with a pointed tip, growing from p in direction a (radians), length L
function leafAt(p, a, L, w, bend = 0.25) {
  const ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux;
  return leafAlong(bez(p, [p[0] + ux * L * 0.35 + nx * L * bend * 0.4, p[1] + uy * L * 0.35 + ny * L * bend * 0.4],
    [p[0] + ux * L * 0.7 + nx * L * bend, p[1] + uy * L * 0.7 + ny * L * bend], [p[0] + ux * L, p[1] + uy * L + 0], 12), w);
}
const ptAt = (pts, u) => pts[Math.max(0, Math.min(pts.length - 1, Math.round(u * (pts.length - 1))))];
const dirAt = (pts, u) => { const i = Math.max(1, Math.min(pts.length - 1, Math.round(u * (pts.length - 1)))); const a = pts[i - 1], b = pts[i]; return Math.atan2(b[1] - a[1], b[0] - a[0]); };

// Bold word tree: lines kept in the order typed, capital letters packed so they touch, rows resting on
// each other, little stars in the steps at the line ends and between words, an outline star on top.
async function blockWordTree(o, H, ctx) {
  const lines = String(o.words || '').split('\n').map(s => s.trim()).filter(Boolean).slice(0, 8);
  if (!lines.length) lines.push('JOY');
  const latin = s => /^[\u0000-ɏ\s]*$/.test(s);
  // shape each line: Latin capitals letter by letter (so they can touch), anything else as a whole
  const rows = [];
  for (const raw of lines) {
    const s = latin(raw) ? raw.toUpperCase() : raw, words = latin(raw) ? s.split(/\s+/) : [s], parts = [];
    for (const w of words) {
      const glyphs = [];
      if (latin(raw)) { for (const ch of w) glyphs.push(await shapeText(ctx, ch, o.font)); }
      else glyphs.push(await shapeText(ctx, w, o.font));
      parts.push(glyphs);
    }
    rows.push(parts);
  }
  // cap height of the font (from the tallest capital) sets the scale; all rows the same height
  const all = rows.flat(2), capTop = Math.min(...all.map(g => g.b.y0)), capBot = Math.max(...all.map(g => g.b.y0 + g.b.h));
  const ch = capBot - capTop, track = ch * 0.03, wordGap = ch * 0.62;
  const natW = r => r.reduce((a, gl, i) => a + gl.reduce((b, g) => b + g.b.w, 0) + track * (gl.length - 1) + (i ? wordGap : 0), 0);
  const n = rows.length, lap = 0.07; // rows overlap a little so their serifs touch
  const starTopH = 1.25; // the top star, in row heights
  let k = (H) / (ch * (n * (1 - lap) + lap + starTopH));
  const Wmax = Math.min(380, H * 1.3);
  const widest = Math.max(...rows.map(natW));
  if (widest * k > Wmax) k = Wmax / widest;
  const h = ch * k, add = [], stars = [];
  const yBot = H, rowTop = i => yBot - (n - i) * h * (1 - lap) - h * lap;
  const widths = rows.map(r => natW(r) * k);
  rows.forEach((r, i) => {
    const y0 = rowTop(i), base = y0 - capTop * k; // top of the capitals at y0
    let x = -widths[i] / 2;
    r.forEach((gl, wi) => {
      if (wi) { // a star bridges the gap between two words
        const sr = Math.min(wordGap * k * 0.62, h * 0.36);
        stars.push(star(x + wordGap * k / 2, y0 + h * 0.5, sr, sr * 0.46));
        x += wordGap * k;
      }
      gl.forEach((g, gi) => {
        add.push(...moveD(g.d, x - g.b.x0 * k, base, k));
        x += (g.b.w + (gi < gl.length - 1 ? track : 0)) * k;
      });
    });
    // a rail along the foot of the row holds its letters together (hidden by the slab serifs)
    add.push(rect(-widths[i] / 2 + h * 0.08, y0 + h * 0.9, widths[i] / 2 - h * 0.08, y0 + h));
    // stars in the steps at both ends, resting on the wider row below
    if (i < n - 1) {
      const step = (widths[i + 1] - widths[i]) / 2;
      if (step > h * 0.28) {
        const sr = Math.min(h * 0.4, step * 0.5);
        for (const s of [-1, 1]) stars.push(star(s * (widths[i] / 2 + sr * 0.8), y0 + h - sr * 0.62, sr, sr * 0.46));
      }
    }
  });
  // outline star on top, sitting on the first row
  const R = h * 0.78, cy = rowTop(0) - R * 0.82;
  const border = Math.max(2.6, R * 0.2);
  add.push(star(0, cy, R, R * 0.46));
  const holeR = R - border / 0.62;
  const sub = holeR > 4 ? [star(0, cy + border * 0.18, holeR, holeR * 0.46)] : [];
  const Wt = Math.max(...widths), foot = widths[n - 1];
  return { layers: [{ add: [...add, ...stars] }, { sub }], Wt, trunkW: foot, footW: foot };
}

// Swirl tree: a star joined by a curl, tiers of big scrolls with leaf tips, the space between the branches
// filled with smaller curls, the year across the middle (when asked), and a trunk that widens into a foot.
async function swirlTree(o, H, ctx, withYear) {
  const Wt = H * (withYear ? 0.7 : 0.68), starR = H * 0.06;
  const sw = Math.max(2.8, H * 0.015);
  const yApex = starR * 1.9, yCrown = H * 0.83; // envelope apex and the bottom of the branches
  const hwAt = y => Math.max(sw * 2, (Wt / 2) * Math.pow(Math.max(0, (y - yApex) / (yCrown - yApex)), 0.66));
  const add = [], swirls = [], occ = []; // occ: [x, y, half width, owner] points the filler keeps clear of
  const mark = (pts, w, id) => { for (let i = 0; i < pts.length; i += 1) occ.push([pts[i][0], pts[i][1], w / 2, id]); };
  add.push(star(0, starR * 1.05, starR, starR * 0.44));
  mark([[0, starR * 1.05]], starR * 1.6, -1);
  // the year, digits packed close so they touch, held together by a bar along their foot
  let band = null; const yearDs = [];
  if (withYear) {
    const yr = String(o.year || '2027').trim() || '2027';
    const yc = yApex + (yCrown - yApex) * 0.45;
    const glyphs = [];
    if (/^[0-9\s.\-/]+$/.test(yr)) for (const ch of yr.replace(/\s+/g, '')) glyphs.push(await shapeText(ctx, ch, o.font));
    else glyphs.push(await shapeText(ctx, yr, o.font));
    const gh = Math.max(...glyphs.map(g => g.b.h)), gap = -gh * 0.06;
    const natW = glyphs.reduce((a, g) => a + g.b.w, 0) + gap * (glyphs.length - 1);
    const k = Math.min(2 * hwAt(yc) * 1.08 / natW, (H * 0.15) / gh);
    const h = gh * k, w = natW * k, y1 = yc + h / 2;
    let x = -w / 2;
    for (const g of glyphs) {
      yearDs.push(...moveD(g.d, x - g.b.x0 * k, y1 - (g.b.y0 + g.b.h) * k, k));
      x += (g.b.w + gap) * k;
    }
    add.push(roundRectD(-w / 2 + sw, y1 - sw * 1.1, w / 2 - sw, y1 - 0.2, sw / 2));
    band = [yc - h / 2, y1, w];
    for (let yy = band[0]; yy <= band[1]; yy += sw) for (let xx = -w / 2; xx <= w / 2; xx += sw) occ.push([xx, yy, sw * 0.6, -2]);
  }
  // the central stem: a gentle wave from the star down to the foot
  const stem = [];
  for (let i = 0; i <= 40; i++) { const y = starR * 1.6 + (yCrown - starR * 1.6) * i / 40; stem.push([Math.sin(i / 40 * Math.PI * 3) * sw * 0.45 * (1 - i / 40), y]); }
  add.push(...stroke(stem, sw * 1.1, sw * 2.2)); mark(stem, sw * 1.6, 0);
  // a little curl on the stem under the star
  { const r0 = Math.max(sw * 1.8, H * 0.022), q = [0, starR * 2.4];
    const sp0 = spiral(q[0] + r0, q[1] + r0 * 0.1, r0, r0 * 0.4, Math.PI, 1.0, 1, 30);
    swirls.push(...stroke([q, ...sp0], Math.max(2.5, sw * 0.9), Math.max(2.4, sw * 0.65))); const e0 = sp0[sp0.length - 1]; swirls.push(circleD(e0[0], e0[1], sw * 0.6)); mark(sp0, sw, -3); }
  // tiers of main branches
  const tiers = [];
  const spanTiers = (ya, yb, n) => { for (let i = 0; i < n; i++) tiers.push({ ya: ya + (yb - ya) * i / n, yb: ya + (yb - ya) * (i + 1) / n }); };
  if (band) {
    spanTiers(yApex + H * 0.02, band[0] - sw * 0.3, H >= 170 ? 2 : 1);
    spanTiers(band[1] + sw * 0.2, yCrown, H >= 170 ? 3 : 2);
  } else spanTiers(yApex + H * 0.02, yCrown, H >= 200 ? 5 : H >= 140 ? 4 : 3);
  const branches = [];
  let id = 1;
  tiers.forEach((T, i) => {
    const hh = T.yb - T.ya, last = i === tiers.length - 1;
    const hw = hwAt(T.ya + hh * 0.75);
    const rc = Math.max(sw * 2.2, Math.min(hh * 0.47, hw * 0.34, H * 0.066));
    const bw = Math.max(2.5, Math.min(sw * 1.45, rc * 0.36)); // branch width, thinner on small curls so their eye stays open
    for (const s of [1, -1]) {
      // an arch: up from the stem, over, and down into a curl that rolls under towards the stem
      const X = hw - rc * 1.02, E = [s * X, T.ya + hh * 0.3], y0 = T.yb + hh * (last ? 0.05 : 0.18), apex = T.ya + hh * 0.02;
      const arc = bez([s * sw * 0.3, y0], [s * X * 0.04, y0 - (y0 - apex) * 0.95], [s * X * 0.6, apex - hh * 0.06], E, 26);
      const sp = spiral(E[0], E[1] + rc, rc, rc * (rc < sw * 3 ? 0.42 : 0.26), -Math.PI / 2, rc < sw * 3 ? 1.0 : 1.3, s, 44);
      const all = [...arc, ...sp.slice(1)];
      swirls.push(...stroke(all, bw, Math.max(2.4, bw * 0.6)));
      const end = sp[sp.length - 1]; swirls.push(circleD(end[0], end[1], bw * 0.62));
      // a pointed leaf on the outside of the curl
      const lp = ptAt(sp, 0.12);
      if (rc > sw * 2.6) swirls.push(leafAt(lp, s > 0 ? -Math.PI * 0.12 : -Math.PI * 0.88, rc * 0.9, bw * 1.15, s * -0.4));
      mark(all, bw, id); mark([[lp[0] + s * rc * 0.5, lp[1] - rc * 0.15]], rc * 0.4, id);
      branches.push({ id, s, arc, rc, T, i });
      id++;
    }
  });
  // fill: curls above and below each branch, as big as the free room allows
  const free = (c, own) => { let d = 1e9; for (const p of occ) { if (p[3] === own) continue; const q = Math.hypot(p[0] - c[0], p[1] - c[1]) - p[2]; if (q < d) d = q; } return d; };
  const cands = [];
  for (const B of branches) {
    for (let u = 0.14; u <= 0.86; u += 0.06) {
      const q = ptAt(B.arc, u), a = dirAt(B.arc, u), nx = -Math.sin(a), ny = Math.cos(a);
      for (const up of [true, false]) {
        const sg = ((up ? -1 : 1) * ny > 0) ? 1 : -1; // normal pointing up or down
        const n = [nx * sg, ny * sg];
        for (let r = Math.min(B.rc * 0.78, H * 0.045); r >= sw * 1.45; r *= 0.9) {
          const c = [q[0] + n[0] * (r + sw * 0.3), q[1] + n[1] * (r + sw * 0.3)];
          if (Math.abs(c[0]) + r > hwAt(c[1]) + sw * 0.5 || c[1] - r < yApex) continue;
          if (free(c, B.id) >= r + sw * 1.4) cands.push({ B, q, n, c, r, up, u });
        }
      }
    }
  }
  cands.sort((a, b) => b.r - a.r);
  const taken = [];
  for (const C of cands) {
    if (taken.some(t => Math.hypot(t.c[0] - C.c[0], t.c[1] - C.c[1]) < t.r + C.r + sw * 1.9)) continue;
    if (free(C.c, C.B.id) < C.r + sw * 1.4) continue;
    taken.push(C);
    const s = C.B.s, a0 = Math.atan2(C.q[1] - C.c[1], C.q[0] - C.c[0]);
    const dir = C.up ? -s : s;
    const sp = spiral(C.c[0], C.c[1], C.r, C.r * (C.r < sw * 2.2 ? 0.4 : 0.27), a0, C.r < sw * 2.2 ? 0.95 : 1.1, dir, 32);
    swirls.push(...stroke([C.q, ...sp], sw * 1.1, Math.max(2.4, sw * 0.72)));
    const e = sp[sp.length - 1]; swirls.push(circleD(e[0], e[1], sw * 0.72));
    mark(sp, sw * 1.1, 1000 + taken.length);
  }
  // little leaves where room is left on the branches near the stem
  for (const B of branches) {
    if (B.i === 0) continue;
    const q = ptAt(B.arc, 0.3), a = -Math.PI / 2 + B.s * 0.35, L = Math.min(B.rc * 0.8, H * 0.035);
    const tip = [q[0] + Math.cos(a) * L, q[1] + Math.sin(a) * L];
    if (free(tip, B.id) > sw * 1.4) { swirls.push(leafAt(q, a, L, sw * 1.6, B.s * 0.25)); mark([tip], sw, B.id); }
  }
  // trunk widening into a bell foot
  const footW = Math.max(30, H * 0.22), yT = yCrown - H * 0.04, n = 24, R = [];
  for (let i = 0; i <= n; i++) { const u = i / n; R.push([sw * 1.1 + (footW / 2 - sw * 1.1) * Math.pow(u, 2.6), yT + (H - yT) * u]); }
  add.push(poly([...R, ...R.slice().reverse().map(([x, y]) => [-x, y])]));
  return { layers: [{ add }, { add: yearDs, grow: 0.5 }, { add: swirls }], Wt, trunkW: footW, footW, ownFoot: true };
}

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function starTree(o, H) {
  const Wt = H * 0.7, starR = H * 0.075, trunkW = Math.max(16, H * 0.09);
  const y0 = starR * 1.25, y1 = H - H * 0.07;
  const outline = poly(firOutline(y0, y1, Wt / 2, 4));
  const add = [outline, star(0, starR * 1.05, starR, starR * 0.44), rect(-trunkW / 2, y1 - 4, trunkW / 2, H)];
  const border = Math.max(3.5, H * 0.016);
  const holes = { fn: (m, C) => {
    const inner = C.raster([outline]);
    const er = erode(inner, C.W, C.H, border * C.res);
    const dist = edt(not(er), C.W, C.H); // squared px distance to the outside of the inner area
    const rnd = rng(7 + Math.round(H)), placed = [], gap = 2.4, ds = [];
    const sMin = Math.max(4, H * 0.022), sMax = Math.max(sMin * 1.6, H * 0.055);
    const room = (x, y) => { const px = Math.round((x - C.ox) * C.res), py = Math.round((y - C.oy) * C.res); if (px < 0 || py < 0 || px >= C.W || py >= C.H || !er[py * C.W + px]) return 0; return Math.sqrt(dist[py * C.W + px]) / C.res; };
    for (let tries = 0; tries < 6000 && placed.length < 160; tries++) {
      const x = (rnd() - 0.5) * Wt, y = y0 + rnd() * (y1 - y0);
      let R = sMin + (sMax - sMin) * Math.pow(rnd(), 1.6);
      R = Math.min(R, room(x, y) * 1.05);
      for (const p of placed) R = Math.min(R, Math.hypot(p[0] - x, p[1] - y) - p[2] - gap);
      if (R < sMin * 0.75) continue;
      placed.push([x, y, R]);
      ds.push(star(x, y, R, R * 0.46, 5, -Math.PI / 2 + (rnd() - 0.5) * 0.5));
    }
    return andNot(m, C.raster(ds));
  } };
  return { layers: [{ add }, holes], Wt, trunkW };
}

function sceneTree(o, H) {
  const Wt = H * 0.74, trunkW = Math.max(18, H * 0.1);
  const bar = Math.max(4, H * 0.018), y0 = H * 0.05 - bar * 0.4, y1 = H - H * 0.075;
  const hw = Wt / 2;
  const outline = poly([[0, y0], [hw * 0.18, y0 + H * 0.06], [hw, y1], [-hw, y1], [-hw * 0.18, y0 + H * 0.06]]);
  const add = [outline, rect(-trunkW / 2, y1 - 4, trunkW / 2, H)];
  const halfAt = y => { // inside half width of the outline at height y
    if (y < y0 + H * 0.06) return hw * 0.18 * (y - y0) / (H * 0.06);
    return hw * 0.18 + (hw - hw * 0.18) * (y - y0 - H * 0.06) / (y1 - y0 - H * 0.06);
  };
  // band boundaries (fractions of the height)
  const cuts = [0.19, 0.37, 0.58, 0.78].map(a => y0 + (y1 - y0) * a);
  const bands = [[y0 + bar * 2.2, cuts[0]], [cuts[0] + bar, cuts[1]], [cuts[1] + bar, cuts[2]], [cuts[2] + bar, cuts[3]], [cuts[3] + bar, y1 - bar]];
  const win = [], fig = [];
  const inset = (y) => Math.max(0, halfAt(y) - bar * 1.25);
  bands.forEach(([ya, yb], i) => {
    // window: the band area inside the border, following the slope
    const pts = [[-inset(ya), ya], [inset(ya), ya], [inset(yb), yb], [-inset(yb), yb]];
    win.push(poly(pts));
    const bh = yb - ya, wTop = 2 * inset(ya), wBot = 2 * inset(yb);
    const putFig = (ds, x, k, ground = yb) => fig.push(...place(ds, x, ground - 100 * k, k));
    if (i === 0) {
      // the star of Bethlehem, with its long rays running into the frame
      const cy = ya + bh * 0.55, R = Math.min(bh * 0.6, inset(cy) * 1.25);
      fig.push(bethStar(0, cy, R), ...stroke([[0, ya - 1], [0, yb + 1]], 2.4), ...stroke([[-inset(cy) - 1, cy], [inset(cy) + 1, cy]], 2.4));
    } else if (i === 1) {
      const k = bh * 0.97 / 100;
      putFig(FIG.angel().add, -50 * k, k, yb + 0.5);
    } else if (i === 2) {
      const k = Math.min(bh * 0.98 / 100, (wTop + wBot) / 2 / 100 * 0.92);
      putFig(FIG.nativity().add, -50 * k, k, yb + 0.5);
    } else if (i === 3) {
      const k = Math.min(bh * 0.97 / 100, wBot * 0.9 / 190);
      const cam = FIG.camel().add, wm = FIG.wiseman().add;
      const x0 = -95 * k;
      putFig(cam, x0, k, yb + 0.5);
      putFig(wm, x0 + 82 * k, k * 0.88, yb + 0.5);
      putFig(wm, x0 + 122 * k, k * 0.88, yb + 0.5);
    } else {
      const k = Math.min(bh * 0.92 / 100, (wBot - bh * 1.2) / 200);
      const tw = FIG.town(), tw2 = { add: flipX(tw.add, 50), sub: flipX(tw.sub, 50) };
      putFig(tw.add, -100 * k, k, yb + 0.5); putFig(tw2.add, 0, k, yb + 0.5);
      fig.push({ sub: [...place(tw.sub, -100 * k, yb + 0.5 - 100 * k, k), ...place(tw2.sub, 0, yb + 0.5 - 100 * k, k)] });
      const kp = bh * 0.95 / 100;
      putFig(FIG.palm().add, -wBot / 2 + 1 - 12 * kp, kp, yb + 0.5);
      putFig(flipX(FIG.palm().add, 50), wBot / 2 - 1 - 88 * kp, kp, yb + 0.5);
    }
  });
  const figAdd = fig.filter(x => typeof x === 'string'), figSub = fig.filter(x => typeof x !== 'string').flatMap(x => x.sub);
  const top = star(0, y0 + bar * 0.4, H * 0.05, H * 0.022);
  return { layers: [{ add: [...add, top] }, { sub: win }, { add: figAdd, grow: Math.max(0.3, Math.min(0.5, 0.3 + (230 - H) * 0.004)) }, { sub: figSub, grow: -0.4 }], Wt, trunkW };
}

// ================================================================ holiday trees on stands (frames, scenes, cut-outs)
// small tools for placing the app's motif drawings
const xf = (ds, m) => ds.map(d => cmdsToD(transformCmds(parsePath(d), m)));
const rotD = (ds, a, cx = 0, cy = 0) => { const c = Math.cos(a), s = Math.sin(a); return xf(ds, [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy]); };
const mirrorD = ds => xf(ds, [-1, 0, 0, 1, 0, 0]);
const motifArt = key => { const m = MOTIFS[key] || XMAS_MOTIFS[key] || XMAS2_MOTIFS[key]; return m ? (typeof m.d === 'function' ? m.d() : m.d) : []; };
// fit art into a box: centred on cx, bottom at yb, at most w wide and h high; flip = mirror it
function putArt(ds, cx, yb, w, h, flip = false) {
  if (flip) ds = mirrorD(ds);
  const b = bboxOf(ds); if (!b) return [];
  const k = Math.min(w / b.w, h / b.h);
  return moveD(ds, cx - (b.x0 + b.w / 2) * k, yb - (b.y0 + b.h) * k, k);
}
const artBox = (ds, cx, cy, size, flip) => { const b = bboxOf(flip ? mirrorD(ds) : ds); const k = size / Math.max(b.w, b.h); return putArt(ds, cx, cy + b.h * k / 2, size, size, flip); };

// a straight-sided triangle; returns its points and its half width at y
const triOutline = (y0, y1, hw) => ({ d: poly([[0, y0], [hw, y1], [-hw, y1]]), at: y => triW(y, y0, y1, hw) });
// a fir with tiers that sweep out to their tips; scallop > 0 puts soft bumps along the edges
function firShape(y0, y1, hw, tiers, { scallop = 0, sharp = false } = {}) {
  const th = (y1 - y0) / tiers, right = [[0, y0]];
  for (let i = 0; i < tiers; i++) {
    const a = (i + 1) / tiers, yb = y0 + th * (i + 1), w = hw * (0.34 + 0.66 * a);
    const p0 = right[right.length - 1];
    if (sharp) right.push([w, yb]);
    else right.push(...bez(p0, [w * 0.32, yb - th * 0.45], i < tiers - 1 ? [w * 0.78, yb - th * 0.08] : [w * 0.88, yb - th * 0.24], [w, yb], 12).slice(1)); // the bottom corners stay blunt
    if (i < tiers - 1) right.push(...(sharp ? [[w * 0.97, yb + th * 0.03], [w * 0.72, yb + th * 0.03]] : [[w * 0.95, yb + th * 0.02], [w * 0.62, yb - th * 0.06]]));
  }
  let pts = [...right, ...right.slice(1).reverse().map(([x, y]) => [-x, y])];
  if (scallop > 0) {
    // soft bumps along the slanting edges (the outline runs clockwise, so the outside is to the left of each edge)
    // resample the edge into equal steps, then push each step out in a round bump
    const ring = [], segs = [];
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; if (!(Math.abs(p[1] - y1) < 0.01 && Math.abs(q[1] - y1) < 0.01)) segs.push([p, q]); }
    const total = segs.reduce((a2, [p, q]) => a2 + Math.hypot(q[0] - p[0], q[1] - p[1]), 0), nB = Math.max(4, Math.round(total / scallop));
    const lam = total / nB; let run = 0;
    for (const [p, q] of segs) {
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]), dx = (q[0] - p[0]) / L, dy = (q[1] - p[1]) / L, n = Math.max(1, Math.ceil(L / 0.8));
      for (let j = 0; j < n; j++) {
        const u = j / n * L, o = lam * 0.22 * Math.pow(Math.abs(Math.sin(Math.PI * (run + u) / lam)), 0.55);
        ring.push([p[0] + dx * u + dy * o, p[1] + dy * u - dx * o]);
      }
      run += L;
    }
    pts = ring;
  }
  return pts;
}
// inside half width of a closed outline at height y (scanning its edges)
function halfAt(pts, y) {
  let best = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length];
    if ((y0 - y) * (y1 - y) > 0 || y0 === y1) continue;
    const x = x0 + (x1 - x0) * (y - y0) / (y1 - y0);
    if (Math.abs(x) > best && x >= 0) best = x;
  }
  return best;
}
// a frame tree: the outline, a window inside a border, and figures added back in. figGrow fattens thin figures a little.
const frameLayers = (outline, b, figs, { figGrow = 0.3, subs = [], extra = [] } = {}) => [
  { add: [outline] }, { sub: [outline], grow: -b }, ...extra, { add: figs, grow: figGrow }, ...(subs.length ? [{ sub: subs, solid: true }] : [])];
// the star of Bethlehem with its long rays running to the frame (up to y0, sideways to the edges)
function starWithRays(cx, cy, R, xl, xr, yUp, ray) {
  return [bethStar(cx, cy, R), ...stroke([[cx, yUp], [cx, cy]], ray), ...stroke([[xl, cy], [xr, cy]], ray * 0.85)];
}

// ---- nativity in a triangle: star with long rays, a stable roof, Joseph, the manger and Mary
function nativityTri(o, H) {
  const Wt = H * 0.8, hw = Wt / 2, b = Math.max(4.2, H * 0.02), T = triOutline(0, H, hw);
  const inner = y => T.at(y) - b / Math.cos(Math.atan(hw / H)); // inside edge of the border
  const figs = [], ground = H - b * 1.7;
  figs.push(rect(-hw, ground, hw, H)); // a thicker bottom bar for the figures to stand on
  // star with rays
  const sy = H * 0.25, sR = H * 0.12;
  figs.push(...starWithRays(0, sy, sR, -inner(sy) - 1, inner(sy) + 1, H * 0.02, Math.max(2.6, b * 0.62)));
  // the stable: a pitched roof from side to side, a beam and two posts
  const ry = H * 0.5, peak = H * 0.43, ex = inner(ry + H * 0.06) + 1;
  figs.push(...stroke([[-ex, ry + H * 0.06], [0, peak], [ex, ry + H * 0.06]], b * 1.05));
  figs.push(...stroke([[-ex * 0.84, ry + H * 0.075], [ex * 0.84, ry + H * 0.075]], b * 0.6));
  // figures: Joseph left facing right, the manger in the middle, Mary right kneeling towards it
  const fh = ground - (ry + H * 0.075);
  figs.push(...putArt(FIG.joseph().add, -hw * 0.4, ground + 0.6, hw * 0.46, fh * 0.94, true));
  figs.push(...putArt(FIG.mary().add, hw * 0.38, ground + 0.6, hw * 0.5, fh * 0.76, true));
  figs.push(...putArt(FIG.manger().add, -hw * 0.02, ground + 0.6, hw * 0.4, fh * 0.4));
  // a lamb lying by the manger, and little stars beside the big one
  for (const s of [-1, 1]) figs.push(star(s * inner(H * 0.38) * 0.6, H * 0.375, H * 0.026, H * 0.011, 4, 0));
  figs.push(star(0, H * -0.012 + b * 0.2, H * 0.045, H * 0.019)); // a star on the tip
  return { layers: frameLayers(T.d, b, figs), Wt, trunkW: Wt, footW: Wt };
}

// ---- angels and the holy family: tiered triangle, star, two angels on a cloud, family under an arch
function angelsTree(o, H) {
  const Wt = H * 0.8, hw = Wt / 2, b = Math.max(4.2, H * 0.02);
  const pts = firShape(0, H, hw, 4, { sharp: true }), outline = poly(pts);
  const inner = y => Math.max(0, halfAt(pts, y) - b * 1.3);
  const figs = [], ground = H - b * 1.7;
  figs.push(rect(-hw, ground, hw, H));
  const sy = H * 0.17, sR = H * 0.07;
  figs.push(...starWithRays(0, sy, sR, -inner(sy) - 2, inner(sy) + 2, H * 0.02, Math.max(2.4, b * 0.55)));
  // a cloud bank across the middle with two angels standing on it, facing each other
  const cy = H * 0.5, cw = inner(cy) + 2, bumps = [];
  for (let i = 0; i <= 8; i++) { const x = -cw + 2 * cw * i / 8; bumps.push(circleD(x, cy + b * 0.2, b * (i % 2 ? 1.1 : 0.85))); }
  figs.push(...stroke([[-cw, cy + b * 0.5], [cw, cy + b * 0.5]], b * 1.1), ...bumps);
  const ah = cy - H * 0.27;
  for (const s of [-1, 1]) figs.push(...putArt(FIG.angel().add, s * inner(cy - ah * 0.4) * 0.48, cy - b * 0.2, inner(cy) * 0.75, ah, s > 0));
  figs.push(star(0, cy - ah * 0.45, H * 0.03, H * 0.013));
  // the holy family under a round arch
  const ay = H * 0.6, ax = inner(ay + H * 0.08) + 1;
  figs.push(...stroke(bez([-ax, ay + H * 0.08], [-ax * 0.6, ay - H * 0.04], [ax * 0.6, ay - H * 0.04], [ax, ay + H * 0.08], 24), b * 0.95));
  for (const s of [-1, 1]) figs.push(star(s * ax * 0.42, ay + H * 0.03, H * 0.02, H * 0.008, 4, 0));
  const fh = ground - (ay + H * 0.02);
  figs.push(...putArt(FIG.joseph().add, -ax * 0.42, ground + 0.6, ax * 0.42, fh * 0.92, true));
  figs.push(...putArt(FIG.mary().add, ax * 0.44, ground + 0.6, ax * 0.46, fh * 0.72, true));
  figs.push(...putArt(FIG.manger().add, 0, ground + 0.6, ax * 0.38, fh * 0.36));
  figs.push(star(0, -H * 0.012 + b * 0.2, H * 0.045, H * 0.019));
  return { layers: frameLayers(outline, b, figs), Wt, trunkW: Wt, footW: Wt };
}

// a bare winter tree: a trunk that forks again and again; tips stop at the frame (they join it)
function bareTree(x, yb, h, w0, seed, lean = 0) {
  const rnd = rng(seed), ds = [];
  const grow = (p, a, L, w, depth) => {
    const q = [p[0] + Math.cos(a) * L, p[1] + Math.sin(a) * L];
    const mid = [(p[0] + q[0]) / 2 + Math.cos(a + Math.PI / 2) * L * 0.08 * (rnd() - 0.5), (p[1] + q[1]) / 2];
    ds.push(...stroke(bez(p, mid, mid, q, 6), w, Math.max(2.2, w * 0.72)));
    if (depth <= 0 || w < 2.5) return;
    const n = depth > 2 ? 2 + (rnd() < 0.35 ? 1 : 0) : 2;
    for (let i = 0; i < n; i++) {
      const da = (i - (n - 1) / 2) * (0.5 + rnd() * 0.25) + (rnd() - 0.5) * 0.2;
      grow(q, a + da, L * (0.68 + rnd() * 0.12), Math.max(2.2, w * 0.7), depth - 1);
    }
  };
  grow([x, yb], -Math.PI / 2 + lean, h * 0.34, w0, 4);
  return ds;
}

// a doe (no antlers) facing left, drawn like the app's stag so the pair matches
function doeArt() {
  return ['M33 49C36 41 50 39 63 40C74 41 84 42 86 50C88 58 84 65 78 67L40 67C34 65 31 57 33 49Z', poly([[33, 54], [46, 45], [35, 24], [24, 27]]),
    poly([[31, 18], [37, 22], [34, 31], [21, 34], [9, 34], [7, 30], [18, 24]]), poly([[31, 21], [42, 11], [38, 24]]), poly([[28, 20], [27, 9], [33, 18]]),
    ...stroke([[40, 62], [38, 80], [39, 96]], 7), ...stroke([[49, 63], [51, 80], [49, 96]], 7), ...stroke([[76, 60], [83, 77], [78, 96]], 7.5), ...stroke([[67, 62], [70, 79], [66, 96]], 7),
    ...stroke([[85, 47], [90, 43]], 6)];
}
// ---- deer in the forest: a soft-edged fir with a deer pair, a bare tree and little pines
function deerForest(o, H) {
  const Wt = H * 0.78, hw = Wt / 2, b = Math.max(4, H * 0.019), trunkW = Math.max(26, Wt * 0.17), y1 = H - H * 0.07;
  const pts = firShape(H * 0.05, y1, hw, 4, { scallop: H * 0.03 }), outline = poly(pts);
  const inner = y => Math.max(0, halfAt(pts, y) - b * 1.2);
  const figs = [], gy = y1 - H * 0.075;
  // snowy ground with a soft wave
  const wave = []; for (let i = 0; i <= 30; i++) { const x = -hw + Wt * i / 30; wave.push([x, gy + Math.sin(i / 30 * Math.PI * 2.2 + 0.6) * H * 0.012]); }
  figs.push(poly([...wave, [hw, y1 + 1], [-hw, y1 + 1]]));
  // the bare tree on the right, reaching up into the frame
  figs.push(...bareTree(hw * 0.66, gy + 2, (gy - H * 0.1), Math.max(6, H * 0.03), 11, -0.06));
  // little pines on the left
  const pine = motifArt('pine');
  figs.push(...putArt(pine, -hw * 0.66, gy + 2, hw * 0.3, H * 0.3), ...putArt(pine, -hw * 0.46, gy + 2, hw * 0.26, H * 0.22), ...putArt(pine, -hw * 0.8, gy + 2, hw * 0.2, H * 0.16));
  // the deer pair: the stag on the right facing left, the doe on the left facing him
  figs.push(...putArt(motifArt('deer'), hw * 0.36, gy + 1.5, hw * 0.6, H * 0.36));
  figs.push(...putArt(doeArt(), -hw * 0.08, gy + 1.5, hw * 0.44, H * 0.26, true));
  const trunk = rect(-trunkW / 2, y1 - 3, trunkW / 2, H);
  return { layers: [{ add: [outline, trunk] }, { sub: [outline], grow: -b }, { add: figs, grow: 0.3, clip: [outline] }, { add: [star(0, H * 0.035, H * 0.05, H * 0.021)] }], Wt, trunkW, footW: trunkW, ownFoot: true };
}

// ---- ribbons of snowflakes: wood ribbons wind diagonally round the tree, each with snowflakes cut out
function ribbonFlakes(o, H) {
  const Wt = H * 0.78, hw = Wt / 2, b = Math.max(4, H * 0.019), trunkW = Math.max(26, Wt * 0.17), y1 = H - H * 0.07, y0 = H * 0.06;
  const pts = firShape(y0, y1, hw, 4), outline = poly(pts);
  const R = H * 0.085, G = H * 0.028; // ribbon width and the gap between ribbons
  const ribbons = [], flakes = [];
  const slope = -0.36; // rising to the right
  const lineAt = (c, x) => c + slope * x + Math.sin((x / hw) * Math.PI * 1.2) * H * 0.012;
  const flake = motifArt('xflake'), flake2 = motifArt('xflake3');
  let k = 0;
  for (let c = y0 + H * 0.06; c < y1 + hw * 0.4; c += R + G, k++) {
    const top = [], bot = [], mid = [];
    for (let i = 0; i <= 40; i++) { const x = -hw - 4 + (Wt + 8) * i / 40; top.push([x, lineAt(c, x)]); bot.push([x, lineAt(c, x) + R]); mid.push([x, lineAt(c, x) + R / 2]); }
    ribbons.push(poly([...top, ...bot.reverse()]));
    // snowflakes along the middle of the ribbon, every other one a different kind
    const fs = R * 0.66, step = fs * 1.45;
    for (let x = -hw + (k % 2 ? step / 2 : 0); x < hw; x += step) {
      const y = lineAt(c, x) + R / 2;
      if (y < y0 + H * 0.05 || y > y1 - b) continue;
      if (Math.abs(x) > halfAt(pts, y) - b - fs * 0.55 - 2) continue;
      flakes.push(...artBox(Math.round(x / step) % 2 ? flake : flake2, x, y, fs));
    }
  }
  const trunk = rect(-trunkW / 2, y1 - 3, trunkW / 2, H);
  const topStar = star(0, y0 - H * 0.01, H * 0.05, H * 0.021);
  return { layers: [{ add: [outline, trunk, topStar] }, { sub: [outline], grow: -b }, { add: ribbons, clip: [outline] }, { sub: flakes }], Wt, trunkW, footW: trunkW, ownFoot: true };
}

// ---- ribbon tree with words: slanting bands across a triangle; the middle bands carry script words
async function ribbonWords(o, H, ctx) {
  const Wt = H * 0.76, hw = Wt / 2, b = Math.max(4.2, H * 0.02), y0 = H * 0.06, T = triOutline(y0, H, hw);
  const words = String(o.words || '').split('\n').map(s => s.trim()).filter(Boolean).slice(0, 3);
  const slope = -Math.tan(10 * Math.PI / 180);
  const add = [], subs = [];
  const inner = y => T.at(y) - b * 1.15;
  // bands from the top: [height, kind]; word bands are taller
  const nW = Math.max(1, words.length), bandH = H * 0.06, wordH = H * 0.13, bar = Math.max(3, H * 0.014);
  const plan = ['slats', 'slats', ...Array(nW).fill('word'), 'slats', 'slats'];
  const need = plan.reduce((a, k) => a + (k === 'word' ? wordH : bandH) + bar, 0);
  let startY = H - b * 1.6 - need + bar; // bottom band ends on the bottom bar
  const topY = y0 + H * 0.2; // above this the frame is too narrow for a band
  while (startY - (bandH + bar) >= topY) { plan.unshift('slats'); startY -= bandH + bar; } // fill the top with more slat bands
  let y = Math.max(topY, startY), wi = 0;
  const slatW = Math.max(2.4, H * 0.011);
  const bandPoly = (ya, yb) => { const X = hw + 5; return poly([[-X, ya - slope * X], [X, ya + slope * X], [X, yb + slope * X], [-X, yb - slope * X]]); };
  // the inside of the frame, to clip the bands to
  const clip = poly([[0, y0 + b * 2.3], [inner(H - b * 1.6), H - b * 1.6], [-inner(H - b * 1.6), H - b * 1.6]]);
  const texts = [];
  for (const kind of plan) {
    const hgt = kind === 'word' ? wordH : bandH, ya = y, yb = y + hgt;
    subs.push(bandPoly(ya, yb));
    if (kind === 'slats') {
      const dir = (wi + Math.round(ya)) % 2 ? 1 : -1;
      for (let x = -hw; x <= hw; x += hgt * 0.9) {
        const yc = (ya + yb) / 2 + slope * x;
        add.push(...stroke([[x - dir * hgt * 0.35, yc - hgt * 0.62], [x + dir * hgt * 0.35, yc + hgt * 0.62]], slatW));
      }
    } else {
      const s = await shapeText(ctx, words[wi++] || '', o.font);
      const avail = 2 * inner(yb) * 0.86, asc = Math.max(1, -s.b.y0); // the text's baseline is at y = 0
      const k = Math.min(avail / s.b.w, (hgt + 1.2) / asc);
      // the baseline sits on the band's lower edge (descenders run into the wood); then tip it to follow the band
      const placed = moveD(s.d, -(s.b.x0 + s.b.w / 2) * k, yb + 0.6, k);
      texts.push(...rotD(placed, Math.atan(slope), 0, yb));
    }
    y = yb + bar;
  }
  const topStar = star(0, y0 - H * 0.005, H * 0.05, H * 0.021);
  // a star cut into the solid tip above the bands
  const tipStar = [];
  const sy = (y0 + Math.max(topY, startY)) / 2 + H * 0.025, sr = Math.min(inner(sy) * 0.62, (Math.max(topY, startY) - y0) * 0.26);
  if (sr > 5) tipStar.push(star(0, sy, sr, sr * 0.45));
  const layers = [{ add: [T.d, topStar] }, { sub: subs, clip: [clip] }, { add, clip: [T.d] }, { add: texts, grow: 0.45 }, { sub: tipStar }];
  return { layers, Wt, trunkW: Wt, footW: Wt, ringY: y0 - H * 0.055 - 1.5 };
}

// a row of village houses (wood) with windows and doors (cut); returns { add, sub } standing on yb
function houseRow(x0, x1, yb, h, seed) {
  const rnd = rng(seed), add = [], sub = [];
  let x = x0;
  while (x < x1 - h * 0.3) {
    const w = Math.min(x1 - x, h * (0.55 + rnd() * 0.4)), hh = h * (0.5 + rnd() * 0.28), roof = w * (0.45 + rnd() * 0.15);
    const top = yb - hh;
    add.push(poly([[x, yb], [x, top], [x + w / 2, top - roof], [x + w, top], [x + w, yb]]));
    if (rnd() < 0.6) add.push(rect(x + w * 0.68, top - roof * 0.75, x + w * 0.82, top - roof * 0.1)); // chimney
    const ww = Math.max(3.2, w * 0.16), wh = ww * 1.25, wy = top + hh * 0.22;
    // windows: two over the door, the door off-centre
    sub.push(rect(x + w * 0.2, wy, x + w * 0.2 + ww, wy + wh), rect(x + w * 0.8 - ww, wy, x + w * 0.8, wy + wh));
    const dw = Math.max(3.6, w * 0.2), dx = x + w * (rnd() < 0.5 ? 0.3 : 0.5), dTop = yb - hh * 0.42;
    if (hh > ww * 4.2) { sub.push(rect(dx, dTop + dw / 2, dx + dw, yb - 2.4), circleD(dx + dw / 2, dTop + dw / 2, dw / 2)); }
    if (roof > ww * 2.4) sub.push(circleD(x + w / 2, top - roof * 0.42, ww * 0.42)); // a round window in the gable
    x += w + h * 0.02; // houses side by side (touching)
  }
  return { add, sub };
}

// ---- Santa's sleigh over the village: solid tree; the sleigh and snowflakes cut out, houses against a cut sky
function sleighVillage(o, H) {
  const Wt = H * 0.8, hw = Wt / 2, b = Math.max(4.5, H * 0.02), trunkW = Math.max(26, Wt * 0.16), y1 = H - H * 0.075, y0 = H * 0.05;
  const pts = firShape(y0, y1, hw, 5, { sharp: true }), outline = poly(pts);
  const inner = y => Math.max(0, halfAt(pts, y) - b * 1.4);
  const holes = [];
  // the sleigh and reindeer flying right, high in the tree
  const sy = H * 0.3, sw2 = Math.min(inner(sy) * 1.9, H * 0.42);
  holes.push(...artBox(motifArt('sleigh'), 0, sy, sw2));
  // snowflakes, three over two
  const fy1 = H * 0.47, fy2 = H * 0.585, fs = H * 0.085;
  const fl = [motifArt('xflake3'), motifArt('xflake'), motifArt('snowflake')];
  [-1, 0, 1].forEach((i, n) => { if (Math.abs(i * fs * 1.35) + fs * 0.6 < inner(fy1)) holes.push(...artBox(fl[n % 2], i * fs * 1.35, fy1, fs)); });
  [-0.5, 0.5, -1.5, 1.5].forEach((i, n) => { if (Math.abs(i * fs * 1.35) + fs * 0.6 < inner(fy2)) holes.push(...artBox(fl[(n + 1) % 2], i * fs * 1.35, fy2, fs * 0.9)); });
  // the village: houses standing on the solid bottom, the sky behind them cut away
  const vb = y1 - b * 1.8, vh = H * 0.16, vt = vb - vh * 1.05;
  const xL = -inner(vb), xR = inner(vb);
  const row = houseRow(xL + 1, xR - 1, vb, vh, 5);
  const sky = poly([[xL, vt + 4], [0, vt - H * 0.03], [xR, vt + 4], [xR, vb], [xL, vb]]);
  const trunk = rect(-trunkW / 2, y1 - 3, trunkW / 2, H);
  const topStar = star(0, y0 - H * 0.005, H * 0.05, H * 0.021);
  return { layers: [{ add: [outline, trunk, topStar] }, { sub: holes, solid: true }, { sub: [sky], clip: [outline], clipGrow: -b }, { add: row.add, clip: [sky] }, { sub: row.sub }], Wt, trunkW, footW: trunkW, ownFoot: true };
}

// scatter shapes inside a mask (holes): items = [{ make(x, y, r, a), w }], sizes in mm
function scatterHoles(m, C, region, { rMin, rMax, gap, items, seed, tries = 7000, max = 140, fixed = [], dist = null }) {
  dist = dist || edt(not(region), C.W, C.H);
  const rnd = rng(seed), placed = [...fixed], ds = [];
  const room = (x, y) => { const px = Math.round((x - C.ox) * C.res), py = Math.round((y - C.oy) * C.res); if (px < 0 || py < 0 || px >= C.W || py >= C.H || !region[py * C.W + px]) return 0; return Math.sqrt(dist[py * C.W + px]) / C.res; };
  const bb = { x0: C.ox, y0: C.oy, x1: C.ox + C.W / C.res, y1: C.oy + C.H / C.res };
  const tot = items.reduce((a, it) => a + it.w, 0);
  for (let t = 0; t < tries && placed.length < max; t++) {
    const x = bb.x0 + rnd() * (bb.x1 - bb.x0), y = bb.y0 + rnd() * (bb.y1 - bb.y0);
    let R = rMin + (rMax - rMin) * Math.pow(rnd(), 1.7);
    R = Math.min(R, room(x, y));
    for (const p of placed) R = Math.min(R, Math.hypot(p[0] - x, p[1] - y) - p[2] - gap);
    if (R < rMin) continue;
    let pick = rnd() * tot, it = items[0];
    for (const c of items) { if ((pick -= c.w) <= 0) { it = c; break; } }
    placed.push([x, y, R]);
    ds.push(...it.make(x, y, R, (rnd() - 0.5) * 0.7));
  }
  return andNot(m, fillHoles(C.raster(ds), C.W, C.H));
}

// ---- stars, holly and baubles: a solid fir with a star topper; stars, holly sprigs and baubles cut out
function hollyStars(o, H) {
  const Wt = H * 0.8, hw = Wt / 2, b = Math.max(5, H * 0.024), trunkW = Math.max(26, Wt * 0.16), y1 = H - H * 0.075, y0 = H * 0.13;
  const pts = firShape(y0, y1, hw, 4), outline = poly(pts);
  const sR = H * 0.07;
  const topper = [star(0, sR * 1.02, sR, sR * 0.44), rect(-2.2, sR * 1.4, 2.2, y0 + 6)];
  const holly = motifArt('holly2');
  const items = [
    { w: 6, make: (x, y, r, a) => [star(x, y, r, r * 0.45, 5, -Math.PI / 2 + a * 0.5)] },
    { w: 1.6, make: (x, y, r, a) => rotD(artBox(holly, x, y, r * 2.2), a * 0.6, x, y) },
    { w: 2.2, make: (x, y, r) => [circleD(x, y + r * 0.14, r * 0.82), rect(x - r * 0.3, y - r * 0.86, x + r * 0.3, y - r * 0.55)] },
  ];
  const holes = { fn: (m, C) => scatterHoles(m, C, erode(C.raster([outline]), C.W, C.H, b * C.res), { rMin: Math.max(4, H * 0.022), rMax: Math.max(8, H * 0.062), gap: Math.max(3, H * 0.014), items, seed: 21 + Math.round(H) }) };
  const trunk = rect(-trunkW / 2, y1 - 3, trunkW / 2, H);
  return { layers: [{ add: [outline, trunk, ...topper] }, holes], Wt, trunkW, footW: trunkW, ownFoot: true };
}

// a leaping deer facing right, our own drawing in a 100 x 70 box
function leapingDeer() {
  return [
    'M30 34C36 26 52 24 64 28C70 30 74 34 74 40C72 46 64 48 56 47L36 46C29 45 26 40 30 34Z', // body
    poly([[64, 30], [72, 16], [79, 14], [76, 32]]), // neck
    poly([[73, 15], [80, 10], [90, 12], [92, 16], [84, 19], [77, 21]]), // head
    poly([[75, 12], [74, 6], [79, 10]]), // ear
    ...stroke([[76, 10], [74, 3], [70, -2]], 2.6), ...stroke([[75, 5], [80, 1]], 2.4), ...stroke([[78, 11], [80, 4], [84, 0]], 2.6), ...stroke([[80, 5], [86, 4]], 2.4),
    ...stroke([[68, 42], [80, 46], [90, 40]], 4), ...stroke([[64, 44], [74, 52], [84, 50]], 3.6), // front legs folded forward
    ...stroke([[36, 42], [24, 50], [8, 56]], 4.2), ...stroke([[32, 38], [20, 40], [4, 44]], 4), // back legs stretched
    ...stroke([[30, 33], [24, 28]], 3), // tail
  ];
}
// a garland swag from (x0, y0) to (x1, y1) sagging by sag: returns its points
const swag = (x0, y0, x1, y1, sag, n = 30) => bez([x0, y0], [x0 + (x1 - x0) * 0.3, y0 + sag * 1.3], [x0 + (x1 - x0) * 0.7, y1 + sag * 1.3], [x1, y1], n);

// ---- engraved tree: one solid piece; garlands, baubles, a leaping deer, snowflakes and stars are engraved,
// gifts sit at its foot
function engravedTree(o, H) {
  const Wt = H * 0.78, hw = Wt / 2, y1 = H - H * 0.07, y0 = H * 0.1, trunkW = Math.max(24, Wt * 0.14);
  const pts = firShape(y0, y1, hw, 5, { sharp: false }), outline = poly(pts);
  const sR = H * 0.06;
  const add = [outline, star(0, sR * 1.02, sR, sR * 0.44), rect(-2.4, sR * 1.4, 2.4, y0 + 6), rect(-trunkW / 2, y1 - 3, trunkW / 2, H)];
  // gifts at the foot: three boxes, part of the outline
  const gy = H, gifts = [[-hw * 0.39, hw * 0.46, H * 0.11], [hw * 0.03, hw * 0.46, H * 0.14], [hw * 0.41, hw * 0.38, H * 0.095]];
  const eng = [];
  const ln = (pts2, w = 1.1) => eng.push(...stroke(pts2, w));
  for (const [cx, w, h] of gifts) {
    add.push(rect(cx - w / 2, gy - h, cx + w / 2, gy), rect(cx - w / 2 - 1.5, gy - h - 0.2, cx + w / 2 + 1.5, gy - h + h * 0.22));
    add.push(circleD(cx - h * 0.18, gy - h - h * 0.06, h * 0.16), circleD(cx + h * 0.18, gy - h - h * 0.06, h * 0.16)); // bow loops
    ln([[cx, gy - h + h * 0.22], [cx, gy - 1.5]], 1.6); ln([[cx - w / 2 + 1.2, gy - h + h * 0.22], [cx + w / 2 - 1.2, gy - h + h * 0.22]], 1.2);
    ln([[cx - w / 2 + 1.5, gy - h * 0.45], [cx + w / 2 - 1.5, gy - h * 0.45]], 1.2);
    eng.push(circleD(cx - h * 0.18, gy - h - h * 0.06, h * 0.07), circleD(cx + h * 0.18, gy - h - h * 0.06, h * 0.07));
  }
  // engraved star outline inside the top star
  eng.push(...stroke([...starPts(0, sR * 1.02, sR * 0.68, sR * 0.3), starPts(0, sR * 1.02, sR * 0.68, sR * 0.3)[0]], 1.1));
  // garlands with beads, and baubles hanging from them
  const inner = y => halfAt(pts, y) - 4;
  const gar = [[0.3, -1], [0.5, 1], [0.7, -1]];
  for (const [fy, dir] of gar) {
    const ya = y0 + (y1 - y0) * fy, yb = ya + (y1 - y0) * 0.1;
    const xa = dir < 0 ? -inner(ya) : inner(ya), xb = dir < 0 ? inner(yb) : -inner(yb);
    const g = swag(xa, ya, xb, yb, H * 0.035);
    ln(g, 1.6);
    for (let i = 3; i < g.length - 2; i += 4) eng.push(circleD(g[i][0], g[i][1] + 1.6, 1.5));
  }
  const baub = (x, y, r) => { // a ring with a wavy band and a cap
    ln(Array.from({ length: 33 }, (_, i) => [x + r * Math.cos(TAU * i / 32), y + r * Math.sin(TAU * i / 32)]), 1.2);
    ln(Array.from({ length: 13 }, (_, i) => [x - r * 0.78 + r * 1.56 * i / 12, y + Math.sin(i / 12 * TAU * 1.5) * r * 0.16]), 1.0);
    eng.push(rect(x - r * 0.32, y - r * 1.28, x + r * 0.32, y - r * 0.92), circleD(x - r * 0.38, y - r * 0.4, r * 0.16));
    ln([[x, y - r * 1.28], [x, y - r * 1.7]], 0.9); };
  const br = Math.max(4, H * 0.02);
  [[-0.45, 0.44], [0.4, 0.4], [-0.5, 0.86], [0.25, 0.64], [-0.15, 0.25], [0.52, 0.8]].forEach(([fx, fy]) => { const y = y0 + (y1 - y0) * fy; baub(fx * inner(y) * 1.4, y, br * (0.85 + (fy * 7 % 1) * 0.4)); });
  // the leaping deer in the middle
  const dy = y0 + (y1 - y0) * 0.55, dw = inner(dy) * 1.25;
  eng.push(...putArt(leapingDeer(), -dw * 0.05, dy + dw * 0.28, dw, dw * 0.6));
  // snowflakes and stars
  const flake = motifArt('snowflake');
  [[-0.55, 0.58], [0.6, 0.62], [0.1, 0.16], [-0.3, 0.74], [0.42, 0.22], [-0.08, 0.9]].forEach(([fx, fy], i) => {
    const y = y0 + (y1 - y0) * fy, s = H * (i % 2 ? 0.035 : 0.045), x = fx * inner(y);
    if (Math.abs(x) + s * 0.6 < inner(y)) eng.push(...artBox(flake, x, y, s));
  });
  [[0.3, 0.33], [-0.35, 0.37], [-0.1, 0.48], [0.6, 0.92], [0.15, 0.78], [-0.62, 0.95]].forEach(([fx, fy]) => { const y = y0 + (y1 - y0) * fy; eng.push(star(fx * inner(y), y, H * 0.012, H * 0.005)); });
  return { layers: [{ add }], eng, Wt, trunkW: hw * 1.1, footW: hw * 1.1 };
}

// ---- the year in big digits, each filled with a little winter picture and stars, all on one strip
async function yearBlock(o, H, ctx) {
  const yr = (String(o.year || '2027').trim() || '2027').slice(0, 6);
  const glyphs = [];
  if (/^[0-9\s]+$/.test(yr)) for (const ch of yr.replace(/\s+/g, '')) glyphs.push(await shapeText(ctx, ch, o.font));
  else glyphs.push(await shapeText(ctx, yr, o.font));
  const g = Math.max(3.5, H * 0.035), b = Math.max(4, H * 0.03); // fattening of the digits, border
  const stripH = Math.max(10, H * 0.1);
  let dh = H - stripH * 0.55 - 2 * g;
  const gh = Math.max(...glyphs.map(q => q.b.h)), natW = glyphs.reduce((a, q) => a + q.b.w, 0);
  // keep the whole year on the bed: shrink the digits if the row gets too wide
  const gapK = -g * 0.9;
  if (natW * dh / gh + gapK * (glyphs.length - 1) + 3 * g > 370) dh = (370 - 3 * g - gapK * (glyphs.length - 1)) * gh / natW;
  const k = dh / gh, top = H - stripH * 0.55 - dh;
  let x = 0; const digits = [];
  for (const q of glyphs) { digits.push(moveD(q.d, x - q.b.x0 * k, top + dh - (q.b.y0 + q.b.h) * k, k)); x += q.b.w * k + gapK; }
  const W = x - gapK, cx = W / 2;
  const dd = digits.map(ds => moveD(ds, -cx, 0));
  const all = dd.flat();
  const strip = roundRectD(-W / 2 - g * 0.5, H - stripH, W / 2 + g * 0.5, H, Math.min(4, stripH / 3));
  const scenes = ['snowman', 'deer', 'pine', 'xcabin', 'reindeer', 'snowmen'];
  const rMin = Math.max(4.2, dh * 0.03), rMax = Math.max(6, dh * 0.055);
  const fn = (m, C) => {
    // room inside the digits (away from the border and the strip)
    const fat = dilate(C.raster(all), C.W, C.H, g * C.res);
    const region = andNot(erode(fat, C.W, C.H, (b + 1.4) * C.res), C.raster([rect(-W, H - stripH - 1, W, H + 10)]));
    const dist = edt(not(region), C.W, C.H);
    let out = m; const fixed = [];
    dd.forEach((ds, i) => {
      // each digit gets a little picture in its biggest open spot
      const own = C.raster(ds);
      let best = 0, bi = -1; for (let j = 0; j < dist.length; j++) if (own[j] && dist[j] > best) { best = dist[j]; bi = j; }
      if (bi < 0) return;
      const R = Math.sqrt(best) / C.res, px = (bi % C.W) / C.res + C.ox, py = Math.floor(bi / C.W) / C.res + C.oy;
      if (R < 6) return;
      const art = artBox(motifArt(scenes[i % scenes.length]), px, py, R * 1.38, i % 2 === 1);
      out = andNot(out, fillHoles(C.raster(art), C.W, C.H));
      fixed.push([px, py, R * 0.92]);
    });
    return scatterHoles(out, C, region, { rMin, rMax, gap: Math.max(3, rMin), seed: 5, max: 7 * dd.length, fixed, dist, tries: 4000,
      items: [{ w: 1, make: (x2, y2, r, a) => [star(x2, y2, r, r * 0.45, 5, -Math.PI / 2 + a * 0.4)] }] });
  };
  // a line engraved just inside the edge gives the outline-digit look
  const engFn = (m, C) => { const e1 = erode(m, C.W, C.H, (b * 0.45) * C.res), e2 = erode(m, C.W, C.H, (b * 0.45 + 0.9) * C.res); return andNot(e1, e2); };
  return { layers: [{ add: [...all, strip], grow: 0 }, { add: all, grow: g }, { fn }], engFn, Wt: W + g, trunkW: W, footW: W * 0.9, ringY: top - g - 3, res: 5.6 };
}

// ---------------------------------------------------------------- figures
export async function figureParts(opts = {}, ctx = {}) {
  const o = { kind: 'angel3d', H: 180, name: '', t: 3, kerf: 0.1, font: 'lobster', ...opts };
  let H = +o.H || 180;
  const notes = [];
  if (H > 370) { H = 370; notes.push('Height limited to 370 mm so it fits the 400 × 400 mm bed.'); }
  if (H < 90) { H = 90; notes.push('Height raised to 90 mm so the cut details stay strong.'); }
  const t = +o.t || 3, kerf = +o.kerf || 0;
  const name = String(o.name || '').trim();
  if (o.kind === 'angel3d') return angel3d(H, t, kerf, name, o, ctx, notes);
  return santa(H, t, kerf, name, o, ctx, notes, o.kind === 'santaStand');
}

// fit text into a box (x0,y0)-(x1,y1), centred
async function fitText(ctx, s, font, x0, y0, x1, y1) {
  const r = await shapeText(ctx, s, font);
  const k = Math.min((x1 - x0) / r.b.w, (y1 - y0) / r.b.h);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return moveD(r.d, cx - (r.b.x0 + r.b.w / 2) * k, cy - (r.b.y0 + r.b.h / 2) * k, k);
}

async function angel3d(H, t, kerf, name, o, ctx, notes) {
  const k = H / 132; // the drawing runs from the halo top (y = 4.5) to the hem (y = 136), 100 wide
  const S = ds => moveD(ds, 0, 0, k);
  const hemY = 136, hx0 = 25, hx1 = 75, tab = [31, 69];
  const tabD = rect(tab[0], hemY - 1, tab[1], hemY + t / k);
  const wingL = 'M44 44C36 30 22 22 4 24C8 30 5 36 11 40C5 44 8 50 14 52C9 57 13 62 20 63C17 69 23 73 30 72C30 78 37 81 43 78Z';
  const wings = [wingL, ...flipX([wingL], 50)];
  const gown = 'M41 40C46 38 54 38 59 40C64 62 70 100 76 130L75 136L25 136L24 130C30 100 36 62 41 40Z';
  const head = [circleD(50, 24, 10.5), rect(45.5, 32, 54.5, 41)];
  const hair = 'M38 26C36 14 44 9 50 9C58 9 64 14 62 27C64 32 61 36 58 37C60 30 59 22 50 19C42 21 40 30 42 37C39 36 36 32 38 26Z';
  // layer 1: back silhouette with halo
  const halo = [circleD(50, 22, 17.5)];
  const haloHoles = Array.from({ length: 12 }, (_, i) => { const a = -Math.PI / 2 + TAU * i / 12; return circleD(50 + 14.6 * Math.cos(a), 22 + 14.6 * Math.sin(a), 1.25); });
  const L1 = compose([{ add: S([...wings, gown, ...head, ...halo, tabD]) }, { sub: S(haloHoles) }]);
  // layer 2: ornate wings, cut-through feathers
  const feathers = [];
  for (const s of [1, -1]) {
    const rows = [[12, 31, 6, 0.42], [16, 43, 7, 0.5], [22, 55, 6, 0.6], [30, 66, 4, 0.7]];
    for (const [x, y, n, ang] of rows) {
      for (let j = 0; j < n; j++) {
        const px = x + j * 4.2, py = y + j * 1.6 - (j * j) * 0.12;
        if (px > 40) continue;
        const pts = bez([px, py - 3.4], [px + 2.6, py - 1], [px + 1.4, py + 3], [px - 0.6, py + 4.2], 8);
        const d = leafAlong(pts, 2.6);
        feathers.push(s > 0 ? d : flipX([d], 50)[0]);
      }
    }

  }
  const L2 = compose([{ add: S([...wings, gown, rect(40, 36, 60, 46), tabD]) }, { sub: S(feathers) }]);
  // layer 3: gown front with head, hair and folded arms; lace holes cut through
  const sleeves = 'M41 44C36 52 35 62 38 70C42 74 47 74 50 71C53 74 58 74 62 70C65 62 64 52 59 44C56 52 54 60 50 63C46 60 44 52 41 44Z';
  const lace = [];
  for (let r = 0; r < 3; r++) {
    const y = 96 + r * 11, half = 13 + r * 3.5, n = 3 + r;
    for (let j = 0; j < n; j++) {
      const x = 50 - half + (2 * half) * (j + 0.5) / n;
      lace.push(leafAlong(bez([x, y - 4], [x + 2.2, y - 1.5], [x + 1.6, y + 2.5], [x, y + 4], 8), 3.2));
    }
  }
  for (let j = 0; j < 9; j++) lace.push(circleD(30.5 + j * 4.875, 131, 1.2));
  const belt = stroke(bez([40.5, 77], [46, 79], [54, 79], [59.5, 77], 10), 1.2);
  const face = [...stroke(bez([45.5, 26], [46.5, 27.2], [47.5, 27.2], [48.3, 26], 6), 0.9), ...stroke(bez([51.7, 26], [52.5, 27.2], [53.5, 27.2], [54.5, 26], 6), 0.9),
    ...stroke(bez([47.5, 30.5], [49, 31.6], [51, 31.6], [52.5, 30.5], 6), 0.9)];
  // folded arms drawn as cut lines: outer and inner sleeve edges, cuffs and the joined hands
  const arms = [];
  for (const sg of [1, -1]) {
    const m = pts => sg > 0 ? pts : pts.map(([x, y]) => [100 - x, y]);
    arms.push(...stroke(m(bez([42.5, 47], [37, 56], [37, 66], [45, 70.5], 14)), 1.1));
    arms.push(...stroke(m(bez([45, 52], [45, 58], [46.5, 62], [48.2, 64], 10)), 1.1));
    arms.push(...stroke(m(bez([45.5, 67.5], [46.5, 66.2], [47.6, 65.8], [48.6, 66.2], 6)), 1.1));
  }
  arms.push(leafAlong(bez([50, 66], [50.8, 63], [50.6, 60.5], [50, 58], 8), 2.2));
  const collar = stroke(bez([43.5, 42.5], [47, 45.5], [53, 45.5], [56.5, 42.5], 10), 1.1);
  const L3 = compose([{ add: S([...head, hair, gown, sleeves, tabD]) }, { sub: S([...lace, ...belt, ...face, ...arms, ...collar]) }]);
  // base
  const slotW = +(3 * t + 0.3).toFixed(2), slotL = +((tab[1] - tab[0]) * k + 0.4).toFixed(2);
  const bx = (hx1 - hx0) * k / 2 + 22, by = Math.max(3 * t / 2 + 24, 34);
  const baseAdd = [ellipseD(0, 0, bx, by)];
  const baseSub = [rect(-slotL / 2, -slotW / 2 - by * 0.25, slotL / 2, slotW / 2 - by * 0.25)];
  const base = compose([{ add: baseAdd }, { sub: baseSub }], { connect: false });
  const eng = [];
  if (name) {
    const yA = slotW / 2 - by * 0.25 + 5, yB = by * 0.78;
    const txt = await fitText(ctx, name, o.font, -bx * 0.62, yA, bx * 0.62, yB);
    eng.push(...moveD(txt, base.dx, base.dy));
  }
  const parts = [
    { name: 'layer1', label: 'Layer 1: back with halo', w: f(L1.w), h: f(L1.h), cut: [L1.d] },
    { name: 'layer2', label: 'Layer 2: lace wings', w: f(L2.w), h: f(L2.h), cut: [L2.d] },
    { name: 'layer3', label: 'Layer 3: gown and face', w: f(L3.w), h: f(L3.h), cut: [L3.d] },
    { name: 'base', label: 'Oval base', w: f(base.w), h: f(base.h), cut: [base.d], eng },
  ];
  notes.push(`Cut all four parts from ${t} mm wood. The base slot is ${slotW} × ${slotL} mm, for the three stacked tabs.`,
    'Try a contrast: paint layer 1 gold, keep layers 2 and 3 natural or white.');
  const steps = [
    'Cut the four parts and sand the edges.',
    'Glue layer 2 (lace wings) onto layer 1 (back), lining up the bottom edges and tabs.',
    'Glue layer 3 (gown and face) on top, again with the bottom edges and tabs level.',
    'Once the glue is dry, slide the joined tabs into the slot in the base' + (name ? ', with the name facing front.' : '.'),
  ];
  return { parts, notes, steps, sizeText: `${Math.round(L1.w)} × ${Math.round(L1.h)} mm angel` };
}

// Santa in a 100 x 150 box, boots on y = 146
function santaDrawing() {
  const add = [
    // hat with the floppy tip and pompom
    'M31 38C32 22 46 8 64 8C73 8 80 11 84 16L79 20C73 17 66 18 62 24C67 28 70 33 70 38Z', circleD(85, 19, 7),
    roundRectD(25, 32, 75, 45, 6.5),
    ellipseD(50, 53, 15.5, 11.5), // face
    'M33 52C27 64 30 81 40 89C44 93 47 97 50 97C53 97 56 93 60 89C70 81 73 64 67 52C64 60 58 64 50 64C42 64 36 60 33 52Z', // beard
    'M28 72C34 68 40 67 50 67C60 67 66 68 72 72C76 84 78 104 79 122L21 122C22 104 24 84 28 72Z', // coat
    ...stroke(bez([29, 74], [21, 82], [17, 92], [16, 102], 12), 12, 10), circleD(15, 106, 7.5),
    ...stroke(bez([71, 74], [79, 82], [83, 92], [84, 102], 12), 12, 10), circleD(85, 106, 7.5),
    roundRectD(21.5, 99, 78.5, 110, 1.5), // belt
    rect(32, 120, 48, 137), rect(52, 120, 68, 137), roundRectD(26, 132, 49, 147, 5), roundRectD(51, 132, 74, 147, 5), // legs and boots
  ];
  const sl = (pts, w = 1.15) => stroke(pts, w);
  const sub = [
    circleD(44, 51, 1.9), circleD(56, 51, 1.9), // eyes
    ...sl(bez([30, 45.5], [40, 47], [60, 47], [70, 45.5], 14)), // brim / face line
    ...sl(bez([33, 33], [43, 31], [57, 31], [67, 33], 14)), // brim top line
    ...sl(bez([46, 57.5], [47.5, 59.5], [52.5, 59.5], [54, 57.5], 8)), // nose
    ...sl(bez([50, 61], [45, 66], [38, 63], [36, 58], 10)), ...sl(bez([50, 61], [55, 66], [62, 63], [64, 58], 10)), // moustache
    ...sl(bez([45.5, 71], [48, 73.5], [52, 73.5], [54.5, 71], 8)), // mouth
    ...sl([[24.5, 99.2], [43, 99.2]]), ...sl([[57, 99.2], [75.5, 99.2]]), ...sl([[24.5, 110], [43, 110]]), ...sl([[57, 110], [75.5, 110]]), // belt edges
    rect(46.8, 101.8, 53.2, 107.2), // buckle hole
    ...sl([[50, 113], [50, 118]]), ...sl([[50, 92], [50, 97]]),
    ...sl(bez([24, 115.5], [40, 117], [60, 117], [76, 115.5], 12)), // hem fur
    ...sl(bez([10.5, 99], [14, 97.5], [18, 97.5], [21.5, 99], 8)), ...sl(bez([78.5, 99], [82, 97.5], [86, 97.5], [89.5, 99], 8)), // cuffs
    ...sl([[30, 134.5], [47, 134.5]]), ...sl([[53, 134.5], [70, 134.5]]), // boot tops
    ...sl(bez([35.5, 66], [36, 78], [42, 88], [49, 93.5], 14)), ...sl(bez([64.5, 66], [64, 78], [58, 88], [51, 93.5], 14)), // beard edge
    ...sl(bez([30.5, 79], [28, 86], [25.5, 92], [24.5, 97], 10)), ...sl(bez([69.5, 79], [72, 86], [74.5, 92], [75.5, 97], 10)), // arms against the coat
  ];
  return { add, sub };
}

async function santa(H, t, kerf, name, o, ctx, notes, onStand) {
  const k = H / 139, S = ds => moveD(ds, 0, 0, k); // hat tip y = 8 to boot soles y = 147
  const dr = santaDrawing();
  const add = [...dr.add], sub = [...dr.sub];
  let eng = [];
  if (name) {
    // the name replaces the buckle across the belt
    sub.splice(sub.findIndex(d => d === rect(46.8, 101.8, 53.2, 107.2)), 1);
  }
  if (!onStand) sub.push(circleD(85, 19, 2.6)); // hanging hole in the pompom
  const slotW = +(t + 2 * kerf).toFixed(2);
  let tabW = 0;
  if (onStand) {
    add.push(roundRectD(22, 143, 78, 150, 2)); // ground bar joining the boots
    tabW = 40;
    add.push(rect(30, 149, 70, 150 + t / k));
  }
  const body = compose([{ add: S(add) }, { sub: S(sub) }]);
  if (name) {
    const txt = await fitText(ctx, name, o.font, 27 * k, 100.8 * k, 73 * k, 108.4 * k);
    eng = moveD(txt, body.dx, body.dy);
  }
  const parts = [{ name: 'santa', label: 'Santa', w: f(body.w), h: f(body.h), cut: [body.d], eng }];
  const steps = ['Cut Santa' + (onStand ? ' and the base' : '') + ', then sand the edges.'];
  if (onStand) {
    const L = 70 * k + 20, D = Math.max(50, 30 * k), tw = (70 - 30) * k + 0.2;
    const b = compose([{ add: [roundRectD(-L / 2, -D / 2, L / 2, D / 2, 10)] }, { sub: [rect(-tw / 2, -slotW / 2, tw / 2, slotW / 2)] }], { connect: false });
    parts.push({ name: 'base', label: 'Santa base', w: f(b.w), h: f(b.h), cut: [b.d] });
    notes.push(`The base has a ${slotW} × ${f(tw)} mm slot for the tab under Santa's boots.`);
    steps.push('Push the tab under the boots into the slot in the base; add a drop of glue if it is loose.');
  } else {
    steps.push('Thread a ribbon through the hole in the pompom to hang Santa, or lean him on a shelf.');
  }
  notes.push(`Cut from ${t} mm wood. The thin lines are cut right through and give the details: paint the coat red and the beard white for a classic look.`);
  if (name) notes.push('The name is engraved across the belt.');
  steps.push('Optional: paint the hat, coat and boots, leaving the fur trim and beard white.');
  return { parts, notes, steps, sizeText: `${Math.round(body.w)} × ${Math.round(body.h)} mm Santa` };
}

// ---------------------------------------------------------------- motifs for the shape library (100 x 100 box)
const motifCache = new Map();
// d is worked out the first time it is read, so loading this file stays fast
function motif(label, fn) {
  const m = { label, group: 'christmas2' };
  Object.defineProperty(m, 'd', { enumerable: true, get() {
    if (!motifCache.has(fn)) {
      const { add, sub } = fn();
      const c = compose([{ add }, { sub: sub || [] }], { pad: 1, res: 7, bridge: 2, minIsland: 0.6 });
      const k = 100 / Math.max(c.w, c.h);
      motifCache.set(fn, moveD([c.d], (100 - c.w * k) / 2, (100 - c.h * k) / 2, k));
    }
    return motifCache.get(fn);
  } });
  return m;
}
function swirlMotif() {
  const add = [star(50, 9, 8, 3.5), ...stroke([[50, 15], [50, 96]], 3, 4.5, false), rect(40, 92, 60, 97)];
  for (let i = 0; i < 4; i++) {
    const y = 26 + i * 17, hw = 9 + i * 9, rc = hw * 0.25, Lb = hw - rc;
    for (const s of [1, -1]) {
      const P = [50 + s * Lb, y - rc * 0.5];
      const arc = bez([50, y + rc * 0.9], [50 + s * Lb * 0.25, y], [50 + s * Lb * 0.7, P[1] - rc * 0.15], P, 14);
      const sp = spiral(50 + s * Lb, P[1] + rc, rc, rc * 0.3, -Math.PI / 2, 1.1, s, 30);
      add.push(...stroke([...arc, ...sp.slice(1)], 2.6, 1.8), circleD(sp[sp.length - 1][0], sp[sp.length - 1][1], 2));
      const mid = arc[Math.floor(arc.length * 0.55)];
      add.push(star(mid[0], mid[1] - 3, 3.6, 1.6));
    }
  }
  return { add };
}
export const XTREE_MOTIFS = {
  xSwirlTree: motif('Swirl tree', swirlMotif),
  xAngel: motif('Angel with wings', FIG.angel),
  xSanta: motif('Santa', santaDrawing),
  xCamelRider: motif('Camel with rider', FIG.camel),
  xWiseMen: motif('Three wise men', () => ({ add: [...place(FIG.wiseman().add, -6, 0, 1), ...place(FIG.wiseman().add, 34, 0, 1), ...place(FIG.wiseman().add, 74, 0, 1), rect(14, 98, 144, 101)] })),
  xPalm: motif('Palm tree', FIG.palm),
  xBethlehemTown: motif('Bethlehem town', () => { const t = FIG.town(); return { add: [...t.add, bethStar(70, 14, 12)], sub: t.sub }; }),
  xNativity: motif('Nativity stable', () => ({ add: [...FIG.nativity().add, bethStar(50, -6, 9)] })),
  xBethStar: motif('Star of Bethlehem (long rays)', () => ({ add: [bethStar(50, 45, 40)] })),
  xMary: motif('Mary kneeling', FIG.mary),
  xJoseph: motif('Joseph with staff', FIG.joseph),
  xManger: motif('Baby in the manger', FIG.manger),
};
export const XTREE_GROUP = { christmas2: 'Christmas figures' };
void count;
