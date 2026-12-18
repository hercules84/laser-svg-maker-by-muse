// 3D Christmas ornaments and a sleigh team that slot together: a ball of 2 to 4 upright lace discs (with a lace
// ring around the middle in two halves), a ball of four half discs, and a sleigh with curly runners, a seat box
// with finger joints, cross bars, a pole and 1 to 4 reindeer standing on a track. Every drawing here is our own,
// made in code.
// Units mm, y points down. Outlines that carry joints are exact polygons (kerf-compensated); lace and fretwork
// are drawn as masks and traced, so every piece holds together with joins of at least about 2 mm.
import * as M from './mask.js';
import { circleD, ellipseD, moveD, parsePath, transformCmds, cmdsToD } from './geom.js';
import { bboxOf } from './text.js';
import { fitArt } from './templates.js';
import { Canvas, stroke } from './xmas2.js';

export const XMAS5_KINDS = {
  ball3d: '3D ball ornament (2, 3 or 4 discs slot together)',
  halfball: 'Half-disc ornament (4 halves slot into a ball)',
  sleighteam: 'Sleigh with reindeer (3D puzzle)',
};
export const XMAS5_DEFAULTS = {
  ball3d: { size: 100, min: 60, max: 200, sizeLabel: 'Ball size', pattern: 'snowflake', count: 2, cmin: 2, cmax: 4, countLabel: 'Upright discs', top: 'loop' },
  halfball: { size: 100, min: 60, max: 200, sizeLabel: 'Ball size', pattern: 'holly', top: 'cap' },
  sleighteam: { size: 300, min: 200, max: 380, sizeLabel: 'Sleigh length', pattern: 'swirls', count: 3, cmin: 1, cmax: 4, countLabel: 'Reindeer' },
};
export const XMAS5_PATTERNS = {
  ball3d: { snowflake: 'Snowflakes', holly: 'Holly leaves and berries', stars: 'Stars', hearts: 'Hearts', plain: 'Plain rings', name: 'Name on the front disc' },
  halfball: { holly: 'Holly leaves and berries', snowflake: 'Snowflakes', poinsettia: 'Poinsettia flowers' },
  sleighteam: { swirls: 'Swirl fretwork', snowflake: 'Snowflakes', plain: 'Plain sides' },
};
export const XMAS5_RINGS = { ring: 'Lace ring around the middle (two halves)', none: 'No ring (upright discs only)' };
export const XMAS5_TOPS = { loop: 'Loop on the top disc', cap: 'Bauble cap with a loop (extra piece)' };

// ---------------- small drawing helpers ----------------
const f2 = v => +(+v).toFixed(2);
const P = pts => 'M' + pts.map(([x, y]) => `${f2(x)} ${f2(y)}`).join('L') + 'Z';
const Prev = pts => P(pts.slice().reverse());
const R = (x0, y0, x1, y1) => P([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
const C = (cx, cy, r) => circleD(cx, cy, r);
const E = (cx, cy, rx, ry) => ellipseD(cx, cy, rx, ry);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const DEG = Math.PI / 180;
const arcPts = (cx, cy, rx, ry, a0, a1, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
const starPts = (n, ro, ri, cx, cy, a0 = -Math.PI / 2) => Array.from({ length: 2 * n }, (_, i) => { const a = a0 + Math.PI * i / n, r = i % 2 ? ri : ro; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
const xf = (ds, m) => ds.map(d => cmdsToD(transformCmds(parsePath(d), m), 2));
const rotAbout = (ds, a, cx, cy) => { const c = Math.cos(a), s = Math.sin(a); return xf(ds, [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy]); };
const rotPts = (pts, a, cx, cy) => { const c = Math.cos(a), s = Math.sin(a); return pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]); };
function polyArea(p) { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[i], s = p[(i + 1) % p.length]; a += q[0] * s[1] - s[0] * q[1]; } return a / 2; }
// mitred offset of a simple polygon, h > 0 outward
function offsetPoly(pts, h) {
  if (!h) return pts;
  const n = pts.length, sg = polyArea(pts) > 0 ? 1 : -1, N = [];
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; N.push([sg * (b[1] - a[1]) / L, -sg * (b[0] - a[0]) / L]); }
  return pts.map((p, i) => { const n1 = N[(i - 1 + n) % n], n2 = N[i], dt = 1 + n1[0] * n2[0] + n1[1] * n2[1], k = h / Math.max(0.2, dt); return [p[0] + k * (n1[0] + n2[0]), p[1] + k * (n1[1] + n2[1])]; });
}
// polygon with its corners rounded (radius r, or less on short sides)
function roundPts(pts, r, n = 6) {
  const out = [], N = pts.length;
  for (let i = 0; i < N; i++) {
    const a = pts[(i - 1 + N) % N], b = pts[i], c = pts[(i + 1) % N];
    const la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), rr = Math.min(r, la / 2.2, lc / 2.2);
    if (rr < 0.05) { out.push(b); continue; }
    const p = [b[0] + (a[0] - b[0]) * rr / la, b[1] + (a[1] - b[1]) * rr / la], q = [b[0] + (c[0] - b[0]) * rr / lc, b[1] + (c[1] - b[1]) * rr / lc];
    for (let k = 0; k <= n; k++) { const s = k / n, u = 1 - s; out.push([u * u * p[0] + 2 * u * s * b[0] + s * s * q[0], u * u * p[1] + 2 * u * s * b[1] + s * s * q[1]]); }
  }
  return out;
}
// smooth open curve through points (Catmull-Rom), n steps per span
function spline(pts, n = 8) {
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 1; k <= n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(j => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
    }
  }
  return out;
}
// closed smooth curve through points
function splineClosed(pts, n = 8) {
  const N = pts.length, out = [];
  for (let i = 0; i < N; i++) {
    const p0 = pts[(i - 1 + N) % N], p1 = pts[i], p2 = pts[(i + 1) % N], p3 = pts[(i + 2) % N];
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(j => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
    }
  }
  return out;
}
// a spiral (curl) as points: centre c, from radius r0 at angle a0, turning by `turn` radians while the radius shrinks to r1
const spiral = (c, r0, r1, a0, turn, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const s = i / n, a = a0 + turn * s, r = lerp(r0, r1, Math.pow(s, 0.85)); return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]; });
// a slot for a tab of length len: (t + 0.2) x (len + 0.2) once cut, so drawn smaller by the kerf
const slot = (cx, cy, len, vertical, t, k) => { const a = (len + 0.2 - k) / 2, b = (t + 0.2 - k) / 2; return vertical ? R(cx - b, cy - a, cx + b, cy + a) : R(cx - a, cy - b, cx + a, cy + b); };
const part = (name, label, w, h, extra) => ({ name, label, w: f2(w), h: f2(h), cut: [], eng: [], score: [], ...extra });
const lines = s => String(s ?? '').split(/\r?\n/).map(v => v.trim()).filter(Boolean);
const cache = new Map();
const cached = (key, fn) => { if (cache.has(key)) return cache.get(key); const v = fn(); if (cache.size > 60) cache.clear(); cache.set(key, v); return v; };
async function txt(ctx, s, font) {
  if (!s || !String(s).trim() || !ctx?.text) return null;
  const t = await ctx.text(String(s), font);
  const d = (t?.d || []).filter(Boolean); if (!d.length) return null;
  return bboxOf(d) ? d : null;
}
async function words(ctx, s, font, box) { const d = await txt(ctx, s, font); return d ? fitArt(d, box) : []; }
const CONNECTED = /[֐-ࣿיִ-ﻼ]/; // Hebrew, Arabic, Syriac, Thaana...: letters join, never split a word

// ---------------- lace by masks ----------------
// Openings inside `regionDs` (optionally shrunk by `inset` mm): everything there that is not wood is cut out.
// Wood thinner than about 1.9 mm goes, loose bits get a 2.3 mm bridge, and the piece stays in one.
function lace(regionDs, woodDs, { inset = 0, holes = [], keep = [], res = 10, px = 1.5e6 } = {}) {
  const b = bboxOf(regionDs), pad = 4;
  const cv = Canvas.fit(b.x0 - pad, b.y0 - pad, b.x1 + pad, b.y1 + pad, res, px), { W, H, r } = cv;
  let reg = cv.m(regionDs);
  if (inset > 0) reg = M.erode(reg, W, H, inset * r);
  let wood = cv.or(cv.sub(cv.m(woodDs), cv.m(holes)), M.not(reg));
  if (keep.length) wood = cv.or(wood, cv.m(keep)); // wood the holes (veins) must not cut into: spines round the slots
  wood = cv.or(cv.and(M.open(wood, W, H, 0.95 * r), reg), M.not(reg));
  wood = cv.finish(wood, [b.x0 - pad + 0.5, b.y0 - pad + 0.5]);
  const fin = cv.and(reg, M.not(wood));
  return M.count(fin) ? cv.trace(fin) : '';
}
// one-piece outline from overlapping shapes (outer edge, holes kept), traced
function solidOutline(ds, keep, res = 10, px = 1.6e6) {
  const b = bboxOf(ds), pad = 3;
  const cv = Canvas.fit(b.x0 - pad, b.y0 - pad, b.x1 + pad, b.y1 + pad, res, px);
  return cv.trace(cv.finish(cv.m(ds), keep || [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]));
}

// engraving drawn as overlapping strokes, made into one outline so crossings don't cancel out
function engUnion(ds, res = 12, px = 1.2e6) {
  ds = ds.filter(Boolean); if (!ds.length) return [];
  const b = bboxOf(ds), cv = Canvas.fit(b.x0 - 2, b.y0 - 2, b.x1 + 2, b.y1 + 2, res, px), m = cv.m(ds);
  return M.count(m) ? [cv.trace(m)] : [];
}

// ---------------- our own little drawings ----------------
// holly leaf from p0 (stalk) to p1 (tip), w wide: pointed spikes with scooped edges between them
function hollyLeaf(p0, p1, w, spikes = 5) {
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
  const hw = t => w / 2 * Math.pow(Math.sin(Math.PI * clamp(t * 0.94 + 0.03, 0, 1)), 0.5);
  const at = (t, q) => [p0[0] + ux * L * t + nx * q, p0[1] + uy * L * t + ny * q];
  const side = sg => {
    const pts = [], tt = Array.from({ length: spikes }, (_, i) => 0.1 + 0.78 * i / (spikes - 1));
    for (let i = 0; i < spikes; i++) {
      pts.push(at(tt[i] + 0.04, sg * hw(tt[i]) * 1.28));
      if (i + 1 < spikes) for (let j = 1; j < 6; j++) { const s = j / 6, t = lerp(tt[i], tt[i + 1], s); pts.push(at(t, sg * hw(t) * (1.1 - 0.4 * Math.sin(Math.PI * s)))); }
    }
    return pts;
  };
  return P([at(-0.02, 0), ...side(1), at(1.04, 0), ...side(-1).reverse()]);
}
// a thin tapered slit (a leaf's middle vein), w wide at p0
function vein(p0, p1, w) {
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1], L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
  return P([[p0[0] + nx * w / 2, p0[1] + ny * w / 2], [p1[0] + nx * w * 0.3, p1[1] + ny * w * 0.3], [p1[0] + dx / L * w * 0.4, p1[1] + dy / L * w * 0.4], [p1[0] - nx * w * 0.3, p1[1] - ny * w * 0.3], [p0[0] - nx * w / 2, p0[1] - ny * w / 2]]);
}
// poinsettia: n pointed petals around a centre with little dots
function poinsettia(cx, cy, r, a0 = -Math.PI / 2, n = 6, veins = null) {
  const out = [];
  for (let k = 0; k < n; k++) {
    const a = a0 + k * 2 * Math.PI / n, ca = Math.cos(a), sa = Math.sin(a), w = r * 0.34;
    const pt = (t, o) => [cx + ca * t - sa * o, cy + sa * t + ca * o];
    out.push(P(spline([pt(r * 0.12, 0), pt(r * 0.45, -w / 2), pt(r * 0.8, -w * 0.28), pt(r, 0)], 4).concat(spline([pt(r, 0), pt(r * 0.8, w * 0.28), pt(r * 0.45, w / 2), pt(r * 0.12, 0)], 4).slice(1, -1))));
    if (veins && w > 7) veins.push(vein(pt(r * 0.3, 0), pt(r * 0.8, 0), 1.2));
    const b = a + Math.PI / n, cb = Math.cos(b), sb = Math.sin(b), w2 = r * 0.24, q = (t, o) => [cx + cb * t - sb * o, cy + sb * t + cb * o];
    out.push(P([q(r * 0.15, 0), q(r * 0.38, -w2 / 2), q(r * 0.62, 0), q(r * 0.38, w2 / 2)]));
  }
  out.push(C(cx, cy, r * 0.22));
  if (veins && r > 14) for (let k = 0; k < 5; k++) { const a = a0 + Math.PI / 5 + k * 2 * Math.PI / 5; veins.push(C(cx + Math.cos(a) * r * 0.1, cy + Math.sin(a) * r * 0.1, 0.9)); }
  return out;
}
const heartPts = (cx, cy, s, a = 0, n = 40) => rotPts(Array.from({ length: n }, (_, i) => {
  const t = 2 * Math.PI * i / n, x = 16 * Math.pow(Math.sin(t), 3), y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
  return [cx + x * s / 34, cy + (y + 2) * s / 34];
}), a, cx, cy);

// ================= EXACT DISC OUTLINES =================
// A circle (centre c, radius r) with rectangular notches cut in from the rim and bumps added on it.
// notches: { a (direction, radians, y down), hw (half width), rin (inner radius) }
// tabs: { a, hw, rout } a straight tab sticking out to rout; loop: { a, hw, ro, cy } a neck up to a round loop
function discOutline(c, r, { notches = [], tabs = [], loop = null } = {}) {
  const feats = [];
  for (const n of notches) feats.push({ ...n, kind: 'n', da: Math.asin(Math.min(0.99, n.hw / r)) });
  for (const t of tabs) feats.push({ ...t, kind: 't', da: Math.asin(Math.min(0.99, t.hw / r)) });
  if (loop) feats.push({ ...loop, kind: 'l', da: Math.asin(Math.min(0.99, loop.hw / r)) });
  const norm = a => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  feats.forEach(f => { f.a = norm(f.a); });
  feats.sort((p, q) => p.a - q.a);
  const out = [], N = 220;
  const at = (a, rr, off = 0) => [c[0] + rr * Math.cos(a) - off * Math.sin(a), c[1] + rr * Math.sin(a) + off * Math.cos(a)];
  // walk the rim from the first feature's end round to its start, putting every feature in on the way
  let a = feats.length ? feats[0].a + feats[0].da : 0;
  const order = feats.length ? [...feats.slice(1), feats[0]] : [];
  for (const f of order) {
    let a1 = f.a - f.da; while (a1 < a) a1 += 2 * Math.PI;
    const n = Math.max(1, Math.ceil((a1 - a) / (2 * Math.PI) * N));
    for (let i = 0; i <= n; i++) out.push(at(a + (a1 - a) * i / n, r));
    const ro = Math.sqrt(r * r - f.hw * f.hw);
    if (f.kind === 'n') out.push(at(f.a, ro, -f.hw), at(f.a, f.rin, -f.hw), at(f.a, f.rin, f.hw), at(f.a, ro, f.hw));
    else if (f.kind === 't') out.push(at(f.a, ro, -f.hw), at(f.a, f.rout, -f.hw), at(f.a, f.rout, f.hw), at(f.a, ro, f.hw));
    else { // neck and loop round: the loop's centre sits at distance f.cy, radius f.ro
      const b = Math.asin(Math.min(0.99, f.hw / f.ro)), lc = f.cy;
      out.push(at(f.a, ro, -f.hw));
      const yN = lc - f.ro * Math.cos(b);
      out.push(at(f.a, yN, -f.hw));
      for (let i = 1; i < 30; i++) { const ph = -b - (2 * Math.PI - 2 * b) * i / 30; out.push(at(f.a, lc - f.ro * Math.cos(ph), f.ro * Math.sin(ph))); }
      out.push(at(f.a, yN, f.hw), at(f.a, ro, f.hw));
    }
    a = f.a + f.da;
  }
  if (!feats.length) for (let i = 0; i < N; i++) out.push(at(2 * Math.PI * i / N, r));
  return out;
}

// lace snowflake as wood strokes (w wide): six arms reaching r, side branches, a hexagon ring round the hub.
// variant 0: straight branches with little diamonds; 1: forked tips and round beads; 2: feathery, three pairs
function laceSnow(cx, cy, r, w, v = 0, a0 = -Math.PI / 2) {
  const out = [], hub = r * 0.2;
  const hex = Array.from({ length: 6 }, (_, k) => [cx + hub * Math.cos(a0 + Math.PI / 6 + k * Math.PI / 3), cy + hub * Math.sin(a0 + Math.PI / 6 + k * Math.PI / 3)]);
  out.push(...stroke([...hex, hex[0]], w));
  if (v === 1) out.push(C(cx, cy, Math.max(w * 0.9, hub * 0.45)));
  for (let k = 0; k < 6; k++) {
    const a = a0 + k * Math.PI / 3, ca = Math.cos(a), sa = Math.sin(a), at = (d, o = 0) => [cx + ca * d - sa * o, cy + sa * d + ca * o];
    out.push(...stroke([at(0), at(r)], w));
    const br = v === 2 ? [[0.34, 0.26], [0.52, 0.22], [0.7, 0.15]] : v === 1 ? [[0.42, 0.3], [0.66, 0.2]] : [[0.4, 0.32], [0.64, 0.22]];
    for (const [d, L] of br) for (const sg of [-1, 1]) {
      const b = a + sg * (v === 2 ? 0.75 : Math.PI / 3), p0 = at(r * d), p1 = [p0[0] + Math.cos(b) * r * L, p0[1] + Math.sin(b) * r * L];
      if (v === 2) { const m = [lerp(p0[0], p1[0], 0.55) + Math.cos(a) * r * 0.04, lerp(p0[1], p1[1], 0.55) + Math.sin(a) * r * 0.04]; out.push(...stroke(spline([p0, m, p1], 4), w * 0.92)); }
      else out.push(...stroke([p0, p1], w * 0.92));
      if (v === 0) { const q = r * L * 0.22; out.push(P([[p1[0] + Math.cos(b) * q, p1[1] + Math.sin(b) * q], [p1[0] - Math.sin(b) * q * 0.8, p1[1] + Math.cos(b) * q * 0.8], [p1[0] - Math.cos(b) * q * 0.6, p1[1] - Math.sin(b) * q * 0.6], [p1[0] + Math.sin(b) * q * 0.8, p1[1] - Math.cos(b) * q * 0.8]])); }
      if (v === 1) out.push(C(p1[0], p1[1], Math.max(w * 0.75, r * 0.045)));
    }
    if (v === 1) for (const sg of [-1, 1]) { const b = a + sg * 0.5, p0 = at(r * 0.84); out.push(...stroke([p0, [p0[0] + Math.cos(b) * r * 0.16, p0[1] + Math.sin(b) * r * 0.16]], w * 0.9)); }
    if (v === 0) { const q = r * 0.09; out.push(P([at(r * 0.84 - q), at(r * 0.84, -q * 0.8), at(r * 0.84 + q * 1.2), at(r * 0.84, q * 0.8)])); }
    if (v === 2) out.push(C(...at(r * 0.24), Math.max(w * 0.7, r * 0.04)));
  }
  return out;
}

// pieces of art (wood) for a quarter window: corner at q0, the window runs along unit directions du (along the
// spine side) and dv (along the bar side) out to radius rho (measured from the disc centre c)
function quarterArt(kind, c, du, dv, rho, i = 0, veins = null) {
  const ri = rho / (1 + Math.SQRT2), dg = [(du[0] + dv[0]) / Math.SQRT2, (du[1] + dv[1]) / Math.SQRT2];
  const at = (s, o = 0) => [c[0] + dg[0] * s + (-dg[1]) * o, c[1] + dg[1] * s + dg[0] * o];
  const ang = Math.atan2(dg[1], dg[0]);
  if (kind === 'holly') {
    // two leaves either side of the diagonal out to the rim, three berries where their stalks meet
    const lw = rho * 0.4, br = Math.max(2.5, rho * 0.08), out = [hollyLeaf(at(rho * 0.3), at(rho + 1.5), lw, 4)];
    if (veins && lw > 9) veins.push(vein(at(rho * 0.4), at(rho * 0.86), 1.3));
    const bc = at(rho * 0.28);
    for (const [s2, o2] of [[0, 0], [-1.2, 1.5], [-1.2, -1.5]]) out.push(C(bc[0] + dg[0] * br * s2 - dg[1] * br * o2, bc[1] + dg[1] * br * s2 + dg[0] * br * o2, br));
    return out;
  }
  if (kind === 'snowflake') return laceSnow(...at(ri * Math.SQRT2), ri * 1.2, Math.max(2.6, ri * 0.07), i % 3, ang + Math.PI / 4);
  if (kind === 'poinsettia') return poinsettia(...at(ri * Math.SQRT2), ri * 1.25, ang, 6, veins);
  if (kind === 'stars') return [P(starPts(5, ri * 1.05, ri * 0.46, ...at(ri * Math.SQRT2), ang))];
  if (kind === 'hearts') { const p = at(ri * Math.SQRT2); return [P(heartPts(p[0], p[1], ri * 2.05, ang - Math.PI / 2))]; }
  return [];
}

// ================= 3D BALL ORNAMENT =================
// n upright discs share the vertical axis: disc k keeps one stretch of the axis (slots above and below it), so
// they slide together along the axis. A lace ring goes round the middle in two halves, through notches.
function discArt(o, R, rw, k, veins = []) {
  const ri = R - rw, c = [R, R], out = [];
  const pat = o.pattern === 'name' ? 'snowflake' : o.pattern;
  if (pat === 'snowflake') {
    out.push(...laceSnow(R, R, ri + 1, Math.max(2.7, ri * 0.05), k % 3));
  } else if (pat === 'plain') {
    const w = Math.max(2.8, R * 0.05);
    out.push(C(R, R, ri * 0.55 + w / 2) + Prev(arcPts(R, R, ri * 0.55 - w / 2, ri * 0.55 - w / 2, 0, 2 * Math.PI, 72).slice(0, -1)));
  } else if (pat === 'stars') {
    const big = starPts(5, ri + 1, ri * 0.42, R, R), bw = Math.max(2.8, ri * 0.07);
    out.push(P(big) + Prev(offsetPoly(big, -bw)), P(starPts(5, ri * 0.34, ri * 0.15, R, R)));
    for (let j = 0; j < 5; j++) {
      const a = -Math.PI / 2 + Math.PI / 5 + j * 2 * Math.PI / 5, rs = ri * 0.2, d = ri * 0.79;
      out.push(P(starPts(5, rs * 1.25, rs * 0.55, R + Math.cos(a) * d, R + Math.sin(a) * d, a)));
      out.push(...stroke([[R + Math.cos(a) * ri * 0.4, R + Math.sin(a) * ri * 0.4], [R + Math.cos(a) * d, R + Math.sin(a) * d]], Math.max(2.6, ri * 0.05)));
    }
  } else if (pat === 'hearts') {
    for (let j = 0; j < 4; j++) {
      const a = Math.PI / 4 + j * Math.PI / 2, d = ri * 0.52, s = ri * 0.82, cx = R + Math.cos(a) * d, cy = R + Math.sin(a) * d;
      const hp = heartPts(cx, cy, s, a - Math.PI / 2 + Math.PI), w = Math.max(2.7, ri * 0.07);
      out.push(P(hp) + Prev(offsetPoly(hp, -w)));
      out.push(P(heartPts(cx, cy, s * 0.34, a - Math.PI / 2 + Math.PI)));
    }
    if (o.ring !== 'ring') for (const sg of [-1, 1]) out.push(P(heartPts(R + sg * ri * 0.86, R, ri * 0.3, sg * Math.PI / 2)));
  } else if (pat === 'holly') {
    const dirs = [[1, 0], [0, -1], [-1, 0], [0, 1]];
    for (let j = 0; j < 4; j++) out.push(...quarterArt('holly', c, dirs[j], dirs[(j + 1) % 4], ri, j, veins));
  }
  return out;
}
// ring half art: cells between the spokes, a little motif in each (or a zigzag lattice on a narrow ring)
function ringArt(o, R, Ri, spokes) {
  const out = [], mid = (R + Ri) / 2, wr = R - Ri, bw = Math.max(2.6, wr * 0.13), cr = (wr - 2 * bw) / 2 + 1, sw = 2.6;
  const pat = o.pattern === 'name' ? 'snowflake' : o.pattern;
  const sp = spokes.slice().sort((a, b) => a - b), edges = [0, ...sp, Math.PI];
  const at = (a, r) => [R + r * Math.cos(a), R - r * Math.sin(a)];
  for (let i = 0; i + 1 < edges.length; i++) {
    const g0 = i ? (o.t + 5.4) / 2 / mid : 1.6 / mid, g1 = i + 1 < edges.length - 1 ? (o.t + 5.4) / 2 / mid : 1.6 / mid;
    const a0 = edges[i] + g0, a1 = edges[i + 1] - g1, span = (a1 - a0) * mid;
    if (pat === 'plain') { const n = Math.max(1, Math.round(span / (wr * 1.6))); for (let j = 1; j < n; j++) { const a = a0 + (a1 - a0) * j / n; out.push(...stroke([at(a, Ri - 1), at(a, R + 1)], sw)); } continue; }
    if (cr < 6.5) {
      // zigzag: struts from band to band, a small dot at each turn
      const n = Math.max(1, Math.round(span / (wr * 0.9)));
      for (let j = 0; j < n; j++) {
        const aa = a0 + (a1 - a0) * j / n, ab = a0 + (a1 - a0) * (j + 0.5) / n, ac = a0 + (a1 - a0) * (j + 1) / n;
        out.push(...stroke([at(aa, Ri + bw * 0.5), at(ab, R - bw * 0.5), at(ac, Ri + bw * 0.5)], sw));
      }
      continue;
    }
    const n = Math.max(1, Math.round(span / (cr * 2.6)));
    for (let j = 0; j < n; j++) {
      const a = a0 + (a1 - a0) * (j + 0.5) / n, [x, y] = at(a, mid), up = -a, da = (a1 - a0) / n;
      if (pat === 'snowflake') out.push(...laceSnow(x, y, cr, sw, 0, up));
      else if (pat === 'stars') { const sp5 = starPts(5, cr * 1.08, cr * 0.48, x, y, up); out.push(P(sp5) + Prev(offsetPoly(sp5, -sw * 0.95))); }
      else if (pat === 'hearts') { const hp = heartPts(x, y, cr * 2.1, -a + Math.PI / 2); out.push(P(hp) + Prev(offsetPoly(hp, -sw))); }
      else if (pat === 'holly') { out.push(hollyLeaf(at(a - da * 0.46, mid), at(a + da * 0.1, mid + cr * 0.2), cr * 1.25, 3), hollyLeaf(at(a + da * 0.46, mid), at(a + da * 0.02, mid - cr * 0.25), cr * 1.1, 3), C(...at(a + da * 0.06, mid - cr * 0.05), Math.max(2.2, cr * 0.22))); }
    }
  }
  return out;
}
// the name on a banner across the front disc: words go left and right of the axis (another disc crosses there)
async function nameBanner(o, ctx, R, cy, bh, gap, xMax) {
  const raw = await txt(ctx, o.name, o.font); if (!raw) return [];
  const boxL = { x0: R - xMax, x1: R - gap / 2, y0: cy - bh * 0.34, y1: cy + bh * 0.34 }, boxR = { x0: R + gap / 2, x1: R + xMax, y0: boxL.y0, y1: boxL.y1 };
  const name = String(o.name).trim(), ws = name.split(/\s+/);
  const fitBoth = async (a, b) => { const da = await txt(ctx, a, o.font), db = await txt(ctx, b, o.font); if (!da || !db) return [];
    const ba = bboxOf(da), bb = bboxOf(db), k = Math.min((boxL.x1 - boxL.x0) / ba.w, (boxR.x1 - boxR.x0) / bb.w, (boxL.y1 - boxL.y0) / Math.max(ba.h, bb.h));
    const ya = (boxL.y0 + boxL.y1) / 2;
    return [...moveD(da, boxL.x1 - ba.x1 * k, ya - (ba.y0 + ba.y1) / 2 * k, k), ...moveD(db, boxR.x0 - bb.x0 * k, ya - (bb.y0 + bb.y1) / 2 * k, k)]; };
  if (ws.length > 1) {
    // split at the space nearest the middle (by letters); right-to-left words keep reading order
    let best = 1, bd = Infinity; for (let i = 1; i < ws.length; i++) { const d = Math.abs(ws.slice(0, i).join(' ').length - ws.slice(i).join(' ').length); if (d < bd) { bd = d; best = i; } }
    const a = ws.slice(0, best).join(' '), b = ws.slice(best).join(' ');
    return CONNECTED.test(name) ? fitBoth(b, a) : fitBoth(a, b);
  }
  if (CONNECTED.test(name)) {
    // one joined-up word: it goes whole on the right, a small star on the left
    const d = fitArt(raw, boxR);
    const st = P(starPts(5, bh * 0.26, bh * 0.11, (boxL.x0 + boxL.x1) / 2, cy));
    return [...d, st];
  }
  // one word of separate letters: split the letters in two halves by width
  const bs = raw.map(d => bboxOf([d])), x0 = Math.min(...bs.map(b => b.x0)), x1 = Math.max(...bs.map(b => b.x1)), mx = (x0 + x1) / 2;
  const L = raw.filter((d, i) => (bs[i].x0 + bs[i].x1) / 2 < mx), Rr = raw.filter((d, i) => (bs[i].x0 + bs[i].x1) / 2 >= mx);
  if (!L.length || !Rr.length) return fitArt(raw, { x0: R - xMax, x1: R + xMax, y0: boxL.y0, y1: boxL.y1 });
  const bl = bboxOf(L), br = bboxOf(Rr), H0 = Math.max(bl.y1, br.y1) - Math.min(bl.y0, br.y0);
  const k = Math.min((boxL.x1 - boxL.x0) / bl.w, (boxR.x1 - boxR.x0) / br.w, (boxL.y1 - boxL.y0) / H0), yc = (Math.min(bl.y0, br.y0) + Math.max(bl.y1, br.y1)) / 2;
  return [...moveD(L, boxL.x1 - bl.x1 * k, cy - yc * k, k), ...moveD(Rr, boxR.x0 - br.x0 * k, cy - yc * k, k)];
}
// a bauble cap with a loop: sits on the rim (radius Rb) of the disc it shares a plane with, a slot takes the tab
function capPiece(Rb, t, k, th, label) {
  const cw = clamp(Rb * 0.44, 16, 46), ch = clamp(Rb * 0.2, 9, 22), ro = clamp(Rb * 0.09, 5.2, 9), hole = Math.max(2.2, ro * 0.45);
  const cx = cw / 2 + 1, yR = ro + 1, nw = ro * 0.6, yTop = yR + ro + 1.4, yb = yTop + ch; // yb: bottom of the cap at the axis (top of the rim)
  const yAt = x => yb + Rb - Math.sqrt(Rb * Rb - (x - cx) * (x - cx));
  const sw = (t + 0.2) / 2, sl = th + 0.2, flare = cw * 0.1, b = Math.asin(nw / ro);
  const pts = [[cx - cw / 2 + flare, yTop], [cx - nw, yTop], [cx - nw, yR + ro * Math.cos(b)]];
  for (let i = 1; i < 36; i++) { const ph = -b - (2 * Math.PI - 2 * b) * i / 36; pts.push([cx + ro * Math.sin(ph), yR + ro * Math.cos(ph)]); }
  pts.push([cx + nw, yR + ro * Math.cos(b)], [cx + nw, yTop], [cx + cw / 2 - flare, yTop], [cx + cw / 2, yTop + ch * 0.4]);
  for (let i = 0; i <= 12; i++) { const x = cx + cw / 2 - (cw / 2 - sw) * i / 12; pts.push([x, yAt(x)]); }
  pts.push([cx + sw, yb - sl], [cx - sw, yb - sl]);
  for (let i = 0; i <= 12; i++) { const x = cx - sw - (cw / 2 - sw) * i / 12; pts.push([x, yAt(x)]); }
  pts.push([cx - cw / 2, yTop + ch * 0.4]);
  const p = part('cap', label, cw + 2, yAt(cx + cw / 2) + 0.5, { res: 14 });
  p.cut.push(P(offsetPoly(pts, k / 2)), C(cx, yR, hole - k / 2));
  // engraved bands like a real bauble cap
  for (const f of [0.28, 0.52]) { const y = yTop + ch * f, x0 = cx - cw / 2 + flare * (1 - f) + 1.5, x1 = cx + cw / 2 - flare * (1 - f) - 1.5; p.eng.push(R(x0, y - 0.4, x1, y + 0.4)); }
  p.hang = [cx, yR];
  return { p, cx, yb, cw, ch };
}

async function ball3d(o, ctx) {
  const { t, kerf: k } = o, D = clamp(o.size, 60, 200), Rr = D / 2, n = clamp(Math.round(o.count || 2), 2, 4), parts = [], notes = [], steps = [];
  const rw = clamp(Rr * 0.075, 3, 7), s = t + 0.2 - k, sw = s / 2 + Math.max(2.6, Rr * 0.035);
  const ringOn = o.ring === 'ring', wr = clamp(Rr * 0.22, 9, 26), Ri = Rr - wr, cap = o.top === 'cap';
  const th = clamp(Rr * 0.1, 5, 9), tw = clamp(Rr * 0.1, 6, 12) / 2;
  const loopR = clamp(Rr * 0.09, 5, 9), loopH = loopR * 2 + 3.5;
  const discAng = j => 90 + j * 180 / n; // directions in plan view, degrees (disc 0 faces front)
  // which ring half crosses which disc (ring split along the 0 degree line; half 1 is y > 0)
  const half1 = [];
  for (let j = 0; j < n; j++) for (const a of [discAng(j), discAng(j) + 180]) { const aa = ((a % 360) + 360) % 360; if (aa > 0.5 && aa < 179.5) half1.push(aa * DEG); }
  const discs = [];
  for (let j = 0; j < n; j++) {
    const top = j === 0, topH = top ? (cap ? th : loopH) : 0, cy = Rr + topH, c = [Rr, cy];
    const z0 = Rr - 2 * Rr * (j + 1) / n, z1 = Rr - 2 * Rr * j / n; // the stretch of axis this disc keeps
    const notches = [];
    if (j > 0) notches.push({ a: -Math.PI / 2, hw: (t + 0.2) / 2, rin: z1 - 0.1 });
    if (j < n - 1) notches.push({ a: Math.PI / 2, hw: (t + 0.2) / 2, rin: -z0 - 0.1 });
    if (ringOn) for (const a of [0, Math.PI]) notches.push({ a, hw: (t + 0.2) / 2, rin: Ri - 0.3 });
    const pts = discOutline(c, Rr, { notches, tabs: top && cap ? [{ a: -Math.PI / 2, hw: tw, rout: Rr + th }] : [], loop: top && !cap ? { a: -Math.PI / 2, hw: loopR * 0.62, ro: loopR, cy: Rr + loopR + 1.6 } : null });
    // the middle disc's two halves are held together only by the stretch of axis it keeps
    const p = part(`disc-${j + 1}`, `Disc ${j + 1}${top ? (cap ? ' (top, tab for the cap)' : ' (top, loop)') : ''}`, 2 * Rr, 2 * Rr + topH, { res: 12, main: top });
    p.cut.push(P(offsetPoly(pts, k / 2)));
    if (top && !cap) { p.cut.push(C(Rr, cy - Rr - loopR - 1.6, Math.max(2.2, loopR * 0.45) - k / 2)); p.hang = [Rr, cy - Rr - loopR - 1.6]; }
    // lace: wood = spine, (equator bar), art; everything else inside the rim band is cut out
    const named = top && o.pattern === 'name' && lines(o.name).length;
    const bh = clamp(Rr * 0.36, 13, 40);
    const key = `b3|${o.ring}|${o.pattern}|${o.pattern === 'snowflake' || o.pattern === 'name' ? j % 3 : 0}|${Rr}|${t}|${k}|${ringOn}|${named ? 1 : 0}`;
    const holes = cached(key, () => {
      const veins = [], wood = [R(Rr - sw, -2, Rr + sw, 2 * Rr + 2), ...discArt(o, Rr, rw, j, veins)];
      if (ringOn) wood.push(R(-2, Rr - s / 2 - 2.7, 2 * Rr + 2, Rr + s / 2 + 2.7));
      if (named) wood.push(P(roundPts([[0, Rr - bh / 2], [2 * Rr, Rr - bh / 2], [2 * Rr, Rr + bh / 2], [0, Rr + bh / 2]], 3, 4)));
      return lace([C(Rr, Rr, Rr - rw)], wood, { res: 10, holes: veins, keep: [wood[0], ...(ringOn ? [R(-2, Rr - s / 2 - 2.7, 2 * Rr + 2, Rr + s / 2 + 2.7)] : [])] });
    });
    if (holes) p.cut.push(cy === Rr ? holes : moveD([holes], 0, cy - Rr)[0]);
    if (named) {
      const xMax = Math.sqrt(Math.max(1, (Rr - rw) ** 2 - (bh / 2) ** 2)) - 3;
      p.eng.push(...await nameBanner(o, ctx, Rr, cy, bh, s + 6, ringOn ? Math.min(xMax, Ri - 3) : xMax));
      for (const yy of [cy - bh / 2 + 1.8, cy + bh / 2 - 1.8]) { p.eng.push(R(Rr - xMax + 1, yy - 0.3, Rr - s / 2 - 3, yy + 0.3), R(Rr + s / 2 + 3, yy - 0.3, Rr + xMax - 1, yy + 0.3)); }
    }
    discs.push({ p, cy, ang: discAng(j) * DEG, topH });
    parts.push(p);
  }
  const rings = [];
  if (ringOn) {
    // half ring: outer radius R, inner Ri, solid spokes where the discs pass, plain bands inside and out
    const pts = [...arcPts(Rr, Rr, Rr, Rr, Math.PI, 2 * Math.PI, 90), ...arcPts(Rr, Rr, Ri, Ri, 2 * Math.PI, Math.PI, 70)];
    const keyR = `b3r|${o.pattern}|${Rr}|${t}|${k}|${n}`;
    const holes = cached(keyR, () => {
      const bw = Math.max(2.6, wr * 0.13), wood = [];
      wood.push(C(Rr, Rr, Ri + bw) + Prev(arcPts(Rr, Rr, Ri - 1, Ri - 1, 0, 2 * Math.PI, 80).slice(0, -1)));
      wood.push(C(Rr, Rr, Rr + 2) + Prev(arcPts(Rr, Rr, Rr - bw, Rr - bw, 0, 2 * Math.PI, 90).slice(0, -1)));
      for (const a of [...half1, 0, Math.PI]) { const ca = Math.cos(a), sa = -Math.sin(a), hw = (t + 5.4) / 2;
        wood.push(P([[Rr + ca * (Ri - 2) + sa * hw, Rr + sa * (Ri - 2) - ca * hw], [Rr + ca * (Rr + 2) + sa * hw, Rr + sa * (Rr + 2) - ca * hw], [Rr + ca * (Rr + 2) - sa * hw, Rr + sa * (Rr + 2) + ca * hw], [Rr + ca * (Ri - 2) - sa * hw, Rr + sa * (Ri - 2) + ca * hw]])); }
      wood.push(...ringArt(o, Rr, Ri, half1));
      return lace([P(pts)], wood, { res: 10 });
    });
    for (const h of [1, 2]) {
      const p = part(`ring-${h}`, `Ring half ${h}`, 2 * Rr, Rr, { res: 12 });
      p.cut.push(P(offsetPoly(pts, k / 2)));
      if (holes) p.cut.push(holes);
      rings.push(p); parts.push(p);
    }
  }
  let capInfo = null;
  if (cap) { capInfo = capPiece(Rr, t, k, th, 'Bauble cap with loop'); parts.push(capInfo.p); }
  // ---- finished look: quarters of every disc, drawn far to near, the lower ones, the ring, then the upper ones
  const az = o.pattern === 'name' && lines(o.name).length ? -80 : 32, el = 20, cam = [Math.sin(az * DEG) * Math.cos(el * DEG), Math.cos(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG)];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const low = [], high = [];
  for (const d of discs) {
    const u = [Math.cos(d.ang), Math.sin(d.ang), 0], base = { name: d.p.name, o: [-Rr * u[0], -Rr * u[1], d.cy], u, v: [0, 0, -1] };
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const clip = [sx < 0 ? -2 : Rr, sz > 0 ? -2 : d.cy, sx < 0 ? Rr : 2 * Rr + 2, sz > 0 ? d.cy : d.cy + Rr + 2];
      const key = dot([u[0] * sx * Rr / 2, u[1] * sx * Rr / 2, sz * Rr / 2], cam);
      const shade = 0.16 - 0.14 * Math.abs(Math.cos(d.ang - (90 - az) * DEG)) + (sz < 0 ? 0.06 : 0);
      (sz < 0 ? low : high).push({ ...base, clip, key, shade: f2(shade) });
    }
  }
  // the ring in quarters, so the far part goes behind the discs and the near part in front
  const faces = [...low, ...high];
  if (ringOn) {
    const rm = (Rr + Ri) / 2 * 0.7071;
    for (const [nm, o3, u, v, sy] of [['ring-1', [-Rr, Rr, t / 2], [1, 0, 0], [0, -1, 0], 1], ['ring-2', [Rr, -Rr, t / 2], [-1, 0, 0], [0, 1, 0], -1]])
      for (const sx of [-1, 1]) faces.push({ name: nm, o: o3, u, v, shade: 0.04, clip: [sx < 0 ? -2 : Rr, -2, sx < 0 ? Rr : 2 * Rr + 2, Rr + 2], key: dot([sy * sx * rm, sy * rm, 0], cam) });
  }
  faces.sort((a, b) => a.key - b.key);
  if (capInfo) faces.push({ name: 'cap', o: [-capInfo.cx, 0, Rr + capInfo.yb], u: [1, 0, 0], v: [0, 0, -1], shade: 0.05 });
  const view = { kind: 'iso', az, el, t, faces };
  // ---- words
  notes.push(`Ball ${Math.round(D)} mm across, ${n} upright discs${ringOn ? ' and a lace ring in two halves' : ''}${cap ? ' and a bauble cap' : ''}. Slots are ${f2(t + 0.2)} mm wide once cut.`);
  notes.push('Cut it in 3 mm birch plywood or MDF; thinner wood looks finer but the lace gets fragile under 2.5 mm.');
  steps.push('Cut all pieces. Keep the discs in order: disc 1 has the ' + (cap ? 'tab' : 'loop') + ' on top.');
  if (n === 2) steps.push('Slide disc 2 (slot at the top) down onto disc 1 (slot at the bottom) until the centres meet.');
  else steps.push(`Hold disc 1 by its ${cap ? 'tab' : 'loop'}. Slide the other discs on from below in order (2, then ${n === 3 ? '3' : '3 and 4'}): each one's top slot runs up along the axis until it meets the one before. Turn them so they stand evenly apart.`);
  if (ringOn) steps.push('Slide the two ring halves in from the front and the back: they go into the notches round the middle of every disc and meet at the sides.');
  if (cap) steps.push('Push the bauble cap down onto the tab on top, its slot across the tab.');
  steps.push('A small drop of wood glue at the slots keeps it together for years. Hang it by the loop with a ribbon.');
  return { parts, notes, steps, view, sizeText: `Ball <b>${Math.round(D)} mm</b> across`, warnings: [] };
}

// ================= HALF-DISC BALL =================
// Four halves in two upright planes. The front pair meets a little below the middle, the side pair a little
// above, so near the axis each half crosses the other plane: every half keeps one stretch of the axis and
// they slide together along it (front top, side top, side bottom, front bottom).
// rim walk from angle a0 to a1 (radians, y down, a1 > a0), with notches / tab / loop at their angles
function arcWalk(c, r, a0, a1, feats = []) {
  const out = [], N = 220, at = (a, rr, off = 0) => [c[0] + rr * Math.cos(a) - off * Math.sin(a), c[1] + rr * Math.sin(a) + off * Math.cos(a)];
  const fs = feats.map(f => { let a = f.a; while (a < a0) a += 2 * Math.PI; while (a > a1) a -= 2 * Math.PI; return { ...f, a, da: Math.asin(Math.min(0.99, f.hw / r)) }; }).sort((p, q) => p.a - q.a);
  let a = a0;
  const rim = b => { const n = Math.max(1, Math.ceil((b - a) / (2 * Math.PI) * N)); for (let i = 0; i <= n; i++) out.push(at(a + (b - a) * i / n, r)); };
  for (const f of fs) {
    rim(f.a - f.da);
    const ro = Math.sqrt(r * r - f.hw * f.hw);
    if (f.kind === 'n') out.push(at(f.a, ro, -f.hw), at(f.a, f.rin, -f.hw), at(f.a, f.rin, f.hw), at(f.a, ro, f.hw));
    else if (f.kind === 't') out.push(at(f.a, ro, -f.hw), at(f.a, f.rout, -f.hw), at(f.a, f.rout, f.hw), at(f.a, ro, f.hw));
    else {
      const b = Math.asin(Math.min(0.99, f.hw / f.ro)), lc = f.cy, yN = lc - f.ro * Math.cos(b);
      out.push(at(f.a, ro, -f.hw), at(f.a, yN, -f.hw));
      for (let i = 1; i < 30; i++) { const ph = -b - (2 * Math.PI - 2 * b) * i / 30; out.push(at(f.a, lc - f.ro * Math.cos(ph), f.ro * Math.sin(ph))); }
      out.push(at(f.a, yN, f.hw), at(f.a, ro, f.hw));
    }
    a = f.a + f.da;
  }
  rim(a1);
  return out;
}
// a disc segment: the part of the disc (centre c, radius r) above (upper) or below the line z = zc (z up = cy - y),
// its flat edge optionally notched at the axis up to height zn
function segment(c, r, zc, upper, { feats = [], flatNotch = null, hw = 1.6 } = {}) {
  const b = Math.asin(clamp(-zc / r, -0.99, 0.99)), yf = c[1] - zc, w0 = Math.sqrt(r * r - zc * zc), cx = c[0];
  const pts = upper ? arcWalk(c, r, Math.PI - b, 2 * Math.PI + b, feats) : arcWalk(c, r, b, Math.PI - b, feats);
  // the walk ends at the right end (upper) or the left end (lower) of the flat edge; go back along it
  const dir = upper ? -1 : 1;
  pts.push([cx - dir * w0, yf]);
  if (flatNotch != null) { const yn = c[1] - flatNotch; pts.push([cx - dir * hw, yf], [cx - dir * hw, yn], [cx + dir * hw, yn], [cx + dir * hw, yf]); }
  pts.push([cx + dir * w0, yf]);
  return pts;
}
async function halfball(o) {
  const { t, kerf: k } = o, D = clamp(o.size, 60, 200), Rr = D / 2, parts = [], notes = [], steps = [];
  const rw = clamp(Rr * 0.075, 3, 7), s = t + 0.2 - k, sw = s / 2 + Math.max(2.6, Rr * 0.035), bw = Math.max(3.2, Rr * 0.06);
  const e = clamp(Rr * 0.06, 2.5, 5), m = (Rr - e) / 2, cap = o.top === 'cap';
  const th = clamp(Rr * 0.1, 5, 9), tw = clamp(Rr * 0.1, 6, 12) / 2, loopR = clamp(Rr * 0.09, 5, 9), loopH = loopR * 2 + 3.5;
  // name, plane, flat edge height, upper?, slot (from the flat edge: f, or from the rim: r) ending at height zs
  const defs = [
    { name: 'front-top', label: 'Front top half (' + (cap ? 'tab' : 'loop') + ')', plane: 0, zc: -e, up: true, slot: 'f', zs: m + 0.1 },
    { name: 'side-top', label: 'Side top half', plane: 1, zc: e, up: true, slot: 'r', zs: m - 0.1 },
    { name: 'side-bottom', label: 'Side bottom half', plane: 1, zc: e, up: false, slot: 'r', zs: -m + 0.1 },
    { name: 'front-bottom', label: 'Front bottom half', plane: 0, zc: -e, up: false, slot: 'f', zs: -m - 0.1 },
  ];
  const pieces = [];
  for (const [i, d] of defs.entries()) {
    const top = i === 0, topH = top ? (cap ? th : loopH) : 0;
    const h = d.up ? Rr - d.zc + topH : Rr + d.zc, cy = d.up ? Rr + topH : d.zc, c = [Rr, cy];
    const feats = [];
    if (d.slot === 'r') feats.push({ kind: 'n', a: d.up ? -Math.PI / 2 : Math.PI / 2, hw: (t + 0.2) / 2, rin: Math.abs(d.zs) });
    if (top && cap) feats.push({ kind: 't', a: -Math.PI / 2, hw: tw, rout: Rr + th });
    if (top && !cap) feats.push({ kind: 'l', a: -Math.PI / 2, hw: loopR * 0.62, ro: loopR, cy: Rr + loopR + 1.6 });
    const pts = segment(c, Rr, d.zc, d.up, { feats, flatNotch: d.slot === 'f' ? d.zs : null, hw: (t + 0.2) / 2 });
    const p = part(d.name, d.label, 2 * Rr, h, { res: 12, main: top });
    p.cut.push(P(offsetPoly(pts, k / 2)));
    if (top && !cap) { p.cut.push(C(Rr, cy - Rr - loopR - 1.6, Math.max(2.2, loopR * 0.45) - k / 2)); p.hang = [Rr, cy - Rr - loopR - 1.6]; }
    // lace: two windows either side of the spine, above (or below) the flat bar
    const key = `hb|${o.pattern}|${Rr}|${t}|${k}|${d.zc}|${d.up}`;
    const holes = cached(key, () => {
      const cc = [Rr, Rr], yb = Rr - d.zc + (d.up ? -bw : bw), zb = Rr - yb; // inner edge of the flat bar (local frame, centre at Rr, Rr)
      const ri = Rr - rw, b = Math.asin(clamp(-zb / ri, -0.99, 0.99));
      const reg = d.up ? arcPts(Rr, Rr, ri, ri, Math.PI - b, 2 * Math.PI + b, 90) : arcPts(Rr, Rr, ri, ri, b, Math.PI - b, 90);
      const veins = [], wood = [R(Rr - sw, -2, Rr + sw, 2 * Rr + 2)];
      const corner = [Rr, yb], rho = ri - Math.abs(zb) * 0.75;
      for (const sx of [-1, 1]) wood.push(...quarterArt(o.pattern, corner, [0, d.up ? -1 : 1], [sx, 0], rho, (sx > 0 ? 1 : 0) + i, veins));
      void cc;
      return lace([P(reg)], wood, { res: 10, holes: veins, keep: [wood[0]] });
    });
    if (holes) p.cut.push(cy === Rr ? holes : moveD([holes], 0, cy - Rr)[0]);
    parts.push(p); pieces.push({ p, d, cy });
  }
  let capInfo = null;
  if (cap) { capInfo = capPiece(Rr, t, k, th, 'Bauble cap with loop'); parts.push(capInfo.p); }
  // ---- finished look
  const az = 32, el = 20, cam = [Math.sin(az * DEG) * Math.cos(el * DEG), Math.cos(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG)];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const angs = [90 * DEG, 180 * DEG], faces = [];
  for (const { p, d, cy } of pieces) {
    const a = angs[d.plane], u = [Math.cos(a), Math.sin(a), 0], zm = d.up ? (Rr + d.zc) / 2 : (d.zc - Rr) / 2;
    for (const sx of [-1, 1]) {
      const clip = [sx < 0 ? -2 : Rr, -2, sx < 0 ? Rr : 2 * Rr + 2, p.h + 2];
      const key = dot([u[0] * sx * Rr / 2, u[1] * sx * Rr / 2, zm], cam);
      faces.push({ name: p.name, o: [-Rr * u[0], -Rr * u[1], cy], u, v: [0, 0, -1], clip, key, shade: f2(0.16 - 0.14 * Math.abs(Math.cos(a - (90 - az) * DEG)) + (d.up ? 0 : 0.05)) });
    }
  }
  faces.sort((a, b) => a.key - b.key);
  if (capInfo) { const a = angs[1], u = [Math.cos(a), Math.sin(a), 0]; faces.push({ name: 'cap', o: [-capInfo.cx * u[0], -capInfo.cx * u[1], Rr + capInfo.yb], u, v: [0, 0, -1], shade: 0.05 }); }
  const view = { kind: 'iso', az, el, t, faces };
  notes.push(`Ball ${Math.round(D)} mm across from four half discs${cap ? ' and a bauble cap' : ''}. Slots are ${f2(t + 0.2)} mm wide once cut.`);
  notes.push('The front halves meet a little below the middle and the side halves a little above it: that is what locks them.');
  steps.push('Cut all pieces.', `Hold the front top half by its ${cap ? 'tab' : 'loop'}. Push the side top half up into its slot from below (the side half's slot opens at its curved top).`,
    'Push the side bottom half up the same slot until its flat edge meets the side top half.', 'Slide the front bottom half up from below: its slot takes the side bottom half, and its flat edge meets the front top half.');
  if (cap) steps.push('Push the bauble cap down onto the tab on top.');
  steps.push('A small drop of wood glue at the slots keeps it together. Hang it by the loop with a ribbon.');
  return { parts, notes, steps, view, sizeText: `Ball <b>${Math.round(D)} mm</b> across`, warnings: [] };
}

// ================= SLEIGH WITH REINDEER =================
// Two ornate sides (curly runners, scrolls, fretwork), a seat box between them (bottom, dash, back, seat and
// seat front, finger-jointed, every plate's end tabs through the sides), cross bars with tenons through the
// struts, a pole that half-laps onto the front bar and steps down onto a track, and 1 to 4 reindeer that stand
// on the track with a tab under each pair of hooves.

// a plate between the sides: u across (0..W, end tabs out to -t and W + t), v down its depth (0..D).
// top / bot edge: 'plain', 'A' or 'B' (corner fingers: the corner strip v in [0, t] is kept on even (A) or odd (B)
// segments), 'T' (tabs t long out of the edge on odd segments, into slots of the plate it stands on), or
// { arch: h } for a raised curve on top. ends: [a, b] stretches of v with a tab through each side.
// rows: v of slot rows (t deep) for the T tabs of another plate. Drawn exact, grown by half the kerf.
function plate5(name, label, { W, D, t, k, n, top = 'plain', bot = 'plain', ends = [], rows = [] }) {
  const seg = i => [W * i / n, W * (i + 1) / n], keep = (type, i) => type === 'A' ? i % 2 === 0 : type === 'B' ? i % 2 === 1 : true;
  const hA = top?.arch || 0, pts = [];
  // top edge, left to right
  if (hA) for (let i = 0; i <= 24; i++) { const s = i / 24; pts.push([W * s, -hA * Math.sin(Math.PI * s) ** 0.8]); }
  else for (let i = 0; i < n; i++) { const [a, b] = seg(i), v = top === 'T' ? (i % 2 ? -t : 0) : keep(top, i) ? 0 : t; pts.push([a, v], [b, v]); }
  for (const [a, b] of ends) pts.push([W, a], [W + t, a], [W + t, b], [W, b]);
  for (let i = n - 1; i >= 0; i--) { const [a, b] = seg(i), v = bot === 'T' ? (i % 2 ? D + t : D) : keep(bot, i) ? D : D - t; pts.push([b, v], [a, v]); }
  for (const [a, b] of ends.slice().reverse()) pts.push([0, b], [-t, b], [-t, a], [0, a]);
  const clean = pts.filter((p, i) => { const q = pts[(i + 1) % pts.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6; })
    .filter((p, i, a) => { const o = a[(i - 1 + a.length) % a.length], q = a[(i + 1) % a.length]; return Math.abs((p[0] - o[0]) * (q[1] - p[1]) - (p[1] - o[1]) * (q[0] - p[0])) > 1e-9; });
  const outl = offsetPoly(clean, k / 2).map(([x, y]) => [x + t, y + hA]);
  const p = part(name, label, W + 2 * t, D + hA + (bot === 'T' ? t : 0), { res: 10 });
  p.cut.push(P(outl));
  for (const v of rows) for (let i = 1; i < n; i += 2) { const [a, b] = seg(i); p.cut.push(slot(t + (a + b) / 2, hA + v + t / 2, b - a, false, t, k)); }
  p.oy = hA; p.ends = ends;
  return p;
}
const endTabs = (a, b) => { const L = b - a; return L > 46 ? [[a + L * 0.12, a + L * 0.4], [a + L * 0.6, a + L * 0.88]] : [[a + L * 0.2, a + L * 0.8]]; };

// a standing reindeer in a 100 box (hooves at y = 99, antler tips near y = -7), head to the left.
// pose 0 stands, 1 steps out. sc: mm per unit, so legs and antlers can be kept wide enough.
function deerShapes(pose, sc) {
  const lw = Math.max(5.6, 3.8 / sc), aw = Math.max(3.4, 2.9 / sc), S = (pts, w = lw) => stroke(spline(pts, 6), w);
  const out = [E(55, 50, 25, 12.5), E(35, 48.5, 11.5, 13), E(75, 48, 11.5, 12.5), E(76.5, 58, 8.5, 9.5),
    P(splineClosed([[29, 47], [22, 30], [24, 24], [32, 22], [36, 32], [44, 41]], 6)),
    P(splineClosed([[22, 18.5], [29, 18], [33, 23], [29, 28.5], [20, 31], [11, 33.5], [6, 32], [6.5, 28], [12, 24.5]], 6)),
    P([[27, 21], [39, 15], [33.5, 23.5]]), P(splineClosed([[84, 43], [90, 37.5], [93, 40], [88, 47]], 5))];
  const legs = pose ? [[[33, 55], [29, 74], [25.5, 92]], [[40, 55], [44, 74], [47, 92]], [[71, 55], [71, 67], [67, 79], [65, 92]], [[78, 55], [83, 67], [82, 79], [85, 92]]]
    : [[[33, 55], [34, 74], [31.5, 92]], [[40.5, 55], [42.5, 74], [42.5, 92]], [[70.5, 55], [74, 67], [71, 79], [72, 92]], [[78, 55], [82, 67], [79, 79], [80.5, 92]]];
  for (const l of legs) out.push(...S(l));
  const pad = (x0, x1) => P(roundPts([[x0, 91], [x1, 91], [x1, 99], [x0, 99]], 2.2, 4));
  const fx = legs.slice(0, 2).map(l => l[l.length - 1][0]), bx = legs.slice(2).map(l => l[l.length - 1][0]);
  out.push(pad(Math.min(...fx) - lw / 2 - 2, Math.max(...fx) + lw / 2 + 2), pad(Math.min(...bx) - lw / 2 - 2, Math.max(...bx) + lw / 2 + 2));
  // antlers: a near and a far one, each a curved beam with three tines
  out.push(...S([[25, 19.5], [28, 10], [34, 4], [43, 1]], aw), ...S([[28.6, 11], [26, 1.5], [26.5, -5]], aw * 0.95), ...S([[34.5, 4], [36, -3], [35, -8]], aw * 0.95), ...S([[40, 2], [44.5, -3]], aw * 0.9));
  out.push(...S([[21, 20], [18, 11], [13, 5.5], [5.5, 3]], aw), ...S([[17.8, 11], [21, 3], [20.5, -3.5]], aw * 0.95), ...S([[12.5, 5.5], [11.5, -2]], aw * 0.9));
  const padsX = [(Math.min(...fx) + Math.max(...fx)) / 2, (Math.min(...bx) + Math.max(...bx)) / 2];
  const eng = [C(19.5, 23.2, 1.3), E(7.8, 29.6, 1.8, 1.5), ...stroke([[27.5, 41.5], [34, 40.5], [41, 37]], 2.2)];
  for (const [x, y] of [[29.5, 44.3], [35, 43.6], [40.2, 41]]) eng.push(C(x, y, 1.6), R(x - 0.3, y + 1.6, x + 0.3, y + 2.3));
  eng.push(...stroke(spline([[49.5, 38.3], [51.5, 50], [51, 62]], 5), 2.2), R(49.6, 47.6, 53.6, 51.8) + Prev([[50.5, 48.5], [52.7, 48.5], [52.7, 50.9], [50.5, 50.9]]));
  return { wood: out, eng, padsX, padW: [Math.max(...fx) - Math.min(...fx) + lw + 4, Math.max(...bx) - Math.min(...bx) + lw + 4] };
}

// fretwork wood (strokes w wide) for one window x0..x1, y0..y1 of a sleigh side
function sleighFret(kind, x0, y0, x1, y1, w, eng = false) {
  const out = [], bw = x1 - x0, bh = y1 - y0;
  if (bw < 8 || bh < 8) return out;
  if (kind === 'snowflake') {
    const n = Math.max(1, Math.round(bw / (bh * 1.15)));
    for (let i = 0; i < n; i++) { const r = Math.min(bh / 2 + 1, bw / n / 2 + 1); out.push(...laceSnow(x0 + bw * (i + 0.5) / n, (y0 + y1) / 2, r, w, i % 3)); }
    return out;
  }
  // swirls: pairs of curls springing from a stem at the bottom, like a lyre, side by side
  const n = Math.max(1, Math.round(bw / (bh * 1.25)));
  for (let i = 0; i < n; i++) {
    const cx = x0 + bw * (i + 0.5) / n, cw = bw / n, r0 = Math.min(cw * 0.26, bh * 0.3), yb = y1 + 1, yc = y0 + bh * 0.46;
    for (const sg of [-1, 1]) {
      const c = [cx + sg * cw * 0.22, yc], a0 = sg > 0 ? Math.PI : 0;
      const sp = spiral(c, r0, r0 * 0.28, sg > 0 ? Math.PI * 0.95 : Math.PI * 0.05, sg * Math.PI * 1.7, 34);
      out.push(...stroke([[cx, yb], [cx + sg * cw * 0.04, yc + r0 * 0.9], ...spline([[c[0] + Math.cos(a0 + sg * 0.3) * r0 * 1.02, c[1] + r0 * 0.55], sp[0]], 4).slice(1), ...sp.slice(1)], w));
      // a small curl outside each, from the bottom corner
      const c2 = [cx + sg * cw * 0.43, y0 + bh * 0.72], r2 = Math.min(cw * 0.09, bh * 0.15);
      out.push(...stroke([[cx + sg * cw * 0.3, yb], ...spiral(c2, r2, r2 * 0.35, sg > 0 ? Math.PI * 0.75 : Math.PI * 0.25, -sg * Math.PI * 1.5, 22)], w * 0.9));
    }
    out.push(...stroke([[cx, eng ? y0 + bh * 0.08 : y0 - 8], [cx, y0 + bh * 0.22]], w), C(cx, y0 + bh * 0.25, eng ? w * 1.8 : w * 0.9));
  }
  return out;
}

// fretwork for a window under a sloping edge: curls along it, each as big as the height there allows, every one
// on a stem from the bottom and tied to the top edge (snowflakes for the snowflake pattern)
function slopeFret(kind, x0, x1, topFn, yb, w, eng = false) {
  const out = [];
  let x = x1 - 1, dir = 1;
  for (let g = 0; g < 12 && x > x0 + 6; g++) {
    let r = 0;
    for (let it = 0; it < 3; it++) { const h = yb - topFn(x - Math.max(r, 4)); r = Math.min(h * (kind === 'snowflake' ? 0.5 : 0.36), (x - x0) / 2.1); }
    if (r < (kind === 'snowflake' ? 10 : 5)) break;
    const h = yb - topFn(x - r), c = [x - r * 1.05, topFn(x - r) + h * (kind === 'snowflake' ? 0.5 : 0.44)];
    if (kind === 'snowflake') { out.push(...laceSnow(c[0], c[1], r + 1, w, g % 3)); x -= 2 * r + 3; continue; }
    out.push(...stroke([[c[0], yb + 1], [c[0], c[1] + r], ...spiral(c, r, r * 0.3, Math.PI / 2, dir * Math.PI * 1.7, 34).slice(1)], w));
    if (!eng) out.push(...stroke([[c[0] + dir * r * 0.15, c[1] - r * 0.98], [c[0] + dir * r * 0.15, topFn(c[0]) - 6]], w * 0.9));
    x -= 2.15 * r; dir = -dir;
  }
  return out;
}

async function sleighteam(o, ctx) {
  const { t, kerf: k } = o, L = clamp(o.size, 200, 380), Hs = Math.round(L * 0.5), W = Math.round(clamp(L * 0.36, 70, 130));
  const nD = clamp(Math.round(o.count || 3), 1, 4), parts = [], notes = [], steps = [], s = t + 0.2 - k;
  const rt = Math.max(5.5, L * 0.026), yr = Hs - rt / 2, strutH = Math.max(17, Hs * 0.17), yBB = Hs - rt - strutH;
  const xb0 = L * 0.24, xb1 = L * 0.9, bw = Math.max(3.6, L * 0.012), fw = Math.max(2.6, L * 0.009), named = lines(o.name).join(' & ');
  // ---- the side: body with a curved top, scrolls, struts and the runner sweeping up into a curl at the front
  const topCtl = [[xb0 - L * 0.005, Hs * 0.43], [L * 0.34, Hs * 0.47], [L * 0.47, Hs * 0.5], [L * 0.6, Hs * 0.45], [L * 0.7, Hs * 0.32], [L * 0.78, Hs * 0.16], [L * 0.85, Hs * 0.07], [xb1, Hs * 0.05]];
  const topLine = spline(topCtl, 10);
  const topY = x => { let best = Hs; for (let i = 0; i < topLine.length - 1; i++) { const [a, ya] = topLine[i], [b, yb] = topLine[i + 1]; if ((x - a) * (x - b) <= 0) best = Math.min(best, b === a ? ya : lerp(ya, yb, (x - a) / (b - a))); } return x > xb1 ? Hs * 0.05 : best; };
  const bodyPts = [[xb0, yBB], [xb0 - L * 0.012, lerp(yBB, Hs * 0.43, 0.5)], ...topLine, [xb1 + L * 0.008, Hs * 0.3], [xb1, yBB]];
  const body = P(splineClosed(bodyPts, 1));
  const rr = Hs * 0.11, cR = [L * 0.045 + rr, Hs * 0.33];
  const runner = [[L * 0.985, yr - rt * 1.7], [L * 0.97, yr - rt * 0.5], [L * 0.93, yr], ...spline([[L * 0.3, yr], [L * 0.18, yr - Hs * 0.02], [L * 0.1, yr - Hs * 0.11], [cR[0] - rr, cR[1] + Hs * 0.13], [cR[0] - rr, cR[1]]], 10), ...spiral(cR, rr, rr * 0.3, Math.PI, Math.PI * 1.65, 46).slice(1)];
  const backCurl = spiral([xb1 + Hs * 0.035, Hs * 0.05 + Hs * 0.075], Hs * 0.075, Hs * 0.022, -Math.PI / 2 - 0.25, Math.PI * 1.55, 36);
  const dashCurl = spiral([xb0 - Hs * 0.03, Hs * 0.43 + Hs * 0.05], Hs * 0.055, Hs * 0.018, -Math.PI / 2 + 0.3, -Math.PI * 1.55, 30);
  const brace = spline([[xb0 + 2, Hs * 0.6], [xb0 - L * 0.045, Hs * 0.57], [cR[0] + rr * 0.75, cR[1] + rr * 0.66]], 8);
  const xs = [lerp(xb0, xb1, 0.1), lerp(xb0, xb1, 0.5), lerp(xb0, xb1, 0.9)], sw = Math.max(10, t + 7);
  const shapes = [body, ...stroke(runner, rt), ...stroke(backCurl, rt * 0.85), ...stroke(dashCurl, rt * 0.75), ...stroke(brace, rt * 0.7)];
  for (const x of xs) shapes.push(P([[x - sw * 0.85, yBB - 3], [x + sw * 0.85, yBB - 3], [x + sw / 2, yBB + strutH * 0.35], [x + sw / 2, yr - strutH * 0.3], [x + sw * 0.9, yr], [x - sw * 0.9, yr], [x - sw / 2, yr - strutH * 0.3], [x - sw / 2, yBB + strutH * 0.35]]));
  // ---- the seat box inside (side coordinates: x along, y down)
  const xF = xb0 + bw + 1, xR = xb1 - bw - 1 - t, yb = yBB - t - 4, xS = lerp(xF, xR, 0.52);
  const yF = Math.max(topY(xF), topY(xF + t)) + bw + 1.5, yK = Math.max(topY(xR), topY(xR + t)) + bw + 1.5;
  const ys = Math.max(topY(xS) + bw + 5, yb - Hs * 0.24, Math.max(topY(xS), topY(xR - 10)) + bw + 4), n = Math.max(3, 2 * Math.round(W / 26) + 1);
  const hA = Math.min(W * 0.12, 14);
  const pB = plate5('bottom', 'Box bottom', { W, D: xR + t - xF, t, k, n, top: 'A', bot: 'A', ends: endTabs(t + 3, xR - xF - 3), rows: [xS - xF] });
  const pF = plate5('dash', 'Dash (front of the box)', { W, D: yb + t - yF, t, k, n, bot: 'B', ends: endTabs(3, yb - yF - 3) });
  const pK = plate5('back', 'Seat back', { W, D: yb + t - yK, t, k, n, bot: 'B', top: { arch: hA }, ends: endTabs(3, yb - yK - 3), rows: [ys - yK] });
  const pS = plate5('seat', 'Seat', { W, D: xR - xS, t, k, n, top: 'A', bot: 'T', ends: endTabs(t + 3, xR - xS - 3) });
  const pR = plate5('riser', 'Seat front', { W, D: yb - ys, t, k, n, top: 'B', bot: 'T', ends: endTabs(t + 3, yb - ys - 3) });
  // quilted seat, a line round the dash
  { const qx0 = t + 4, qx1 = t + W - 4, qy0 = t + 4, qy1 = pS.h - t - 4, st = 11;
    const clip = (px, py, dx, dy) => { let a = -1e9, b = 1e9; for (const [p0, d, lo, hi] of [[px, dx, qx0, qx1], [py, dy, qy0, qy1]]) { if (Math.abs(d) < 1e-9) continue; const u = (lo - p0) / d, v = (hi - p0) / d; a = Math.max(a, Math.min(u, v)); b = Math.min(b, Math.max(u, v)); } return b > a + 2 ? [[px + dx * a, py + dy * a], [px + dx * b, py + dy * b]] : null; };
    const q = [];
    for (let c = -W - pS.h; c < W + pS.h; c += st) for (const sg of [1, -1]) { const seg = clip(qx0 + c, qy0, sg * 0.7071, 0.7071); if (seg) q.push(...stroke(seg, 0.55)); }
    const fr = roundPts([[qx0 + 0.4, qy0 + 0.4], [qx1 - 0.4, qy0 + 0.4], [qx1 - 0.4, qy1 - 0.4], [qx0 + 0.4, qy1 - 0.4]], 2.6, 4);
    q.push(...stroke([...fr, fr[0]], 0.8));
    pS.eng.push(...cached(`slq|${W}|${pS.h}|${t}`, () => engUnion(q, 10))); }
  pF.eng.push(P(roundPts([[t + 4, 4], [t + W - 4, 4], [t + W - 4, pF.h - t - 4], [t + 4, pF.h - t - 4]], 3, 4)) + Prev(roundPts([[t + 5, 5], [t + W - 5, 5], [t + W - 5, pF.h - t - 5], [t + 5, pF.h - t - 5]], 2.4, 4)));
  // slots in the side for the plates' end tabs; wood bands round every plate so the fretwork holds them
  const sideSlots = [], bands = [], m3 = 3.2;
  const hSlots = (p, y, x0) => { for (const [a, b] of p.ends) sideSlots.push(slot(x0 + (a + b) / 2, y + t / 2, b - a, false, t, k)); };
  const vSlots = (p, x, y0) => { for (const [a, b] of p.ends) sideSlots.push(slot(x + t / 2, y0 + (a + b) / 2, b - a, true, t, k)); };
  hSlots(pB, yb, xF); hSlots(pS, ys, xS); vSlots(pF, xF, yF); vSlots(pK, xR, yK); vSlots(pR, xS, ys);
  bands.push(R(xF - m3, yb - m3, xR + t + m3, yb + t + m3), R(xS - m3, ys - m3, xR + t + m3, ys + t + m3), R(xF - m3, yF - 2, xF + t + m3, yb + t + m3), R(xR - m3, yK - 2, xR + t + m3, yb + t + m3), R(xS - m3, ys - m3, xS + t + m3, yb + t + m3));
  // cross bars: tenons through the struts
  const hb = Math.max(10, strutH * 0.6), htt = Math.max(6, hb * 0.6), yBar = (yBB + Hs - rt) / 2 + 1;
  for (const x of xs) sideSlots.push(slot(x, yBar, htt, true, t, k));
  // windows of fretwork: foot well, back rest, seat box
  const win = { well: [xF + t + m3, yF - 2, xS - m3, yb - m3], rest: [xS + 2, Math.min(topY(xR - 10), topY(xS)), xR - m3, ys - m3], box: [xS + t + m3, ys + t + m3, xR - m3, yb - m3] };
  const fret = [], engSide = [], nameWin = named ? 'well' : null;
  const wellTop = Math.max(...Array.from({ length: 21 }, (_, i) => topY(lerp(win.well[0], win.well[2], i / 20)))) + bw + 1.5;
  const restTop = x => topY(x) + bw + 1, frets = (kind, w, eng = false) => {
    const out = [];
    for (const [key, [x0, y0, x1, y1]] of Object.entries(win)) {
      if (key === nameWin) continue;
      if (key === 'rest') out.push(...slopeFret(kind, x0, x1, restTop, y1, w, eng));
      else out.push(...sleighFret(kind, x0, key === 'well' ? wellTop : y0, x1, y1, w, eng));
    }
    return out;
  };
  if (o.pattern !== 'plain') fret.push(...frets(o.pattern, fw));
  else engSide.push(...cached(`sle|${L}|${!!named}`, () => engUnion(frets('swirls', 0.9, true), 10)));
  const keyS = `sl|${L}|${t}|${k}|${o.pattern}|${!!named}`;
  const { outline, holes } = cached(keyS, () => {
    const outline = solidOutline(shapes, [L * 0.5, (yBB + yr) / 2], 8, 1.4e6);
    let holes = '';
    if (o.pattern !== 'plain') {
      const solid = [...bands, ...(nameWin ? [R(win.well[0] - 4, win.well[1] - 4, win.well[2] + 4, win.well[3] + 4)] : [])];
      // windows behind the dash and the back plate stay solid; everything else in the body is fretwork
      solid.push(R(xb0 - 5, 0, xF + t + m3, Hs), R(xR - m3, 0, xb1 + 10, Hs));
      holes = lace([body], [...solid, ...fret], { inset: bw, res: 8, px: 1.4e6 });
    }
    return { outline, holes };
  });
  const sides = [];
  for (const m of [1, -1]) {
    const mir = ds => m > 0 ? ds : xf(ds, [-1, 0, 0, 1, L, 0]);
    const p = part(`side-${m > 0 ? 1 : 2}`, `Sleigh side ${m > 0 ? 1 : 2}${m > 0 ? '' : ' (mirror image)'}`, L, Hs, { res: 10, main: m > 0 });
    p.cut.push(...mir([outline]), ...mir(sideSlots), ...mir(holes ? [holes] : []));
    p.eng.push(...mir(engSide));
    if (named) {
      const [x0, , x1, y1] = win.well, y0 = wellTop, box = { x0: x0 + 3, y0: y0 + 2, x1: x1 - 3, y1: y1 - 2 };
      const ds = await words(ctx, named, o.font, box);
      const cx = (x0 + x1) / 2;
      p.eng.push(...(m > 0 ? ds : ds.map(d => xf([d], [1, 0, 0, 1, L - 2 * cx, 0])[0])));
      const fr = [[x0, y0 - 2], [x1, y0 - 2], [x1, y1], [x0, y1]];
      p.eng.push(...mir([P(roundPts(fr, 3, 4)) + Prev(roundPts(offsetPoly(fr, -0.8), 2.3, 4))]));
    }
    sides.push(p);
  }
  // ---- bars
  const Yc = W / 2 + t, bars = xs.map((x, i) => {
    const pts = [[t, 0], [W + t, 0], [W + t, (hb - htt) / 2], [W + 2 * t, (hb - htt) / 2], [W + 2 * t, (hb + htt) / 2], [W + t, (hb + htt) / 2], [W + t, hb]];
    if (i === 0) pts.push([Yc + (t + 0.2) / 2, hb], [Yc + (t + 0.2) / 2, hb / 2 - 0.1], [Yc - (t + 0.2) / 2, hb / 2 - 0.1], [Yc - (t + 0.2) / 2, hb]);
    pts.push([t, hb], [t, (hb + htt) / 2], [0, (hb + htt) / 2], [0, (hb - htt) / 2], [t, (hb - htt) / 2]);
    const p = part(`bar-${i + 1}`, i === 0 ? 'Front cross bar (slot for the pole)' : `Cross bar ${i + 1}`, W + 2 * t, hb, { res: 10 });
    p.cut.push(P(offsetPoly(pts, k / 2)));
    p.eng.push(R(t + 3, hb * 0.28 - 0.3, W + t - 3, hb * 0.28 + 0.3));
    return p;
  });
  // ---- pole: from behind the front bar, out past the runners' curl, stepping down onto the track
  const hD = clamp(Hs * 0.64, 60, 130), sc = hD / 107, tabL = Math.max(6, Math.min(9, hD * 0.08)), gap = Math.max(8, hD * 0.1);
  const zb = Hs - yBar, hp = hb, xa = xs[0], footL = Math.max(24, L * 0.08), zFoot = t + hp / 2, drop = zb - zFoot;
  const xK = L * 0.02, xD = xK - Math.max(drop * 2.2, 14), xFoot = xD - footL, tipUp = hp * 0.9;
  const pole = [[xa + 8, zb + hp / 2], [xa + (t + 0.2) / 2, zb + hp / 2], [xa + (t + 0.2) / 2, zb - 0.1], [xa - (t + 0.2) / 2, zb - 0.1], [xa - (t + 0.2) / 2, zb + hp / 2], [xK, zb + hp / 2], [xD, zFoot + hp / 2],
    ...spline([[xFoot, zFoot + hp / 2], [xFoot - hp * 0.4, zFoot + hp * 0.62], [xFoot - hp * 0.75, zFoot + hp * 0.95], [xFoot - hp * 1.02, zFoot + hp * 0.7], [xFoot - hp * 0.95, zFoot + hp * 0.15], [xFoot - hp * 0.6, zFoot - hp * 0.32], [xFoot - hp * 0.1, zFoot - hp / 2]], 5), [xFoot + 6, zFoot - hp / 2],
    [xFoot + footL / 2 - tabL / 2, zFoot - hp / 2], [xFoot + footL / 2 - tabL / 2, 0], [xFoot + footL / 2 + tabL / 2, 0], [xFoot + footL / 2 + tabL / 2, zFoot - hp / 2], [xD + 2, zFoot - hp / 2], [xK + 2, zb - hp / 2], [xa + 8, zb - hp / 2]];
  const pX0 = Math.min(...pole.map(q => q[0])) - 0.5, pZ1 = Math.max(...pole.map(q => q[1])) + 0.5;
  const pP = part('pole', 'Pole (slot onto the front bar, tab into the track)', Math.max(...pole.map(q => q[0])) - pX0 + 0.5, pZ1 + 0.5, { res: 10 });
  pP.cut.push(P(offsetPoly(pole.map(([x, z]) => [x - pX0, pZ1 - z]), k / 2)));
  // ---- reindeer
  const deer = [];
  let xNext = xFoot - hp * 1.05 - 5;
  for (let i = 0; i < nD; i++) {
    const pose = i % 2, ds = deerShapes(pose, sc), key = `deer|${pose}|${hD}|${t}|${k}|${tabL}`;
    const mm = ds2 => xf(ds2, [sc, 0, 0, sc, 0, 0]);
    const tabs = ds.padsX.map(x => R(x * sc - (tabL + k) / 2, 99 * sc - 0.6, x * sc + (tabL + k) / 2, 99 * sc + t));
    const raw = cached(key, () => solidOutline([...mm(ds.wood), ...tabs], [55 * sc, 50 * sc], 12, 1.2e6));
    const b0 = bboxOf([raw]), dx = 1 - b0.x0, dy = 1 - b0.y0, mv = ds2 => ds2.map(d => moveD([d], dx, dy)[0]);
    const hooves = 99 * sc + dy;
    const p = part(`deer-${i + 1}`, `Reindeer ${i + 1}`, b0.x1 - b0.x0 + 2, hooves + t + 0.5, { res: 12 });
    p.cut.push(...mv([raw])); p.eng.push(...mv(cached(key + '|e', () => engUnion(mm(ds.eng), 14))));
    const b = { x0: 1, x1: b0.x1 - b0.x0 + 1 };
    const X0 = xNext - (b.x1 + 1);
    deer.push({ p, X0, hooves, tabsX: ds.padsX.map(x => X0 + x * sc + dx) });
    xNext = X0 + b.x0 - gap;
    parts.push(p);
  }
  // ---- track: a flat bar on the table, in one or more lengths joined with a dovetail
  const wt = clamp(L * 0.075, 18, 28), Xt1 = xNext + gap - 6, Xt0 = xFoot + footL + 6, Lt = Xt0 - Xt1;
  const tSlots = [xFoot + footL / 2, ...deer.flatMap(d => d.tabsX)];
  const nT = Math.ceil(Lt / 380), cuts = [];
  for (let j = 1; j < nT; j++) {
    let c = Xt1 + Lt * j / nT;
    // keep the joint away from slots
    for (let g = 0; g < 60 && tSlots.some(x => Math.abs(x - (c + wt * 0.2)) < tabL / 2 + wt * 0.45 + 4); g++) c += (g % 2 ? -1 : 1) * g * 2;
    cuts.push(c);
  }
  const ends = [Xt1, ...cuts, Xt0], tracks = [];
  const dd = wt * 0.4, nk = wt * 0.17, hd2 = wt * 0.27; // dovetail depth, neck and head half widths
  for (let j = 0; j < ends.length - 1; j++) {
    const a = ends[j], b = ends[j + 1], y0 = 0, y1 = wt, pts = [];
    // left end: round (first) or a socket (later pieces: the tail of the piece before goes in)
    if (j === 0) pts.push(...arcPts(a + wt / 2, wt / 2, wt / 2, wt / 2, Math.PI / 2, Math.PI * 1.5, 16));
    else pts.push([a, y1], [a, wt / 2 + nk], [a + dd, wt / 2 + hd2], [a + dd, wt / 2 - hd2], [a, wt / 2 - nk], [a, y0]);
    if (j === ends.length - 2) pts.push(...arcPts(b - wt / 2, wt / 2, wt / 2, wt / 2, -Math.PI / 2, Math.PI / 2, 16));
    else pts.push([b, y0], [b, wt / 2 - nk], [b + dd, wt / 2 - hd2], [b + dd, wt / 2 + hd2], [b, wt / 2 + nk], [b, y1]);
    const xmax = j === ends.length - 2 ? b : b + dd;
    const p = part(`track-${j + 1}`, ends.length > 2 ? `Track ${j + 1} of ${ends.length - 1}` : 'Track (base bar)', xmax - a + 1, wt + 1, { res: 10 });
    p.cut.push(P(offsetPoly(pts, k / 2).map(([x, y]) => [x - a + 0.5, y + 0.5])));
    for (const x of tSlots) if (x > a + 3 && x < b - 3) p.cut.push(slot(x - a + 0.5, wt / 2 + 0.5, tabL, false, t, k));
    for (const yy of [2.6, wt - 2.6]) p.eng.push(R(Math.max(j === 0 ? wt / 2 : 2, 2) + 0.5, yy + 0.2, (j === ends.length - 2 ? b - a - wt / 2 : b - a - 2) + 0.5, yy + 0.8));
    tracks.push({ p, a });
  }
  parts.unshift(...sides, pB, pF, pK, pS, pR, ...bars, pP, ...tracks.map(q => q.p));
  // ---- finished look
  const az = -30, el = 19, cam = [Math.sin(az * DEG) * Math.cos(el * DEG), Math.cos(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG)];
  const Z = y => Hs - y, faces = [];
  for (const { p, a } of tracks) faces.push({ name: p.name, o: [a - 0.5, Yc - wt / 2 - 0.5, t], u: [1, 0, 0], v: [0, 1, 0], shade: 0.1 });
  faces.push({ name: 'side-2', o: [L, t, Hs], u: [-1, 0, 0], v: [0, 0, -1], shade: 0.26, noEng: true });
  for (const [i, x] of xs.map((x, i) => [i, x]).reverse()) faces.push({ name: bars[i].name, o: [x - t / 2, 0, Z(yBar - hb / 2)], u: [0, 1, 0], v: [0, 0, -1], shade: 0.2 });
  faces.push({ name: 'pole', o: [pX0, Yc + t / 2, pZ1], u: [1, 0, 0], v: [0, 0, -1], shade: 0.06 });
  faces.push({ name: 'bottom', o: [xF, 0, Z(yb)], u: [0, 1, 0], v: [1, 0, 0], shade: 0.14 },
    { name: 'back', o: [xR, 0, Z(yK) + pK.oy], u: [0, 1, 0], v: [0, 0, -1], shade: 0.08 },
    { name: 'riser', o: [xS, 0, Z(ys)], u: [0, 1, 0], v: [0, 0, -1], shade: 0.1 },
    { name: 'seat', o: [xS, 0, Z(ys)], u: [0, 1, 0], v: [1, 0, 0], shade: 0.0 },
    { name: 'dash', o: [xF, 0, Z(yF)], u: [0, 1, 0], v: [0, 0, -1], shade: 0.06 },
    { name: 'side-1', o: [0, W + 2 * t, Hs], u: [1, 0, 0], v: [0, 0, -1] });
  for (const d of deer.slice().sort((p, q) => q.X0 - p.X0)) faces.push({ name: d.p.name, o: [d.X0, Yc + t / 2, t + d.hooves], u: [1, 0, 0], v: [0, 0, -1], shade: 0.03 });
  void cam;
  const floor = [[Xt1 - 4, Yc - wt], [L + 2, -6], [L + 2, W + 2 * t + 6], [Xt1 - 4, Yc + wt]];
  const view = { kind: 'iso', az, el, t, floor, faces };
  const total = Math.round(L - Xt1);
  notes.push(`Sleigh ${Math.round(L)} × ${W + 2 * t} × ${Hs} mm with ${nD === 1 ? 'one reindeer' : nD + ' reindeer'} about ${Math.round(hD)} mm tall; the whole team is about ${total} mm long. Slots are ${f2(t + 0.2)} mm wide once cut.`);
  if (tracks.length > 1) notes.push(`The track is in ${tracks.length} lengths so it fits the bed; they lock together with a dovetail.`);
  notes.push('Cut it in 3 mm birch plywood. The seat box can hold sweets or a small gift.');
  steps.push('Engrave, then cut all pieces. Lay one sleigh side flat, outside down.',
    'Push the box bottom, dash, seat back, seat front and seat into its slots; the finger joints at the corners go together as you do. The seat front’s tabs go into the slots in the bottom, the seat’s tabs into the seat back.',
    'Put the three cross bars into the mortises in the struts, the front bar with its slot facing down.',
    'Lay the second side on top so every tab comes through, and press it down. A little glue in the joints makes it strong.',
    'Slide the pole’s slot up onto the front bar from below.' + (tracks.length > 1 ? ' Join the track lengths with their dovetails.' : ''),
    'Set the track on the table, push the pole’s tab into the slot at its back end and stand the reindeer in the other slots, heads forward.');
  return { parts, notes, steps, view, sizeText: `Sleigh <b>${Math.round(L)} × ${W + 2 * t} × ${Hs} mm</b>, team about <b>${total} mm</b> long` };
}

// ---------------- main entry ----------------
const BUILD = { ball3d, halfball, sleighteam };
export async function xmas5Parts(opts = {}, ctx = {}) {
  const kind = XMAS5_KINDS[opts.kind] && BUILD[opts.kind] ? opts.kind : 'ball3d', def = XMAS5_DEFAULTS[kind];
  const o = { name: '', font: 'lobster', t: 3, kerf: 0.1, ring: 'ring', top: def.top || 'loop', ...opts, kind };
  o.size = clamp(+o.size || def.size, def.min, def.max);
  o.t = clamp(+o.t || 3, 1.5, 6); o.kerf = clamp(+o.kerf || 0, 0, 0.5);
  if (!XMAS5_PATTERNS[kind][o.pattern]) o.pattern = def.pattern;
  o.count = def.count ? clamp(Math.round(+o.count || def.count), def.cmin, def.cmax) : 0;
  if (!XMAS5_RINGS[o.ring]) o.ring = 'ring';
  if (!XMAS5_TOPS[o.top]) o.top = def.top || 'loop';
  const res = await BUILD[kind](o, ctx);
  for (const p of res.parts) { p.cut = p.cut.filter(Boolean); p.eng = (p.eng || []).filter(Boolean); }
  if (!res.parts.some(p => p.main)) res.parts[0].main = true;
  const mi = res.parts.findIndex(p => p.main); if (mi > 0) res.parts.unshift(...res.parts.splice(mi, 1));
  res.warnings = res.warnings || [];
  res.title = XMAS5_KINDS[kind].split(' (')[0];
  return res;
}
