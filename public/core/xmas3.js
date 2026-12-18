// Christmas lights, advent calendars and 3D builds: a triangle light box with layered scenes, a cube lantern,
// a star light box with a bending side, a village of houses that slot together, a tree advent calendar with
// 24 drawers or pegs, a countdown board with a Santa token, an advent candle arch, a sleigh box and a Santa
// mailbox. Every drawing here is our own, made in code.
// Units mm, y points down. Joints are exact polygons (kerf-compensated); scenes and decorative cut-outs are
// drawn as masks and traced, so each piece holds together with joins of at least about 2 mm.
import * as M from './mask.js';
import { circleD, ellipseD, roundRectD, moveD, parsePath, transformCmds, cmdsToD } from './geom.js';
import { bboxOf } from './text.js';
import { fingerPanel, fingerBox, fitArt } from './templates.js';
import { flexBox, flexShape, offsetPts } from './flex.js';
import { Canvas, stroke, flake, laceFlake } from './xmas2.js';

export const XMAS3_KINDS = {
  trilight: 'Triangle light box (layered scene, LED in the base)',
  cubelantern: 'Cube lantern (four window scenes, tea light)',
  starlight: 'Star light box (bending side, LED hole)',
  village: 'Christmas village (houses that slot together)',
  advtree: 'Advent calendar tree (24 drawers or 24 pegs)',
  countdown: 'Countdown board (Santa climbs the houses)',
  candlearch: 'Advent candle arch (four tea lights on steps)',
  sleigh: 'Santa sleigh box',
  mailbox: 'Santa mailbox (door and letter slot)',
};
// what the main size means, its default and limits, the scenes, the count and the words each kind offers
export const XMAS3_DEFAULTS = {
  trilight: { size: 170, min: 110, max: 300, sizeLabel: 'Triangle width', scene: 'pines', count: 4, cmin: 3, cmax: 4, countLabel: 'Scene layers', words: 'Merry Christmas', nameHint: 'Name (base front)' },
  cubelantern: { size: 100, min: 70, max: 200, sizeLabel: 'Cube side', scene: 'mix', words: 'Merry Christmas', nameHint: 'Name (back wall)' },
  starlight: { size: 180, min: 110, max: 300, sizeLabel: 'Star width', scene: 'flakes', words: '', nameHint: 'Name (on the star)' },
  village: { size: 140, min: 90, max: 300, sizeLabel: 'Tallest house', scene: 'town', count: 6, cmin: 5, cmax: 8, countLabel: 'Houses', words: '', nameHint: 'Names on the houses, one per line' },
  advtree: { size: 360, min: 250, max: 390, sizeLabel: 'Tree height', scene: 'drawers', mount: true, words: 'Advent', nameHint: 'Name (on the base or trunk)' },
  countdown: { size: 300, min: 200, max: 390, sizeLabel: 'Board width', scene: 'santa', mount: true, words: 'Days until Christmas', nameHint: 'Name (second line)' },
  candlearch: { size: 290, min: 200, max: 380, sizeLabel: 'Arch width', scene: 'village', words: 'Advent', nameHint: 'Name (upper step)' },
  sleigh: { size: 200, min: 140, max: 380, sizeLabel: 'Sleigh length', scene: 'swirls', words: 'Merry Christmas', nameHint: 'Name (on both sides)' },
  mailbox: { size: 140, min: 100, max: 240, sizeLabel: 'Mailbox width', scene: 'flakes', words: 'Letters to Santa', nameHint: 'Child\'s name (on the door)' },
};
export const XMAS3_SCENES = {
  trilight: { pines: 'Snowy pine forest', deer: 'Deer in the forest', village: 'Village with a church', stars: 'Starry night' },
  cubelantern: { mix: 'Four different scenes', cabin: 'Cabin and pines', deer: 'Deer', church: 'Church', flakes: 'Snowflakes' },
  starlight: { flakes: 'Snowflakes', reindeer: 'Reindeer and stars', stars: 'Little stars', tree: 'Christmas tree' },
  village: { town: 'Town with a church', cottages: 'Snowy cottages', gables: 'Stepped gables' },
  advtree: { drawers: '24 drawers', pegs: '24 pegs and numbered tags' },
  countdown: { santa: 'Santa token' },
  candlearch: { village: 'Village', pines: 'Pine forest', nativity: 'Nativity stable', deer: 'Deer' },
  sleigh: { swirls: 'Swirls and stars', snowflakes: 'Snowflakes', plain: 'Plain sides' },
  mailbox: { flakes: 'Snowflakes on the sides', plain: 'Plain sides' },
};
export const XMAS3_MOUNTS = { stand: 'Stands on a base', wall: 'Hangs on the wall' };

// ---------------- small drawing helpers ----------------
const f2 = v => +(+v).toFixed(2);
const P = pts => 'M' + pts.map(([x, y]) => `${f2(x)} ${f2(y)}`).join('L') + 'Z';
const Prev = pts => P(pts.slice().reverse());
const R = (x0, y0, x1, y1) => P([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
const C = (cx, cy, r) => circleD(cx, cy, r);
const E = (cx, cy, rx, ry) => ellipseD(cx, cy, rx, ry);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const arcPts = (cx, cy, rx, ry, a0, a1, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
const starPts = (n, ro, ri, cx, cy, a0 = -Math.PI / 2) => Array.from({ length: 2 * n }, (_, i) => { const a = a0 + Math.PI * i / n, r = i % 2 ? ri : ro; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
const star = (cx, cy, r, n = 5, k = 0.45, a0) => P(starPts(n, r, r * k, cx, cy, a0));
const xf = (ds, m) => ds.map(d => cmdsToD(transformCmds(parsePath(d), m), 2));
// a drawing made in a 100 box, put at (x, yb) = its bottom centre, h tall; dir -1 mirrors it
const place = (ds, x, yb, h, dir = 1, cx = 50, by = 100) => { const k = h / 100; return xf(ds, [k * dir, 0, 0, k, x - cx * k * dir, yb - by * k]); };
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
    const p = [b[0] + (a[0] - b[0]) * rr / la, b[1] + (a[1] - b[1]) * rr / la], q = [b[0] + (c[0] - b[0]) * rr / lc, b[1] + (c[1] - b[1]) * rr / lc];
    for (let k = 0; k <= n; k++) { const s = k / n, u = 1 - s; out.push([u * u * p[0] + 2 * u * s * b[0] + s * s * q[0], u * u * p[1] + 2 * u * s * b[1] + s * s * q[1]]); }
  }
  return out;
}
// a slot for a tab of length len: (t + 0.2) x (len + 0.2) once cut, so drawn smaller by the kerf
const slot = (cx, cy, len, vertical, t, k) => { const a = (len + 0.2 - k) / 2, b = (t + 0.2 - k) / 2; return vertical ? R(cx - b, cy - a, cx + b, cy + a) : R(cx - a, cy - b, cx + a, cy + b); };
const part = (name, label, w, h, extra) => ({ name, label, w: f2(w), h: f2(h), cut: [], eng: [], score: [], ...extra });
const lines = s => String(s ?? '').split(/\r?\n/).map(v => v.trim()).filter(Boolean);
async function txt(ctx, s, font) {
  if (!s || !String(s).trim() || !ctx?.text) return null;
  const t = await ctx.text(String(s), font);
  const d = (t?.d || []).filter(Boolean); if (!d.length) return null;
  return bboxOf(d) ? d : null;
}
// words fitted in a box (nothing if empty)
async function words(ctx, s, font, box) { const d = await txt(ctx, s, font); return d ? fitArt(d, box) : []; }
const ring = (cx, cy, r, w) => C(cx, cy, r) + Prev(arcPts(cx, cy, r - w, r - w, 0, 2 * Math.PI, 48).slice(0, -1));

// ---------------- our own silhouettes ----------------
// pine tree: tiers of branches, bottom centre at (cx, yb)
function pine(cx, yb, h, w = h * 0.62, T = 5) {
  const th = h * 0.09, tw = Math.max(w * 0.13, 2.4), top = yb - h, ch = h - th, R0 = [], L0 = [];
  R0.push([cx, top]);
  for (let i = 0; i < T; i++) {
    const yt = top + ch * i / T * 0.92, ybb = top + ch * (i + 1) / T, hw = w / 2 * (0.3 + 0.7 * (i + 1) / T);
    if (i > 0) R0.push([cx + w / 2 * (0.3 + 0.7 * i / T) * 0.52, yt + ch / T * 0.1]);
    R0.push([cx + hw * 0.7, lerp(yt, ybb, 0.72)], [cx + hw, ybb], [cx + hw * 0.86, ybb + ch / T * 0.05]);
  }
  R0.push([cx + tw / 2, yb - th + 0.5], [cx + tw / 2, yb]);
  for (const [x, y] of R0.slice(1).reverse()) L0.push([2 * cx - x, y]);
  return [P([...R0, ...L0])];
}
// standing stag in a 100 box (hooves at y = 100), head to the left
function stag(f = 1) {
  const leg = pts => P(pts);
  return [
    E(55, 52, 24, 11.5), E(37, 51, 10, 11), E(73, 51, 11, 11),
    P([[27, 50], [19, 26], [30, 23], [43, 44]]),
    P([[6, 31], [11, 25], [20, 21], [29, 22], [31, 28], [24, 32], [15, 34], [7, 34]]),
    P([[27, 23], [39, 17], [32, 27]]),
    leg([[31, 57], [40, 57], [39, 78], [38.8, 99], [33.2, 99], [33.5, 78]]),
    leg([[40, 57], [48, 57], [46, 76], [46.6, 99], [41, 99], [41, 77]]),
    leg([[65, 55], [77, 58], [78.5, 72], [75, 80], [74.6, 99], [69, 99], [69.5, 79], [71, 70]]),
    leg([[73, 55], [84, 55], [85, 72], [82, 80], [81.6, 99], [76, 99], [76.5, 79], [77.5, 70]]),
    E(84.5, 46, 3.6, 2.6),
    ...stroke([[25, 23], [30, 12], [36, 6], [45, 3]], 4.4 * f), ...stroke([[30, 13], [27.5, 2]], 3.8 * f), ...stroke([[36, 7], [36.5, -1]], 3.6 * f),
    ...stroke([[21, 23], [17, 12], [13, 6], [5, 4]], 4.4 * f), ...stroke([[17, 13], [21.5, 3]], 3.8 * f), ...stroke([[13, 7], [10.5, -1]], 3.6 * f),
  ];
}
// doe (no antlers), smaller head
function doe() {
  return [E(55, 55, 22, 10.5), E(38, 54, 9, 10), E(72, 54, 10, 10), P([[29, 53], [22, 31], [31, 28], [43, 48]]),
    P([[9, 37], [14, 31], [22, 28], [30, 29], [31, 35], [25, 38], [17, 39], [10, 39]]), P([[26, 29], [33, 19], [33, 31]]), P([[21, 29], [22, 18], [27, 30]]),
    P([[32, 60], [41, 60], [40, 79], [39.8, 99], [34.2, 99], [34.5, 79]]), P([[41, 60], [48, 60], [46.5, 78], [47, 99], [41.6, 99], [41.6, 79]]),
    P([[64, 58], [76, 60], [77.5, 73], [74.5, 81], [74.2, 99], [68.6, 99], [69, 80], [70.5, 71]]), P([[72, 58], [82, 58], [83, 73], [80.5, 81], [80.2, 99], [74.6, 99], [75, 80], [76.5, 71]]),
    E(82, 49, 3.4, 2.4)];
}
// antlers stay at least about 2.4 mm wide when the deer is small
const deerSil = (x, yb, h, dir = 1, kind = 'stag') => place(kind === 'doe' ? doe() : stag(Math.max(1, 2.4 / (3.6 * h / 100))), x, yb, h, dir, 46, 99);
// crescent moon: circle (cx, cy, r) less a circle moved up and to the right
function moon(cx, cy, r) {
  const c2 = [cx + 0.42 * r, cy - 0.26 * r], r2 = 0.84 * r, d = Math.hypot(c2[0] - cx, c2[1] - cy), phi = Math.atan2(c2[1] - cy, c2[0] - cx);
  const a = (r * r - r2 * r2 + d * d) / (2 * d), al = Math.acos(clamp(a / r, -1, 1));
  const outer = arcPts(cx, cy, r, r, phi + al, phi + 2 * Math.PI - al, 40);
  const p1 = outer[0], p2 = outer[outer.length - 1], s1 = Math.atan2(p1[1] - c2[1], p1[0] - c2[0]);
  let s2 = Math.atan2(p2[1] - c2[1], p2[0] - c2[0]);
  // the inner arc runs from p2 back to p1 through the side that faces the moon's centre
  while (s2 < s1) s2 += 2 * Math.PI;
  const mid = (s1 + s2) / 2, inside = Math.hypot(c2[0] + r2 * Math.cos(mid) - cx, c2[1] + r2 * Math.sin(mid) - cy) < r;
  const inner = inside ? arcPts(c2[0], c2[1], r2, r2, s2, s1, 30) : arcPts(c2[0], c2[1], r2, r2, s2, s1 + 2 * Math.PI, 30);
  return P([...outer, ...inner.slice(1, -1)]);
}
// rolling hills: a wavy top edge from x0 to x1 around y, filled down to yBot
function hills(x0, x1, y, amp, waves, ph, yBot) {
  const pts = [];
  for (let i = 0; i <= 60; i++) { const x = lerp(x0, x1, i / 60), a = (i / 60) * waves * 2 * Math.PI + ph; pts.push([x, y - amp * (0.6 * Math.sin(a) + 0.4 * Math.sin(2.3 * a + 1.1))]); }
  return P([...pts, [x1, yBot], [x0, yBot]]);
}
// little house: { wood, holes } with its bottom left at (x, yb)
function cottage(x, yb, w, h, v = 0) {
  const wh = h * 0.56, rh = h - wh, ov = w * 0.08, wood = [], holes = [];
  wood.push(R(x, yb - wh, x + w, yb), P([[x - ov, yb - wh + 0.5], [x + w / 2, yb - h], [x + w + ov, yb - wh + 0.5]]));
  if (v % 2 === 0) wood.push(R(x + w * 0.66, yb - h * 0.95, x + w * 0.8, yb - wh - rh * 0.3));
  const ws = Math.min(w * 0.24, wh * 0.36), wy = yb - wh * 0.62;
  for (const cx of (w > h * 0.8 ? [x + w * 0.26, x + w * 0.74] : [x + w * 0.3])) holes.push(...pane(cx, wy, ws, ws));
  if (w <= h * 0.8) holes.push(R(x + w * 0.58, yb - wh * 0.62, x + w * 0.82, yb - 0.01));
  holes.push(...pane(x + w / 2, yb - wh - rh * 0.34, rh * 0.22, rh * 0.22));
  return { wood, holes };
}
// window of four panes (holes), centre cx, cy
function pane(cx, cy, w, h) {
  const bar = Math.max(2.2, w * 0.16), pw = (w - bar) / 2, ph = (h - bar) / 2;
  if (pw < 1.6 || ph < 1.6) return [R(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2)];
  return [R(cx - w / 2, cy - h / 2, cx - bar / 2, cy - bar / 2), R(cx + bar / 2, cy - h / 2, cx + w / 2, cy - bar / 2), R(cx - w / 2, cy + bar / 2, cx - bar / 2, cy + h / 2), R(cx + bar / 2, cy + bar / 2, cx + w / 2, cy + h / 2)];
}
// arched window hole
const arch = (cx, yb, w, h) => P([[cx - w / 2, yb], ...arcPts(cx, yb - h + w / 2, w / 2, w / 2, Math.PI, 2 * Math.PI, 12), [cx + w / 2, yb]]);
// church: nave with a gable, a tower with a spire and a cross; bottom left at (x, yb), w wide, h to the cross top
function church(x, yb, w, h) {
  const tw = w * 0.3, tx = x + w * 0.62, th = h * 0.52, sp = h * 0.3, nh = h * 0.34, nr = h * 0.2, wood = [], holes = [];
  wood.push(R(x, yb - nh, tx, yb), P([[x - w * 0.04, yb - nh + 0.5], [lerp(x, tx, 0.5), yb - nh - nr], [tx + 0.5, yb - nh - nr * 0.2], [tx + 0.5, yb - nh + 0.5]]));
  wood.push(R(tx, yb - th, tx + tw, yb), P([[tx - tw * 0.08, yb - th + 0.5], [tx + tw / 2, yb - th - sp], [tx + tw * 1.08, yb - th + 0.5]]));
  const cw = Math.max(2.2, tw * 0.14), cy = yb - th - sp;
  wood.push(R(tx + tw / 2 - cw / 2, cy - h * 0.16, tx + tw / 2 + cw / 2, cy + 1), R(tx + tw / 2 - tw * 0.25, cy - h * 0.12, tx + tw / 2 + tw * 0.25, cy - h * 0.12 + cw));
  const aw = Math.min((tx - x) * 0.16, nh * 0.3);
  for (const k of [0.25, 0.55]) holes.push(arch(lerp(x, tx, k), yb - nh * 0.3, aw, nh * 0.5));
  holes.push(arch(tx + tw / 2, yb - 0.01, tw * 0.46, th * 0.34), C(tx + tw / 2, yb - th * 0.66, tw * 0.2));
  holes.push(arch(tx + tw / 2, yb - th * 0.84, tw * 0.22, th * 0.12));
  return { wood, holes };
}
// stable with a star above (nativity), bottom left at (x, yb)
function stable(x, yb, w, h) {
  const wood = [], holes = [], ph = h * 0.62, post = Math.max(2.6, w * 0.06);
  wood.push(P([[x - w * 0.06, yb - ph + 1], [x + w / 2, yb - h * 0.86], [x + w * 1.06, yb - ph + 1], [x + w * 1.06, yb - ph + post * 1.4], [x + w / 2, yb - h * 0.86 + post * 1.6], [x - w * 0.06, yb - ph + post * 1.4]]));
  wood.push(R(x, yb - ph, x + post, yb), R(x + w - post, yb - ph, x + w, yb), R(x, yb - post * 1.1, x + w, yb));
  // the holy family as simple figures
  const fh = ph * 0.78;
  wood.push(P([[x + w * 0.2, yb], [x + w * 0.26, yb - fh * 0.72], [x + w * 0.31, yb - fh * 0.8], [x + w * 0.36, yb - fh * 0.72], [x + w * 0.42, yb]]), C(x + w * 0.31, yb - fh * 0.86, fh * 0.11));
  wood.push(P([[x + w * 0.62, yb], [x + w * 0.67, yb - fh * 0.88], [x + w * 0.72, yb - fh * 0.96], [x + w * 0.77, yb - fh * 0.88], [x + w * 0.82, yb]]), C(x + w * 0.72, yb - fh * 1.02, fh * 0.11));
  wood.push(R(x + w * 0.4, yb - fh * 0.3, x + w * 0.6, yb - fh * 0.18), P([[x + w * 0.42, yb - fh * 0.18], [x + w * 0.46, yb], [x + w * 0.54, yb], [x + w * 0.58, yb - fh * 0.18]]), E(x + w / 2, yb - fh * 0.34, w * 0.07, fh * 0.07));
  return { wood, holes };
}

// ---------------- masks: openings in an exact piece ----------------
// The piece is wood outside `region` and where woodDs are (less holeDs); what is left inside the region is cut
// out. Wood thinner than about 1.9 mm goes, loose bits get a bridge, and the piece stays in one.
function openings(regionDs, woodDs, holeDs = [], { res = 10, px = 1.4e6, keep = [] } = {}) {
  const b = bboxOf(regionDs), pad = 4;
  const cv = Canvas.fit(b.x0 - pad, b.y0 - pad, b.x1 + pad, b.y1 + pad, res, px), { W, H, r } = cv;
  const reg = cv.m(regionDs);
  let wood = cv.or(cv.sub(cv.m(woodDs), cv.m(holeDs)), M.not(reg));
  if (keep.length) wood = cv.or(wood, cv.and(cv.m(keep), reg));
  wood = cv.or(cv.and(M.open(wood, W, H, 0.95 * r), reg), M.not(reg));
  wood = cv.finish(wood, [b.x0 - pad + 0.5, b.y0 - pad + 0.5]);
  const fin = cv.and(reg, M.not(wood));
  return M.count(fin) ? cv.trace(fin) : '';
}
// one-piece outline from overlapping shapes (outer edge and holes), traced
function solidOutline(ds, holes = [], keep, res = 10) {
  const b = bboxOf(ds), pad = 3;
  const cv = Canvas.fit(b.x0 - pad, b.y0 - pad, b.x1 + pad, b.y1 + pad, res, 1.6e6);
  let wood = cv.sub(cv.m(ds), cv.m(holes));
  wood = cv.finish(wood, keep || [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]);
  return cv.trace(wood);
}
const cache = new Map();
const cached = (key, fn) => { if (cache.has(key)) return cache.get(key); const v = fn(); if (cache.size > 80) cache.clear(); cache.set(key, v); return v; };

// tabs on an edge: returns outline points with rectangular tabs (depth t) sticking out along the outward normal
// edge from a to b (polygon goes a -> b), tabs centred at fractions fr of the edge, each tw long
function tabbed(a, b, fr, tw, t) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [u[1], -u[0]]; // left normal (outward for a clockwise-on-screen walk)
  const at = s => [a[0] + u[0] * s, a[1] + u[1] * s], out = [a];
  for (const f of fr) { const s0 = f * L - tw / 2, s1 = f * L + tw / 2, p = at(s0), q = at(s1); out.push(p, [p[0] + n[0] * t, p[1] + n[1] * t], [q[0] + n[0] * t, q[1] + n[1] * t], q); }
  return out;
}
const DEG = Math.PI / 180;

// ================= TRIANGLE LIGHT BOX =================
// scene silhouettes for one layer: k = 0 is the back (sky), n-1 the front. Triangle W wide, Ht high, apex at (W/2, 0).
function triScene(scene, k, n, W, Ht) {
  const wood = [], holes = [], gy = Ht, cx = W / 2;
  const depth = n === 3 ? [0, 2, 3][k] : k; // 0 sky, 1 far, 2 middle, 3 front
  const S = W / 170;
  if (depth === 0) {
    // the sky plate: wood with the moon and stars cut out, a low hill line at the bottom
    wood.push(R(-5, -5, W + 5, Ht + 5));
    if (scene === 'stars') {
      holes.push(P(starPts(8, 15 * S, 4.5 * S, cx, Ht * 0.36)), ...[[-1, 0.5], [1, 0.52]].map(([s, y]) => star(cx + s * W * 0.17, Ht * y, 4.2 * S)));
      for (const [x, y, r] of [[0.38, 0.62, 3], [0.6, 0.66, 3.4], [0.47, 0.74, 2.6], [0.58, 0.8, 3], [0.33, 0.8, 3.2], [0.69, 0.79, 2.6]]) holes.push(star(W * x, Ht * y, r * S, 4, 0.4));
    } else {
      holes.push(moon(cx + W * 0.1, Ht * 0.4, 12 * S));
      for (const [x, y, r] of [[0.44, 0.33, 3.6], [0.42, 0.55, 3], [0.6, 0.62, 2.6], [0.36, 0.72, 3.2], [0.66, 0.76, 3.4], [0.5, 0.68, 2.4], [0.52, 0.22, 2.6]]) holes.push(star(W * x, Ht * y, r * S, 5, 0.45, (x * 7) % 1));
      if (scene !== 'village') for (const [x, y] of [[0.3, 0.85], [0.7, 0.88]]) holes.push(...flake(W * x, Ht * y, 4.2 * S, 0.24));
    }
    return { wood, holes };
  }
  if (depth === 1) {
    const hy = gy - Ht * 0.28;
    wood.push(hills(0, W, hy, Ht * 0.02, 1.4, 0.6, gy + 5));
    if (scene === 'village') {
      for (const [i, [x, w, h]] of [[0.29, 0.1, 0.13], [0.4, 0.09, 0.17], [0.52, 0.11, 0.14], [0.63, 0.09, 0.16]].entries()) { const c = cottage(W * x, hy + Ht * 0.015, W * w, Ht * h, i); wood.push(...c.wood); holes.push(...c.holes); }
    } else for (const [x, h] of [[0.33, 0.17], [0.4, 0.24], [0.47, 0.19], [0.55, 0.26], [0.62, 0.2], [0.68, 0.15]]) wood.push(...pine(W * x, hy + Ht * 0.025 + Ht * h * 0.08, Ht * h, Ht * h * 0.5, 4));
    return { wood, holes };
  }
  if (depth === 2) {
    const hy = gy - Ht * 0.2;
    wood.push(hills(0, W, hy, Ht * 0.018, 1.1, 2.4, gy + 5));
    if (scene === 'village' || scene === 'stars') {
      const c = scene === 'village' ? church(cx - W * 0.12, hy + Ht * 0.02, W * 0.26, Ht * 0.44) : stable(cx - W * 0.12, hy + Ht * 0.02, W * 0.24, Ht * 0.32);
      wood.push(...c.wood); holes.push(...c.holes);
      for (const [x, h] of [[0.3, 0.22], [0.71, 0.25]]) wood.push(...pine(W * x, hy + Ht * 0.02 + Ht * h * 0.08, Ht * h, Ht * h * 0.55, 4));
    } else if (scene === 'deer') {
      wood.push(...deerSil(cx + W * 0.1, hy + Ht * 0.02, Ht * 0.26, 1, 'doe'));
      for (const [x, h] of [[0.32, 0.3], [0.42, 0.22]]) wood.push(...pine(W * x, hy + Ht * 0.02 + Ht * h * 0.08, Ht * h, Ht * h * 0.55, 4));
    } else for (const [x, h] of [[0.33, 0.3], [0.44, 0.24], [0.57, 0.34], [0.67, 0.26]]) wood.push(...pine(W * x, hy + Ht * 0.02 + Ht * h * 0.08, Ht * h, Ht * h * 0.56, 5));
    return { wood, holes };
  }
  // the front layer: snow ground, big pines at the sides, the main figure in the middle
  const hy = gy - Ht * 0.12;
  wood.push(hills(0, W, hy, Ht * 0.012, 0.8, 4.2, gy + 5));
  wood.push(...pine(W * 0.28, hy + Ht * 0.02, Ht * 0.42, Ht * 0.25, 5), ...pine(W * 0.75, hy + Ht * 0.02, Ht * 0.34, Ht * 0.21, 5));
  if (scene === 'deer') wood.push(...deerSil(cx + W * 0.02, hy + Ht * 0.015, Ht * 0.36, 1));
  else if (scene === 'pines') wood.push(...deerSil(cx + W * 0.02, hy + Ht * 0.015, Ht * 0.27, -1, 'doe'));
  else if (scene === 'village') { const c = cottage(cx - W * 0.08, hy + Ht * 0.015, W * 0.17, Ht * 0.2, 0); wood.push(...c.wood); holes.push(...c.holes); }
  else wood.push(...snowman(cx + W * 0.03, hy + Ht * 0.015, Ht * 0.24));
  return { wood, holes };
}
// snowman with a hat and a scarf, bottom centre (cx, yb)
function snowman(cx, yb, h) {
  const r1 = h * 0.24, r2 = h * 0.17, r3 = h * 0.12, y1 = yb - r1, y2 = y1 - r1 - r2 * 0.7, y3 = y2 - r2 - r3 * 0.7;
  return [C(cx, y1, r1), C(cx, y2, r2), C(cx, y3, r3), R(cx - r3 * 1.2, y3 - r3 * 0.75, cx + r3 * 1.2, y3 - r3 * 0.55), R(cx - r3 * 0.75, y3 - r3 * 1.75, cx + r3 * 0.75, y3 - r3 * 0.6),
    ...stroke([[cx - r2 * 0.8, y2], [cx - r2 * 2, y2 - r2 * 0.9]], Math.max(2.2, h * 0.035)), ...stroke([[cx + r2 * 0.8, y2], [cx + r2 * 2, y2 - r2 * 0.7]], Math.max(2.2, h * 0.035))];
}

async function trilight(o, ctx) {
  const { t, kerf: k } = o, W = clamp(o.size, 110, 300), n = clamp(Math.round(o.count || 4), 3, 4);
  const Ht = Math.round(W * 0.9), S = Math.hypot(W / 2, Ht), ang = Math.atan2(Ht, W / 2);
  const b = clamp(W * 0.075, 9, 18), sp = Math.round(clamp(W * 0.085, 13, 22)), D = (n + 1) * sp + t;
  const mb = 8, Hb = Math.round(clamp(W * 0.17, 26, 40)), X = W + 2 * mb, Y = D + 2 * mb;
  const tw = Math.round(clamp(W * 0.12, 12, 26)), tabX = [W * 0.27, W * 0.73];
  const rtl = clamp(S * 0.12, 8, 18), rAt = [0.3, 0.72];
  const parts = [], notes = [], steps = [];
  // outline of a triangle panel (inset = gap to the roof along the slopes), bottom tabs into the deck, roof tabs
  const triPts = (inset, roofTabs) => {
    const dx = inset / Math.sin(ang), Lb = [dx, Ht], Rb = [W - dx, Ht], apex = [W / 2, Ht - (W / 2 - dx) * Math.tan(ang)];
    let pts = [];
    if (roofTabs) pts.push(...tabbed(Lb, apex, rAt, rtl, t)); else pts.push(Lb);
    if (roofTabs) pts.push(...tabbed(apex, Rb, rAt.map(v => 1 - v).reverse(), rtl, t)); else pts.push(apex);
    pts.push(...tabbed(Rb, Lb, tabX.map(x => (W - dx - x) / (W - 2 * dx)).reverse(), tw, t));
    return { pts, apex, dx };
  };
  const view = { kind: 'iso', az: 22, el: 15, t, faces: [] };
  const zb = Hb; // deck top
  // FRONT frame and BACK
  const fr = triPts(0, true), inner = offsetPoly([[0, Ht], [W / 2, 0], [W, Ht]].reverse(), -b);
  const front = part('front', 'Front frame', W, Ht + t, { main: true });
  front.cut.push(P(offsetPoly(fr.pts, k / 2)), P(roundPts(inner, 4)));
  const back = part('back', 'Back', W, Ht + t);
  back.cut.push(P(offsetPoly(fr.pts, k / 2)));
  // LAYERS
  const layers = [];
  for (let i = 0; i < n; i++) {
    const lp = triPts(0.6, false), p = part(`layer-${i + 1}`, `Scene layer ${i + 1} (${i === 0 ? 'back' : i === n - 1 ? 'front' : 'middle'})`, W, Ht + t, { res: 10 });
    const lb = b * 0.85, reg = offsetPoly([[0, Ht], [W / 2, 0], [W, Ht]].reverse(), -lb);
    const sc = triScene(o.scene, i, n, W, Ht);
    const op = cached(`tri|${o.scene}|${i}|${n}|${W}`, () => openings([P(roundPts(reg, 3))], sc.wood, sc.holes, { res: 9 }));
    p.cut.push(P(offsetPoly(lp.pts, k / 2)));
    if (op) p.cut.push(op);
    layers.push(p);
  }
  // ROOF sides: slots for the roof tabs of the front and the back
  const ov = 4, RL = D + 2 * ov;
  const roofs = [];
  for (const i of [1, 2]) {
    const ext = i === 1 ? t : 0, RW = S + ext + 2;
    const p = part(`side-${i}`, i === 1 ? 'Side 1 (overlaps at the top)' : 'Side 2', RL, RW);
    p.cut.push(R(-k / 2, -k / 2, RL + k / 2, RW + k / 2));
    for (const x of [ov + t / 2, ov + D - t / 2]) for (const r of rAt) p.cut.push(slot(x, ext + S - r * S, rtl, true, t, k));
    // a row of little stars engraved along the bottom edge
    for (let x = ov + sp; x < RL - ov - sp / 2; x += sp) p.eng.push(star(x, RW - 9, 3.2));
    roofs.push(p);
  }
  // BASE: a finger-jointed box; its top (the deck) takes the panel tabs and lets the light up between them
  const fb = fingerBox({ X, Y, Z: Hb, t, kerf: k, bottom: true, top: true });
  const deck = part('deck', 'Base top (deck)', X, Y, { cut: [fb.top.d] });
  const yPanel = j => mb + t / 2 + j * sp; // centre of panel j (0 = front ... n + 1 = back), from the deck's front edge
  for (let j = 0; j <= n + 1; j++) for (const x of tabX) deck.cut.push(slot(mb + x, Y - yPanel(j), tw, false, t, k));
  for (let j = 0; j <= n; j++) {
    const y0 = Y - yPanel(j + 1) + t / 2 + 2.5, y1 = Y - yPanel(j) - t / 2 - 2.5;
    if (y1 - y0 > 3) deck.cut.push(roundRectD(mb + W * 0.3, y0, mb + W * 0.7, y1, Math.min(2, (y1 - y0) / 2)));
  }
  const bfront = part('base-front', 'Base front', X, Hb, { cut: [fb.front.d] });
  const lines2 = [o.words, o.name].filter(s => s && s.trim());
  for (const [i, s] of lines2.entries()) bfront.eng.push(...await words(ctx, s, o.font, lines2.length > 1 ? { x0: t + 8, y0: i ? Hb * 0.53 : 5, x1: X - t - 8, y1: i ? Hb - t - 3 : Hb * 0.47 } : { x0: t + 10, y0: 5, x1: X - t - 10, y1: Hb - t - 4 }));
  const bback = part('base-back', 'Base back (cable hole)', X, Hb, { cut: [fb.back.d, C(X / 2, Hb - t - 7, 4 - k / 2)] });
  const bl = part('base-left', 'Base left', Y, Hb, { cut: [fb.left.d] }), br = part('base-right', 'Base right', Y, Hb, { cut: [fb.right.d] });
  const bbot = part('base-bottom', 'Base bottom', X, Y, { cut: [fb.bottom.d] });
  parts.push(front, ...layers, back, ...roofs, deck, bfront, bback, bl, br, bbot);
  // finished look: base, then the triangle from the back to the front, then the side we see
  const z0 = zb, yF = Y - mb; // front face of the front panel (world y)
  const panelFace = (name, j, shade, glow, tint) => ({ [glow ? 'glow' : 'name']: name, o: [mb, yF - j * sp + (glow ? 1.5 : 0), z0 + Ht], u: [1, 0, 0], v: [0, 0, -1], shade, tint });
  view.floor = [[0, 0], [X, 0], [X, Y], [0, Y]];
  view.faces.push({ name: 'deck', o: [0, 0, zb], u: [1, 0, 0], v: [0, 1, 0], shade: -0.04 });
  view.faces.push(panelFace('back', n + 1, 0.15), panelFace('back', n + 1, 0, true));
  for (let i = 0; i < n; i++) view.faces.push(panelFace(`layer-${i + 1}`, n - i, 0.07 * i, false, [0.75, 0.5, 0.28, 0][i + 4 - n]));
  view.faces.push(panelFace('front', 0, 0));
  // the right side lies on the slope: its long edge runs along y, its width goes down the slope from the top
  const cs = Math.cos(ang), sn = Math.sin(ang);
  view.faces.push({ name: 'side-2', o: [mb + W / 2 + t * sn, Y - mb + ov, z0 + Ht + t * cs], u: [0, -1, 0], v: [cs, 0, -sn], shade: 0.12 });
  view.faces.push({ name: 'base-front', o: [0, Y, Hb], u: [1, 0, 0], v: [0, 0, -1] }, { name: 'base-right', o: [X, Y, Hb], u: [0, -1, 0], v: [0, 0, -1], shade: 0.18 });
  notes.push(`Light box ${X} × ${Y} mm, ${Hb + Ht} mm high, with ${n} scene layers ${sp} mm apart. Slots fit ${t} mm wood (kerf ${k} mm).`);
  notes.push('Lay a short USB LED strip (warm white) on the base bottom: the light comes up through the windows in the deck and lights the layers from below. The cable goes out through the hole in the base back.');
  steps.push('Engrave, then cut all pieces.', 'Glue the base walls into the base bottom (fingers lock the corners). Stick the LED strip on the bottom, cable out of the back hole.',
    'Put the deck on the base, the slot rows running from front to back.', `Push the back, the ${n} scene layers (layer 1 next to the back) and the front frame into their slots, tabs down.`,
    'Lay side 2 on one slope so the front and back tabs pass through its slots, then side 1 on the other slope; it overlaps side 2 at the top. Glue along the top and the slopes.');
  return { parts, notes, steps, view, sizeText: `Triangle light box <b>${X} × ${Y} × ${Hb + Ht} mm</b>, ${n} layers` };
}

// ================= CUBE LANTERN =================
// a window scene: silhouettes standing on snow in the window opening, or snowflakes cut through
function windowScene(kind, b) {
  const w = b.x1 - b.x0, h = b.y1 - b.y0, cx = (b.x0 + b.x1) / 2, gy = b.y1, wood = [], holes = [];
  if (kind === 'flakes') {
    wood.push(R(b.x0 - 5, b.y0 - 5, b.x1 + 5, b.y1 + 5));
    holes.push(...flake(cx, b.y0 + h * 0.4, w * 0.25, 0.11));
    for (const [x, y, r] of [[0.17, 0.66, 0.09], [0.83, 0.66, 0.09], [0.33, 0.88, 0.075], [0.67, 0.88, 0.075]]) holes.push(...flake(b.x0 + w * x, b.y0 + h * y, w * r, 0.15));
    return { wood, holes };
  }
  const hy = gy - h * 0.14;
  wood.push(hills(b.x0 - 4, b.x1 + 4, hy, h * 0.02, 1.2, 1.5, gy + 6));
  if (kind === 'cabin') {
    const c = cottage(b.x0 + w * 0.12, hy + h * 0.03, w * 0.5, h * 0.42, 0);
    wood.push(...c.wood, ...pine(b.x0 + w * 0.78, hy + h * 0.06, h * 0.6, w * 0.34, 5)); holes.push(...c.holes);
  } else if (kind === 'deer') {
    wood.push(...deerSil(cx + w * 0.05, hy + h * 0.025, h * 0.55, 1), ...pine(b.x0 + w * 0.13, hy + h * 0.06, h * 0.55, w * 0.3, 5));
  } else {
    const c = church(b.x0 + w * 0.14, hy + h * 0.03, w * 0.6, h * 0.72);
    wood.push(...c.wood, ...pine(b.x0 + w * 0.86, hy + h * 0.06, h * 0.42, w * 0.24, 4)); holes.push(...c.holes);
  }
  return { wood, holes };
}
async function cubelantern(o, ctx) {
  const { t, kerf: k } = o, S = clamp(o.size, 70, 200), H = Math.round(S * 1.12), parts = [], notes = [], steps = [];
  const m = Math.round(clamp(S * 0.12, 9, 16)), mbot = Math.round(m * 1.7);
  const kinds = o.scene === 'mix' ? ['cabin', 'deer', 'church', 'flakes'] : Array(4).fill(o.scene);
  const fb = fingerBox({ X: S, Y: S, Z: H, t, kerf: k, bottom: true, top: false });
  const winPts = () => { const w = S - 2 * m, r = w / 2; return [[m, H - mbot], [m, m + r], ...arcPts(S / 2, m + r, r, r, Math.PI, 2 * Math.PI, 28).slice(1, -1), [S - m, m + r], [S - m, H - mbot]]; };
  const names = ['front', 'right', 'back', 'left'], labels = ['Front wall', 'Right wall', 'Back wall', 'Left wall'];
  for (let i = 0; i < 4; i++) {
    const nm = names[i], p = part(nm, `${labels[i]} (${XMAS3_SCENES.cubelantern[kinds[i]].toLowerCase()})`, S, H, { res: 10 });
    p.cut.push(fb[nm].d);
    const reg = winPts(), sc = windowScene(kinds[i], { x0: m, y0: m, x1: S - m, y1: H - mbot });
    const op = cached(`cube|${kinds[i]}|${S}`, () => openings([P(reg)], sc.wood, sc.holes, { res: 10 }));
    if (op) p.cut.push(op);
    // a thin engraved line around the window
    p.eng.push(P(offsetPoly(reg, 2.6)) + Prev(offsetPoly(reg, 1.8)));
    const rail = { x0: m + 2, y0: H - mbot + 4, x1: S - m - 2, y1: H - t - 2.5 };
    const s = i === 0 ? o.words : i === 2 ? lines(o.name).join(' & ') : '';
    const w = s ? await words(ctx, s, o.font, rail) : [];
    if (w.length) p.eng.push(...w);
    else for (let j = 0; j < 3; j++) p.eng.push(star(S / 2 + (j - 1) * (rail.y1 - rail.y0) * 1.6, (rail.y0 + rail.y1) / 2, (rail.y1 - rail.y0) * 0.42));
    if (i === 0) p.main = true;
    parts.push(p);
  }
  const bottom = part('bottom', 'Bottom', S, S, { cut: [fb.bottom.d] });
  bottom.eng.push(ring(S / 2, S / 2, 20.5, 0.6));
  const rim = part('rim', 'Top rim (glue on top, keeps the top open)', S, S);
  const ro = S / 2 - m * 0.75;
  rim.cut.push(R(-k / 2, -k / 2, S + k / 2, S + k / 2), C(S / 2, S / 2, ro - k / 2));
  for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) rim.eng.push(star(S / 2 + x * (S / 2 - m * 0.42), S / 2 + y * (S / 2 - m * 0.42), m * 0.26));
  const tl = part('tealight-ring', 'Tea light ring (glue on the bottom)', 50, 50, { cut: [C(25, 25, 25 + k / 2), C(25, 25, 19.75 - k / 2)] });
  parts.push(bottom, rim, tl);
  const view = { kind: 'iso', az: 32, el: 20, t, floor: [[0, 0], [S, 0], [S, S], [0, S]], faces: [
    { name: 'back', o: [0, t, H], u: [1, 0, 0], v: [0, 0, -1], shade: 0.3, noEng: true, tint: 0.35 },
    { name: 'left', o: [t, S, H], u: [0, -1, 0], v: [0, 0, -1], shade: 0.38, noEng: true, tint: 0.3 },
    { name: 'tealight-ring', o: [S / 2 - 25, S / 2 - 25, t + 1], u: [1, 0, 0], v: [0, 1, 0], shade: 0.1 },
    { glow: 'front', o: [0, S - 2, H], u: [1, 0, 0], v: [0, 0, -1] }, { glow: 'right', o: [S - 2, S, H], u: [0, -1, 0], v: [0, 0, -1] },
    { name: 'front', o: [0, S, H], u: [1, 0, 0], v: [0, 0, -1] }, { name: 'right', o: [S, S, H], u: [0, -1, 0], v: [0, 0, -1], shade: 0.16 },
    { name: 'rim', o: [0, 0, H + t], u: [1, 0, 0], v: [0, 1, 0], shade: -0.05 }] };
  notes.push(`Lantern ${S} × ${S} × ${H + t} mm. Finger joints fit ${t} mm wood (kerf ${k} mm).`);
  notes.push('Use a battery tea light. Glue tracing paper or baking paper behind the windows for a soft glow.');
  steps.push('Engrave, then cut all pieces.', 'Push the four walls into the bottom; the fingers lock the corners. Glue the joints.',
    'Glue the top rim on the walls (the opening stays free).', 'Glue the tea light ring in the middle of the bottom and put a battery tea light in it.');
  return { parts, notes, steps, view, sizeText: `Cube lantern <b>${S} × ${S} × ${H + t} mm</b>` };
}

// ================= STAR LIGHT BOX =================
function centroid(p) { let a = 0, x = 0, y = 0; for (let i = 0; i < p.length; i++) { const q = p[i], r = p[(i + 1) % p.length], c = q[0] * r[1] - r[0] * q[1]; a += c; x += (q[0] + r[0]) * c; y += (q[1] + r[1]) * c; } return [x / (3 * a), y / (3 * a)]; }
async function starlight(o, ctx) {
  const { t, kerf: k } = o, W = clamp(o.size, 110, 300), Hs = Math.round(clamp(W * 0.25, 35, 70)), notes = [], steps = [];
  const pts = flexShape('star', W), [cx, cy] = centroid(pts), Rr = W * 0.5;
  const fb = flexBox({ pts, H: Hs, t, kerf: k, lid: false, pitch: 2 });
  const parts = fb.parts;
  const back = parts.find(p => p.name === 'bottom');
  Object.assign(back, { name: 'back', label: 'Back (LED hole)' });
  const ledR = clamp(W * 0.05, 6, 12);
  back.cut.push(C(cx, cy, ledR - k / 2));
  const front = part('front', 'Front (cut-outs)', back.w, back.h, { main: true, res: 10 });
  front.cut.push(back.cut[0]);
  const reg = offsetPts(pts, -clamp(W * 0.07, 8, 14)), holes = [], keep = [];
  const name = lines(o.name)[0];
  const band = name ? { x0: cx - W * 0.2, y0: cy + W * 0.1, x1: cx + W * 0.2, y1: cy + W * 0.19 } : null;
  if (band) keep.push(roundRectD(band.x0 - 3, band.y0 - 3, band.x1 + 3, band.y1 + 3, 4));
  const armAt = (i, d) => { const a = -Math.PI / 2 + i * 2 * Math.PI / 5; return [cx + Math.cos(a) * d, cy + Math.sin(a) * d]; };
  const ccy = band ? cy - W * 0.03 : cy;
  if (o.scene === 'flakes') {
    holes.push(...flake(cx, ccy, Rr * (band ? 0.3 : 0.36), 0.11));
    for (let i = 0; i < 5; i++) { const [x, y] = armAt(i, Rr * 0.62); holes.push(...laceFlake(x, y, Rr * 0.12)); }
  } else if (o.scene === 'reindeer') {
    holes.push(...deerSil(cx + W * 0.01, ccy + Rr * 0.3, Rr * 0.62, 1));
    for (let i = 0; i < 5; i++) { const [x, y] = armAt(i, Rr * 0.62); holes.push(star(x, y, Rr * 0.08, 5, 0.45)); }
  } else if (o.scene === 'tree') {
    holes.push(...pine(cx, ccy + Rr * 0.34, Rr * 0.66, Rr * 0.5, 5));
    for (let i = 0; i < 5; i++) { const [x, y] = armAt(i, Rr * 0.62); holes.push(...(i ? laceFlake(x, y, Rr * 0.1) : [star(x, y, Rr * 0.1)])); }
  } else {
    for (let y = cy - Rr; y < cy + Rr; y += Rr * 0.17) for (let x = cx - Rr; x < cx + Rr; x += Rr * 0.17) {
      const jx = x + ((Math.round(y / Rr * 6) % 2) ? Rr * 0.085 : 0), r = Rr * (0.035 + 0.025 * (((jx * 7 + y * 3) % 5) / 5));
      holes.push(star(jx, y, r, 5, 0.45, (jx + y) % 1));
    }
  }
  const op = cached(`star|${o.scene}|${W}|${!!band}`, () => openings([P(reg)], [P(reg)], holes, { res: 10, keep }));
  if (op) front.cut.push(op);
  if (band) front.eng.push(...await words(ctx, name, o.font, band));
  front.eng.push(P(offsetPts(pts, -3.2)) + Prev(offsetPts(pts, -4)));
  parts.splice(parts.indexOf(back), 0, front);
  for (const p of parts) if (/^wall/.test(p.name)) p.label = p.label.replace('Wall strip', 'Bending side');
  notes.push(`Star ${f2(back.w)} × ${f2(back.h)} mm, ${Hs} mm deep. ${fb.notes[0]}`);
  notes.push(`Put a battery LED (fairy lights or a puck light) inside through the ${Math.round(ledR * 2)} mm hole in the back.`);
  steps.push('Engrave the front, then cut all pieces.', 'Lay the back flat. Wrap the bending side round its edge, hinge cuts inside, gluing as you go; tape it while it dries.',
    'Glue the joint patch inside across the seam' + (fb.strips > 1 ? 's' : '') + '.', 'Glue the front into the other edge of the side, cut-outs facing out.', 'Push the LED lights in through the hole in the back.');
  const view = { kind: 'iso', az: 16, el: 12, t, faces: [
    { extrude: 'front', o: [0, 0, back.h], u: [1, 0, 0], v: [0, 0, -1], dir: [0, 1, 0], len: Hs },
    { glow: 'front', o: [0, Hs - 2, back.h], u: [1, 0, 0], v: [0, 0, -1] },
    { name: 'front', o: [0, Hs, back.h], u: [1, 0, 0], v: [0, 0, -1] }] };
  return { parts, notes, steps, view, sizeText: `Star light box <b>${f2(back.w)} × ${f2(back.h)} × ${Hs} mm</b>` };
}

// ================= CHRISTMAS VILLAGE =================
// a house front: body profile (left to right, heights above the ground) from x = 0 to bw, window holes, engraving
function facade(type, H, i) {
  const pr = [], holes = [], eng = [], sw = s => pr.push(...s);
  let bw, wh, door = null;
  const roofLines = (x0, x1, yEave, yPeak, xPeak) => { // shingle rows on a gable (heights)
    for (let y = yEave + (yPeak - yEave) * 0.18; y < yPeak - (yPeak - yEave) * 0.12; y += Math.max(4, (yPeak - yEave) * 0.16)) {
      const a = lerp(x0, xPeak, (y - yEave) / (yPeak - yEave)) + 2, b = lerp(x1, xPeak, (y - yEave) / (yPeak - yEave)) - 2;
      if (b - a > 4) eng.push(['line', a, y, b]);
    }
  };
  const win = (x, y, w, h) => holes.push(...pane(x, -y, w, h).map(d => d));
  switch (type) {
    case 'church': {
      bw = H * 0.72; wh = H * 0.5; const tx = bw * 0.64, tw = H * 0.24, nr = H * 0.7;
      sw([[0, wh], [0 - 3, wh], [tx * 0.5, nr], [tx, wh + (nr - wh) * 0.2], [tx, H * 0.74], [tx - 2.5, H * 0.74], [tx + tw / 2, H * 0.93], [tx + tw / 2 - 1.6, H * 0.93], [tx + tw / 2 - 1.6, H * 0.955], [tx + tw / 2 - 4.6, H * 0.955], [tx + tw / 2 - 4.6, H * 0.955 + 3],
        [tx + tw / 2 - 1.6, H * 0.955 + 3], [tx + tw / 2 - 1.6, H], [tx + tw / 2 + 1.6, H], [tx + tw / 2 + 1.6, H * 0.955 + 3], [tx + tw / 2 + 4.6, H * 0.955 + 3], [tx + tw / 2 + 4.6, H * 0.955], [tx + tw / 2 + 1.6, H * 0.955], [tx + tw / 2 + 1.6, H * 0.93],
        [tx + tw + 2.5, H * 0.74], [tx + tw, H * 0.74], [tx + tw, 0]]);
      bw = tx + tw;
      for (const x of [tx * 0.28, tx * 0.72]) holes.push(arch(x, -wh * 0.3, tx * 0.16, wh * 0.46));
      holes.push(C(tx * 0.5, -(wh + (nr - wh) * 0.4), (nr - wh) * 0.22));
      holes.push(arch(tx + tw / 2, -H * 0.52, tw * 0.3, H * 0.14));
      door = { x: tx + tw / 2, w: tw * 0.46, h: wh * 0.42, arch: true };
      break;
    }
    case 'step': {
      bw = H * 0.58; wh = H * 0.55; const top = H * 0.88, n = 4, sx = bw * 0.1, sy = (top - wh) / (n + 0.5);
      const L = [[0, wh]]; for (let j = 1; j <= n; j++) L.push([sx * (j - 1), wh + sy * (j - 0.5)], [sx * j, wh + sy * (j - 0.5)]);
      L.push([sx * n, top], [bw / 2 - 2.5, top], [bw / 2 - 2.5, top + H * 0.03], [bw / 2 + 2.5, top + H * 0.03], [bw / 2 + 2.5, top]);
      const Rr = L.slice(1).reverse().map(([x, y]) => [bw - x, y]).filter(([x]) => x > bw / 2 + 2.5);
      sw([[0, 0], ...L, ...Rr.slice(0), [bw, wh], [bw, 0]].slice(1));
      for (const r of [0.34, 0.62]) for (const c of [0.28, 0.72]) win(bw * c, wh * r + H * 0.05, bw * 0.2, H * 0.1);
      win(bw / 2, wh + (top - wh) * 0.42, bw * 0.16, H * 0.08);
      door = { x: bw / 2, w: bw * 0.2, h: wh * 0.3 };
      break;
    }
    case 'tall': {
      bw = H * 0.42; wh = H * 0.66; const pk = H * 0.95;
      sw([[-3, wh], [bw / 2, pk], [bw + 3, wh], [bw, wh], [bw, 0]]); pr.unshift([0, wh]);
      for (const r of [0.36, 0.66]) win(bw / 2, wh * r + H * 0.04, bw * 0.34, H * 0.1);
      win(bw / 2, wh + (pk - wh) * 0.32, bw * 0.2, H * 0.07);
      door = { x: bw / 2, w: bw * 0.3, h: wh * 0.24 };
      roofLines(0, bw, wh, pk, bw / 2);
      break;
    }
    case 'bell': {
      bw = H * 0.56; wh = H * 0.52; const top = H * 0.84;
      const curve = []; for (let j = 0; j <= 16; j++) { const u = j / 16, x = lerp(bw * 0.08, bw * 0.34, u), y = wh + (top - wh) * (0.5 - 0.5 * Math.cos(Math.PI * u)); curve.push([x, y]); }
      sw([[0, wh], [bw * 0.08, wh], ...curve, [bw * 0.34, top], ...[[bw / 2 - 3, top + H * 0.04], [bw / 2, top + H * 0.07], [bw / 2 + 3, top + H * 0.04]], [bw * 0.66, top], ...curve.slice().reverse().map(([x, y]) => [bw - x, y]), [bw * 0.92, wh], [bw, wh], [bw, 0]]);
      holes.push(R(bw * 0.14, -wh * 0.46, bw * 0.56, -wh * 0.16));
      eng.push(['awn', bw * 0.11, wh * 0.46, bw * 0.59, wh * 0.54]);
      win(bw * 0.3, wh * 0.74, bw * 0.2, H * 0.1); win(bw * 0.7, wh * 0.74, bw * 0.2, H * 0.1);
      win(bw / 2, wh + (top - wh) * 0.45, bw * 0.18, H * 0.09);
      door = { x: bw * 0.77, w: bw * 0.2, h: wh * 0.38 };
      break;
    }
    case 'twin': {
      bw = H * 0.78; wh = H * 0.46; const pk = H * 0.68;
      sw([[-3, wh], [bw * 0.25, pk], [bw / 2, wh + 1], [bw * 0.75, pk], [bw + 3, wh], [bw, wh], [bw, 0]]); pr.unshift([0, wh]);
      for (const c of [0.25, 0.75]) { win(bw * c, wh * 0.66, bw * 0.15, H * 0.1); win(bw * c, wh + (pk - wh) * 0.3, bw * 0.1, H * 0.07); }
      door = { x: bw * 0.5, w: bw * 0.12, h: wh * 0.36 };
      roofLines(0, bw / 2, wh, pk, bw * 0.25); roofLines(bw / 2, bw, wh, pk, bw * 0.75);
      break;
    }
    case 'cottage': {
      bw = H * 0.72; wh = H * 0.4; const pk = H * 0.64;
      sw([[-3, wh], [bw * 0.3, pk], [bw * 0.44, pk], [bw * 0.44, pk + H * 0.08], [bw * 0.56, pk + H * 0.08], [bw * 0.56, pk], [bw * 0.7, pk], [bw + 3, wh], [bw, wh], [bw, 0]]); pr.unshift([0, wh]);
      win(bw * 0.24, wh * 0.56, bw * 0.17, H * 0.11); win(bw * 0.76, wh * 0.56, bw * 0.17, H * 0.11);
      win(bw / 2, wh + (pk - wh) * 0.42, bw * 0.12, H * 0.07);
      door = { x: bw / 2, w: bw * 0.15, h: wh * 0.55 };
      break;
    }
    default: { // gable with a chimney
      bw = H * 0.62; wh = H * 0.5; const pk = H * 0.78, cxm = bw * 0.72;
      const yAt = x => lerp(pk, wh, (x - bw / 2) / (bw / 2 + 3));
      sw([[-3, wh], [bw / 2, pk], [cxm, yAt(cxm)], [cxm, pk + H * 0.02], [cxm + bw * 0.1, pk + H * 0.02], [cxm + bw * 0.1, yAt(cxm + bw * 0.1)], [bw + 3, wh], [bw, wh], [bw, 0]]); pr.unshift([0, wh]);
      for (const c of [0.26, 0.74]) win(bw * c, wh * 0.68, bw * 0.2, H * 0.11);
      win(bw / 2, wh + (pk - wh) * 0.34, bw * 0.16, H * 0.08);
      door = { x: bw * 0.26, w: bw * 0.18, h: wh * 0.36 };
      roofLines(0, bw, wh, pk, bw / 2);
    }
  }
  if (type !== 'step' && type !== 'church' && type !== 'bell' && pr[0][0] !== 0) pr.unshift([0, wh]);
  void i;
  return { bw, wh, pr, holes, eng, door };
}
const VILLAGE_ROWS = {
  town: ['gable', 'step', 'church', 'tall', 'bell', 'twin', 'cottage', 'step'],
  cottages: ['cottage', 'gable', 'twin', 'cottage', 'tall', 'gable', 'cottage', 'twin'],
  gables: ['step', 'bell', 'tall', 'step', 'bell', 'tall', 'step', 'bell'],
};
async function village(o, ctx) {
  const { t, kerf: k } = o, H = clamp(o.size, 90, 300), n = clamp(o.count || 6, 5, 8), parts = [], notes = [], steps = [];
  const sw = t + 0.2, c = Math.round(5 + t / 2), e = c + sw / 2 + 6, He = Math.round(H * 0.36);
  const names = lines(o.name), types = VILLAGE_ROWS[o.scene] || VILLAGE_ROWS.town;
  const faces = [];
  for (let i = 0; i < n; i++) {
    const fc = facade(types[i % types.length], H * (o.scene === 'town' && types[i] !== 'church' ? 0.86 : 1) * (0.94 + 0.06 * ((i * 5) % 3) / 2), i);
    const Wf = fc.bw + 2 * e, hp = Math.max(...fc.pr.map(q => q[1]));
    const Y = y => hp - y; // height above the ground -> piece y
    const pts = [[0, Y(0)], [0, Y(He)], [c - sw / 2, Y(He)], [c - sw / 2, Y(He / 2 - 0.3)], [c + sw / 2, Y(He / 2 - 0.3)], [c + sw / 2, Y(He)], [e, Y(He)]];
    for (const [x, y] of fc.pr) pts.push([e + x, Y(y)]);
    pts.push([e + fc.bw, Y(He)], [Wf, Y(He)], [Wf, Y(0)], [Wf - c + sw / 2, Y(0)], [Wf - c + sw / 2, Y(He / 2)], [Wf - c - sw / 2, Y(He / 2)], [Wf - c - sw / 2, Y(0)]);
    const p = part(`house-${i + 1}`, `House ${i + 1} (${fc.door?.arch ? 'church' : types[i % types.length]})`, Wf, hp, i === 0 ? { main: true } : {});
    p.cut.push(P(offsetPoly(pts, k / 2)));
    for (const d of fc.holes) p.cut.push(...moveD([d], e, hp));
    // engraving: shingles, door, ground line, window sills, a name plaque
    const hb = fc.holes.map(d => bboxOf([d])).map(b => ({ x0: e + b.x0 - 1.2, x1: e + b.x1 + 1.2, y0: hp + b.y0 - 1.2, y1: hp + b.y1 + 1.2 }));
    for (const g of fc.eng) {
      if (g[0] === 'awn') { // a striped shop awning above the big window
        const x0 = e + g[1], x1 = e + g[3], y0 = Y(g[4]), y1 = Y(g[2]), nS = Math.max(4, Math.round((x1 - x0) / 7)), sw2 = (x1 - x0) / nS;
        p.eng.push(P([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) + Prev([[x0 + 0.8, y0 + 0.8], [x1 - 0.8, y0 + 0.8], [x1 - 0.8, y1 - 0.8], [x0 + 0.8, y1 - 0.8]]));
        for (let j = 0; j < nS; j += 2) p.eng.push(R(x0 + j * sw2, y0, x0 + (j + 1) * sw2, y1));
        continue;
      }
      if (g[0] !== 'line') continue;
      const y = Y(g[2]); let segs = [[e + g[1], e + g[3]]];
      for (const b of hb) if (y > b.y0 && y < b.y1) segs = segs.flatMap(([a, c]) => [[a, Math.min(c, b.x0)], [Math.max(a, b.x1), c]]).filter(([a, c]) => c - a > 2);
      for (const [a, c] of segs) p.eng.push(R(a, y - 0.35, c, y + 0.35));
    }
    if (fc.door) {
      const d = fc.door, x0 = e + d.x - d.w / 2, x1 = e + d.x + d.w / 2, y0 = Y(d.h);
      const sh = d.arch ? [[x0, Y(0) - 1.5], [x0, y0 + d.w / 2], ...arcPts(e + d.x, y0 + d.w / 2, d.w / 2, d.w / 2, Math.PI, 2 * Math.PI, 12).slice(1, -1), [x1, y0 + d.w / 2], [x1, Y(0) - 1.5]] : [[x0, Y(0) - 1.5], [x0, y0], [x1, y0], [x1, Y(0) - 1.5]];
      p.eng.push(P(sh) + Prev(offsetPoly(sh, -1.1)), C(x1 - d.w * 0.22, Y(d.h * 0.45), Math.max(0.9, d.w * 0.05)));
    }
    p.eng.push(R(1.5, Y(1.6), Wf - 1.5, Y(1)));
    const nm = names[i];
    if (nm) {
      const pw = Math.min(fc.bw * 0.66, H * 0.42), ph = Math.max(7, H * 0.075), py = Y(fc.wh) + ph * 0.35, px = e + fc.bw / 2;
      p.eng.push(roundRectD(px - pw / 2, py, px + pw / 2, py + ph, 2) + Prev(offsetPoly([[px - pw / 2 + 0.9, py + 0.9], [px + pw / 2 - 0.9, py + 0.9], [px + pw / 2 - 0.9, py + ph - 0.9], [px - pw / 2 + 0.9, py + ph - 0.9]], 0)));
      p.eng.push(...await words(ctx, nm, o.font, { x0: px - pw / 2 + 2.4, y0: py + 1.8, x1: px + pw / 2 - 2.4, y1: py + ph - 1.8 }));
      // keep the plaque clear of window holes: drop holes that touch it
      const pb = { x0: px - pw / 2 - 1.5, y0: py - 1.5, x1: px + pw / 2 + 1.5, y1: py + ph + 1.5 };
      p.cut = p.cut.filter((d, j) => { if (!j) return true; const b = bboxOf([d]); return b.x1 < pb.x0 || b.x0 > pb.x1 || b.y1 < pb.y0 || b.y0 > pb.y1; });
    }
    parts.push(p);
    faces.push({ name: p.name, Wf, hp });
  }
  // finished look: a zigzag row, each house crossing the next at its end slots
  const th = 24 * DEG, view = { kind: 'iso', az: 8, el: 16, t, faces: [] };
  let Q = [0, 0];
  const placed = faces.map((f, i) => {
    const a = i % 2 ? -th : th, d = [Math.cos(a), Math.sin(a)], o0 = [Q[0] - c * d[0], Q[1] - c * d[1]];
    Q = [Q[0] + (f.Wf - 2 * c) * d[0], Q[1] + (f.Wf - 2 * c) * d[1]];
    return { ...f, d, o0, depth: o0[1] + d[1] * f.Wf / 2 };
  });
  const xs = placed.flatMap(q => [q.o0[0], q.o0[0] + q.d[0] * q.Wf]), ys = placed.flatMap(q => [q.o0[1], q.o0[1] + q.d[1] * q.Wf]);
  view.floor = [[Math.min(...xs) - 10, Math.min(...ys) - 12], [Math.max(...xs) + 10, Math.min(...ys) - 12], [Math.max(...xs) + 10, Math.max(...ys) + 12], [Math.min(...xs) - 10, Math.max(...ys) + 12]];
  for (const q of placed.slice().sort((a, b) => a.depth - b.depth)) {
    const nrm = [-q.d[1], q.d[0]];
    view.faces.push({ glow: q.name, o: [q.o0[0] - nrm[0] * 2, q.o0[1] - nrm[1] * 2, q.hp], u: [q.d[0], q.d[1], 0], v: [0, 0, -1] });
    view.faces.push({ name: q.name, o: [q.o0[0], q.o0[1], q.hp], u: [q.d[0], q.d[1], 0], v: [0, 0, -1] });
  }
  notes.push(`${n} houses up to ${Math.round(H)} mm high. The end slots (${f2(t + 0.2)} mm once cut) let each house cross the next; the joins are ${He} mm high.`);
  notes.push('Stand them in a zigzag row or close the ring. Put battery tea lights or a string of fairy lights behind: the windows glow.');
  steps.push('Engrave, then cut all the houses.', 'Join house 1 and house 2: the slot from the bottom at the right end of house 1 slides over the slot from the top at the left end of house 2.',
    'Go on the same way to the last house. Turn the joins to make a zigzag row, or join the last house to the first for a ring.', 'No glue is needed; a drop of glue keeps a ring for good.');
  return { parts, notes, steps, view, sizeText: `${n} houses, up to <b>${Math.round(H)} mm</b> high` };
}

// ================= ADVENT TREE =================
// a keyhole for a screw head (head in the round part, slides down onto the neck), round part at (cx, cy)
function keyhole(cx, cy, k = 0) {
  const R0 = 4.3 - k / 2, n = 2 - k / 2, a = Math.asin(n / R0), top = cy - 9;
  return P([...arcPts(cx, cy, R0, R0, -Math.PI / 2 + a, 1.5 * Math.PI - a, 30), ...arcPts(cx, top, n, n, Math.PI, 2 * Math.PI, 10)]);
}
const ADV_ROWS = [1, 2, 3, 4, 5, 6, 3];
// rows of cells from the top: a tier of the tree per row, the last row is the trunk
function advLayout(Ht, t, mode) {
  const rows = ADV_ROWS, nR = rows.length;
  const Hs = Math.round(Ht * 0.12), hb = Math.round(clamp(Ht * 0.07, 20, 30)); // star on top, banner at the bottom
  const pitch = (Ht - Hs - hb - t) / nR, ch = pitch - t, cw = Math.round(ch * (mode === 'pegs' ? 1.05 : 1.12) * 10) / 10;
  const sm = 5, cp = cw + t; // shelf margin past the outer divider, cell pitch
  const X = rows.reduce((a, n) => Math.max(a, n * cp + t + 2 * sm + 22), 0), cx = X / 2;
  const yTop = i => Hs + i * pitch; // top of shelf i
  const rowW = n => n * cp + t;
  const divX = (r, j) => cx - rowW(rows[r]) / 2 + j * cp; // left face of divider j of row r
  const cellC = (r, j) => cx - rowW(rows[r]) / 2 + t + cw / 2 + j * cp;
  return { rows, nR, Hs, hb, pitch, ch, cw, cp, sm, X, cx, yTop, rowW, divX, cellC, Hb: yTop(nR) + t + hb };
}
// the tree outline: a tier per row flaring out at its foot, a star on top, a banner (pot) below the trunk
function advOutline(L, k, extra = []) {
  const { rows, nR, Hs, cx, yTop, rowW, sm, t, Hb } = L, ds = [];
  for (let r = 0; r < nR - 1; r++) {
    const hw = rowW(rows[r]) / 2 + sm + 3, y0 = yTop(r) - 6, y1 = yTop(r + 1) + t + 1, fl = 10 + r * 0.8;
    ds.push(P(roundPts([[cx - hw + 4, y0], [cx + hw - 4, y0], [cx + hw + fl * 0.4, lerp(y0, y1, 0.75)], [cx + hw + fl, y1], [cx - hw - fl, y1], [cx - hw - fl * 0.4, lerp(y0, y1, 0.75)]], 3)));
  }
  const tw = rowW(rows[nR - 1]) / 2 + sm + 3;
  ds.push(R(cx - tw, yTop(nR - 1) - 6, cx + tw, yTop(nR) + t));
  const bw = tw + 16;
  ds.push(P(roundPts([[cx - bw, yTop(nR) + t - 0.5], [cx + bw, yTop(nR) + t - 0.5], [cx + bw - 6, Hb], [cx - bw + 6, Hb]], 3)));
  const Rs = Hs * 0.6;
  ds.push(P(roundPts(starPts(5, Rs, Rs * 0.47, cx, Rs + 1), 1.6)), R(cx - 4, Rs, cx + 4, yTop(0) + 2));
  ds.push(...extra);
  return { ds, Rs, bw, tw };
}
async function advCore(o, ctx) {
  const { t, kerf: k } = o, Ht = clamp(o.size, 250, 390), mode = o.scene === 'pegs' ? 'pegs' : 'drawers', wall = o.mount === 'wall';
  const L = advLayout(Ht, t, mode); L.t = t;
  const { rows, nR, Hs, ch, cw, cp, sm, X, cx, yTop, rowW, divX, cellC, Hb } = L;
  const parts = [], notes = [], steps = [];
  const sh = advOutline(L, k), Rs = sh.Rs;
  const back = part('back', mode === 'pegs' ? 'Tree board' : 'Tree back board', X, Hb, { main: true, res: 10 });
  const bodyD = cached(`advb|${Ht}|${t}|${mode}`, () => solidOutline(sh.ds.map(d => d), [], [cx, Hb / 2], 8));
  back.cut.push(bodyD);
  const words = async (s, box) => { const d = await txt(ctx, s, o.font); return d ? fitArt(d, box) : []; };
  const nums = []; // cell number by row/col: 24 at the top star row ... 1 at the bottom (calendar order: 1 at the bottom left)
  { let n = 1; for (let r = nR - 1; r >= 0; r--) { nums[r] = []; for (let j = 0; j < rows[r]; j++) nums[r][j] = n++; } }
  const numArt = {};
  for (let n = 1; n <= 24; n++) numArt[n] = await txt(ctx, String(n), o.font);
  const yB = yTop(nR) + t; // top of the banner
  const banner = { x0: cx - sh.bw + 10, y0: yB + 3, x1: cx + sh.bw - 10, y1: Hb - 3 };
  // the star: engraved rays; the trunk banner: words and name
  back.eng.push(P(starPts(5, Rs * 0.72, Rs * 0.34, cx, Rs + 1)) + Prev(starPts(5, Rs * 0.62, Rs * 0.29, cx, Rs + 1)));
  const name = lines(o.name).join(' & ');
  const bw2 = (banner.x1 - banner.x0);
  if (wall) {
    back.cut.push(keyhole(cx, Rs + 1 + Rs * 0.1, k));
    for (const s of [-1, 1]) back.cut.push(keyhole(cx + s * (sh.bw - 9), (yB + Hb) / 2 + 4, k));
    banner.x0 += 10; banner.x1 -= 10;
  }
  if (mode === 'drawers' && !wall) { const fx = rowW(rows[nR - 1]) / 2 - 4 - t / 2 - 5; banner.x0 = cx - fx; banner.x1 = cx + fx; }
  const bannerText = [o.words, name].filter(s => s && s.trim());
  if (bannerText.length) {
    const g = await words(bannerText.join('  ·  '), banner);
    back.eng.push(...g);
  }
  void bw2;
  if (mode === 'drawers') {
    const D = Math.round(clamp(ch * 1.15, 40, 60)), tw = Math.min(16, cw * 0.36);
    // shelves: tabs on the back edge into the board, slots for the dividers above and below
    for (let i = 0; i <= nR; i++) {
      const nA = i > 0 ? rows[i - 1] : 0, nB = i < nR ? rows[i] : 0, wr = nA >= nB ? i - 1 : i, n = rows[wr];
      const W = rowW(n) + 2 * sm, x0 = cx - W / 2;
      const pts = [[0, t]];
      // back edge with tabs at the cell centres of the wider row, walking left to right along y = t
      const cs = Array.from({ length: n }, (_, j) => cellC(wr, j) - x0);
      const edge = [[0, t]];
      for (const c of cs) edge.push([c - tw / 2, t], [c - tw / 2, 0], [c + tw / 2, 0], [c + tw / 2, t]);
      edge.push([W, t], [W, t + D], [0, t + D]);
      void pts;
      const p = part(`shelf-${i + 1}`, `Shelf ${i + 1}`, W, t + D);
      p.cut.push(P(offsetPoly(edge, k / 2)));
      for (const r of [i - 1, i]) if (r >= 0 && r < nR) for (let j = 0; j <= rows[r]; j++) p.cut.push(slot(divX(r, j) + t / 2 - x0, t + D * 0.55, D * 0.4, true, t, k));
      // back board slots for this shelf
      for (const c of cs) back.cut.push(slot(c + x0, yTop(i) + t / 2, tw, false, t, k));
      p.sx = x0; parts.push(p);
    }
    // dividers: tabs into the board (back edge) and into the shelves above and below
    for (let r = 0; r < nR; r++) for (let j = 0; j <= rows[r]; j++) {
      const tv = D * 0.4, cy = t + D * 0.55, tb = Math.min(ch * 0.5, 22);
      // piece: x = depth (0 is the board side, tab goes to x < 0... draw with the tab at x 0..t), y = height (0 top)
      const pts = [[t, 0], [cy - tv / 2, 0], [cy - tv / 2, -t], [cy + tv / 2, -t], [cy + tv / 2, 0], [t + D, 0], [t + D, ch], [cy + tv / 2, ch], [cy + tv / 2, ch + t], [cy - tv / 2, ch + t], [cy - tv / 2, ch],
        [t, ch], [t, ch / 2 + tb / 2], [0, ch / 2 + tb / 2], [0, ch / 2 - tb / 2], [t, ch / 2 - tb / 2]];
      const p = part(`divider-${r + 1}-${j + 1}`, `Divider, row ${r + 1}`, t + D, ch + 2 * t);
      p.cut.push(P(offsetPoly(pts.map(([x, y]) => [x, y + t]), k / 2)));
      parts.push(p);
      back.cut.push(slot(divX(r, j) + t / 2, yTop(r) + t + ch / 2, tb, true, t, k));
    }
    // drawers: a finger-jointed tray and a front plate with the number, a star knob
    const dX = cw - 1, dY = D - 1, dZ = ch - 1, fb = fingerBox({ X: dX, Y: dY, Z: dZ, t, kerf: k, bottom: true, top: false });
    const fw = cp - 1.2, fh = ch + t - 1.2, kr = clamp(cw * 0.15, 6, 9);
    for (let r = 0; r < nR; r++) for (let j = 0; j < rows[r]; j++) {
      const n = nums[r][j];
      for (const s of ['front', 'back', 'left', 'right', 'bottom']) parts.push(part(`drawer-${n}-${s}`, `Drawer ${n}: ${s}`, fb[s].w, fb[s].h, { cut: [fb[s].d], drawer: n }));
      const f = part(`front-${n}`, `Drawer front ${n}`, fw, fh, { drawer: n });
      f.cut.push(roundRectD(-k / 2, -k / 2, fw + k / 2, fh + k / 2, 2.5));
      f.eng.push(C(fw / 2, fh * 0.24, 1)); // where the knob goes
      f.eng.push(P(roundPts([[2.2, 2.2], [fw - 2.2, 2.2], [fw - 2.2, fh - 2.2], [2.2, fh - 2.2]], 1.8, 4)) + Prev(roundPts([[2.9, 2.9], [fw - 2.9, 2.9], [fw - 2.9, fh - 2.9], [2.9, fh - 2.9]], 1.2, 4)));
      if (numArt[n]) f.eng.push(...fitArt(numArt[n], { x0: fw * 0.2, y0: fh * 0.42, x1: fw * 0.8, y1: fh * 0.86 }));
      f.res = 14;
      parts.push(f);
      const kn = part(`knob-${n}`, `Knob ${n}`, 2 * kr, 2 * kr, { drawer: n });
      kn.cut.push(P(roundPts(starPts(5, kr + k / 2, (kr + k / 2) * 0.5, kr, kr), 0.8)));
      parts.push(kn);
    }
    if (!wall) {
      // feet under the bottom shelf, a base plate
      const hb = Hb - yB, fy = t + D, Wb = 2 * sh.bw + 30, Db = t + D + 42 + 16, by = 16, fx = [-1, 1].map(s => cx + s * (rowW(rows[nR - 1]) / 2 - 4));
      const base = part('base', 'Base', Wb, Db);
      const bx0 = cx - Wb / 2;
      base.cut.push(R(-k / 2, -k / 2, Wb + k / 2, Db + k / 2));
      for (const s of [-1, 1]) base.cut.push(slot(cx + s * (sh.bw - 14) - bx0, by + t / 2, 20, false, t, k));
      for (const x of fx) {
        base.cut.push(slot(x - bx0, by + t + D * 0.5, D * 0.4, true, t, k));
        back.cut.push(slot(x, (yB + Hb) / 2, hb * 0.5, true, t, k));
      }
      // the board's bottom edge gets two tabs into the base
      back.tabs = [-1, 1].map(s => cx + s * (sh.bw - 14));
      for (let i = 0; i < 2; i++) {
        const tvf = D * 0.4, c = t + D * 0.5, tb = hb * 0.5, H2 = hb;
        const pts = [[t, 0], [t + D, 0], [t + D, H2], [c + tvf / 2, H2], [c + tvf / 2, H2 + t], [c - tvf / 2, H2 + t], [c - tvf / 2, H2], [t, H2], [t, H2 / 2 + tb / 2], [0, H2 / 2 + tb / 2], [0, H2 / 2 - tb / 2], [t, H2 / 2 - tb / 2]];
        const p = part(`foot-${i + 1}`, 'Foot (under the bottom shelf)', t + D, H2 + t);
        p.cut.push(P(offsetPoly(pts, k / 2)));
        parts.push(p);
      }
      if (name && !bannerText.length) base.eng.push(...await words(name, { x0: 20, y0: by + t + D + 8, x1: Wb - 20, y1: Db - 8 }));
      parts.push(base);
      L.base = { bx0, by, Wb, Db, fx };
      void fy;
    }
    L.D = D;
  } else {
    // pegs: a slot per day, a hook peg and a numbered tag for each
    const ph = Math.round(clamp(ch * 0.3, 10, 14)), arm = Math.round(clamp(cw * 0.55, 22, 34)), tag = Math.round(clamp(cw * 0.46, 18, 28));
    for (let r = 0; r < nR; r++) for (let j = 0; j < rows[r]; j++) {
      const n = nums[r][j], x = cellC(r, j), y = yTop(r) + t + ch * 0.22;
      back.cut.push(slot(x, y, ph - 3, true, t, k));
      if (numArt[n]) back.eng.push(...fitArt(numArt[n], { x0: x - cw * 0.47, y0: y - ch * 0.13, x1: x - 3.5, y1: y + ch * 0.13 }));
    }
    const pegPts = [[0, 1.5], [t, 1.5], [t, 0], [t + arm, 0], [t + arm, -6], [t + arm + 4.5, -6], [t + arm + 4.5, ph], [t, ph], [t, ph - 1.5], [0, ph - 1.5]];
    const tagD = cached(`advtag|${tag}|${k}`, () => { const R0 = tag / 2, cy0 = tag * 0.25 + R0; return solidOutline([C(R0, cy0, R0 + k / 2), roundRectD(R0 - tag * 0.14 - k / 2, tag * 0.1 - k / 2, R0 + tag * 0.14 + k / 2, cy0 - R0 + 3, 1.2)], [], [R0, cy0], 16); });
    for (let n = 1; n <= 24; n++) {
      const p = part(`peg-${n}`, 'Peg', t + arm + 4.5, ph + 6);
      p.cut.push(P(offsetPoly(pegPts.map(([x, y]) => [x, y + 6]), k / 2)));
      parts.push(p);
      const g = part(`tag-${n}`, `Tag ${n}`, tag, tag * 1.25, { res: 14 });
      const R0 = tag / 2, cy0 = tag * 0.25 + R0;
      g.cut.push(tagD, C(R0, tag * 0.1 + 3.2, 1.8 - k / 2));
      g.eng.push(ring(R0, cy0, R0 - 1.6, 0.6));
      if (numArt[n]) g.eng.push(...fitArt(numArt[n], { x0: R0 - R0 * 0.62, y0: cy0 - R0 * 0.5, x1: R0 + R0 * 0.62, y1: cy0 + R0 * 0.55 }));
      parts.push(g);
    }
    if (!wall) {
      const Wb = 2 * sh.bw + 30, Db = 90, by = 45, bx0 = cx - Wb / 2;
      const base = part('base', 'Base', Wb, Db);
      base.cut.push(R(-k / 2, -k / 2, Wb + k / 2, Db + k / 2));
      for (const s of [-1, 1]) base.cut.push(slot(cx + s * (sh.bw - 14) - bx0, by + t / 2, 20, false, t, k));
      back.tabs = [-1, 1].map(s => cx + s * (sh.bw - 14));
      // two braces behind the board, between the trunk's pegs
      const hbB = Math.round(Hb - yTop(nR - 1) - 4), lb = by - 4;
      for (const s of [-1, 1]) {
        const x = cx + s * cp * 0.5;
        base.cut.push(slot(x - bx0, by - lb / 2, lb * 0.5, true, t, k));
        back.cut.push(slot(x, Hb - hbB * 0.625, hbB * 0.35, true, t, k));
      }
      for (let i = 0; i < 2; i++) {
        const pts = [[t, 0], [t, hbB * 0.2], [0, hbB * 0.2], [0, hbB * 0.55], [t, hbB * 0.55], [t, hbB], [t + lb * 0.25, hbB], [t + lb * 0.25, hbB + t], [t + lb * 0.75, hbB + t], [t + lb * 0.75, hbB], [t + lb, hbB], [t + 6, 0]];
        const p = part(`brace-${i + 1}`, 'Brace (behind the board)', t + lb, hbB + t);
        p.cut.push(P(offsetPoly(pts, k / 2)));
        parts.push(p);
      }
      parts.push(base);
      L.base = { bx0, by, Wb, Db };
    }
  }
  // board bottom tabs into the base
  if (back.tabs) {
    // rebuild the board outline with two tabs on its bottom edge
    const tabsDs = back.tabs.map(x => R(x - 10, Hb - 2, x + 10, Hb + t));
    const body = cached(`advbt|${Ht}|${t}|${mode}`, () => solidOutline([...sh.ds, ...tabsDs], [], [cx, Hb / 2], 8));
    back.cut[0] = body; back.h = f2(Hb + t);
  }
  parts.unshift(back);
  return { parts, notes, steps, L, mode, wall, numArt };
}

async function advtree(o, ctx) {
  const { parts, L, mode, wall } = await advCore(o, ctx), t = o.t, notes = [], steps = [];
  const { rows, nR, ch, cw, cp, X, cx, yTop, Hb, divX, cellC, rowW, sm } = L, P2 = Object.fromEntries(parts.map(p => [p.name, p]));
  const back = P2.back, faces = [], z = y => Hb - y; // board y -> height above the base top
  let floor = null;
  if (L.base) {
    const { bx0, by, Wb, Db } = L.base, y3 = y => y - by; // base y -> depth (board front face at depth t)
    faces.push({ name: 'base', o: [bx0, y3(0), 0], u: [1, 0, 0], v: [0, 1, 0], shade: 0.04 });
    floor = [[bx0 - 6, y3(0) - 6], [bx0 + Wb + 6, y3(0) - 6], [bx0 + Wb + 6, y3(Db) + 8], [bx0 - 6, y3(Db) + 8]];
  }
  if (mode === 'pegs' && L.base) for (let i = 0; i < 2; i++) faces.push({ name: `brace-${i + 1}`, o: [cx + (i ? 1 : -1) * cp * 0.5 + t / 2, 0, z(Hb - (P2['brace-1'].h - t))], u: [0, -1, 0], v: [0, 0, -1], shade: 0.25 });
  faces.push({ name: 'back', o: [0, t, Hb], u: [1, 0, 0], v: [0, 0, -1] });
  if (mode === 'drawers') {
    const D = L.D;
    if (L.base) for (const [i, x] of L.base.fx.entries()) faces.push({ name: `foot-${i + 1}`, o: [x + t / 2, 0, z(yTop(nR) + t) + t], u: [0, 1, 0], v: [0, 0, -1], shade: 0.2 });
    for (let i = 0; i <= nR; i++) { const p = P2[`shelf-${i + 1}`]; faces.push({ name: p.name, o: [cx - p.w / 2, 0, z(yTop(i))], u: [1, 0, 0], v: [0, 1, 0], shade: 0.1 }); }
    // one drawer pulled out a little (the day that is open today)
    const fw = cp - 1.2, fh = ch + t - 1.2;
    for (let r = 0; r < nR; r++) for (let j = 0; j < rows[r]; j++) {
      const n = numAt(r, j), out = n === 1 ? D * 0.45 : 0, x0 = cellC(r, j) - fw / 2, zt = z(yTop(r) + t + ch / 2 - fh / 2), yf = t + D + out;
      if (out) {
        const bx = cellC(r, j) - (cw - 1) / 2, zb = z(yTop(r) + t + 0.5);
        faces.push({ name: `drawer-${n}-bottom`, o: [bx, yf - (D - 1), zb - (ch - 1) + t], u: [1, 0, 0], v: [0, 1, 0], shade: 0.15 });
        faces.push({ name: `drawer-${n}-right`, o: [bx + cw - 1, yf - (D - 1), zb], u: [0, 1, 0], v: [0, 0, -1], shade: 0.22, thick: -t });
      }
      faces.push({ name: `front-${n}`, o: [x0, yf + t, zt], u: [1, 0, 0], v: [0, 0, -1] });
      faces.push({ name: `knob-${n}`, o: [cellC(r, j) - P2[`knob-${n}`].w / 2, yf + 2 * t, zt - fh * 0.24 + P2[`knob-${n}`].h / 2], u: [1, 0, 0], v: [0, 0, -1], shade: -0.04 });
    }
    notes.push(`Tree ${f2(X)} × ${f2(back.h)} mm, ${D + 2 * t} mm deep, with 24 drawers ${f2(cw - 1)} × ${f2(ch - 1)} × ${D - 1} mm inside the shelves.`);
    notes.push(`Slots are ${f2(t + 0.2)} mm wide once cut. Drawer number 1 is at the bottom left, 24 at the top under the star.`);
    steps.push('Engrave, then cut all pieces. Keep each drawer’s pieces together (they are named by the day).',
      'Push the shelves into the board from the front, tabs into the long slots. Shelf 1 is the short one at the top.',
      'Slide the dividers in between the shelves: tab to the board, top and bottom tabs into the shelves. Glue as you go.',
      L.base ? 'Glue the two feet under the bottom shelf, then push the board’s two bottom tabs and the feet into the base.' : 'Hang the tree on two or three screws through the keyholes.',
      'Glue up the 24 drawer trays (finger joints), glue a numbered front on each and a star knob on the dot.', 'Fill the drawers and slide each into its place: 1 at the bottom left, 24 under the star.');
  } else {
    const ph = P2['peg-1'].h - 6, arm = P2['peg-1'].w - t - 4.5, tg = P2['tag-1'];
    for (let r = 0; r < nR; r++) for (let j = 0; j < rows[r]; j++) {
      const n = numAt(r, j), x = cellC(r, j), y = yTop(r) + t + ch * 0.22;
      faces.push({ name: `peg-${n}`, o: [x + t / 2, 0, z(y - ph / 2) + 6], u: [0, 1, 0], v: [0, 0, -1], shade: 0.18 });
      if (n % 3 !== 1) faces.push({ name: `tag-${n}`, o: [x - tg.w / 2 + 3, t + arm * 0.7, z(y - ph / 2) + tg.w * 0.1 - 4], u: [1, 0, 0], v: [0, 0, -1], shade: -0.03 });
    }
    notes.push(`Tree board ${f2(X)} × ${f2(back.h)} mm with 24 peg slots (${f2(t + 0.2)} mm wide once cut). Hang a numbered tag or a little gift bag on each peg.`);
    steps.push('Engrave, then cut the board, the 24 pegs and the 24 tags.', 'Push a peg into each slot, hook upwards, with a drop of glue.',
      L.base ? 'Push the board’s two bottom tabs into the base and the two braces into the slots behind.' : 'Hang the tree on screws through the keyholes.',
      'Tie a thread through each tag and hang them on the pegs, or hang a small gift on each day.');
  }
  function numAt(r, j) { let n = 1; for (let rr = nR - 1; rr > r; rr--) n += rows[rr]; return n + j; }
  void divX; void rowW; void sm;
  const view = { kind: 'iso', az: 24, el: 14, t, floor, faces };
  return { parts, notes, steps, view, sizeText: `Advent tree <b>${f2(X)} × ${f2(back.h)} mm</b>, ${mode === 'pegs' ? '24 pegs' : '24 drawers'}` };
}

// ================= COUNTDOWN BOARD =================
// Santa's head token: outline (one piece) and its engraving, d wide, top left at (0, 0)
function santaHead(d) {
  const r = d * 0.36, cx = d * 0.5, cy = d * 0.6, hatTop = d * 0.04;
  const beard = [];
  for (let i = 0; i <= 40; i++) { const a = Math.PI * i / 40, rr = r * (1 + 0.06 * Math.cos(a * 9)); beard.push([cx + rr * Math.cos(a), cy + r * 0.1 + rr * 1.02 * Math.sin(a)]); }
  const face = P([[cx + r, cy - r * 0.2], ...beard, [cx - r, cy - r * 0.2]]);
  const hat = P([[cx - r * 1.02, cy - r * 0.42], [cx - r * 0.7, cy - r * 0.95], [cx - r * 0.1, hatTop + r * 0.3], [cx + r * 0.55, hatTop + r * 0.12], [cx + r * 0.98, hatTop + r * 0.42], [cx + r * 1.02, cy - r * 0.42]]);
  const pom = C(cx + r * 1.08, hatTop + r * 0.42, r * 0.2);
  const brim = roundRectD(cx - r * 1.12, cy - r * 0.62, cx + r * 1.12, cy - r * 0.22, r * 0.18);
  const eng = [];
  const band = [[cx - r * 1.02, cy - r * 0.54], [cx + r * 1.02, cy - r * 0.54], [cx + r * 1.02, cy - r * 0.3], [cx - r * 1.02, cy - r * 0.3]];
  eng.push(P(roundPts([[cx - r * 1.12, cy - r * 0.62], [cx + r * 1.12, cy - r * 0.62], [cx + r * 1.12, cy - r * 0.22], [cx - r * 1.12, cy - r * 0.22]], r * 0.15, 4)) + Prev(roundPts(band, r * 0.1, 4)));
  for (const s of [-1, 1]) eng.push(E(cx + s * r * 0.33, cy - r * 0.02, r * 0.08, r * 0.11));
  eng.push(C(cx, cy + r * 0.2, r * 0.15));
  // moustache: two curled lobes
  for (const s of [-1, 1]) eng.push(P([[cx, cy + r * 0.3], [cx + s * r * 0.25, cy + r * 0.26], [cx + s * r * 0.5, cy + r * 0.3], [cx + s * r * 0.66, cy + r * 0.2], [cx + s * r * 0.6, cy + r * 0.4], [cx + s * r * 0.3, cy + r * 0.48], [cx, cy + r * 0.42]]));
  eng.push(ring(cx + r * 1.08, hatTop + r * 0.42, r * 0.2 - 0.9, 0.5));
  for (const s of [-1, 1]) eng.push(...stroke([[cx + s * r * 0.15, cy + r * 0.62], [cx + s * r * 0.2, cy + r * 0.85]], 0.6), ...stroke([[cx + s * r * 0.5, cy + r * 0.55], [cx + s * r * 0.55, cy + r * 0.75]], 0.6));
  return { ds: [face, hat, pom, brim], eng, cx, cy, r };
}
async function countdown(o, ctx) {
  const { t, kerf: k } = o, W = clamp(o.size, 200, 390), wall = o.mount === 'wall', parts = [], notes = [], steps = [];
  const nH = 5, wi = W / nH, dy = Math.round(wi * 0.42 * 10) / 10, counts = [4, 4, 4, 5, 7], rowsN = [2, 2, 2, 2, 3];
  const hb = Math.round(clamp(W * 0.15, 32, 56)), g = dy * 0.95, extra = [0, 0.4, 0.8, 1.2, 0.75].map(v => v * dy), gh = wi * 0.55;
  const eave = rowsN.map((n, i) => hb + g + extra[i] + n * dy + dy * 0.15); // heights above the bottom
  const peak = eave.map(e => e + gh), Rs = wi * 0.17, Htop = peak[4] + Rs * 2.1, H = Math.round(Htop + 2);
  const Y = h => H - h; // height above the bottom -> piece y
  // skyline, left to right
  const sky = [[0, Y(hb)]];
  for (let i = 0; i < nH; i++) {
    const x0 = i * wi, x1 = x0 + wi, ye = Y(eave[i]), yp = Y(peak[i]), xm = (x0 + x1) / 2;
    sky.push([x0, ye]);
    if (i % 2 === 0) { // stepped gable
      const st = 3, sx = wi * 0.13, sy = (ye - yp) / (st + 0.5);
      for (let j = 1; j <= st; j++) sky.push([x0 + sx * (j - 1), ye - sy * (j - 0.5)], [x0 + sx * j, ye - sy * (j - 0.5)]);
      const tx0 = x0 + sx * st, tx1 = x1 - sx * st;
      if (i === 4) {
        const sp = starPts(5, Rs, Rs * 0.46, xm, yp - Rs * 1.05), py = yp - Rs * 1.05 + Rs * 0.46 * 0.9;
        sky.push([tx0, yp], [xm - 2.2, yp], [xm - 2.2, py], ...[6, 7, 8, 9, 0, 1, 2, 3, 4].map(q => sp[q]), [xm + 2.2, py], [xm + 2.2, yp], [tx1, yp]);
      } else sky.push([tx0, yp], [tx1, yp]);
      for (let j = st; j >= 1; j--) sky.push([x1 - sx * j, ye - sy * (j - 0.5)], [x1 - sx * (j - 1), ye - sy * (j - 0.5)]);
    } else { // pointed gable with a chimney
      const yAt = x => lerp(ye, yp, 1 - Math.abs(x - xm) / (wi / 2));
      const c0 = x0 + wi * 0.68, c1 = c0 + wi * 0.12;
      sky.push([xm, yp], [c0, yAt(c0)], [c0, yp + gh * 0.05], [c1, yp + gh * 0.05], [c1, yAt(c1)]);
    }
    sky.push([x1, ye]);
  }
  sky.push([W, Y(hb)]);
  // bottom edge right to left; with notches for the feet when it stands
  const feetX = [W * 0.1, W * 0.9], hs = Math.round(clamp(hb * 0.55, 18, 26)), sw = t + 0.2;
  const bottom = [[W, H]];
  if (!wall) for (const fx of feetX.slice().reverse()) bottom.push([fx + sw / 2, H], [fx + sw / 2, H - hs], [fx - sw / 2, H - hs], [fx - sw / 2, H]);
  bottom.push([0, H]);
  const outline = [...sky, ...bottom];
  const board = part('board', 'Countdown board', W, H, { main: true, res: 12 });
  board.cut.push(P(offsetPoly(outline, k / 2)));
  // windows: a peg hole, a frame and the number; the path snakes up and down the houses and ends in the star house
  const pos = [];
  for (let i = 0; i < nH; i++) {
    const cols = [i * wi + wi * 0.29, i * wi + wi * 0.71], list = [];
    for (let rI = 0; rI < rowsN[i]; rI++) { const yc = hb + g + extra[i] + rI * dy + dy * 0.5, row = cols.map(x => [x, yc]); list.push(...(rI % 2 ? row.reverse() : row)); }
    if (counts[i] > rowsN[i] * 2) list.push([i * wi + wi / 2, eave[i] + gh * 0.42]);
    pos.push(...(i % 2 ? list.reverse() : list));
  }
  const ww = wi * 0.36, wh = dy * 0.84;
  const numArt = {};
  for (let n = 1; n <= 24; n++) numArt[n] = await txt(ctx, String(n), o.font);
  pos.forEach(([x, h], idx) => {
    const n = 24 - idx, y = Y(h), inGable = idx === 23 || (idx > 0 && h > eave[Math.min(4, Math.floor(x / wi))]);
    const fwv = inGable ? ww * 0.9 : ww;
    board.cut.push(R(x - (sw - k) / 2, y - wh * 0.22 - (sw - k) / 2, x + (sw - k) / 2, y - wh * 0.22 + (sw - k) / 2));
    const fr = [[x - fwv / 2, y - wh / 2], [x + fwv / 2, y - wh / 2], [x + fwv / 2, y + wh / 2], [x - fwv / 2, y + wh / 2]];
    board.eng.push(P(roundPts(fr, 2, 4)) + Prev(roundPts(offsetPoly(fr, -0.8), 1.4, 4)));
    if (numArt[n]) board.eng.push(...fitArt(numArt[n], { x0: x - fwv * 0.36, y0: y + wh * 0.02, x1: x + fwv * 0.36, y1: y + wh * 0.4 }));
    board.pos = board.pos || []; board.pos[n] = [x, y - wh * 0.22];
  });
  // doors, sills, snow on the eaves, a round attic window on the plain gables
  for (let i = 0; i < nH; i++) {
    const x0 = i * wi, xm = x0 + wi / 2, yb = Y(hb), dh = g * 0.78, dw = wi * 0.24;
    const dx = i % 2 ? x0 + wi * 0.3 : xm;
    const door = [[dx - dw / 2, yb - 0.4], [dx - dw / 2, yb - dh + dw / 2], ...arcPts(dx, yb - dh + dw / 2, dw / 2, dw / 2, Math.PI, 2 * Math.PI, 10).slice(1, -1), [dx + dw / 2, yb - dh + dw / 2], [dx + dw / 2, yb - 0.4]];
    board.eng.push(P(door) + Prev(offsetPoly(door, -1)), C(dx + dw * 0.28, yb - dh * 0.45, 0.9));
    if (i % 2) board.eng.push(P(roundPts([[x0 + wi * 0.52, yb - g * 0.68], [x0 + wi * 0.86, yb - g * 0.68], [x0 + wi * 0.86, yb - g * 0.32], [x0 + wi * 0.52, yb - g * 0.32]], 1.5, 3)) + Prev([[x0 + wi * 0.53, yb - g * 0.67 + 0.8], [x0 + wi * 0.53, yb - g * 0.33 - 0.8], [x0 + wi * 0.85, yb - g * 0.33 - 0.8], [x0 + wi * 0.85, yb - g * 0.67 + 0.8]].reverse()));
    board.eng.push(R(x0 + 1.5, Y(eave[i]) + 1.2, x0 + wi - 1.5, Y(eave[i]) + 2.0));
    if (counts[i] === rowsN[i] * 2) board.eng.push(ring(xm, Y(eave[i] + gh * 0.4), wi * 0.09, 0.8), R(xm - 0.4, Y(eave[i] + gh * 0.4) - wi * 0.09, xm + 0.4, Y(eave[i] + gh * 0.4) + wi * 0.09), R(xm - wi * 0.09, Y(eave[i] + gh * 0.4) - 0.4, xm + wi * 0.09, Y(eave[i] + gh * 0.4) + 0.4));
    if (i) board.eng.push(R(x0 - 0.35, Y(Math.min(eave[i], eave[i - 1])) + 2, x0 + 0.35, Y(hb) - 0.5));
  }
  // street: snowy line, words and name
  board.eng.push(hills(1, W - 1, Y(hb) + 2.2, 0.9, 6, 0.3, Y(hb) + 3.2));
  const name = lines(o.name).join(' & '), mx = wall ? 22 : W * 0.1 + 8;
  const tl = [o.words, name].filter(s => s && s.trim());
  if (tl.length === 2) {
    board.eng.push(...await words(ctx, tl[0], o.font, { x0: mx, y0: Y(hb) + 5.5, x1: W - mx, y1: Y(hb) + 5.5 + hb * 0.42 }));
    board.eng.push(...await words(ctx, tl[1], o.font, { x0: mx + W * 0.1, y0: Y(hb) + 7.5 + hb * 0.42, x1: W - mx - W * 0.1, y1: H - 4 - (wall ? 0 : 0) }));
  } else if (tl.length) board.eng.push(...await words(ctx, tl[0], o.font, { x0: mx, y0: Y(hb) + 6, x1: W - mx, y1: H - 5 }));
  if (wall) for (const x of [10, W - 10]) board.cut.push(keyhole(x, Y(hb / 2) + 3, k));
  parts.push(board);
  // Santa token: a front with the face, a back with a square hole for the peg, two pegs
  const dT = Math.round(clamp(dy * 1.35, 26, 46)), sh = cached(`santa|${dT}`, () => { const s2 = santaHead(dT); return { s2, d: solidOutline(s2.ds, [], [s2.cx, s2.cy], 16) }; });
  const tkf = part('token-front', 'Santa token (front)', dT, dT * 1.12, { res: 16 });
  tkf.cut.push(sh.d); tkf.eng.push(...sh.s2.eng);
  const tkb = part('token-back', 'Santa token (back, peg hole)', dT, dT * 1.12);
  tkb.cut.push(sh.d, R(sh.s2.cx - (sw - k) / 2, sh.s2.cy - (sw - k) / 2, sh.s2.cx + (sw - k) / 2, sh.s2.cy + (sw - k) / 2));
  parts.push(tkf, tkb);
  for (let i = 1; i <= 2; i++) { const L = 2 * t - 0.4; parts.push(part(`peg-${i}`, 'Peg', t, L, { cut: [R(-k / 2, -k / 2, t + k / 2, L + k / 2)] })); }
  if (!wall) {
    const Lf = Math.round(clamp(W * 0.26, 60, 95)), hf = Math.round(hs * 2), fs = hs + 0.5;
    for (let i = 1; i <= 2; i++) {
      const pts = [[0, hf], [Lf * 0.12, hf * 0.12], [Lf / 2 - sw / 2, 0], [Lf / 2 - sw / 2, fs], [Lf / 2 + sw / 2, fs], [Lf / 2 + sw / 2, 0], [Lf * 0.88, hf * 0.12], [Lf, hf]];
      parts.push(part(`foot-${i}`, 'Foot', Lf, hf, { cut: [P(offsetPoly(pts, k / 2))] }));
    }
  }
  const today = 9, [tx, ty] = board.pos[today];
  const view = { kind: 'iso', az: 14, el: 10, t, faces: [] };
  if (!wall) {
    const Lf = parts.find(p => p.name === 'foot-1').w;
    view.floor = [[-8, -Lf / 2 - 6], [W + 8, -Lf / 2 - 6], [W + 8, Lf / 2 + 10], [-8, Lf / 2 + 10]];
    for (const [i, fx] of feetX.entries()) view.faces.push({ name: `foot-${i + 1}`, o: [fx + t / 2, -Lf / 2, parts.find(p => p.name === 'foot-1').h], u: [0, 1, 0], v: [0, 0, -1], shade: 0.2 });
  }
  view.faces.push({ name: 'board', o: [0, t / 2, H], u: [1, 0, 0], v: [0, 0, -1] });
  view.faces.push({ name: 'token-front', o: [tx - sh.s2.cx, t / 2 + 2 * t, H - ty + sh.s2.cy], u: [1, 0, 0], v: [0, 0, -1], shade: -0.04 });
  notes.push(`Board ${Math.round(W)} × ${H} mm. Peg holes and token hole are ${f2(sw)} mm square once cut; the pegs are cut ${t} mm wide from the same wood.`);
  notes.push('Every morning move Santa one window on: from 24 on the first house, up and down the roofs, to 1 under the star.');
  steps.push('Engrave, then cut all pieces.', 'Glue the token front on the token back (hole at the back).', 'Push a peg into the token’s hole with a drop of glue; the spare peg is for later.',
    wall ? 'Hang the board on two screws through the keyholes.' : 'Slide the two feet onto the slots at the bottom of the board.', 'Put Santa on 24 on the first of December.');
  return { parts, notes, steps, view, sizeText: `Countdown board <b>${Math.round(W)} × ${H} mm</b>` };
}

// ================= ADVENT CANDLE ARCH =================
function archScene(scene, x0, x1, yg, hS) {
  const w = x1 - x0, cx = (x0 + x1) / 2, wood = [], holes = [];
  wood.push(hills(x0 - 6, x1 + 6, yg, 1.2, 2.5, 0.7, yg + 60));
  const pn = (x, h, T = 4) => wood.push(...pine(x, yg + 1.5 + h * 0.08, h, h * 0.55, T));
  if (scene === 'pines') {
    const hs = [0.55, 0.8, 0.62, 1, 0.7, 0.9, 0.58];
    hs.forEach((h, i) => pn(lerp(x0 + w * 0.08, x1 - w * 0.08, i / (hs.length - 1)), hS * h, 5));
  } else if (scene === 'nativity') {
    const s = stable(cx - hS * 0.55, yg + 1, hS * 1.1, hS * 0.95); wood.push(...s.wood);
    for (const [f, h] of [[0.1, 0.7], [0.22, 0.5], [0.78, 0.5], [0.9, 0.7]]) pn(x0 + w * f, hS * h);
  } else if (scene === 'deer') {
    wood.push(...deerSil(cx - hS * 0.4, yg + 1, hS * 0.85, 1), ...deerSil(cx + hS * 0.55, yg + 1, hS * 0.62, -1, 'doe'));
    for (const [f, h] of [[0.08, 0.75], [0.18, 0.55], [0.82, 0.55], [0.92, 0.75]]) pn(x0 + w * f, hS * h);
  } else {
    const row = [[0.06, 0.1, 0.5, 'c'], [0.2, 0.12, 0.62, 'c'], [0.36, 0.2, 1.0, 'church'], [0.6, 0.12, 0.6, 'c'], [0.74, 0.1, 0.48, 'c']];
    row.forEach(([f, ww, h, kind], i) => { const c = kind === 'church' ? church(x0 + w * f, yg + 1.5, w * ww, hS * h) : cottage(x0 + w * f, yg + 1.5, w * ww, hS * h, i); wood.push(...c.wood); holes.push(...c.holes); });
    pn(x0 + w * 0.92, hS * 0.55); pn(x0 + w * 0.55, hS * 0.42);
  }
  return { wood, holes };
}
async function candlearch(o, ctx) {
  const { t, kerf: k } = o, W = clamp(o.size, 200, 380), parts = [], notes = [], steps = [];
  const hole = 39.5, h1 = 24, h2 = 24, Du = Math.round(hole + 2 * t + 7), ya = Du + 1.5, D = Math.round(ya + t + 4 + t);
  const Wu = Math.round(W * 0.5), cxs = [W * 0.125, W * 0.37, W * 0.63, W * 0.875];
  // the boxes: finger joints all round, holes for the tea lights in the tops
  const lo = fingerBox({ X: W, Y: D, Z: h1, t, kerf: k, bottom: true, top: true }), up = fingerBox({ X: Wu, Y: Du, Z: h2, t, kerf: k, bottom: false, top: true });
  const Wa = W - 8, Ha = Math.round(clamp(W * 0.66, 140, 250)), bw = Math.round(clamp(W * 0.065, 13, 22)), Hl = Math.round(Ha * 0.18);
  const tabsX = [Wa * 0.05, Wa * 0.5, Wa * 0.95].map(x => Math.min(Math.max(x, bw / 2 + 2), Wa - bw / 2 - 2)), tw = Math.min(bw - 4, 14);
  const lt = part('low-top', 'Lower box top (candles 1 and 4)', W, D);
  lt.cut.push(lo.top.d);
  for (const x of [cxs[0], cxs[3]]) lt.cut.push(C(x, D - t - 3.5 - hole / 2, hole / 2 - k / 2));
  for (const x of tabsX) lt.cut.push(slot(4 + x, D - ya - t / 2, tw, false, t, k)); // the top is seen from above: y = 0 at the back
  const ut = part('up-top', 'Upper box top (candles 2 and 3)', Wu, Du);
  ut.cut.push(up.top.d);
  for (const x of [cxs[1], cxs[2]]) ut.cut.push(C(x - (W - Wu) / 2, Du / 2, hole / 2 - k / 2));
  const lf = part('low-front', 'Lower box front', W, h1, { res: 12 }); lf.cut.push(lo.front.d);
  const uf = part('up-front', 'Upper box front', Wu, h2, { res: 12 }); uf.cut.push(up.front.d);
  const num = async (p, n, x) => { const d = await txt(ctx, String(n), o.font); if (d) p.eng.push(...fitArt(d, { x0: x - 7, y0: t + 3, x1: x + 7, y1: p.h - t - 3 })); };
  await num(lf, 1, cxs[0]); await num(lf, 4, cxs[3]); await num(uf, 2, cxs[1] - (W - Wu) / 2); await num(uf, 3, cxs[2] - (W - Wu) / 2);
  for (const [p, xs] of [[lf, [cxs[0], cxs[3]]], [uf, [cxs[1] - (W - Wu) / 2, cxs[2] - (W - Wu) / 2]]]) for (const x of xs) p.eng.push(ring(x, p.h / 2, Math.min(9.5, p.h / 2 - t - 1), 0.7));
  if (o.words?.trim()) lf.eng.push(...await words(ctx, o.words, o.font, { x0: W * 0.27, y0: t + 3, x1: W * 0.73, y1: h1 - t - 3 }));
  const nm = lines(o.name).join(' & ');
  if (nm) uf.eng.push(...await words(ctx, nm, o.font, { x0: cxs[1] - (W - Wu) / 2 + 13, y0: t + 4, x1: cxs[2] - (W - Wu) / 2 - 13, y1: h2 - t - 4 }));
  parts.push(lf, part('low-back', 'Lower box back', W, h1, { cut: [lo.back.d] }), part('low-left', 'Lower box left', D, h1, { cut: [lo.left.d] }), part('low-right', 'Lower box right', D, h1, { cut: [lo.right.d] }),
    part('low-bottom', 'Lower box bottom', W, D, { cut: [lo.bottom.d] }), lt,
    uf, part('up-back', 'Upper box back', Wu, h2, { cut: [up.back.d] }), part('up-left', 'Upper box left', Du, h2, { cut: [up.left.d] }), part('up-right', 'Upper box right', Du, h2, { cut: [up.right.d] }), ut);
  // the arch: a band with stars, a scene standing on its foot, tabs into the lower box top
  const ry = Ha - Hl, cxA = Wa / 2;
  const outer = [[0, Ha], [0, ry], ...arcPts(cxA, ry, cxA, ry, Math.PI, 2 * Math.PI, 72).slice(1, -1), [Wa, ry], [Wa, Ha]];
  const bot = [];
  for (const x of tabsX.slice().reverse()) bot.push([x + tw / 2, Ha], [x + tw / 2, Ha + t], [x - tw / 2, Ha + t], [x - tw / 2, Ha]);
  const arch = part('arch', 'Arch', Wa, Ha + t, { main: true, res: 10 });
  arch.cut.push(P(offsetPoly([...outer, ...bot], k / 2)));
  const inner = [[bw, Ha - 4], [bw, ry], ...arcPts(cxA, ry, cxA - bw, ry - bw, Math.PI, 2 * Math.PI, 72).slice(1, -1), [Wa - bw, ry], [Wa - bw, Ha - 4]];
  const yg = Ha - h2 - 6, hS = Math.min(ry * 0.62, (Wa - 2 * bw) * 0.3);
  const sc = archScene(o.scene, bw, Wa - bw, yg, hS);
  // a star hanging from the top of the arch
  const sR = bw * 1.15, sY = bw + (ry - bw) * 0.32;
  sc.wood.push(R(cxA - 1.4, bw - 2, cxA + 1.4, sY - sR * 0.8), P(roundPts(starPts(5, sR, sR * 0.45, cxA, sY), 1.2)));
  sc.holes.push(P(starPts(5, sR * 0.55, sR * 0.25, cxA, sY)));
  const op = cached(`arch|${o.scene}|${W}|${t}`, () => openings([P(inner)], sc.wood, sc.holes, { res: 9 }));
  if (op) arch.cut.push(op);
  // stars along the band
  const nS = Math.max(9, Math.round(Math.PI * cxA / (bw * 2.4)) | 1);
  for (let i = 0; i < nS; i++) {
    const a = Math.PI + Math.PI * (i + 0.5) / nS, rr = bw * (i % 2 ? 0.24 : 0.32);
    arch.cut.push(star(cxA + (cxA - bw / 2) * Math.cos(a), ry + (ry - bw / 2) * Math.sin(a), rr, 5, 0.45, a + Math.PI / 2));
  }
  arch.eng.push(P(offsetPoly(outer, -1.6).slice(0)) + Prev(offsetPoly(outer, -2.2)));
  parts.push(arch);
  const view = { kind: 'iso', az: 16, el: 16, t, floor: [[-6, -6], [W + 6, -6], [W + 6, D + 8], [-6, D + 8]], faces: [
    { name: 'low-bottom', o: [0, 0, t], u: [1, 0, 0], v: [0, 1, 0], shade: 0.25 },
    { glow: 'arch', o: [4, D - ya - t - 2, h1 + Ha], u: [1, 0, 0], v: [0, 0, -1] },
    { name: 'arch', o: [4, D - ya, h1 + Ha], u: [1, 0, 0], v: [0, 0, -1] },
    { name: 'low-top', o: [0, 0, h1], u: [1, 0, 0], v: [0, 1, 0], shade: 0.03 },
    { name: 'low-right', o: [W, 0, h1], u: [0, 1, 0], v: [0, 0, -1], shade: 0.2 },
    { name: 'low-front', o: [0, D, h1], u: [1, 0, 0], v: [0, 0, -1] },
    { name: 'up-top', o: [(W - Wu) / 2, D - Du, h1 + h2], u: [1, 0, 0], v: [0, 1, 0], shade: 0.03 },
    { name: 'up-right', o: [(W + Wu) / 2, D - Du, h1 + h2], u: [0, 1, 0], v: [0, 0, -1], shade: 0.2 },
    { name: 'up-front', o: [(W - Wu) / 2, D, h1 + h2], u: [1, 0, 0], v: [0, 0, -1] }] };
  notes.push(`Arch ${Math.round(Wa)} × ${Ha} mm on a stepped base ${Math.round(W)} × ${D} mm, ${h1 + h2} mm high. Four standard tea lights (38 mm) drop into the holes.`);
  notes.push('Use battery tea lights, or keep an eye on real ones: the flames must stay well below the wood.');
  steps.push('Engrave, then cut all pieces.', 'Glue up the lower box (bottom, four walls, top with two holes); the finger joints set the corners.',
    'Glue up the upper box (four walls and the top with two holes) and glue it on the middle of the lower box, at the front.',
    'Push the arch’s three tabs into the slots behind the upper box, with a drop of glue.', 'Put the tea lights in: 1 and 4 low at the ends, 2 and 3 on the upper step.');
  return { parts, notes, steps, view, sizeText: `Candle arch <b>${Math.round(W)} × ${D} × ${h1 + Ha} mm</b>` };
}

// ================= SANTA SLEIGH BOX =================
// a spiral (curl) as points: centre c, from radius r0 at angle a0, turning by `turn` radians while the radius shrinks to r1
const spiral = (c, r0, r1, a0, turn, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const s = i / n, a = a0 + turn * s, r = lerp(r0, r1, s); return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]; });
async function sleigh(o, ctx) {
  const { t, kerf: k } = o, L = clamp(o.size, 140, 380), Hs = Math.round(L * 0.6), Wd = Math.round(clamp(L * 0.42, 60, 150)), parts = [], notes = [], steps = [];
  const rt = Math.max(5, L * 0.032), yBB = Hs - rt - Hs * 0.15, xb0 = L * 0.22, xb1 = L * 0.95;
  // side outline pieces (front at x = 0, y down)
  const body = P(roundPts([[xb0, yBB], [xb0, Hs * 0.3], [L * 0.3, Hs * 0.38], [L * 0.42, Hs * 0.44], [L * 0.6, Hs * 0.42], [L * 0.74, Hs * 0.3], [L * 0.8, Hs * 0.1], [xb1 - L * 0.02, Hs * 0.04], [xb1, Hs * 0.1], [xb1, yBB]], L * 0.03, 8));
  const runnerPts = [[L * 0.985, Hs - rt * 1.6], [L * 0.96, Hs - rt / 2], [L * 0.2, Hs - rt / 2], ...spiral([L * 0.2, Hs - rt / 2 - Hs * 0.12], Hs * 0.12, Hs * 0.045, Math.PI / 2, Math.PI * 1.75, 50)];
  const front = spiral([xb0 - L * 0.05, Hs * 0.2], Hs * 0.1, Hs * 0.04, 0.15, -Math.PI * 1.85, 50);
  const shapes = [body, ...stroke(runnerPts, rt), ...stroke([[xb0 + 1, Hs * 0.34], [xb0 - L * 0.05 + Hs * 0.1 * Math.cos(0.15), Hs * 0.2 + Hs * 0.1 * Math.sin(0.15)]], rt * 0.9), ...stroke(front, rt * 0.9)];
  for (const x of [0.33, 0.6, 0.86]) shapes.push(R(L * x - L * 0.018, yBB - 2, L * x + L * 0.018, Hs - rt / 2));
  // the box inside: bottom plate, front and back plates
  const yb = yBB - 8 - t, xF = xb0 + 7, xr = xb1 - 7 - t, Lb = xr + t - xF;
  const hf = yb - Hs * 0.36, hbk = yb - Hs * 0.15;
  const tabF = [0.3, 0.75], tabB = [0.2, 0.5, 0.8];
  const sideSlots = [];
  for (const f of tabB) sideSlots.push(slot(xF + Lb * f, yb + t / 2, Lb * 0.18, false, t, k));
  for (const f of tabF) { sideSlots.push(slot(xF + t / 2, yb - hf * (1 - f), hf * 0.25, true, t, k)); sideSlots.push(slot(xr + t / 2, yb - hbk * (1 - f), hbk * 0.25, true, t, k)); }
  const outline = cached(`sleigh|${L}|${t}|${k}`, () => solidOutline(shapes.map(d => d), [], [L * 0.6, (yb + yBB) / 2], 10));
  // decoration in the body, between the slots
  const dz = { x0: xF + t + 8, x1: xr - 8, y0: Hs * 0.5, y1: yb - 5 }, dw = dz.x1 - dz.x0, dh = dz.y1 - dz.y0, dcx = (dz.x0 + dz.x1) / 2;
  const name = lines(o.name).join(' & ');
  const holes = [], deco = [];
  if (o.scene === 'snowflakes') {
    for (const [fx, fy, r] of [[0.12, 0.5, 0.2], [0.88, 0.5, 0.2], ...(name ? [] : [[0.5, 0.45, 0.32], [0.3, 0.3, 0.12], [0.7, 0.3, 0.12]])]) holes.push(...flake(dz.x0 + dw * fx, dz.y0 + dh * fy, dh * r * 1.4, 0.16));
  } else if (o.scene === 'swirls') {
    for (const s of [-1, 1]) {
      const c = [dcx + s * dw * 0.36, dz.y0 + dh * 0.5];
      deco.push(...stroke(spiral(c, dh * 0.32, dh * 0.08, s > 0 ? Math.PI : 0, s * Math.PI * 1.6, 36), 1.1), ...stroke([[c[0] - s * dh * 0.32, c[1]], [c[0] - s * dw * 0.2, c[1] + dh * 0.12]], 1.1));
    }
    if (!name) for (const [fx, fy, r] of [[0.5, 0.5, 0.26], [0.32, 0.36, 0.13], [0.68, 0.36, 0.13]]) holes.push(star(dz.x0 + dw * fx, dz.y0 + dh * fy, dh * r * 1.3));
  }
  const holeU = holes.length ? [cached(`sleighh|${o.scene}|${L}|${!!name}`, () => openings([R(dz.x0, dz.y0, dz.x1, dz.y1)], [R(dz.x0, dz.y0, dz.x1, dz.y1)], holes, { res: 10 }))].filter(Boolean) : [];
  const sides = [];
  for (const m of [1, -1]) {
    const mir = ds => m > 0 ? ds : xf(ds, [-1, 0, 0, 1, L, 0]);
    const p = part(`side-${m > 0 ? 1 : 2}`, `Side ${m > 0 ? 1 : 2}${m > 0 ? '' : ' (mirrored)'}`, L, Hs, { res: 12, main: m > 0 });
    p.cut.push(...mir([outline]), ...mir(sideSlots), ...mir(holeU));
    p.eng.push(...mir(deco));
    // a thin line along the body edge
    if (name) p.eng.push(...await words(ctx, name, o.font, { x0: dcx - dw * 0.27, y0: dz.y0 + dh * 0.28, x1: dcx + dw * 0.27, y1: dz.y1 - dh * 0.06 }).then(ds => m > 0 ? ds : ds.map(d => xf([d], [1, 0, 0, 1, L - 2 * dcx, 0])[0])));
    sides.push(p);
  }
  // plates
  const plate = (name, label, w, h, fr, top) => {
    const tp = top(w), pts = tp.length ? tp : [[t, 0], [w + t, 0]];
    for (const f of fr) { const y0 = h * f - h * 0.125, y1 = h * f + h * 0.125; pts.push([w + t, y0], [w + 2 * t, y0], [w + 2 * t, y1], [w + t, y1]); }
    pts.push([w + t, h], [t, h]);
    for (const f of fr.slice().reverse()) { const y0 = h * f - h * 0.125, y1 = h * f + h * 0.125; pts.push([t, y1], [0, y1], [0, y0], [t, y0]); }
    return part(name, label, w + 2 * t, h, { cut: [P(offsetPoly(pts, k / 2))] });
  };
  const flatTop = () => [];
  const bump = hbk * 0.12;
  const pf = plate('front', 'Front plate', Wd, hf, tabF, flatTop);
  const pb = plate('back', 'Back plate', Wd, hbk + bump, tabF.map(f => 1 - (1 - f) * hbk / (hbk + bump)), (w) => arcPts(t + w / 2, bump, w / 2, bump, Math.PI, 2 * Math.PI, 30));
  // back plate: the tabs line up with the side slots measured from the bottom plate
  pb.label = 'Back plate (words)';
  if (o.words?.trim()) pb.eng.push(...await words(ctx, o.words, o.font, { x0: t + 6, y0: bump + hbk * 0.2, x1: Wd + t - 6, y1: bump + hbk * 0.62 }));
  const bt = [[0, t]];
  for (const f of tabB) { const x0 = Lb * f - Lb * 0.09, x1 = Lb * f + Lb * 0.09; bt.push([x0, t], [x0, 0], [x1, 0], [x1, t]); }
  bt.push([Lb, t], [Lb, Wd + t]);
  for (const f of tabB.slice().reverse()) { const x0 = Lb * f - Lb * 0.09, x1 = Lb * f + Lb * 0.09; bt.push([x1, Wd + t], [x1, Wd + 2 * t], [x0, Wd + 2 * t], [x0, Wd + t]); }
  bt.push([0, Wd + t]);
  const pbt = part('bottom', 'Bottom', Lb, Wd + 2 * t, { cut: [P(offsetPoly(bt, k / 2))] });
  parts.push(...sides, pbt, pf, pb);
  const z = y => Hs - y;
  const view = { kind: 'iso', az: -26, el: 18, t, floor: [[L * 0.1, -4], [L, -4], [L, Wd + 2 * t + 6], [L * 0.1, Wd + 2 * t + 6]], faces: [
    { name: 'side-2', o: [L, 0, Hs], u: [-1, 0, 0], v: [0, 0, -1], shade: 0.25, noEng: true },
    { name: 'bottom', o: [xF, 0, z(yb)], u: [1, 0, 0], v: [0, 1, 0], shade: 0.12 },
    { name: 'back', o: [xr + t, 0, z(yb - (hbk + bump))], u: [0, 1, 0], v: [0, 0, -1], shade: 0.05 },
    { name: 'front', o: [xF, 0, z(yb - hf)], u: [0, 1, 0], v: [0, 0, -1], shade: 0.15 },
    { name: 'side-1', o: [0, Wd + 2 * t, Hs], u: [1, 0, 0], v: [0, 0, -1] }] };
  notes.push(`Sleigh ${Math.round(L)} × ${Wd + 2 * t} × ${Hs} mm; the box inside is ${Math.round(Lb)} × ${Wd} mm. Slots are ${f2(t + 0.2)} mm wide once cut.`);
  notes.push('Fill it with sweets, small gifts or a plant; it also makes a nice table centrepiece.');
  steps.push('Engrave, then cut all pieces.', 'Push the bottom’s tabs into the long slots of one side, then fit the front and back plates into their slots (the arched plate goes at the back).',
    'Put the second side on top so all tabs come through; glue the joints and hold them with tape until dry.');
  return { parts, notes, steps, view, sizeText: `Sleigh <b>${Math.round(L)} × ${Wd + 2 * t} × ${Hs} mm</b>` };
}

// ================= SANTA MAILBOX =================
const pathPts = d => (String(d).match(/-?\d*\.?\d+(?:e-?\d+)?/g) || []).map(Number).reduce((a, v, i, arr) => (i % 2 ? a : a.concat([[v, arr[i + 1]]])), []);
async function mailbox(o, ctx) {
  const { t, kerf: k } = o, W = clamp(o.size, 100, 240), Dm = Math.round(W * 0.7), Hw = Math.round(W * 0.95), gh = Math.round(W * 0.42), parts = [], notes = [], steps = [];
  const fb = fingerBox({ X: W, Y: Dm, Z: Hw, t, kerf: k, bottom: true, top: false });
  const Ls = Math.hypot(W / 2, gh), fr = [0.3, 0.72], tw = Math.min(16, Ls * 0.16), ove = 10, ovr = 8;
  // a gable wall: the finger-jointed rectangle with a roof triangle on top (tabs into the roof)
  const gable = (name, label) => {
    const rect = pathPts(fb.front.d).map(([x, y]) => [x, y + gh]);
    const g = [...tabbed([0, gh], [W / 2, 0], fr, tw, t), [W / 2, 0], ...tabbed([W / 2, 0], [W, gh], fr.map(f => 1 - f).reverse(), tw, t).slice(1), [W, gh]];
    const go = offsetPoly([...g, [W, gh + 20], [0, gh + 20]], k / 2).slice(0, g.length);
    return part(name, label, W, Hw + gh, { cut: [P([...go, ...rect.slice(2)])] });
  };
  const front = gable('front', 'Front (letter slot and door)'), back = gable('back', 'Back');
  front.main = true; front.res = 12;
  // letter slot, door on a living hinge, finger hole
  const sw = W * 0.56, sy = gh + Hw * 0.15;
  front.cut.push(P(roundPts([[W / 2 - sw / 2, sy - 4], [W / 2 + sw / 2, sy - 4], [W / 2 + sw / 2, sy + 4], [W / 2 - sw / 2, sy + 4]], 3.5, 5)));
  const hz = 14, dW = W * 0.5, xh0 = W / 2 - dW / 2, xR = W / 2 + dW / 2, yT = gh + Hw * 0.3, yB = gh + Hw - t - 6, g2 = 0.4;
  front.cut.push(P([[xh0, yT - g2], [xR + g2, yT - g2], [xR + g2, yB + g2], [xh0, yB + g2], [xh0, yB - g2], [xR - g2, yB - g2], [xR - g2, yT + g2], [xh0, yT + g2]]));
  for (let x = xh0 + 2, c = 0; x <= xh0 + hz - 2; x += 1.6, c++) {
    const n = Math.max(2, Math.round((yB - yT) / 22)), Pp = (yB - yT) / n, gap = 3;
    if (c % 2 === 0) for (let j = 0; j < n; j++) front.cut.push(`M${f2(x)} ${f2(yT + j * Pp + gap / 2)}L${f2(x)} ${f2(yT + (j + 1) * Pp - gap / 2)}`);
    else for (let j = 0; j <= n; j++) { const a = Math.max(yT + 0.4, yT + j * Pp - Pp / 2 + gap / 2), b = Math.min(yB - 0.4, yT + j * Pp + Pp / 2 - gap / 2); if (b - a > 1) front.cut.push(`M${f2(x)} ${f2(a)}L${f2(x)} ${f2(b)}`); }
  }
  front.cut.push(C(xR - 13, (yT + yB) / 2 + 4, 5 - k / 2));
  // engraving: words in the gable, a star, a frame on the door, the name on the door
  front.eng.push(...await words(ctx, o.words, o.font, { x0: W * 0.24, y0: gh * 0.6, x1: W * 0.76, y1: gh - 3 }));
  front.eng.push(star(W / 2, gh * 0.36, gh * 0.11), P(starPts(5, gh * 0.16, gh * 0.075, W / 2, gh * 0.36)) + Prev(starPts(5, gh * 0.135, gh * 0.062, W / 2, gh * 0.36)));
  const df = [[xh0 + hz + 3, yT + 4], [xR - 4, yT + 4], [xR - 4, yB - 4], [xh0 + hz + 3, yB - 4]];
  front.eng.push(P(roundPts(df, 2, 4)) + Prev(roundPts(offsetPoly(df, -0.9), 1.4, 4)));
  const nm = lines(o.name).join(' & ');
  if (nm) front.eng.push(...await words(ctx, nm, o.font, { x0: xh0 + hz + 7, y0: yT + (yB - yT) * 0.18, x1: xR - 8, y1: yT + (yB - yT) * 0.4 }));
  front.eng.push(R(W / 2 - sw / 2 - 3, sy + 7, W / 2 + sw / 2 + 3, sy + 7.8));
  // sides, bottom
  const sides = [1, 2].map(i => part(`side-${i}`, `Side ${i}`, Dm, Hw, { cut: [fb.left.d], res: 10 }));
  if (o.scene === 'flakes') {
    const hs = [];
    const z0 = { x0: t + 8, x1: Dm - t - 8, y0: Hw * 0.12, y1: Hw - t - 10 }, zw = z0.x1 - z0.x0, zh = z0.y1 - z0.y0;
    hs.push(...flake(Dm / 2, z0.y0 + zh * 0.36, zw * 0.3, 0.12));
    for (const [fx, fy, r] of [[0.18, 0.12, 0.1], [0.82, 0.16, 0.09], [0.2, 0.78, 0.11], [0.8, 0.82, 0.1], [0.5, 0.86, 0.07]]) hs.push(...flake(z0.x0 + zw * fx, z0.y0 + zh * fy, zw * r, 0.18));
    const op = cached(`mbflake|${W}|${t}`, () => openings([R(z0.x0, z0.y0, z0.x1, z0.y1)], [R(z0.x0, z0.y0, z0.x1, z0.y1)], hs, { res: 10 }));
    for (const s of sides) if (op) s.cut.push(op);
  }
  const bottom = part('bottom', 'Bottom', W, Dm, { cut: [fb.bottom.d] });
  // roof: two panels with slots for the gable tabs
  const RW = Dm + 2 * ovr, RH = Ls + ove;
  const roofs = [1, 2].map(i => {
    const p = part(`roof-${i}`, `Roof ${i}`, RW, RH, { cut: [R(-k / 2, -k / 2, RW + k / 2, RH + k / 2)] });
    for (const x of [ovr + t / 2, ovr + Dm - t / 2]) for (const f of fr) p.cut.push(slot(x, (1 - f) * Ls, tw, false, t, k));
    for (let y = RH * 0.22; y < RH - 4; y += RH * 0.2) p.eng.push(R(2, y - 0.3, RW - 2, y + 0.3));
    return p;
  });
  parts.push(front, back, ...sides, bottom, ...roofs);
  const n = [gh / Ls, 0, (W / 2) / Ls], dR = [W / 2 / Ls, 0, -gh / Ls], dL = [-W / 2 / Ls, 0, -gh / Ls], top = [W / 2, -ovr, Hw + gh];
  const view = { kind: 'iso', az: 20, el: 26, t, floor: [[-4, -4], [W + 4, -4], [W + 4, Dm + 6], [-4, Dm + 6]], faces: [
    { name: 'side-2', o: [W, 0, Hw], u: [0, 1, 0], v: [0, 0, -1], shade: 0.18 },
    { name: 'front', o: [0, Dm, Hw + gh], u: [1, 0, 0], v: [0, 0, -1] },
    { name: 'roof-1', o: [top[0] - n[0] * t, top[1], top[2] + n[2] * t], u: [0, 1, 0], v: dL, shade: 0.12 },
    { name: 'roof-2', o: [top[0] + n[0] * t, top[1], top[2] + n[2] * t], u: [0, 1, 0], v: dR, shade: 0.02 }] };
  notes.push(`Mailbox ${Math.round(W)} × ${Dm} × ${Hw + gh} mm. The door bends open on its living hinge (the fine lines); cut it in birch plywood or MDF, not acrylic.`);
  notes.push('Letters go in through the slot; open the door to take them out.');
  steps.push('Engrave, then cut all pieces.', 'Bend the door open gently a few times so the hinge loosens.', 'Push the front, back and two sides into the bottom; the finger joints set the corners. Glue them.',
    'Put the two roof panels on: the tabs on the gables go through their slots. Glue along the ridge.');
  return { parts, notes, steps, view, sizeText: `Mailbox <b>${Math.round(W)} × ${Dm} × ${Hw + gh} mm</b>` };
}

// ---------------- main entry ----------------
const BUILD = { trilight, cubelantern, starlight, village, advtree, countdown, candlearch, sleigh, mailbox };
export async function xmas3Parts(opts = {}, ctx = {}) {
  const kind = XMAS3_KINDS[opts.kind] && BUILD[opts.kind] ? opts.kind : 'trilight', def = XMAS3_DEFAULTS[kind];
  const o = { words: def.words, name: '', font: 'lobster', t: 3, kerf: 0.1, mount: 'stand', ...opts, kind };
  o.size = clamp(+o.size || def.size, def.min, def.max);
  o.t = clamp(+o.t || 3, 1.5, 6); o.kerf = clamp(+o.kerf || 0, 0, 0.5);
  if (!XMAS3_SCENES[kind][o.scene]) o.scene = def.scene;
  o.count = def.count ? clamp(Math.round(+o.count || def.count), def.cmin, def.cmax) : 0;
  if (!XMAS3_MOUNTS[o.mount]) o.mount = 'stand';
  const res = await BUILD[kind](o, ctx);
  for (const p of res.parts) { p.cut = p.cut.filter(Boolean); p.eng = (p.eng || []).filter(Boolean); }
  if (!res.parts.some(p => p.main)) res.parts[0].main = true;
  const mi = res.parts.findIndex(p => p.main); if (mi > 0) res.parts.unshift(...res.parts.splice(mi, 1));
  res.warnings = res.warnings || [];
  res.title = XMAS3_KINDS[kind].split(' (')[0];
  return res;
}

// drawing helpers shared with the door lantern and gingerbread houses (xmas4.js)
export { pine, deerSil, church, cottage, stable, moon, hills, openings, snowman, pane, arch };
