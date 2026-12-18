// Christmas 3D builds and more Christmas ornaments: a slot-together log cabin, a hexagon lantern with
// patterned panels, a tree stand with a moon opening and a hanging gift ornament, a heart box with a living
// hinge and a patterned lid, and flat ornaments (name snowflake, layered snowflake, family tree, mini
// ornaments, reindeer bauble, wreath with a fox). Every drawing here is our own, made in code.
// Units mm, y points down. Structural outlines are exact polygons (kerf-compensated); decorative cut-outs
// and one-piece ornaments are drawn as masks and traced, so every piece holds together with bridges of
// at least about 2 mm.
import * as M from './mask.js';
import { traceField, ringsToPath } from './trace.js';
import { rasterizePaths, moveD, circleD, ellipseD, roundRectD, parsePath, transformCmds, cmdsToD, flatten } from './geom.js';
import { bboxOf } from './text.js';
import { fingerPanel, tree3D, fitArt, treeOutline } from './templates.js';
import { flexBox, flexShape, offsetPts, ptsToD, pointIn } from './flex.js';
import { XMAS_MOTIFS } from './xmas.js';
import { MOTIFS } from './motifs.js';

export const XMAS2_KINDS = {
  cabin: 'Log cabin (slot-together, windows, door, greeting sign)',
  lantern: 'Hexagon lantern (6 frames, 6 patterned panels, tea light)',
  treestand: 'Tree stand with a moon opening and a hanging gift',
  heartbox: 'Heart box with a bending side and a patterned lid',
  nameflake: 'Name snowflake (the name makes the arms)',
  layerflake: 'Layered snowflake with a name (2 layers)',
  familytree: 'Family tree ornament (names on the baubles)',
  minis: 'Mini ornaments set (8 little icons in rings)',
  reindeer: 'Reindeer bauble with a name banner',
  wreath: 'Wreath ring with a fox and a name banner',
};
// what the main size means, its default and limits, and the patterns each kind offers
export const XMAS2_DEFAULTS = {
  cabin: { size: 120, min: 70, max: 260, sizeLabel: 'Cabin width', pattern: 'snowflakes' },
  lantern: { size: 150, min: 90, max: 300, sizeLabel: 'Lantern height', pattern: 'mix' },
  treestand: { size: 180, min: 110, max: 380, sizeLabel: 'Tree height', pattern: 'stars' },
  heartbox: { size: 120, min: 70, max: 300, sizeLabel: 'Heart width', pattern: 'lace' },
  nameflake: { size: 110, min: 60, max: 300, sizeLabel: 'Snowflake width', pattern: 'plain' },
  layerflake: { size: 90, min: 60, max: 300, sizeLabel: 'Snowflake width', pattern: 'plain' },
  familytree: { size: 90, min: 70, max: 300, sizeLabel: 'Ornament width', pattern: 'plain' },
  minis: { size: 55, min: 40, max: 150, sizeLabel: 'Each mini, across', pattern: 'all' },
  reindeer: { size: 85, min: 60, max: 300, sizeLabel: 'Bauble width', pattern: 'plain' },
  wreath: { size: 90, min: 60, max: 300, sizeLabel: 'Wreath width', pattern: 'plain' },
};
export const XMAS2_PATTERNS = {
  cabin: { snowflakes: 'Snowflakes and snow drifts', plain: 'Plain planks' },
  lantern: { mix: 'Six different scenes', snowflakes: 'Snowflakes', deer: 'Deer under the moon', village: 'Snowy village', forest: 'Pine forest' },
  treestand: { stars: 'Star cut-outs' },
  heartbox: { lace: 'Lace', snowflakes: 'Snowflakes', hearts: 'Little hearts' },
  nameflake: { plain: 'Plain' }, layerflake: { plain: 'Plain' }, familytree: { plain: 'Plain' },
  minis: { all: 'All 8 icons', trees: 'Trees, stars and snowflakes', figures: 'Gingerbread, angel, reindeer, bell' },
  reindeer: { plain: 'Plain' }, wreath: { plain: 'Plain' },
};

// ---------------- small drawing helpers ----------------
const f2 = v => +v.toFixed(2);
const P = pts => 'M' + pts.map(([x, y]) => `${f2(x)} ${f2(y)}`).join('L') + 'Z';
const Prev = pts => P(pts.slice().reverse());
const R = (x0, y0, x1, y1) => P([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
const C = (cx, cy, r) => circleD(cx, cy, r);
const E = (cx, cy, rx, ry) => ellipseD(cx, cy, rx, ry);
const arcPts = (cx, cy, rx, ry, a0, a1, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
const starPts = (n, ro, ri, cx, cy, a0 = -Math.PI / 2) => Array.from({ length: 2 * n }, (_, i) => { const a = a0 + Math.PI * i / n, r = i % 2 ? ri : ro; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
const rot = (ds, a, cx = 0, cy = 0) => { const c = Math.cos(a), s = Math.sin(a); return ds.map(d => cmdsToD(transformCmds(parsePath(d), [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy]), 2)); };
const xf = (ds, m) => ds.map(d => cmdsToD(transformCmds(parsePath(d), m), 2));
const mirrorX = (ds, x) => xf(ds, [-1, 0, 0, 1, 2 * x, 0]);
const ellPts = (cx, cy, rx, ry, rotA = 0, n = 48) => Array.from({ length: n }, (_, i) => { const a = 2 * Math.PI * i / n, x = rx * Math.cos(a), y = ry * Math.sin(a), c = Math.cos(rotA), s = Math.sin(rotA); return [cx + x * c - y * s, cy + x * s + y * c]; });
// thick polyline: one quad per segment and a disc at every joint
export function stroke(pts, w) {
  const out = [], h = w / 2;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L * h, ny = (x1 - x0) / L * h;
    out.push(P([[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]]));
  }
  for (const [x, y] of pts) out.push(C(x, y, h));
  return out;
}
const ring = (cx, cy, r, w) => C(cx, cy, r) + Prev(arcPts(cx, cy, r - w, r - w, 0, 2 * Math.PI, 48).slice(0, -1));
function polyArea(p) { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[i], s = p[(i + 1) % p.length]; a += q[0] * s[1] - s[0] * q[1]; } return a / 2; }
// mitred offset of a simple polygon, h > 0 outward
function offsetPoly(pts, h) {
  if (!h) return pts;
  const n = pts.length, sg = polyArea(pts) > 0 ? 1 : -1, N = [];
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; N.push([sg * (b[1] - a[1]) / L, -sg * (b[0] - a[0]) / L]); }
  return pts.map((p, i) => { const n1 = N[(i - 1 + n) % n], n2 = N[i], dt = 1 + n1[0] * n2[0] + n1[1] * n2[1], k = h / Math.max(0.2, dt); return [p[0] + k * (n1[0] + n2[0]), p[1] + k * (n1[1] + n2[1])]; });
}
const ptsOfD = d => { const v = d.match(/-?\d*\.?\d+(?:e-?\d+)?/g).map(Number), p = []; for (let i = 0; i + 1 < v.length; i += 2) p.push([v[i], v[i + 1]]); return p; };
// rectangular slot (nominal size), drawn smaller by the kerf so it cuts true
const slotD = (cx, cy, w, l, a, k) => { const c = Math.cos(a), s = Math.sin(a), hw = (w - k) / 2, hl = (l - k) / 2;
  return P([[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]].map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c])); };
const art = key => { const m = XMAS_MOTIFS[key] || MOTIFS[key]; const d = m ? (typeof m.d === 'function' ? m.d() : m.d) : []; return d.filter(Boolean); };

// ---------------- our own drawings (100 box) ----------------
// snowflake: 6 arms with V branches and a diamond tip; arm = width share of r
export function flake(cx, cy, r, arm = 0.16, a0 = -Math.PI / 2, hub = true) {
  const out = hub ? [P(arcPts(cx, cy, r * 0.24, r * 0.24, a0, a0 + 2 * Math.PI, 6).slice(0, -1))] : [];
  const w = Math.max(r * arm, 0.6);
  for (let k = 0; k < 6; k++) {
    const a = a0 + k * Math.PI / 3, ca = Math.cos(a), sa = Math.sin(a), pt = (t, o) => [cx + ca * t - sa * o, cy + sa * t + ca * o];
    out.push(P([pt(0, -w / 2), pt(r * 0.78, -w / 2), pt(r * 0.78, w / 2), pt(0, w / 2)]));
    out.push(P([pt(r * 0.7, 0), pt(r * 0.85, -w * 1.1), pt(r, 0), pt(r * 0.85, w * 1.1)]));
    for (const [t, L] of [[0.42, 0.3], [0.64, 0.2]]) for (const sg of [-1, 1]) {
      const b = a + sg * Math.PI / 3.2, cb = Math.cos(b), sb = Math.sin(b), [bx, by] = pt(r * t, 0);
      const q = (u, o) => [bx + cb * u - sb * o, by + sb * u + cb * o];
      out.push(P([q(0, -w * 0.45), q(r * L, -w * 0.45), q(r * L, w * 0.45), q(0, w * 0.45)]));
    }
  }
  return out;
}
// lace snowflake: arms with round beads
export function laceFlake(cx, cy, r, a0 = -Math.PI / 2) {
  const out = [C(cx, cy, r * 0.2)];
  for (let k = 0; k < 6; k++) {
    const a = a0 + k * Math.PI / 3, ca = Math.cos(a), sa = Math.sin(a);
    out.push(...stroke([[cx, cy], [cx + ca * r * 0.82, cy + sa * r * 0.82]], r * 0.1));
    out.push(C(cx + ca * r * 0.88, cy + sa * r * 0.88, r * 0.12));
    for (const sg of [-1, 1]) { const b = a + sg * 0.5; out.push(C(cx + ca * r * 0.45 + Math.cos(b) * r * 0.18, cy + sa * r * 0.45 + Math.sin(b) * r * 0.18, r * 0.08)); }
  }
  return out;
}
const smallHeart = (cx, cy, s) => moveD([MOTIFS.heart.d[0]], cx - s / 2, cy - s * 0.48, s / 100);
// sitting fox facing right
function fox() {
  return [
    E(42, 70, 20, 25),                                                                                  // body
    'M50 92C74 98 98 86 96 62C95 50 86 44 80 50C86 58 84 74 70 80C62 84 54 82 48 80Z',                 // tail
    P([[24, 34], [27, 10], [37, 24], [47, 23], [56, 8], [58, 30], [74, 40], [72, 44], [54, 50], [36, 50], [26, 44]]), // head, ears, snout
    R(30, 82, 38, 98), R(44, 82, 52, 98),                                                               // front legs
    E(42, 97, 16, 3),
  ];
}
function foxEng() {
  return [C(50, 34, 2.2), C(73, 41.5, 2.2), 'M36 52C40 64 46 64 50 52L46 58L44 66L40 58Z', 'M86 56C90 60 90 68 86 72C88 66 88 62 86 56Z'];
}
// cute reindeer face: [wood, eng] in a 100 box (face disc centre 50,58 r 36)
function reindeerFace() {
  const wood = [C(50, 58, 36),
    ...stroke([[34, 28], [26, 12], [22, 2]], 6), ...stroke([[27, 15], [14, 12]], 5), ...stroke([[24, 6], [32, 1]], 4.5),
    ...stroke([[66, 28], [74, 12], [78, 2]], 6), ...stroke([[73, 15], [86, 12]], 5), ...stroke([[76, 6], [68, 1]], 4.5),
    P(ellPts(13, 40, 12, 6, -0.5)), P(ellPts(87, 40, 12, 6, 0.5))];
  const eye = (x, y) => C(x, y, 5.2) + Prev(arcPts(x + 1.6, y - 1.8, 1.7, 1.7, 0, 2 * Math.PI, 16).slice(0, -1));
  const eng = [eye(37, 54), eye(63, 54), E(50, 72, 9, 6.5), ...stroke(arcPts(50, 76, 9, 6, 0.35, Math.PI - 0.35, 10), 1.6),
    ring(26, 68, 5, 1), ring(74, 68, 5, 1)];
  const ears = [P(ellPts(13, 40, 7, 2.6, -0.5)), P(ellPts(87, 40, 7, 2.6, 0.5))];
  return { wood, eng, ears };
}
// gift lantern (box with bow): outline in a 100 x 120 box, hang point at (50, 4)
function giftOutline() {
  return [roundRectD(10, 44, 90, 118, 5), roundRectD(4, 32, 96, 46, 3), ...stroke([[50, 34], [30, 14], [20, 22], [34, 32], [50, 34]], 8), ...stroke([[50, 34], [70, 14], [80, 22], [66, 32], [50, 34]], 8), C(50, 10, 8)];
}

// a cabin front for the motif list
function cabinMotif() {
  return [P([[8, 50], [50, 14], [92, 50], [86, 50], [86, 96], [14, 96], [14, 50]]) + Prev([[42, 96], [42, 70], [58, 70], [58, 96]]) + Prev([[20, 58], [34, 58], [34, 72], [20, 72]]) + Prev([[66, 58], [80, 58], [80, 72], [66, 72]]), R(68, 18, 78, 36)];
}
function lanternMotif() {
  return [P([[30, 18], [70, 18], [76, 26], [76, 90], [70, 96], [30, 96], [24, 90], [24, 26]]) + Prev(arcPts(50, 46, 16, 16, Math.PI, 2 * Math.PI, 16).concat([[66, 84], [34, 84]])), R(40, 8, 60, 18), ring(50, 6, 6, 2.5)];
}

// motifs are handed out as one traced outline (overlaps united, holes kept), worked out once on first use
const motifCache = {};
const solid = (key, make) => motifCache[key] || (motifCache[key] = [Canvas.fit(-3, -3, 103, 123, 10).trace(Canvas.fit(-3, -3, 103, 123, 10).m(make()))]);
export const XMAS2_MOTIFS = {
  xfox: { label: 'Sitting fox', group: 'christmas3', get d() { return solid('xfox', () => fox()); } },
  xreindeerface: { label: 'Cute reindeer face', group: 'christmas3', get d() { return solid('xreindeerface', () => moveD(reindeerFace().wood, 2, 3.5, 0.96)); } },
  xgiftlantern: { label: 'Gift with bow', group: 'christmas3', get d() { return solid('xgiftlantern', () => moveD(giftOutline(), 8.3, 0, 0.833)); } },
  xlaceflake: { label: 'Lace snowflake', group: 'christmas3', get d() { return solid('xlaceflake', () => laceFlake(50, 50, 48)); } },
  xflake3: { label: 'Snowflake with V branches', group: 'christmas3', get d() { return solid('xflake3', () => flake(50, 50, 49)); } },
  xcabin: { label: 'Log cabin', group: 'christmas3', get d() { return solid('xcabin', () => cabinMotif()); } },
  xlantern: { label: 'Lantern', group: 'christmas3', get d() { return solid('xlantern', () => lanternMotif()); } },
  xmoontree: { label: 'Tree with a moon', group: 'christmas3', get d() { return solid('xmoontree', () => moveD(moonTreeMotif(), 1, 3, 0.97)); } },
};
function moonTreeMotif() {
  const tr = treeOutline(92, 66, 4, 10, 9).map(([x, y]) => [x + 40, y + 6]);
  return [P(tr), C(66, 54, 22) + Prev(arcPts(74, 52, 17, 17, 0, 2 * Math.PI, 40).slice(0, -1)), P(starPts(5, 8, 3.6, 40, 6))];
}

// ---------------- mask canvas ----------------
export class Canvas {
  constructor(x0, y0, x1, y1, r) { this.r = r; this.ox = x0; this.oy = y0; this.W = Math.ceil((x1 - x0) * r); this.H = Math.ceil((y1 - y0) * r); }
  static fit(x0, y0, x1, y1, max = 14, px = 2.2e6) { return new Canvas(x0, y0, x1, y1, Math.max(5, Math.min(max, Math.sqrt(px / ((x1 - x0) * (y1 - y0)))))); }
  m(ds) { const z = new Uint8Array(this.W * this.H); if (!ds?.length) return z; return M.fieldToMask(rasterizePaths(ds.filter(Boolean), this.W, this.H, this.r, this.ox, this.oy, 2), 0.5); }
  or(...a) { return a.reduce((p, q) => M.or(p, q)); }
  and(a, b) { return M.and(a, b); }
  sub(a, b) { return M.andNot(a, b); }
  dil(a, mm) { return M.dilate(a, this.W, this.H, mm * this.r); }
  idx(x, y) { return Math.round((y - this.oy) * this.r) * this.W + Math.round((x - this.ox) * this.r); }
  // give every loose body (that is wood but only hangs on a neck under ~2.2 mm) a 2.3 mm bridge to the main piece
  strengthen(mask, keep) {
    const { W, H, r } = this, Rr = 1.08 * r, N = W * H, ki = this.idx(...keep);
    let m = mask;
    const par = new Int32Array(N), q = new Int32Array(N);
    for (let it = 0; it < 4; it++) {
      const e = M.erode(m, W, H, Rr), ce = M.components(e, W, H);
      let main = ce.labels[ki] || 0;
      if (!main) for (let l = 1; l <= ce.n; l++) if (!main || ce.areas[l] > ce.areas[main]) main = l;
      const loose = [];
      for (let l = 1; l <= ce.n; l++) if (l !== main && ce.areas[l] > 1.2 * r * r) loose.push(l);
      if (!loose.length) break;
      const mainE = new Uint8Array(N); for (let i = 0; i < N; i++) if (ce.labels[i] === main) mainE[i] = 1;
      const target = M.and(M.dilate(mainE, W, H, Rr), m);
      m = Uint8Array.from(m);
      for (const l of loose.sort((a, b) => ce.areas[b] - ce.areas[a]).slice(0, 60)) {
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
  // tidy the wood: no hairline slits, bridges on thin necks, no pin holes or slivers, one piece
  finish(mask, keep) {
    const { W, H, r } = this;
    let m = this.strengthen(M.close(mask, W, H, 0.3 * r), keep);
    m = M.fillHoles(M.open(M.fillHoles(m, W, H, 1.4 * r * r), W, H, 0.3 * r), W, H, 1.4 * r * r);
    const cp = M.components(m, W, H);
    let main = cp.labels[this.idx(...keep)] || 0;
    if (!main) for (let l = 1; l <= cp.n; l++) if (!main || cp.areas[l] > cp.areas[main]) main = l;
    const out = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) if (cp.labels[i] === main) out[i] = 1;
    return out;
  }
  trace(mask) {
    const f = M.blur(M.maskToField(mask), this.W, this.H, 0.45);
    return ringsToPath(traceField(f, this.W, this.H, 0.5), this.r, this.ox, this.oy, { curves: true, tol: 0.03, minArea: 0.3, dp: 2 });
  }
}

// Holes cut through a region of an exact piece: art becomes see-through shapes (filled solid, so no loose
// islands), wood walls thinner than ~1.9 mm between holes are opened up, and the result keeps one piece.
export function holesIn(regionDs, holeDs) {
  if (!holeDs.length) return '';
  const b = bboxOf(regionDs), pad = 4;
  const cv = Canvas.fit(b.x0 - pad, b.y0 - pad, b.x1 + pad, b.y1 + pad, 12, 1.6e6), { W, H, r } = cv;
  const reg = cv.m(regionDs);
  const holes = cv.and(M.fillHoles(cv.m(holeDs), W, H, Infinity), reg);
  let wood = M.not(holes);
  wood = cv.or(cv.and(M.open(wood, W, H, 0.95 * r), reg), M.not(reg));
  wood = cv.finish(wood, [b.x0 - pad + 0.5, b.y0 - pad + 0.5]);
  const fin = cv.and(reg, M.not(wood));
  return M.count(fin) ? cv.trace(fin) : '';
}
// A one-piece ornament from a wood mask: returns the traced outline
export function tracePiece(cv, wood, keep) { return cv.trace(cv.finish(wood, keep)); }

async function txt(ctx, s, font) {
  if (!s || !String(s).trim() || !ctx?.text) return null;
  const t = await ctx.text(String(s), font);
  const d = (t?.d || []).filter(Boolean); if (!d.length) return null;
  const b = bboxOf(d); return b ? { d, b } : null;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lines = s => String(s ?? '').split(/\r?\n/).map(v => v.trim()).filter(Boolean);
const part = (name, label, w, h, extra) => ({ name, label, w: f2(w), h: f2(h), cut: [], eng: [], score: [], ...extra });

// ================= LOG CABIN =================
async function cabin(o, ctx) {
  const { t, kerf: k } = o, W = clamp(o.size, 70, 260), D = Math.round(W * 0.78), Hw = Math.round(W * 0.55), G = Math.round(W * 0.34);
  const S = Math.hypot(W / 2, G), tl = clamp(0.13 * S, 6, 16), sAt = [0.3 * S, 0.72 * S];
  const parts = [], notes = [], steps = [];
  const plank = clamp(W / 15, 5, 12);
  // engraved planks across a wall, skipping openings
  const planks = (x0, x1, y0, y1, skip) => {
    const out = [];
    for (let y = y0 + plank; y < y1 - 2; y += plank) {
      let segs = [[x0, x1]];
      for (const s of skip) if (y > s.y0 - 1 && y < s.y1 + 1) segs = segs.flatMap(([a, b]) => [[a, Math.min(b, s.x0 - 1.5)], [Math.max(a, s.x1 + 1.5), b]]).filter(([a, b]) => b - a > 2);
      for (const [a, b] of segs) out.push(R(a, y - 0.35, b, y + 0.35));
    }
    return out;
  };
  // 4-pane window: holes + an engraved frame; returns {holes, eng, box}
  const win = (cx, cy, ws) => {
    const bar = Math.max(2.4, ws * 0.12), pane = (ws - 3 * bar) / 2, x0 = cx - ws / 2, y0 = cy - ws / 2, holes = [];
    for (const i of [0, 1]) for (const j of [0, 1]) { const px = x0 + bar + i * (pane + bar), py = y0 + bar + j * (pane + bar); holes.push(R(px, py, px + pane, py + pane)); }
    const fr = 1.6;
    return { holes, eng: [R(x0 - fr, y0 - fr, x0 + ws + fr, y0 + ws + fr) + Prev([[x0, y0], [x0 + ws, y0], [x0 + ws, y0 + ws], [x0, y0 + ws]]), R(x0 - fr - 1, y0 + ws + fr, x0 + ws + fr + 1, y0 + ws + fr + 2.2)], box: { x0: x0 - fr - 1, y0: y0 - fr, x1: x0 + ws + fr + 1, y1: y0 + ws + fr + 2.2 } };
  };
  const roundWin = (cx, cy, Rr) => {
    const b = Math.max(2.4, Rr * 0.16), a0 = Math.asin(Math.min(0.9, b / 2 / (Rr - 0.01))), holes = [];
    for (const [sx, sy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
      const pts = [[cx + sx * b / 2, cy + sy * b / 2], ...arcPts(0, 0, Rr, Rr, a0, Math.PI / 2 - a0, 12).map(([x, y]) => [cx + sx * x, cy + sy * y])];
      holes.push(P(pts));
    }
    return { holes, eng: [ring(cx, cy, Rr + 1.8, 1.8)] };
  };
  // front/back: finger panel with a gable and roof tabs on the slopes
  const gablePanel = () => {
    const base = ptsOfD(fingerPanel(W, Hw, ['flat', 'A', 'A', 'A'], t, 0)).map(([x, y]) => [x, y + G]);
    const L = [0, G], A = [W / 2, 0], u = [(A[0] - L[0]) / S, (A[1] - L[1]) / S], nL = [u[1], -u[0]];
    const at = s => [L[0] + u[0] * s, L[1] + u[1] * s];
    const tab = (s, n) => { const a = at(s - tl / 2), b = at(s + tl / 2); return [a, [a[0] + n[0] * t, a[1] + n[1] * t], [b[0] + n[0] * t, b[1] + n[1] * t], b]; };
    const left = [...tab(sAt[0], nL), ...tab(sAt[1], nL)];
    const right = left.slice().reverse().map(([x, y]) => [W - x, y]);
    const i0 = base.findIndex(([x, y]) => Math.abs(x) < 1e-6 && Math.abs(y - G) < 1e-6);
    const pts = [...base.slice(0, i0 + 1), ...left, A, ...right, ...base.slice(i0 + 1)];
    return P(offsetPoly(pts, k / 2));
  };
  const flakesEng = (x0, x1, y0, y1, n) => { const out = []; for (let i = 0; i < n; i++) { const x = x0 + (x1 - x0) * (i + 0.5) / n, r = (y1 - y0) / 2 * (i % 2 ? 0.65 : 1); out.push(...flake(x, (y0 + y1) / 2 + (i % 2 ? (y1 - y0) * 0.12 : 0), r, 0.2)); } return out; };
  const drift = (x0, x1, y) => { const pts = []; for (let i = 0; i <= 40; i++) { const x = x0 + (x1 - x0) * i / 40; pts.push([x, y + 1.6 * Math.sin(i / 40 * Math.PI * 6)]); } return stroke(pts, 0.9); };
  const H = Hw + G, wy = G + Hw * 0.36, ws = clamp(W * 0.17, 11, 40);
  // FRONT
  const dw = clamp(W * 0.22, 14, 56), dh = Hw * 0.58, dx0 = W / 2 - dw / 2, dy1 = G + Hw - t, dy0 = dy1 - dh;
  const doorShape = [...arcPts(W / 2, dy0 + dw / 2, dw / 2, dw / 2, Math.PI, 2 * Math.PI, 16), [dx0 + dw, dy1], [dx0, dy1]];
  const front = part('front', 'Front wall (door side)', W, H, { main: true });
  const wl = win(W * 0.2, wy, ws), wr = win(W * 0.8, wy, ws), aw = roundWin(W / 2, G * 0.58, clamp(G * 0.2, 6, 20));
  const signW = Math.min(W * 0.62, W - 2 * t - 6), signH = clamp(Math.min(W * 0.16, dy0 - G - 5), 10, 36);
  front.cut.push(gablePanel(), ...wl.holes, ...wr.holes, ...aw.holes);
  front.eng.push(...wl.eng, ...wr.eng, ...aw.eng, P(doorShape) + Prev(offsetPoly(doorShape, -1.4)));
  front.eng.push(...planks(t + 1, W - t - 1, G, G + Hw - t, [wl.box, wr.box, { x0: dx0 - 1.4, y0: dy0 - 1.4, x1: dx0 + dw + 1.4, y1: dy1 }]));
  parts.push(front);
  // BACK
  const back = part('back', 'Back wall', W, H);
  const wb = win(W / 2, wy, ws);
  back.cut.push(gablePanel(), ...wb.holes);
  back.eng.push(...wb.eng, ...flake(W / 2, G * 0.6, clamp(G * 0.26, 5, 30), 0.2), ...planks(t + 1, W - t - 1, G, G + Hw - t, [wb.box]));
  if (o.pattern !== 'plain') back.eng.push(...drift(t + 2, W - t - 2, G + Hw - t - 4));
  parts.push(back);
  // SIDES
  for (const sd of ['left', 'right']) {
    const p = part(`side-${sd}`, `Side wall (${sd})`, D, Hw);
    const w1 = win(D / 2, Hw * 0.42, ws);
    p.cut.push(fingerPanel(D, Hw, ['flat', 'B', 'A', 'B'], t, k), ...w1.holes);
    p.eng.push(...w1.eng);
    if (o.pattern !== 'plain') {
      const fy0 = 3, fy1 = Math.min(Hw * 0.42 - ws / 2 - 4, 3 + clamp(D * 0.12, 6, 16));
      if (fy1 - fy0 > 5) { p.eng.push(...flakesEng(t + 3, D / 2 - ws / 2 - 4, fy0, fy1, 2), ...flakesEng(D / 2 + ws / 2 + 4, D - t - 3, fy0, fy1, 2)); }
      p.eng.push(...drift(t + 2, D - t - 2, Hw - t - 4));
      p.eng.push(...planks(t + 1, D - t - 1, fy1 + 1, Hw - t - 6, [w1.box]));
    } else p.eng.push(...planks(t + 1, D - t - 1, 0, Hw - t, [w1.box]));
    parts.push(p);
  }
  // FLOOR
  parts.push(part('floor', 'Floor', W, D, { cut: [fingerPanel(W, D, ['B', 'B', 'B', 'B'], t, k)] }));
  // ROOF (two the same): slots for the gable tabs, shingles engraved
  const ov = clamp(0.07 * W, 4, 14), RL = D + 2 * ov;
  for (const i of [1, 2]) {
    const ext = i === 1 ? t : 0, RW = S + ov + ext; // roof 1 reaches over the ridge edge of roof 2
    const p = part(`roof-${i}`, i === 1 ? 'Roof 1 (overlaps at the ridge)' : 'Roof 2', RL, RW);
    p.cut.push(roundRectD(-k / 2, -k / 2, RL + k / 2, RW + k / 2, 0));
    for (const x of [ov + t / 2, ov + D - t / 2]) for (const s of sAt) p.cut.push(slotD(x, ext + S - s, t + k, tl + 0.4 + k, Math.PI / 2, k));
    const rowH = clamp(RW / 7, 5, 14);
    for (let y = rowH, j = 0; y < RW - 2; y += rowH, j++) {
      p.eng.push(R(2, y - 0.35, RL - 2, y + 0.35));
      for (let x = 2 + (j % 2 ? rowH * 0.7 : 0) + rowH * 1.4; x < RL - 3; x += rowH * 1.4) {
        const bad = [ov + t / 2, ov + D - t / 2].some(sx => Math.abs(x - sx) < 3 + t);
        if (!bad) p.eng.push(R(x - 0.35, y - rowH + 0.5, x + 0.35, y - 0.4));
      }
    }
    parts.push(p);
  }
  // DOOR overlay and GREETING SIGN
  const door = part('door', 'Door (glue on the front)', dw, dh);
  const dsh = doorShape.map(([x, y]) => [x - dx0, y - dy0]);
  door.cut.push(P(offsetPoly(dsh, k / 2)), C(dw * 0.78, dh * 0.58, clamp(dw * 0.05, 1, 2)));
  for (let x = dw / 4; x < dw - 1; x += dw / 4) door.eng.push(R(x - 0.3, Math.min(dh, dw / 2) * 0.5, x + 0.3, dh - 1.5));
  door.eng.push(R(2, dh * 0.3, dw - 2, dh * 0.3 + 0.7), R(2, dh * 0.78, dw - 2, dh * 0.78 + 0.7));
  parts.push(door);
  const sign = part('sign', 'Greeting sign (glue above the door)', signW, signH);
  sign.cut.push(roundRectD(-k / 2, -k / 2, signW + k / 2, signH + k / 2, Math.min(4, signH / 4)));
  const bell = art('bell'), bs = signH * 0.7;
  sign.eng.push(...fitArt(bell, { x0: 2.5, y0: (signH - bs) / 2, x1: 2.5 + bs, y1: (signH + bs) / 2 }), ...fitArt(bell, { x0: signW - 2.5 - bs, y0: (signH - bs) / 2, x1: signW - 2.5, y1: (signH + bs) / 2 }));
  sign.eng.push(roundRectD(1.2, 1.2, signW - 1.2, signH - 1.2, 3) + Prev([[2.1, 2.1], [signW - 2.1, 2.1], [signW - 2.1, signH - 2.1], [2.1, signH - 2.1]]));
  const msg = [o.words, o.name].filter(Boolean).join(o.name && o.words ? '\n' : '');
  const lns = lines(msg);
  for (const [i, ln] of lns.entries()) {
    const tx = await txt(ctx, ln, o.font);
    if (tx) { const h = (signH - 6) / lns.length; sign.eng.push(...fitArt(tx.d, { x0: bs + 5, y0: 3 + i * h, x1: signW - bs - 5, y1: 3 + (i + 1) * h - 0.8 })); }
  }
  parts.push(sign);
  // TREES
  const th = Math.round(0.72 * H), tw = Math.round(th * 0.62);
  for (const p of tree3D({ H: th, W: tw, tiers: 4, trunkW: Math.max(8, tw * 0.14), slot: t, star: true })) {
    const ab = p.name.endsWith('A') ? 'a' : 'b';
    parts.push({ ...p, name: `tree-${ab}`, label: `Little tree, piece ${ab.toUpperCase()}`, eng: [], score: [] });
  }
  notes.push(`Outer size ${W} × ${D} mm, walls ${Hw} mm high, ${H} mm to the ridge. Finger joints and slots fit ${t} mm wood (kerf ${k} mm).`);
  notes.push('Shine a battery tea light inside: the window panes glow.');
  steps.push('Engrave, then cut all pieces.', 'Push the front, back and side walls into the floor; the fingers lock the corners. Glue the joints.',
    'Lay each roof panel on the slopes so the four little tabs on the gables pass through its slots. Glue along the ridge.',
    'Glue the door on the front, and the greeting sign above it.', 'Slide the two tree pieces together (slot into slot) and stand the trees by the cabin.');
  return { parts, notes, steps, sizeText: `Log cabin <b>${W} × ${D} × ${H} mm</b>, ${t} mm wood` };
}

// ================= HEXAGON LANTERN =================
const SCENES = ['deer', 'snowflakes', 'village', 'forest', 'sleigh', 'snowman'];
function sceneHoles(kind, b, i) {
  // b: region box {x0,y0,x1,y1}; art as holes, light shines through
  const w = b.x1 - b.x0, h = b.y1 - b.y0, cx = (b.x0 + b.x1) / 2, out = [];
  const sky = (n, y0, y1, s = 0.07) => { for (let j = 0; j < n; j++) { const x = b.x0 + w * (0.18 + 0.64 * ((j * 0.618 + i * 0.13) % 1)), y = y0 + (y1 - y0) * ((j * 0.37 + 0.2) % 1); out.push(...flake(x, y, w * s, 0.22)); } };
  const fitIn = (ds, x0, y0, x1, y1) => fitArt(ds, { x0, y0, x1, y1 });
  switch (kind) {
    case 'snowflakes': {
      let y = b.y0 + w * 0.3, big = true;
      while (y < b.y1 - w * 0.12) {
        const r = big ? w * 0.3 : w * 0.17;
        if (big) out.push(...flake(cx, y, r, 0.2)); else out.push(...laceFlake(cx - w * 0.22, y, r), ...laceFlake(cx + w * 0.22, y, r));
        y += big ? w * 0.47 : w * 0.4; big = !big;
      }
      break;
    }
    case 'deer':
      out.push(C(cx + w * 0.12, b.y0 + w * 0.32, w * 0.2));
      sky(3, b.y0 + w * 0.62, b.y0 + h * 0.45);
      out.push(...fitIn(art('deer'), b.x0 + w * 0.08, b.y1 - h * 0.42, b.x1 - w * 0.08, b.y1 - h * 0.07));
      out.push(...fitIn(art('pine'), b.x0 + w * 0.02, b.y1 - h * 0.3, b.x0 + w * 0.32, b.y1 - h * 0.04));
      out.push(R(b.x0, b.y1 - h * 0.07, b.x1, b.y1));
      break;
    case 'village':
      out.push(P(starPts(5, w * 0.16, w * 0.07, cx, b.y0 + w * 0.3)));
      sky(4, b.y0 + w * 0.6, b.y0 + h * 0.5, 0.06);
      out.push(...fitIn(art('church2'), b.x0 + w * 0.05, b.y1 - h * 0.48, b.x1 - w * 0.05, b.y1 - h * 0.05));
      out.push(R(b.x0, b.y1 - h * 0.06, b.x1, b.y1));
      break;
    case 'forest':
      out.push(P(starPts(5, w * 0.14, w * 0.06, cx, b.y0 + w * 0.26)));
      sky(4, b.y0 + w * 0.55, b.y0 + h * 0.42, 0.06);
      out.push(...fitIn(art('forest'), b.x0, b.y1 - h * 0.5, b.x1, b.y1 - h * 0.02));
      out.push(R(b.x0, b.y1 - h * 0.04, b.x1, b.y1));
      break;
    case 'sleigh':
      out.push(C(cx, b.y0 + w * 0.36, w * 0.3));
      out.push(...fitIn(art('sleigh'), b.x0 + w * 0.02, b.y0 + w * 0.75, b.x1 - w * 0.02, b.y0 + h * 0.52));
      sky(2, b.y0 + h * 0.5, b.y0 + h * 0.62, 0.07);
      out.push(...fitIn(art('forest'), b.x0, b.y1 - h * 0.33, b.x1, b.y1 - h * 0.02));
      out.push(R(b.x0, b.y1 - h * 0.04, b.x1, b.y1));
      break;
    case 'snowman': default:
      sky(5, b.y0 + w * 0.25, b.y0 + h * 0.5, 0.07);
      out.push(...fitIn(art('snowmen'), b.x0 + w * 0.04, b.y1 - h * 0.42, b.x1 - w * 0.04, b.y1 - h * 0.05));
      out.push(R(b.x0, b.y1 - h * 0.06, b.x1, b.y1));
  }
  return out;
}
async function lantern(o, ctx) {
  const { t, kerf: k } = o, h = clamp(o.size, 90, 300), a = Math.round(clamp(h * 0.5, 50, 160));
  const parts = [], notes = [], steps = [];
  const tw = Math.round(a * 0.2), tx = [a * 0.25, a * 0.75];
  const m = Math.max(6, Math.round(a * 0.13)), aw = a - 2 * m, archR = aw / 2;
  // frame outline with two tabs on top and two at the bottom (y shifted by t so the tabs start at 0)
  const fpts = [[0, t]];
  for (const x of tx) fpts.push([x - tw / 2, t], [x - tw / 2, 0], [x + tw / 2, 0], [x + tw / 2, t]);
  fpts.push([a, t], [a, h + t]);
  for (const x of tx.slice().reverse()) fpts.push([x + tw / 2, h + t], [x + tw / 2, h + 2 * t], [x - tw / 2, h + 2 * t], [x - tw / 2, h + t]);
  fpts.push([0, h + t]);
  const opening = (dx, dy, inset = 0) => [...arcPts(dx + a / 2, dy + m + archR, archR - inset, archR - inset, Math.PI, 2 * Math.PI, 20), [dx + a - m - inset, dy + h - m - inset], [dx + m + inset, dy + h - m - inset]];
  const themes = o.pattern === 'mix' || !SCENES.includes(o.pattern) ? SCENES : Array(6).fill(o.pattern);
  // patterned panels, glued behind the frame windows
  const pw = aw + 8, ph = h - 2 * m + 8;
  for (let i = 0; i < 6; i++) {
    const p = part(`panel-${i + 1}`, `Patterned panel ${i + 1} (${themes[i]})`, pw, ph, i === 0 ? { main: true } : {});
    const ox = 4 - m, oy = 4 - m; // frame coords -> panel coords
    const shape = [...arcPts(pw / 2, pw / 2, pw / 2, pw / 2, Math.PI, 2 * Math.PI, 24), [pw, ph], [0, ph]];
    p.cut.push(P(offsetPoly(shape, k / 2)));
    const reg = opening(ox, oy, 2.2), rb = bboxOf([P(reg)]);
    const hl = holesIn([P(reg)], sceneHoles(themes[i], { x0: rb.x0, y0: rb.y0, x1: rb.x1, y1: rb.y1 }, i));
    if (hl) p.cut.push(hl);
    p.res = 12;
    parts.push(p);
  }
  for (let i = 0; i < 6; i++) {
    const p = part(`frame-${i + 1}`, `Window frame ${i + 1}`, a, h + 2 * t);
    p.cut.push(P(offsetPoly(fpts, k / 2)), P(opening(0, t)));
    parts.push(p);
  }
  // words on frame 1 and the name on frame 4, engraved on the bottom rail
  for (const [fi, s] of [[0, o.words], [3, o.name]]) {
    const tx2 = await txt(ctx, s, o.font);
    if (tx2) parts[6 + fi].eng.push(...fitArt(tx2.d, { x0: m * 0.6, y0: t + h - m + 1.5, x1: a - m * 0.6, y1: t + h - 1.5 }));
  }
  // top and bottom hexagons with slots
  const Ao = a * Math.sqrt(3) / 2, Ap = Ao + 5, Rc = Ap * 2 / Math.sqrt(3);
  const hex = Array.from({ length: 6 }, (_, j) => [Rc + Rc * Math.cos(j * Math.PI / 3), Ap + Rc * Math.sin(j * Math.PI / 3)]);
  const slots = () => { const out = []; for (let j = 0; j < 6; j++) { const ph2 = Math.PI / 6 + j * Math.PI / 3, c = Math.cos(ph2), s = Math.sin(ph2), rr = Ao - t / 2;
    for (const x of tx) { const off = x - a / 2; out.push(slotD(Rc + rr * c - off * s, Ap + rr * s + off * c, t + k, tw + 0.4 + k, ph2 + Math.PI / 2, k)); } } return out; };
  const top = part('top', 'Top (with the vent)', 2 * Rc, 2 * Ap);
  top.cut.push(P(offsetPoly(hex, k / 2)), ...slots(), C(Rc, Ap, Ao * 0.42), C(Rc + Rc - 6, Ap, 2), C(6, Ap, 2));
  const bottom = part('bottom', 'Bottom', 2 * Rc, 2 * Ap);
  bottom.cut.push(P(offsetPoly(hex, k / 2)), ...slots());
  bottom.eng.push(ring(Rc, Ap, 24.6, 0.6));
  parts.push(top, bottom);
  parts.push(part('tealight-ring', 'Tea light ring (glue on the bottom)', 50, 50, { cut: [C(25, 25, 25 + k / 2), C(25, 25, 19.75 - k / 2)] }));
  notes.push(`Lantern ${h + 2 * t} mm high, ${Math.round(2 * Ao)} mm across the flats. Tabs and slots fit ${t} mm wood (kerf ${k} mm).`);
  notes.push('Use a battery tea light (about 38 mm). A sheet of tracing paper behind each panel softens the light.');
  steps.push('Engrave, then cut all pieces.', 'Glue each patterned panel behind a window frame (engraved faces outwards).',
    'Push the bottom tabs of the six frames into the slots of the bottom hexagon, then put the top on.', 'Glue the tea light ring in the middle of the bottom, and tie a ribbon through the two small holes in the top to hang it.');
  return { parts, notes, steps, sizeText: `Hexagon lantern <b>${Math.round(2 * Rc)} × ${h + 2 * t} mm</b>, ${t} mm wood` };
}

// ================= TREE STAND WITH MOON AND GIFT =================
async function treestand(o, ctx) {
  const { t, kerf: k } = o, Hh = clamp(o.size, 110, 380), Wt = Math.round(Hh * 0.7), parts = [], notes = [], steps = [];
  const trunkW = Wt * 0.16, trunkH = Hh * 0.07, tabW = Math.round(trunkW * 0.9), tabD = 2 * t;
  const tree = treeOutline(Hh, Wt, 5, trunkW, trunkH).map(([x, y]) => [x + Wt / 2, y]);
  const R1 = Wt * 0.3, c1 = [Wt * 0.66, Hh * 0.52], R2 = R1 * 0.78, c2 = [c1[0] + R1 * 0.3, c1[1]];
  const hang = [c2[0], c2[1] - R2 - 3.4];
  const Rs = Math.max(8, Wt * 0.11);
  const cv = Canvas.fit(-6, -Rs * 2.2, Wt + R1 * 0.4 + 6, Hh + tabD + 4, 12);
  let wood = cv.or(cv.m([P(tree), C(...c1, R1), C(...hang, 4.6), P(starPts(5, Rs, Rs * 0.45, Wt / 2, -Rs * 0.55)), R(Wt / 2 - trunkW / 2, Hh - 2, Wt / 2 + trunkW / 2, Hh)]));
  wood = cv.sub(wood, cv.m([C(...c2, R2), C(...hang, 1.4)]));
  // tab under the trunk
  wood = cv.or(wood, cv.m([R(Wt / 2 - tabW / 2, Hh - 1, Wt / 2 + tabW / 2, Hh + tabD)]));
  // star cut-outs scattered in the tree, clear of the opening and the edges
  const rs = clamp(Hh * 0.03, 3.5, 9), stars = [];
  const okAt = (x, y) => {
    for (let j = 0; j < 12; j++) { const a = j * Math.PI / 6; if (!pointIn(tree, x + Math.cos(a) * (rs + 3), y + Math.sin(a) * (rs + 3))) return false; }
    if (Math.hypot(x - c2[0], y - c2[1]) < R2 + rs + 3.5 || Math.hypot(x - c1[0], y - c1[1]) < R1 + rs + 1) return false;
    if (y < Rs * 0.6 + rs + 4 || y > Hh - trunkH - rs - 2) return false;
    return stars.every(([u, v]) => Math.hypot(u - x, v - y) > 2 * rs + 4 + rs * 1.2);
  };
  for (let y = Hh * 0.1; y < Hh; y += rs * 1.6) for (let x = 0; x < Wt; x += rs * 1.5) {
    const jx = x + ((Math.floor(y / rs) * 7) % 5) * rs * 0.3;
    if (okAt(jx, y)) stars.push([jx, y]);
  }
  wood = cv.sub(wood, cv.m(stars.map(([x, y], i) => P(starPts(5, rs, rs * 0.42, x, y, -Math.PI / 2 + i * 0.3)))));
  const piece = part('tree', 'Tree with the moon', Wt, Hh + tabD, { main: true, res: 12 });
  piece.cut.push(tracePiece(cv, wood, [Wt / 2, Hh * 0.8]));
  parts.push(piece);
  // the gift ornament that hangs in the moon
  const gH = R2 * 1.3, gW = gH * 100 / 120, gk = gH / 120;
  const gcv = Canvas.fit(-2, -2, gW + 2, gH + 2, 16);
  let gw = gcv.m([...moveD(giftOutline(), 0, 0, gk), C(50 * gk, 10 * gk, Math.max(8 * gk, 3.9))]);
  const holes = [C(50 * gk, 10 * gk, Math.max(1.3, 3.2 * gk))];
  // lace quarters in the box with a ribbon cross left solid
  const bx = [10, 44, 90, 118].map(v => v * gk), rib = Math.max(2.6, 9 * gk), qs = [];
  for (const [x0, x1] of [[bx[0], 50 * gk - rib / 2], [50 * gk + rib / 2, bx[2]]]) for (const [y0, y1] of [[bx[1], 81 * gk - rib / 2], [81 * gk + rib / 2, bx[3]]]) {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, r = Math.min(x1 - x0, y1 - y0) / 2 - 2.2;
    if (r > 2.5) qs.push(...flake(cx, cy, r, 0.24));
  }
  const name = lines(o.name)[0];
  let label = null;
  if (name) { label = roundRectD(50 * gk - 26 * gk, 70 * gk, 50 * gk + 26 * gk, 92 * gk, 3 * gk); gw = gcv.or(gw, gcv.m([label])); }
  gw = gcv.sub(gw, gcv.sub(gcv.m([...qs, ...holes]), label ? gcv.dil(gcv.m([label]), 2.2) : new Uint8Array(gcv.W * gcv.H)));
  const gift = part('gift', 'Gift ornament (hangs in the moon)', gW, gH, { res: 16 });
  gift.cut.push(tracePiece(gcv, gw, [50 * gk, 100 * gk]));
  gift.hang = [50 * gk, 10 * gk];
  if (name) { const tx = await txt(ctx, name, o.font); if (tx) gift.eng.push(...fitArt(tx.d, { x0: 26 * gk, y0: 72.5 * gk, x1: 74 * gk, y1: 89.5 * gk })); }
  parts.push(gift);
  // oval bases (2 layers, the tab goes through both)
  for (const [i, sc] of [[1, 1], [2, 0.8]]) {
    const bw = Math.round(Wt * 0.82 * sc), bh = Math.round(Math.max(36, Wt * 0.36) * sc);
    const p = part(`base-${i}`, i === 1 ? 'Base, bottom layer' : 'Base, top layer', bw, bh);
    p.cut.push(E(bw / 2, bh / 2, bw / 2 + k / 2, bh / 2 + k / 2), slotD(bw / 2, bh * 0.42, t + k, tabW + 0.4 + k, 0, k));
    p.slots = { count: 1, w: t, len: tabW + 0.4 };
    if (i === 2) { const tx = await txt(ctx, o.words, o.font); if (tx) p.eng.push(...fitArt(tx.d, { x0: bw * 0.18, y0: bh * 0.42 + t / 2 + 3, x1: bw * 0.82, y1: bh - 4 })); }
    parts.push(p);
  }
  notes.push(`The tree is ${Hh} mm high. The tab is ${tabD} mm deep and goes through both base layers; slots are ${(t + k).toFixed(1)} mm once cut.`);
  steps.push('Engrave, then cut.', 'Glue the two base layers together with the slots lined up.', 'Push the tree tab into the slot (glue from below if loose).',
    'Hang the gift ornament from the small hole at the top of the moon with a thread.');
  return { parts, notes, steps, sizeText: `Tree stand <b>${Wt} × ${Hh} mm</b> with a ${Math.round(gH)} mm gift` };
}

// ================= HEART BOX =================
function heartPattern(kind, reg, pts, cx, cy, s, medal) {
  const out = [], inReg = (x, y, rr) => { for (let j = 0; j < 8; j++) { const a = j * Math.PI / 4; if (!pointIn(reg, x + Math.cos(a) * rr, y + Math.sin(a) * rr)) return false; } return pointIn(reg, x, y); };
  const free = (x, y, rr) => !medal || Math.hypot(x - medal[0], y - medal[1]) > medal[2] + rr + 2.4;
  if (kind === 'lace') {
    const step = s * 0.11;
    for (let ringN = 0; ringN < 12; ringN++) {
      let rp; try { rp = offsetPts(reg, -(step * 0.55 + ringN * step)); } catch { break; }
      if (!rp?.length || Math.abs(polyArea(rp)) < 30) break;
      let L = 0; const seg = []; for (let i = 0; i < rp.length; i++) { const q = rp[(i + 1) % rp.length]; const l = Math.hypot(q[0] - rp[i][0], q[1] - rp[i][1]); seg.push(l); L += l; }
      const hole = step * 0.36, pitch = ringN % 2 ? step * 0.95 : step * 1.25, n = Math.floor(L / pitch);
      if (n < 6) break;
      let acc = 0, i = 0;
      for (let j = 0; j < n; j++) {
        const want = j * L / n; while (i < rp.length - 1 && acc + seg[i] < want) acc += seg[i++];
        const f = (want - acc) / (seg[i] || 1), a = rp[i], b = rp[(i + 1) % rp.length], x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f;
        const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        if (!free(x, y, hole * 1.4)) continue;
        out.push(ringN % 2 ? C(x, y, hole * 0.8) : P(ellPts(x, y, hole * 0.55, hole * 1.35, ang)));
      }
    }
    return out;
  }
  const r0 = kind === 'hearts' ? s * 0.06 : s * 0.075, dx = r0 * 2 + (kind === 'hearts' ? 4 : 4.6), dy = dx * 0.87;
  const b = bboxOf([ptsToD(reg)]);
  for (let y = b.y0, row = 0; y < b.y1; y += dy, row++) for (let x = b.x0 + (row % 2 ? dx / 2 : 0); x < b.x1; x += dx) {
    const big = (row + Math.round(x / dx)) % 2 === 0, rr = big ? r0 : r0 * 0.65;
    if (!inReg(x, y, rr + 0.5) || !free(x, y, rr)) continue;
    out.push(...(kind === 'hearts' ? smallHeart(x, y, rr * 2.1) : big ? flake(x, y, rr, 0.24) : laceFlake(x, y, rr)));
  }
  void pts; void cx; void cy;
  return out;
}
async function heartbox(o, ctx) {
  const { t, kerf: k } = o, Wd = clamp(o.size, 70, 300), Hb = Math.round(clamp(Wd * 0.42, 30, 120)), clearance = 0.3, lipW = clamp(Wd * 0.05, 5, 10);
  const pts = flexShape('heart', Wd);
  const fb = flexBox({ pts, H: Hb, t, kerf: k, clearance, lid: true, pitch: 2 });
  const bb = q => { let x0 = Infinity, y0 = Infinity; for (const [x, y] of q) { if (x < x0) x0 = x; if (y < y0) y0 = y; } return [x0, y0]; };
  const lidRaw = offsetPts(pts, t + clearance + k / 2), lipRaw = offsetPts(pts, -clearance + k / 2);
  const [lx, ly] = bb(lidRaw), [px, py] = bb(lipRaw);
  const lid = fb.parts.find(p => p.name === 'lid'), lip = fb.parts.find(p => p.name === 'lid-lip');
  // the lip becomes a ring so the pattern stays open to the inside
  const lipHole = offsetPts(pts, -clearance - lipW - k / 2);
  lip.cut.push(ptsToD(lipHole.map(([x, y]) => [x - px, y - py])));
  const reg = offsetPts(pts, -clearance - lipW - 1.2).map(([x, y]) => [x - lx, y - ly]);
  const rb = bboxOf([ptsToD(reg)]), cx = (rb.x0 + rb.x1) / 2, cy = rb.y0 + (rb.y1 - rb.y0) * 0.42;
  const who = lines(o.name)[0] || lines(o.words).join(' ');
  const tx = await txt(ctx, who, o.font);
  const medal = tx ? [cx, cy, Wd * 0.2] : null;
  const holes = heartPattern(XMAS2_PATTERNS.heartbox[o.pattern] ? o.pattern : 'lace', reg, pts, cx, cy, Wd, medal);
  const hl = holesIn([ptsToD(reg)], holes);
  if (hl) lid.cut.push(hl);
  lid.res = 12;
  if (medal) {
    lid.eng.push(ring(cx, cy, medal[2], 0.8));
    lid.eng.push(...fitArt(tx.d, { x0: cx - medal[2] * 0.8, y0: cy - medal[2] * 0.42, x1: cx + medal[2] * 0.8, y1: cy + medal[2] * 0.42 }));
  }
  lid.label = 'Lid (patterned)'; lid.main = true;
  delete lid.artRect; delete fb.parts.find(p => p.name === 'bottom').artRect;
  const parts = [lid, ...fb.parts.filter(p => p !== lid)];
  const notes = [...fb.notes, 'The lid lip is a ring, so the lid pattern stays open: a tea light below or a coloured paper inside shows through.'];
  const steps = fb.steps.map(s => s.replace('Engrave the lid first', 'Engrave the name on the lid first'));
  return { parts, notes, steps, sizeText: `Heart box <b>${fb.outer[0]} × ${fb.outer[1]} × ${fb.outer[2]} mm</b>, ${t} mm wood` };
}

// ================= FLAT ORNAMENTS (Pinterest ideas, our own drawings) =================
const HOLE = 2;
function loop(cx, y) { return { add: [C(cx, y, 5)], hole: C(cx, y, HOLE), hang: [cx, y] }; }

async function nameflake(o, ctx) {
  const D = clamp(o.size, 60, 300), Rr = D / 2, cx = Rr, cy = Rr + 8, name = lines(o.name)[0] || 'Noel';
  const tx = await txt(ctx, name, o.font);
  // the name sits as far out as the 60 degree gap between arms lets it grow: height h at its inner end x0 must fit x0*tan30
  const tip = Rr * 0.13, t30 = Math.tan(Math.PI / 6), asp = tx ? tx.b.w / Math.max(1, tx.b.h) : 3;
  const hN = ((Rr - tip) * t30 - 1.2) / (1 + t30 * asp), x0 = Math.max(Rr * 0.22, Rr - tip - asp * hN), Lmax = Rr - x0 - tip;
  const cv = Canvas.fit(-2, -2, D + 2, D + 12, 16);
  const arm = [];
  // spine, hub and tip
  arm.push(R(0, -1.3, Rr - tip * 0.6, 1.3), P([[Rr - tip * 1.2, 0], [Rr - tip * 0.55, -tip * 0.45], [Rr, 0], [Rr - tip * 0.55, tip * 0.45]]));
  if (tx) {
    const hmax = x0 * Math.tan(Math.PI / 6) - 1.2, kk = Math.min(Lmax / tx.b.w, hmax / tx.b.h);
    const g = moveD(tx.d, x0 - tx.b.x0 * kk, -tx.b.y1 * kk + 0.7, kk);
    arm.push(...g, ...xf(g, [1, 0, 0, -1, 0, 0]));
  }
  const all = [P(starPts(6, x0 + 0.4, (x0 + 0.4) * 0.9, cx, cy, 0))];
  for (let j = 0; j < 6; j++) { const a = -Math.PI / 2 + j * Math.PI / 3; all.push(...xf(arm, [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), cx, cy])); }
  const lp = loop(cx, cy - Rr - 2.5);
  let wood = cv.m([...all, ...lp.add, R(cx - 2, cy - Rr - 2.5, cx + 2, cy - Rr + 3)]);
  wood = cv.sub(wood, cv.m([lp.hole]));
  const p = part('nameflake', `Name snowflake: ${name}`, D, D + 8, { main: true, hang: lp.hang, res: 16 });
  p.cut.push(tracePiece(cv, wood, [cx, cy]));
  p.eng.push(ring(cx, cy, x0 * 0.78, 0.6), ...flake(cx, cy, x0 * 0.62, 0.14));
  return { parts: [p], notes: ['The name is written along each arm and mirrored, so it reads six times.'], steps: ['Cut, sand lightly, add a ribbon through the loop.'], sizeText: `Name snowflake <b>${D} mm</b>` };
}

async function layerflake(o, ctx) {
  const D = clamp(o.size, 60, 300), Rr = D / 2, cx = Rr, cy = Rr + 7, names = lines(o.name).length ? lines(o.name) : ['Saleem'];
  const parts = [];
  for (const [ni, name] of names.entries()) {
    const cv = Canvas.fit(-2, -2, D + 2, D + 12, 14);
    const lp = loop(cx, cy - Rr - 2);
    let wood = cv.m([...flake(cx, cy, Rr, 0.15), C(cx, cy, Rr * 0.5), ...lp.add]);
    // little flakes cut in the arms between the plate and the tips
    const small = []; for (let j = 0; j < 6; j++) { const a = -Math.PI / 2 + j * Math.PI / 3 + Math.PI / 6; small.push(...laceFlake(cx + Math.cos(a) * Rr * 0.4, cy + Math.sin(a) * Rr * 0.4, Rr * 0.07)); }
    wood = cv.sub(wood, cv.m([lp.hole]));
    const back = part(`flake-${ni + 1}`, `Snowflake (back layer)${names.length > 1 ? ': ' + name : ''}`, D, D + 7, { hang: lp.hang, res: 14, ...(ni === 0 ? { main: true } : {}) });
    back.cut.push(tracePiece(cv, wood, [cx, cy]));
    back.eng.push(...small);
    parts.push(back);
    // front plate: a scalloped disc with the name
    const pr = Rr * 0.47, cv2 = Canvas.fit(-1, -1, 2 * pr + 1, 2 * pr + 1, 16), sc = [];
    for (let j = 0; j < 12; j++) { const a = j * Math.PI / 6; sc.push(C(pr + Math.cos(a) * pr * 0.86, pr + Math.sin(a) * pr * 0.86, pr * 0.16)); }
    const plate = part(`plate-${ni + 1}`, `Name plate (front layer): ${name}`, 2 * pr, 2 * pr, { res: 16 });
    plate.cut.push(tracePiece(cv2, cv2.m([C(pr, pr, pr * 0.88), ...sc]), [pr, pr]));
    plate.eng.push(ring(pr, pr, pr * 0.78, 0.7));
    const tx = await txt(ctx, name, o.font);
    if (tx) plate.eng.push(...fitArt(tx.d, { x0: pr * 0.35, y0: pr * 0.6, x1: pr * 1.65, y1: pr * 1.4 }));
    parts.push(plate);
  }
  return { parts, notes: ['Two layers: glue the name plate in the middle of the snowflake. Paint the plate a different colour for contrast.'], steps: ['Engrave, then cut.', 'Glue the plate on the snowflake, centred.', 'Add a ribbon through the loop.'], sizeText: `Layered snowflake <b>${D} mm</b>, 2 layers` };
}

async function familytree(o, ctx) {
  const W = clamp(o.size, 70, 300), Ho = W * 1.12, cx = W / 2, top = W * 0.3, cy = top + Ho / 2;
  const names = lines(o.name).length ? lines(o.name).slice(0, 9) : ['Saleem', 'Mom', 'Dad', 'Friend'];
  const cv = Canvas.fit(-3, -3, W + 3, top + Ho + 3, 12);
  const rx = W / 2 - W * 0.04, ry = Ho / 2 - W * 0.04, sc = [];
  const ns = 22; for (let j = 0; j < ns; j++) { const a = 2 * Math.PI * j / ns; sc.push(C(cx + Math.cos(a) * rx * 0.97, cy + Math.sin(a) * ry * 0.97, W * 0.045)); }
  const bk = W * 0.5 / 100, bowY = top - 50 * bk;
  const bowArt = moveD(art('bow'), cx - 50 * bk, bowY, bk);
  const ly = Math.max(6, bowY + 12 * bk), lp = loop(cx, ly);
  let wood = cv.or(cv.m([E(cx, cy, rx, ry), ...sc, ...lp.add, R(cx - 3, ly, cx + 3, top + 4)]), cv.dil(cv.m(bowArt), clamp(1.4 - W / 150, 0, 0.9)));
  wood = cv.sub(wood, cv.m([lp.hole]));
  const p = part('familytree', 'Family tree ornament', W, top + Ho, { main: true, hang: lp.hang, res: 12 });
  p.cut.push(tracePiece(cv, wood, [cx, cy]));
  // engraving: border, tree with baubles left in wood, names in the baubles, family words on a banner
  const tH = Ho * 0.56, tW = W * 0.6, ty = cy - Ho * 0.36;
  const tree = treeOutline(tH, tW, 4, tW * 0.14, tH * 0.08).map(([x, y]) => [x + cx, y + ty]);
  const n = names.length, rows = n <= 3 ? [n] : n <= 4 ? [1, 3] : n <= 5 ? [2, 3] : n <= 6 ? [1, 2, 3] : n <= 7 ? [1, 3, 3] : n <= 8 ? [2, 3, 3] : [2, 3, 4];
  // baubles stacked like a pyramid inside the tree, never touching each other
  const nr = rows.length, tb = ty + tH * 0.9, gap = 2.3;
  let br = W * 0.085, baubles = [];
  for (let it = 0; it < 60; it++, br *= 0.97) {
    baubles = []; let ok = true;
    const yb = tb - br * 1.15;
    rows.forEach((cnt, ri) => {
      const y = yb - (nr - 1 - ri) * gap * br, half = tW / 2 * (y - ty) / (tb - ty);
      if (cnt * gap * br > 2 * half * 1.08 || y - br < ty + tH * 0.2) ok = false;
      const span = (cnt - 1) * gap * br;
      for (let j = 0; j < cnt; j++) baubles.push([cx - span / 2 + (cnt > 1 ? span * j / (cnt - 1) : 0), y]);
    });
    if (ok) break;
  }
  const ecv = Canvas.fit(-3, -3, W + 3, top + Ho + 3, 12);
  let em = ecv.sub(ecv.m([P(tree), P(starPts(5, W * 0.06, W * 0.026, cx, ty))]), ecv.m(baubles.map(([x, y]) => C(x, y, br + 0.9))));
  em = ecv.or(em, ecv.m(baubles.map(([x, y]) => ring(x, y, br, 0.6))), ecv.m([E(cx, cy, rx - W * 0.03, ry - W * 0.03) + Prev(ellPts(cx, cy, rx - W * 0.03 - 0.8, ry - W * 0.03 - 0.8, 0, 64))]));
  const by0 = ty + tH + W * 0.03, by1 = cy + ry * 0.82;
  const banner = [P([[cx - W * 0.4, by0], [cx + W * 0.4, by0], [cx + W * 0.34, (by0 + by1) / 2], [cx + W * 0.4, by1], [cx - W * 0.4, by1], [cx - W * 0.34, (by0 + by1) / 2]])];
  em = ecv.or(em, ecv.sub(ecv.m(banner), ecv.m([R(cx - W * 0.3, by0 + 1.2, cx + W * 0.3, by1 - 1.2)])));
  p.eng.push(ecv.trace(em));
  for (const [j, nm] of names.entries()) { const tx = await txt(ctx, nm, o.font); if (tx) { const [x, y] = baubles[j]; p.eng.push(...fitArt(tx.d, { x0: x - br * 0.82, y0: y - br * 0.5, x1: x + br * 0.82, y1: y + br * 0.5 })); } }
  const tw = await txt(ctx, o.words, o.font);
  if (tw) p.eng.push(...fitArt(tw.d, { x0: cx - W * 0.29, y0: by0 + 2, x1: cx + W * 0.29, y1: by1 - 2 }));
  return { parts: [p], notes: [`${n} names on the baubles, one per line in the name box (up to 9).`], steps: ['Engrave, then cut.', 'Add a ribbon through the loop in the bow.'], sizeText: `Family tree ornament <b>${Math.round(W)} × ${Math.round(top + Ho)} mm</b>` };
}

const MINI_SETS = { all: ['gingerbread', 'tree', 'angel', 'reindeer', 'star', 'bell', 'snowflake', 'gift'], trees: ['tree', 'star', 'snowflake', 'pine'], figures: ['gingerbread', 'angel', 'reindeer', 'bell'] };
async function minis(o) {
  const D = clamp(o.size, 40, 150), Rr = D / 2, rim = Math.max(2.6, D * 0.07), keys = MINI_SETS[o.pattern] || MINI_SETS.all, parts = [];
  for (const [i, key] of keys.entries()) {
    const cx = Rr, cy = Rr + 5, cv = Canvas.fit(-3, -3, D + 3, D + 8, 16), ri = Rr - rim;
    const icon = fitArt(art(key), { x0: cx - ri * 0.72, y0: cy - ri * 0.72, x1: cx + ri * 0.72, y1: cy + ri * 0.78 });
    const ib = bboxOf(icon), lp = loop(cx, cy - Rr - 1.5);
    let wood = cv.m([ring(cx, cy, Rr, rim), ...icon, R(cx - 1.6, cy - ri - 0.5, cx + 1.6, ib.y0 + 2.5), R(cx - 1.6, ib.y1 - 2.5, cx + 1.6, cy + ri + 0.5), ...lp.add]);
    wood = cv.sub(wood, cv.m([lp.hole]));
    const p = part(`mini-${i + 1}`, `Mini ornament: ${(MOTIFS[key] || XMAS_MOTIFS[key]).label}`, D, D + 5, { hang: lp.hang, res: 16, ...(i === 0 ? { main: true } : {}) });
    p.cut.push(tracePiece(cv, wood, [cx, cy + Rr - rim / 2]));
    parts.push(p);
  }
  return { parts, notes: ['Each little icon hangs in its own ring. Paint them in bright colours.'], steps: ['Cut all the minis.', 'Sand lightly and thread a ribbon through each loop.'], sizeText: `${parts.length} mini ornaments, each <b>${D} mm</b>` };
}

async function reindeer(o, ctx) {
  const W = clamp(o.size, 60, 300), k = W / 100, name = lines(o.name)[0] || '';
  const f = reindeerFace(), cv = Canvas.fit(-4, -8, W + 4, W * 1.08, 14);
  const wood0 = moveD(f.wood, 0, 0, k), by0 = 78 * k, by1 = 96 * k;
  const banner = P([[-2 * k, by0], [102 * k, by0], [96 * k, (by0 + by1) / 2], [102 * k, by1], [-2 * k, by1], [4 * k, (by0 + by1) / 2]]);
  const cap = roundRectD(42 * k, 14 * k, 58 * k, 24 * k, 1.5 * k), lp = loop(50 * k, 10 * k);
  let wood = cv.m([...wood0, ...(name ? [banner] : []), cap, ...lp.add]);
  wood = cv.sub(wood, cv.m([lp.hole]));
  const p = part('reindeer', `Reindeer bauble${name ? ': ' + name : ''}`, W, W, { main: true, hang: lp.hang, res: 14 });
  p.cut.push(tracePiece(cv, wood, [50 * k, 58 * k]));
  // face engraving; with a banner, the mouth moves up out of its way
  // the face (eyes, nose, mouth, cheeks) moves up a little when the banner is there; the ears stay
  p.eng.push(...moveD(f.eng, 0, (name ? -6 : 0) * k, k), ...moveD(f.ears, 0, 0, k));
  if (name) {
    p.eng.push(R(4 * k, by0 + 1.4, 96 * k, by0 + 2.1), R(4 * k, by1 - 2.1, 96 * k, by1 - 1.4));
    const tx = await txt(ctx, name, o.font); if (tx) p.eng.push(...fitArt(tx.d, { x0: 14 * k, y0: by0 + 3, x1: 86 * k, y1: by1 - 3 }));
  }
  return { parts: [p], notes: [], steps: ['Engrave, then cut.', 'Paint the nose red (optional) and add a ribbon through the loop.'], sizeText: `Reindeer bauble <b>${Math.round(W)} mm</b>` };
}

async function wreath(o, ctx) {
  const W = clamp(o.size, 60, 300), Rr = W / 2, cx = Rr, cy = Rr + 6, Ri = Rr * 0.66, name = lines(o.name)[0] || '';
  const spiky = (r, amp, n, ph = 0) => Array.from({ length: n * 4 }, (_, i) => { const a = 2 * Math.PI * i / (n * 4) + ph, q = [0, 0.6, 1, 0.6][i % 4]; return [cx + Math.cos(a) * (r - amp + amp * q), cy + Math.sin(a) * (r - amp + amp * q)]; });
  const cv = Canvas.fit(-2, -2, W + 2, W + 10, 14), lp = loop(cx, cy - Rr - 2);
  let wood = cv.sub(cv.m([P(spiky(Rr, Rr * 0.07, 30)), ...lp.add]), cv.m([P(spiky(Ri, Ri * 0.08, 24, 0.07)), lp.hole]));
  // the fox sits on a ribbon across the lower ring
  const by0 = cy + Ri * 0.42, by1 = by0 + Math.max(9, W * 0.13);
  const ribbon = P([[cx - Ri - Rr * 0.12, by0], [cx + Ri + Rr * 0.12, by0], [cx + Ri + Rr * 0.04, (by0 + by1) / 2], [cx + Ri + Rr * 0.12, by1], [cx - Ri - Rr * 0.12, by1], [cx - Ri - Rr * 0.04, (by0 + by1) / 2]]);
  const fs = Ri * 1.05 / 100, fx0 = cx - 50 * fs, fy0 = by0 - 97 * fs;
  wood = cv.or(wood, cv.m([ribbon, ...moveD(fox(), fx0, fy0, fs)]));
  // the bit of the opening under the ribbon stays wood, so no thin slits are left there
  wood = cv.or(wood, cv.and(cv.m([P(spiky(Ri + 0.5, Ri * 0.08, 24, 0.07))]), cv.m([R(cx - Ri - 2, by1 - 0.5, cx + Ri + 2, cy + Ri + 2)])));
  const p = part('wreath', `Wreath with a fox${name ? ': ' + name : ''}`, W, W + 8, { main: true, hang: lp.hang, res: 14 });
  p.cut.push(tracePiece(cv, wood, [cx, cy + Rr * 0.83]));
  // engraving: needles and berries on the ring, fox details, ribbon lines and the name
  const eng = [];
  for (let j = 0; j < 36; j++) {
    const a = 2 * Math.PI * j / 36, rm = (Rr + Ri) / 2, x = cx + Math.cos(a) * rm, y = cy + Math.sin(a) * rm;
    if (y > by0 - 2 && y < by1 + 2) continue;
    const tg = a + Math.PI / 2, l = (Rr - Ri) * 0.3;
    for (const sg of [-1, 1]) eng.push(...stroke([[x, y], [x + Math.cos(tg + sg * 0.6) * l, y + Math.sin(tg + sg * 0.6) * l]], 0.8));
    if (j % 4 === 1) eng.push(C(x + Math.cos(a) * l * 0.6, y + Math.sin(a) * l * 0.6, Math.max(1, (Rr - Ri) * 0.08)));
  }
  eng.push(...moveD(foxEng(), fx0, fy0, fs));
  eng.push(R(cx - Ri, by0 + 1.2, cx + Ri, by0 + 1.9), R(cx - Ri, by1 - 1.9, cx + Ri, by1 - 1.2));
  p.eng.push(...eng);
  if (name) { const tx = await txt(ctx, name, o.font); if (tx) p.eng.push(...fitArt(tx.d, { x0: cx - Ri * 0.85, y0: by0 + 2.6, x1: cx + Ri * 0.85, y1: by1 - 2.6 })); }
  return { parts: [p], notes: [], steps: ['Engrave, then cut.', 'Add a ribbon through the loop.'], sizeText: `Wreath ornament <b>${Math.round(W)} mm</b>` };
}

// ---------------- main entry ----------------
const BUILD = { cabin, lantern, treestand, heartbox, nameflake, layerflake, familytree, minis, reindeer, wreath };
export async function xmas2Parts(opts = {}, ctx = {}) {
  const kind = XMAS2_KINDS[opts.kind] ? opts.kind : 'cabin', def = XMAS2_DEFAULTS[kind];
  const o = { words: 'Merry Christmas', name: '', font: 'lobster', t: 3, kerf: 0.1, ...opts, kind };
  o.size = clamp(+o.size || def.size, def.min, def.max);
  o.t = clamp(+o.t || 3, 1, 10); o.kerf = clamp(+o.kerf || 0, 0, 0.5);
  if (!XMAS2_PATTERNS[kind][o.pattern]) o.pattern = def.pattern;
  const res = await BUILD[kind](o, ctx);
  for (const p of res.parts) { p.cut = p.cut.filter(Boolean); p.eng = (p.eng || []).filter(Boolean); }
  if (!res.parts.some(p => p.main)) res.parts[0].main = true;
  res.title = XMAS2_KINDS[kind].split(' (')[0];
  return res;
}
