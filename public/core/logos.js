// Logos, badges and monograms, all drawn here as our own code (ideas only, nothing traced, no company's logo):
//  - a logo maker: initials or a name in a circle, double ring with words around it, shield, hexagon, rounded square
//    or laurel wreath, with a small symbol (tooth, star, crown, camera ...) and a tagline;
//  - split monograms: a big letter with a name banner across it and leaf sprigs at the banner ends;
//  - ornate monograms: a letter with swirls inside a scalloped frame;
//  - heart initial ornaments: a letter in a heart with swirls and a hanging loop;
//  - a sports club badge: a shield, pointed shield, round, crowned round or diamond badge with stripes, a ball,
//    stars, the club's initials, name and year (generic, for the user's own club; never a real club's crest).
// Two ways to make each: a solid piece with the words engraved, or cut out (letters cut through and joined to the
// frame by bridges at least 2.5 mm wide, so everything comes out of the laser in one piece).
// logosParts() returns raw project parts for finishProject() in core/projects.js. All units are mm, y down.
import { D } from './shapes.js';
import { moveD, parsePath, transformCmds, cmdsToD, flatten } from './geom.js';
import { bboxOf } from './text.js';
import { fitArt } from './templates.js';
import { clipD } from './frames.js';
import { WED_HELPERS } from './weddings.js';
import { pickFont } from './tags2.js';
import { cleanPaths } from './projects.js';

const { stroke, circ, heartPts, starPts, roundRect, offsetPoly, weldBridges, leaf, cb } = WED_HELPERS;
const TAU = Math.PI * 2;

export const LOGO_KINDS = {
  logo: 'Logo or badge (initials or a name)',
  split: 'Split monogram: letter with a name banner',
  ornate: 'Ornate monogram in a scalloped frame',
  heart: 'Heart initial ornament',
  badge: 'Sports club badge (your own club, with a stand)',
};
export const LOGO_DEFAULTS = {
  logo: { size: 100, min: 40, max: 380, label: 'Width (mm)' },
  split: { size: 160, min: 70, max: 380, label: 'Letter height (mm)' },
  ornate: { size: 120, min: 60, max: 380, label: 'Width (mm)' },
  heart: { size: 90, min: 50, max: 300, label: 'Heart width (mm)' },
  badge: { size: 120, min: 50, max: 360, label: 'Width (mm)' },
};
export const LOGO_SHAPES = { circle: 'Circle', ring: 'Double ring, words around it', shield: 'Shield', hexagon: 'Hexagon', square: 'Rounded square', laurel: 'Circle in a laurel wreath' };
export const LOGO_SYMBOLS = { none: 'No symbol', tooth: 'Tooth', molar: 'Tooth with a sparkle', star: 'Star', heart: 'Heart', cross: 'Cross', leaf: 'Leaf', crown: 'Crown', camera: 'Camera', scissors: 'Scissors', house: 'House' };
export const LOGO_HOW = { engrave: 'Solid piece, words engraved', cutout: 'Cut out: letters cut through and joined' };

// ---------------- small helpers ----------------
const move = (pts, dx, dy, s = 1) => pts.map(([x, y]) => [x * s + dx, y * s + dy]);
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
function chaikin(pts, it = 2) { for (let k = 0; k < it; k++) { const o = []; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; o.push([p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25], [p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75]); } pts = o; } return pts; }
// scale a shape about its box centre so its edge moves in by about d (for hearts and scallops with tips)
function shrink(pts, d) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, kx = (x1 - x0 - 2 * d) / (x1 - x0), ky = (y1 - y0 - 2.4 * d) / (y1 - y0);
  return pts.map(([x, y]) => [cx + (x - cx) * kx, cy + (y - cy) * ky + d * 0.25]);
}
// a spiral curl from `from`, winding inwards around c, ending in a small ball
function curl(from, c, turns, dir, w0, w1) {
  const r0 = Math.hypot(from[0] - c[0], from[1] - c[1]), a0 = Math.atan2(from[1] - c[1], from[0] - c[0]), n = Math.ceil(40 * turns), pts = [];
  for (let i = 0; i <= n; i++) { const u = i / n, a = a0 + dir * TAU * turns * u, r = r0 * (1 - 0.72 * u); pts.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); }
  return [...stroke(pts, w0, w1), D(circ(pts[n][0], pts[n][1], w1 * 1.1, 16))];
}
// a thin band round every outline, so small cut-out letters keep strokes thick enough to cut and join
const bolden = (ds, mm) => [...ds, ...ds.flatMap(d => flatten(parsePath(d), 0.05).filter(r => r.length > 2).flatMap(r => stroke([...r, r[0], r[1]], mm, mm, false)))];
const mirrorDs = (ds, m) => ds.map(d => cmdsToD(transformCmds(parsePath(d), [-1, 0, 0, 1, 2 * m, 0])));
const flipYDs = (ds, m) => ds.map(d => cmdsToD(transformCmds(parsePath(d), [1, 0, 0, -1, 0, 2 * m])));

// ---------------- symbols, each in a 100 × 100 box ----------------
const TOOTH = chaikin([[0.5, 2.5], [1.4, 0.6], [3.2, 0.1], [5, 1.0], [6.8, 0.1], [8.6, 0.6], [9.5, 2.5], [9.3, 5.5], [8.5, 8], [8.1, 11.4], [7.1, 12], [6.2, 10.5], [5.6, 7.9], [5, 7.6], [4.4, 7.9], [3.8, 10.5], [2.9, 12], [1.9, 11.4], [1.5, 8], [0.7, 5.5]]);
const SYMBOLS = {
  tooth: () => [D(move(TOOTH, 9, 0, 8.3))],
  molar: () => [D(move(TOOTH, 2, 18, 6.8)), D(starPts(80, 20, 20, 5.5, 4)), D(starPts(93, 46, 8, 2.4, 4))],
  star: () => [D(starPts(50, 53, 50, 21))],
  heart: () => [D(heartPts(50, 5, 100))],
  cross: () => [D([[40, 0], [60, 0], [60, 26], [84, 26], [84, 44], [60, 44], [60, 100], [40, 100], [40, 44], [16, 44], [16, 26], [40, 26]])],
  leaf: () => [leaf([22, 92], [88, 8], 48, 1, false), ...stroke([[10, 100], [28, 84]], 6)],
  crown: () => [D([[8, 76], [6, 30], [30, 54], [50, 20], [70, 54], [94, 30], [92, 76]]), D(circ(6, 26, 7)), D(circ(50, 14, 8)), D(circ(94, 26, 7)),
    D(rect(8, 80, 92, 96), circ(30, 88, 3.5, 16), circ(50, 88, 3.5, 16), circ(70, 88, 3.5, 16))],
  camera: () => [D([...roundRect(2, 26, 98, 88, 10)].reverse(), circ(50, 57, 24, 40), circ(83, 38, 4.5, 16)), D(circ(50, 57, 17, 40), circ(50, 57, 8, 24)), D(roundRect(26, 14, 52, 30, 4))],
  scissors: () => [D(circ(26, 80, 16), circ(26, 80, 8.5)), D(circ(74, 80, 16), circ(74, 80, 8.5)),
    ...stroke([[34, 67], [55, 38], [82, 2]], 10, 3), ...stroke([[66, 67], [45, 38], [18, 2]], 10, 3), D(circ(50, 45, 6))],
  house: () => [D([[50, 4], [97, 46], [85, 46], [85, 96], [15, 96], [15, 46], [3, 46]], rect(42, 62, 58, 90), rect(23, 54, 35, 66), rect(65, 54, 77, 66)), D(rect(68, 12, 79, 36))],
};
export const LOGO_MOTIFS = Object.fromEntries(Object.keys(SYMBOLS).map(k => [
  'lg' + k[0].toUpperCase() + k.slice(1), { label: LOGO_SYMBOLS[k] + ' (logo)', group: 'logos', get d() { return SYMBOLS[k](); } }]));
export const LOGO_GROUP = { logos: 'Logo symbols' };

// ---------------- text ----------------
async function shapeOne(ctx, s, font) {
  if (!s || !s.trim() || !ctx.text) return null;
  try { const r = await ctx.text(s.trim(), pickFont(s, font)); const b = r?.bbox || bboxOf(r?.d || []); return r?.d?.length && b ? { d: r.d, b } : null; } catch { return null; }
}
// lines [{ s, font, size }] stacked and fitted into rect
async function stack(ctx, lines, rect) {
  const got = [];
  for (const l of lines) { const r = await shapeOne(ctx, l.s, l.font); if (r) got.push({ ...r, k: (l.size || 100) / 100 }); }
  if (!got.length) return [];
  const out = []; let y = 0;
  const wMax = Math.max(...got.map(g => g.b.w * g.k));
  got.forEach((g, i) => { if (i) y += 8 * Math.min(g.k, got[i - 1].k); out.push(...moveD(g.d, (wMax - g.b.w * g.k) / 2 - g.b.x0 * g.k, y - g.b.y0 * g.k, g.k)); y += g.b.h * g.k; });
  return fitArt(out, rect);
}
const JOINED = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿܀-ݏ]/;
// words around a circle: 'top' reads left to right over the top with letters standing outwards,
// 'bottom' reads left to right along the bottom with letters standing towards the centre
async function arcText(ctx, s, font, cx, cy, rb, hMax, where, span, gapEm = 0.14) {
  const g = [];
  for (const ch of Array.from(s.trim())) g.push(/\s/.test(ch) ? null : await shapeOne(ctx, ch, font));
  const real = g.filter(Boolean); if (!real.length) return [];
  const up = Math.max(1, ...real.map(r => -r.b.y0)), gap = up * gapEm;
  const adv = r => r ? r.b.w : up * 0.4;
  const L = g.reduce((a, r) => a + adv(r), 0) + gap * (g.length - 1);
  const s0 = Math.min(hMax / up, rb * span / L);
  const out = []; let x = -L * s0 / 2;
  for (const r of g) {
    const w = adv(r) * s0, xc = x + w / 2; x += w + gap * s0;
    if (!r) continue;
    const th = where === 'top' ? -Math.PI / 2 + xc / rb : Math.PI / 2 - xc / rb, ph = where === 'top' ? th + Math.PI / 2 : th - Math.PI / 2;
    const c = Math.cos(ph), sn = Math.sin(ph), px = cx + rb * Math.cos(th), py = cy + rb * Math.sin(th), ox = -(r.b.x0 + r.b.w / 2) * s0;
    for (const d of r.d) out.push(cmdsToD(transformCmds(transformCmds(parsePath(d), [s0, 0, 0, s0, ox, 0]), [c, sn, -sn, c, px, py])));
  }
  return out;
}

// ---------------- the badge outlines ----------------
function badge(shape, W) {
  const R = W / 2;
  if (shape === 'shield') {
    const H = W * 1.16, p = [[0, H * 0.07], [W / 2, 0], [W, H * 0.07], [W, H * 0.48]];
    p.push(...cb([W, H * 0.48], [W, H * 0.78], [W * 0.72, H * 0.9], [W / 2, H], 24), ...cb([W / 2, H], [W * 0.28, H * 0.9], [0, H * 0.78], [0, H * 0.48], 24));
    return { pts: p, w: W, h: H, area: { x0: W * 0.2, y0: H * 0.15, x1: W * 0.8, y1: H * 0.72 }, top: [W / 2, 8] };
  }
  if (shape === 'hexagon') {
    const Rh = W / Math.sqrt(3), H = 2 * Rh, pts = Array.from({ length: 6 }, (_, k) => { const a = -Math.PI / 2 + k * Math.PI / 3; return [R + Rh * Math.cos(a), Rh + Rh * Math.sin(a)]; });
    return { pts, w: W, h: H, area: { x0: W * 0.17, y0: H * 0.26, x1: W * 0.83, y1: H * 0.76 }, top: [R, 9] };
  }
  if (shape === 'square') return { pts: roundRect(0, 0, W, W, W * 0.14), w: W, h: W, area: { x0: W * 0.13, y0: W * 0.13, x1: W * 0.87, y1: W * 0.87 }, top: [R, 7] };
  const inner = shape === 'laurel' ? 0.52 : 0.66;
  return { pts: circ(R, R, R, 160), w: W, h: W, area: { x0: R - inner * R * 0.92, y0: R - inner * R * 0.86, x1: R + inner * R * 0.92, y1: R + inner * R * 0.9 }, top: [R, 7], round: true };
}
// two laurel branches up the sides of a circle (radius R round c), as leaves on a stem
function laurel(c, R, lw) {
  const rs = R * 0.8, Ll = R * 0.16, Wl = R * 0.034, out = [], stem = [];
  for (let th = Math.PI / 2 - 0.2; th > -Math.PI / 2 + 0.55; th -= 0.02) stem.push([c[0] + rs * Math.cos(th), c[1] + rs * Math.sin(th)]);
  out.push(...stroke(stem, lw, lw * 0.8));
  for (let th = Math.PI / 2 - 0.3, i = 0; th > -Math.PI / 2 + 0.6; th -= 0.27, i++) {
    const b = [c[0] + rs * Math.cos(th), c[1] + rs * Math.sin(th)], tv = [Math.sin(th), -Math.cos(th)], n = [Math.cos(th), Math.sin(th)];
    for (const s of [1, -1]) out.push(leaf(b, [b[0] + Ll * (0.78 * tv[0] + s * 0.62 * n[0]), b[1] + Ll * (0.78 * tv[1] + s * 0.62 * n[1])], Wl * 2, s, false));
  }
  const tip = stem.at(-1); out.push(leaf(tip, [tip[0] + Ll * 0.6, tip[1] - Ll * 0.8], Wl * 2, 1, false));
  return [...out, ...mirrorDs(out, c[0])];
}
// a hanging loop above the top point (cut-out pieces) or a hole just inside it (solid pieces)
function hanger(top, cutout, lw) {
  const [x, y] = top;
  if (cutout) { const cy = -5.5; return { union: [D(circ(x, cy, 5.4, 32), circ(x, cy, 2.6, 24)), ...stroke([[x, cy + 4.8], [x, 4]], Math.max(3.4, lw))], hang: [x, cy] }; }
  return { cut: [D(circ(x, y, 2.5, 24))], hang: [x, y] };
}

// ---------------- the kinds ----------------
async function logo(o, ctx) {
  const W = o.size, shape = LOGO_SHAPES[o.shape] ? o.shape : 'circle', B = badge(shape, W), cut = o.how === 'cutout', R = W / 2, c = [R, R];
  const band = Math.max(3, W * 0.04), lw = Math.max(cut ? 2.4 : 1.2, W * 0.018), notes = [];
  const union = [], eng = [], holes = [];
  const sym = SYMBOLS[o.symbol] ? SYMBOLS[o.symbol]() : null;
  let area = { ...B.area };
  const art = []; // what goes in the middle (engraved, or cut out and joined)
  // ring: words around the band between the outer edge and an inner ring
  if (shape === 'ring') {
    const rOut = R - band - 1.2, rIn = R * 0.64;
    area = { x0: R - rIn * 0.7, y0: R - rIn * 0.66, x1: R + rIn * 0.7, y1: R + rIn * 0.72 };
    let h = (rOut - rIn) * 0.66, m = (rOut - rIn - h) / 2;
    let arcs = [[o.line, 'top', rIn + m + 0.6], [o.line2, 'bottom', rOut - m - h * 0.12]];
    // cut out: the letters stand on the inner ring and touch the outer band, so they hold on by themselves
    if (cut) { const a = rIn + lw / 2 - 0.4, b = R - band + 0.4; h = (b - a) * 0.8; arcs = [[o.line, 'top', a], [o.line2, 'bottom', b]]; }
    for (const [s, where, rb] of arcs) {
      if (!s || !s.trim()) continue;
      if (JOINED.test(s)) { notes.push('Arabic, Kurdish and Sureth words go straight across the middle, not around the ring, so the letters stay joined.'); continue; }
      const at = await arcText(ctx, s, o.font2, R, R, rb, h, where, where === 'top' ? 2.7 : 2.2, cut ? 0.3 : 0.14);
      art.push(...(cut ? bolden(at, 0.9) : at));
    }
    // a small star at each side between the two arcs, and the inner ring
    for (const sx of [-1, 1]) art.push(D(starPts(R + sx * (rIn + rOut) / 2, R, h * 0.32, h * 0.13)));
    if (cut) { union.push(D(circ(R, R, rIn + lw / 2, 120), circ(R, R, rIn - lw / 2, 120))); if (W < 150 && ((o.line || '').length > 12 || (o.line2 || '').length > 12)) notes.push('Long words around a cut-out ring need about 150 mm or more to read well; or use the solid style.'); }
    else eng.push(D(circ(R, R, rIn + 0.5, 120), circ(R, R, rIn - 0.5, 120)));
  }
  if (shape === 'laurel') art.push(...laurel(c, R, Math.max(lw * 0.9, cut ? 2.4 : 1.4)));
  // the middle: symbol on top, then the name, then the tagline lines
  const lines = [{ s: o.text, font: o.font, size: 100 }];
  if (shape !== 'ring') lines.push({ s: o.line, font: o.font2, size: 44 }, { s: o.line2, font: o.font2, size: 34 });
  else for (const s of [o.line, o.line2]) if (s && JOINED.test(s)) lines.push({ s, font: o.font2, size: 40 });
  const hasWords = lines.some(l => l.s && l.s.trim());
  const ah = area.y1 - area.y0;
  if (sym) {
    const symArea = hasWords ? { ...area, y1: area.y0 + ah * 0.4 } : area;
    art.push(...fitArt(sym, symArea));
    if (hasWords) area = { ...area, y0: area.y0 + ah * 0.46 };
  }
  const words = await stack(ctx, lines, area);
  art.push(...(cut ? bolden(words, 0.9) : words));
  // the piece
  const outline = D(B.pts);
  if (cut) {
    const inner = B.round ? circ(R, R, R - band, 160) : offsetPoly(B.pts, -band);
    union.push(D(B.pts, inner), ...art);
  } else {
    union.push(outline);
    eng.push(D(offsetPoly(B.pts, -band * 0.6), offsetPoly(B.pts, -band * 0.6 - Math.max(0.8, W * 0.008))), ...art);
  }
  let hang = null;
  if (o.hole) { const h = hanger(B.top, cut, lw); if (h.union) union.push(...h.union); if (h.cut) holes.push(...h.cut); hang = h.hang; }
  let bridges = [];
  if (cut) { bridges = weldBridges(union, 2.6, 0.6); union.push(...bridges); }
  return { part: { name: 'logo', label: `${LOGO_SHAPES[shape]} logo`, w: B.w, h: B.h, cutUnion: union, cut: holes, eng, main: true, res: 12, ...(hang ? { hang } : {}) }, notes, bridges: bridges.length / 3, size: `${Math.round(B.w)} × ${Math.round(B.h)} mm` };
}

async function split(o, ctx) {
  const H = o.size, ch = Array.from((o.letter || 'S').trim() || 'S')[0], cut = o.how === 'cutout', notes = [];
  const g = await shapeOne(ctx, ch, o.font || 'alfa');
  if (!g) return { message: 'That letter could not be drawn. Try another font.' };
  const k = H / g.b.h, letter = moveD(g.d, -g.b.x0 * k, -g.b.y0 * k, k), Lw = g.b.w * k;
  const bh = H * 0.25, yc = H * 0.53, yT = yc - bh / 2, yB = yc + bh / 2;
  const bw = Math.max(Lw + H * 0.55, H * 0.9), x0 = Lw / 2 - bw / 2, x1 = Lw / 2 + bw / 2, notch = bh * 0.38;
  const banner = [[x0, yT], [x1, yT], [x1 - notch, yc], [x1, yB], [x0, yB], [x0 + notch, yc]];
  // leaf sprigs at both ends, above and below the banner
  const sprig = [];
  const lL = bh * 0.85, lWd = bh * 0.34, bx = x0 + notch + bh * 0.35;
  for (const [a, f] of [[-2.5, 1], [-2.05, 0.9], [-1.68, 0.75]]) sprig.push(leaf([bx, yT + 1.5], [bx + lL * f * Math.cos(a), yT + 1.5 + lL * f * Math.sin(a)], lWd * f, 1, false));
  const lower = flipYDs(sprig, yc), left = [...sprig, ...lower], sprigs = [...left, ...mirrorDs(left, Lw / 2)];
  const union = [...sprigs], eng = [];
  const nameRect = { x0: x0 + notch + bh * 0.95, y0: yT + bh * 0.2, x1: x1 - notch - bh * 0.95, y1: yB - bh * 0.2 };
  const nameArt = await stack(ctx, [{ s: o.text, font: o.font2, size: 100 }], nameRect);
  if (cut) {
    const fw = Math.max(3, bh * 0.13);
    const top = letter.map(d => clipD(d, { y1: yT + fw * 0.6 })).filter(Boolean), bot = letter.map(d => clipD(d, { y0: yB - fw * 0.6 })).filter(Boolean);
    union.push(...top, ...bot, D(banner, offsetPoly(banner, -fw)), ...bolden(nameArt, 0.9));
  } else {
    union.push(...letter, D(banner));
    eng.push(D(offsetPoly(banner, -2), offsetPoly(banner, -2.8)), ...nameArt);
  }
  let bridges = [];
  if (cut) { bridges = weldBridges(union, 2.6, 0.6); union.push(...bridges); }
  const ox = -Math.min(x0, 0) + 0, w = Math.max(x1, Lw) - Math.min(x0, 0);
  const top = Math.min(0, yT - lL), hh = Math.max(H, yB + lL) - top;
  const mv = ds => moveD(ds, ox, -top);
  return { part: { name: 'monogram', label: `Split monogram ${ch}`, w, h: hh, cutUnion: mv(union), cut: [], eng: mv(eng), main: true, res: 12 }, notes, bridges: bridges.length / 3, size: `${Math.round(w)} × ${Math.round(hh)} mm` };
}

function scallop(R, n = 18) {
  return Array.from({ length: 360 }, (_, i) => { const t = TAU * i / 360, r = R * (0.9 + 0.1 * Math.abs(Math.sin(n * t / 2))); return [R + r * Math.cos(t), R + r * Math.sin(t)]; });
}
function curls2(R, rIn, lw) {
  const out = [];
  for (const [a, dir] of [[-0.62, -1], [0.62, 1]]) {
    const from = [R + rIn * Math.cos(a), R + rIn * Math.sin(a)], cc = [R + rIn * 0.7 * Math.cos(a + dir * 0.32), R + rIn * 0.7 * Math.sin(a + dir * 0.32)];
    out.push(...curl(from, cc, 1.15, dir, lw, lw * 0.75));
  }
  return out;
}
async function ornate(o, ctx) {
  const W = o.size, R = W / 2, cut = o.how === 'cutout', rIn = R * 0.8, lw = Math.max(cut ? 2.5 : 1.4, W * 0.022);
  const outer = scallop(R), ch = Array.from((o.letter || 'S').trim() || 'S')[0];
  const g = await shapeOne(ctx, ch, o.font || 'alfa');
  if (!g) return { message: 'That letter could not be drawn. Try another font.' };
  const letter = fitArt(g.d, { x0: R - rIn * 0.5, y0: R - rIn * 0.6, x1: R + rIn * 0.5, y1: R + rIn * 0.6 });
  const fl = [];
  for (const sy of [-1, 1]) {
    const fy = R + sy * rIn * 0.8, pr = rIn * 0.075;
    fl.push(...stroke([[R, R + sy * (rIn + 1)], [R, fy]], lw * 0.9));
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; fl.push(D(circ(R + pr * 1.1 * Math.cos(a), fy + pr * 1.1 * Math.sin(a), pr, 20))); }
  }
  const cs = curls2(R, rIn, lw); fl.push(...cs, ...mirrorDs(cs, R));
  const union = [], eng = [];
  if (cut) union.push(D(outer, circ(R, R, rIn, 160)), ...letter, ...fl);
  else { union.push(D(outer)); eng.push(D(shrink(outer, 2.2), shrink(outer, 3)), D(circ(R, R, rIn + 0.5, 140), circ(R, R, rIn - 0.4, 140)), ...letter, ...fl); }
  let hang = null; const holes = [];
  if (o.hole) {
    if (cut) { const h = hanger([R, R * 0.12 + 3], true, lw); union.push(...h.union); hang = h.hang; }
    else { holes.push(D(circ(R, R * 0.1 + 6, 2.5, 24))); hang = [R, R * 0.1 + 6]; }
  }
  let bridges = [];
  if (cut) { bridges = weldBridges(union, 2.6, 0.6); union.push(...bridges); }
  return { part: { name: 'monogram', label: `Ornate monogram ${ch}`, w: W, h: W, cutUnion: union, cut: holes, eng, main: true, res: 12, ...(hang ? { hang } : {}) }, notes: [], bridges: bridges.length / 3, size: `${Math.round(W)} mm across` };
}

async function heartOrn(o, ctx) {
  const W = o.size, cut = o.how === 'cutout', k = W / 32, dip = 6.8 * k, lw = Math.max(cut ? 2.5 : 1.4, W * 0.024);
  const ht = heartPts(W / 2, 0, W, 160), band = Math.max(3.2, W * 0.05), inner = shrink(ht, band);
  const ch = Array.from((o.letter || 'A').trim() || 'A')[0];
  const g = await shapeOne(ctx, ch, o.font || 'alfa');
  if (!g) return { message: 'That letter could not be drawn. Try another font.' };
  const hasLine = !!(o.line && o.line.trim());
  const letter = fitArt(g.d, { x0: W * 0.33, y0: W * 0.2, x1: W * 0.67, y1: hasLine ? W * 0.52 : W * 0.6 });
  const art = [...letter];
  if (hasLine) { const l = await stack(ctx, [{ s: o.line, font: o.font2, size: 100 }], { x0: W * 0.34, y0: W * 0.56, x1: W * 0.66, y1: W * 0.66 }); art.push(...(cut ? bolden(l, 0.9) : l)); }
  // swirls: from the inner edge low on the left side, curling up beside the letter; mirrored on the right
  const ib = bboxOf([D(inner)]);
  const sw = curl([ib.x0 + W * 0.06, W * 0.5], [W * 0.24, W * 0.36], 1.1, 1, lw, lw * 0.75);
  sw.push(...curl([W / 2 - W * 0.05, ib.y1 - W * 0.04], [W * 0.36, W * 0.66], 0.9, 1, lw * 0.9, lw * 0.7));
  art.push(...sw, ...mirrorDs(sw, W / 2));
  const union = [], eng = [], holes = [];
  if (cut) union.push(D(ht, inner), ...art); else { union.push(D(ht)); eng.push(D(shrink(ht, 2), shrink(ht, 2.7)), ...art); }
  let hang = null;
  if (o.hole !== false) {
    if (cut) { const cy = dip - 6; union.push(D(circ(W / 2, cy, 5.4, 32), circ(W / 2, cy, 2.6, 24)), ...stroke([[W / 2, cy + 4.8], [W / 2, dip + band]], Math.max(3.4, lw))); hang = [W / 2, cy]; }
    else { holes.push(D(circ(W / 2, dip + 5.5, 2.4, 24))); hang = [W / 2, dip + 5.5]; }
  }
  let bridges = [];
  if (cut) { bridges = weldBridges(union, 2.6, 0.6); union.push(...bridges); }
  const H = Math.max(...ht.map(p => p[1]));
  return { part: { name: 'heart', label: `Heart initial ${ch}`, w: W, h: H, cutUnion: union, cut: holes, eng, main: true, res: 12, ...(hang ? { hang } : {}) }, notes: [], bridges: bridges.length / 3, size: `${Math.round(W)} × ${Math.round(H)} mm` };
}

// ---------------- sports club badge: our own generic badge (never a real club's crest) ----------------
export const BADGE_SHAPES = { shield: 'Shield', pointed: 'Pointed shield', round: 'Round, name around the ring', crowned: 'Round with a crown on top', diamond: 'Diamond' };
export const BADGE_STRIPES = { vertical: 'Upright stripes', diagonal: 'Slanted stripes', none: 'No stripes' };
export const BADGE_BALLS = { football: 'Football', basketball: 'Basketball', volleyball: 'Volleyball', none: 'No ball' };
export const BADGE_HOW = { engrave: 'One piece, engraved', layered: 'Two layers: raised front glued on a back', cutout: 'Cut out in one piece' };
const polyArea = r => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
// keep the part of a polygon inside a convex polygon (Sutherland-Hodgman)
function clipConvex(subject, clip) {
  const s = Math.sign(polyArea(clip)) || 1; let out = subject;
  for (let i = 0; i < clip.length && out.length > 2; i++) {
    const a = clip[i], b = clip[(i + 1) % clip.length], inp = [], side = p => s * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) >= 0;
    for (let j = 0; j < out.length; j++) {
      const p = out[j], q = out[(j + 1) % out.length], ip = side(p), iq = side(q);
      if (ip) inp.push(p);
      if (ip !== iq) { const d1 = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]), d2 = (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]), t = d1 / (d1 - d2); inp.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
    out = inp;
  }
  return out.length > 2 && Math.abs(polyArea(out)) > 0.5 ? out : null;
}
// left and right edge of a convex polygon at height y
function spanAt(poly, y) {
  let x0 = Infinity, x1 = -Infinity;
  for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; if ((p[1] - y) * (q[1] - y) > 0 || p[1] === q[1]) continue; const x = p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
  return x0 <= x1 ? [x0, x1] : null;
}
// the widest box between y0 and y1 that stays inside the convex polygon, less a margin
function boxIn(poly, y0, y1, m) {
  const a = spanAt(poly, y0 + 0.01) || [0, 0], b = spanAt(poly, y1 - 0.01) || [0, 0];
  return { x0: Math.max(a[0], b[0]) + m, x1: Math.min(a[1], b[1]) - m, y0, y1 };
}
const closed = pts => [...pts, pts[0], pts[1]];
// a generic crown above a circle: a band and five points with small balls
function crownPts(cx, by, w, h) {
  const p = [[cx - w / 2, by], [cx + w / 2, by], [cx + w / 2, by - h * 0.25]], n = 5;
  for (let i = n - 1; i >= 0; i--) {
    const x = cx - w / 2 + w * i / (n - 1), tipY = by - h * (i === 2 ? 1 : i % 2 ? 0.72 : 0.86);
    if (i < n - 1) p.push([x + w / (n - 1) / 2, by - h * 0.42]);
    p.push([x + (i === n - 1 ? -0.5 : 0), tipY]);
  }
  p.push([cx - w / 2, by - h * 0.25]);
  return p;
}
function badgeShape(shape, W) {
  const R = W / 2;
  if (shape === 'pointed') { const H = W * 1.18, c = W * 0.06; return { pts: [[c, 0], [W - c, 0], [W, c], [W, H * 0.56], [W / 2, H], [0, H * 0.56], [0, c]], w: W, h: H }; }
  if (shape === 'diamond') { const H = W * 1.2; return { pts: [[W / 2, 0], [W, H / 2], [W / 2, H], [0, H / 2]], w: W, h: H }; }
  if (shape === 'round' || shape === 'crowned') return { pts: circ(R, R, R, 160), w: W, h: W, round: true };
  const b = badge('shield', W); return { pts: b.pts, w: b.w, h: b.h };
}
// balls, drawn into a circle of radius r round c; lw = line width. Returns filled shapes (engraved or joined)
function ballArt(kind, c, r, lw) {
  const [cx, cy] = c, out = [D(circ(cx, cy, r, 96), circ(cx, cy, r - lw, 96))], disc = circ(cx, cy, r - lw / 2, 96);
  const pent = (x, y, R, a0) => Array.from({ length: 5 }, (_, i) => { const a = a0 + TAU * i / 5; return [x + R * Math.cos(a), y + R * Math.sin(a)]; });
  if (kind === 'football') {
    const P = pent(cx, cy, r * 0.34, -Math.PI / 2); out.push(D(P));
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + TAU * i / 5, o = [cx + r * 0.92 * Math.cos(a + Math.PI / 5), cy + r * 0.92 * Math.sin(a + Math.PI / 5)];
      const q = clipConvex(pent(o[0], o[1], r * 0.3, a + Math.PI / 5 + Math.PI), disc); if (q) out.push(D(q));
      const v = P[i], m = [cx + r * 0.62 * Math.cos(a), cy + r * 0.62 * Math.sin(a)];
      out.push(...stroke([v, m], lw * 0.8, lw * 0.8));
      for (const s of [-1, 1]) { const e = [cx + r * Math.cos(a + s * 0.42), cy + r * Math.sin(a + s * 0.42)]; out.push(...stroke([m, e], lw * 0.8, lw * 0.8)); }
    }
  } else if (kind === 'basketball') {
    out.push(...stroke([[cx, cy - r + lw], [cx, cy + r - lw]], lw, lw), ...stroke([[cx - r + lw, cy], [cx + r - lw, cy]], lw, lw));
    for (const s of [-1, 1]) { const pts = []; for (let t = -0.78; t <= 0.78; t += 0.06) pts.push([cx + s * (r * 0.95 - r * 0.62 * Math.cos(t * 1.25)), cy + r * 0.92 * Math.sin(t * 1.25)]); out.push(...stroke(pts, lw, lw)); }
  } else if (kind === 'volleyball') {
    for (let k = 0; k < 3; k++) {
      const a = -Math.PI / 2 + TAU * k / 3, pts = [];
      for (let t = 0; t <= 1.0001; t += 0.05) { const rr = r * 0.97 * t, bend = 0.9 * t * (1 - t); pts.push([cx + rr * Math.cos(a + bend), cy + rr * Math.sin(a + bend)]); }
      out.push(...stroke(pts, lw, lw));
      const p2 = []; for (let t = 0.15; t <= 1.0001; t += 0.05) { const rr = r * 0.97 * t; p2.push([cx + rr * Math.cos(a + 0.75 - 0.35 * t), cy + rr * Math.sin(a + 0.75 - 0.35 * t)]); }
      out.push(...stroke(p2, lw * 0.85, lw * 0.85));
    }
  }
  return out;
}
// After the raster welding, trace the union the way the sheet will and tie any piece that is still loose
// (letters that only just touch, small dots) to the nearest edge of the rest with a short bar.
function tieLoose(union, w = 2.4, res = 12) {
  const inPoly = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  const added = [];
  for (let pass = 0; pass < 4; pass++) {
    const c = cleanPaths([...union, ...added], 'cutout', res); if (!c) break;
    const rs = flatten(parsePath(c), 0.2).filter(r => r.length > 2);
    const depth = rs.map((r, i) => rs.filter((o, j) => j !== i && inPoly(r[0], o)).length);
    const tops = rs.map((r, i) => i).filter(i => depth[i] % 2 === 0);
    if (tops.length < 2) break;
    const area = i => Math.abs(polyArea(rs[i]));
    const main = tops.reduce((a, b) => area(a) >= area(b) ? a : b);
    for (const k of tops) {
      if (k === main) continue;
      const own = new Set([k, ...rs.map((r, i) => i).filter(i => i !== k && inPoly(rs[i][0], rs[k]))]);
      let best = null;
      for (const p of rs[k]) for (let i = 0; i < rs.length; i++) { if (own.has(i)) continue; for (const q of rs[i]) { const d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2; if (!best || d < best.d) best = { d, p, q }; } }
      if (!best) continue;
      const L = Math.sqrt(best.d) || 1e-6, ux = (best.q[0] - best.p[0]) / L, uy = (best.q[1] - best.p[1]) / L, e = 0.8;
      added.push(...stroke([[best.p[0] - ux * e, best.p[1] - uy * e], [best.q[0] + ux * e, best.q[1] + uy * e]], w, w, false));
    }
  }
  return added;
}

async function clubBadge(o, ctx) {
  const W = o.size, shape = BADGE_SHAPES[o.badgeShape] ? o.badgeShape : 'shield', how = BADGE_HOW[o.badgeHow] ? o.badgeHow : 'engrave';
  const S = badgeShape(shape, W), R = W / 2, notes = [], t = +o.t || 3, kerf = +o.kerf || 0.1;
  const band = Math.max(3, W * 0.045), lw = Math.max(2.4, W * 0.018), elw = Math.max(0.9, W * 0.009);
  const name = (o.line || '').trim(), year = (o.line2 || '').trim(), initials = (o.text || '').trim(), nStars = Math.max(0, Math.min(5, Math.round(+o.stars || 0)));
  const ringName = S.round && !JOINED.test(name + year);
  // the field inside the rim
  const rIn = S.round ? (ringName && (name || year) ? R * 0.68 : R - band) : 0;
  const field = S.round ? circ(R, R, rIn, 160) : offsetPoly(S.pts, -band);
  const fy0 = Math.min(...field.map(p => p[1])), fy1 = Math.max(...field.map(p => p[1])), fh = fy1 - fy0;
  // layout: the top part (stars, initials, year), a banner with the name, the bottom part (stripes and the ball)
  const useBanner = !ringName && !!name;
  const chiefEnd = fy0 + fh * (shape === 'diamond' ? 0.47 : useBanner ? 0.4 : 0.46);
  const banner = useBanner ? [chiefEnd, chiefEnd + fh * (shape === 'diamond' ? 0.12 : 0.14)] : null;
  const lowStart = banner ? banner[1] : chiefEnd;
  const front = [], eng = [], stripes = [], frameLines = [];
  // stars in a gentle arc at the top
  const chief = { y0: fy0 + fh * (shape === 'diamond' ? 0.12 : S.round ? 0.14 : 0.04), y1: chiefEnd - fh * 0.02 };
  const ch = chief.y1 - chief.y0;
  let iy0 = chief.y0;
  if (nStars) {
    const sh = ch * (shape === 'diamond' ? 0.26 : 0.22), sy = chief.y0 + sh / 2 + ch * 0.02, bx = boxIn(field, sy - sh / 2, sy + sh / 2, band * 0.4), span = Math.min(bx.x1 - bx.x0, sh * 1.25 * nStars), sr = Math.min(sh / 2, span / nStars / 2.1);
    const flat = how !== 'engrave';
    for (let i = 0; i < nStars; i++) { const u = nStars === 1 ? 0 : i / (nStars - 1) - 0.5, x = R + u * (span - 2 * sr), y = sy + (flat ? 0 : Math.abs(u) * sh * 0.35); front.push(D(starPts(x, y, sr, sr * 0.45))); }
    // cut pieces: a thin rail through the stars ties them to the rim
    if (flat) { const ry = sy + sr * 0.35, sp = spanAt(field, ry); if (sp) front.push(...stroke([[sp[0] - lw, ry], [sp[1] + lw, ry]], lw * 0.8, lw * 0.8, false)); }
    iy0 = chief.y0 + sh * 1.2;
  }
  const yearOnTop = !!year && !(ringName && year);
  const iy1 = yearOnTop ? chief.y1 - ch * 0.2 : chief.y1;
  if (initials) {
    const bx = boxIn(field, iy0, iy1, band * 0.5 + (S.round ? rIn * 0.1 : 0));
    const r = await shapeOne(ctx, initials, o.font);
    if (r && bx.x1 > bx.x0) front.push(...fitArt(r.d, bx));
  }
  if (yearOnTop) { const bx = boxIn(field, iy1 + ch * 0.03, chief.y1, band * 0.6); const r = await shapeOne(ctx, /^\d{3,4}$/.test(year) ? 'EST. ' + year : year, o.font2); if (r && bx.x1 > bx.x0) front.push(...fitArt(r.d, bx)); }
  // the banner: a band across the field with the club name
  if (banner) {
    const bpoly = clipConvex([[-1, banner[0]], [W + 1, banner[0]], [W + 1, banner[1]], [-1, banner[1]]], field);
    if (bpoly) frameLines.push(...stroke(closed(bpoly), how === 'engrave' ? elw : lw, how === 'engrave' ? elw : lw, false));
    const bh = banner[1] - banner[0], bx = boxIn(field, banner[0] + bh * 0.2, banner[1] - bh * 0.2, band * 0.6);
    const r = await shapeOne(ctx, name, o.font2);
    if (r && bx.x1 > bx.x0) front.push(...fitArt(r.d, bx));
  }
  // the bottom part: the ball in a window, and the stripes around it
  const lowEnd = fy1 - (S.round ? fh * 0.04 : shape === 'diamond' ? fh * 0.12 : fh * 0.12);
  const low = { y0: lowStart + fh * 0.03, y1: lowEnd }, lh = low.y1 - low.y0;
  let win = null;
  if (o.ball !== 'none' && lh > 8) {
    const mid = (low.y0 + low.y1) / 2, sp = spanAt(field, mid) || [0, W];
    const br = Math.max(4, Math.min(lh * 0.4, (sp[1] - sp[0]) * 0.24));
    const by = shape === 'diamond' || shape === 'shield' || shape === 'pointed' ? low.y0 + lh * 0.42 : mid;
    const ball = ballArt(BADGE_BALLS[o.ball] ? o.ball : 'football', [R, by], br, how === 'engrave' ? elw * 1.4 : lw * 0.9);
    front.push(...ball);
    win = { x0: R - br * 1.25, x1: R + br * 1.25, y0: by - br * 1.25, y1: by + br * 1.25 };
  }
  if (o.stripes !== 'none') {
    const regions = [];
    const lowPoly = clipConvex([[-1, low.y0], [W + 1, low.y0], [W + 1, fy1 + 1], [-1, fy1 + 1]], field);
    if (lowPoly) {
      if (win) for (const r of [[-1, low.y0 - 1, win.x0, fy1 + 1], [win.x1, low.y0 - 1, W + 1, fy1 + 1], [win.x0, low.y0 - 1, win.x1, win.y0], [win.x0, win.y1, win.x1, fy1 + 1]]) { const q = clipConvex(lowPoly, [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]]); if (q) regions.push(q); }
      else regions.push(lowPoly);
      const n = 9, sw = W / n, diag = o.stripes === 'diagonal', H = S.h;
      const ks = diag ? Array.from({ length: Math.ceil((H + W) / sw) + 4 }, (_, i) => i - Math.ceil(H / sw) - 2).filter(k => k % 2 === 0) : [1, 3, 5, 7];
      for (const k of ks) {
        const x0 = k * sw, x1 = x0 + sw;
        const bandPoly = diag ? [[x0, -1], [x1, -1], [x1 + H + 2, H + 1], [x0 + H + 2, H + 1]] : [[x0, -1], [x1, -1], [x1, H + 1], [x0, H + 1]];
        for (const rg of regions) { const q = clipConvex(bandPoly, rg); if (q) stripes.push(D(q)); }
      }
    }
    if (win) frameLines.push(...stroke(closed(roundRect(win.x0, win.y0, win.x1, win.y1, (win.x1 - win.x0) * 0.18)), how === 'engrave' ? elw : lw, how === 'engrave' ? elw : lw, false));
  }
  // the ring words on a round badge
  if (ringName && (name || year)) {
    const rOut = R - band - 1.2, h = (rOut - rIn) * 0.62, m = (rOut - rIn - h) / 2;
    const cut = how !== 'engrave';
    for (const [s, where, rb] of [[name, 'top', cut ? rIn + lw / 2 - 0.4 : rIn + m + 0.6], [year, 'bottom', cut ? R - band + 0.4 : rOut - m - h * 0.12]]) {
      if (!s) continue;
      const at = await arcText(ctx, s, o.font2, R, R, rb, cut ? (R - band - rIn) * 0.8 : h, where, where === 'top' ? 2.6 : 1.4, cut ? 0.3 : 0.14);
      front.push(...(cut ? bolden(at, 0.9) : at));
    }
    for (const sx of [-1, 1]) front.push(D(starPts(R + sx * (rIn + rOut) / 2, R, h * 0.3, h * 0.12)));
    frameLines.push(...stroke(closed(circ(R, R, rIn, 120)), how === 'engrave' ? elw : lw, how === 'engrave' ? elw : lw, false));
  }
  // the crown on top
  const extra = [];
  let top = 0;
  if (shape === 'crowned') { const cw = W * 0.46, chh = W * 0.24; extra.push(D(crownPts(R, band * 0.8 + 1, cw, chh + band))); top = -chh; }
  // stand foot: a tab under the badge that pushes into a slotted foot
  const parts = [];
  const tabW = Math.max(14, W * 0.16), outlineD = D(S.pts);
  const tab = o.stand ? D(rect(R - tabW / 2, S.h - Math.max(4, W * 0.04), R + tabW / 2, S.h + t)) : null;
  let hang = null; const holes = [];
  if (o.hole && !o.stand) { const h = hanger([R, top ? top + 8 : 8], how === 'cutout', lw); if (h.cut) holes.push(...h.cut); if (h.union) extra.push(...h.union); hang = [h.hang[0], h.hang[1]]; }
  const label = `${BADGE_SHAPES[shape]} club badge`;
  const boldFront = ds => bolden(ds.filter(d => d), 0.9);
  if (how === 'engrave') {
    eng.push(D(offsetPoly(S.pts.length > 100 ? circ(R, R, R - band * 0.6, 160) : S.pts, -band * 0.6), S.pts.length > 100 ? circ(R, R, R - band * 0.6 - elw, 160) : offsetPoly(S.pts, -band * 0.6 - elw)), ...frameLines, ...stripes, ...front);
    if (shape === 'crowned') eng.push(...stroke(closed(crownPts(R, band * 0.8 + 1, W * 0.46 - elw * 3, W * 0.24 + band - elw * 3)), elw, elw, false));
    parts.push({ name: 'badge', label, w: S.w, h: S.h, cutUnion: [outlineD, ...extra, ...(tab ? [tab] : [])], cut: holes, eng, main: true, res: 12, ...(hang ? { hang } : {}) });
  } else {
    const inner = S.round ? circ(R, R, R - band, 160) : offsetPoly(S.pts, -band);
    const frontUnion = [D(S.pts, inner), ...extra, ...frameLines, ...boldFront(front)];
    if (how === 'cutout') {
      frontUnion.push(...stripes);
      const br = weldBridges(frontUnion, 2.6, 0.6); frontUnion.push(...br); const tie = tieLoose(frontUnion); frontUnion.push(...tie); br.push(...tie);
      if (br.length) notes.push(`${Math.round(br.length / 3)} small bridges join loose letters or ball patches to the rest.`);
      parts.push({ name: 'badge', label, w: S.w, h: S.h, cutUnion: [...frontUnion, ...(tab ? [tab] : [])], cut: holes, eng: [], main: true, res: 12, ...(hang ? { hang } : {}) });
    } else {
      const br = weldBridges(frontUnion, 2.6, 0.6); frontUnion.push(...br); frontUnion.push(...tieLoose(frontUnion));
      // the raised front goes first, so the flat picture shows the design
      parts.push({ name: 'front', label: `${label}: raised front`, w: S.w, h: S.h, cutUnion: frontUnion, cut: [...holes], eng: [], main: true, res: 12, ...(hang ? { hang } : {}) });
      parts.push({ name: 'back', label: `${label}: back`, w: S.w, h: S.h, cutUnion: [outlineD, ...extra, ...(tab ? [tab] : [])], cut: [...holes], eng: [...stripes], res: 12 });
      notes.push('Two layers: glue the raised front on the back. Paint the back or use a darker wood so the stripes and the letters stand out.');
    }
  }
  if (o.stand) {
    const fw = Math.max(50, W * 0.7), fd = Math.max(30, Math.min(70, S.h * 0.28)), slotL = tabW + 0.4;
    const foot = { name: 'foot', label: 'Stand foot', w: fw, h: fd, cut: [D(roundRect(0, 0, fw, fd, Math.min(10, fd * 0.3))), D(rect(fw / 2 - slotL / 2 - kerf / 2, fd * 0.55 - (t + kerf) / 2, fw / 2 + slotL / 2 + kerf / 2, fd * 0.55 + (t + kerf) / 2))], eng: [], score: [], slots: { count: 1, w: t, len: slotL } };
    parts.push(foot);
    notes.push(`The stand foot has a ${(t + kerf).toFixed(1)} × ${slotL.toFixed(0)} mm slot for the tab under the badge.`);
  }
  const H = S.h - top + (o.stand ? t : 0);
  return { parts, notes, size: `${Math.round(S.w)} × ${Math.round(H)} mm`, bridges: 0 };
}

const MAKERS = { logo, split, ornate, heart: heartOrn, badge: clubBadge };
const STEPS = {
  logo: o => [o.hole ? 'Hang it on a ribbon or a small nail through the hole.' : 'Glue it on a door, a box or a wall plaque, or stand it on a small easel.'],
  split: () => ['Paint the letter and the banner in two colours if you like, or leave the wood plain.', 'Hang it on the wall or glue it on a door with a small strip of double-sided tape.'],
  ornate: o => [o.hole ? 'Tie a ribbon through the loop to hang it.' : 'Hang it on the wall or glue it on a box lid.'],
  heart: () => ['Tie a ribbon through the loop to hang it on a tree, a door or a gift.'],
  badge: o => [o.badgeHow === 'layered' ? 'Cut both layers. Paint the back in the club colour if you like, then glue the raised front on it, edges lined up.' : 'Engrave first, then cut.', o.stand ? 'Push the tab under the badge into the slot of the stand foot, with a drop of glue.' : o.hole ? 'Hang it on a ribbon or a small nail through the hole.' : 'Glue it on a wall plaque, a trophy or a box lid.'],
};

export async function logosParts(opts = {}, ctx = {}) {
  const kind = MAKERS[opts.kind] ? opts.kind : 'logo', def = LOGO_DEFAULTS[kind];
  const o = { font: 'alfa', font2: 'poppins', t: 3, kerf: 0.1, shape: 'circle', symbol: 'none', how: 'engrave', text: '', line: '', line2: '', letter: 'S', hole: kind === 'heart', badgeShape: 'shield', badgeHow: 'engrave', stripes: 'vertical', ball: 'football', stars: 0, stand: false, ...opts, kind };
  o.size = Math.max(def.min, Math.min(def.max, +o.size || def.size));
  const notes = [];
  if (+opts.size && +opts.size !== o.size) notes.push(`${def.label.replace(' (mm)', '')} kept between ${def.min} and ${def.max} mm.`);
  if (kind === 'logo' && !(o.text || '').trim() && o.symbol === 'none' && !(o.line || '').trim()) o.text = 'SA';
  const r = await MAKERS[kind](o, ctx);
  if (r.message) return { message: r.message, parts: [], notes, steps: [] };
  notes.push(...(r.notes || []));
  if (kind === 'badge') {
    if (/[؀-ۿ܀-ݏ]/.test([o.text, o.line, o.line2].join(''))) notes.push('Check the Arabic, Kurdish or Sureth spelling on the screen before you cut.');
    notes.push('Make your own club\'s badge only. Do not copy a real club\'s crest or name.');
    return { parts: r.parts, notes, steps: STEPS.badge(o), sizeText: `Club badge, <b>${r.size}</b>` };
  }
  if (o.how === 'cutout') {
    notes.push('Cut-out style: every letter and picture is joined to the frame, so it comes out as one piece.');
    if (r.bridges) notes.push(`${Math.round(r.bridges)} small bridge${r.bridges > 1 ? 's join' : ' joins'} loose letters or dots to the rest. Sand them flat or leave them as part of the look.`);
  } else notes.push('Solid style: the outline is cut, the words and picture are engraved.');
  if (/[؀-ۿ܀-ݏ]/.test([o.text, o.line, o.line2, o.letter].join(''))) notes.push('Check the Arabic, Kurdish or Sureth spelling on the screen before you cut.');
  notes.push('This is your own design. Do not copy another company\'s logo.');
  return { parts: [r.part], notes, steps: STEPS[kind](o), sizeText: `${LOGO_KINDS[kind].split(':')[0].split(' (')[0]}, <b>${r.size}</b>` };
}
