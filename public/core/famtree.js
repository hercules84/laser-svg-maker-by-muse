// Family tree panel: a round (or heart or square) panel in two layers. The front layer is a ring with a tree
// drawn here in code (trunk, roots, branches and a leafy canopy, cut as a lattice that stays one piece); the
// back layer is a plain plate that shows through. Hearts carry the family's names (1 to 20, one per line),
// either as separate raised hearts or engraved on the front. A raised word ("Family", or any typed word in any
// script) sits across the trunk, and two feet slot across the bottom edge so the panel stands up.
// Our own drawing, ideas only: nothing is traced from pictures.
// famtreeParts() returns raw project parts for finishProject() in core/projects.js.
import { moveD } from './geom.js';
import { bboxOf, FONTS } from './text.js';
import { erode, dilate, close, andNot, and, open, not, edt, components, removeSmall, drawDisc, fillHoles } from './mask.js';
import { compose } from './xtrees.js';

export const FAMTREE_SHAPES = { round: 'Round', heart: 'Heart', square: 'Square with round corners' };
export const FAMTREE_STYLES = { leafy: 'Leafy tree', hearts: 'Tree with little heart leaves', swirl: 'Swirly branches', bare: 'Branches with few leaves' };
export const FAMTREE_NAMEHOW = { raised: 'Raised hearts, one piece each (glue on)', engrave: 'Engraved on hearts in the front' };
export const FAMTREE_STANDS = { feet: 'Two feet slot across the bottom (stands up)', hang: 'Hanging hole at the top', none: 'No stand or hole' };

// ---------------------------------------------------------------- drawing helpers (mm, y down)
const TAU = Math.PI * 2;
const f = v => +v.toFixed(2);
const f1 = v => Math.round(v * 10) / 10;
const poly = pts => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
const rectD = (x0, y0, x1, y1) => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
const circPts = (cx, cy, r, n = 32) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(TAU * i / n), cy + r * Math.sin(TAU * i / n)]);
const disc = (cx, cy, r, n = 20) => poly(circPts(cx, cy, r, n));
function heartPts(cx, top, w, n = 72) {
  const k = w / 32, pts = [];
  for (let i = 0; i < n; i++) { const t = TAU * i / n; pts.push([cx + k * 16 * Math.sin(t) ** 3, top + k * (11.8 - (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)))]); }
  return pts; // about w wide and 0.9 w tall, top at `top`
}
// a heart centred on (cx, cy), w wide
function heartAt(cx, cy, w) { const p = heartPts(0, 0, w), b = box(p); return p.map(([x, y]) => [cx + x - (b.x0 + b.x1) / 2, cy + y - (b.y0 + b.y1) / 2]); }
function roundRectPts(x0, y0, x1, y1, r, n = 10) {
  const c = [[x1 - r, y0 + r, -Math.PI / 2], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, Math.PI / 2], [x0 + r, y0 + r, Math.PI]], out = [];
  for (const [cx, cy, a0] of c) for (let i = 0; i <= n; i++) { const a = a0 + Math.PI / 2 * i / n; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return out;
}
const box = pts => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 }; };
function bez(p0, p1, p2, p3, n = 16) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
  }
  return out;
}
// a line of width w0 -> w1 along points, as quads with round joints
function stroke(pts, w0, w1 = w0) {
  const ds = [], n = pts.length;
  let L = 0; const acc = [0];
  for (let i = 1; i < n; i++) { L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); acc.push(L); }
  const wAt = i => w0 + (w1 - w0) * (L ? acc[i] / L : 0);
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    const l = Math.hypot(x1 - x0, y1 - y0) || 1e-6, nx = -(y1 - y0) / l, ny = (x1 - x0) / l, a = wAt(i) / 2, b = wAt(i + 1) / 2;
    ds.push(poly([[x0 + nx * a, y0 + ny * a], [x1 + nx * b, y1 + ny * b], [x1 - nx * b, y1 - ny * b], [x0 - nx * a, y0 - ny * a]]));
    ds.push(disc(x0, y0, a, 12));
  }
  ds.push(disc(pts[n - 1][0], pts[n - 1][1], wAt(n - 1) / 2, 12));
  return ds;
}
// a pointed leaf from base, length len, at angle a
function leafD(base, a, len, wid) {
  const n = 10, L = [], R = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, w = Math.max(wid / 2 * Math.sin(Math.PI * Math.pow(t, 0.8)), t < 0.35 ? 1.35 * (1 - t / 0.35) + 0.2 : 0), x = base[0] + Math.cos(a) * len * t, y = base[1] + Math.sin(a) * len * t;
    L.push([x - Math.sin(a) * w, y + Math.cos(a) * w]); R.push([x + Math.sin(a) * w, y - Math.cos(a) * w]);
  }
  return poly([...L, ...R.reverse().slice(1, -1)]);
}
// a little heart leaf pointing along angle a (its tip at the base point)
function heartLeafD(base, a, len) {
  const p = heartPts(0, 0, len * 1.05, 40), b = box(p);
  // heart points down (+y): tip at (0, b.y1). Rotate so the tip sits on base and the heart opens along a.
  const rot = a + Math.PI / 2, c = Math.cos(rot), s = Math.sin(rot), gap = len * 0.18;
  const heart = poly(p.map(([x, y]) => { const X = x, Y = y - b.y1 - gap; return [base[0] + X * c - Y * s, base[1] + X * s + Y * c]; }));
  // a short stalk joins the heart's tip to the twig
  return [heart, ...stroke([base, [base[0] + Math.cos(a) * (gap + len * 0.3), base[1] + Math.sin(a) * (gap + len * 0.3)]], 2.5)];
}
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function inside(pts, x, y) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
function distToEdge(pts, x, y) {
  let m = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[j], [bx, by] = pts[i], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
    m = Math.min(m, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return m;
}
// lowest point of the outline straight below x (largest y where the outline crosses the vertical line)
function bottomAt(pts, x) {
  let y = -Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[j], [bx, by] = pts[i];
    if ((ax <= x) !== (bx <= x)) y = Math.max(y, ay + (x - ax) * (by - ay) / (bx - ax));
  }
  return y;
}

// Make the front one firm piece: shave 1.05 mm off every edge, and wherever that splits the wood (a loose bit, or
// a bit hanging on by a neck thinner than about 2 mm) add a bar 3.2 mm wide from the bit's thickest point to the
// nearest other wood. So no join ends up thinner than about 2 mm, and none hangs on a thin leaf tip.
function joinFirm(m, W, H, res) {
  m = removeSmall(m, W, H, 3 * res * res);
  // first necks under about 2.2 mm, then small bits (about 1.8 mm wide) that hang on thinner ones
  m = joinPass(m, W, H, res, 1.1 * res, 0.03 * res * res);
  m = joinPass(m, W, H, res, 0.9 * res, 0.3 * res * res);
  // last: a bit held on by less than about 0.7 mm (too thin to cut) goes; a loose bit, like the dot of a
  // letter, stays whole and gets a bar later
  const r = Math.max(1, 0.35 * res), core = erode(m, W, H, r), c = components(core, W, H), mc = components(m, W, H);
  const top = new Int32Array(mc.n + 1);
  for (let i = 0; i < W * H; i++) { const k = c.labels[i]; if (k) { const p = mc.labels[i]; if (!top[p] || c.areas[k] > c.areas[top[p]]) top[p] = k; } }
  const keep = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) { const k = c.labels[i]; keep[i] = k && top[mc.labels[i]] === k ? 1 : 0; }
  return and(m, dilate(keep, W, H, r + 1));
}
function joinPass(m, W, H, res, r, minCore) {
  const rb = 1.6 * res;
  let core = erode(m, W, H, r);
  const inner = edt(not(m), W, H);
  for (let round = 0; round < 200; round++) {
    const c = components(core, W, H);
    const big = []; for (let i = 1; i <= c.n; i++) if (c.areas[i] >= minCore) big.push(i);
    if (big.length <= 1) return m;
    let main = big[0]; for (const i of big) if (c.areas[i] > c.areas[main]) main = i;
    let l = 0; for (const i of big) if (i !== main && (!l || c.areas[i] < c.areas[l])) l = i;
    let at = -1, cd = -1; for (let i = 0; i < W * H; i++) if (c.labels[i] === l && inner[i] > cd) { cd = inner[i]; at = i; }
    const cx = at % W, cy = (at / W) | 0;
    let best = -1, bd = Infinity;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, k = c.labels[i];
      if (!k || k === l || c.areas[k] < minCore || (core[i - 1] && core[i + 1] && core[i - W] && core[i + W])) continue;
      const d = (x - cx) ** 2 + (y - cy) ** 2; if (d < bd) { bd = d; best = i; }
    }
    if (best < 0) return m;
    const bx = best % W, by = (best / W) | 0, L = Math.sqrt(bd) || 1, steps = Math.ceil(L / (rb * 0.4)) + 1;
    for (let k = 0; k <= steps + 1; k++) {
      const t = k / steps, x = cx + (bx - cx) * t, y = cy + (by - cy) * t;
      drawDisc(m, W, H, x, y, rb); drawDisc(core, W, H, x, y, rb - r + 0.5);
    }
  }
  return m;
}

// ---------------------------------------------------------------- text
const scriptOf = s => /[܀-ݏ]/.test(s) ? 'Syrc' : /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/.test(s) ? 'Arab' : 'Latn';
function fontFor(s, font) {
  const sc = scriptOf(s);
  if (FONTS[font] && FONTS[font].script === sc) return font;
  return sc === 'Syrc' ? 'syrE' : sc === 'Arab' ? (sc === 'Arab' && FONTS.naskh ? 'naskh' : 'amiri') : (FONTS[font] ? font : 'lobster');
}
async function shapeText(ctx, s, font, notes) {
  if (!s || !ctx.text) return null;
  try { const r = await ctx.text(s, fontFor(s, font)); return r?.d?.length ? { d: r.d, b: r.bbox || bboxOf(r.d) } : null; } catch (e) { notes.push('The words could not be shaped: ' + e.message); return null; }
}
// fit one line into a box, centred, keeping its shape
function fitInto(r, x0, y0, x1, y1) {
  const k = Math.min((x1 - x0) / r.b.w, (y1 - y0) / r.b.h);
  const oy = (y0 + y1) / 2 - (r.b.y0 + r.b.h / 2) * k;
  return { ds: moveD(r.d, (x0 + x1) / 2 - (r.b.x0 + r.b.w / 2) * k, oy, k), w: r.b.w * k, h: r.b.h * k, base: oy };
}
// trace layers, keeping the original coordinates
function traced(layers, opts) { const c = compose(layers, opts); return c.d ? moveD([c.d], -c.dx, -c.dy)[0] : ''; }

// ---------------------------------------------------------------- the tree (a list of strokes and leaves)
function drawTree({ S, cx, gy, forkY, topY, style, seed, keepIn }) {
  const R = rng(seed), wood = [], leaves = [], skel = [];
  const trunkW = S * 0.095;
  // trunk: a slight S curve from the ground to the fork
  const trunk = bez([cx, gy + S * 0.02], [cx - S * 0.025, gy - (gy - forkY) * 0.35], [cx + S * 0.025, gy - (gy - forkY) * 0.7], [cx, forkY], 18);
  wood.push(...stroke(trunk, trunkW, trunkW * 0.62));
  trunk.forEach(p => skel.push(p));
  // roots: spread along the ground, curling a little
  const roots = 3;
  for (const s of [-1, 1]) for (let i = 0; i < roots; i++) {
    const a = (0.25 + i * 0.32) * Math.PI / 2, len = S * (0.17 - i * 0.03);
    const p0 = [cx + s * trunkW * 0.25, gy - S * 0.01], p3 = [cx + s * (trunkW * 0.4 + len * Math.cos(a * 0.5)), gy + S * 0.01 + len * 0.18 * Math.sin(a)];
    wood.push(...stroke(bez(p0, [p0[0] + s * len * 0.3, p0[1] - S * 0.005], [p3[0] - s * len * 0.3, p3[1] - S * 0.02], p3, 12), trunkW * (0.42 - i * 0.08), Math.max(2.6, S * 0.012)));
  }
  // branches: grown from the fork, each splitting in two or three
  const maxDepth = style === 'bare' ? 5 : 4, swirl = style === 'swirl';
  const twigs = [];
  const grow = (p, ang, len, w, depth) => {
    const bend = (R() - 0.5) * 0.5 + (swirl ? (depth % 2 ? 0.45 : -0.45) : 0);
    const end = [p[0] + Math.cos(ang) * len, p[1] + Math.sin(ang) * len];
    const c1 = [p[0] + Math.cos(ang - bend) * len * 0.4, p[1] + Math.sin(ang - bend) * len * 0.4];
    const c2 = [end[0] - Math.cos(ang + bend) * len * 0.35, end[1] - Math.sin(ang + bend) * len * 0.35];
    let pts = bez(p, c1, c2, end, 10);
    // stop where it leaves the canopy (it meets the ring there, which joins it)
    const cut = pts.findIndex(q => !keepIn(q[0], q[1]));
    const out = cut >= 0;
    if (out) pts = pts.slice(0, Math.max(2, cut + 1));
    const w1 = Math.max(2.5, S * 0.0085, w * 0.68);
    wood.push(...stroke(pts, w, w1));
    pts.forEach(q => skel.push(q));
    if (depth >= 2) twigs.push({ pts, depth });
    if (out || depth >= maxDepth || len < S * 0.04) return;
    const kids = depth < 2 ? 3 : 2, spread = swirl ? 0.95 : 0.8;
    for (let k = 0; k < kids; k++) {
      const da = kids === 3 ? (k - 1) * spread * 0.85 : (k ? 1 : -1) * spread * 0.55;
      grow(pts[pts.length - 1], ang + da + (R() - 0.5) * 0.3, len * (0.7 + R() * 0.1), w1, depth + 1);
    }
  };
  const L0 = (forkY - topY) * 0.42;
  grow([cx, forkY], -Math.PI / 2 - 0.7, L0, trunkW * 0.55, 1);
  grow([cx, forkY], -Math.PI / 2, L0 * 1.05, trunkW * 0.55, 1);
  grow([cx, forkY], -Math.PI / 2 + 0.7, L0, trunkW * 0.55, 1);
  // swirl style: curls at the outer twig ends
  if (swirl) for (const t of twigs.filter(t => t.depth >= 3)) {
    const e = t.pts[t.pts.length - 1], b = t.pts[t.pts.length - 2], a = Math.atan2(e[1] - b[1], e[0] - b[0]), r = S * 0.022, dir = R() < 0.5 ? 1 : -1;
    const c = [e[0] + Math.cos(a + dir * Math.PI / 2) * r, e[1] + Math.sin(a + dir * Math.PI / 2) * r], sp = [];
    for (let i = 0; i <= 18; i++) { const tt = i / 18, ang = a - dir * Math.PI / 2 + dir * tt * 1.4 * TAU, rr = r * (1 - 0.75 * tt); sp.push([c[0] + rr * Math.cos(ang), c[1] + rr * Math.sin(ang)]); }
    if (sp.every(q => keepIn(q[0], q[1]))) wood.push(...stroke(sp, Math.max(2.8, S * 0.011), Math.max(2.5, S * 0.008)));
  }
  // leaves along the twigs, both sides, and at the tips
  const density = style === 'bare' ? 0.25 : style === 'swirl' ? 0.5 : 0.75, len = S * (style === 'hearts' ? 0.034 : 0.038), wid = len * 0.46;
  for (const t of twigs) {
    if (t.depth < 3 && style !== 'bare') continue;
    const n = t.pts.length;
    for (let i = 1; i < n; i++) {
      if (R() > density * (i % 2 ? 0.9 : 0.6)) continue;
      const p = t.pts[i], q = t.pts[i - 1], a = Math.atan2(p[1] - q[1], p[0] - q[0]), side = i % 2 ? 1 : -1;
      const la = a + side * (0.65 + R() * 0.35), l = len * (0.8 + R() * 0.4);
      const tip = [p[0] + Math.cos(la) * l, p[1] + Math.sin(la) * l];
      if (!keepIn(tip[0], tip[1])) continue;
      if (style === 'hearts') leaves.push(...heartLeafD(p, la, l * 0.85)); else leaves.push(leafD(p, la, l, wid));
    }
    const e = t.pts[n - 1], b = t.pts[n - 2], a = Math.atan2(e[1] - b[1], e[0] - b[0]);
    const tip = [e[0] + Math.cos(a) * len, e[1] + Math.sin(a) * len];
    if (density > 0.5 && keepIn(tip[0], tip[1])) { if (style === 'hearts') leaves.push(...heartLeafD(e, a, len * 0.85)); else leaves.push(leafD(e, a, len, wid)); }
  }
  return { wood, leaves, skel };
}

// ---------------------------------------------------------------- the parts
export async function famtreeParts(opts = {}, ctx = {}) {
  if (opts.kind === 'wall') return famwallParts(opts, ctx);
  const shape = FAMTREE_SHAPES[opts.shape] ? opts.shape : 'round';
  const style = FAMTREE_STYLES[opts.style] ? opts.style : 'leafy';
  const nameHow = FAMTREE_NAMEHOW[opts.nameHow] ? opts.nameHow : 'raised';
  const stand = FAMTREE_STANDS[opts.stand] ? opts.stand : 'feet';
  const S = Math.max(200, Math.min(380, +opts.size || 300));
  const t = +opts.t || 3, kerf = opts.kerf ?? 0.1;
  const names = String(opts.names ?? 'Saleem\nMom\nDad\nSister\nBrother\nGrandma').split('\n').map(s => s.trim()).filter(Boolean).slice(0, 20);
  const word = String(opts.word ?? 'Family').trim(), line = String(opts.line ?? '').trim();
  const font = opts.font || 'lobster', nameFont = opts.nameFont || 'cinzel';
  const notes = [], steps = [], warnings = [];
  if (String(opts.names || '').split('\n').filter(s => s.trim()).length > 20) notes.push('Only the first 20 names were used.');

  // ---- the outline
  let outer;
  if (shape === 'round') outer = circPts(S / 2, S / 2, S / 2, 220);
  else if (shape === 'square') outer = roundRectPts(0, 0, S, S, S * 0.07, 12);
  else { const p = heartPts(S / 2, 0, S, 200), b = box(p); outer = p.map(([x, y]) => [x - b.x0, y - b.y0]); }
  const ob = box(outer), W = ob.w, H = ob.h, cx = W / 2;
  const band = Math.max(8, Math.min(15, S * 0.042));
  const outerD = poly(outer);

  // ---- stand geometry: where the feet cross the bottom edge
  const yBot = ob.y1, sx = shape === 'heart' ? W * 0.2 : W * 0.3;
  const slotX = [cx - sx, cx + sx], edgeY = Math.min(bottomAt(outer, slotX[0]), bottomAt(outer, slotX[1]));
  const depth = Math.max(13, Math.min(22, S * 0.06));
  const lift = yBot - edgeY + 3; // the lowest point of the panel stays 3 mm off the table
  const panelSlot = t + 0.2 - kerf; // drawn width; the laser's kerf opens it to t + 0.2
  // the ground (solid wood at the bottom of the panel) reaches above the slots
  const gyMax = stand === 'feet' ? edgeY - depth - 9 : yBot - band - S * 0.06;
  const gy = Math.min(shape === 'heart' ? H * 0.66 : H * 0.8, gyMax);
  const forkY = shape === 'heart' ? H * 0.42 : H * 0.47, topY = shape === 'heart' ? H * 0.08 : H * 0.06;

  // canopy test: inside the window, clear of the ring
  const keepIn = (x, y) => inside(outer, x, y) && distToEdge(outer, x, y) > band * 0.5 && y < gy;

  // ---- the word across the trunk
  let wordFit = null;
  if (word) {
    const r = await shapeText(ctx, word, font, notes);
    if (r) {
      const wy1 = gy - S * 0.03, wy0 = wy1 - S * 0.14;
      const wmax = shape === 'heart' ? W * 0.42 : W * 0.56;
      wordFit = fitInto(r, cx - wmax / 2, wy0, cx + wmax / 2, wy1);
      // sit it on the trunk: the word's bottom just above the ground line
      const bb = bboxOf(wordFit.ds), dy = wy1 - bb.y1;
      wordFit.ds = moveD(wordFit.ds, 0, dy); wordFit.box = { ...bb, y0: bb.y0 + dy, y1: bb.y1 + dy }; wordFit.base += dy;
    }
  }
  const lw = Math.max(1.2, S * 0.005);

  // ---- hearts for the names: spread over the canopy, clear of each other, the ring and the word
  const n = Math.max(1, names.length);
  const canopyTop = topY + band, canopyBot = wordFit ? wordFit.box.y0 - S * 0.02 : forkY + S * 0.08;
  let hw = Math.max(S * 0.075, Math.min(S * 0.17, Math.sqrt((W * (canopyBot - canopyTop) * 0.55) / (n * 2.4))));
  let spots = [];
  for (let tries = 0; tries < 12; tries++) {
    const cand = [], step = hw * 1.18;
    for (let row = 0, y = canopyTop + hw * 0.5; y < canopyBot - hw * 0.4; row++, y += step * 0.87)
      for (let x = (row % 2 ? step / 2 : 0) + band; x < W - band; x += step) {
        if (!inside(outer, x, y) || distToEdge(outer, x, y) < band + hw * 0.62) continue;
        if (wordFit && y + hw * 0.5 > wordFit.box.y0 - 2 && x > wordFit.box.x0 - hw * 0.5 && x < wordFit.box.x1 + hw * 0.5) continue;
        // keep the trunk whole: no heart on it below the fork
        if (y > forkY - hw * 0.4 && Math.abs(x - cx) < hw * 0.62 + S * 0.06) continue;
        cand.push([x, y]);
      }
    if (cand.length >= n) {
      // farthest-point sampling from the top middle: the hearts spread evenly
      const start = cand.reduce((a, c) => Math.hypot(c[0] - cx, c[1] - canopyTop) < Math.hypot(a[0] - cx, a[1] - canopyTop) ? c : a);
      spots = [start];
      while (spots.length < n) {
        let best = null, bd = -1;
        for (const c of cand) { const d = Math.min(...spots.map(s => Math.hypot(s[0] - c[0], s[1] - c[1]))); if (d > bd) { bd = d; best = c; } }
        spots.push(best);
      }
      break;
    }
    hw *= 0.9;
  }
  if (spots.length < n) { warnings.push('There is not room for so many hearts at this size: make the panel bigger or use fewer names.'); }
  // read the hearts top to bottom, left to right, so the names come in the order typed
  spots.sort((a, b) => Math.abs(a[1] - b[1]) < hw * 0.4 ? a[0] - b[0] : a[1] - b[1]);

  // ---- the tree
  const keepOutHearts = (x, y) => keepIn(x, y);
  const tree = drawTree({ S, cx, gy, forkY, topY, style, seed: 7 + (opts.seed | 0), keepIn: keepOutHearts });
  // a short twig from each heart to the nearest branch, so the hearts hang on the tree
  const twigs = [];
  for (const [x, y] of spots) {
    let best = null, bd = Infinity;
    for (const p of tree.skel) { const d = Math.hypot(p[0] - x, p[1] - y); if (d < bd && d > hw * 0.75) { bd = d; best = p; } }
    if (best) twigs.push(...stroke([[x, y], best], Math.max(2.6, S * 0.012)));
  }
  const pad = nameHow === 'raised' ? 0.9 : 1;
  const heartPads = spots.map(([x, y]) => poly(heartAt(x, y, hw * pad)));
  // clear a little space round each heart, so the leaves don't crowd it
  const gap = Math.max(2.4, S * 0.009);
  const clear = spots.map(([x, y]) => poly(heartAt(x, y, hw * pad + 2 * gap)));
  const wordPad = wordFit ? { add: wordFit.ds, grow: lw + 0.5 } : null;
  // a line along the word's baseline holds its letters together, and the trunk runs on down from it to the ground
  const wordLine = wordFit ? [poly(roundRectPts(wordFit.box.x0 - 3, wordFit.base - 1, wordFit.box.x1 + 3, wordFit.base + Math.max(3.4, S * 0.012), 1.6, 6)),
    rectD(cx - S * 0.03, wordFit.base, cx + S * 0.03, gy + 3)] : [];

  // ---- front layer
  const winLayer = { fn: (m, C) => andNot(m, andNot(erode(m, C.W, C.H, band * C.res), C.raster([rectD(-10, gy, W + 10, H + 10)]))) };
  const clip = { fn: (m, C) => and(m, C.raster([outerD])) };
  // the slots are cut straight into the picture, whole pixels wide at a scale that makes them exactly the right
  // width once traced (a traced edge sits on a pixel boundary)
  const slotFn = { fn: (m, C) => { if (stand !== 'feet') return m;
    const n = Math.round(panelSlot * C.res), y0 = Math.max(0, Math.round((edgeY - depth - C.oy) * C.res));
    for (const x of slotX) { const a = Math.round((x - panelSlot / 2 - C.ox) * C.res); for (let y = y0; y < C.H; y++) for (let i = Math.max(0, a); i < Math.min(C.W, a + n); i++) m[y * C.W + i] = 0; }
    return m; } };
  const res0 = Math.min(9, Math.max(4, Math.sqrt(3.2e6 / ((W + 6) * (H + 6))))), res = Math.round(res0 * panelSlot) / panelSlot;
  const hangHole = stand === 'hang' ? [disc(cx, ob.y0 + band / 2 + (shape === 'heart' ? H * 0.2 : 0), Math.min(2.6, band * 0.25), 24)] : [];
  if (shape === 'heart' && stand === 'hang') { // the heart's dip is low: hang it from two holes on the lobes instead
    hangHole.length = 0;
    for (const s of [-1, 1]) { const x = cx + s * W * 0.27; let y = ob.y0; for (let yy = ob.y0; yy < H; yy += 0.5) if (inside(outer, x, yy)) { y = yy; break; } hangHole.push(disc(x, y + band / 2, Math.min(2.6, band * 0.25), 24)); }
  }
  const frontLayers = [
    { add: [outerD] }, winLayer,
    { add: [...tree.wood] },
    { add: tree.leaves }, ...(clear.length ? [{ sub: clear }] : []),
    { add: [...twigs, ...heartPads] },
    ...(wordPad ? [{ sub: wordFit.ds, grow: lw + 0.5 + Math.max(1.8, S * 0.007) }, { add: wordLine }, wordPad] : []),
    // no join thinner than about 2.2 mm: thin necks go, and what falls off is bridged back on
    { fn: (m, C) => joinFirm(open(m, C.W, C.H, 1.3 * C.res), C.W, C.H, C.res) },
    clip, slotFn, ...(hangHole.length ? [{ sub: hangHole }] : []),
  ];
  const frontD = traced(frontLayers, { pad: 3, res, bridge: 3.2, minIsland: 1.5, minHole: 1.2, smooth: 0.2 });
  const frontEng = [];
  if (nameHow === 'engrave') for (let i = 0; i < spots.length; i++) frontEng.push(...await heartName(ctx, names[i], nameFont, spots[i], hw, notes));
  if (line) {
    const r = await shapeText(ctx, line, nameFont, notes);
    if (r) {
      const y0 = gy + S * 0.025, y1 = Math.min(gy + S * 0.075, (stand === 'feet' ? edgeY - depth - 2 : yBot - band - 2));
      const half = Math.max(10, Math.sqrt(Math.max(0, (S / 2) ** 2 - (y1 - S / 2) ** 2)) * 0.55);
      if (y1 - y0 > 4) frontEng.push(...fitInto(r, cx - Math.min(half, W * 0.3), y0, cx + Math.min(half, W * 0.3), y1).ds);
    }
  }

  // ---- back layer: the same outline, plain
  const backD = traced([{ add: [outerD] }, slotFn, ...(hangHole.length ? [{ sub: hangHole }] : [])], { pad: 3, res, connect: false, smooth: 0.15 });

  const parts = [];
  const part = (name, label, d, eng = [], extra = {}) => {
    const b = bboxOf([d]);
    return { name, label, w: f(b.x1 - b.x0), h: f(b.y1 - b.y0), cut: moveD([d], -b.x0, -b.y0), eng: eng.length ? moveD(eng, -b.x0, -b.y0) : [], score: [], ...extra, ...(extra.hang ? { hang: [f(extra.hang[0] - b.x0), f(extra.hang[1] - b.y0)] } : {}) };
  };
  const hang = stand === 'hang' ? [cx, ob.y0 + band / 2] : null;
  parts.push(part('front', 'Front layer: ring and tree', frontD, frontEng, { main: true, ...(hang ? { hang } : {}) }));
  parts.push(part('back', 'Back layer (plain)', backD));

  // raised hearts with the names
  if (nameHow === 'raised') for (let i = 0; i < spots.length; i++) {
    const hp = heartAt(0, 0, hw), eng = await heartName(ctx, names[i], nameFont, [0, 0], hw, notes);
    parts.push(part('heart-' + (i + 1), `Heart: ${names[i]}`, poly(hp), eng));
  }
  // the raised word, in one piece
  if (wordFit) {
    const wd = traced([{ add: wordFit.ds, grow: lw }, { add: [wordLine[0]] }], { pad: 3, bridge: 2.6, minIsland: 0.8, smooth: 0.15 });
    if (wd) parts.push(part('word', `Raised word: ${word}`, wd));
  }
  // the feet: each has a slot from the top as wide as the two layers glued together
  if (stand === 'feet') {
    const fs = 2 * t + 0.2 - kerf, Hf = lift + 2 * depth, Lf = Math.max(70, Math.min(140, S * 0.36));
    // a gentle arch under the foot so it sits on its two ends
    const archH = Math.min(3, Hf * 0.12), aw = Lf * 0.5;
    const footPts = [
      [0, Hf], ...bez([Lf / 2 - aw / 2, Hf], [Lf / 2 - aw / 4, Hf - archH], [Lf / 2 + aw / 4, Hf - archH], [Lf / 2 + aw / 2, Hf], 10), [Lf, Hf], [Lf, Hf - 4],
      ...bez([Lf, Hf - 4], [Lf - Lf * 0.12, Hf - 7], [Lf / 2 + fs / 2 + Lf * 0.18, 0], [Lf / 2 + fs / 2 + 4, 0], 12).slice(1),
      [Lf / 2 + fs / 2, 0], [Lf / 2 + fs / 2, depth], [Lf / 2 - fs / 2, depth], [Lf / 2 - fs / 2, 0], [Lf / 2 - fs / 2 - 4, 0],
      ...bez([Lf / 2 - fs / 2 - 4, 0], [Lf / 2 - fs / 2 - Lf * 0.18, 0], [Lf * 0.12, Hf - 7], [0, Hf - 4], 12).slice(1),
    ];
    const footD = poly(footPts);
    for (const k of [1, 2]) parts.push(part('foot-' + k, `Foot ${k} (slot from the top)`, footD));
    notes.push(`The panel's two slots are ${f1(t + 0.2)} mm wide and ${f1(depth)} mm deep, for ${f1(t)} mm wood; the feet's slots are ${f1(2 * t + 0.2)} mm wide, for the two layers glued together.`);
  }

  notes.push(`Front and back are ${f1(W)} × ${f1(H)} mm; ${spots.length} heart${spots.length === 1 ? '' : 's'} about ${f1(hw)} mm wide.`);
  if (word && scriptOf(word) !== 'Latn') notes.push('Check the spelling of the typed word before cutting.');
  if (names.some(s => scriptOf(s) !== 'Latn')) notes.push('Check the spelling of the typed names before cutting.');
  steps.push('Sand the burn marks off the edges and wipe the soot off the engraving.',
    'Stain or paint the back layer a different colour from the front, so the tree stands out.',
    'Glue the front layer onto the back layer, lining up the outline' + (stand === 'feet' ? ' and the two slots at the bottom.' : '.'));
  if (nameHow === 'raised') steps.push('Glue each name heart onto its small heart on the front. The names go top to bottom, left to right, in the order you typed them.');
  if (wordFit) steps.push(`Glue the raised word "${word}" onto the word shape across the trunk.`);
  if (stand === 'feet') steps.push('Push each foot onto a slot at the bottom of the panel, crosswise, until the slots meet. The panel then stands up on its own.');
  if (stand === 'hang') steps.push('Hang it on a small nail through the hole at the top.');
  const sizeText = `${f1(W)} × ${f1(H)} mm family tree, ${spots.length} name${spots.length === 1 ? '' : 's'}`;
  return { parts, notes, warnings, steps, sizeText, title: 'Family tree panel' };
}

// a name engraved in the middle of a heart w wide centred on (x, y)
async function heartName(ctx, name, font, [x, y], w, notes) {
  if (!name) return [];
  const r = await shapeText(ctx, name, font, notes); if (!r) return [];
  const h = w * 0.9, k = name.length > 7 ? 0.36 : 0.3;
  return fitInto(r, x - w * k, y - h * 0.22, x + w * k, y + h * 0.08).ds;
}

// ================================================================ wall art in one piece
// A round, heart or square frame cut as ONE piece: a tree (trunk, branches, leaves) grows from a grassy ground,
// a few birds sit on the branches, the family stands on the grass (0 to 2 grown-ups, 0 to 6 children, a dog or
// a cat), and typed words (Family, Love, Faith, Together, or any words in any script) sit among the branches.
// Everything is joined: the figures stand on the ground, the words sit on a thin bar, and what would fall out is
// bridged back on. Our own drawing, ideas only.
export const FAMTREE_KINDS = { panel: 'Panel with names on hearts (two layers, stands up)', wall: 'Wall art in one piece (family figures, words in the branches)' };
export const FAMTREE_PETS = { none: 'No pet', dog: 'A dog', cat: 'A cat' };

// a person standing with the feet at (x, gy), h tall. kind: man | woman | boy | girl. Returns shapes and hands.
function person(kind, x, gy, h) {
  const top = gy - h, ds = [], m = Math.max(2.6, h * 0.075);
  const hr = h * 0.105, hy = top + hr;
  ds.push(disc(x, hy, hr, 24));
  ds.push(rectD(x - h * 0.04, hy + hr * 0.6, x + h * 0.04, top + h * 0.3)); // neck
  const sh = top + h * 0.27, girl = kind === 'woman' || kind === 'girl';
  if (girl) {
    // hair: a bun on top (woman) or two bunches (girl)
    if (kind === 'woman') ds.push(disc(x, top - hr * 0.15, hr * 0.5, 16));
    else for (const s of [-1, 1]) ds.push(disc(x + s * hr * 1.05, hy - hr * 0.1, hr * 0.42, 14));
    // dress: shoulders to the hem, flaring out
    const hem = top + h * 0.74;
    ds.push(poly([[x - h * 0.12, sh - h * 0.02], [x + h * 0.12, sh - h * 0.02], [x + h * 0.25, hem], [x - h * 0.25, hem]]));
    for (const s of [-1, 1]) ds.push(rectD(x + s * h * 0.075 - Math.max(m, h * 0.07) / 2, hem - 1, x + s * h * 0.075 + Math.max(m, h * 0.07) / 2, gy + 1.5));
  } else {
    const hip = top + h * 0.6, lw = Math.max(m, h * 0.12);
    ds.push(poly(roundRectPts(x - h * 0.15, sh - h * 0.02, x + h * 0.15, hip, h * 0.05, 4)));
    for (const s of [-1, 1]) ds.push(rectD(x + s * (h * 0.02 + lw / 2) - lw / 2, hip - 1, x + s * (h * 0.02 + lw / 2) + lw / 2, gy + 1.5));
  }
  // arms down to the hands, a little out from the body
  const hands = [-1, 1].map(s => [x + s * h * 0.29, top + h * 0.56]);
  for (const [i, s] of [[0, -1], [1, 1]]) ds.push(...stroke([[x + s * h * 0.12, sh + h * 0.02], hands[i]], Math.max(m, h * 0.075), Math.max(m, h * 0.065)), disc(hands[i][0], hands[i][1], Math.max(m, h * 0.08) / 2 + 0.6, 12));
  return { ds, hands, w: h * 0.62 };
}
// a dog or cat standing at (x, gy), facing dir (1 right, -1 left), h tall at the head
function pet(kind, x, gy, h, dir) {
  const ds = [], m = Math.max(2.6, h * 0.12), X = v => x + dir * v;
  const bodyY = gy - h * 0.55, bl = h * 0.62;
  ds.push(poly(Array.from({ length: 28 }, (_, i) => { const a = TAU * i / 28; return [X(Math.cos(a) * bl / 2), bodyY + Math.sin(a) * h * 0.2]; })));
  for (const dx of [-bl * 0.36, -bl * 0.2, bl * 0.2, bl * 0.34]) ds.push(rectD(Math.min(X(dx - m / 2), X(dx + m / 2)), bodyY, Math.max(X(dx - m / 2), X(dx + m / 2)), gy + 1.5));
  const hx = bl * 0.5, hy = gy - h * 0.78, hr = h * 0.2;
  ds.push(...stroke([[X(bl * 0.3), bodyY], [X(hx), hy]], h * 0.2, h * 0.16), disc(X(hx), hy, hr, 18));
  if (kind === 'cat') {
    for (const e of [-0.6, 0.5]) ds.push(poly([[X(hx + e * hr - hr * 0.35), hy - hr * 0.6], [X(hx + e * hr + hr * 0.35), hy - hr * 0.6], [X(hx + e * hr), hy - hr * 1.6]]));
    ds.push(...stroke(bez([X(-bl * 0.45), bodyY], [X(-bl * 0.75), bodyY - h * 0.05], [X(-bl * 0.7), bodyY - h * 0.5], [X(-bl * 0.5), bodyY - h * 0.6], 12), m, m * 0.9));
  } else {
    ds.push(poly([[X(hx + hr * 0.5), hy - hr * 0.35], [X(hx + hr * 1.55), hy - hr * 0.05], [X(hx + hr * 1.5), hy + hr * 0.5], [X(hx + hr * 0.4), hy + hr * 0.6]])); // snout
    ds.push(poly([[X(hx - hr * 0.6), hy - hr * 0.5], [X(hx - hr * 0.05), hy - hr * 0.75], [X(hx - hr * 0.45), hy + hr * 0.9], [X(hx - hr * 0.95), hy + hr * 0.6]])); // ear
    ds.push(...stroke([[X(-bl * 0.45), bodyY - h * 0.05], [X(-bl * 0.68), bodyY - h * 0.35]], m, m * 0.85));
  }
  return { ds, w: bl + hr * 2.4 };
}
// a little bird sitting with its feet on (x, y), facing dir, u about its body length
function bird(x, y, u, dir) {
  const X = v => x + dir * v, by = y - u * 0.5, ds = [];
  ds.push(poly(Array.from({ length: 26 }, (_, i) => { const a = TAU * i / 26; return [X(Math.cos(a) * u * 0.5), by + Math.sin(a) * u * 0.32]; })));
  ds.push(disc(X(u * 0.42), by - u * 0.32, u * 0.24, 16));
  ds.push(poly([[X(u * 0.6), by - u * 0.4], [X(u * 0.88), by - u * 0.28], [X(u * 0.6), by - u * 0.22]])); // beak
  ds.push(poly([[X(-u * 0.35), by - u * 0.1], [X(-u * 0.95), by - u * 0.45], [X(-u * 0.9), by - u * 0.15], [X(-u * 0.35), by + u * 0.15]])); // tail
  ds.push(rectD(x - Math.max(1.4, u * 0.06), by, x + Math.max(1.4, u * 0.06), y + 1)); // legs to the branch
  return ds;
}
const WORD_SPOTS = { 1: [[0, 0.15]], 2: [[-0.5, 0.25], [0.5, 0.25]], 3: [[0, 0.08], [-0.55, 0.42], [0.55, 0.42]],
  4: [[-0.5, 0.18], [0.5, 0.18], [-0.55, 0.5], [0.55, 0.5]], 5: [[-0.5, 0.2], [0.5, 0.2], [-0.55, 0.52], [0.55, 0.52], [0, 0.03]],
  6: [[-0.5, 0.2], [0.5, 0.2], [-0.55, 0.52], [0.55, 0.52], [0, 0.03], [0, 0.36]] };

export async function famwallParts(opts = {}, ctx = {}) {
  const shape = FAMTREE_SHAPES[opts.shape] ? opts.shape : 'round';
  const style = FAMTREE_STYLES[opts.style] ? opts.style : 'leafy';
  const S = Math.max(200, Math.min(500, +opts.size || 300));
  const parents = Math.max(0, Math.min(2, Math.round(opts.parents ?? 2))), kids = Math.max(0, Math.min(6, Math.round(opts.kids ?? 2)));
  const petKind = FAMTREE_PETS[opts.pet] ? opts.pet : 'none', nBirds = Math.max(0, Math.min(5, Math.round(opts.birds ?? 3)));
  const words = String(opts.words ?? 'Family\nLove\nFaith\nTogether').split('\n').map(s => s.trim()).filter(Boolean).slice(0, 6);
  const font = opts.font || 'lobster', line = String(opts.line ?? '').trim(), hole = opts.hole !== false;
  const notes = [], steps = [], warnings = [];
  if (String(opts.words || '').split('\n').filter(s => s.trim()).length > 6) notes.push('Only the first 6 words were used.');
  if (S > 390) warnings.push(`At ${S} mm the frame is bigger than a 400 × 400 mm bed: it needs a bigger laser.`);

  // ---- the outline and the window
  let outer;
  if (shape === 'round') outer = circPts(S / 2, S / 2, S / 2, 240);
  else if (shape === 'square') outer = roundRectPts(0, 0, S, S, S * 0.07, 12);
  else { const p = heartPts(S / 2, 0, S, 220), b = box(p); outer = p.map(([x, y]) => [x - b.x0, y - b.y0]); }
  const ob = box(outer), W = ob.w, H = ob.h, cx = W / 2, outerD = poly(outer);
  const band = Math.max(7, Math.min(14, S * 0.035));
  const gy = shape === 'heart' ? H * 0.63 : shape === 'square' ? H * 0.84 : H * 0.8;
  const topY = shape === 'heart' ? H * 0.08 : H * 0.05;
  const inWin = (x, y, m = 0) => inside(outer, x, y) && distToEdge(outer, x, y) > band + m;
  // the window's half width at a height (from the middle out)
  const halfAt = y => { let a = 0; for (let x = cx; x < W; x += 0.5) { if (!inWin(x, y)) break; a = x - cx; } return a; };
  // the run of window across a row: side 0 from the middle out, -1 / 1 the run nearest that edge (to the middle)
  const spanAt = (y, side) => {
    const run = x0 => { let a = x0, b = x0; while (a > 0 && inWin(a - 0.5, y)) a -= 0.5; while (b < W && inWin(b + 0.5, y)) b += 0.5; return [a, b]; };
    if (inWin(cx, y)) return run(cx);
    if (!side) return null;
    for (let x = side < 0 ? 0 : W; side < 0 ? x < cx : x > cx; x -= side * 0.5) if (inWin(x, y)) return run(x);
    return null;
  };

  // ---- the family on the ground: grown-ups at the ends, children between, split either side of the trunk
  const trunkW = S * 0.085;
  const order = [];
  if (parents >= 1) order.push('man');
  for (let i = 0; i < kids; i++) order.push(i % 2 ? 'girl' : 'boy');
  if (parents >= 2) order.push('woman');
  const nl = Math.ceil(order.length / 2), left = order.slice(0, nl).reverse(), right = order.slice(nl);
  const petSide = right.length <= left.length ? 1 : -1;
  let hA = S * (shape === 'heart' ? 0.2 : 0.23), groups;
  const place = h => {
    const ht = k => k === 'man' || k === 'woman' ? h : h * 0.68, gap = h * 0.06;
    const out = [];
    for (const [side, list] of [[-1, left], [1, right]]) {
      let x = trunkW / 2 + S * 0.025;
      const g = [];
      for (const k of list) { const hh = ht(k), w = hh * 0.62; x += w / 2; g.push({ k, x: cx + side * x, h: hh, w }); x += w / 2 + gap; }
      if (petKind !== 'none' && side === petSide) { const ph = h * 0.36, pw = ph * 1.2; x += pw / 2 + gap; g.push({ k: petKind, x: cx + side * x, h: ph, w: pw, dir: -side }); x += pw / 2; }
      out.push({ side, g, reach: x });
    }
    return out;
  };
  for (let tries = 0; tries < 30; tries++) {
    groups = place(hA);
    // room at knee and head height of the tallest figure
    const fits = groups.every(({ g }) => g.every(f => inWin(f.x + Math.sign(f.x - cx) * f.w / 2, gy - f.h * 0.3, 1) && inWin(f.x + Math.sign(f.x - cx) * f.w / 2, gy - f.h * 0.95, 1)));
    if (fits) break;
    hA *= 0.93;
    if (tries === 29) warnings.push('The family is squeezed at this size: make the frame bigger or have fewer people.');
  }
  const figs = groups.flatMap(gr => gr.g);
  const figTop = figs.length ? Math.min(...figs.map(f => gy - f.h)) : gy - S * 0.05;
  const figDs = [], joins = [];
  for (const { g } of groups) {
    let prev = null;
    for (const f of g) {
      if (f.k === 'dog' || f.k === 'cat') { figDs.push(...pet(f.k, f.x, gy, f.h, f.dir).ds); prev = null; continue; }
      const p = person(f.k, f.x, gy, f.h);
      figDs.push(...p.ds);
      // hold hands with the one before (nearer the trunk)
      if (prev) { const a = prev.hands.reduce((b, c) => Math.abs(c[0] - f.x) < Math.abs(b[0] - f.x) ? c : b), b = p.hands.reduce((q, c) => Math.abs(c[0] - prev.x) < Math.abs(q[0] - prev.x) ? c : q); joins.push(...stroke([a, b], Math.max(2.6, f.h * 0.06))); }
      prev = { ...p, x: f.x };
    }
  }

  // ---- the ground: solid wood below the grass line, a gentle wave and tufts of grass on top
  const groundPts = [[-5, H + 5]];
  for (let x = -5; x <= W + 5; x += 2) groundPts.push([x, gy + S * 0.006 * Math.sin(x / S * TAU * 3)]);
  groundPts.push([W + 5, H + 5]);
  const grass = [];
  const R = rng(31 + (opts.seed | 0));
  const bladeH = Math.max(5, S * 0.022), bladeW = Math.max(3.2, S * 0.011);
  for (let x = band; x < W - band; x += bladeW * 1.5) {
    if (!inWin(x, gy - bladeH)) continue;
    if (figs.some(f => Math.abs(f.x - x) < f.w * 0.42) || Math.abs(x - cx) < trunkW * 0.6) continue;
    const h = bladeH * (0.6 + R() * 0.7), lean = (R() - 0.5) * bladeW;
    grass.push(poly([[x - bladeW / 2, gy + 1], [x + bladeW / 2, gy + 1], [x + lean + 0.9, gy - h], [x + lean - 0.9, gy - h]]));
  }

  // ---- the words among the branches
  const canTop = topY + band + S * 0.02, canBot = figTop - S * 0.03, canH = canBot - canTop;
  const wordFits = [], wh = Math.max(12, Math.min(S * 0.08, canH * 0.2)), lw = 0.45;
  const spots = WORD_SPOTS[words.length] || [];
  for (let i = 0; i < words.length; i++) {
    // Arabic words in a Latin font get a heavy Arabic one, which cuts cleanly in thin wood
    const wf = scriptOf(words[i]) === 'Arab' && FONTS[font]?.script !== 'Arab' && FONTS.lalezar ? 'lalezar' : font;
    const r = await shapeText(ctx, words[i], wf, notes); if (!r) continue;
    // Arabic and Sureth letters are tall and slim for their box: give them more height
    const hh = scriptOf(words[i]) === 'Latn' ? wh : wh * 1.35;
    const [fx, fy] = spots[i], yc = canTop + canH * fy + wh / 2;
    // the free run of the window on this side, over the word's whole height (a heart's lobes count apart)
    let a = -Infinity, b = Infinity;
    for (const y of [yc - hh * 0.55, yc, yc + hh * 0.55]) { const sp = spanAt(y, Math.sign(fx)); if (!sp) { a = 0; b = 0; break; } a = Math.max(a, sp[0]); b = Math.min(b, sp[1]); }
    if (fx < 0) b = Math.min(b, cx - S * 0.02); if (fx > 0) a = Math.max(a, cx + S * 0.02);
    a += S * 0.01; b -= S * 0.01;
    if (b - a < S * 0.06) { notes.push(`There was no room for the word "${words[i]}".`); continue; }
    const wmax = (b - a) * (fx ? 0.86 : 0.8), xc = fx < 0 ? a + (b - a) * 0.5 : fx > 0 ? a + (b - a) * 0.5 : (a + b) / 2;
    const fit = fitInto(r, xc - wmax / 2, yc - hh / 2, xc + wmax / 2, yc + hh / 2), bb = bboxOf(fit.ds);
    const barH = Math.max(2.8, S * 0.009);
    const bar = poly(roundRectPts(bb.x0 - S * 0.025, fit.base - barH * 0.35, bb.x1 + S * 0.025, fit.base + barH * 0.65, barH / 2, 5));
    wordFits.push({ ds: fit.ds, bb, bar, lw: hh > wh ? lw + 0.15 : lw });
  }

  // ---- the tree: branches keep inside the window and above the family; then birds on the branches
  const keepIn = (x, y) => inWin(x, y, -band * 0.5) && y < figTop - S * 0.02;
  const forkY = Math.min(figTop - S * 0.04, shape === 'heart' ? H * 0.36 : H * 0.48);
  // two trees grown from the same trunk with other branches make a full crown
  const t1 = drawTree({ S, cx, gy: gy + S * 0.03, forkY, topY, style, seed: 11 + (opts.seed | 0), keepIn });
  const t2 = style === 'bare' ? { wood: [], leaves: [], skel: [] } : drawTree({ S, cx, gy: gy + S * 0.03, forkY, topY, style, seed: 101 + (opts.seed | 0), keepIn });
  const tree = { wood: [...t1.wood, ...t2.wood], leaves: [...t1.leaves, ...t2.leaves], skel: [...t1.skel, ...t2.skel] };
  const bu = Math.max(14, S * 0.05), birdDs = [], birdClear = [];
  const nearWord = (x, y) => wordFits.some(w => x > w.bb.x0 - bu * 1.1 && x < w.bb.x1 + bu * 1.1 && y > w.bb.y0 - bu * 0.2 && y - bu * 1.1 < w.bb.y1 + 3);
  const perches = tree.skel.filter(([x, y]) => y < forkY - bu * 0.3 && y > canTop + bu * 0.6 && inWin(x, y - bu, 2) && Math.abs(x - cx) > bu * 0.4 && !nearWord(x, y));
  const chosen = [];
  for (let k = 0; k < nBirds && perches.length; k++) {
    let best = null, bd = -Infinity;
    for (const p of perches) { const d = chosen.length ? Math.min(...chosen.map(c => Math.hypot(c[0] - p[0], c[1] - p[1]))) : -Math.abs(p[1] - (canTop + canH * 0.4)) - Math.abs(p[0] - cx - S * 0.18); if (d > bd) { bd = d; best = p; } }
    if (!best || (chosen.length && bd < bu * 2)) break;
    chosen.push(best);
  }
  for (const [x, y] of chosen) { const dir = x < cx ? 1 : -1; birdDs.push(...bird(x, y, bu, dir)); birdClear.push(...bird(x, y - 0.5, bu, dir)); }
  if (chosen.length < nBirds) notes.push(`There was room for ${chosen.length} bird${chosen.length === 1 ? '' : 's'}.`);

  // ---- one piece
  const gap = Math.max(2.2, S * 0.008);
  const winLayer = { fn: (m, C) => andNot(m, andNot(erode(m, C.W, C.H, band * C.res), C.raster([poly(groundPts)]))) };
  const clip = { fn: (m, C) => and(m, C.raster([outerD])) };
  const hangHole = [];
  if (hole) {
    if (shape === 'heart') for (const s of [-1, 1]) { const x = cx + s * W * 0.27; let y = ob.y0; for (let yy = ob.y0; yy < H; yy += 0.5) if (inside(outer, x, yy)) { y = yy; break; } hangHole.push(disc(x, y + band / 2, Math.min(2.6, band * 0.25), 24)); }
    else hangHole.push(disc(cx, ob.y0 + band / 2, Math.min(2.6, band * 0.25), 24));
  }
  const layers = [
    { add: [outerD] }, winLayer,
    { add: tree.wood }, { add: tree.leaves },
    ...(birdClear.length ? [{ sub: birdClear, grow: gap }, { add: birdDs }] : []),
    ...(figDs.length ? [{ sub: figDs, grow: gap }, { add: [...figDs, ...joins] }] : []),
    { add: [poly(groundPts), ...grass] },
    // thin necks go from the tree; the words come after, so their letters keep their shape
    { fn: (m, C) => open(m, C.W, C.H, 1.3 * C.res) },
    // clear round each word, between its letters and inside their loops, so the word reads clearly
    ...(wordFits.length ? [{ fn: (m, C) => andNot(m, dilate(fillHoles(close(C.raster(wordFits.flatMap(w => [...w.ds, w.bar])), C.W, C.H, wh * 0.12 * C.res), C.W, C.H), C.W, C.H, (lw + 0.3 + gap) * C.res)) }, { add: wordFits.map(w => w.bar) }, ...wordFits.map(w => ({ add: w.ds, grow: w.lw }))] : []),
    { fn: (m, C) => joinFirm(m, C.W, C.H, C.res) },
    clip, ...(hangHole.length ? [{ sub: hangHole }] : []),
  ];
  const res = Math.min(8, Math.max(4, Math.sqrt(3.2e6 / ((W + 6) * (H + 6)))));
  const d = traced(layers, { pad: 3, res, bridge: 3.2, minIsland: 1.5, minHole: 1.2, smooth: 0.2 });

  // an optional line engraved on the ground
  const eng = [];
  if (line) {
    const r = await shapeText(ctx, line, opts.nameFont || 'cinzel', notes);
    if (r) {
      const y0 = gy + S * 0.025, y1 = Math.min(gy + S * 0.07, ob.y1 - band - 3), half = halfAt(y1) * 0.7;
      if (y1 - y0 > 4 && half > 10) eng.push(...fitInto(r, cx - half, y0, cx + half, y1).ds);
    }
  }
  const b = bboxOf([d]), hang = hole ? [cx, ob.y0 + band / 2] : null;
  const parts = [{ name: 'front', label: 'Family tree wall art (one piece)', w: f(b.x1 - b.x0), h: f(b.y1 - b.y0), cut: moveD([d], -b.x0, -b.y0), eng: eng.length ? moveD(eng, -b.x0, -b.y0) : [], score: [], main: true,
    ...(hang ? { hang: [f(hang[0] - b.x0), f(hang[1] - b.y0)] } : {}) }];
  const people = figs.filter(fg => fg.k !== 'dog' && fg.k !== 'cat').length;
  notes.push(`${f1(W)} × ${f1(H)} mm in one piece: ${people} ${people === 1 ? 'person' : 'people'}${petKind !== 'none' ? ' and a ' + petKind : ''}, ${chosen.length} bird${chosen.length === 1 ? '' : 's'}, ${wordFits.length} word${wordFits.length === 1 ? '' : 's'}.`);
  if (words.some(s => scriptOf(s) !== 'Latn')) notes.push('Check the spelling of the typed words before cutting.');
  steps.push('Lift the piece out slowly: the leaves and words are fine. Push out any small bits left in the gaps.',
    'Sand the burn marks off lightly and wipe the soot away.',
    'Paint or stain it if you like, or glue it on a painted board so the tree stands out.');
  if (hole) steps.push(shape === 'heart' ? 'Hang it on two small nails through the holes at the top.' : 'Hang it on a small nail through the hole at the top.');
  return { parts, notes, warnings, steps, sizeText: `${f1(W)} × ${f1(H)} mm family tree wall art`, title: 'Family tree wall art' };
}
