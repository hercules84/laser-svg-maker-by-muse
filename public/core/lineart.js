// Line-art kit: drawings made of smooth strokes of wood (or cut-through slits), stamped straight into the
// composer's pixel mask, so a picture of hundreds of curved lines stays fast and every line keeps its width.
// A drawing is a list of operations in drawing units, run in order:
//   { ink: [strokes] }  wood lines          { cut: [strokes] }  cut-through slits (windows)
//   { fill: [paths] }   solid wood shapes   { hole: [paths] }   cut-through windows
// A stroke is { p: [[x, y], ...], w0, w1, shape } where shape 'swell' is thin at both ends and full in the middle,
// 'taper' runs from w0 down to w1 (default), 'leaf' is pointed at both ends (for slits).
// Everything here is our own code; nothing is traced from pictures.
import { parsePath, transformCmds, cmdsToD } from './geom.js';
import { open, andNot, components, dilate, or } from './mask.js';

const TAU = Math.PI * 2;

// open polylines from a path string (M L C Q, absolute or relative); each M starts a new line
export function lines(d, step = 0.6) {
  const out = []; let cur = null, x = 0, y = 0;
  for (const c of parsePath(d)) {
    if (c[0] === 'M') { if (cur && cur.length > 1) out.push(cur); cur = [[c[1], c[2]]]; x = c[1]; y = c[2]; }
    else if (c[0] === 'L') { (cur ||= [[x, y]]).push([c[1], c[2]]); x = c[1]; y = c[2]; }
    else if (c[0] === 'C' || c[0] === 'Q') {
      cur ||= [[x, y]];
      const P = c[0] === 'C' ? [[x, y], [c[1], c[2]], [c[3], c[4]], [c[5], c[6]]] : [[x, y], [c[1], c[2]], [c[1], c[2]], [c[3], c[4]]];
      if (c[0] === 'Q') { P[1] = [x + 2 / 3 * (c[1] - x), y + 2 / 3 * (c[2] - y)]; P[2] = [c[3] + 2 / 3 * (c[1] - c[3]), c[4] + 2 / 3 * (c[2] - c[4])]; }
      let L = 0; for (let i = 1; i < 4; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      const n = Math.max(3, Math.min(80, Math.ceil(L / step)));
      for (let k = 1; k <= n; k++) {
        const t = k / n, u = 1 - t, a = u * u * u, b = 3 * u * u * t, cc = 3 * u * t * t, e = t * t * t;
        cur.push([a * P[0][0] + b * P[1][0] + cc * P[2][0] + e * P[3][0], a * P[0][1] + b * P[1][1] + cc * P[2][1] + e * P[3][1]]);
      }
      x = P[3][0]; y = P[3][1];
    } else if (c[0] === 'Z') { if (cur?.length) cur.push([...cur[0]]); }
  }
  if (cur && cur.length > 1) out.push(cur);
  return out;
}
// strokes from a path string: every subpath one stroke
export const S = (d, w0, w1 = w0, shape) => lines(d).map(p => ({ p, w0, w1, shape }));
// a closed ellipse line
export function ring(cx, cy, rx, ry = rx, w = 2.6, a0 = 0, a1 = TAU, n = 48) {
  const p = [];
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; p.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); }
  return { p, w0: w, w1: w };
}
export const seg = (x0, y0, x1, y1, w0, w1 = w0) => ({ p: [[x0, y0], [x1, y1]], w0, w1 });

// width along a stroke at fraction t
function widthAt(s, t) {
  const { w0, w1 = w0, shape } = s;
  if (shape === 'swell') return w1 + (w0 - w1) * Math.pow(Math.sin(Math.PI * t), 0.55);
  if (shape === 'leaf') return w0 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, t))), 0.7);
  if (shape === 'quill') return t < 0.7 ? w0 + (w1 - w0) * t / 0.7 : w1 * (1 - 0.5 * Math.pow((t - 0.7) / 0.3, 1.6));
  if (shape === 'feather') return w0 + (w1 - w0) * Math.pow(Math.sin(Math.PI / 2 * t), 0.6);
  if (shape === 'head') return w0 * Math.min(1, Math.pow(Math.sin(Math.PI / 2 * Math.min(1, t / 0.25)), 0.6)) * (1 - t) + w1 * t; // pointed start
  return w0 + (w1 - w0) * t;
}

// stamp strokes into mask m (pixels, origin ox, oy, res px per mm); val 1 = wood, 0 = cut
export function stamp(m, C, strokes, val = 1, kw = 1, minW = 0) {
  const { W, H, res, ox, oy } = C;
  for (const s of strokes) {
    const P = s.p.map(([x, y]) => [(x - ox) * res, (y - oy) * res]);
    const n = P.length; if (n < 1) continue;
    const acc = [0]; for (let i = 1; i < n; i++) acc.push(acc[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const L = acc[n - 1] || 1;
    const R = acc.map(a => Math.max(minW, widthAt(s, a / L) * kw) * res / 2);
    if (n === 1) P.push(P[0]), R.push(R[0]);
    for (let i = 0; i < Math.max(1, n - 1); i++) {
      const [ax, ay] = P[i], [bx, by] = P[i + 1], ra = R[i], rb = R[i + 1];
      if (ra <= 0.05 && rb <= 0.05) continue;
      const rM = Math.max(ra, rb);
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - rM)), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx) + rM));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by) - rM)), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by) + rM));
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1e-9;
      for (let y = y0; y <= y1; y++) {
        const py = y + 0.5 - ay;
        for (let x = x0; x <= x1; x++) {
          const px = x + 0.5 - ax;
          let t = (px * dx + py * dy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const ex = px - t * dx, ey = py - t * dy, r = ra + (rb - ra) * t;
          if (ex * ex + ey * ey <= r * r) m[y * W + x] = val;
        }
      }
    }
  }
  return m;
}

// run a drawing's operations on the mask (k = mm per drawing unit is already applied to points)
export function paint(ops, kw = 1, minInk = 0) {
  return (m, C) => {
    for (const op of ops) {
      if (op.fill?.length) { const r = C.raster(op.fill); for (let i = 0; i < m.length; i++) if (r[i]) m[i] = 1; }
      if (op.hole?.length) { const r = C.raster(op.hole); for (let i = 0; i < m.length; i++) if (r[i]) m[i] = 0; }
      if (op.ink?.length) stamp(m, C, op.ink, 1, kw, minInk);
      if (op.cut?.length) stamp(m, C, op.cut, 0, kw, 0);
    }
    return m;
  };
}

// move and scale a drawing: x' = k x + dx; widths scale by kw (or k)
export function placeOps(ops, k, dx, dy, kw = k, flip = false, cx = 0) {
  const P = ([x, y]) => [(flip ? 2 * cx - x : x) * k + dx, y * k + dy];
  const D = ds => ds.map(d => cmdsToD(transformCmds(parsePath(d), flip ? [-k, 0, 0, k, 2 * cx * k + dx, dy] : [k, 0, 0, k, dx, dy])));
  const St = ss => ss.map(s => ({ ...s, p: s.p.map(P), w0: s.w0 * kw, w1: (s.w1 ?? s.w0) * kw }));
  return ops.map(o => ({ ...(o.fill ? { fill: D(o.fill) } : {}), ...(o.hole ? { hole: D(o.hole) } : {}), ...(o.ink ? { ink: St(o.ink) } : {}), ...(o.cut ? { cut: St(o.cut) } : {}) }));
}
// bounding box of a drawing's ink and fills (strokes widened by half their width)
export function opsBox(ops) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const o of ops) {
    for (const s of o.ink || []) for (const [x, y] of s.p) { const r = Math.max(s.w0, s.w1 ?? s.w0) / 2; x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r); }
    for (const d of o.fill || []) for (const c of parsePath(d)) for (let i = 1; i < c.length; i += 2) { x0 = Math.min(x0, c[i]); x1 = Math.max(x1, c[i]); y0 = Math.min(y0, c[i + 1]); y1 = Math.max(y1, c[i + 1]); }
  }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}

// thicken every thin neck (under 2 mm) that holds two larger areas of wood together
export function strengthen(m, C, minMM = 2) {
  // first at 2 mm, then at minMM: a part a little thinner than minMM vanishes in the wider test, so its own
  // narrow necks are only seen by the narrower one
  if (minMM > 2.2) m = strengthen(m, C, 2.1);
  const { W, H, res } = C;
  for (let round = 0; round < 5; round++) {
    const op = open(m, W, H, minMM / 2 * 1.02 * res), big = components(op, W, H), minA = 1.5 * res * res;
    const isBig = l => l && big.areas[l] > minA;
    let nBig = 0; for (let l = 1; l <= big.n; l++) if (big.areas[l] > minA) nBig++;
    if (nBig <= 1) break;
    const thin = andNot(m, op), tc = components(thin, W, H), touch = Array.from({ length: tc.n + 1 }, () => new Set());
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, l = tc.labels[i]; if (!l) continue;
      for (const j of [i - 1, i + 1, i - W, i + W]) { const bl = big.labels[j]; if (isBig(bl)) touch[l].add(bl); }
    }
    const weak = new Uint8Array(W * H); let any = false;
    for (let i = 0; i < W * H; i++) { const l = tc.labels[i]; if (l && touch[l].size > 1) { weak[i] = 1; any = true; } }
    if (!any) break;
    m = or(m, dilate(weak, W, H, (0.8 + 0.15 * round) * res));
  }
  return m;
}

// small point helpers for drawing
export const mirror = (pts, cx) => pts.map(([x, y]) => [2 * cx - x, y]);
export const mirrorS = (ss, cx) => ss.map(s => ({ ...s, p: mirror(s.p, cx) }));
export function rotS(ss, a, cx, cy) {
  const c = Math.cos(a), s = Math.sin(a);
  return ss.map(st => ({ ...st, p: st.p.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]) }));
}
export const moveS = (ss, dx, dy, k = 1) => ss.map(st => ({ ...st, p: st.p.map(([x, y]) => [x * k + dx, y * k + dy]), w0: st.w0, w1: st.w1 }));
