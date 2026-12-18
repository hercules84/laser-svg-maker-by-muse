// Serving tray: a base with an engraved picture (leaves, flowers, a mandala, a border or plain) and words,
// four walls with a cut-out lace pattern (fretwork), finger joints at every corner and into the base,
// and a hand slot in each short wall (on a raised arch, or in the plain wall).
// Our own drawing, made from simple shapes in code: ideas only, nothing traced from pictures.
// trayParts() returns raw project parts for finishProject() in core/projects.js.
import { roundRectD, moveD } from './geom.js';
import { fingerBox } from './templates.js';
import { bboxOf, FONTS } from './text.js';

export const TRAY_HANDLES = { arch: 'Raised arch with a hand slot', slot: 'Hand slot in the wall', none: 'No handles' };
export const TRAY_WALLS = { leaves: 'Leaves on a stem', vines: 'Braided vine', lattice: 'Diamond lattice', stars: 'Eight-point stars', hearts: 'Hearts', waves: 'Waves', none: 'Plain walls' };
export const TRAY_BASES = { leaves: 'Leafy vine border', floral: 'Flowers in the corners', mandala: 'Mandala', border: 'Simple double border', plain: 'Plain (words only)' };

const TAU = Math.PI * 2;
const f = v => +v.toFixed(3);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const P = pts => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
const area = p => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[i], s = p[(i + 1) % p.length]; a += q[0] * s[1] - s[0] * q[1]; } return a / 2; };
const ccw = p => (area(p) < 0 ? p.slice().reverse() : p);
const cw = p => (area(p) > 0 ? p.slice().reverse() : p);
const bb = pts => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 }; };
const circ = (cx, cy, r, n = 36) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(TAU * i / n), cy + r * Math.sin(TAU * i / n)]);
const rot = (pts, a, cx = 0, cy = 0) => { const c = Math.cos(a), s = Math.sin(a); return pts.map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]); };
const shift = (pts, dx, dy) => pts.map(([x, y]) => [x + dx, y + dy]);
const star = (n, cx, cy, R, r, a0 = -Math.PI / 2) => Array.from({ length: 2 * n }, (_, i) => { const a = a0 + Math.PI * i / n, q = i % 2 ? r : R; return [cx + q * Math.cos(a), cy + q * Math.sin(a)]; });
// a leaf (almond) from (0,0) to (L,0), w wide
function leaf(L, w, n = 14) {
  const top = [], bot = [];
  for (let i = 0; i <= n; i++) { const u = i / n, y = (w / 2) * Math.pow(Math.sin(Math.PI * u), 0.85) * (1 - 0.25 * u); top.push([u * L, -y]); if (i > 0 && i < n) bot.push([u * L, y]); }
  return [...top, ...bot.reverse()];
}
function heart(cx, cy, w, n = 48) {
  const k = w / 32, pts = [];
  for (let i = 0; i < n; i++) { const a = TAU * i / n; pts.push([16 * k * Math.sin(a) ** 3, -k * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))]); }
  const b = bb(pts); return shift(pts, cx - (b.x0 + b.x1) / 2, cy - (b.y0 + b.y1) / 2);
}
function roundRectPts(x0, y0, x1, y1, r, n = 10) {
  r = Math.max(0.5, Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2));
  const c = [[x1 - r, y0 + r, -Math.PI / 2], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, Math.PI / 2], [x0 + r, y0 + r, Math.PI]], out = [];
  for (const [cx, cy, a0] of c) for (let i = 0; i <= n; i++) { const a = a0 + Math.PI / 2 * i / n; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return out;
}
// clip a polygon to a rectangle (Sutherland-Hodgman)
function clipRect(pts, r) {
  const edges = [[p => p[0] >= r.x0, (a, b) => [r.x0, a[1] + (b[1] - a[1]) * (r.x0 - a[0]) / (b[0] - a[0])]],
    [p => p[0] <= r.x1, (a, b) => [r.x1, a[1] + (b[1] - a[1]) * (r.x1 - a[0]) / (b[0] - a[0])]],
    [p => p[1] >= r.y0, (a, b) => [a[0] + (b[0] - a[0]) * (r.y0 - a[1]) / (b[1] - a[1]), r.y0]],
    [p => p[1] <= r.y1, (a, b) => [a[0] + (b[0] - a[0]) * (r.y1 - a[1]) / (b[1] - a[1]), r.y1]]];
  let out = pts;
  for (const [inside, cut] of edges) {
    const src = out; out = [];
    for (let i = 0; i < src.length; i++) {
      const a = src[i], b = src[(i + 1) % src.length], ia = inside(a), ib = inside(b);
      if (ia) out.push(a);
      if (ia !== ib) out.push(cut(a, b));
    }
    if (!out.length) return [];
  }
  return out;
}
// keep holes that are big enough to cut cleanly (and drop slivers left by clipping)
const keep = (holes, r) => holes.map(h => clipRect(h, r)).filter(h => h.length > 2 && Math.abs(area(h)) > 7 && bb(h).w > 1.8 && bb(h).h > 1.8);

// ---------------------------------------------------------------- wall patterns (holes inside rect r)
// Every pattern leaves wood bridges of 3 mm or more between holes, and the rect is already inset from the edges.
const PATTERNS = {
  leaves(r) {
    const h = r.y1 - r.y0, out = [], rows = Math.max(1, Math.floor(h / 42)), band = h / rows, th = 40 * Math.PI / 180, s = 1.8;
    for (let j = 0; j < rows; j++) {
      const yc = r.y0 + band * (j + 0.5), room = band / 2 - s - 1.5;
      const L = clamp(room / (Math.sin(th) + 0.42 * 0.5 * Math.cos(th)), 6, 30), w = L * 0.42, p = (w + 3.2) / Math.sin(th);
      const run = r.x1 - r.x0, n = Math.max(1, Math.floor((run - L * Math.cos(th) - 2) / p) + 1), used = (n - 1) * p + L * Math.cos(th), ox = r.x0 + (run - used - p / 2) / 2;
      for (let i = 0; i < n; i++) {
        out.push(shift(rot(leaf(L, w), -th), ox + i * p, yc - s));                 // up and to the right
        out.push(shift(rot(leaf(L, w), th), ox + i * p + p / 2, yc + s));          // down and to the right
      }
    }
    return keep(out, r);
  },
  vines(r) {
    const h = r.y1 - r.y0, out = [], s = 1.8, rows = Math.max(1, Math.floor(h / 44)), band = h / rows;
    for (let j = 0; j < rows; j++) {
      const y0 = r.y0 + band * j, y1 = y0 + band, yc = (y0 + y1) / 2, A = band / 2 - s;
      const run = r.x1 - r.x0, n = Math.max(2, Math.round(run / clamp(band * 1.25, 18, 60))), half = run / n, step = half / 24;
      const slope = x => Math.abs(A * Math.PI / half * Math.cos(Math.PI * (x - r.x0) / half));
      const amp = x => A * Math.abs(Math.sin(Math.PI * (x - r.x0) / half));
      const sp = x => s * Math.sqrt(1 + slope(x) ** 2);
      // lens holes between the two strands
      for (let k = 0; k < n; k++) {
        const top = [], bot = [];
        for (let x = r.x0 + k * half; x <= r.x0 + (k + 1) * half + 1e-6; x += step) { const g = amp(x) - sp(x); if (g > 0.9) { top.push([x, yc - g]); bot.push([x, yc + g]); } }
        if (top.length > 2) out.push([...top, ...bot.reverse()]);
      }
      // scallops between the strands and the rim, around each crossing
      for (let k = 0; k <= n; k++) {
        const xa = Math.max(r.x0, r.x0 + (k - 0.5) * half), xb = Math.min(r.x1, r.x0 + (k + 0.5) * half);
        for (const sg of [-1, 1]) {
          const pts = [];
          for (let x = xa; x <= xb + 1e-6; x += step) { const e = yc + sg * (amp(x) + sp(x)), lim = sg < 0 ? y0 : y1; if (sg * (lim - e) > 0.9) pts.push([x, e]); }
          if (pts.length > 2) out.push([...pts, [pts[pts.length - 1][0], sg < 0 ? y0 : y1], [pts[0][0], sg < 0 ? y0 : y1]]);
        }
      }
    }
    return keep(out, r);
  },
  lattice(r) {
    const h = r.y1 - r.y0, b = 3.4, Pt = h / Math.max(1, Math.round(h / 22)), a = (Pt - b * Math.SQRT2) / 2, out = [];
    for (let j = -1; j <= Math.ceil(h / (Pt / 2)) + 1; j++) {
      const cy = r.y0 + j * Pt / 2, off = j % 2 ? Pt / 2 : 0;
      for (let x = r.x0 - Pt + off; x <= r.x1 + Pt; x += Pt) out.push([[x, cy - a], [x + a, cy], [x, cy + a], [x - a, cy]]);
    }
    return keep(out, r);
  },
  stars(r) {
    const h = r.y1 - r.y0, rows = Math.max(1, Math.floor(h / 34)), band = h / rows, out = [];
    const R = clamp(band / 2 - 1.5, 5, 16), pitch = 2 * R + 10, run = r.x1 - r.x0, n = Math.max(1, Math.floor((run - 2 * R) / pitch) + 1);
    const ox = r.x0 + (run - (n - 1) * pitch) / 2;
    for (let j = 0; j < rows; j++) {
      const cy = r.y0 + band * (j + 0.5), o = rows > 1 && j % 2 ? pitch / 2 : 0;
      for (let i = 0; i < n; i++) {
        const cx = ox + i * pitch + o; if (cx + R > r.x1 + 0.1) continue;
        out.push(star(8, cx, cy, R, R * 0.74, -Math.PI / 2 + Math.PI / 8));
        if (i < n - 1 && cx + pitch / 2 + 2 < r.x1) { const q = 2.2, x = cx + pitch / 2; out.push([[x, cy - q], [x + q, cy], [x, cy + q], [x - q, cy]]); }
      }
    }
    return keep(out, r);
  },
  hearts(r) {
    const h = r.y1 - r.y0, rows = Math.max(1, Math.floor(h / 30)), band = h / rows, out = [];
    const w = clamp((band - 3) / 0.92, 7, 26), pitch = w + 5, run = r.x1 - r.x0, n = Math.max(1, Math.floor((run - w) / pitch) + 1), ox = r.x0 + (run - (n - 1) * pitch) / 2;
    for (let j = 0; j < rows; j++) {
      const cy = r.y0 + band * (j + 0.5), o = rows > 1 && j % 2 ? pitch / 2 : 0;
      for (let i = 0; i < n; i++) { const cx = ox + i * pitch + o; if (cx + w / 2 > r.x1 + 0.1) continue; out.push(heart(cx, cy, w)); }
    }
    return keep(out, r);
  },
  waves(r) {
    const h = r.y1 - r.y0, hs = 4.5, A = 2.6, lam = 30, out = [];
    const cosm = Math.cos(Math.atan(TAU * A / lam)), pitch = hs + 3.4 / cosm, rows = Math.max(1, Math.floor((h - 2 * A - hs) / pitch) + 1);
    const used = (rows - 1) * pitch + 2 * A + hs, y0 = r.y0 + (h - used) / 2 + A + hs / 2, gap = 4;
    for (let j = 0; j < rows; j++) {
      const c = y0 + j * pitch;
      for (let x = r.x0 - lam + (j % 2 ? lam / 2 : 0); x < r.x1; x += lam) {
        const xa = Math.max(r.x0, x + gap / 2), xb = Math.min(r.x1, x + lam - gap / 2); if (xb - xa < 6) continue;
        const top = [], bot = [];
        for (let i = 0; i <= 20; i++) { const xx = xa + (xb - xa) * i / 20, yy = c + A * Math.sin(TAU * xx / lam); top.push([xx, yy - hs / 2]); bot.push([xx, yy + hs / 2]); }
        out.push([...top, ...bot.reverse()]);
      }
    }
    return keep(out, r);
  },
  none: () => [],
};

// arch shape for a raised handle: 0 at the ends, 1 across the middle
const sm = s => s * s * (3 - 2 * s);
const archShape = (u, a = 0.28) => u < a ? sm(u / a) : u > 1 - a ? sm((1 - u) / a) : 1;

// raise the flat top edge of a finger panel into an arch of height R (points stay in panel coordinates, y up = negative)
function archPanel(d, R) {
  const nums = d.match(/-?\d+(?:\.\d+)?/g).map(Number), pts = [];
  for (let i = 0; i + 1 < nums.length; i += 2) pts.push([nums[i], nums[i + 1]]);
  const minY = Math.min(...pts.map(p => p[1]));
  let best = -1, len = 0;
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; if (Math.abs(a[1] - minY) < 1e-6 && Math.abs(b[1] - minY) < 1e-6 && Math.abs(b[0] - a[0]) > len) { len = Math.abs(b[0] - a[0]); best = i; } }
  if (best < 0 || R <= 0) return pts;
  const a = pts[best], b = pts[(best + 1) % pts.length], arch = [];
  for (let i = 1; i < 48; i++) { const u = i / 48; arch.push([a[0] + (b[0] - a[0]) * u, minY - R * archShape(u)]); }
  return [...pts.slice(0, best + 1), ...arch, ...pts.slice(best + 1)];
}

// ---------------------------------------------------------------- base pictures (engraved, filled shapes)
function along(path, spacing) {   // stations along a closed polyline: [x, y, angle]
  const seg = [], out = []; let tot = 0;
  for (let i = 0; i < path.length; i++) { const a = path[i], b = path[(i + 1) % path.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); seg.push([a, b, l, tot]); tot += l; }
  const n = Math.max(4, Math.round(tot / spacing));
  for (let k = 0; k < n; k++) {
    const s = tot * k / n, g = seg.find(q => s >= q[3] && s <= q[3] + q[2] + 1e-9) || seg[seg.length - 1], u = g[2] ? (s - g[3]) / g[2] : 0;
    out.push([g[0][0] + (g[1][0] - g[0][0]) * u, g[0][1] + (g[1][1] - g[0][1]) * u, Math.atan2(g[1][1] - g[0][1], g[1][0] - g[0][0])]);
  }
  return out;
}
function ring(pts, w) {   // a thin band along a closed rounded outline: outer ccw, inner cw
  const b = bb(pts), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, sx = (b.w / 2 - w) / (b.w / 2), sy = (b.h / 2 - w) / (b.h / 2);
  return P(ccw(pts)) + P(cw(pts.map(([x, y]) => [cx + (x - cx) * sx, cy + (y - cy) * sy])));
}
function flower(cx, cy, R, n = 6, a0 = 0) {
  const ds = [];
  for (let i = 0; i < n; i++) { const a = a0 + TAU * i / n; ds.push(P(ccw(shift(rot(leaf(R, R * 0.55), a), cx + Math.cos(a) * R * 0.18, cy + Math.sin(a) * R * 0.18)))); }
  ds.push(P(ccw(circ(cx, cy, R * 0.26, 24))));
  return ds;
}
function sprig(x0, y0, x1, y1, L, flip = 1) {   // a stem with leaves on both sides
  const ds = [], n = Math.max(3, Math.round(Math.hypot(x1 - x0, y1 - y0) / (L * 0.75))), a = Math.atan2(y1 - y0, x1 - x0);
  const nx = -Math.sin(a), ny = Math.cos(a), stem = [];
  for (let i = 0; i <= 20; i++) { const u = i / 20, bend = Math.sin(Math.PI * u) * L * 0.25 * flip; stem.push([x0 + (x1 - x0) * u + nx * bend, y0 + (y1 - y0) * u + ny * bend]); }
  const w = 0.6, th = [...stem.map(([x, y]) => [x + nx * w, y + ny * w]), ...stem.slice().reverse().map(([x, y]) => [x - nx * w, y - ny * w])];
  ds.push(P(ccw(th)));
  for (let i = 1; i < n; i++) {
    const q = stem[Math.round(20 * i / n)], side = i % 2 ? 1 : -1, s = L * (0.7 + 0.3 * (1 - i / n));
    ds.push(P(ccw(shift(rot(leaf(s, s * 0.42), a - side * 0.75), q[0], q[1]))));
  }
  ds.push(P(ccw(shift(rot(leaf(L * 0.8, L * 0.34), a), x1, y1))));
  return ds;
}
function basePicture(kind, r, hasWords) {
  const w = r.x1 - r.x0, h = r.y1 - r.y0, cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2, m = Math.min(w, h), ds = [];
  let free = { x0: r.x0 + w * 0.12, y0: r.y0 + h * 0.18, x1: r.x1 - w * 0.12, y1: r.y1 - h * 0.18 };
  if (kind === 'leaves') {
    const ins = clamp(m * 0.08, 7, 16), path = roundRectPts(r.x0 + ins, r.y0 + ins, r.x1 - ins, r.y1 - ins, m * 0.12, 12);
    ds.push(ring(path, 1.1));
    const L = clamp(m * 0.07, 7, 14);
    along(path, L * 1.05).forEach(([x, y, a], i) => { const side = i % 2 ? 1 : -1; ds.push(P(ccw(shift(rot(leaf(L, L * 0.42), a + side * 0.7), x, y)))); });
    free = { x0: r.x0 + ins + L * 1.6, y0: r.y0 + ins + L * 1.6, x1: r.x1 - ins - L * 1.6, y1: r.y1 - ins - L * 1.6 };
    if (!hasWords) { const s = Math.min(free.x1 - free.x0, free.y1 - free.y0) * 0.5; ds.push(...sprig(cx - s, cy + s * 0.35, cx + s, cy - s * 0.35, clamp(s * 0.32, 8, 24))); }
  } else if (kind === 'floral') {
    const ins = clamp(m * 0.06, 6, 12), path = roundRectPts(r.x0 + ins, r.y0 + ins, r.x1 - ins, r.y1 - ins, 4, 6);
    ds.push(ring(path, 0.9));
    const inner = roundRectPts(r.x0 + ins + 3, r.y0 + ins + 3, r.x1 - ins - 3, r.y1 - ins - 3, 3, 6); ds.push(ring(inner, 0.6));
    const R = clamp(m * 0.11, 9, 26), corners = [[r.x0 + ins + R * 1.1, r.y0 + ins + R * 1.1, 1], [r.x1 - ins - R * 1.1, r.y0 + ins + R * 1.1, -1], [r.x1 - ins - R * 1.1, r.y1 - ins - R * 1.1, 1], [r.x0 + ins + R * 1.1, r.y1 - ins - R * 1.1, -1]];
    corners.forEach(([x, y], i) => {
      ds.push(...flower(x, y, R, 6, i * 0.3));
      const dx = x < cx ? 1 : -1, dy = y < cy ? 1 : -1;
      ds.push(P(ccw(shift(rot(leaf(R * 1.1, R * 0.45), Math.atan2(0, dx) + dy * dx * 0.25), x + dx * R * 1.05, y))));
      ds.push(P(ccw(shift(rot(leaf(R * 1.1, R * 0.45), Math.atan2(dy, 0) - dy * dx * 0.25), x, y + dy * R * 1.05))));
    });
    const rs = R * 0.55;
    for (const [x, y] of [[cx, r.y0 + ins + rs * 1.3], [cx, r.y1 - ins - rs * 1.3]]) ds.push(...flower(x, y, rs, 5, 0.3));
    free = { x0: r.x0 + ins + R * 2.6, y0: r.y0 + ins + R * 2.4, x1: r.x1 - ins - R * 2.6, y1: r.y1 - ins - R * 2.4 };
    if (free.x1 - free.x0 < 30) free = { x0: r.x0 + ins + 8, y0: cy - R, x1: r.x1 - ins - 8, y1: cy + R };
    if (!hasWords) { const RR = Math.min(free.x1 - free.x0, free.y1 - free.y0) * 0.42; ds.push(...flower(cx, cy, RR * 0.8, 8, 0.2)); for (let i = 0; i < 16; i++) { const a = TAU * i / 16; ds.push(P(ccw(circ(cx + Math.cos(a) * RR, cy + Math.sin(a) * RR, Math.max(1, RR * 0.05), 14)))); } }
  } else if (kind === 'mandala') {
    const Rm = m / 2 - 4;
    const band = (r0, r1) => P(ccw(circ(cx, cy, r1, 96))) + P(cw(circ(cx, cy, r0, 96)));
    ds.push(band(Rm - 1.2, Rm));
    const n1 = 24; for (let i = 0; i < n1; i++) { const a = TAU * i / n1; ds.push(P(ccw(shift(rot(leaf(Rm * 0.3, Rm * 0.11), a), cx + Math.cos(a) * Rm * 0.66, cy + Math.sin(a) * Rm * 0.66)))); }
    for (let i = 0; i < n1; i++) { const a = TAU * (i + 0.5) / n1; ds.push(P(ccw(circ(cx + Math.cos(a) * Rm * 0.9, cy + Math.sin(a) * Rm * 0.9, Rm * 0.025 + 0.6, 16)))); }
    ds.push(band(Rm * 0.6, Rm * 0.62));
    const n2 = 16; for (let i = 0; i < n2; i++) { const a = TAU * (i + 0.5) / n2; ds.push(P(ccw(shift(rot(leaf(Rm * 0.17, Rm * 0.08), a), cx + Math.cos(a) * Rm * 0.41, cy + Math.sin(a) * Rm * 0.41)))); }
    ds.push(band(Rm * 0.38, Rm * 0.395));
    if (!hasWords) { ds.push(P(ccw(star(8, cx, cy, Rm * 0.3, Rm * 0.2, -Math.PI / 2 + Math.PI / 8)))); ds.push(P(cw(circ(cx, cy, Rm * 0.1, 24)))); }
    // little fans of leaves in the corners of a long tray
    if (w > h * 1.25) for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const x = sx < 0 ? r.x0 + 6 : r.x1 - 6, y = sy < 0 ? r.y0 + 6 : r.y1 - 6, L = clamp(m * 0.1, 8, 18), a0 = Math.atan2(-sy, -sx);
      if (Math.abs(x - cx) < Rm + L * 1.2) continue;
      for (const da of [-0.55, 0, 0.55]) ds.push(P(ccw(shift(rot(leaf(L, L * 0.4), a0 + da), x, y))));
    }
    free = { x0: cx - Rm * 0.34, y0: cy - Rm * 0.22, x1: cx + Rm * 0.34, y1: cy + Rm * 0.22 };
  } else if (kind === 'border') {
    const ins = clamp(m * 0.05, 5, 10);
    ds.push(ring(roundRectPts(r.x0 + ins, r.y0 + ins, r.x1 - ins, r.y1 - ins, 6, 8), 1.2));
    ds.push(ring(roundRectPts(r.x0 + ins + 4, r.y0 + ins + 4, r.x1 - ins - 4, r.y1 - ins - 4, 3, 8), 0.6));
    for (const [x, y] of [[r.x0 + ins + 10, r.y0 + ins + 10], [r.x1 - ins - 10, r.y0 + ins + 10], [r.x1 - ins - 10, r.y1 - ins - 10], [r.x0 + ins + 10, r.y1 - ins - 10]]) ds.push(P(ccw(star(4, x, y, 4.5, 1.4, 0))));
    for (const [x, y] of [[cx, r.y0 + ins + 2], [cx, r.y1 - ins - 2], [r.x0 + ins + 2, cy], [r.x1 - ins - 2, cy]]) ds.push(P(ccw([[x, y - 3], [x + 3, y], [x, y + 3], [x - 3, y]])));
    free = { x0: r.x0 + ins + 18, y0: r.y0 + ins + 16, x1: r.x1 - ins - 18, y1: r.y1 - ins - 16 };
  } else {
    free = { x0: r.x0 + 10, y0: r.y0 + 10, x1: r.x1 - 10, y1: r.y1 - 10 };
  }
  return { ds, free };
}

// ---------------------------------------------------------------- words
const scriptOf = s => /[܀-ݏ]/.test(s) ? 'Syrc' : /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/.test(s) ? 'Arab' : 'Latn';
function fontFor(s, font) {
  const sc = scriptOf(s);
  if (FONTS[font] && FONTS[font].script === sc) return font;
  return sc === 'Syrc' ? 'syrE' : sc === 'Arab' ? (FONTS.naskh ? 'naskh' : 'amiri') : (FONTS[font] ? font : 'lobster');
}
async function shape(ctx, s, font, notes) {
  if (!s || !ctx.text) return null;
  try { const r = await ctx.text(s, fontFor(s, font)); return r?.d?.length ? { d: r.d, b: r.bbox || bboxOf(r.d) } : null; } catch (e) { notes.push('The words could not be shaped: ' + e.message); return null; }
}
function fitInto(r, x0, y0, x1, y1) {
  const k = Math.min((x1 - x0) / r.b.w, (y1 - y0) / r.b.h);
  return moveD(r.d, (x0 + x1) / 2 - (r.b.x0 + r.b.w / 2) * k, (y0 + y1) / 2 - (r.b.y0 + r.b.h / 2) * k, k);
}

// ---------------------------------------------------------------- the tray
export async function trayParts(opts = {}, ctx = {}) {
  const notes = [], warnings = [], steps = [];
  const t = clamp(+opts.t || 3, 1.5, 8), k = clamp(+opts.kerf || 0, 0, 0.5);
  const L = clamp(+opts.L || 260, 120, 380), W = clamp(+opts.W || 170, 80, 300), H = clamp(+opts.H || 40, 25, 120);
  const handles = TRAY_HANDLES[opts.handles] ? opts.handles : 'arch';
  const wall = TRAY_WALLS[opts.wall] ? opts.wall : 'leaves';
  const base = TRAY_BASES[opts.base] ? opts.base : 'leaves';
  const R = handles === 'arch' ? clamp(+opts.rise || 32, 20, 60) : 0;
  const X = L + 2 * t, Y = W + 2 * t, Z = H + t;
  const fb = fingerBox({ X, Y, Z, t, kerf: k, bottom: true, top: false });

  // ---- hand slots (in end-wall coordinates: y = 0 is the top of the long walls, up is negative)
  let slot = null;
  if (handles !== 'none') {
    const flat = handles === 'arch' ? (1 - 2 * 0.28) * (Y - 2 * t) - 12 : Y - 2 * t - 24;
    const ls = clamp(Math.min(110, flat), 0, 110);
    const top = handles === 'arch' ? -R + 9 : 8;
    const hs = Math.min(24, Z - t - 8 - top);
    if (ls >= 40 && hs >= 14) slot = { x0: Y / 2 - ls / 2, x1: Y / 2 + ls / 2, y0: top, y1: top + hs };
    else notes.push(handles === 'arch' ? 'The tray is too narrow for a hand slot in the arch; make it wider or pick another handle.' : 'The walls are too low for a hand slot; pick the raised arch handles or make the walls taller.');
  }
  const slotD = s => roundRectD(s.x0 + k / 2, s.y0 + k / 2, s.x1 - k / 2, s.y1 - k / 2, (s.y1 - s.y0) / 2 - k / 2);

  // ---- walls
  const pat = PATTERNS[wall];
  const holesFor = r => (r.x1 - r.x0 >= 20 && r.y1 - r.y0 >= 12 ? pat(r) : []);
  const longR = { x0: t + 5, y0: 6, x1: X - t - 5, y1: Z - t - 5 };
  const longHoles = holesFor(longR).map(P);
  const parts = [];
  parts.push({ name: 'front', label: 'Long wall (front)', w: f(X), h: f(Z), cut: [fb.front.d, ...longHoles], eng: [], score: [] });
  parts.push({ name: 'back', label: 'Long wall (back)', w: f(X), h: f(Z), cut: [fb.back.d, ...longHoles], eng: [], score: [] });
  const endTop = slot ? slot.y1 + 6 : 6;
  const endHoles = holesFor({ x0: t + 5, y0: Math.max(6, endTop), x1: Y - t - 5, y1: Z - t - 5 });
  for (const [name, label, src] of [['left', 'Short wall with handle (left)', fb.left.d], ['right', 'Short wall with handle (right)', fb.right.d]]) {
    const outline = R ? P(archPanel(src, R)) : src;
    const cut = [outline, ...(slot ? [slotD(slot)] : []), ...endHoles.map(P)];
    parts.push({ name, label: slot ? label : label.replace(' with handle', ''), w: f(Y), h: f(Z + R), cut: R ? moveD(cut, 0, R) : cut, eng: [], score: [] });
  }

  // ---- base with its picture and words
  const inner = { x0: t + 4, y0: t + 4, x1: X - t - 4, y1: Y - t - 4 };
  const w1 = String(opts.words || '').trim(), w2 = String(opts.words2 || '').trim();
  const pic = basePicture(base, inner, !!(w1 || w2));
  const bottom = { name: 'bottom', label: 'Base (engraved side up)', w: f(X), h: f(Y), cut: [fb.bottom.d], eng: pic.ds, engExact: [], score: [], main: true, artRect: { x0: f(pic.free.x0), y0: f(pic.free.y0), x1: f(pic.free.x1), y1: f(pic.free.y1) } };
  const pf = pic.free, pcx = (pf.x0 + pf.x1) / 2, pcy = (pf.y0 + pf.y1) / 2;
  const cw = Math.min(pf.x1 - pf.x0, X * 0.62) / 2, chh = Math.min(pf.y1 - pf.y0, Y * 0.46) / 2;
  const fr = { x0: pcx - cw, y0: pcy - chh, x1: pcx + cw, y1: pcy + chh }, fw = fr.x1 - fr.x0, fh = fr.y1 - fr.y0;
  const font = opts.font || 'lobster', font2 = opts.font2 || 'cinzel';
  const s1 = await shape(ctx, w1, font, notes), s2 = await shape(ctx, w2, font2, notes);
  if (s1 || s2) {
    const big = s2 ? [fr.y0, fr.y0 + fh * 0.64] : [fr.y0 + fh * 0.08, fr.y1 - fh * 0.08];
    if (s1) bottom.engExact.push(...fitInto(s1, fr.x0, big[0], fr.x1, big[1]));
    if (s2) { const y0 = s1 ? fr.y0 + fh * 0.74 : fr.y0 + fh * 0.3, y1 = s1 ? fr.y1 : fr.y1 - fh * 0.3, cx = (fr.x0 + fr.x1) / 2, hw = fw * (s1 ? 0.36 : 0.5); bottom.engExact.push(...fitInto(s2, cx - hw, y0, cx + hw, y1)); }
  }
  if (!bottom.engExact.length) delete bottom.engExact;
  parts.unshift(bottom);

  if (X > 300 || Y > 300) notes.push(`The base is ${f(X)} x ${f(Y)} mm, bigger than a 300 mm bed: it needs a laser with a bigger bed (the Atomstack X20 Pro has 400 x 400 mm).`);
  if (wall !== 'none' && !longHoles.length) notes.push('The walls are too low for the lace pattern; make them taller to see it.');
  if ([w1, w2].some(s => scriptOf(s) !== 'Latn')) notes.push('Check the Arabic or Sureth words on the preview before cutting.');
  notes.push('Use 3 mm plywood or MDF (or 4 mm for a big tray). Wood glue in every finger joint makes it strong enough to carry cups and plates.');

  steps.push('Lay out the base, the two long walls and the two short walls with the handles. Mark the inside of each wall with a pencil.',
    'Fit the walls around the base without glue first: the fingers of the walls go into the fingers around the edge of the base, and the corners lock together.',
    'Glue the two long walls into the base first, then slide the two short walls in between them so the corner fingers close.',
    'Hold it with tape or rubber bands, check that the corners are square, wipe off extra glue and let it dry for an hour.',
    'For a tray that carries drinks, seal it with two coats of food-safe oil or varnish, inside and out.');
  if (slot) steps.push('Sand the inside of the hand slots well so they are smooth to hold.');

  const sizeText = `Serving tray ${f(X)} x ${f(Y)} mm, walls ${f(Z)} mm high${R ? `, handles ${f(Z + R)} mm` : ''} (inside ${f(L)} x ${f(W)} mm)`;
  return { parts, notes, warnings, steps, sizeText, view: { kind: 'tray', t, X, Y, Z, rise: R } };
}
