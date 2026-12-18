// Place cards, favor tags, drink markers, bookmarks, badges, gift-card sleeves, desk name plates,
// clinic staff badges and kids' door signs. Every shape is drawn here as our own code (ideas only, nothing traced).
// Names are engraved on solid pieces, so every piece comes out of the laser in one piece; see-through patterns
// are cut as holes kept at least 2 mm from each other and from the edge.
// tags2Parts() returns raw project parts for finishProject() in core/projects.js. All units are mm, y down.
import { D } from './shapes.js';
import { moveD } from './geom.js';
import { bboxOf, FONTS } from './text.js';
import { fitArt } from './templates.js';

export const TAGS2_KINDS = {
  place: 'Place card (in a base or on a glass)',
  luggage: 'Heart favor tag with names and date',
  drink: 'Glass rim drink markers',
  bookmark: 'Bookmark with a see-through pattern',
  badge: 'Graduation / proud parent badge',
  sleeve: 'Gift card or money sleeve (bendy fold)',
  plate: 'Desk name plate (triangle)',
  staff: 'Clinic staff name badge',
  door: "Kids' door name sign with animals",
};
export const TAGS2_DEFAULTS = {
  place: { size: 80, min: 50, max: 160, sizeLabel: 'Card width (mm)', line: '' },
  luggage: { size: 60, min: 40, max: 120, sizeLabel: 'Heart width (mm)', line: '14.12.2026' },
  drink: { size: 40, min: 30, max: 70, sizeLabel: 'Marker width (mm)', line: '' },
  bookmark: { size: 150, min: 110, max: 220, sizeLabel: 'Bookmark length (mm)', line: '' },
  badge: { size: 60, min: 40, max: 100, sizeLabel: 'Badge width (mm)', line: 'Class of 2027' },
  sleeve: { size: 96, min: 80, max: 180, sizeLabel: 'Sleeve width (mm)', line: 'For you' },
  plate: { size: 160, min: 90, max: 300, sizeLabel: 'Plate length (mm)', line: 'Dentist' },
  staff: { size: 76, min: 60, max: 110, sizeLabel: 'Badge width (mm)', line: 'Dental nurse' },
  door: { size: 220, min: 140, max: 380, sizeLabel: 'Sign width (mm)', line: '' },
};
export const TAGS2_FRAMES = { heart: 'Heart', leaf: 'Leaf', arch: 'Arch', plain: 'Rounded card' };
export const TAGS2_HOW = { base: 'Stands in a slotted base', glass: 'Slot to sit on a glass rim', flat: 'Flat (lies on the plate)' };
export const TAGS2_PATTERNS = { paws: 'Paw prints', flowers: 'Flowers', stars: 'Stars', crosses: 'Crosses', hearts: 'Hearts' };
export const TAGS2_ANIMALS = { mix: 'Bear and bunny', bear: 'Bears', bunny: 'Bunnies', cat: 'Cats' };
export const TAGS2_SHAPES = { circle: 'Circle', heart: 'Heart' };

// ---------------- point helpers ----------------
const TAU = Math.PI * 2;
const circ = (cx, cy, r, n = 40) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(TAU * i / n), cy + r * Math.sin(TAU * i / n)]);
const ell = (cx, cy, rx, ry, a = 0, n = 40) => Array.from({ length: n }, (_, i) => { const t = TAU * i / n, x = rx * Math.cos(t), y = ry * Math.sin(t); return [cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a)]; });
const move = (pts, dx, dy, s = 1) => pts.map(([x, y]) => [x * s + dx, y * s + dy]);
const area = r => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
function rrect(x0, y0, x1, y1, r, n = 8) {
  r = Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2);
  const c = [[x1 - r, y0 + r, -Math.PI / 2], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, Math.PI / 2], [x0 + r, y0 + r, Math.PI]], pts = [];
  for (const [cx, cy, a0] of c) for (let i = 0; i <= n; i++) { const a = a0 + Math.PI / 2 * i / n; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return pts;
}
// an inner copy for an engraved border: scaled for hearts and leaves (sharp tips), offset for the rest
function inset(pts, d, scale) {
  if (!scale) return offsetPoly(pts, -d);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, kx = (x1 - x0 - 2 * d) / (x1 - x0), ky = (y1 - y0 - 2.6 * d) / (y1 - y0);
  return pts.map(([x, y]) => [cx + (x - cx) * kx, cy + (y - cy) * ky + d * 0.3]);
}
function offsetPoly(pts, d) {
  const s = Math.sign(area(pts)) || 1, n = pts.length, N = [];
  for (let i = 0; i < n; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % n], L = Math.hypot(x1 - x0, y1 - y0) || 1; N.push([s * (y1 - y0) / L, -s * (x1 - x0) / L]); }
  return pts.map((p, i) => { const a = N[(i - 1 + n) % n], b = N[i], k = Math.max(0.3, 1 + a[0] * b[0] + a[1] * b[1]); return [p[0] + d * (a[0] + b[0]) / k, p[1] + d * (a[1] + b[1]) / k]; });
}
// heart of width W, top at y = 0
function heartPts(W, n = 90) {
  const raw = Array.from({ length: n }, (_, i) => { const t = TAU * i / n; return [16 * Math.sin(t) ** 3, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]; });
  const xs = raw.map(p => p[0]), ys = raw.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), k = W / (Math.max(...xs) - x0);
  return raw.map(([x, y]) => [(x - x0) * k, (y - y0) * k]);
}
const leafPts = (W, H, n = 60) => [...Array.from({ length: n + 1 }, (_, i) => { const x = W * i / n; return [x, H / 2 - H / 2 * Math.sin(Math.PI * i / n) ** 0.75]; }),
  ...Array.from({ length: n - 1 }, (_, i) => { const x = W * (n - 1 - i) / n; return [x, H / 2 + H / 2 * Math.sin(Math.PI * (n - 1 - i) / n) ** 0.75]; })];
function archPts(W, H, n = 30) {
  const r = W / 2, pts = [[W, H], [0, H]];
  for (let i = 0; i <= n; i++) { const a = Math.PI + Math.PI * i / n; pts.push([r + r * Math.cos(a), r + r * Math.sin(a)]); }
  return pts;
}
function starPts(cx, cy, R, r, k = 5) { return Array.from({ length: 2 * k }, (_, i) => { const a = -Math.PI / 2 + Math.PI * i / k, q = i % 2 ? r : R; return [cx + q * Math.cos(a), cy + q * Math.sin(a)]; }); }
const crossPts = (cx, cy, s) => { const a = s * 0.17, h = s / 2; return [[cx - a, cy - h], [cx + a, cy - h], [cx + a, cy - h * 0.38], [cx + h * 0.66, cy - h * 0.38], [cx + h * 0.66, cy + h * 0.0], [cx + a, cy], [cx + a, cy + h], [cx - a, cy + h], [cx - a, cy], [cx - h * 0.66, cy], [cx - h * 0.66, cy - h * 0.38], [cx - a, cy - h * 0.38]]; };
const flowerPts = (cx, cy, R, n = 80) => Array.from({ length: n }, (_, i) => { const t = TAU * i / n, r = R * (0.55 + 0.45 * Math.abs(Math.cos(2.5 * t))); return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; });
function chaikin(pts, it = 2) { for (let k = 0; k < it; k++) { const o = []; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; o.push([p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25], [p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75]); } pts = o; } return pts; }
// a molar tooth about 10 wide and 12 tall
const TOOTH = chaikin([[0.5, 2.5], [1.4, 0.6], [3.2, 0.1], [5, 1.0], [6.8, 0.1], [8.6, 0.6], [9.5, 2.5], [9.3, 5.5], [8.5, 8], [8.1, 11.4], [7.1, 12], [6.2, 10.5], [5.6, 7.9], [5, 7.6], [4.4, 7.9], [3.8, 10.5], [2.9, 12], [1.9, 11.4], [1.5, 8], [0.7, 5.5]]);
const toothAt = (x, y, w) => move(TOOTH, x, y, w / 10);

// ---------------- text ----------------
const AR = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/, SY = /[܀-ݏ]/, TRX = /[ğĞşŞıİ]/;
export function pickFont(s, font = 'lobster') {
  const sc = FONTS[font]?.script;
  if (SY.test(s)) return sc === 'Syrc' ? font : 'syriac';
  if (AR.test(s)) return sc === 'Arab' ? font : 'naskh';
  if (TRX.test(s) && ['lobster', 'alfa', 'cinzel'].includes(font)) return 'poppins';
  return FONTS[font] ? font : 'lobster';
}
// lines: [{ s, font, size }] stacked and fitted into rect; returns path strings
async function textIn(ctx, lines, rect) {
  const got = [];
  for (const l of lines) {
    if (!l.s || !l.s.trim()) continue;
    const r = await ctx.text(l.s.trim(), pickFont(l.s, l.font));
    const b = r.bbox || bboxOf(r.d); if (!b || !r.d?.length) continue;
    got.push({ d: r.d, b, k: (l.size || 100) / 100 });
  }
  if (!got.length) return [];
  const out = []; let y = 0;
  const wMax = Math.max(...got.map(g => g.b.w * g.k));
  got.forEach((g, i) => {
    if (i) y += 7 * Math.min(g.k, got[i - 1].k);
    out.push(...moveD(g.d, (wMax - g.b.w * g.k) / 2 - g.b.x0 * g.k, y - g.b.y0 * g.k, g.k)); y += g.b.h * g.k;
  });
  return fitArt(out, rect);
}
const names = s => String(s || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 40);

// ---------------- engraved animals (a face with see-through eyes, as one path) ----------------
function animal(kind, cx, cy, s) {
  const eye = (dx, dy, r) => circ(cx + dx * s, cy + dy * s, r * s, 20);
  if (kind === 'bunny') return [D(circ(cx, cy, 0.5 * s), eye(-0.17, -0.05, 0.07), eye(0.17, -0.05, 0.07), ell(cx, cy + 0.2 * s, 0.07 * s, 0.05 * s)), D(ell(cx - 0.2 * s, cy - 0.75 * s, 0.13 * s, 0.38 * s, -0.15)), D(ell(cx + 0.2 * s, cy - 0.75 * s, 0.13 * s, 0.38 * s, 0.15))];
  if (kind === 'cat') return [D(circ(cx, cy, 0.5 * s), ell(cx - 0.18 * s, cy - 0.04 * s, 0.06 * s, 0.1 * s), ell(cx + 0.18 * s, cy - 0.04 * s, 0.06 * s, 0.1 * s), [[cx - 0.06 * s, cy + 0.16 * s], [cx + 0.06 * s, cy + 0.16 * s], [cx, cy + 0.24 * s]]),
    D([[cx - 0.46 * s, cy - 0.15 * s], [cx - 0.42 * s, cy - 0.78 * s], [cx - 0.08 * s, cy - 0.45 * s]]), D([[cx + 0.46 * s, cy - 0.15 * s], [cx + 0.42 * s, cy - 0.78 * s], [cx + 0.08 * s, cy - 0.45 * s]])];
  return [D(circ(cx, cy, 0.5 * s), eye(-0.18, -0.08, 0.07), eye(0.18, -0.08, 0.07), ell(cx, cy + 0.17 * s, 0.1 * s, 0.07 * s)), D(circ(cx - 0.38 * s, cy - 0.38 * s, 0.18 * s)), D(circ(cx + 0.38 * s, cy - 0.38 * s, 0.18 * s))];
}

// ---------------- see-through patterns (holes, kept 2 mm apart) ----------------
function patternHoles(kind, rect, cell) {
  const holes = [], cols = Math.max(1, Math.floor((rect.x1 - rect.x0) / cell)), rows = Math.max(1, Math.floor((rect.y1 - rect.y0) / cell));
  const ox = rect.x0 + ((rect.x1 - rect.x0) - cols * cell) / 2 + cell / 2, oy = rect.y0 + ((rect.y1 - rect.y0) - rows * cell) / 2 + cell / 2;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = ox + i * cell + (j % 2 ? cell * 0.18 : -cell * 0.18), y = oy + j * cell, s = cell * 0.62;
    if (kind === 'paws') {
      const k = cell * 0.8 / 16, rot = (j % 2 ? 0.35 : -0.35), R = ([px, py]) => [x + (px * Math.cos(rot) - py * Math.sin(rot)) * k, y + (px * Math.sin(rot) + py * Math.cos(rot)) * k];
      holes.push(ell(0, 3, 4.6, 3.8).map(R));
      for (const [tx, ty] of [[-6.6, -3], [-2.8, -7.6], [2.8, -7.6], [6.6, -3]]) holes.push(circ(tx, ty, 1.8, 20).map(R));
    } else if (kind === 'flowers') holes.push(flowerPts(x, y, s / 2));
    else if (kind === 'stars') holes.push(starPts(x, y, s / 2, s / 4.2));
    else if (kind === 'crosses') holes.push(crossPts(x, y, s));
    else holes.push(move(heartPts(s * 0.9), x - s * 0.45, y - s * 0.4));
  }
  return holes;
}

// ---------------- the kinds ----------------
async function placeCard(o, ctx, name, i) {
  const W = o.size, frame = o.frame || 'heart', how = o.how || 'base', t = o.t, parts = [];
  let pts, safe;
  if (frame === 'heart') { pts = heartPts(W); const H = Math.max(...pts.map(p => p[1])); safe = { x0: W * 0.2, y0: H * 0.24, x1: W * 0.8, y1: H * 0.56 }; }
  else if (frame === 'leaf') { const H = W * 0.5; pts = leafPts(W, H); safe = { x0: W * 0.18, y0: H * 0.3, x1: W * 0.82, y1: H * 0.7 }; }
  else if (frame === 'arch') { const H = W * 0.75; pts = archPts(W, H); safe = { x0: W * 0.14, y0: W * 0.3, x1: W * 0.86, y1: H - 7 }; }
  else { const H = W * 0.56; pts = rrect(0, 0, W, H, 5); safe = { x0: W * 0.1, y0: H * 0.2, x1: W * 0.9, y1: H * 0.8 }; }
  const H = Math.max(...pts.map(p => p[1]));
  const cutUnion = [D(pts)], cut = [];
  const sc = frame === 'heart' || frame === 'leaf';
  const eng = [D(inset(pts, 2.6, sc), inset(pts, 3.3, sc)), ...await textIn(ctx, [{ s: name, font: o.font, size: 100 }, { s: o.line, font: o.font2, size: 42 }], safe)];
  let h = H;
  const footless = frame === 'heart' || frame === 'leaf';
  if (how === 'base') {
    const tw = Math.min(26, W * 0.32), th = 6;
    cutUnion.push(D([[W / 2 - tw / 2, H - (footless ? 6 : 1)], [W / 2 + tw / 2, H - (footless ? 6 : 1)], [W / 2 + tw / 2, H + th], [W / 2 - tw / 2, H + th]]));
    h = H + th;
    const BW = Math.max(tw + 24, W * 0.7), BH = 20;
    parts.push({ name: `place-${i + 1}`, label: `${name}, place card`, w: W, h, cutUnion, cut, eng, main: i === 0, res: 14 });
    parts.push({ name: `base-${i + 1}`, label: `${name}, base`, w: BW, h: BH, cut: [D(rrect(0, 0, BW, BH, BH / 2)), D([[BW / 2 - (tw + 0.4) / 2, BH / 2 - t / 2], [BW / 2 + (tw + 0.4) / 2, BH / 2 - t / 2], [BW / 2 + (tw + 0.4) / 2, BH / 2 + t / 2], [BW / 2 - (tw + 0.4) / 2, BH / 2 + t / 2]])], res: 14 });
    return parts;
  }
  if (how === 'glass') {
    // a bar at the bottom with the slot that sits over the glass rim
    const bw = Math.min(W * 0.7, 46), bh = 16, s = 3.4, dep = 10, x0 = W / 2 - bw / 2, top = H - (footless ? 7 : 4), sx = x0 + bw * 0.3;
    const bar = [[x0, top], [x0 + bw, top], [x0 + bw, top + bh], [sx + s / 2 + 2.5, top + bh], [sx + s / 2, top + bh - 2.5],
      ...Array.from({ length: 9 }, (_, k) => { const a = Math.PI * k / 8; return [sx + s / 2 * Math.cos(a), top + bh - dep + s / 2 - s / 2 * Math.sin(a)]; }),
      [sx - s / 2, top + bh - 2.5], [sx - s / 2 - 2.5, top + bh], [x0, top + bh]];
    cutUnion.push(D(bar)); h = top + bh;
  }
  parts.push({ name: `place-${i + 1}`, label: `${name}, place card`, w: W, h, cutUnion, cut, eng, main: i === 0, res: 14 });
  return parts;
}
async function luggage(o, ctx, name, i) {
  const W = o.size, pts = heartPts(W), H = Math.max(...pts.map(p => p[1]));
  const hole = [W * 0.27, H * 0.2];
  const eng = [D(inset(pts, 2.4, true), inset(pts, 3, true)), ...await textIn(ctx, [{ s: name, font: o.font, size: 100 }, { s: o.line, font: o.font2, size: 55 }], { x0: W * 0.13, y0: H * 0.3, x1: W * 0.87, y1: H * 0.62 })];
  return [{ name: `favor-${i + 1}`, label: `${name}, favor tag`, w: W, h: H, cutUnion: [D(pts)], cut: [D(circ(hole[0], hole[1], 2.2, 24))], eng, hang: hole, main: i === 0, res: 14 }];
}
// a slot (width s, depth dep) going up from the flat bottom y = yb, centred at cx; left to right along the bottom
const slotUp = (cx, yb, s, dep) => [[cx + s / 2 + 1.5, yb], [cx + s / 2, yb - 1.5],
  ...Array.from({ length: 9 }, (_, k) => { const a = Math.PI * k / 8; return [cx + s / 2 * Math.cos(a), yb - dep + s / 2 - s / 2 * Math.sin(a)]; }), [cx - s / 2, yb - 1.5], [cx - s / 2 - 1.5, yb]];
async function drink(o, ctx, name, i) {
  const W = o.size, s = 3.4, dep = Math.min(12, W * 0.3), cx = W / 2;
  let ring, safe, H;
  if (o.shape === 'heart') {
    const pts = heartPts(W, 120); H = Math.max(...pts.map(p => p[1]));
    const yb = H - W * 0.12, keep = pts.map((p, k) => [p, k]).filter(([p]) => p[1] < yb);
    // heartPts runs right side down to the tip, then the left side up: split where the index jumps
    let cutAt = keep.findIndex(([, k], j) => j && k - keep[j - 1][1] > 1);
    const right = keep.slice(0, cutAt).map(q => q[0]), left = keep.slice(cutAt).map(q => q[0]);
    ring = [...right, [right.at(-1)[0], yb], ...slotUp(cx, yb, s, dep).reverse(), [left[0][0], yb], ...left];
    H = yb; safe = { x0: W * 0.2, y0: H * 0.2, x1: W * 0.8, y1: H - dep - 3 };
  } else {
    const R = W / 2, d = Math.asin((s / 2 + 3) / R), yb = R + R * Math.cos(d), arc = [];
    for (let k = 0; k <= 80; k++) { const a = Math.PI / 2 + d + (TAU - 2 * d) * k / 80; arc.push([R + R * Math.cos(a), R + R * Math.sin(a)]); }
    ring = [...arc, ...slotUp(cx, yb, s, dep)];
    H = yb; safe = { x0: W * 0.14, y0: W * 0.2, x1: W * 0.86, y1: Math.min(W * 0.6, yb - dep - 2) };
  }
  const eng = await textIn(ctx, [{ s: name, font: o.font, size: 100 }], safe);
  return [{ name: `marker-${i + 1}`, label: `${name}, drink marker`, w: W, h: H, cutUnion: [D(ring)], cut: [], eng, main: i === 0, res: 16 }];
}
const arcPts = (cx, cy, r, a0, a1, n = 8) => Array.from({ length: n + 1 }, (_, k) => { const a = a0 + (a1 - a0) * k / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
async function bookmark(o, ctx, name, i) {
  const L = o.size, W = Math.round(L * 0.27), r = 6;
  const outline = [...arcPts(W - r, r, r, -Math.PI / 2, 0), [W, L], [W / 2, L - 10], [0, L], ...arcPts(r, r, r, Math.PI, 1.5 * Math.PI)];
  const hole = [W / 2, 8];
  const pat = o.pattern || 'paws', holes = patternHoles(pat, { x0: 4, y0: 15, x1: W - 4, y1: L * 0.55 }, pat === 'paws' ? Math.min(W - 8, 22) : Math.min(W - 8, 15));
  const eng = await textIn(ctx, [{ s: name, font: o.font, size: 100 }, { s: o.line, font: o.font2, size: 45 }], { x0: 4.5, y0: L * 0.6, x1: W - 4.5, y1: L - 16 });
  return [{ name: `bookmark-${i + 1}`, label: `${name}, bookmark`, w: W, h: L, cutUnion: [D(outline)], cut: [D(circ(hole[0], hole[1], 2.6, 24)), ...holes.map(h => D(h))], eng, hang: hole, main: i === 0, res: 14 }];
}
async function badge(o, ctx, name, i) {
  const W = o.size, R = W / 2, cap = [[R - 0.32 * R, 0.33 * R], [R, 0.18 * R], [R + 0.32 * R, 0.33 * R], [R, 0.48 * R]];
  const capBody = [[R - 0.18 * R, 0.4 * R], [R + 0.18 * R, 0.4 * R], [R + 0.18 * R, 0.53 * R], [R - 0.18 * R, 0.53 * R]];
  const eng = [D(circ(R, R, R - 2.5, 90), circ(R, R, R - 3.3, 90)), D(cap), D(capBody), D(move(starPts(0, 0, 1, 0.45), R * 0.4, R * 1.45, R * 0.09)), D(move(starPts(0, 0, 1, 0.45), R * 1.6, R * 1.45, R * 0.09)),
    ...await textIn(ctx, [{ s: name, font: o.font, size: 100 }, { s: o.line, font: o.font2, size: 42 }], { x0: R * 0.3, y0: R * 0.66, x1: R * 1.7, y1: R * 1.32 })];
  // two slots near the top for a ribbon or a brooch pin
  const sw = Math.min(9, R * 0.26), sh = 2, sy = R - Math.sqrt(R * R - (R * 0.5 + sw / 2) ** 2) + 2.6;
  const slot = cx => D([[cx - sw / 2, sy], [cx + sw / 2, sy], [cx + sw / 2, sy + sh], [cx - sw / 2, sy + sh]]);
  return [{ name: `badge-${i + 1}`, label: `${name}, badge`, w: W, h: W, cutUnion: [D(circ(R, R, R, 120))], cut: [slot(R - R * 0.5), slot(R + R * 0.5)], eng, main: i === 0, res: 14 }];
}
async function sleeve(o, ctx, name, i) {
  const W = o.size, F = Math.round(W * 0.64), Hz = 24, H = 2 * F + Hz, nr = 9;
  // thumb notch in the top (front) edge, then the rest of the outline
  const notch = Array.from({ length: 17 }, (_, k) => { const a = Math.PI - Math.PI * k / 16; return [W / 2 + nr * Math.cos(a), nr * Math.sin(a)]; });
  const ring = [[0, 0], ...notch, [W, 0], [W, H], [0, H]];
  // bendy fold: staggered open lines 2 mm apart, keeping 3 mm of wood at both sides
  const cut = [], seg = 18, gap = 4;
  for (let y = F + 2, row = 0; y <= F + Hz - 2 + 0.01; y += 2, row++)
    for (let x = row % 2 ? 3 : 3 - (seg + gap) / 2; x < W - 3; x += seg + gap) {
      const a = Math.max(3, x), b = Math.min(W - 3, x + seg);
      if (b - a > 2) cut.push(`M${a.toFixed(2)} ${y.toFixed(2)}L${b.toFixed(2)} ${y.toFixed(2)}`);
    }
  const holes = [[8, 7], [W - 8, 7], [8, H - 7], [W - 8, H - 7]].map(([x, y]) => D(circ(x, y, 1.8, 20)));
  const eng = [D(rrect(4, 4 + nr, W - 4, F - 4, 3), rrect(4.7, 4.7 + nr, W - 4.7, F - 4.7, 2.5)), ...await textIn(ctx, [{ s: o.line || 'For you', font: o.font, size: 100 }, { s: name, font: o.font2, size: 48 }], { x0: 10, y0: nr + 8, x1: W - 10, y1: F - 9 })];
  return [{ name: `sleeve-${i + 1}`, label: `${name || o.line}, card sleeve`, w: W, h: H, cutUnion: [D(ring)], cut: [...holes, ...cut], eng, main: i === 0, res: 12 }];
}
async function plate(o, ctx, name, i) {
  const L = o.size, a = Math.round(Math.max(36, Math.min(70, L * 0.3))), t = o.t, tw = Math.round(a * 0.4), fw = +(a - 2 * Math.sqrt(3) * t).toFixed(2), lip = 5;
  const face = (nm, label, eng) => {
    const pts = [[0, 0], [L, 0], [L, fw / 2 - tw / 2], [L + t, fw / 2 - tw / 2], [L + t, fw / 2 + tw / 2], [L, fw / 2 + tw / 2], [L, fw], [0, fw], [0, fw / 2 + tw / 2], [-t, fw / 2 + tw / 2], [-t, fw / 2 - tw / 2], [0, fw / 2 - tw / 2]];
    return { name: nm, label, w: L + 2 * t, h: fw, cut: [D(move(pts, t, 0))], eng: eng ? moveD(eng, t, 0) : [], res: 12 };
  };
  const front = await textIn(ctx, [{ s: name, font: o.font, size: 100 }], { x0: 8, y0: fw * 0.18, x1: L - 8, y1: fw * 0.82 });
  const back = o.line ? await textIn(ctx, [{ s: name, font: o.font, size: 100 }, { s: o.line, font: o.font2, size: 50 }], { x0: 8, y0: fw * 0.12, x1: L - 8, y1: fw * 0.88 }) : front;
  // end caps: a bigger triangle with a slot for each face's tab (the faces' outer sides make a triangle of side a)
  const rIn = a / (2 * Math.sqrt(3)), rMid = rIn - t / 2, rCap = rIn + lip;
  const tri = [0, 1, 2].map(k => { const g = -Math.PI / 2 + k * TAU / 3; return [2 * rCap * Math.cos(g), 2 * rCap * Math.sin(g)]; });
  const slots = [0, 1, 2].map(k => {
    const g = Math.PI / 2 + k * TAU / 3, nx = Math.cos(g), ny = Math.sin(g), tx = -ny, ty = nx, mx = nx * rMid, my = ny * rMid, hl = (tw + 0.4) / 2, hw = t / 2;
    return [[mx - tx * hl - nx * hw, my - ty * hl - ny * hw], [mx + tx * hl - nx * hw, my + ty * hl - ny * hw], [mx + tx * hl + nx * hw, my + ty * hl + ny * hw], [mx - tx * hl + nx * hw, my - ty * hl + ny * hw]];
  });
  const xs = tri.map(p => p[0]), ys = tri.map(p => p[1]), dx = -Math.min(...xs), dy = -Math.min(...ys);
  const cap = k => ({ name: `end-${k}-${i + 1}`, label: `${name}, end ${k}`, w: Math.max(...xs) + dx, h: Math.max(...ys) + dy, cut: [D(move(tri, dx, dy)), ...slots.map(sl => D(move(sl, dx, dy)))], eng: [], res: 12 });
  return [{ ...face(`plate-front-${i + 1}`, `${name}, front`, front), main: i === 0 }, face(`plate-back-${i + 1}`, `${name}, back`, back), face(`plate-bottom-${i + 1}`, `${name}, bottom`, null), cap(1), cap(2)];
}
async function staff(o, ctx, name, i) {
  const W = o.size, H = Math.round(W * 0.38), pts = rrect(0, 0, W, H, 5);
  const tw = H * 0.62, tooth = toothAt(H * 0.18, (H - tw * 1.2) / 2, tw);
  const eng = [D(offsetPoly(pts, -2), offsetPoly(pts, -2.6)), D(tooth), ...await textIn(ctx, [{ s: name, font: o.font, size: 100 }, { s: o.line, font: o.font2, size: 52 }], { x0: H * 0.18 + tw + 4, y0: H * 0.2, x1: W - 5, y1: H * 0.8 })];
  return [{ name: `staff-${i + 1}`, label: `${name}, staff badge`, w: W, h: H, cutUnion: [D(pts)], cut: [], eng, main: i === 0, res: 14 }];
}
async function door(o, ctx, name, i) {
  const W = o.size, H = Math.round(W * 0.42), body = rrect(0, H * 0.22, W, H, 10), cutUnion = [D(body)];
  // a cloud top: bumps along the top edge
  const n = Math.max(4, Math.round(W / 45)), r = W / n * 0.62;
  for (let k = 0; k < n; k++) cutUnion.push(D(circ(W * (k + 0.5) / n, H * 0.22 + r * 0.35, r, 40)));
  const top = H * 0.22 + r * 0.35 - r;
  const pick = o.animal || 'mix', a1 = pick === 'mix' ? 'bear' : pick, a2 = pick === 'mix' ? 'bunny' : pick, s = H * 0.42;
  const eng = [...animal(a1, W * 0.13, H * 0.62, s), ...animal(a2, W * 0.87, H * 0.62, s),
    ...await textIn(ctx, [{ s: name, font: o.font, size: 100 }, { s: o.line, font: o.font2, size: 40 }], { x0: W * 0.26, y0: H * 0.32, x1: W * 0.74, y1: H * 0.86 })];
  const holes = [[W * 0.3, H * 0.3], [W * 0.7, H * 0.3]].map(([x, y]) => D(circ(x, y, 2.2, 24)));
  return [{ name: `door-${i + 1}`, label: `${name}, door sign`, w: W, h: H - top, cutUnion: moveD(cutUnion, 0, -top), cut: moveD(holes, 0, -top), eng: moveD(eng, 0, -top), main: i === 0, res: 10 }];
}

const MAKERS = { place: placeCard, luggage, drink, bookmark, badge, sleeve, plate, staff, door };
const STEPS = {
  place: how => how === 'base' ? ['Push each card\'s tab into the slot of its base. A drop of glue keeps it tight.'] : how === 'glass' ? ['Slide the slot over the rim of the glass.'] : ['Lay the card on the plate or napkin.'],
  luggage: () => ['Tie a ribbon or twine through the hole and onto the gift or jar.'],
  drink: () => ['Slide the slot over the rim of each glass.'],
  bookmark: () => ['Clean the small holes with a soft brush.', 'Tie a tassel or ribbon through the top hole.'],
  badge: () => ['Thread a ribbon through the two slots, or glue a brooch pin on the back.'],
  sleeve: () => ['Cut the bendy lines slowly so they stay clean.', 'Fold the bendy part gently, put the card or money inside, and tie a ribbon through the corner holes.'],
  plate: () => ['Push the tabs of the front, back and bottom into the slots of one end piece, then press the other end piece on.', 'A little wood glue in the slots makes it solid.'],
  staff: () => ['Glue a magnet or a brooch pin on the back.'],
  door: () => ['Paint or oil it, then hang it on the door with two small screws or a ribbon through the holes.'],
};

const NOUN = { place: 'place cards', luggage: 'favor tags', drink: 'drink markers', bookmark: 'bookmarks', badge: 'badges', sleeve: 'card sleeves', plate: 'desk name plates', staff: 'staff badges', door: 'door signs' };
export async function tags2Parts(opts = {}, ctx = {}) {
  const kind = MAKERS[opts.kind] ? opts.kind : 'place', def = TAGS2_DEFAULTS[kind];
  const o = { font: 'lobster', font2: 'cinzel', t: 3, kerf: 0.1, frame: 'heart', how: 'base', pattern: 'paws', animal: 'mix', shape: 'circle', ...opts, kind };
  if (o.line == null) o.line = def.line;
  o.size = Math.max(def.min, Math.min(def.max, +o.size || def.size));
  const notes = [];
  if (+opts.size && +opts.size !== o.size) notes.push(`${def.sizeLabel.replace(' (mm)', '')} kept between ${def.min} and ${def.max} mm.`);
  let list = names(o.names);
  if (!list.length) list = kind === 'sleeve' ? [''] : ['Name'];
  const parts = [];
  for (const [i, n] of list.entries()) parts.push(...await MAKERS[kind](o, ctx, n, i));
  if (parts.length && !parts.some(p => p.main)) parts[0].main = true;
  if (kind === 'place' && o.how === 'base') notes.push(`Each base has a slot ${(o.t + o.kerf).toFixed(1)} mm wide (wood ${o.t} mm + kerf ${o.kerf} mm) for the card's tab.`);
  if (kind === 'place' && o.how === 'glass' || kind === 'drink') notes.push('The slot is 3.4 mm wide, for a thin wine or water glass. Make it wider in the file for thick glasses.');
  if (kind === 'sleeve') notes.push('A bank card or gift card is 86 × 54 mm: the sleeve fits it with room to spare. Birch plywood bends best at the bendy lines.');
  if (kind === 'plate') notes.push('Front and back faces carry the name; the second line goes on the back. The end pieces hold the three faces in a triangle.');
  if (kind === 'bookmark') notes.push('The see-through pattern keeps at least 2 mm of wood between holes. 3 mm wood is sturdy; 1.5 to 2 mm plywood is lighter for a book.');
  notes.push('Names are engraved, so every piece is one piece. Type one name per line to make a set.');
  const count = list.filter(Boolean).length || 1;
  return { parts, notes, steps: STEPS[kind](o.how), sizeText: `<b>${count}</b> ${NOUN[kind]}, ${o.size} mm` };
}

// a few small pictures for the shape lists
export const TAGS2_MOTIFS = {
  tgTooth: { label: 'Tooth (clinic)', group: 'tags2', get d() { return [D(toothAt(0, 0, 100).map(([x, y]) => [x, y / 1.0]))]; } },
  tgPaw: { label: 'Paw print', group: 'tags2', get d() { return patternHoles('paws', { x0: 0, y0: 0, x1: 100, y1: 100 }, 100).map(h => D(h)); } },
  tgBear: { label: 'Bear face', group: 'tags2', get d() { return animal('bear', 50, 60, 80); } },
  tgBunny: { label: 'Bunny face', group: 'tags2', get d() { return animal('bunny', 50, 66, 64); } },
  tgCat: { label: 'Cat face', group: 'tags2', get d() { return animal('cat', 50, 60, 76); } },
  tgCap: { label: 'Graduation cap', group: 'tags2', get d() { return [D([[0, 30], [50, 10], [100, 30], [50, 50]]), D([[24, 40], [76, 40], [76, 62], [24, 62]]), D([[90, 32], [93, 32], [93, 70], [90, 70]])]; } },
};
export const TAGS2_GROUP = { tags2: 'Tags, badges and kids' };
