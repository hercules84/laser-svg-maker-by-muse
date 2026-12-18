// Flexible ("living hinge") boxes: a shaped bottom, a wall strip with a hinge cut into it
// so it bends around the shape, a lid and a lid lip. Own drawings and code.
// Units mm, y points down. Shapes are rounded (convex >= 8 mm, concave >= 5 mm) so a 3 mm strip can follow them.
import { parsePath, flatten, rasterize } from './geom.js';

export const FLEX_SHAPES = {
  round: 'Round', oval: 'Oval', heart: 'Heart', star: 'Star (soft points)', penta: 'Pentagon', hex: 'Hexagon',
  tri: 'Triangle', square: 'Rounded square', tree: 'Christmas tree', stocking: 'Stocking', mitten: 'Mitten',
  snowman: 'Snowman', santa: 'Santa head (face with hat)', cookie: 'Gingerbread cookie', bauble: 'Bauble',
  cloud: 'Cloud', house: 'House',
};

const R_CONVEX = 8, R_CONCAVE = 5;

// ---------- small geometry helpers ----------
const circ = (cx, cy, r, n = 96) => Array.from({ length: n }, (_, i) => { const a = 2 * Math.PI * i / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
const ell = (cx, cy, rx, ry, rot = 0, n = 96) => Array.from({ length: n }, (_, i) => {
  const a = 2 * Math.PI * i / n, x = rx * Math.cos(a), y = ry * Math.sin(a), c = Math.cos(rot), s = Math.sin(rot);
  return [cx + x * c - y * s, cy + x * s + y * c];
});
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const reg = (n, cx, cy, r, start = -Math.PI / 2) => Array.from({ length: n }, (_, i) => { const a = start + 2 * Math.PI * i / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
const starPts = (n, cx, cy, R, r) => Array.from({ length: 2 * n }, (_, i) => { const a = -Math.PI / 2 + Math.PI * i / n, q = i % 2 ? r : R; return [cx + q * Math.cos(a), cy + q * Math.sin(a)]; });

export function polyArea(p) { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[i], s = p[(i + 1) % p.length]; a += q[0] * s[1] - s[0] * q[1]; } return a / 2; }
export function polyLength(p) { let L = 0; for (let i = 0; i < p.length; i++) { const q = p[i], s = p[(i + 1) % p.length]; L += Math.hypot(s[0] - q[0], s[1] - q[1]); } return L; }
function bbox(p) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of p) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; } return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 }; }
export function pointIn(p, x, y) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const fx = v => +v.toFixed(2);
export function ptsToD(p) { return 'M' + p.map(([x, y]) => `${fx(x)} ${fx(y)}`).join('L') + 'Z'; }

// Resample a closed ring to about `step` mm between points.
function resample(p, step = 1) {
  const L = polyLength(p), n = Math.max(24, Math.round(L / step)), d = L / n, out = [];
  let i = 0, segStart = 0;
  for (let k = 0; k < n; k++) {
    const target = k * d;
    while (i < p.length) {
      const a = p[i], b = p[(i + 1) % p.length], sl = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (segStart + sl >= target) { const t = sl > 0 ? (target - segStart) / sl : 0; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); break; }
      segStart += sl; i++;
    }
  }
  return out;
}

// ---------- raster rounding: open (round convex corners) then close (round concave corners) ----------
function edt1d(f, n, d, v, z) {
  let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s;
    for (;;) { const p = v[k]; s = ((f[q] + q * q) - (f[p] + p * p)) / (2 * q - 2 * p); if (s <= z[k] && k > 0) k--; else break; }
    if (s <= z[k]) { k = 0; v[0] = q; z[0] = -Infinity; z[1] = Infinity; continue; }
    k++; v[k] = q; z[k] = s; z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const p = v[k]; d[q] = (q - p) * (q - p) + f[p]; }
}
// Euclidean distance (px) from every pixel centre to the nearest pixel where mask is true.
function edt(mask, W, H) {
  const INF = 1e20, g = new Float64Array(W * H), N = Math.max(W, H);
  const f = new Float64Array(N), d = new Float64Array(N), v = new Int32Array(N), z = new Float64Array(N + 1);
  for (let i = 0; i < W * H; i++) g[i] = mask[i] ? 0 : INF;
  for (let x = 0; x < W; x++) { for (let y = 0; y < H; y++) f[y] = g[y * W + x]; edt1d(f, H, d, v, z); for (let y = 0; y < H; y++) g[y * W + x] = d[y]; }
  for (let y = 0; y < H; y++) { for (let x = 0; x < W; x++) f[x] = g[y * W + x]; edt1d(f, W, d, v, z); for (let x = 0; x < W; x++) g[y * W + x] = Math.sqrt(d[x]); }
  return g;
}

// Marching squares on a field sampled at pixel centres; inside where f > 0. Returns rings in px.
function contours(f, W, H) {
  const pt = new Map();
  const cross = (key, i0, j0, i1, j1) => {
    let p = pt.get(key); if (p) return p;
    const a = f[j0 * W + i0], b = f[j1 * W + i1], t = a / (a - b);
    p = [i0 + (i1 - i0) * t + 0.5, j0 + (j1 - j0) * t + 0.5]; pt.set(key, p); return p;
  };
  const next = new Map();
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) {
    const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
    const ins = c.map(([x, y]) => f[y * W + x] > 0);
    const n = ins.filter(Boolean).length; if (n === 0 || n === 4) continue;
    const ek = [`h${i},${j}`, `v${i + 1},${j}`, `h${i},${j + 1}`, `v${i},${j}`];
    const ev = []; // crossings going clockwise: {k, type}
    for (let k = 0; k < 4; k++) { const a = ins[k], b = ins[(k + 1) % 4]; if (a !== b) ev.push({ k, type: a ? 'out' : 'in' }); }
    for (const e of ev) cross(ek[e.k], ...c[e.k], ...c[(e.k + 1) % 4]);
    const segs = [];
    if (ev.length === 2) {
      const o = ev.find(e => e.type === 'out'), n2 = ev.find(e => e.type === 'in');
      segs.push([o.k, n2.k]);
    } else { // saddle
      const centre = c.reduce((s, [x, y]) => s + f[y * W + x], 0) / 4 > 0;
      // arcs: with centre inside, separate the outside arcs; else separate the inside arcs.
      for (let s = 0; s < 4; s++) {
        const e = ev[s], nx = ev[(s + 1) % 4];
        if (centre && e.type === 'out' && nx.type === 'in') segs.push([e.k, nx.k]);
        if (!centre && e.type === 'in' && nx.type === 'out') segs.push([nx.k, e.k]);
      }
    }
    for (const [a, b] of segs) next.set(ek[a], ek[b]);
  }
  const rings = [], seen = new Set();
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const ring = []; let k = start, guard = 0;
    while (k && !seen.has(k) && guard++ < 1e7) { seen.add(k); ring.push(pt.get(k)); k = next.get(k); }
    if (ring.length > 3) rings.push(ring);
  }
  return rings;
}

// groups: array of ring-arrays (mm); each group is filled non-zero on its own, all groups united.
// Returns the outer outline (largest ring, mm) after rounding.
function roundedOutline(groups, rConvex, rConcave) {
  const all = groups.flat(), b = bbox(all.flat());
  const m = Math.max(rConvex, rConcave) + 3;
  const res = Math.max(2, Math.min(8, Math.sqrt(3.5e6 / ((b.w + 2 * m) * (b.h + 2 * m)))));
  const W = Math.ceil((b.w + 2 * m) * res), H = Math.ceil((b.h + 2 * m) * res), ox = b.x0 - m, oy = b.y0 - m;
  const cov = new Float32Array(W * H);
  for (const g of groups) rasterize(g.map(r => r.map(([x, y]) => [(x - ox) * res, (y - oy) * res])), W, H, 3, cov);
  let inside = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) inside[i] = cov[i] >= 0.5 ? 1 : 0;
  const not = a => { const o = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] ? 0 : 1; return o; };
  const rv = rConvex * res, rc = rConcave * res;
  if (rv > 0) { // opening
    const dOut = edt(not(inside), W, H), er = new Uint8Array(W * H); let any = 0;
    for (let i = 0; i < W * H; i++) if (dOut[i] - 0.5 >= rv) { er[i] = 1; any = 1; }
    if (any) { const dE = edt(er, W, H); for (let i = 0; i < W * H; i++) inside[i] = dE[i] - 0.5 <= rv ? 1 : 0; }
  }
  let field;
  if (rc > 0) { // closing: dilate, then the erosion distance field is the final contour field
    const dO = edt(inside, W, H), dil = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) dil[i] = dO[i] - 0.5 <= rc ? 1 : 0;
    const dN = edt(not(dil), W, H); field = new Float64Array(W * H);
    for (let i = 0; i < W * H; i++) field[i] = dN[i] - 0.5 - rc;
  } else {
    const dN = edt(not(inside), W, H), dI = edt(inside, W, H); field = new Float64Array(W * H);
    for (let i = 0; i < W * H; i++) field[i] = inside[i] ? dN[i] - 0.5 : 0.5 - dI[i];
  }
  // keep the border outside
  for (let x = 0; x < W; x++) { field[x] = -1; field[(H - 1) * W + x] = -1; }
  for (let y = 0; y < H; y++) { field[y * W] = -1; field[y * W + W - 1] = -1; }
  const rings = contours(field, W, H);
  if (!rings.length) return null;
  let best = rings[0]; for (const r of rings) if (Math.abs(polyArea(r)) > Math.abs(polyArea(best))) best = r;
  return best.map(([x, y]) => [x / res + ox, y / res + oy]);
}

// Make a ring positive-area (shoelace), start at its top-most point, sit at 0,0.
function normalise(p) {
  if (polyArea(p) < 0) p = p.slice().reverse();
  const b = bbox(p); p = p.map(([x, y]) => [x - b.x0, y - b.y0]);
  let s = 0; for (let i = 1; i < p.length; i++) if (p[i][1] < p[s][1] - 1e-9 || (Math.abs(p[i][1] - p[s][1]) < 1e-9 && p[i][0] < p[s][0])) s = i;
  return [...p.slice(s), ...p.slice(0, s)];
}

// ---------- shapes (design units, 100 wide) ----------
function heartPts() {
  return Array.from({ length: 180 }, (_, i) => {
    const t = 2 * Math.PI * i / 180;
    return [16 * Math.sin(t) ** 3, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))];
  });
}
function shapeGroups(kind) {
  const G = rs => rs.map(r => [r]); // each ring its own group (union)
  switch (kind) {
    case 'round': return G([circ(50, 50, 50)]);
    case 'oval': return G([ell(50, 34, 50, 34)]);
    case 'heart': return G([heartPts()]);
    case 'star': return G([starPts(5, 50, 50, 50, 26)]);
    case 'penta': return G([reg(5, 50, 50, 50)]);
    case 'hex': return G([reg(6, 50, 50, 50, 0)]);
    case 'tri': return G([reg(3, 50, 50, 50)]);
    case 'square': return G([rect(0, 0, 100, 100)]);
    case 'tree': return G([
      [[50, 0], [80, 34], [20, 34]], [[50, 18], [88, 62], [12, 62]], [[50, 42], [100, 92], [0, 92]], rect(40, 86, 60, 112),
    ]);
    case 'stocking': return G([rect(16, 0, 66, 20), rect(22, 14, 60, 78), ell(62, 82, 36, 20), circ(41, 80, 21)]);
    case 'mitten': return G([ell(54, 56, 32, 40), ell(20, 56, 12, 20, -0.45), rect(28, 84, 80, 112)]);
    case 'snowman': return G([circ(50, 96, 32), circ(50, 52, 23), circ(50, 20, 17)]);
    case 'santa': return G([
      circ(50, 66, 32), ell(50, 82, 32, 28), rect(8, 34, 92, 52),
      [[16, 40], [84, 40], [78, 18], [86, 6], [60, 2], [28, 18]], circ(90, 10, 10),
    ]);
    case 'cookie': return G([
      circ(50, 18, 18), rect(30, 32, 70, 80), ell(50, 47, 46, 11),
      [[30, 70], [49, 70], [44, 104], [20, 104]], [[51, 70], [70, 70], [80, 104], [56, 104]],
    ]);
    case 'bauble': return G([circ(50, 60, 44), rect(36, 4, 64, 22)]);
    case 'cloud': return G([circ(24, 60, 22), circ(50, 42, 28), circ(78, 56, 22), rect(24, 52, 78, 82)]);
    case 'house': return G([[[0, 42], [50, 0], [100, 42], [100, 100], [0, 100]], rect(68, 6, 86, 40)]);
    default: return null;
  }
}

// Closed outline for a flex box shape, W mm wide (x 0..W, y 0..Hs). Hs: optional height (stretches y).
export function flexShape(kind, W = 100, Hs) {
  const groups = shapeGroups(kind) || shapeGroups('round');
  const b = bbox(groups.flat().flat()), k = W / b.w, ky = Hs ? Hs / b.h : k;
  const mm = groups.map(g => g.map(r => r.map(([x, y]) => [(x - b.x0) * k, (y - b.y0) * ky])));
  let p = roundedOutline(mm, R_CONVEX, R_CONCAVE);
  if (!p) p = circ(W / 2, W / 2, W / 2);
  // opening trims points: stretch back so the outline is exactly W (and Hs) again (only ever grows radii)
  const pb = bbox(p), sx = W / pb.w, sy = Hs ? Hs / pb.h : sx;
  p = p.map(([x, y]) => [(x - pb.x0) * sx, (y - pb.y0) * sy]);
  return normalise(resample(p, 1));
}

// Outer outline of glyph or shape paths (mm), rounded so a hinge strip can follow it.
export function outlineFromDs(ds, smoothMM = 6) {
  const groups = ds.map(d => flatten(parsePath(d), 0.05)).filter(g => g.length);
  if (!groups.length) return null;
  const p = roundedOutline(groups, smoothMM, smoothMM);
  if (!p) return null;
  return normalise(resample(p, 1));
}

// ---------- offset ----------
function segX(a, b, c, d) {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-12) return null;
  const qp = [c[0] - a[0], c[1] - a[1]], t = (qp[0] * s[1] - qp[1] * s[0]) / den, u = (qp[0] * r[1] - qp[1] * r[0]) / den;
  return t > 1e-9 && t < 1 - 1e-9 && u > 1e-9 && u < 1 - 1e-9 ? [a[0] + t * r[0], a[1] + t * r[1]] : null;
}
// Remove small self-intersection loops (keeps the bigger side each time).
function untangle(p) {
  for (let pass = 0; pass < 50; pass++) {
    const n = p.length; let hit = null;
    // grid of segment boxes for speed
    const cell = 4, grid = new Map(), key = (x, y) => `${Math.floor(x / cell)},${Math.floor(y / cell)}`;
    for (let i = 0; i < n; i++) {
      const a = p[i], b = p[(i + 1) % n];
      for (let gx = Math.floor(Math.min(a[0], b[0]) / cell); gx <= Math.floor(Math.max(a[0], b[0]) / cell); gx++)
        for (let gy = Math.floor(Math.min(a[1], b[1]) / cell); gy <= Math.floor(Math.max(a[1], b[1]) / cell); gy++) {
          const k = `${gx},${gy}`; (grid.get(k) || grid.set(k, []).get(k)).push(i);
        }
    }
    void key;
    outer: for (const list of grid.values()) {
      for (let x = 0; x < list.length; x++) for (let y = x + 1; y < list.length; y++) {
        const i = Math.min(list[x], list[y]), j = Math.max(list[x], list[y]);
        if (j - i < 2 || (i === 0 && j === n - 1)) continue;
        const q = segX(p[i], p[(i + 1) % n], p[j], p[(j + 1) % n]);
        if (q) { hit = [i, j, q]; break outer; }
      }
    }
    if (!hit) return p;
    const [i, j, q] = hit;
    const inner = [q, ...p.slice(i + 1, j + 1)], outerR = [q, ...p.slice(j + 1), ...p.slice(0, i + 1)];
    p = Math.abs(polyArea(inner)) > Math.abs(polyArea(outerR)) ? inner : outerR;
  }
  return p;
}
// Offset a smooth closed ring by d mm (positive = outward).
export function offsetPts(p, d) {
  if (!d) return p.slice();
  const s = polyArea(p) > 0 ? 1 : -1, n = p.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n];
    let n1 = [b[1] - a[1], -(b[0] - a[0])], n2 = [c[1] - b[1], -(c[0] - b[0])];
    const l1 = Math.hypot(...n1) || 1, l2 = Math.hypot(...n2) || 1; n1 = [n1[0] / l1, n1[1] / l1]; n2 = [n2[0] / l2, n2[1] / l2];
    let m = [n1[0] + n2[0], n1[1] + n2[1]]; const lm = Math.hypot(...m) || 1; m = [m[0] / lm, m[1] / lm];
    const cos = Math.max(0.35, m[0] * n1[0] + m[1] * n1[1]); // miter, capped
    out.push([b[0] + s * d * m[0] / cos, b[1] + s * d * m[1] / cos]);
  }
  return untangle(out);
}

// ---------- box ----------
function partFromPts(name, label, pts, extra = {}) {
  const b = bbox(pts), q = pts.map(([x, y]) => [x - b.x0, y - b.y0]);
  return { name, label, w: fx(b.w), h: fx(b.h), cut: [ptsToD(q)], eng: [], score: [], _pts: q, ...extra };
}
// Largest axis-aligned rectangle (about) inside a ring, with a margin.
function artRectIn(p, margin = 4) {
  const b = bbox(p), inner = offsetPts(p, -margin);
  // inside lookup on a 2 px/mm grid (coverage 1 = fully inside)
  const r = 2, GW = Math.ceil(b.w * r) + 2, GH = Math.ceil(b.h * r) + 2;
  const cov = rasterize([inner.map(([x, y]) => [(x - b.x0) * r, (y - b.y0) * r])], GW, GH, 2);
  const inside = (x, y) => { const i = Math.floor((x - b.x0) * r), j = Math.floor((y - b.y0) * r); return i >= 0 && j >= 0 && i < GW && j < GH && cov[j * GW + i] > 0.99; };
  const ok = (x0, y0, x1, y1) => {
    const nx = Math.max(3, Math.ceil((x1 - x0) * r)), ny = Math.max(3, Math.ceil((y1 - y0) * r));
    for (let i = 0; i <= nx; i++) if (!inside(x0 + (x1 - x0) * i / nx, y0) || !inside(x0 + (x1 - x0) * i / nx, y1)) return false;
    for (let j = 0; j <= ny; j++) if (!inside(x0, y0 + (y1 - y0) * j / ny) || !inside(x1, y0 + (y1 - y0) * j / ny)) return false;
    return inside((x0 + x1) / 2, (y0 + y1) / 2);
  };
  // candidate centres: a grid over the box
  let best = null;
  for (let gi = 1; gi < 8; gi++) for (let gj = 1; gj < 8; gj++) {
    const cx = b.x0 + b.w * gi / 8, cy = b.y0 + b.h * gj / 8;
    if (!inside(cx, cy)) continue;
    for (const asp of [0.5, 0.7, 1, 1.4, 2, 2.8]) {
      let lo = 0, hi = Math.max(b.w, b.h);
      for (let it = 0; it < 18; it++) { const m = (lo + hi) / 2, hw = m * Math.sqrt(asp) / 2, hh = m / Math.sqrt(asp) / 2; if (ok(cx - hw, cy - hh, cx + hw, cy + hh)) lo = m; else hi = m; }
      const hw = lo * Math.sqrt(asp) / 2, hh = lo / Math.sqrt(asp) / 2, area = 4 * hw * hh;
      if (!best || area > best.area) best = { area, x0: cx - hw, y0: cy - hh, x1: cx + hw, y1: cy + hh };
    }
  }
  if (!best) return { x0: b.x0 + b.w * 0.3, y0: b.y0 + b.h * 0.3, x1: b.x1 - b.w * 0.3, y1: b.y1 - b.h * 0.3 };
  return { x0: fx(best.x0), y0: fx(best.y0), x1: fx(best.x1), y1: fx(best.y1) };
}

// Where to put the seam: the straightest 20 mm stretch of the wall line.
function seamStart(p) {
  const n = p.length, turn = p.map((b, i) => {
    const a = p[(i - 1 + n) % n], c = p[(i + 1) % n];
    const a1 = Math.atan2(b[1] - a[1], b[0] - a[0]), a2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
    let d = a2 - a1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return Math.abs(d);
  });
  const win = Math.max(3, Math.round(20 / (polyLength(p) / n)));
  let best = 0, bestS = Infinity;
  for (let i = 0; i < n; i++) { let s = 0; for (let k = -win; k <= win; k++) s += turn[(i + k + n) % n]; if (s < bestS) { bestS = s; best = i; } }
  return best;
}

// The hinge: open vertical cut lines over the strip, staggered by half a period in alternate columns.
function hingeLines(len, H, pitch, hingeRatio, solid = 4) {
  const n = Math.max(2, Math.round(H / 25)), P = H / n, gap = 3;
  const cutLen = hingeRatio ? Math.max(2, Math.min(P - 1.5, P * hingeRatio)) : Math.max(2, P - gap);
  const g = P - cutLen, out = [];
  const x0 = solid, x1 = len - solid, cols = Math.max(0, Math.floor((x1 - x0) / pitch)), xs = x0 + ((x1 - x0) - cols * pitch) / 2;
  for (let c = 0; c <= cols; c++) {
    const x = fx(xs + c * pitch);
    if (c % 2 === 0) for (let k = 0; k < n; k++) out.push(`M${x} ${fx(k * P + g / 2)}L${x} ${fx((k + 1) * P - g / 2)}`);
    else for (let k = 0; k <= n; k++) {
      const a = Math.max(-0.4, k * P - P / 2 + g / 2), b = Math.min(H + 0.4, k * P + P / 2 - g / 2);
      if (b - a > 1) out.push(`M${x} ${fx(a)}L${x} ${fx(b)}`);
    }
  }
  return { lines: out, cols: cols + 1, cutLen, gap: g, n };
}

export function flexBox({ pts, H = 60, t = 3, kerf = 0.1, clearance = 0.3, lid = true, pitch = 2, maxStrip = 380, hingeRatio } = {}) {
  if (!pts?.length) pts = flexShape('round', 100);
  pts = normalise(pts);
  const k2 = kerf / 2, parts = [], notes = [], steps = [];
  // bottom (strip wraps round its edge)
  const bottom = partFromPts('bottom', 'Bottom', offsetPts(pts, k2));
  parts.push(bottom);
  // strips
  const mid = offsetPts(pts, t / 2), L = polyLength(mid);
  const nStrips = Math.max(1, Math.ceil(L / maxStrip)), len = L / nStrips;
  const hinge = hingeLines(len, H, pitch, hingeRatio);
  for (let s = 0; s < nStrips; s++) {
    const outerRect = `M${fx(-k2)} ${fx(-k2)}L${fx(len + k2)} ${fx(-k2)}L${fx(len + k2)} ${fx(H + k2)}L${fx(-k2)} ${fx(H + k2)}Z`;
    parts.push({ name: `wall-${s + 1}`, label: nStrips > 1 ? `Wall strip ${s + 1} of ${nStrips}` : 'Wall strip', w: fx(len), h: fx(H), cut: [outerRect, ...hinge.lines], eng: [], score: [] });
  }
  // seam patches
  const ph = Math.max(6, H - 2 * t - 1);
  for (let s = 0; s < nStrips; s++) parts.push({ name: `patch-${s + 1}`, label: nStrips > 1 ? `Joint patch ${s + 1}` : 'Joint patch', w: 20, h: fx(ph), cut: [`M${-k2} ${-k2}L${fx(20 + k2)} ${-k2}L${fx(20 + k2)} ${fx(ph + k2)}L${-k2} ${fx(ph + k2)}Z`], eng: [], score: [] });
  // lid and lip
  let outerW, outerD;
  if (lid) {
    const lidPts = offsetPts(pts, t + clearance + k2), lp = partFromPts('lid', 'Lid (engraved side up)', lidPts);
    lp.artRect = artRectIn(lp._pts, 4);
    parts.push(lp);
    parts.push(partFromPts('lid-lip', 'Lid lip (glue under the lid)', offsetPts(pts, -clearance + k2)));
    outerW = lp.w; outerD = lp.h;
  } else { const ob = bbox(offsetPts(pts, t)); outerW = fx(ob.w); outerD = fx(ob.h); }
  bottom.artRect = artRectIn(bottom._pts, 4);
  for (const p of parts) delete p._pts;
  const outer = [outerW, outerD, fx(H + (lid ? t : 0))];

  // where the seam goes (for the steps): straightest stretch of the wall line
  const seamIdx = seamStart(mid), sb = bbox(mid), sp = mid[seamIdx];
  const side = sp[1] > sb.y0 + sb.h * 0.66 ? 'the front' : sp[1] < sb.y0 + sb.h * 0.33 ? 'the back' : sp[0] < sb.x0 + sb.w / 2 ? 'the left side' : 'the right side';

  notes.push('Cut a test strip first: the hinge should bend around a mug without cracking. If it cracks, use thinner plywood or a bigger pitch.');
  notes.push(`The wall is ${fx(L)} mm long${nStrips > 1 ? `, cut as ${nStrips} strips of ${fx(len)} mm` : ''}. Bend it with the grain running up and down, so the hinge lines go along the grain.`);
  if (nStrips > 1) notes.push(`The wall is longer than ${maxStrip} mm, so it comes in ${nStrips} strips. Glue a joint patch behind each seam.`);
  notes.push('Warm, slightly damp wood bends more easily. Plywood made for laser bending (birch or poplar) works best.');

  steps.push('Engrave the lid first, then cut all the pieces.');
  steps.push(`Lay the bottom flat. Start the wall strip at ${side} of the shape, where the outline is straightest.`);
  steps.push('Wrap the strip around the edge of the bottom with the hinge cuts on the inside, gluing as you go. Hold it with tape or rubber bands while the glue dries.');
  steps.push(nStrips > 1 ? 'Where two strips meet, butt the ends together and glue a joint patch inside, across the seam.' : 'Where the two ends of the strip meet, butt them together and glue the joint patch inside, across the seam.');
  if (lid) steps.push('Glue the lid lip in the middle of the underside of the lid. The lip drops inside the wall and holds the lid in place.');
  steps.push('Sand the top edge of the wall lightly so the lid sits flat.');

  return { parts, outer, perimeter: fx(L), stripLength: fx(len), strips: nStrips, hinge: { pitch, columns: hinge.cols, cutsPerColumn: hinge.n, cutLength: fx(hinge.cutLen), gap: fx(hinge.gap) }, notes, steps };
}
