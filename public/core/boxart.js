// Small engraved pictures for the boxes: grapes and vine, leaves, card suits, leaf garlands, frames.
// All our own drawings, built from circles, curves and strokes in code. Units mm, y points down.
// Every filled shape goes one way round (ccw) and every hole the other (cw), so the engraving
// joins them with the non-zero rule.
const f = v => +v.toFixed(3);
export const P = pts => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
export const area = p => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[i], s = p[(i + 1) % p.length]; a += q[0] * s[1] - s[0] * q[1]; } return a / 2; };
export const ccw = p => (area(p) < 0 ? p.slice().reverse() : p);
export const cw = p => (area(p) > 0 ? p.slice().reverse() : p);
export const circ = (cx, cy, r, n = 40) => Array.from({ length: n }, (_, i) => { const a = 2 * Math.PI * i / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
export const ell = (cx, cy, rx, ry, rot = 0, n = 40) => Array.from({ length: n }, (_, i) => {
  const a = 2 * Math.PI * i / n, x = rx * Math.cos(a), y = ry * Math.sin(a), c = Math.cos(rot), s = Math.sin(rot);
  return [cx + x * c - y * s, cy + x * s + y * c];
});
export const rot = (pts, cx, cy, a) => { const c = Math.cos(a), s = Math.sin(a); return pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]); };
export const fill = pts => P(ccw(pts));
export const hole = pts => P(cw(pts));

// A stroke along a polyline, w0 wide at the start and w1 at the end, round ends.
export function stroke(pts, w0, w1 = w0) {
  const n = pts.length; if (n < 2) return '';
  const L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, w = (w0 + (w1 - w0) * i / (n - 1)) / 2;
    L.push([pts[i][0] - dy / d * w, pts[i][1] + dx / d * w]); R.push([pts[i][0] + dy / d * w, pts[i][1] - dx / d * w]);
  }
  // round caps
  const cap = (c, from, to, w) => { const a0 = Math.atan2(from[1] - c[1], from[0] - c[0]), out = []; for (let i = 1; i < 6; i++) { const a = a0 - Math.PI * i / 6; out.push([c[0] + w * Math.cos(a), c[1] + w * Math.sin(a)]); } return out; };
  const e = pts[n - 1], s = pts[0];
  return fill([...L, ...cap(e, L[n - 1], R[n - 1], w1 / 2), ...R.reverse(), ...cap(s, R[R.length - 1], L[0], w0 / 2)]);
}
// a smooth curve through points (Catmull-Rom), as a point list
export function smooth(pts, per = 8) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let j = 0; j < per; j++) {
      const t = j / per, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(k => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
// a frame line: a band w wide just inside the rectangle (x0,y0)-(x1,y1), rounded r
export function frameBand(x0, y0, x1, y1, w, r = 2) {
  const rr = (a, b, c, d, q) => { const pts = []; const cs = [[c - q, b + q, -Math.PI / 2], [c - q, d - q, 0], [a + q, d - q, Math.PI / 2], [a + q, b + q, Math.PI]];
    for (const [cx, cy, s] of cs) for (let i = 0; i <= 6; i++) { const t = s + Math.PI / 2 * i / 6; pts.push([cx + q * Math.cos(t), cy + q * Math.sin(t)]); } return pts; };
  return fill(rr(x0, y0, x1, y1, Math.max(0.01, r))) + hole(rr(x0 + w, y0 + w, x1 - w, y1 - w, Math.max(0.01, r - w)));
}

// ---------------- leaves ----------------
// a pointed leaf from (x, y) in direction a, length len; with a vein cut into it when big enough
export function leaf(x, y, a, len, wid = 0.42) {
  const pts = [], n = 16, w = len * wid / 2;
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([len * t, w * Math.sin(Math.PI * t) ** 0.9 * (1 - 0.25 * t)]); }
  for (let i = n - 1; i > 0; i--) { const t = i / n; pts.push([len * t, -w * Math.sin(Math.PI * t) ** 0.9 * (1 - 0.25 * t)]); }
  const T = q => q.map(([u, v]) => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a)]);
  let d = fill(T(pts));
  if (len >= 9) { const vw = Math.max(0.35, len * 0.035); d += hole(T([[len * 0.12, -vw / 2], [len * 0.8, -vw / 4], [len * 0.8, vw / 4], [len * 0.12, vw / 2]])); }
  return d;
}
// grape leaf: five lobes, a notch at the stem, five veins cut in
export function grapeLeaf(cx, cy, R, a = 0) {
  const pts = [];
  for (let i = 0; i < 90; i++) {
    const th = -Math.PI + 2 * Math.PI * i / 90;
    let r = R * (0.74 + 0.26 * Math.cos(5 * th)) * (1 - 0.38 * Math.exp(-(((Math.abs(th) - Math.PI) / 0.3) ** 2)));
    r *= 1 - 0.08 * Math.abs(Math.sin(th / 2));
    pts.push([cx + r * Math.cos(th + a), cy + r * Math.sin(th + a)]);
  }
  let d = fill(pts);
  const vw = Math.max(0.4, R * 0.05);
  for (const k of [-2, -1, 0, 1, 2]) {
    const th = a + k * 2 * Math.PI / 5 * 0.92, r0 = R * 0.14, r1 = R * (k === 0 ? 0.78 : Math.abs(k) === 1 ? 0.72 : 0.5);
    const c = Math.cos(th), s = Math.sin(th), nx = -s, ny = c;
    d += hole([[cx + c * r0 + nx * vw / 2, cy + s * r0 + ny * vw / 2], [cx + c * r1 + nx * vw / 5, cy + s * r1 + ny * vw / 5], [cx + c * r1 - nx * vw / 5, cy + s * r1 - ny * vw / 5], [cx + c * r0 - nx * vw / 2, cy + s * r0 - ny * vw / 2]]);
  }
  return d;
}

// ---------------- grapes and vine (for the wine box) ----------------
// a bunch hanging from (cx, top), s = height of the bunch
function bunch(cx, top, s, out) {
  const r = s * 0.085, rows = [4, 5, 4, 3, 2, 1];
  for (let i = 0; i < rows.length; i++) {
    const n = rows[i], y = top + r * 1.2 + i * r * 1.72, sh = (i % 2 ? 0.5 : 0) * 0;
    for (let j = 0; j < n; j++) {
      const x = cx + (j - (n - 1) / 2) * r * 2.02 + sh + (i === 1 ? -r * 0.2 : 0);
      out.push(fill(circ(x, y, r * 0.93, 28)) + hole(ell(x - r * 0.36, y - r * 0.38, r * 0.22, r * 0.14, -0.7, 14)));
    }
  }
  out.push(stroke([[cx, top + r * 0.6], [cx + s * 0.02, top - s * 0.08], [cx + s * 0.08, top - s * 0.14]], Math.max(1, s * 0.035), Math.max(0.8, s * 0.025)));
}
function tendril(x, y, R, dir, out) {
  const pts = [];
  for (let i = 0; i <= 40; i++) { const t = i / 40, a = dir * t * Math.PI * 3.2, r = R * (1 - 0.8 * t); pts.push([x + r * Math.cos(a) - R, y + r * Math.sin(a) * dir]); }
  out.push(stroke(pts, Math.max(0.8, R * 0.16), 0.6));
}
// grapes and vine leaves filling a rectangle (portrait works best)
export function grapesArt(rc) {
  const w = rc.x1 - rc.x0, h = rc.y1 - rc.y0, s = Math.min(h * 0.78, w * 1.2), cx = (rc.x0 + rc.x1) / 2, out = [];
  // the cane across the top
  const y0 = rc.y0 + s * 0.12;
  const cane = smooth([[rc.x0 + w * 0.04, y0 + s * 0.05], [cx - w * 0.22, y0 - s * 0.03], [cx, y0 + s * 0.02], [cx + w * 0.24, y0 - s * 0.04], [rc.x1 - w * 0.04, y0 + s * 0.03]]);
  out.push(stroke(cane, Math.max(1.4, s * 0.04), Math.max(1, s * 0.025)));
  bunch(cx - s * 0.04, y0 + s * 0.1, s * 0.82, out);
  out.push(grapeLeaf(cx - s * 0.33, y0 + s * 0.1, s * 0.2, Math.PI * 0.7));
  out.push(grapeLeaf(cx + s * 0.32, y0 + s * 0.06, s * 0.17, Math.PI * 0.28));
  out.push(stroke([[cx - s * 0.2, y0 + s * 0.01], [cx - s * 0.26, y0 + s * 0.06]], Math.max(0.9, s * 0.02)));
  out.push(stroke([[cx + s * 0.18, y0 - s * 0.01], [cx + s * 0.24, y0 + s * 0.03]], Math.max(0.9, s * 0.02)));
  tendril(rc.x0 + w * 0.12, y0 - s * 0.02, s * 0.06, 1, out);
  tendril(rc.x1 - w * 0.06, y0 + s * 0.08, s * 0.05, -1, out);
  return out;
}

// ---------------- card suits ----------------
function heartPts(cx, cy, s) {
  const out = [];
  for (let i = 0; i < 60; i++) { const a = 2 * Math.PI * i / 60, x = 16 * Math.sin(a) ** 3, y = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)); out.push([cx + x * s / 34, cy + (y + 2) * s / 34]); }
  return out;
}
export function suit(kind, cx, cy, s) {
  if (kind === 'heart') return fill(heartPts(cx, cy, s));
  if (kind === 'diamond') {
    const pts = [], h = s * 0.55, w = s * 0.4;
    const q = (a, b, c) => { for (let i = 0; i < 8; i++) { const t = i / 8; pts.push([(1 - t) ** 2 * a[0] + 2 * t * (1 - t) * b[0] + t * t * c[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * b[1] + t * t * c[1]]); } };
    const T = [cx, cy - h], R = [cx + w, cy], B = [cx, cy + h], L = [cx - w, cy], k = 0.12 * s;
    q(T, [cx + k, cy - k], R); q(R, [cx + k, cy + k], B); q(B, [cx - k, cy + k], L); q(L, [cx - k, cy - k], T);
    return fill(pts);
  }
  const stem = fill([[cx - s * 0.06, cy + s * 0.05], [cx + s * 0.06, cy + s * 0.05], [cx + s * 0.22, cy + s * 0.5], [cx - s * 0.22, cy + s * 0.5]]);
  if (kind === 'spade') return fill(heartPts(cx, cy - s * 0.08, s * 0.95).map(([x, y]) => [x, 2 * (cy - s * 0.08) - y])) + stem;
  // club
  const r = s * 0.21;
  return fill(circ(cx, cy - s * 0.24, r)) + fill(circ(cx - s * 0.24, cy + s * 0.07, r)) + fill(circ(cx + s * 0.24, cy + s * 0.07, r)) + fill(circ(cx, cy, r * 0.6)) + stem;
}

// ---------------- leaf garland around a frame band ----------------
// x0..y1: the band's outside; bw: the band width. A wavy stem with leaves on each side, a flower in each corner.
export function leafFrame(x0, y0, x1, y1, bw) {
  const out = [], m = bw / 2, X0 = x0 + m, Y0 = y0 + m, X1 = x1 - m, Y1 = y1 - m, amp = bw * 0.12, lw = Math.max(0.9, bw * 0.07), ll = bw * 0.36;
  const run = (ax, ay, bx, by) => {
    const L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L, uy = (by - ay) / L, nx = -uy, ny = ux;
    const start = bw * 0.75, end = L - bw * 0.75; if (end - start < bw) return;
    const per = clampN(bw * 1.4, 10, 30), n = Math.max(1, Math.round((end - start) / per)), step = (end - start) / n, pts = [];
    for (let i = 0; i <= n * 8; i++) { const s = start + (end - start) * i / (n * 8), o = amp * Math.sin((s - start) / step * Math.PI); pts.push([ax + ux * s + nx * o, ay + uy * s + ny * o]); }
    out.push(stroke(pts, lw, lw));
    for (let i = 0; i < n; i++) {
      const s = start + step * (i + 0.5), side = i % 2 ? 1 : -1, o = amp * side;
      const px = ax + ux * s + nx * o, py = ay + uy * s + ny * o, a = Math.atan2(uy, ux) + side * 0.75 * (i % 4 < 2 ? 1 : 1);
      out.push(leaf(px, py, a + (side > 0 ? Math.PI / 2 - 0.9 : -Math.PI / 2 + 0.9), ll));
      out.push(leaf(px, py, Math.atan2(uy, ux) + side * 0.35, ll * 0.7));
    }
  };
  run(X0, Y0, X1, Y0); run(X1, Y0, X1, Y1); run(X1, Y1, X0, Y1); run(X0, Y1, X0, Y0);
  for (const [x, y] of [[X0, Y0], [X1, Y0], [X1, Y1], [X0, Y1]]) out.push(...flower(x, y, bw * 0.36));
  return out;
}
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
// a five-petal flower with a hole ring round the middle
export function flower(x, y, R, petals = 5, a0 = -Math.PI / 2) {
  const out = [];
  for (let i = 0; i < petals; i++) { const a = a0 + 2 * Math.PI * i / petals; out.push(fill(ell(x + Math.cos(a) * R * 0.6, y + Math.sin(a) * R * 0.6, R * 0.38, R * 0.26, a, 24))); }
  out.push(fill(circ(x, y, R * 0.3, 24)) + hole(circ(x, y, R * 0.2, 24)) + fill(circ(x, y, R * 0.12, 16)));
  return out;
}
// a small bow-tie of leaves for corners and dividers
export function sprig(x, y, len, a = 0) {
  return [stroke([[x - Math.cos(a) * len * 0.5, y - Math.sin(a) * len * 0.5], [x + Math.cos(a) * len * 0.5, y + Math.sin(a) * len * 0.5]], Math.max(0.8, len * 0.05)),
    leaf(x, y, a - 0.6, len * 0.45), leaf(x, y, a + 0.6, len * 0.45), leaf(x, y, a + Math.PI - 0.6, len * 0.45), leaf(x, y, a + Math.PI + 0.6, len * 0.45)];
}
// a round wreath: a thin ring with leaves along it, for a monogram
export function wreath(cx, cy, R) {
  const out = [], bw = Math.max(0.7, R * 0.012);
  out.push(fill(circ(cx, cy, R, 120)) + hole(circ(cx, cy, R - bw, 120)));
  out.push(fill(circ(cx, cy, R - 5.5, 120)) + hole(circ(cx, cy, R - 5.5 - bw * 0.6, 120)));
  const n = Math.max(16, Math.round(2 * Math.PI * R / 9)), ll = Math.min(9, R * 0.12);
  for (let i = 0; i < n; i++) {
    if (i % Math.round(n / 4) === 0) continue; // gaps at the four ends
    const a = 2 * Math.PI * i / n - Math.PI / 2, rr = R - 2.75, x = cx + rr * Math.cos(a), y = cy + rr * Math.sin(a);
    const tg = a + Math.PI / 2, side = i % 2 ? 1 : -1;
    out.push(leaf(x, y, tg + side * 0.55, ll * 0.8, 0.45));
  }
  for (const k of [0, 1, 2, 3]) { const a = k * Math.PI / 2 - Math.PI / 2; out.push(...flower(cx + (R - 2.75) * Math.cos(a), cy + (R - 2.75) * Math.sin(a), Math.min(5.5, R * 0.08))); }
  return out;
}
