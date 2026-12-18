// Swirl heart tree stand: a tree whose branches are scrolls and curls, with a small heart at the end of each
// branch carrying an engraved name (1 to 16, placed on their own), a big heart in the middle with a short
// engraved message and a name line, all cut as ONE piece. A tab under the trunk slots into a base (scalloped,
// rounded or plain) with an engraved line, like a class and year. Gifts for a teacher, a family, grandparents
// or wedding guests. Names and words in any script the user types (English, Arabic, Sureth...).
// Our own drawing, made here in code: ideas only, nothing traced from pictures.
// hearttreeParts() returns raw project parts for finishProject() in core/projects.js.
import { moveD } from './geom.js';
import { bboxOf, FONTS } from './text.js';
import { erode, dilate, and, not, edt, components, removeSmall, drawDisc } from './mask.js';
import { compose } from './xtrees.js';

export const HEARTTREE_BASES = { scalloped: 'Scalloped edge', rounded: 'Rounded ends', plain: 'Plain with soft corners' };
// ready words for each use (the user can change any of them)
export const HEARTTREE_USES = {
  teacher: { label: 'Gift for a teacher', msg: 'Thank you, teacher', name: 'Dr. Saleem', base: 'Class 2026', names: 'Saleem\nMom\nDad\nSister\nBrother\nGrandma\nGrandpa\nUncle\nAunt\nFriend' },
  family: { label: 'Family', msg: 'Our family', name: 'The Andraws', base: 'Est. 2010', names: 'Saleem\nMom\nDad\nSister\nBrother\nGrandma' },
  grandparents: { label: 'Grandparents', msg: 'Grandma & Grandpa', name: 'Love from', base: 'Our grandchildren', names: 'Saleem\nMom\nDad\nSister\nBrother\nGrandma\nGrandpa\nUncle' },
  wedding: { label: 'Wedding guests', msg: 'Thank you for coming', name: 'Saleem Andraws', base: '12 June 2026', names: 'Saleem\nMom\nDad\nSister\nBrother\nGrandma\nGrandpa\nUncle\nAunt\nFriend\nCousin\nBaby' },
  custom: { label: 'Your own words', msg: '', name: '', base: '', names: '' },
};

// ---------------------------------------------------------------- drawing helpers (mm, y down)
const TAU = Math.PI * 2;
const f = v => +v.toFixed(2);
const f1 = v => Math.round(v * 10) / 10;
const poly = pts => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
const rectD = (x0, y0, x1, y1) => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
const circPts = (cx, cy, r, n = 32) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(TAU * i / n), cy + r * Math.sin(TAU * i / n)]);
const disc = (cx, cy, r, n = 20) => poly(circPts(cx, cy, r, n));
const box = pts => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 }; };
// a heart about w wide and 0.9 w tall, centred (by its box) on (cx, cy), point down
function heartAt(cx, cy, w, n = 72) {
  const k = w / 32, p = [];
  for (let i = 0; i < n; i++) { const t = TAU * i / n; p.push([k * 16 * Math.sin(t) ** 3, -k * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]); }
  const b = box(p);
  return p.map(([x, y]) => [cx + x - (b.x0 + b.x1) / 2, cy + y - (b.y0 + b.y1) / 2]);
}
// a thin engraved line just inside a heart (a ring: outer one way round, inner the other)
function heartLine(cx, cy, w, lw) {
  const a = heartAt(cx, cy, w * 0.86, 60), b = heartAt(cx, cy, w * 0.86 - 2.2 * lw, 60).reverse();
  return poly(a) + poly(b);
}
function roundRectPts(x0, y0, x1, y1, r, n = 10) {
  r = Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2);
  const c = [[x1 - r, y0 + r, -Math.PI / 2], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, Math.PI / 2], [x0 + r, y0 + r, Math.PI]], out = [];
  for (const [cx, cy, a0] of c) for (let i = 0; i <= n; i++) { const a = a0 + Math.PI / 2 * i / n; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return out;
}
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
// a scroll: leaves p heading along angle a, then winds in (dir 1 turns clockwise on screen, -1 the other way)
function curl(p, a, r, turns, dir, n = 30) {
  const c = [p[0] + Math.cos(a + dir * Math.PI / 2) * r, p[1] + Math.sin(a + dir * Math.PI / 2) * r], out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, ang = a - dir * Math.PI / 2 + dir * t * turns * TAU, rr = r * (1 - 0.72 * t);
    out.push([c[0] + rr * Math.cos(ang), c[1] + rr * Math.sin(ang)]);
  }
  return out;
}
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// One firm piece: wherever shaving ~1 mm off every edge splits the wood (a loose bit, or a bit on a neck thinner
// than about 2 mm), add a 3.2 mm bar from the bit's thickest point to the nearest other wood.
function joinFirm(m, W, H, res) {
  m = removeSmall(m, W, H, 3 * res * res);
  m = joinPass(m, W, H, res, 1.1 * res, 0.03 * res * res);
  m = joinPass(m, W, H, res, 0.9 * res, 0.3 * res * res);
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
  return sc === 'Syrc' ? 'syrE' : sc === 'Arab' ? (FONTS.naskh ? 'naskh' : 'amiri') : (FONTS[font] ? font : 'lobster');
}
async function shapeText(ctx, s, font, notes) {
  if (!s || !ctx.text) return null;
  try { const r = await ctx.text(s, fontFor(s, font)); return r?.d?.length ? { d: r.d, b: r.bbox || bboxOf(r.d) } : null; } catch (e) { notes.push('The words could not be shaped: ' + e.message); return null; }
}
// fit one line into a box, centred, keeping its shape; never taller than maxH
function fitInto(r, x0, y0, x1, y1, maxH = Infinity) {
  const k = Math.min((x1 - x0) / r.b.w, (y1 - y0) / r.b.h, maxH / r.b.h);
  return { ds: moveD(r.d, (x0 + x1) / 2 - (r.b.x0 + r.b.w / 2) * k, (y0 + y1) / 2 - (r.b.y0 + r.b.h / 2) * k, k), w: r.b.w * k, h: r.b.h * k };
}
// a long message with no line break: split at the space nearest the middle
function splitMsg(s) {
  const lines = String(s || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 3);
  if (lines.length !== 1 || lines[0].length < 13 || !lines[0].includes(' ')) return lines;
  const m = lines[0].length / 2; let at = -1;
  for (let i = 0; i < lines[0].length; i++) if (lines[0][i] === ' ' && (at < 0 || Math.abs(i - m) < Math.abs(at - m))) at = i;
  return [lines[0].slice(0, at), lines[0].slice(at + 1)];
}
function traced(layers, opts) { const c = compose(layers, opts); return c.d ? moveD([c.d], -c.dx, -c.dy)[0] : ''; }

// ---------------------------------------------------------------- the layout (in units: the big heart is 1 wide)
// Name hearts sit on one ring around the big heart (up to 9), the rest on a second, wider ring over the top.
const RING1 = { rx: 1.12, ry: 1.02, cy: 0, maxA: 2.2 }, RING2 = { rx: 1.66, ry: 1.5, cy: 0, maxA: 1.25 };
const ARM = { rx: 0.76, ry: 0.72, cy: 0.04 };
const ellAt = (e, a) => [e.rx * Math.sin(a), e.cy - e.ry * Math.cos(a)];
// n points spread along an ellipse, centred on the top, `gap` apart (in units along the curve), within ±maxA
function spread(e, n, gap, R, jitter) {
  if (!n) return [];
  const N = 400, s = [0]; // arc length from the top towards +a
  for (let i = 1; i <= N; i++) { const a0 = e.maxA * (i - 1) / N, a1 = e.maxA * i / N, p = ellAt(e, a0), q = ellAt(e, a1); s.push(s[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1])); }
  const half = s[N], g = n > 1 ? Math.min(gap, 2 * half / (n - 1)) : 0;
  const angAt = len => { const L = Math.abs(len); let i = 1; while (i < N && s[i] < L) i++; const a = e.maxA * (i - 1 + (L - s[i - 1]) / ((s[i] - s[i - 1]) || 1)) / N; return Math.sign(len) * a; };
  return Array.from({ length: n }, (_, i) => { const len = (i - (n - 1) / 2) * g + (jitter ? (R() - 0.5) * g * 0.22 : 0); const a = angAt(len); return { a, p: ellAt(e, a) }; });
}

// ================================================================ the parts
export async function hearttreeParts(opts = {}, ctx = {}) {
  const t = +opts.t || 3, kerf = opts.kerf ?? 0.1;
  const S = Math.max(180, Math.min(380, +opts.size || 300));
  const sym = opts.sym !== false, R = rng((+opts.seed || 7) * 7919 + 13);
  const baseStyle = HEARTTREE_BASES[opts.base] ? opts.base : 'scalloped';
  const font = opts.font || 'lobster', font2 = opts.font2 || 'cinzel';
  const notes = [], warnings = [], steps = [];
  let names = String(opts.names ?? '').split('\n').map(s => s.trim()).filter(Boolean);
  if (names.length > 16) { warnings.push(`Only the first 16 names fit (${names.length} were typed).`); names = names.slice(0, 16); }
  const N = names.length;

  // ---- where the hearts go (units)
  const n1 = Math.min(N, 9), n2 = N - n1;
  const big = N > 9;
  let hw = N <= 4 ? 0.46 : N <= 7 ? 0.42 : 0.38; // name heart width, units
  const r1 = spread(RING1, n1, hw * (n1 <= 3 ? 2.1 : n1 <= 7 ? 1.7 : 1.2), R, !sym), r2 = spread(RING2, n2, hw * 1.22, R, !sym);
  const spots = [...r1.map(s => ({ ...s, ring: 1 })), ...r2.map(s => ({ ...s, ring: 2 }))];
  // shrink the hearts if neighbours would touch (a heart is about 1.12 w across its widest diagonal)
  let dmin = Infinity;
  for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) dmin = Math.min(dmin, Math.hypot(spots[i].p[0] - spots[j].p[0], (spots[i].p[1] - spots[j].p[1]) * 1.1));
  hw = Math.min(hw, dmin / 1.14);
  // the stand: trunk from the arms' foot down to the base line
  const forkY = ARM.cy + ARM.ry, yB = 1.4;
  // the whole tree's box in units, to set the scale: the height is S (the tab is extra, inside the base)
  const extent = spots.reduce((b, s) => ({ x: Math.max(b.x, Math.abs(s.p[0]) + hw * 0.56), y: Math.min(b.y, s.p[1] - hw * 0.5) }), { x: 0.9, y: -0.62 });
  const top = Math.min(extent.y, ARM.cy - ARM.ry - 0.16);
  const k = S / (yB - top); // mm per unit
  const X = u => u * k, Y = u => (u - top) * k; // units -> mm (top of the tree at y = 0, centre line x = 0)
  const P = ([x, y]) => [X(x), Y(y)];
  const gyB = Y(yB);
  const armW = Math.max(4.2, 0.05 * k), conW = Math.max(3.4, 0.034 * k), curlW = Math.max(3, 0.028 * k), curlW1 = Math.max(2.6, 0.02 * k);
  const hwMM = hw * k, CW = 1 * k;
  const heartC = [0, Y(0)];
  if (N && hwMM < 26) warnings.push(`The name hearts come out ${f1(hwMM)} mm wide: a bigger size, or fewer names, makes the names easier to read.`);

  const wood = [], keepOut = []; // keepOut: circles [x, y, r] that curls must not enter
  // big heart and name hearts
  const bigHeart = heartAt(heartC[0], heartC[1], CW);
  wood.push(poly(bigHeart));
  keepOut.push([heartC[0], heartC[1] - CW * 0.08, CW * 0.52]);
  const hearts = spots.map((s, i) => ({ c: P(s.p), a: s.a, ring: s.ring, name: names[i] }));
  for (const h of hearts) { wood.push(poly(heartAt(h.c[0], h.c[1], hwMM))); keepOut.push([h.c[0], h.c[1], hwMM * 0.58]); }

  // arms: from the top of the trunk, round each side of the big heart, ending in a curl near the top
  const armPts = side => {
    const pts = [], a0 = Math.PI - 0.05, a1 = 0.36;
    for (let i = 0; i <= 40; i++) { const a = a0 + (a1 - a0) * i / 40; const [x, y] = ellAt(ARM, a); pts.push(P([side * x, y])); }
    return pts;
  };
  const arms = { 1: armPts(1), [-1]: armPts(-1) };
  for (const side of [1, -1]) {
    const a = arms[side];
    wood.push(...stroke(a, armW * 1.15, armW * 0.85));
    const e = a[a.length - 1], b = a[a.length - 3], ang = Math.atan2(e[1] - b[1], e[0] - b[0]);
    wood.push(...stroke(curl(e, ang, 0.13 * k, 0.95, -side), armW * 0.85, curlW1));
  }
  // trunk: from the base line up to the big heart's point
  const tabW = Math.max(16, Math.min(40, 0.2 * k)), shoulder = Math.max(6, 0.06 * k), trunkW0 = tabW + 2 * shoulder;
  const tipY = heartC[1] + CW * 0.42;
  wood.push(...stroke(bez([0, gyB + trunkW0 * 0.3], [-0.04 * k, gyB - (gyB - tipY) * 0.35], [0.04 * k, gyB - (gyB - tipY) * 0.7], [0, tipY], 18), trunkW0, Math.max(armW * 1.6, 0.11 * k)));
  // roots: a scroll each side, lying on the base and curling up
  for (const side of [1, -1]) {
    const p0 = [side * trunkW0 * 0.3, gyB - 0.03 * k], p3 = [side * (trunkW0 * 0.5 + 0.2 * k), gyB - 0.04 * k];
    const root = bez(p0, [side * trunkW0 * 0.5, gyB - 0.005 * k], [p3[0] - side * 0.08 * k, gyB + 0.01 * k], p3, 12);
    wood.push(...stroke(root, trunkW0 * 0.32, curlW));
    wood.push(...stroke(curl(p3, -Math.PI / 2 + side * Math.PI / 2 - side * 0.5, 0.06 * k, 0.9, -side), curlW, curlW1));
  }
  // two scrolls springing from the trunk's sides, under the arms
  for (const side of [1, -1]) {
    const y = Y((forkY + yB) / 2 - 0.02), u = (gyB - y) / (gyB - tipY), half = (trunkW0 + (Math.max(armW * 1.6, 0.11 * k) - trunkW0) * u) / 2;
    const p = [side * (half - 1), y];
    wood.push(...stroke(curl(p, side > 0 ? -0.5 : Math.PI + 0.5, 0.075 * k, 1.05, side), curlW, curlW1));
  }

  // each name heart hangs from the nearest arm point (ring 1) or the nearest ring-1 heart (ring 2)
  const armAll = [...arms[1], ...arms[-1]];
  const clear = (pts, skip = -1) => pts.every(([x, y]) => keepOut.every(([cx, cy, r], i) => i === skip || Math.hypot(x - cx, y - cy) > r + curlW * 0.6));
  const curls = [];
  for (const [hi, h] of hearts.entries()) {
    let from;
    if (h.ring === 1) from = armAll.reduce((b, q) => Math.hypot(q[0] - h.c[0], q[1] - h.c[1]) < Math.hypot(b[0] - h.c[0], b[1] - h.c[1]) ? q : b);
    else from = hearts.filter(o => o.ring === 1).map(o => o.c).reduce((b, q) => Math.hypot(q[0] - h.c[0], q[1] - h.c[1]) < Math.hypot(b[0] - h.c[0], b[1] - h.c[1]) ? q : b, armAll[0]);
    const dx = h.c[0] - from[0], dy = h.c[1] - from[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    const side = sym ? (h.c[0] >= 0 ? 1 : -1) : (R() < 0.5 ? 1 : -1), bend = L * 0.22 * side;
    const con = bez(from, [from[0] + dx * 0.33 + nx * bend, from[1] + dy * 0.33 + ny * bend], [from[0] + dx * 0.66 - nx * bend, from[1] + dy * 0.66 - ny * bend], h.c, 14);
    wood.push(...stroke(con, conW, conW * 0.9));
    // a curl springing off the stalk, on the side with room
    const mid = con[5], ang = Math.atan2(con[6][1] - con[4][1], con[6][0] - con[4][0]);
    for (const s of sym ? [h.c[0] >= 0 ? 1 : -1, h.c[0] >= 0 ? -1 : 1] : [R() < 0.5 ? 1 : -1, 1]) {
      const c = curl(mid, ang + s * 0.9, Math.min(0.075 * k, L * 0.32), 1.05, -s);
      if (clear(c, -1)) { curls.push(c); keepOut.push([c[12][0], c[12][1], 0.05 * k]); break; }
    }
  }
  // more scrolls along the arms where there is room
  for (const side of [1, -1]) {
    const a = arms[side];
    for (const i of [8, 16, 24, 32]) {
      const p = a[i], q = a[i + 1], ang = Math.atan2(q[1] - p[1], q[0] - p[0]);
      for (const s of [-1, 1]) { // outward first (away from the big heart)
        const out = s * side;
        const c = curl(p, ang - out * 1.0 * side * side, 0.085 * k, 1.1, out);
        if (clear(c)) { curls.push(c); keepOut.push([c[12][0], c[12][1], 0.06 * k]); break; }
      }
    }
  }
  for (const c of curls) wood.push(...stroke(c, curlW, curlW1));

  // ---- the one-piece outline: everything joined, cut flat at the base line, the tab below
  const tab = rectD(-tabW / 2, gyB - 1, tabW / 2, gyB + t);
  const below = rectD(-S * 2, gyB, S * 2, gyB + S);
  const layers = [
    { add: wood },
    { sub: [below] },
    { fn: (m, C) => joinFirm(m, C.W, C.H, C.res) },
    { add: [tab] },
  ];
  const allB = bboxOf(wood);
  const res = Math.min(8, Math.max(4, Math.sqrt(3.2e6 / ((allB.w + 6) * (allB.h + 6)))));
  const d = traced(layers, { pad: 3, res, bridge: 3.2, minIsland: 1.5, minHole: 1.2, smooth: 0.2 });

  // ---- engraving: a line round each heart, names, the message
  const eng = [];
  eng.push(heartLine(heartC[0], heartC[1], CW, 0.35));
  const short = [];
  for (const h of hearts) {
    eng.push(heartLine(h.c[0], h.c[1], hwMM, 0.3));
    const r = await shapeText(ctx, h.name, font, notes); if (!r) continue;
    const w = hwMM, kx = h.name.length > 7 ? 0.31 : 0.27;
    const fit = fitInto(r, h.c[0] - w * kx, h.c[1] - w * 0.2, h.c[0] + w * kx, h.c[1] + w * 0.06);
    if (fit.h < 4) short.push(h.name);
    eng.push(...fit.ds);
  }
  if (short.length) warnings.push(`Some names come out small (under 4 mm tall): ${short.join(', ')}. A bigger size, or shorter names, helps.`);
  const msgLines = splitMsg(opts.msg), nameLine = String(opts.msgName || '').trim();
  const rows = [...msgLines.map(s => ({ s, font: font2, wt: 1 })), ...(nameLine ? [{ s: nameLine, font, wt: 1.35 }] : [])];
  if (rows.length) {
    const y0 = heartC[1] - CW * 0.26, y1 = heartC[1] + CW * 0.13, tot = rows.reduce((n, r) => n + r.wt, 0);
    let y = y0;
    for (const [i, row] of rows.entries()) {
      const hh = (y1 - y0) * row.wt / tot, mid = y + hh / 2, half = CW * (0.36 - 0.25 * Math.max(0, (mid - heartC[1] + CW * 0.1) / CW)); // narrower lower down
      const r = await shapeText(ctx, row.s, row.font, notes);
      if (r) eng.push(...fitInto(r, -half, y + hh * 0.1, half, y + hh * 0.9, CW * 0.13).ds);
      y += hh;
    }
  }

  // ---- the tree part (moved so its box starts at 0, 0)
  const tb = bboxOf([d]);
  const treeEng = moveD(eng, -tb.x0, -tb.y0);
  const tree = { name: 'tree', label: 'Heart tree (one piece)', w: f1(tb.w), h: f1(tb.h), cut: moveD([d], -tb.x0, -tb.y0), eng: treeEng, score: [], main: true };
  const tabAt = [f1(-tb.x0), f1(gyB - tb.y0)]; // centre of the tab's top, in the part

  // ---- the base: a plate with a slot for the tab, and an engraved line in front of it
  const BW = Math.max(tabW + 70, Math.min(tb.w * 0.62, 0.7 * S)), BD = Math.max(55, Math.min(100, S * 0.24));
  const slotL = tabW + 0.2 - kerf, slotW = t + 0.2 - kerf, slotCy = BD * 0.36; // drawn; the kerf opens it to tab + 0.2
  let outline;
  if (baseStyle === 'rounded') outline = roundRectPts(0, 0, BW, BD, BD / 2, 16);
  else if (baseStyle === 'plain') outline = roundRectPts(0, 0, BW, BD, 6, 8);
  else {
    // scallops: the soft rectangle's edge pushed out in a row of round bumps
    const pts = roundRectPts(5, 5, BW - 5, BD - 5, 10, 10), dense = [];
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.8)); for (let j = 0; j < n; j++) dense.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); }
    let L = 0; const acc = [0]; for (let i = 1; i < dense.length; i++) { L += Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]); acc.push(L); }
    const bumps = Math.max(10, Math.round(L / 22)), lam = L / bumps;
    outline = dense.map((p, i) => {
      const q = dense[(i + 1) % dense.length], o = dense[(i - 1 + dense.length) % dense.length], tx = q[0] - o[0], ty = q[1] - o[1], l = Math.hypot(tx, ty) || 1;
      const out = 5 * Math.abs(Math.sin(Math.PI * acc[i] / lam)) ** 0.6; // round bumps, a nick between them
      return [p[0] + ty / l * out, p[1] - tx / l * out];
    });
    const ob = box(outline); outline = outline.map(([x, y]) => [x - ob.x0, y - ob.y0]);
  }
  const ob = box(outline), BWr = ob.w, BDr = ob.h;
  const slot = rectD(BWr / 2 - slotL / 2, slotCy - slotW / 2, BWr / 2 + slotL / 2, slotCy + slotW / 2);
  const baseEng = [];
  const bt = String(opts.baseText ?? '').trim();
  if (bt) {
    const r = await shapeText(ctx, bt, font2, notes);
    if (r) {
      const y0 = slotCy + slotW / 2 + 6, y1 = BDr - (baseStyle === 'scalloped' ? 11 : 7), x0 = BWr * (baseStyle === 'rounded' ? 0.22 : 0.17);
      const fit = fitInto(r, x0, y0, BWr - x0, y1, 14);
      baseEng.push(...fit.ds);
      // a small heart each side of the words
      const hy = (y0 + y1) / 2, hs = Math.min(9, (y1 - y0) * 0.7);
      for (const s of [-1, 1]) baseEng.push(poly(heartAt(BWr / 2 + s * (fit.w / 2 + hs * 0.9), hy, hs, 40)));
    }
  }
  const base = { name: 'base', label: 'Base with slot', w: f1(BWr), h: f1(BDr), cut: [poly(outline), slot], eng: baseEng, score: [] };

  if (tb.w > 400 || tb.h > 400) warnings.push(`The tree is ${f1(tb.w)} × ${f1(tb.h)} mm, bigger than the 400 × 400 mm bed: choose a smaller size.`);
  if (!N) notes.push('No names were typed: the tree has only the big heart. Type one name per line (up to 16) for the small hearts.');
  notes.push(`Cut both pieces from ${f1(t)} mm wood. The tab under the trunk is ${f1(tabW)} mm wide and the slot is drawn ${f1(slotL)} × ${f1(slotW)} mm, so with the laser's kerf it opens to ${f1(tabW + 0.2)} × ${f1(t + 0.2)} mm.`);
  notes.push('Check the spelling of every name and line before cutting, above all names typed in Arabic or Sureth.');
  steps.push(
    'Lift the tree out of the sheet gently: the curls and the stalks of the hearts are thin.',
    'Push the tab under the trunk down into the slot of the base, with the words on the base at the front, until the trunk sits flat on the base.',
    'If it should stay together, put a drop of wood glue in the slot first and let it dry standing up.',
  );
  const view = { kind: 'stand', t, front: 'tree', base: 'base', tab: tabAt, slot: [f1(BWr / 2), f1(slotCy)] };
  const sizeText = `${f1(tb.w)} × ${f1(tb.h)} mm heart tree, ${N} name${N === 1 ? '' : 's'}, base ${f1(BWr)} × ${f1(BDr)} mm`;
  return { parts: [tree, base], notes, warnings, steps, sizeText, view, title: 'Swirl heart tree stand' };
}

// shared with keepsakes.js
export const HT_HELPERS = { heartAt, heartLine, stroke, curl, bez, rng, joinFirm, shapeText, fitInto, splitMsg, traced, roundRectPts, poly, rectD, disc, box };
