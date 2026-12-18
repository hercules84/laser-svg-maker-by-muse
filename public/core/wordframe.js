// Word photo frames: a big word joined to photo windows, all cut as ONE front piece (FAMILY over a collage,
// LOVE with a tilted photo, letters down the side of a column of photos, a heart with doves and a couple,
// joined heart frames with a word). An optional spacer with photo pockets and a back make it a real frame.
// It stands on a fin at the back, slots into a base, or hangs on the wall.
// Our own drawing, made here in code: the owner's pictures gave ideas only, nothing is traced.
// Words in any script the user types (English, Arabic, Kurdish, Sureth) and any font of the app.
// wordframeParts() returns raw project parts for finishProject() in core/projects.js.
import { moveD, parsePath, flatten, transformCmds, cmdsToD, circleD, ellipseD, roundRectD, rasterizePaths } from './geom.js';
import { bboxOf, FONTS } from './text.js';
import { fieldToMask, erode, dilate, and, andNot, components, open as openMask, close as closeMask } from './mask.js';
import { compose } from './xtrees.js';
import { chordAt } from './frames.js';
import { WED_COUPLE } from './weddings.js';

export const WF_KINDS = {
  collage: 'Word over a photo collage',
  tilted: 'Word with a tilted photo',
  vertical: 'Letters down the side, photos beside',
  heartcouple: 'Heart with doves and a couple (I LOVE U)',
  heartsphoto: 'Joined heart photo frames with a word',
};
export const WF_SHAPES = { mix: 'Mixed (rectangle, oval, heart, square, circle)', rect: 'Rectangles', rounded: 'Rounded rectangles', oval: 'Ovals', circle: 'Circles', square: 'Squares', heart: 'Hearts' };
export const WF_LAYERS = { back: 'Front, spacer with photo pockets, and back', single: 'One layer (tape the photos behind)' };
export const WF_STANDS = { fin: 'Stand fin at the back', base: 'Slots into a base', wall: 'Hangs on the wall' };
export const WF_TEXTHOW = { cut: 'Cut through (stencil)', engrave: 'Engraved' };
// what each kind starts with (the app fills these in when the kind changes)
export const WF_DEFAULTS = {
  collage: { word: 'FAMILY', font: 'playfair', photos: 6, width: 300, rim: 9 },
  tilted: { word: 'LOVE', font: 'playfair', photos: 3, width: 260, rim: 9 },
  vertical: { word: 'LOVE', font: 'alfa', photos: 0, width: 190, rim: 8 },
  heartcouple: { word: '', font: 'montserrat', photos: 1, width: 240, rim: 8 },
  heartsphoto: { word: 'love', font: 'lobster', photos: 4, width: 280, rim: 7 },
};
const PHOTO_RANGE = { collage: [3, 8], tilted: [2, 4], vertical: [0, 7], heartcouple: [0, 2], heartsphoto: [2, 5] };

// ---------------------------------------------------------------- small helpers (mm, y down)
const TAU = Math.PI * 2;
const f = v => +v.toFixed(2);
const f1 = v => Math.round(v * 10) / 10;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const poly = pts => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
const rectD = (x0, y0, x1, y1) => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
const disc = (cx, cy, r, n = 20) => poly(Array.from({ length: n }, (_, i) => [cx + r * Math.cos(TAU * i / n), cy + r * Math.sin(TAU * i / n)]));
const xf = (ds, m) => ds.map(d => cmdsToD(transformCmds(parsePath(d), m)));
const rotD = (ds, deg, cx, cy) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return xf(ds, [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy]); };
const flipD = (ds, cx) => xf(ds, [-1, 0, 0, 1, 2 * cx, 0]);
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function bez(p0, p1, p2, p3, n = 16) {
  const out = [];
  for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; out.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]); }
  return out;
}
// a line of width w0 -> w1 along points: quads with round joints
function stroke(pts, w0, w1 = w0) {
  const ds = [], n = pts.length; let L = 0; const acc = [0];
  for (let i = 1; i < n; i++) { L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); acc.push(L); }
  const wAt = i => w0 + (w1 - w0) * (L ? acc[i] / L : 0);
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], l = Math.hypot(x1 - x0, y1 - y0) || 1e-6, nx = -(y1 - y0) / l, ny = (x1 - x0) / l, a = wAt(i) / 2, b = wAt(i + 1) / 2;
    ds.push(poly([[x0 + nx * a, y0 + ny * a], [x1 + nx * b, y1 + ny * b], [x1 - nx * b, y1 - ny * b], [x0 - nx * a, y0 - ny * a]]), disc(x0, y0, a, 12));
  }
  ds.push(disc(pts[n - 1][0], pts[n - 1][1], wAt(n - 1) / 2, 12));
  return ds;
}
// a scroll: leaves p heading along angle a, then winds in (dir 1 turns clockwise on screen)
function curl(p, a, r, turns, dir, n = 34) {
  const c = [p[0] + Math.cos(a + dir * Math.PI / 2) * r, p[1] + Math.sin(a + dir * Math.PI / 2) * r], out = [];
  for (let i = 0; i <= n; i++) { const t = i / n, ang = a - dir * Math.PI / 2 + dir * t * turns * TAU, rr = r * (1 - 0.7 * t); out.push([c[0] + rr * Math.cos(ang), c[1] + rr * Math.sin(ang)]); }
  return out;
}
const HEART = 'M50 92C30 76 4 60 4 33C4 15 18 5 31 5C40 5 47 10 50 18C53 10 60 5 69 5C82 5 96 15 96 33C96 60 70 76 50 92Z';
// a heart w wide centred on (cx, cy) (its own box), point down, turned by deg
function heartD(cx, cy, w, deg = 0) {
  const k = w / 92, h = 87 * k;
  const d = moveD([HEART], cx - 50 * k, cy - h / 2 - 5 * k, k);
  return deg ? rotD(d, deg, cx, cy)[0] : d[0];
}

// ---------------------------------------------------------------- photo windows
// w: { kind, x0, y0, x1, y1, rot } -> exact outline
function winD(w) {
  const cx = (w.x0 + w.x1) / 2, cy = (w.y0 + w.y1) / 2, ww = w.x1 - w.x0, hh = w.y1 - w.y0;
  let d;
  switch (w.kind) {
    case 'square': { const s = Math.min(ww, hh); d = roundRectD(cx - s / 2, cy - s / 2, cx + s / 2, cy + s / 2, 1.2); break; }
    case 'rounded': d = roundRectD(w.x0, w.y0, w.x1, w.y1, Math.min(ww, hh) * 0.14); break;
    case 'oval': d = ellipseD(cx, cy, ww / 2, hh / 2); break;
    case 'circle': d = circleD(cx, cy, Math.min(ww, hh) / 2); break;
    case 'heart': d = heartD(cx, cy, Math.min(ww, hh * 92 / 87)); break;
    default: d = roundRectD(w.x0, w.y0, w.x1, w.y1, 1.2);
  }
  return w.rot ? rotD([d], w.rot, cx, cy)[0] : d;
}
const SHAPE_NAME = { rect: 'rectangle', rounded: 'rounded rectangle', oval: 'oval', circle: 'circle', square: 'square', heart: 'heart' };

// ---------------------------------------------------------------- text
const scriptOf = s => /[܀-ݏ]/.test(s) ? 'Syrc' : /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/.test(s) ? 'Arab' : 'Latn';
function fontFor(s, font) {
  const sc = scriptOf(s);
  if (FONTS[font] && FONTS[font].script === sc) return font;
  return sc === 'Syrc' ? 'syrE' : sc === 'Arab' ? 'naskh' : (FONTS[font] ? font : 'playfair');
}
async function shapeText(ctx, s, font, notes) {
  s = String(s || '').trim();
  if (!s || !ctx.text) return null;
  try { const r = await ctx.text(s, fontFor(s, font)); return r?.d?.length ? { d: r.d, b: r.bbox || bboxOf(r.d), s } : null; } catch (e) { notes.push('The words could not be shaped: ' + e.message); return null; }
}
// place r scaled by k with its box left/top at (x, y)
const placeAt = (r, x, y, k) => moveD(r.d, x - r.b.x0 * k, y - r.b.y0 * k, k);
// fit r into a box, centred, keeping its shape
function fitInto(r, x0, y0, x1, y1) {
  const k = Math.min((x1 - x0) / r.b.w, (y1 - y0) / r.b.h);
  return { ds: moveD(r.d, (x0 + x1) / 2 - (r.b.x0 + r.b.w / 2) * k, (y0 + y1) / 2 - (r.b.y0 + r.b.h / 2) * k, k), w: r.b.w * k, h: r.b.h * k };
}

// ---------------------------------------------------------------- the dove (our own, facing right, 100 x 80 box)
function doveArt() {
  const add = [
    'M12 60C26 72 52 76 70 64C80 56 79 44 70 40C58 36 40 48 12 60Z', // body
    disc(72, 36, 9.5, 28), poly([[80, 31.5], [95, 36.5], [80.5, 41]]), // head, beak
    poly([[16, 58], [0, 52], [3, 61], [0, 70], [20, 68]]), // tail
    'M36 56C33 38 24 20 10 4C30 9 46 22 56 38C59 46 56 52 50 57Z', // near wing, raised
    'M50 50C51 33 48 17 41 2C57 12 67 27 68 42Z', // far wing
  ];
  const sub = [disc(74.5, 34, 1.7, 14), ...stroke(bez([38, 54], [36, 40], [30, 28], [22, 18], 10), 1.6), ...stroke([[6, 59], [17, 62]], 1.4), ...stroke([[5, 66], [17, 66]], 1.4)];
  return { add, sub };
}
function fitArt(a, x0, y0, x1, y1, flip = false) {
  const b = bboxOf(a.add), k = Math.min((x1 - x0) / b.w, (y1 - y0) / b.h);
  const m = ds => moveD(ds, (x0 + x1) / 2 - (b.x0 + b.w / 2) * k, (y0 + y1) / 2 - (b.y0 + b.h / 2) * k, k);
  let add = m(a.add), sub = m(a.sub || []);
  if (flip) { add = flipD(add, (x0 + x1) / 2); sub = flipD(sub, (x0 + x1) / 2); }
  return { add, sub };
}
// the app's own wedding couple, feet on the line yb, centred on cx, h tall
function coupleAt(pose, cx, yb, h, flip = false) {
  const c = WED_COUPLE(2.2, pose), b = bboxOf(c.cut), k = h / b.h;
  let add = moveD(c.cut, cx - (b.x0 + b.w / 2) * k, yb - b.y1 * k, k), eng = moveD(c.eng || [], cx - (b.x0 + b.w / 2) * k, yb - b.y1 * k, k);
  if (flip) { add = flipD(add, cx); eng = flipD(eng, cx); }
  return { add, eng, w: b.w * k };
}

// ---------------------------------------------------------------- layouts. Each returns { add, sub, wins, fill, eng, title }
// add: wood (letters, rails, pictures); wins: photo windows (a frame of rim mm grows round each); sub: cut away after;
// fill: what the back fills in besides the windows; eng: engraving.

// FAMILY over a collage: the word stands on a rail, the photos below in columns of different heights.
const COLS = { 3: [[1, 2], [2, 1], [1, 1, 1]], 4: [[2, 2], [1, 2, 1], [2, 1, 1]], 5: [[2, 1, 2], [1, 2, 2], [2, 3]], 6: [[2, 2, 2], [2, 1, 3], [3, 3]], 7: [[2, 3, 2], [3, 2, 2], [2, 2, 1, 2]], 8: [[3, 2, 3], [2, 2, 2, 2], [3, 3, 2]] };
async function collage(o, ctx) {
  const { W, r, n, seed, notes } = o, g = 1.45 * r, R = rng(seed * 7919 + n * 31 + 1);
  const word = await shapeText(ctx, o.word, o.font, notes);
  // the word: as wide as the frame, not taller than a quarter of it; baseline inside the rail
  let yR = 0, railH = r; const add = [];
  if (word) {
    const capH = Math.max(1, -word.b.y0), k = Math.min(W * 0.97 / word.b.w, W * 0.24 / capH);
    const x = (W - word.b.w * k) / 2;
    yR = capH * k - 0.55 * r;
    add.push(...placeAt(word, x, 0, k).map(d => d)); // its top at y = 0
    // placeAt puts the box top at 0; the baseline is then at capH * k (descenders below, into the rail).
    // A deep descender (an Arabic ي or ن tail, a long g or y) would hang past the rail into the photos,
    // so the rail grows down to hold it, with a margin under the tail.
    const desc = Math.max(0, word.b.y0 + word.b.h) * k;
    if (desc > 0.4 * r) railH = 0.55 * r + desc + 0.45 * r;
  }
  add.push(roundRectD(0, yR, W, yR + railH, r * 0.45));
  yR += railH - r; // the photos start under the (maybe deeper) rail
  const variants = COLS[n], counts = [...variants[seed % variants.length]];
  if (o.mirror) counts.reverse();
  const c = counts.length, usable = W - 2 * r - (c - 1) * g;
  const uniform = ['circle', 'square', 'heart'].includes(o.shapes);
  let colW, colH, hts;
  if (uniform) { // square cells: widths follow the counts
    const s1 = counts.reduce((a, k) => a + 1 / k, 0), s2 = counts.reduce((a, k) => a + (k - 1) / k, 0);
    colH = (usable + g * s2) / s1;
    colW = counts.map(k => (colH - (k - 1) * g) / k);
    hts = counts.map(k => Array(k).fill(1));
  } else {
    const wj = counts.map(() => 0.85 + R() * 0.35), ws = wj.reduce((a, b) => a + b, 0);
    colW = wj.map(v => usable * v / ws);
    const want = colW.map((w, i) => counts[i] * w / 0.86 + (counts[i] - 1) * g).sort((a, b) => a - b);
    colH = clamp(want[Math.floor(want.length / 2)], W * 0.55, W * 1.15);
    hts = counts.map(k => { const h = Array.from({ length: k }, () => 0.78 + R() * 0.5); return h; });
  }
  const y0 = yR + r, wins = [];
  let x = r;
  for (let i = 0; i < c; i++) {
    const k = counts[i], tot = hts[i].reduce((a, b) => a + b, 0), avail = colH - (k - 1) * g;
    let y = y0;
    for (let j = 0; j < k; j++) { const h = avail * hts[i][j] / tot; wins.push({ x0: x, y0: y, x1: x + colW[i], y1: y + h, col: i }); y += h + g; }
    x += colW[i] + g;
  }
  // shapes
  const used = {}; let hearts = 0;
  for (const w of wins) {
    if (o.shapes !== 'mix') { w.kind = o.shapes; continue; }
    const a = (w.x1 - w.x0) / (w.y1 - w.y0);
    let cand = a < 0.8 ? ['oval', 'rect'] : a > 1.28 ? ['rect', 'oval', 'rounded'] : ['heart', 'square', 'circle', 'rounded'];
    if (hearts >= Math.max(1, Math.floor(n / 3))) cand = cand.filter(s => s !== 'heart');
    cand.sort((p, q) => (used[p] || 0) - (used[q] || 0) || (q === 'heart') - (p === 'heart') || R() - 0.5);
    w.kind = cand[0]; used[w.kind] = (used[w.kind] || 0) + 1; if (w.kind === 'heart') hearts++;
  }
  const yB = y0 + colH + r;
  if (o.stand !== 'wall' || wins.some(w => w.y1 > y0 + colH - 1 && !['rect', 'rounded'].includes(w.kind))) add.push(roundRectD(0, yB - r, W, yB, r * 0.45));
  return { add, wins, title: 'Word over a photo collage' };
}

// LOVE with a tilted photo: the word on a solid block; a tall photo on one side, a tilted one breaking out of
// the top on the other, and one or two below it.
async function tilted(o, ctx) {
  const { W, r, n, seed, notes } = o, g = 1.3 * r;
  const word = await shapeText(ctx, o.word, o.font, notes);
  const add = [];
  let yS = 0, capK = 0;
  if (word) {
    const capH = Math.max(1, -word.b.y0), k = Math.min(W * 0.98 / word.b.w, W * 0.3 / capH);
    add.push(...placeAt(word, (W - word.b.w * k) / 2, 0, k));
    yS = capH * k - 0.5 * r; capK = capH * k;
  }
  const Hs = W * 0.74, Lw = (W - 2 * r - g) * 0.4, xR = r + Lw + g, xR1 = W - r;
  add.push(roundRectD(0, yS, W, yS + Hs, r * 0.6));
  const wins = [{ kind: 'rect', x0: r, y0: yS + r, x1: r + Lw, y1: yS + Hs - r }];
  const below = n - 2, hb = below ? (Hs - 2 * r - g) * 0.4 : 0;
  if (below) {
    const bw = (xR1 - xR - (below - 1) * g) / below;
    for (let i = 0; i < below; i++) wins.push({ kind: 'rect', x0: xR + i * (bw + g), y0: yS + Hs - r - hb, x1: xR + i * (bw + g) + bw, y1: yS + Hs - r });
  }
  // the tilted one: its box breaks out of the top by a quarter of the word's height
  const deg = (7 + (seed % 4) * 1.6) * (o.mirror ? -1 : 1), a = Math.abs(deg) * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a);
  const top = yS + r - Math.min(capK * 0.3, Hs * 0.16), bot = yS + Hs - r - (below ? hb + g : 0);
  const bw = xR1 - xR + r * 0.5, bh = bot - top; // its rotated box must fit in here
  // largest w x h with ratio 1.3 (landscape) whose turned box fits bw x bh
  const ratio = below ? 1.32 : 0.8;
  const hh = Math.min(bw / (ratio * cs + sn), bh / (ratio * sn + cs)), ww = hh * ratio, cx = (xR + xR1) / 2 + r * 0.25, cy = (top + bot) / 2;
  wins.push({ kind: 'rect', x0: cx - ww / 2, y0: cy - hh / 2, x1: cx + ww / 2, y1: cy + hh / 2, rot: deg, outline: true });
  // mirrored: the tall photo goes to the right (the block is the same both ways; the word stays as it is)
  return { add, wins: o.mirror ? wins.map(w => ({ ...w, x0: W - w.x1, x1: W - w.x0 })) : wins, title: 'Word with a tilted photo' };
}

// Letters down one side, a column of photos beside them.
async function vertical(o, ctx) {
  const { r, notes } = o, g = 1.3 * r;
  let letters = Array.from(String(o.word || '').replace(/\s+/g, ''));
  if (letters.length > 7) { notes.push('Only the first 7 letters fit down the side.'); letters = letters.slice(0, 7); }
  if (!letters.length) letters = Array.from('LOVE');
  const L = [];
  for (const ch of letters) { const s = await shapeText(ctx, ch, o.font, notes); if (s) L.push(s); }
  const n = L.length || 1, p = o.n || n;
  const mh = Math.max(...L.map(s => s.b.h)), mw = Math.max(...L.map(s => s.b.w)), rho = mw / mh;
  const W = o.W, ar = 0.8;
  const ch = (W - 1.4 * r + ar * (2 * r + (p - 1) * g) / p) / (ar * n / p + rho * 1.02);
  const H = n * ch, Pw = 2 * r + ar * (H - 2 * r - (p - 1) * g) / p, k = ch * 1.03 / mh;
  const add = [], wins = [];
  const wh = (H - 2 * r - (p - 1) * g) / p;
  for (let j = 0; j < p; j++) wins.push({ kind: o.shapes === 'mix' ? 'rect' : o.shapes, x0: r, y0: r + j * (wh + g), x1: Pw - r, y1: r + j * (wh + g) + wh });
  add.push(roundRectD(0, 0, Pw, H, r * 0.5));
  const Wd = Pw + mw * k - 0.65 * r;
  // letters on the left when mirrored, and for Arabic and Sureth (they read from the right)
  const left = !!o.mirror !== (scriptOf(letters.join('')) !== 'Latn');
  for (const [i, s] of L.entries()) {
    const yc = (i + 0.5) * ch, w = s.b.w * k, x = left ? mw * k - w : Pw - 0.65 * r;
    add.push(...moveD(s.d, x - s.b.x0 * k, yc - (s.b.y0 + s.b.h / 2) * k, k));
  }
  if (left) { // the photo column moves to the right of the letters
    const dx = mw * k - 0.65 * r;
    add[0] = moveD([add[0]], dx, 0)[0];
    for (const w of wins) { w.x0 += dx; w.x1 += dx; }
  }
  return { add, wins, title: 'Letters down the side, photos beside', Wd };
}

// A heart with "I LOVE U" in a small heart on top, two doves, a couple inside, swirls and a base.
async function heartCouple(o, ctx) {
  const { W, r, n, notes } = o, u = W / 100;
  const add = [], sub = [], eng = [], wins = [];
  const hw = 72 * u, hc = [50 * u, 60 * u], heart = heartD(hc[0], hc[1], hw);
  const hb = bboxOf([heart]);
  add.push(heart);
  sub.push({ d: heart, grow: -r });
  // the small heart on top, over the dip of the big one
  const sw = 35 * u, sc = [50 * u, hb.y0 + 3 * u], small = heartD(sc[0], sc[1], sw);
  // doves on the two humps, facing out
  const dv = doveArt(), dy0 = hb.y0 - 15 * u, dy1 = hb.y0 + 9 * u;
  const dl = fitArt(dv, 3 * u, dy0, 33 * u, dy1, true), dr = fitArt(dv, 67 * u, dy0, 97 * u, dy1, false);
  // inside: a soft floor in the point of the heart, the couple standing on it
  const yFloor = hb.y0 + hb.h * 0.8;
  const floor = 'M' + Array.from({ length: 41 }, (_, i) => { const x = hb.x0 + hb.w * i / 40; return `${f(x)} ${f(yFloor + Math.sin(i / 40 * Math.PI * 2) * 1.6 * u)}`; }).join('L') + `L${f(hb.x1)} ${f(hb.y1 + 5)}L${f(hb.x0)} ${f(hb.y1 + 5)}Z`;
  const nP = clamp(n, 0, 2);
  const cx = nP === 1 ? (o.mirror ? 42 : 58) * u : 50 * u, chh = (nP === 2 ? 0.43 : 0.5) * hb.h;
  const cp = coupleAt('embrace', cx, yFloor + 1.5 * u, chh, !!o.mirror);
  // round photos in the humps
  const pr = (nP === 2 ? 10.5 : 12.5) * u, py = hb.y0 + hb.h * 0.32;
  const spots = nP === 2 ? [31, 69] : nP === 1 ? [o.mirror ? 67 : 33] : [];
  for (const sx of spots) wins.push({ kind: 'circle', x0: sx * u - pr, y0: py - pr, x1: sx * u + pr, y1: py + pr });
  // swirls each side of the point, and the base it stands on
  const yb = hb.y1 + 1.2 * u, baseH = Math.max(r * 0.9, 6 * u);
  const lw = Math.max(3.2, r * 0.45, 2.6 * u);
  const swirls = [];
  for (const sg of [-1, 1]) {
    const X = x => 50 * u + sg * x * u;
    // a tall leaf from the base that leans on the side of the heart
    const y1 = hb.y0 + hb.h * 0.62, c1 = chordAt([heart], y1), hx = c1 ? (sg > 0 ? c1[1] : c1[0]) - sg * r * 0.4 : X(30);
    swirls.push(...stroke(bez([X(19), yb + 0.5 * u], [X(30), yb - 5 * u], [hx + sg * 11 * u, y1 + 10 * u], [hx, y1], 18), lw * 1.35, lw * 0.75));
    // a scroll that winds out at the side
    const p0 = [X(31), yb + 0.5 * u], top = [X(37), yb - 11 * u];
    swirls.push(...stroke(bez(p0, [X(35), yb - 2 * u], [X(40), yb - 6 * u], top, 12), lw * 1.1, lw * 0.85));
    swirls.push(...stroke(curl(top, -Math.PI / 2 - sg * 0.5, 4.2 * u, 0.95, sg), lw * 0.85, lw * 0.55));
    // a small curl by the point
    const p2 = [X(9), yb + 0.5 * u], t2 = [X(13), yb - 6 * u];
    swirls.push(...stroke(bez(p2, [X(10), yb - 2 * u], [X(13), yb - 3 * u], t2, 8), lw * 0.95, lw * 0.75));
    swirls.push(...stroke(curl(t2, -Math.PI / 2 + sg * 0.4, 2.6 * u, 0.9, -sg), lw * 0.75, lw * 0.5));
  }
  const base = roundRectD(12 * u, yb, 88 * u, yb + baseH, baseH * 0.45);
  const layers = { pre: [heart], interior: { d: heart, grow: -r }, inner: [floor], innerClip: heart, art: [small, ...dl.add, ...dr.add, ...cp.add, ...swirls, base], artSub: [...dl.sub, ...dr.sub] };
  // words in the small heart
  const lines = splitLines(o.small);
  const tEng = [], tCut = [];
  if (lines.length) {
    const shaped = []; for (const s of lines) { const t = await shapeText(ctx, s, o.font, notes); if (t) shaped.push(t); }
    const sb = bboxOf([small]), boxes = lineBoxes(shaped.length, sb);
    for (const [i, t] of shaped.entries()) { const b = boxes[i]; (o.textHow === 'engrave' ? tEng : tCut).push(...fitInto(t, b[0], b[1], b[2], b[3]).ds); }
    if (o.textHow === 'engrave') eng.push(...tEng);
  }
  eng.push(...cp.eng);
  return { layers, wins, eng, textCut: tCut, title: 'Heart with doves and a couple' };
}
function splitLines(s) {
  const t = String(s || '').trim(); if (!t) return [];
  if (t.includes('\n')) return t.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 3);
  const w = t.split(/\s+/);
  if (w.length === 3 && w[1].length >= w[0].length && w[1].length >= w[2].length) return w; // I / LOVE / U
  if (w.length >= 3) { const m = Math.ceil(w.length / 2); return [w.slice(0, m).join(' '), w.slice(m).join(' ')]; }
  return [t];
}
// boxes for 1 to 3 lines inside the small heart (narrower lower down)
function lineBoxes(n, b) {
  const cx = b.x0 + b.w / 2, top = b.y0 + b.h * 0.15, bot = b.y0 + b.h * 0.76, rows = [];
  const wts = n === 3 ? [1, 1.05, 1] : n === 2 ? [1, 1] : [1];
  const tot = wts.reduce((a, c) => a + c, 0); let y = top;
  for (let i = 0; i < n; i++) {
    const hh = (bot - top) * wts[i] / tot, mid = y + hh / 2, half = b.w * (0.37 - 0.5 * Math.max(0, (mid - b.y0) / b.h - 0.4));
    rows.push([cx - half, y + hh * 0.08, cx + half, y + hh * 0.92]); y += hh;
  }
  return rows;
}

// Joined heart frames with a word, and a couple beside them if wanted.
// Each set: the first heart [width, turn]; each next one [joins heart i, direction from it (degrees, 0 = right,
// 90 = down), width, turn]; the word [touches heart i, direction, width, turn]. Widths are parts of the frame's width.
const HEART_SETS = {
  2: { hearts: [[56, -8], [0, 138, 40, 10]], word: [1, 205, 34, -14] },
  3: { hearts: [[50, -8], [0, 168, 30, 12], [1, 75, 40, -5]], word: [2, 185, 30, 0] },
  4: { hearts: [[46, -8], [0, 170, 25, 14], [1, 100, 30, 8], [2, 22, 36, -6]], word: [2, 196, 28, -14] },
  5: { hearts: [[44, -8], [0, 168, 24, 12], [1, 102, 26, -6], [2, 32, 30, 6], [3, -12, 24, -10]], word: [2, 198, 26, -16] },
};
const ringPts = d => flatten(parsePath(d), 0.4)[0] || [];
function inside(p, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
function segDist(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1, t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l, 0, 1); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); }
// how deep the outline A pushes into the outline B (mm)
function depth(A, B) { let m = 0; for (const p of A) if (inside(p, B)) { let d = Infinity; for (let i = 0; i < B.length; i++) d = Math.min(d, segDist(p, B[i], B[(i + 1) % B.length])); m = Math.max(m, d); } return m; }
// move shape (made by mk(cx, cy)) out from c0 along ang until it only pushes ov mm into the outline P
function touch(mk, c0, ang, P, ov, far) {
  const ux = Math.cos(ang * Math.PI / 180), uy = Math.sin(ang * Math.PI / 180);
  for (let dd = far; dd > 0; dd -= 0.5) { const c = [c0[0] + ux * dd, c0[1] + uy * dd]; if (depth(ringPts(mk(c[0], c[1])), P) >= ov) return c; }
  return c0;
}
function heartCluster(set, Wc, r, wordR) {
  const hs = [];
  for (const [i, h] of set.hearts.entries()) {
    const [pi, ang, w, deg] = i ? h : [-1, 0, h[0], h[1]], ow = w / 100 * Wc; // outer width
    if (!i) { hs.push({ c: [0, 0], ow, deg }); continue; }
    const p = hs[pi], P = ringPts(heartD(p.c[0], p.c[1], p.ow, p.deg));
    const c = touch((x, y) => heartD(x, y, ow, deg), p.c, ang, P, r * 0.55, (p.ow + ow) * 0.75);
    hs.push({ c, ow, deg });
  }
  let word = null;
  if (wordR) { // the word's box, turned, pushed against its heart's frame by a little less than the frame's width
    const [hi, ang, w, deg] = set.word, ww = w / 100 * Wc, wh = ww * wordR, p = hs[hi], P = ringPts(heartD(p.c[0], p.c[1], p.ow, p.deg));
    const mk = (x, y) => rotD([rectD(x - ww / 2, y - wh / 2, x + ww / 2, y + wh / 2)], deg, x, y)[0];
    word = { c: touch(mk, p.c, ang, P, r * 0.45, (p.ow + ww) * 0.8), ww, wh, deg };
  }
  return { hs, word };
}
async function heartsPhoto(o, ctx) {
  const { W, r, n, notes } = o;
  const set = HEART_SETS[clamp(n, 2, 5)], couple = !!o.couple, mir = !!o.mirror;
  const top = [], wins = [], eng = [], add = [];
  const word = await shapeText(ctx, o.word, o.font, notes), wordR = word ? word.b.h / word.b.w : 0;
  // lay the cluster out once, then again at the size that fills the width (with the couple beside it)
  let Wc = W * (couple ? 0.72 : 1), cl, box;
  for (let pass = 0; pass < 3; pass++) {
    cl = heartCluster(set, Wc, r, wordR);
    const ds = cl.hs.map(h => heartD(h.c[0], h.c[1], h.ow, h.deg));
    if (cl.word) ds.push(rotD([rectD(cl.word.c[0] - cl.word.ww / 2, cl.word.c[1] - cl.word.wh / 2, cl.word.c[0] + cl.word.ww / 2, cl.word.c[1] + cl.word.wh / 2)], cl.word.deg, cl.word.c[0], cl.word.c[1])[0]);
    box = bboxOf(ds);
    const cw = couple ? box.h * 0.45 - 1.6 * r : 0;
    Wc *= (W - cw) / box.w;
  }
  const X = x => mir ? W - (x - box.x0) : x - box.x0, Y = y => y - box.y0, sg = mir ? -1 : 1;
  for (const h of cl.hs) {
    const cx = X(h.c[0]), cy = Y(h.c[1]), hwid = h.ow - 2 * r, hh = 87 * hwid / 92;
    wins.push({ kind: 'heart', x0: cx - hwid / 2, y0: cy - hh / 2, x1: cx + hwid / 2, y1: cy + hh / 2, rot: h.deg * sg });
  }
  if (word && cl.word) { // on top of the frames; it reads the same way when mirrored
    const { c, ww, deg } = cl.word, cx = X(c[0]), cy = Y(c[1]), k = ww / word.b.w;
    top.push(...rotD(moveD(word.d, cx - (word.b.x0 + word.b.w / 2) * k, cy - (word.b.y0 + word.b.h / 2) * k, k), deg * sg, cx, cy));
  }
  const yb = box.h + r * 0.1;
  if (couple) { // beside the big heart, her arm reaching over its frame
    const A = bboxOf([winD(wins[0])]), hgt = (yb - A.y0 + r) * 0.98;
    const c0 = WED_COUPLE(2.2, 'lift'), cb = bboxOf(c0.cut), cw = cb.w * hgt / cb.h;
    const cx = mir ? A.x0 - r - cw / 2 + r * 1.6 : A.x1 + r + cw / 2 - r * 1.6;
    const cp = coupleAt('lift', cx, yb, hgt, mir);
    top.push(...cp.add); eng.push(...cp.eng);
  }
  if (o.stand !== 'wall') { // a ledge to stand on
    const b = bboxOf([...wins.map(winD), ...top]), bh = Math.max(r * 0.9, 6);
    add.push(roundRectD(b.x0 + b.w * 0.06, yb - bh * 0.55, b.x1 - b.w * 0.05, yb + bh * 0.45, bh * 0.45));
  }
  return { add, top, wins, eng, title: 'Joined heart photo frames with a word' };
}

// ---------------------------------------------------------------- the pieces
const LAYOUT = { collage, tilted, vertical, heartcouple: heartCouple, heartsphoto: heartsPhoto };

// a raster of a piece to look for solid wood (3 px per mm)
function woodMask(d, w, h) {
  const px = 3, W = Math.ceil(w * px) + 2, H = Math.ceil(h * px) + 2;
  return { m: fieldToMask(rasterizePaths([d], W, H, px, 0, 0, 1), 0.5), W, H, px };
}
function solid(M, x0, y0, x1, y1) {
  const { m, W, H, px } = M;
  const i0 = Math.floor(x0 * px), i1 = Math.ceil(x1 * px), j0 = Math.floor(y0 * px), j1 = Math.ceil(y1 * px);
  if (i0 < 0 || j0 < 0 || i1 >= W || j1 >= H) return false;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (!m[j * W + i]) return false;
  return true;
}
// nearest x to x0 (scanning out both ways) where test(x) holds
function scanX(x0, xmin, xmax, test) { for (let s = 0; s <= Math.max(x0 - xmin, xmax - x0); s += 0.5) { if (x0 + s <= xmax && test(x0 + s)) return x0 + s; if (s && x0 - s >= xmin && test(x0 - s)) return x0 - s; } return null; }
// a keyhole to hang it on a nail: a round hole with a narrow slot above it
function keyhole(x, y) {
  const r = 4.5, a0 = Math.asin(2 / r), pts = [[x - 2, y - 8], [x + 2, y - 8]];
  for (let i = 0; i <= 40; i++) { const a = -Math.PI / 2 + a0 + (2 * Math.PI - 2 * a0) * i / 40; pts.push([x + r * Math.cos(a), y + r * Math.sin(a)]); }
  return poly(pts);
}

export async function wordframeParts(opts = {}, ctx = {}) {
  const kind = WF_KINDS[opts.kind] ? opts.kind : 'collage', D = WF_DEFAULTS[kind];
  const t = +opts.t || 3, kerf = +opts.kerf || 0;
  const notes = [], warnings = [], steps = [];
  const layers = WF_LAYERS[opts.layers] ? opts.layers : 'back', stand = WF_STANDS[opts.stand] ? opts.stand : 'fin';
  const r = clamp(+opts.rim || D.rim, 6, 20);
  const [pMin, pMax] = PHOTO_RANGE[kind];
  let n = Math.round(opts.photos ?? D.photos); if (!isFinite(n)) n = D.photos;
  if (n < pMin || n > pMax) { const m = clamp(n, pMin, pMax); if (!(kind === 'vertical' && n === 0)) notes.push(`This design takes ${pMin} to ${pMax} photos: it has ${m} now.`); n = m; }
  const o = { kind, word: opts.word ?? D.word, small: opts.small ?? 'I LOVE U', font: opts.font || D.font, textHow: opts.textHow === 'engrave' ? 'engrave' : 'cut', shapes: WF_SHAPES[opts.shapes] ? opts.shapes : 'mix', seed: Math.max(0, Math.round(+opts.seed || 0)), mirror: !!opts.mirror, couple: opts.couple !== false, n, r, stand, notes };
  if (kind === 'heartcouple') o.word = '';
  let W = clamp(+opts.width || D.width, 150, 380);
  // build; if it comes out taller than the bed, build it again narrower
  let L, wins, B, pass = 0;
  for (;;) {
    L = await LAYOUT[kind]({ ...o, W }, ctx);
    wins = L.wins.map(w => ({ ...w, d: winD(w) }));
    B = bboxOf([...(L.add || []), ...(L.layers?.art || []), ...(L.layers?.pre || []), ...wins.map(w => w.d)]);
    const big = Math.max(B.w + 2 * r, B.h + 2 * r + (stand === 'base' ? t : 0));
    if (big <= 392 || pass++ > 3) break;
    W = Math.floor(W * 386 / big);
  }
  if (W < (+opts.width || D.width) - 0.5) notes.push(`Made ${W} mm wide so it stays inside the 400 × 400 mm bed.`);

  // ---- the front: wood added, a frame of rim mm grown round every window, windows cut away
  const winDs = wins.map(w => w.d), ly = L.layers;
  const front = [];
  if (ly) front.push({ add: ly.pre }, { sub: [ly.interior.d], grow: ly.interior.grow }, { add: ly.inner, clip: [ly.innerClip], clipGrow: -r + 0.6 }, { add: ly.art });
  if (L.add?.length) front.push({ add: L.add });
  if (winDs.length) front.push({ add: winDs, grow: r });
  front.push({ fn: (m, C) => closeMask(m, C.W, C.H, 0.9 * C.res) }); // no slivers between letters and frames
  if (winDs.length) front.push({ sub: winDs });
  if (L.top?.length) front.push({ add: L.top });
  if (ly?.artSub?.length) front.push({ sub: ly.artSub });
  if (L.textCut?.length) front.push({ sub: L.textCut });
  if (L.sub?.length) front.push({ sub: L.sub });
  // letters a little bolder (thin font hairlines and the middles of cut letters), so every join is about 2 mm or more
  front.push({ fn: (m, C) => { // bolder step by step while a thin join is left (small words in a fine serif font)
    let o = m;
    for (const g of [0.4, 0.6, 0.8]) { o = dilate(m, C.W, C.H, g * C.res); const c = components(erode(o, C.W, C.H, 1.05 * C.res), C.W, C.H); if (c.areas.filter(a => a > C.res * C.res).length <= 1) break; }
    return o;
  } });
  if (winDs.length) front.push({ sub: winDs });
  const lineOn = opts.line !== false;
  const engFn = (m, C) => {
    let e = null;
    if (lineOn && winDs.length) { // a fine line round each photo, and round a tilted frame's outside where it crosses the word
      const a = Math.min(2.2, r * 0.28), lw = 0.55;
      e = andNot(dilate(C.raster(winDs), C.W, C.H, (a + lw) * C.res), dilate(C.raster(winDs), C.W, C.H, a * C.res));
      const tiltDs = wins.filter(w => w.outline).map(w => w.d);
      if (tiltDs.length) { const ring = andNot(dilate(C.raster(tiltDs), C.W, C.H, (r - 0.5) * C.res), dilate(C.raster(tiltDs), C.W, C.H, (r - 0.5 - lw) * C.res)); for (let i = 0; i < e.length; i++) e[i] |= ring[i]; }
    }
    if (!e) return null;
    return and(e, erode(m, C.W, C.H, 1.1 * C.res));
  };
  const area = (B.w + 2 * r + 6) * (B.h + 2 * r + 6), res = Math.min(7, Math.max(3.4, Math.sqrt(2.4e6 / area)));
  const fc = compose(front, { pad: r + 3, res, bridge: Math.max(3, r * 0.4), minIsland: 1.5, minHole: 1.2, smooth: 0.2, engFn, trim: 12 });
  const sx = -fc.dx, sy = -fc.dy; // layout -> part: subtract (sx, sy)
  const toPart = ds => moveD(ds, -sx, -sy);
  const frontD = fc.d, PW = f1(fc.w), PH = f1(fc.h);
  const winP = toPart(winDs);
  const fillP = toPart([...winDs, ...(L.fillExtra || [])]);
  const eng = [...(fc.engD ? [fc.engD] : []), ...toPart(L.eng || [])];
  const frontPart = { name: 'front', label: 'Front (word and photo frames, one piece)', w: PW, h: PH, cut: [frontD], eng, score: [], main: true };
  const parts = [frontPart];

  // ---- spacer with photo pockets, and the back
  const ov = clamp(r * 0.42, 2.5, 4.5);
  let back = null, spacer = null;
  if (layers === 'back') {
    const bc = compose([{ add: [frontD] }, { add: fillP, grow: 0.8 }], { pad: 3, res: Math.min(res, 5), connect: false, minIsland: 4, minHole: 2, smooth: 0.15, trim: 0 });
    const backD = moveD([bc.d], -bc.dx, -bc.dy)[0];
    const sc = compose([{ add: [backD] }, { sub: winP, grow: ov }, { fn: (m, C) => openMask(m, C.W, C.H, 1 * C.res) }], { pad: 3, res: Math.min(res, 5), connect: false, minIsland: 30, minHole: 2, smooth: 0.15, trim: 0 });
    const spD = moveD([sc.d], -sc.dx, -sc.dy)[0];
    spacer = { name: 'spacer', label: 'Spacer (photo pockets)', w: PW, h: PH, cut: [spD], eng: [], score: [] };
    back = { name: 'back', label: 'Back', w: PW, h: PH, cut: [backD], eng: [], score: [] };
    parts.push(spacer, back);
  }
  const holder = back || frontPart; // the piece the stand and the hanging holes go into

  // ---- stand or hanging
  const view = { kind: 'wordframe', t, front: 'front', back: back ? 'back' : '', spacer: spacer ? 'spacer' : '', wins: winP, shapes: wins.map(w => w.kind), stand };
  let standDone = stand;
  const M = woodMask(holder.cut[0], PW, PH);
  if (stand === 'fin') {
    const slotW = t + 0.2 - kerf;
    let ok = null;
    for (const [sc, a1] of [[1, 0.22], [1, 0.34], [1, 0.44], [0.85, 0.22], [0.85, 0.38], [0.7, 0.22], [0.7, 0.38], [0.55, 0.3], [0.42, 0.3]]) {
      const hs = Math.min(150, PH * 0.62) * sc, tw = Math.min(18, hs * 0.18), u1 = hs * a1, u2 = hs * Math.max(0.68, a1 + 0.36), sl = tw + 0.2 - kerf;
      const test = x => [u1, u2].every(uu => solid(M, x - slotW / 2 - 2.2, PH - uu - sl / 2 - 2.2, x + slotW / 2 + 2.2, PH - uu + sl / 2 + 2.2));
      const x = scanX(PW / 2, PW * 0.2, PW * 0.8, test);
      if (x != null) { ok = { x, hs, tw, u1, u2, sl }; break; }
    }
    if (ok) {
      for (const uu of [ok.u1, ok.u2]) holder.cut.push(rectD(ok.x - slotW / 2, PH - uu - ok.sl / 2, ok.x + slotW / 2, PH - uu + ok.sl / 2));
      parts.push(finPart(ok.hs, ok.tw, ok.u1, ok.u2, t));
      view.fin = { x: f1(ok.x), hs: f1(ok.hs) };
      if (!back) notes.push('The two slots for the stand go through the front, in a strip of solid wood.');
    } else { standDone = 'base'; warnings.push('There is no solid place for the stand fin\'s slots on this design, so it slots into a base instead. Add the back plate to use the fin.'); }
  }
  if (standDone === 'base') {
    // a tab under the flat bottom, into a slot in a base
    const y = PH - 1.2, runs = []; let a = null;
    for (let x = 0; x <= PW; x += 0.5) { const s = solid(M, x, y - 0.6, x, y); if (s && a === null) a = x; if ((!s || x + 0.5 > PW) && a !== null) { runs.push([a, x]); a = null; } }
    runs.sort((p, q) => (q[1] - q[0]) - (p[1] - p[0]) || Math.abs((p[0] + p[1]) / 2 - PW / 2) - Math.abs((q[0] + q[1]) / 2 - PW / 2));
    const run = runs[0] || [PW * 0.3, PW * 0.7], tabW = clamp((run[1] - run[0]) * 0.7, 20, Math.min(140, PW * 0.5)), tx = (run[0] + run[1]) / 2;
    const tab = rectD(tx - tabW / 2, PH - 1.5, tx + tabW / 2, PH + t);
    frontPart.cut = [compose([{ add: [frontPart.cut[0], tab] }], { pad: 3, res: Math.min(res, 6), connect: false, minIsland: 4, minHole: 0.6, smooth: 0.12, trim: 0 })].map(c => moveD([c.d], -c.dx, -c.dy)[0]);
    frontPart.h = f1(PH + t);
    const BW = Math.max(tabW + 60, Math.min(PW * 0.8, 360)), BD = clamp(PH * 0.26, 55, 95);
    const slotL = tabW + 0.4 - kerf, slotW = t + 0.2 - kerf, scy = BD * 0.42; // a little play along the tab: its traced ends can be 0.1 mm out
    const baseCut = [roundRectD(0, 0, BW, BD, Math.min(14, BD * 0.3)), rectD(BW / 2 - slotL / 2, scy - slotW / 2, BW / 2 + slotL / 2, scy + slotW / 2)];
    parts.push({ name: 'base', label: 'Base with slot', w: f1(BW), h: f1(BD), cut: baseCut, eng: [], score: [] });
    view.base = { tab: [f1(tx), f1(PH)], slot: [f1(BW / 2), f1(scy)] };
    if (back) notes.push('Only the front has the tab: glue the spacer and the back on behind it, level with its bottom edge.');
  }
  if (standDone === 'wall') {
    const holes = [];
    if (back) { // keyholes in the back, in solid wood, as high as they go
      const kt = (x, y) => solid(M, x - 7, y - 12, x + 7, y + 7);
      for (const fx of [0.25, 0.75]) {
        let got = null;
        for (let y = 14; y < PH * 0.5 && !got; y += 1) { const x = scanX(PW * fx, PW * (fx - 0.15), PW * (fx + 0.15), xx => kt(xx, y)); if (x != null) got = [x, y]; }
        if (got) holes.push(keyhole(got[0], got[1]));
      }
    } else { // two small holes through the front
      for (const fx of [0.2, 0.8]) {
        let got = null;
        for (let y = 6; y < PH * 0.5 && !got; y += 1) { const x = scanX(PW * fx, PW * (fx - 0.15), PW * (fx + 0.15), xx => solid(M, xx - 5.5, y - 5.5, xx + 5.5, y + 5.5)); if (x != null) got = [x, y]; }
        if (got) holes.push(circleD(got[0], got[1], 2));
      }
    }
    if (holes.length === 2) holder.cut.push(...holes);
    else warnings.push('There was no solid place for two hanging holes: hang it with a picture hanger glued on the back.');
  }

  // ---- photo sizes to print
  const sizes = wins.map((w, i) => { const b = bboxOf([winP[i]]), e = back ? ov : Math.min(5, r * 0.55); return { kind: w.kind, w: Math.ceil(b.w + 2 * e), h: Math.ceil(b.h + 2 * e) }; });
  if (sizes.length) {
    notes.push('Print the photos at least this size, then trim them:');
    sizes.forEach((z, i) => notes.push(`Photo ${i + 1}: ${z.w} × ${z.h} mm${z.kind === 'rect' ? '' : ' (' + SHAPE_NAME[z.kind] + ')'}`));
  }
  const shaped = sizes.some(s => s.kind !== 'rect' && s.kind !== 'square');
  if (back) notes.push(`Each pocket in the spacer is ${f1(ov)} mm bigger than its window all round${shaped ? ': lay the spacer on the photo and draw round the pocket to trim it' : ''}.`);
  if (kind === 'heartcouple' && o.textHow === 'cut') notes.push('The words in the small heart are cut through, with small bridges that hold the middles of letters like O and A.');
  notes.push('Check the spelling of the words before cutting, above all words typed in Arabic, Kurdish or Sureth.');
  if (kind === 'vertical' && scriptOf(String(o.word)) !== 'Latn') notes.push('Arabic and Sureth letters stand one under the other in their separate forms.');

  steps.push('Lift the front out of the sheet gently: the letters and the thin parts of the frames are delicate until it is glued.');
  if (back) steps.push('Trim each photo to its pocket in the spacer, lay the spacer behind the front and drop the photos into the pockets, face to the front.', 'Glue the back on behind the spacer (wood glue round the edges only, so the photos can be changed later if you leave one side unglued). Clamp and let it dry.');
  else steps.push('Trim each photo a little bigger than its window and tape it on the back of the front.');
  if (standDone === 'fin') steps.push(`Push the stand's two tabs into the two slots${back ? ' in the back' : ''}, with its long straight edge down: the frame leans back a little and stands on its bottom edge.`);
  if (standDone === 'base') steps.push('Push the tab under the frame down into the slot of the base until the frame sits flat on it. A drop of glue in the slot keeps it there.');
  if (standDone === 'wall') steps.push(back ? 'Hang it on two nails through the keyholes in the back.' : 'Hang it on two small nails or a picture wire through the two holes.');

  const sizeText = `${f1(PW)} × ${f1(standDone === 'base' ? PH + t : PH)} mm, ${wins.length} photo${wins.length === 1 ? '' : 's'}${layers === 'back' ? ', 3 layers' : ', one layer'}`;
  view.photoSizes = sizes;
  return { parts, notes, warnings, steps, sizeText, view, title: L.title };
}

// The stand fin: a triangle square to the back with two tabs that push into the two slots.
function finPart(hs, tw, u1, u2, t) {
  const lean = 75 * Math.PI / 180, foot = hs * 0.5;
  const F = [foot * Math.sin(lean), hs - foot * Math.cos(lean)];
  const tab = u => { const yc = hs - u, h2 = tw / 2; return [[0, yc + h2], [-t, yc + h2], [-t, yc - h2], [0, yc - h2]]; };
  const pts = [[0, hs], ...tab(u1), ...tab(u2), [0, 0], [Math.min(14, foot * 0.4), 0], F];
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), mx = Math.min(...xs), my = Math.min(...ys);
  return { name: 'stand', label: 'Stand (tabs push into the slots)', w: f1(Math.max(...xs) - mx), h: f1(Math.max(...ys) - my), cut: [poly(pts.map(([x, y]) => [x - mx, y - my]))], eng: [], score: [] };
}
