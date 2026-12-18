// Decor pieces: a first communion chalice stand, a vase stand (two halves slot together), a Ramadan lantern,
// Islamic plaques set from typed Arabic text, and ornate tissue and napkin boxes with flowing swirl panels.
// Every drawing here is our own, built in code from simple shapes; nothing is traced from pictures, and
// calligraphy is never traced: the words are set from typed text in an Arabic font.
// Shapes are composed on a fine grid (wood added, windows cut away), floating bits are joined with short
// wood bridges, and the result is traced into one exact cut outline with its holes.
import { circleD, ellipseD, roundRectD, moveD, parsePath, transformCmds, cmdsToD } from './geom.js';
import { erode, dilate, andNot } from './mask.js';
import { stencilFix } from './textcross.js';
import { bboxOf, FONTS } from './text.js';
import { compose } from './xtrees.js';
import { fingerBox } from './templates.js';

export const DECOR_KINDS = {
  chalice: 'First communion chalice stand (two pieces slot together)',
  vase: 'Vase stand (two halves slot together, with a top plate)',
  lantern: 'Ramadan lantern (mosque, minarets, moons and stars)',
  medallions: 'Islamic plaque: two round medallions joined by a band',
  cartouche: 'Islamic plaque: Bismillah and words in framed panels',
  trio: 'Islamic plaque: three stacked panels (Bismillah, a surah, a closing line)',
  tissue: 'Ornate tissue box cover (flowing swirl panels)',
  napkin: 'Ornate napkin box (open top, flowing swirl panels)',
};
// what each kind starts from: size (mm), words, font, and what the boxes mean
export const DECOR_HOW = { engrave: 'Words engraved', cut: 'Words cut through (stencil with small bridges)' };
export const DECOR_PIECES = { one: 'One piece (panels joined)', three: 'Three separate panels' };
export const DECOR_DEFAULTS = {
  chalice: { size: 220, text1: 'IHS', text2: '', text3: '', name: '', font: 'cinzel', sizeLabel: 'Height (mm)', t1: 'Letters on the round disc', t2: '', t3: '' },
  vase: { size: 240, text1: '', text2: '', text3: '', name: '', font: 'lobster', sizeLabel: 'Height (mm)', t1: '', t2: '', t3: '' },
  lantern: { size: 200, text1: 'رمضان كريم', text2: 'Ramadan Kareem', text3: '', name: '', font: 'amiri', sizeLabel: 'Height (mm)', t1: 'Greeting on the front', t2: 'Words on the back', t3: '' },
  medallions: { size: 280, text1: 'الله', text2: 'محمد', text3: '', name: '', font: 'amiri', sizeLabel: 'Height (mm)', t1: 'Words in the top circle', t2: 'Words in the bottom circle', t3: '' },
  cartouche: { size: 260, text1: 'بسم الله الرحمن الرحيم', text2: 'الحمد لله رب العالمين', text3: 'صدق الله العظيم', name: '', font: 'amiri', sizeLabel: 'Height (mm)', t1: 'Top panel', t2: 'Middle panel', t3: 'Bottom panel' },
  trio: { size: 320, text1: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ', text2: '', text3: 'صَدَقَ اللَّهُ الْعَظِيمُ', lines: 'قُلْ هُوَ اللَّهُ أَحَدٌ\nاللَّهُ الصَّمَدُ\nلَمْ يَلِدْ وَلَمْ يُولَدْ\nوَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ', name: '', font: 'amiri', sizeLabel: 'Height (mm)', t1: 'Top line', t2: '', t3: 'Bottom line' },
  tissue: { size: 245, text1: '', text2: '', text3: '', name: '', font: 'lobster', sizeLabel: 'Inside length (mm)', t1: '', t2: '', t3: '' },
  napkin: { size: 175, text1: '', text2: '', text3: '', name: '', font: 'lobster', sizeLabel: 'Inside size (mm)', t1: '', t2: '', t3: '' },
};

// ---------------------------------------------------------------- drawing helpers (mm, y down)
const f = v => +v.toFixed(2);
const TAU = Math.PI * 2;
const poly = pts => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
const rect = (x0, y0, x1, y1) => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
const disc = (x, y, r, n = 28) => poly(Array.from({ length: n }, (_, i) => [x + r * Math.cos(TAU * i / n), y + r * Math.sin(TAU * i / n)]));
function starPts(cx, cy, R, r = R * 0.42, n = 5, a0 = -Math.PI / 2) {
  const p = [];
  for (let i = 0; i < 2 * n; i++) { const a = a0 + Math.PI * i / n, q = i % 2 ? r : R; p.push([cx + q * Math.cos(a), cy + q * Math.sin(a)]); }
  return p;
}
const star = (cx, cy, R, r, n, a0) => poly(starPts(cx, cy, R, r, n, a0));
const star8 = (cx, cy, R) => star(cx, cy, R, R * 0.62, 8, -Math.PI / 2);
function bez(p0, p1, p2, p3, n = 24) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
  }
  return out;
}
function spiral(cx, cy, r0, r1, a0, turns, dir = 1, n = 50) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = a0 + dir * t * turns * TAU, r = r0 + (r1 - r0) * Math.pow(t, 0.8);
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return out;
}
// a line of width w along points, as overlapping quads and round joints
function stroke(pts, w0, w1 = w0) {
  const ds = [], n = pts.length;
  let L = 0; const acc = [0];
  for (let i = 1; i < n; i++) { L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); acc.push(L); }
  const wAt = i => w0 + (w1 - w0) * (L ? acc[i] / L : 0);
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    const l = Math.hypot(x1 - x0, y1 - y0) || 1e-6, nx = -(y1 - y0) / l, ny = (x1 - x0) / l;
    const a = wAt(i) / 2, b = wAt(i + 1) / 2;
    ds.push(poly([[x0 + nx * a, y0 + ny * a], [x1 + nx * b, y1 + ny * b], [x1 - nx * b, y1 - ny * b], [x0 - nx * a, y0 - ny * a]]));
    ds.push(disc(x0, y0, a, 12));
  }
  ds.push(disc(pts[n - 1][0], pts[n - 1][1], wAt(n - 1) / 2, 12));
  return ds;
}
// closed leaf along a curve, widest at `at`, pointed at the tip
function leafAlong(pts, wMax, at = 0.35) {
  const n = pts.length, L = [], R = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[Math.min(n - 1, i + 1)], o = pts[Math.max(0, i - 1)];
    const dx = q[0] - o[0], dy = q[1] - o[1], l = Math.hypot(dx, dy) || 1;
    const t = i / (n - 1), w = wMax * (t < at ? 0.35 + 0.65 * t / at : Math.pow((1 - t) / (1 - at), 0.8)) / 2;
    L.push([p[0] - dy / l * w, p[1] + dx / l * w]); R.push([p[0] + dy / l * w, p[1] - dx / l * w]);
  }
  return poly([...L, ...R.reverse()]);
}
const xform = (ds, m) => ds.map(d => cmdsToD(transformCmds(parsePath(d), m)));
const flipX = (ds, cx = 0) => xform(ds, [-1, 0, 0, 1, 2 * cx, 0]);
const mirrorPts = (pts, cx = 0) => pts.map(([x, y]) => [2 * cx - x, y]);
const sym = (ds, cx = 0) => [...ds, ...flipX(ds, cx)];
// a five-petal flower of wood
function flower(cx, cy, r) { return [disc(cx, cy, r * 0.5), ...Array.from({ length: 5 }, (_, i) => { const a = -Math.PI / 2 + TAU * i / 5; return disc(cx + r * 0.55 * Math.cos(a), cy + r * 0.55 * Math.sin(a), r * 0.45); })]; }
// a crescent opening to the right (or left)
function crescent(cx, cy, r, dir = 1, n = 40) {
  // outer circle minus an offset circle, drawn as one outline
  const d = r * 0.42, r2 = r * 0.84;
  const pts = [];
  // intersection angles of the two circles
  const x = (r * r - r2 * r2 + d * d) / (2 * d), a = Math.acos(Math.max(-1, Math.min(1, x / r))), b = Math.acos(Math.max(-1, Math.min(1, (x - d) / r2)));
  for (let i = 0; i <= n; i++) { const t = a + (TAU - 2 * a) * i / n; pts.push([cx + dir * r * Math.cos(t), cy + r * Math.sin(t)]); }
  for (let i = 0; i <= n; i++) { const t = (TAU - b) - (TAU - 2 * b) * i / n; pts.push([cx + dir * (d + r2 * Math.cos(t)), cy + r2 * Math.sin(t)]); }
  return poly(pts);
}
// distance from a point to a polyline
function distToPts(pts, x, y) { let m = Infinity; for (const [px, py] of pts) m = Math.min(m, Math.hypot(px - x, py - y)); return m; }

// ---------------------------------------------------------------- text
const scriptOf = s => /[܀-ݏ]/.test(s) ? 'Syrc' : /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/.test(s) ? 'Arab' : 'Latn';
function fontFor(s, font) {
  const sc = scriptOf(s);
  if (FONTS[font] && FONTS[font].script === sc) return font;
  return sc === 'Syrc' ? 'syriac' : sc === 'Arab' ? 'amiri' : (FONTS[font] ? font : 'cinzel');
}
async function shapeText(ctx, s, font) {
  const r = await ctx.text(s, fontFor(s, font));
  return { d: r.d, b: r.bbox || bboxOf(r.d) };
}
// fit lines of text into a box (centred)
async function fitText(ctx, s, font, [x0, y0, x1, y1], { gap = 0.28 } = {}) {
  const lines = String(s || '').split('\n').map(l => l.trim()).filter(Boolean);
  if (!lines.length || !ctx.text) return [];
  const sh = await Promise.all(lines.map(l => shapeText(ctx, l, font)));
  const lh = Math.max(...sh.map(r => r.b.h)), tw = Math.max(...sh.map(r => r.b.w));
  const ds = []; let y = 0;
  sh.forEach(r => { ds.push(...moveD(r.d, -r.b.x0 - r.b.w / 2, y - r.b.y0 + (lh - r.b.h) / 2)); y += lh * (1 + gap); });
  const th = y - lh * gap;
  const k = Math.min((x1 - x0) / tw, (y1 - y0) / th);
  const b = bboxOf(ds);
  return moveD(ds, (x0 + x1) / 2 - (b.x0 + b.w / 2) * k, (y0 + y1) / 2 - (b.y0 + b.h / 2) * k, k);
}

// ---------------------------------------------------------------- composing
const subpaths = d => String(d || '').split(/(?=M)/).filter(s => s.trim());
// trace layers but keep the original coordinates
function traced(layers, opts) { const c = compose(layers, opts); return c.d ? moveD([c.d], -c.dx, -c.dy)[0] : ''; }
// windows only: trace a slab with windows and drop its outer edge, leaving the window outlines
function holesOf(slab, layers, opts = {}) {
  const d = traced([{ add: [slab] }, ...layers], { pad: 2, ...opts });
  const subs = subpaths(d);
  if (subs.length < 2) return [];
  let big = 0, bigA = -1;
  subs.forEach((s, i) => { const b = bboxOf([s]); const a = b ? b.w * b.h : 0; if (a > bigA) { bigA = a; big = i; } });
  return subs.filter((s, i) => i !== big);
}
// an engraved line just inside the edge of a shape
function insetRing(d, gap, lw) {
  const c = compose([{ add: [d] }, { fn: (m, C) => andNot(erode(m, C.W, C.H, gap * C.res), erode(m, C.W, C.H, (gap + lw) * C.res)) }], { connect: false, minIsland: 0.3, pad: 1, smooth: 0.15 });
  return c.d ? moveD([c.d], -c.dx, -c.dy) : [];
}
// place a finished outline (already in its own coordinates) as a part with its origin at the top left
function partFrom(name, label, d, eng = [], extra = {}) {
  const b = bboxOf([d]);
  return { name, label, w: f(b.w), h: f(b.h), cut: moveD([d], -b.x0, -b.y0), eng: eng.length ? moveD(eng, -b.x0, -b.y0) : [], ...extra, ...(extra.hang ? { hang: [f(extra.hang[0] - b.x0), f(extra.hang[1] - b.y0)] } : {}) };
}

// ---------------------------------------------------------------- flowing swirl panel (Art Nouveau style, our own)
// One window with an arched top; inside, a stem with a tulip and two whiplash curls with leaves, all wood
// joined to the frame. Returns the drawing in the box [x0, y0, x1, y1] as { win, add }.
function swirlCell([x0, y0, x1, y1], bar = 2.6, flip = false) {
  const w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2;
  const ys = y0 + Math.min(h * 0.3, w * 0.45);
  const L = bez([x0, ys], [x0, y0 + (ys - y0) * 0.25], [cx - w * 0.22, y0], [cx, y0], 16);
  const archPts = [[x0, y1], ...L, ...mirrorPts(L.slice(0, -1).reverse(), cx), [x1, y1]];
  const win = poly(archPts.map(([x, y], i) => [x, y]));
  const add = [];
  // stem from the bottom edge up to the tulip
  const ty = y0 + h * 0.34;
  add.push(...stroke([[cx, y1 + 2], [cx, ty + h * 0.06]], bar * 1.05, bar));
  // tulip: three petals
  const pw = Math.min(w * 0.18, h * 0.16);
  add.push(leafAlong(bez([cx, ty + h * 0.08], [cx, ty], [cx, ty - h * 0.08], [cx, ty - h * 0.17], 14), pw, 0.4));
  for (const s of [-1, 1]) add.push(leafAlong(bez([cx, ty + h * 0.08], [cx + s * w * 0.08, ty + h * 0.02], [cx + s * w * 0.15, ty - h * 0.06], [cx + s * w * 0.12, ty - h * 0.13], 14), pw * 0.8, 0.45));
  // whiplash curls from low on the stem out to the sides, ending in a curl
  for (const s of [-1, 1]) {
    const sx = flip ? -s : s;
    const p0 = [cx, y1 - h * 0.2], p3 = [cx + sx * w * 0.3, y0 + h * 0.52];
    const c = bez(p0, [cx + sx * w * 0.05, y1 - h * 0.42], [cx + sx * w * 0.42, y1 - h * 0.25], p3, 20);
    const rr = Math.min(w, h) * 0.1;
    const sp = spiral(p3[0] - sx * rr, p3[1], rr, rr * 0.25, 0, 0.8, -sx, 26).map(([x, y]) => [x, y]);
    const sp2 = sp.map(([x, y]) => [x, y]);
    // start the curl where the curve ends
    const off = [p3[0] - sp2[0][0], p3[1] - sp2[0][1]];
    add.push(...stroke(c, bar), ...stroke(sp2.map(([x, y]) => [x + off[0], y + off[1]]), bar, bar * 0.85));
    // a leaf off the curve, and a tie from the curve to the side wall so nothing hangs loose
    const m = c[11];
    add.push(leafAlong(bez(m, [m[0] + sx * w * 0.08, m[1] + h * 0.03], [m[0] + sx * w * 0.16, m[1] + h * 0.06], [m[0] + sx * w * 0.2, m[1] + h * 0.14], 12), Math.min(w * 0.12, h * 0.1), 0.4));
    const q = c[16];
    add.push(...stroke(bez(q, [q[0] + sx * w * 0.08, q[1] - h * 0.02], [cx + s * w * 0.5 - sx * 1, q[1] - h * 0.08], [cx + s * w * 0.5 + s * 2, q[1] - h * 0.16], 12), bar * 0.9));
  }
  // small drops low in the corners joined to the bottom edge
  for (const s of [-1, 1]) add.push(...stroke(bez([cx + s * w * 0.42, y1 + 2], [cx + s * w * 0.42, y1 - h * 0.1], [cx + s * w * 0.36, y1 - h * 0.14], [cx + s * w * 0.3, y1 - h * 0.12], 10), bar * 0.9));
  return { win, add };
}
// a row of swirl windows across a panel region; `keep` is a box left plain (for a name)
function swirlPanelHoles([x0, y0, x1, y1], { bar = 2.6, gap = 5, keep = null, cells = 0 } = {}) {
  const w = x1 - x0, h = y1 - y0;
  if (w < 20 || h < 25) return [];
  let n = cells || Math.max(1, Math.round(w / (h * 0.72)));
  const cw = (w - (n - 1) * gap) / n;
  const wins = [], add = [];
  for (let i = 0; i < n; i++) {
    const cx0 = x0 + i * (cw + gap), box = [cx0, y0, cx0 + cw, y1];
    if (keep && cx0 < keep[2] && cx0 + cw > keep[0]) continue;
    const c = swirlCell(box, bar, i % 2 === 1);
    wins.push(c.win); add.push(...c.add);
  }
  if (!wins.length) return [];
  const slab = rect(x0 - 6, y0 - 6, x1 + 6, y1 + 6);
  return holesOf(slab, [{ sub: wins }, { add }], { bridge: 2.4 });
}

// ---------------------------------------------------------------- the two-piece stands
// half-slot pieces: A has its slot from the top, B from the bottom; both stand in a "+" slot in the base
function crossSlotBase({ R, tabW, slot, scallops = 18, name = '', font, ctx, art = null }) {
  const add = [disc(0, 0, R, 64)];
  if (scallops) for (let i = 0; i < scallops; i++) { const a = TAU * i / scallops; add.push(disc(R * 0.96 * Math.cos(a), R * 0.96 * Math.sin(a), R * Math.sin(Math.PI / scallops) * 1.05, 20)); }
  const L = tabW + 0.4, s = slot;
  const d = traced([{ add }, { sub: [rect(-L / 2, -s / 2, L / 2, s / 2), rect(-s / 2, -L / 2, s / 2, L / 2)] }], { connect: false, smooth: 0.1 });
  return d;
}
async function baseEng({ R, tabW, name, font, ctx }) {
  const eng = [...insetRing(disc(0, 0, R * 0.9, 64), 0, 0.8)];
  if (name) {
    const yA = tabW / 2 + 4, yB = R * 0.84, half = Math.sqrt(Math.max(0, 1 - Math.pow((yA + yB) / 2 / (R * 0.88), 2))) * R * 0.8;
    eng.push(...await fitText(ctx, name, font, [-half, yA, half, yB], { gap: 0.2 }));
  }
  return eng;
}

async function chaliceStand(o, ctx) {
  const notes = [], steps = [];
  let H = +o.size || 220;
  if (H < 180) { H = 180; notes.push('Height raised to 180 mm so the lattice and branches stay strong enough to cut.'); }
  if (H > 330) { H = 330; notes.push('Height limited to 330 mm so each piece fits the bed.'); }
  const k = H / 200, t = o.t, s = o.slot;
  const U = (x, y) => [x * k, y * k];
  const P = pts => poly(pts.map(([x, y]) => U(x, y)));
  const bowlTop = 44, bowlBot = 98, rim = 36, bot = 9;
  const hw = y => bot + (rim - bot) * Math.sqrt(Math.max(0, 1 - Math.pow((y - bowlTop) / (bowlBot - bowlTop), 2)));
  const side = Array.from({ length: 31 }, (_, i) => { const y = bowlTop + (bowlBot - bowlTop) * i / 30; return [hw(y), y]; });
  const cup = P([...side, ...mirrorPts(side.slice().reverse())]);
  const body = [cup, roundRectD(...U(-rim - 2.5, bowlTop - 5), ...U(rim + 2.5, bowlTop + 1.5), 1.5 * k),
    rect(...U(-6, bowlBot - 3), ...U(6, 168)), ellipseD(...U(0, 112), 11 * k, 6 * k), ellipseD(...U(0, 150), 9 * k, 5 * k),
    P([[-7, 165], [7, 165], [34, 189], [-34, 189]]), roundRectD(...U(-38, 188), ...U(38, 196), 2 * k)];
  const tabW = 56 * k, bottom = 196 * k;
  body.push(rect(-tabW / 2, bottom - 0.5, tabW / 2, bottom + t));
  // branches with leaves and flowers on both sides (one side drawn, then mirrored)
  const br = [];
  const bw = Math.max(2.8, 3 * k);
  const main = bez(U(-5, 160), U(-30, 154), U(-60, 128), U(-58, 76), 26);
  br.push(...stroke(main, bw * 1.2, bw));
  const sub1 = bez(main[10], U(-50, 136), U(-72, 120), U(-72, 100), 16);
  br.push(...stroke(sub1, bw));
  const sub2 = bez(main[18], U(-56, 110), U(-46, 96), U(-44, 84), 12);
  br.push(...stroke(sub2, bw * 0.9));
  br.push(...flower(...main[main.length - 1], 7.5 * k), ...flower(...sub1[sub1.length - 1], 6.5 * k), ...flower(...sub2[sub2.length - 1], 5.5 * k));
  for (const [c, i, dir] of [[main, 6, 1], [main, 14, -1], [main, 21, 1], [sub1, 8, -1], [sub1, 12, 1]]) {
    const p = c[i], q = c[i + 1], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l * dir, ny = dx / l * dir, L = 14 * k;
    br.push(leafAlong(bez(p, [p[0] + nx * L * 0.4 + dx / l * L * 0.3, p[1] + ny * L * 0.4 + dy / l * L * 0.3], [p[0] + nx * L * 0.8 + dx / l * L * 0.4, p[1] + ny * L * 0.8 + dy / l * L * 0.4], [p[0] + nx * L + dx / l * L * 0.7, p[1] + ny * L + dy / l * L * 0.7], 12), 7 * k, 0.4));
  }
  // lattice of little four-petal windows in the cup, clear of the middle (where the slot runs)
  const holes = [];
  const hr = 3.5;
  for (let y = bowlTop + 9; y < bowlBot - 4; y += 10) {
    const off = (Math.round((y - bowlTop) / 10) % 2) * 5;
    for (let x = -rim + off; x <= rim; x += 10) {
      if (Math.abs(x) < 8.5) continue;
      if (Math.abs(x) + hr + 3.2 > hw(y - hr) || Math.abs(x) + hr + 3.2 > hw(y + hr)) continue;
      const [cx, cy] = U(x, y), r = 1.55 * k;
      holes.push(disc(cx, cy, r * 1.05), disc(cx + 2 * k, cy, r), disc(cx - 2 * k, cy, r), disc(cx, cy + 2 * k, r), disc(cx, cy - 2 * k, r));
    }
  }
  const mid = (((bowlTop - 5) * k) + bottom + t) / 2;
  const pieces = [];
  for (const which of ['A', 'B']) {
    const add = [...body, ...br, ...flipX(br)];
    const eng = [];
    let hostC = null;
    if (which === 'B') {
      const hc = U(0, 21), R = 17 * k;
      add.push(star(hc[0], hc[1], R * 1.42, R * 1.05, 16, -Math.PI / 2), disc(hc[0], hc[1], R, 48));
      hostC = [hc, R];
    }
    const slotR = which === 'A' ? rect(-s / 2, -5, s / 2, mid) : rect(-s / 2, mid, s / 2, bottom + t + 5);
    const d = traced([{ add }, { sub: holes }, { sub: [slotR] }], { bridge: 2.6, smooth: 0.15 });
    if (hostC) {
      const [[hx, hy], R] = hostC;
      eng.push(...insetRing(disc(hx, hy, R, 48), 1.6, 0.8));
      eng.push(...await fitText(ctx, o.text1 || 'IHS', o.font || 'cinzel', [hx - R * 0.66, hy - R * 0.32, hx + R * 0.66, hy + R * 0.52]));
      eng.push(rect(hx - 0.7, hy - R * 0.78, hx + 0.7, hy - R * 0.4), rect(hx - R * 0.16, hy - R * 0.68, hx + R * 0.16, hy - R * 0.56));
    }
    pieces.push(partFrom(which === 'A' ? 'chalice-a' : 'chalice-b', which === 'A' ? 'Chalice piece A (slot from the top)' : 'Chalice piece B with the disc (slot from the bottom)', d, eng, which === 'B' ? { main: true } : {}));
  }
  const R = Math.max(48, 62 * k);
  const bd = crossSlotBase({ R, tabW, slot: s });
  const beng = await baseEng({ R, tabW, name: o.name, font: o.font, ctx });
  pieces.push(partFrom('base', 'Scalloped base with a cross slot', bd, beng));
  pieces.sort((a, b) => (b.main ? 1 : 0) - (a.main ? 1 : 0));
  notes.push(`Two chalice pieces slot together at right angles (slots ${f(s)} mm wide for ${t} mm wood) and stand in the cross slot of the round base.`,
    'The disc on piece B carries the letters; change them in the first box (IHS by default).');
  if (o.name) notes.push('The name and date are engraved on the base.');
  steps.push('Engrave first, then cut the two chalice pieces and the base.',
    'Hold piece B upright with its slot opening at the bottom. Slide piece A down over it from above, slot into slot, until the bottoms are level.',
    'Push the four tabs at the bottom into the cross slot in the base.',
    `If it is tight, sand inside the slots; if it is loose, make the slot 0.1 mm narrower (now ${f(s)} mm) or add a drop of glue.`,
    'Paint it white or gold for a first communion table.');
  const b = pieces.find(p => p.main);
  return { parts: pieces, notes, steps, sizeText: `${Math.round(b.w)} × ${Math.round(b.h)} mm chalice stand` };
}

// smooth outline half-widths through control points (Catmull-Rom)
function curveHW(ctrl) {
  return y => {
    let i = 0; while (i < ctrl.length - 2 && ctrl[i + 1][0] < y) i++;
    const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    const t = Math.max(0, Math.min(1, (y - p1[0]) / ((p2[0] - p1[0]) || 1))), t2 = t * t, t3 = t2 * t;
    return 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  };
}
async function vaseStand(o, ctx) {
  const notes = [], steps = [];
  let H = +o.size || 240;
  if (H < 180) { H = 180; notes.push('Height raised to 180 mm so the cut-outs stay strong enough.'); }
  if (H > 340) { H = 340; notes.push('Height limited to 340 mm so each half fits the bed.'); }
  const k = H / 200, t = o.t, s = o.slot;
  const U = (x, y) => [x * k, y * k];
  const hw = curveHW([[0, 30], [7, 30], [14, 22], [40, 17], [75, 36], [112, 44], [150, 34], [176, 17], [184, 16], [192, 26], [200, 27]]);
  const side = Array.from({ length: 81 }, (_, i) => { const y = 200 * i / 80; return [hw(y) * k, y * k]; });
  const outline = poly([...side, ...mirrorPts(side.slice().reverse())]);
  const tabT = 34 * k, tabB = 40 * k;
  const add = [outline, rect(-tabT / 2, -t, tabT / 2, 0.5), rect(-tabB / 2, 200 * k - 0.5, tabB / 2, 200 * k + t)];
  // ornate windows: two tall swirl windows each side of the body, a pair of drops in the neck
  const wins = [], orn = [], bar = Math.max(2.6, 2.4 * k);
  const cellSide = (sx) => {
    for (const [ya, yb] of [[58, 108], [114, 166]]) {
      const inner = 9, pts = [];
      for (let i = 0; i <= 20; i++) { const y = ya + (yb - ya) * i / 20; pts.push([sx * Math.max(inner + 6, hw(y) - 7.5), y]); }
      const win = poly([[sx * inner, yb], [sx * inner, ya + 6], ...pts.map(p => p), [sx * Math.max(inner + 6, hw(yb) - 7.5), yb]].map(([x, y]) => U(x, y)));
      wins.push(win);
      // a curl from the inner edge with a leaf, and a tie to the outer edge
      const x0 = inner, cy = (ya + yb) / 2, xo = hw(cy) - 7.5;
      const c = bez(U(sx * x0, yb - 4), U(sx * (x0 + 14), yb - 10), U(sx * (xo - 2), cy + 12), U(sx * ((x0 + xo) / 2 + 4), cy - 4), 20);
      orn.push(...stroke(c, bar));
      const e = c[c.length - 1], rr = Math.min(7, (xo - x0) * 0.22) * k;
      const sp = spiral(e[0] - sx * rr, e[1], rr, rr * 0.25, 0, 0.75, sx > 0 ? -1 : 1, 24);
      const off = [e[0] - sp[0][0], e[1] - sp[0][1]];
      orn.push(...stroke(sp.map(([x, y]) => [x + off[0], y + off[1]]), bar, bar * 0.85));
      const m = c[8];
      orn.push(leafAlong(bez(m, [m[0] + sx * 4 * k, m[1] - 6 * k], [m[0] + sx * 3 * k, m[1] - 12 * k], [m[0] - sx * 2 * k, m[1] - 17 * k], 12), 7 * k, 0.4));
      orn.push(...stroke(bez(U(sx * x0, ya + 10), U(sx * (x0 + 8), ya + 6), U(sx * (xo - 6), ya + 8), U(sx * (xo + 3), ya + 4), 14), bar * 0.9));
    }
  };
  cellSide(1); cellSide(-1);
  const drops = [];
  for (const sx of [-1, 1]) drops.push(leafAlong(bez(U(sx * 9, 46), U(sx * 9.5, 38), U(sx * 9, 30), U(sx * 8.6, 22), 12), 5.5 * k, 0.6));
  const top0 = 0, bot0 = 200 * k + t;
  const mid = (top0 + bot0) / 2;
  const pieces = [];
  for (const which of ['A', 'B']) {
    const slotR = which === 'A' ? rect(-s / 2, -t - 5, s / 2, mid) : rect(-s / 2, mid, s / 2, bot0 + 5);
    const d = traced([{ add }, { sub: wins }, { add: orn }, { sub: drops }, { sub: [slotR] }], { bridge: 2.6, smooth: 0.15 });
    pieces.push(partFrom(which === 'A' ? 'vase-a' : 'vase-b', which === 'A' ? 'Vase half A (slot from the top)' : 'Vase half B (slot from the bottom)', d, [], which === 'A' ? { main: true } : {}));
  }
  const R = Math.max(50, hw(196) * k + 18);
  pieces.push(partFrom('base', 'Round base with a cross slot', crossSlotBase({ R, tabW: tabB, slot: s, scallops: 0 }), await baseEng({ R, tabW: tabB, name: o.name, font: o.font, ctx })));
  const Rt = Math.max(40, hw(4) * k + 14);
  pieces.push(partFrom('top', 'Top plate with a cross slot (holds a pot or flowers)', crossSlotBase({ R: Rt, tabW: tabT, slot: s, scallops: 16 }), insetRing(disc(0, 0, Rt * 0.9, 48), 0, 0.8)));
  notes.push(`The two vase halves slot together at right angles (slots ${f(s)} mm wide for ${t} mm wood). The tabs at the bottom go into the base and the tabs at the top into the top plate.`);
  if (o.name) notes.push('The name is engraved on the base.');
  steps.push('Cut the two vase halves, the base and the top plate.',
    'Hold half B upright with its slot opening at the bottom. Slide half A down over it from above, slot into slot, until the ends are level.',
    'Push the bottom tabs into the cross slot of the base, then press the top plate onto the top tabs.',
    'Glue the joints if it will hold a pot. Stand a small pot or a jar of flowers on the top plate.');
  const b = pieces[0];
  return { parts: pieces, notes, steps, sizeText: `${Math.round(b.w)} × ${Math.round(b.h)} mm vase stand` };
}

// ---------------------------------------------------------------- the Ramadan lantern
function mosqueArt([x0, y0, x1, y1], bar) {
  const w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2;
  const ys = y0 + h * 0.36;
  const L = bez([x0, ys], [x0, y0 + h * 0.12], [cx - w * 0.2, y0 + h * 0.05], [cx, y0], 18);
  const archPts = [[x0, y1], ...L, ...mirrorPts(L.slice(0, -1).reverse(), cx), [x1, y1]];
  const win = poly(archPts);
  const add = [], sub = [];
  // mosque on the bottom edge: hall, dome with a point, two minarets
  const by = y1 + 1, hallW = w * 0.56, hallH = h * 0.2;
  add.push(rect(cx - hallW / 2, by - hallH, cx + hallW / 2, by));
  const dR = hallW * 0.36, dY = by - hallH;
  const dome = [];
  for (let i = 0; i <= 24; i++) { const a = Math.PI + Math.PI * i / 24; dome.push([cx + dR * Math.cos(a), dY + dR * 0.95 * Math.sin(a)]); }
  add.push(poly([[cx - dR, dY + 1], ...dome, [cx + dR, dY + 1]]));
  add.push(poly([[cx - dR * 0.22, dY - dR * 0.9], [cx, dY - dR * 1.35], [cx + dR * 0.22, dY - dR * 0.9]]));
  add.push(...stroke([[cx, dY - dR * 1.3], [cx, dY - dR * 1.55]], Math.max(bar * 0.8, 2.2)));
  add.push(crescent(cx, dY - dR * 1.68, Math.max(3.2, dR * 0.2), 1));
  const mw = Math.max(5.5, w * 0.075), mh = h * 0.52;
  for (const s of [-1, 1]) {
    const mx = cx + s * (hallW / 2 + mw * 0.2);
    add.push(rect(mx - mw / 2, by - mh, mx + mw / 2, by), rect(mx - mw * 0.8, by - mh * 0.7, mx + mw * 0.8, by - mh * 0.7 + 2.6));
    add.push(poly([[mx - mw / 2, by - mh + 0.5], [mx, by - mh - mw * 1.4], [mx + mw / 2, by - mh + 0.5]]));
  }
  // door and windows in the hall
  const dw = hallW * 0.16, dh = hallH * 0.62;
  sub.push(poly([[cx - dw / 2, by - 2.6], [cx - dw / 2, by - dh * 0.7], ...bez([cx - dw / 2, by - dh * 0.7], [cx - dw / 2, by - dh], [cx, by - dh], [cx, by - dh * 1.08], 8), ...bez([cx, by - dh * 1.08], [cx, by - dh], [cx + dw / 2, by - dh], [cx + dw / 2, by - dh * 0.7], 8), [cx + dw / 2, by - 2.6]]));
  for (const s of [-1, 1]) {
    const wx = cx + s * hallW * 0.3, ww = hallW * 0.09, wh = hallH * 0.36;
    if (ww > 2.2) sub.push(roundRectD(wx - ww / 2, by - hallH * 0.75, wx + ww / 2, by - hallH * 0.75 + wh, ww / 2));
  }
  // hanging crescent and star in the sky, on a thin chain from the top of the arch
  const mr = Math.min(w, h) * 0.09, my = y0 + h * 0.2;
  add.push(...stroke([[cx, y0 - 1], [cx, my - mr * 0.9]], Math.max(2.2, bar * 0.8)));
  add.push(crescent(cx, my, mr, 1));
  add.push(star(cx + mr * 0.15, my, mr * 0.42, mr * 0.18, 5), ...stroke([[cx - mr * 0.2, my], [cx + mr * 0.2, my]], 2.2));
  // little stars in the spandrels (cut through)
  const sp = [];
  for (const s of [-1, 1]) {
    const R = Math.min(w * 0.06, 6), sx = cx + s * (w / 2 - R - 2.5), sy = y0 + R + 2.5;
    if (distToPts(archPts, sx, sy) > R + 3) sp.push(star8(sx, sy, R));
  }
  return { win, add, sub, extra: sp };
}
function minaretArt([x0, y0, x1, y1], bar) {
  const w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2;
  const mw = Math.max(10, w * 0.3), wins = [];
  const domeH = mw * 1.25, top = y0 + mw * 0.9 + domeH;
  const segs = 3, gapB = Math.max(3.2, bar * 1.3);
  const sh = (y1 - top - (segs - 1) * gapB) / segs;
  for (let i = 0; i < segs; i++) {
    const ya = top + i * (sh + gapB), wi = mw * (1 + i * 0.12);
    wins.push(roundRectD(cx - wi / 2, ya, cx + wi / 2, ya + sh, Math.min(2, wi / 5)));
  }
  // onion dome over the first section
  const dy = top - gapB, dr = mw * 0.62, on = [];
  for (let i = 0; i <= 28; i++) {
    const t = i / 28, a = Math.PI * t;
    const r = dr * Math.sin(a) * (1 - 0.35 * t);
    on.push([cx - r, dy - domeH * t]);
  }
  wins.push(poly([...on, ...mirrorPts(on.slice().reverse(), cx)]));
  const extra = [crescent(cx, dy - domeH - mw * 0.45, Math.max(3, mw * 0.3), 1)];
  // moons and stars around the minaret
  const room = (w - mw * 1.4) / 2;
  if (room > 9) for (const s of [-1, 1]) {
    const ex = cx + s * (mw * 0.7 + room / 2), R = Math.min(room * 0.32, 7);
    extra.push(star(ex, y0 + h * 0.32, R, R * 0.42, 5), crescent(ex, y0 + h * 0.55, R * 1.05, -s), star8(ex, y0 + h * 0.8, R * 0.9));
  }
  return { wins, extra };
}
async function lantern(o, ctx) {
  const notes = [], steps = [];
  let H = +o.size || 200;
  if (H < 150) { H = 150; notes.push('Height raised to 150 mm so the mosque and minarets stay strong enough.'); }
  if (H > 360) { H = 360; notes.push('Height limited to 360 mm to fit the bed.'); }
  const t = o.t, kerf = o.kerf, X = Math.round(H * 0.6), Z = H;
  const fb = fingerBox({ X, Y: X, Z, t, kerf, bottom: true, top: true });
  const bar = Math.max(2.6, H * 0.013);
  const m = 2 * t + 5, bandH = Math.max(14, Z * 0.12);
  const region = [m, t + 5, X - m, Z - t - 5 - bandH];
  const parts = [];
  for (const nm of ['front', 'back']) {
    const a = mosqueArt(region, bar);
    const holes = holesOf(rect(region[0] - 4, region[1] - 4, region[2] + 4, region[3] + 4), [{ sub: [a.win] }, { add: a.add }, { sub: a.sub }], { bridge: 2.4 });
    const words = nm === 'front' ? o.text1 : o.text2;
    const eng = await fitText(ctx, words, o.font, [m + 2, Z - t - 4 - bandH + 2, X - m - 2, Z - t - 6]);
    parts.push({ name: nm, label: nm === 'front' ? 'Front (mosque, greeting)' : 'Back (mosque, words)', w: X, h: Z, cut: [fb[nm].d, ...holes, ...a.extra], eng, ...(nm === 'front' ? { main: true } : {}) });
  }
  for (const nm of ['left', 'right']) {
    const r2 = [m, t + 5, X - m, Z - t - 6];
    const a = minaretArt(r2, bar);
    parts.push({ name: nm, label: nm === 'left' ? 'Left side (minaret)' : 'Right side (minaret)', w: X, h: Z, cut: [fb[nm].d, ...a.wins, ...a.extra], eng: [] });
  }
  const topHoles = [disc(X / 2, X / 2, X * 0.2, 48)];
  for (const [sx, sy] of [[0.18, 0.18], [0.82, 0.18], [0.18, 0.82], [0.82, 0.82]]) topHoles.push(star8(X * sx, X * sy, Math.max(4, X * 0.06)));
  parts.push({ name: 'top', label: 'Top (lets the light and heat out)', w: X, h: X, cut: [fb.top.d, ...topHoles], eng: [] });
  const beng = o.name ? await fitText(ctx, o.name, o.font, [2 * t + 6, X * 0.35, X - 2 * t - 6, X * 0.65]) : [];
  parts.push({ name: 'bottom', label: 'Bottom', w: X, h: X, cut: [fb.bottom.d], eng: beng });
  notes.push(`A square lantern ${X} × ${X} × ${Z} mm with finger joints for ${t} mm wood.`,
    'Use a battery LED tea light inside, never a flame.',
    'Check the Arabic before cutting: the greeting is set from the words you type, in the font you pick.');
  if (o.name) notes.push('The name is engraved on the bottom.');
  steps.push('Engrave first (the greeting), then cut all six pieces.', 'Join the four walls at the finger joints and glue them into the bottom.',
    'Put a battery LED tea light inside, then press the top on (leave it unglued so you can change the light).');
  return { parts, notes, steps, sizeText: `${X} × ${X} × ${Z} mm lantern` };
}

// ---------------------------------------------------------------- Islamic plaques
function scallopDisc(cx, cy, R, n = 20) {
  const ds = [disc(cx, cy, R, 72)];
  for (let i = 0; i < n; i++) { const a = TAU * i / n; ds.push(disc(cx + R * 0.97 * Math.cos(a), cy + R * 0.97 * Math.sin(a), R * Math.sin(Math.PI / n) * 1.1, 18)); }
  return ds;
}
function hangLoop(R, cy) { return { add: [disc(0, cy, R, 32), rect(-R * 0.6, cy, R * 0.6, cy + R * 1.6)], sub: [disc(0, cy, Math.max(2.3, R * 0.46), 24)] }; }
async function medallions(o, ctx) {
  const notes = [], steps = [];
  let H = +o.size || 280;
  if (H < 160) { H = 160; notes.push('Height raised to 160 mm so the words stay readable.'); }
  if (H > 380) { H = 380; notes.push('Height limited to 380 mm to fit the bed.'); }
  const R = H * 0.215, c1 = R, c2 = H - R, cm = H / 2;
  const add = [...scallopDisc(0, c1, R), ...scallopDisc(0, c2, R)];
  const bw = R * 1.0, bh = R * 0.42;
  add.push(roundRectD(-bw, cm - bh, bw, cm + bh, bh * 0.5), disc(-bw, cm, bh * 0.75), disc(bw, cm, bh * 0.75), rect(-R * 0.4, c1 + R * 0.8, R * 0.4, c2 - R * 0.8));
  const loop = hangLoop(Math.max(5, H * 0.022), -Math.max(3, H * 0.012));
  add.push(...loop.add);
  const sub = [...loop.sub];
  for (const s of [-1, 1]) sub.push(star8(s * bw * 0.55, cm, bh * 0.42));
  const d = traced([{ add }, { sub }], { connect: true, smooth: 0.15 });
  const eng = [];
  for (const cy of [c1, c2]) { eng.push(...insetRing(disc(0, cy, R * 0.86, 72), 0, Math.max(0.9, R * 0.018))); eng.push(...insetRing(disc(0, cy, R * 0.8, 72), 0, Math.max(0.6, R * 0.01))); }
  eng.push(...insetRing(roundRectD(-bw * 0.92, cm - bh * 0.78, bw * 0.92, cm + bh * 0.78, bh * 0.4), 0, 0.8));
  eng.push(star8(0, cm, bh * 0.5));
  eng.push(...await fitText(ctx, o.text1, o.font, [-R * 0.6, c1 - R * 0.5, R * 0.6, c1 + R * 0.5]));
  eng.push(...await fitText(ctx, o.text2, o.font, [-R * 0.6, c2 - R * 0.5, R * 0.6, c2 + R * 0.5]));
  const p = partFrom('plaque', 'Two-medallion plaque', d, eng, { main: true, hang: [0, loop.add[0] ? -Math.max(3, H * 0.012) : 0] });
  notes.push('The words are set from what you type in the Arabic font you pick, never traced. Check the Arabic before cutting.',
    'Engrave the words and rings first, then cut the outline.');
  steps.push('Engrave first, then cut the plaque.', 'Sand it lightly and wipe the smoke marks off.', 'Hang it with a cord through the loop, or stand it on a small plate stand. Gold or dark stain suits it.');
  return { parts: [p], notes, steps, sizeText: `${Math.round(p.w)} × ${Math.round(p.h)} mm plaque` };
}
function cartoucheShape(cx, cy, w, h) {
  const e = h * 0.36, ds = [roundRectD(cx - w / 2 + e, cy - h / 2, cx + w / 2 - e, cy + h / 2, h * 0.12)];
  for (const s of [-1, 1]) {
    ds.push(ellipseD(cx + s * (w / 2 - e), cy, e, h * 0.36));
    ds.push(disc(cx + s * (w / 2 - e), cy - h / 2 + h * 0.12, h * 0.13, 18), disc(cx + s * (w / 2 - e), cy + h / 2 - h * 0.12, h * 0.13, 18));
    ds.push(disc(cx + s * (w / 2 - e * 0.15), cy, h * 0.1, 18));
  }
  return ds;
}
async function cartouche(o, ctx) {
  const notes = [], steps = [];
  let H = +o.size || 260;
  if (H < 160) { H = 160; notes.push('Height raised to 160 mm so the words stay readable.'); }
  if (H > 380) { H = 380; notes.push('Height limited to 380 mm to fit the bed.'); }
  const W = H * 0.74;
  const h1 = H * 0.22, h2 = H * 0.42, h3 = H * 0.17, g = (H - h1 - h2 - h3) / 2;
  const y1 = h1 / 2, y2 = h1 + g + h2 / 2, y3 = H - h3 / 2;
  const top = cartoucheShape(0, y1, W, h1), bottom = cartoucheShape(0, y3, W * 0.78, h3);
  const midShape = [ellipseD(0, y2, W * 0.46, h2 / 2)];
  for (let i = 0; i < 26; i++) { const a = TAU * i / 26; midShape.push(disc(W * 0.46 * 0.97 * Math.cos(a), y2 + h2 / 2 * 0.97 * Math.sin(a), Math.min(W, h2) * 0.045, 14)); }
  const necks = [rect(-W * 0.1, y1, W * 0.1, y2 - h2 * 0.4), rect(-W * 0.1, y2 + h2 * 0.4, W * 0.1, y3)];
  const loop = hangLoop(Math.max(5, H * 0.022), -Math.max(3, H * 0.012));
  const sub = [...loop.sub];
  for (const s of [-1, 1]) { sub.push(star8(s * W * 0.0, (y1 + h1 / 2 + y2 - h2 / 2) / 2, Math.min(g * 0.3, W * 0.04))); }
  const d = traced([{ add: [...top, ...midShape, ...bottom, ...necks, ...loop.add] }, { sub }], { smooth: 0.15 });
  const eng = [];
  eng.push(...insetRing(top[0], 2.2, 0.8), ...insetRing(bottom[0], 1.8, 0.7), ...insetRing(ellipseD(0, y2, W * 0.46, h2 / 2), 3, 0.9), ...insetRing(ellipseD(0, y2, W * 0.46, h2 / 2), 5, 0.6));
  eng.push(...await fitText(ctx, o.text1, o.font, [-W * 0.34, y1 - h1 * 0.32, W * 0.34, y1 + h1 * 0.32]));
  eng.push(...await fitText(ctx, o.text2, o.font, [-W * 0.34, y2 - h2 * 0.3, W * 0.34, y2 + h2 * 0.3]));
  eng.push(...await fitText(ctx, o.text3, o.font, [-W * 0.27, y3 - h3 * 0.3, W * 0.27, y3 + h3 * 0.3]));
  const p = partFrom('plaque', 'Framed panels plaque', d, eng, { main: true, hang: [0, -Math.max(3, H * 0.012)] });
  notes.push('The words are set from what you type in the Arabic font you pick, never traced. Check the Arabic before cutting.',
    'Long verses read best in a clear Naskh font; keep the middle panel to one or two lines.');
  steps.push('Engrave first, then cut the plaque.', 'Sand lightly and wipe the smoke marks off.', 'Hang it with a cord through the loop at the top.');
  return { parts: [p], notes, steps, sizeText: `${Math.round(p.w)} × ${Math.round(p.h)} mm plaque` };
}

// ---------------------------------------------------------------- Islamic plaque: three stacked panels
// Our own outlines: a domed top panel, a wide middle panel with lobed (ogee) sides and a small bottom panel
// with its dome turned down, each with a double engraved border and small scroll flourishes. The words are
// set from typed text (never traced); each main line can end with its verse number in ornate brackets.
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const arNum = n => String(n).split('').map(c => AR_DIGITS[+c] || c).join('');
// a smooth closed curve through points (Catmull-Rom)
function smoothLoop(pts, n = 8) {
  const out = [], N = pts.length;
  for (let i = 0; i < N; i++) {
    const p0 = pts[(i - 1 + N) % N], p1 = pts[i], p2 = pts[(i + 1) % N], p3 = pts[(i + 2) % N];
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(j => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
    }
  }
  return out;
}
// a symmetric outline from its right half (x in half widths, y in heights, top to bottom), centred at cx
function symOutline(half, cx, y0, w, h, flip = false) {
  const right = half.map(([x, y]) => [x, flip ? 1 - y : y]);
  if (flip) right.reverse();
  const left = right.slice(1, -1).reverse().map(([x, y]) => [-x, y]);
  return poly(smoothLoop([...right, ...left].map(([x, y]) => [cx + x * w / 2, y0 + y * h])));
}
const DOME = [[0, 0], [0.07, 0.05], [0.2, 0.12], [0.33, 0.19], [0.43, 0.27], [0.45, 0.34], [0.43, 0.39], [0.55, 0.41], [0.69, 0.42], [0.78, 0.48], [0.79, 0.54], [0.89, 0.6], [1, 0.67], [0.88, 0.73], [0.82, 0.81], [0.84, 0.9], [0.76, 0.98], [0.4, 1], [0, 1]];
const MIDTOP = [[0, 0.035], [0.3, 0.025], [0.55, 0.04], [0.66, 0.004], [0.76, 0.02], [0.8, 0.08], [0.78, 0.14], [0.86, 0.2], [0.9, 0.28], [0.86, 0.36], [0.92, 0.43], [1, 0.5]];
const MID = [...MIDTOP, ...MIDTOP.slice(0, -1).reverse().map(([x, y]) => [x, 1 - y])];
// a scroll flourish of our own: a centre bud, a wave out to each side ending in a curl
function scrollOrn(cx, cy, len, lw) {
  const ds = [], L = len / 2, s0 = Math.max(lw * 1.3, len * 0.022);
  ds.push(poly([[cx, cy - s0 * 1.8], [cx + s0, cy], [cx, cy + s0 * 1.8], [cx - s0, cy]]));
  for (const s of [-1, 1]) {
    const X = u => cx + s * u * L;
    const wave = bez([X(0.06), cy], [X(0.3), cy - L * 0.07], [X(0.55), cy + L * 0.07], [X(0.82), cy], 28);
    ds.push(...stroke(wave, lw * 1.2, lw * 0.75));
    const rc = L * 0.075, ex = X(0.82), ey = cy;
    // the end curls up and back in
    ds.push(...stroke(spiral(ex, ey - rc, rc, rc * 0.25, Math.PI / 2, 0.9, s, 30), lw * 0.75, lw * 0.55));
    // two small leaves off the wave
    for (const v of [-1, 1]) {
      const at = wave[Math.round(wave.length * (v < 0 ? 0.3 : 0.55))];
      ds.push(leafAlong(bez(at, [at[0] + s * L * 0.05, at[1] + v * L * 0.06], [at[0] + s * L * 0.12, at[1] + v * L * 0.09], [at[0] + s * L * 0.18, at[1] + v * L * 0.08], 14), Math.max(lw * 2.4, L * 0.05)));
    }
    ds.push(disc(X(0.97), cy, lw * 1.2, 12));
  }
  return ds;
}
// a line of words with its verse number after it (on the left, as Arabic reads), as one group at size 50
async function lineWithNumber(ctx, s, font, num) {
  const a = await shapeText(ctx, s, font);
  if (!num) return { d: a.d, b: a.b };
  const m = await shapeText(ctx, '﴿' + arNum(num) + '﴾', 'amiri');
  const k = 0.62, gap = 10;
  const md = moveD(m.d, a.b.x0 - gap - (m.b.x0 + m.b.w) * k, -12 - (m.b.y0 + m.b.h / 2) * k, k);
  const ds = [...a.d, ...md];
  return { d: ds, b: bboxOf(ds) };
}
// fit a group into a box, centred (or pushed to one side)
function fitGroup(g, [x0, y0, x1, y1], align = 0) {
  const k = Math.min((x1 - x0) / g.b.w, (y1 - y0) / g.b.h);
  const cx = align > 0 ? x1 - g.b.w * k / 2 : align < 0 ? x0 + g.b.w * k / 2 : (x0 + x1) / 2;
  return { ds: moveD(g.d, cx - (g.b.x0 + g.b.w / 2) * k, (y0 + y1) / 2 - (g.b.y0 + g.b.h / 2) * k, k), k };
}
async function trioPlaque(o, ctx) {
  const notes = [], steps = [], warnings = [];
  const three = o.pieces === 'three', cut = o.how === 'cut';
  let H = +o.size || 320;
  const maxH = three ? 560 : 390;
  if (H < 200) { H = 200; notes.push('Height raised to 200 mm so the words stay readable.'); }
  if (H > maxH) { H = maxH; notes.push(three ? 'Height limited to 560 mm so each panel fits the bed.' : 'Height limited to 390 mm to fit the bed in one piece; choose three pieces for a bigger plaque.'); }
  if (!three && H + 1.75 * Math.max(5, H * 0.02) > 388) { H = Math.floor(388 - 1.75 * Math.max(5, H * 0.02)); notes.push(`Height kept to ${H} mm so the plaque and its hanging loop fit the bed in one piece; choose three pieces for a bigger plaque.`); }
  const W = Math.min(H * 0.8, 385);
  const g = H * 0.028, hT = H * 0.31, hM = H * 0.4, hB = H - hT - hM - 2 * g;
  const yT = 0, yM = hT + g, yB = yM + hM + g;
  const wT = W * 0.86, wB = W * 0.66;
  const top = symOutline(DOME, 0, yT, wT, hT), mid = symOutline(MID, 0, yM, W, hM), bot = symOutline(DOME, 0, yB, wB, hB, true);
  // joins between the panels: a waisted neck under each panel
  const neck = (ya, yb, a) => poly(smoothLoop([[a, ya - 3], [a * 0.72, (ya + yb) / 2], [a, yb + 3], [-a, yb + 3], [-a * 0.72, (ya + yb) / 2], [-a, ya - 3]], 6));
  const necks = three ? [] : [neck(hT, yM + hM * 0.035, W * 0.2), neck(yM + hM * 0.965, yB, W * 0.17)];
  const rf = Math.max(5, H * 0.02), loop = hangLoop(rf, -rf * 0.75);
  const lw = Math.max(0.7, H * 0.0028);
  // the words
  const lines = String(o.lines || '').split('\n').map(l => l.trim()).filter(Boolean);
  const textDs = [];
  if (ctx.text) {
    if (o.text1) textDs.push(...fitGroup(await shapeText(ctx, o.text1, o.font), [-wT * 0.33, yT + hT * 0.43, wT * 0.33, yT + hT * 0.8]).ds);
    if (o.text3) textDs.push(...fitGroup(await shapeText(ctx, o.text3, o.font), [-wB * 0.33, yB + hB * 0.2, wB * 0.33, yB + hB * 0.55]).ds);
    const bx0 = -W * 0.37, bx1 = W * 0.37, by0 = yM + hM * 0.16, by1 = yM + hM * 0.84;
    if (lines.length === 1) textDs.push(...fitGroup(await lineWithNumber(ctx, lines[0], o.font, o.nums ? 1 : 0), [bx0, by0, bx1, by1]).ds);
    else if (lines.length > 1 && cut) {
      // cut through: every line across the full width, stacked, so the letters stay big enough to cut
      const all = await Promise.all(lines.map((l, i) => lineWithNumber(ctx, l, o.font, o.nums ? i + 1 : 0)));
      const wts = all.map((_, i) => i ? 1 : 1.3), sumW = wts.reduce((a, b) => a + b, 0), lh = Math.max(...all.map(r => r.b.h));
      const k = Math.min(...all.map((r, i) => (bx1 - bx0) / (r.b.w * wts[i])), (by1 - by0) * 0.92 / (lh * sumW));
      let y = (by0 + by1) / 2 - lh * k * sumW / 2;
      all.forEach((r, i) => { const kk = k * wts[i], hh = lh * kk; textDs.push(...moveD(r.d, -(r.b.x0 + r.b.w / 2) * kk, y + hh / 2 - (r.b.y0 + r.b.h / 2) * kk, kk)); y += hh; });
      if (k * lh < 9) warnings.push('The cut-through lines come out under 9 mm tall: make the plaque bigger, use fewer or shorter lines, or engrave the words.');
    } else if (lines.length > 1) {
      const big = await lineWithNumber(ctx, lines[0], o.font, o.nums ? 1 : 0);
      const rest = await Promise.all(lines.slice(1).map((l, i) => lineWithNumber(ctx, l, o.font, o.nums ? i + 2 : 0)));
      const n = rest.length, rowH = (by1 - by0) / n, lh = Math.max(...rest.map(r => r.b.h)), gapX = W * 0.03;
      // the split between the big line (right) and the column of small lines (left): the small lines as big as they
      // can be while the first line stays about twice their height
      let split = 0, k = 0, kb = 0, best = -1;
      for (let a = 0.25; a <= 0.75; a += 0.01) {
        const sp = bx0 + (bx1 - bx0) * a, ks = Math.min(...rest.map(r => (sp - bx0) / r.b.w), rowH * 0.8 / lh);
        const kf = Math.min((bx1 - sp - gapX) / big.b.w, (by1 - by0) * 0.75 / big.b.h);
        const score = Math.min(kf / 1.9, ks);
        if (score > best) { best = score; split = sp; k = Math.min(ks, kf / 1.6); kb = Math.min(kf, 2.1 * k); }
      }
      const colH = Math.min(by1 - by0, n * lh * k * 1.75), cy0 = (by0 + by1) / 2 - colH / 2;
      textDs.push(...moveD(big.d, bx1 - (big.b.x0 + big.b.w) * kb, (by0 + by1) / 2 - (big.b.y0 + big.b.h / 2) * kb, kb));
      rest.forEach((r, i) => {
        const cy = cy0 + colH / n * (i + 0.5);
        textDs.push(...moveD(r.d, split - (r.b.x0 + r.b.w) * k, cy - (r.b.y0 + r.b.h / 2) * k, k));
      });
      if (k * lh < 7) warnings.push('The smaller lines come out under 7 mm tall: make the plaque bigger or use fewer or shorter lines.');
    }
  }
  // borders, flourishes and dots (engraved)
  const eng = [];
  const bg1 = Math.max(2.2, H * 0.008), bg2 = bg1 + Math.max(2.2, H * 0.008);
  for (const d of [top, mid, bot]) eng.push(...insetRing(d, bg1, lw * 1.3), ...insetRing(d, bg2, lw * 0.8));
  eng.push(...scrollOrn(0, yT + hT * 0.32, wT * 0.34, lw));
  eng.push(...scrollOrn(0, yT + hT * 0.89, wT * 0.62, lw));
  eng.push(...scrollOrn(0, yM + hM * 0.095, W * 0.5, lw), ...scrollOrn(0, yM + hM * 0.905, W * 0.5, lw));
  eng.push(...scrollOrn(0, yB + hB * 0.08, wB * 0.6, lw), ...scrollOrn(0, yB + hB * 0.66, wB * 0.3, lw));
  for (const sx of [-1, 1]) for (const yy of [0.075, 0.925]) eng.push(disc(sx * W * 0.333, yM + hM * yy, Math.max(1.6, H * 0.006), 16));
  // the wood
  const addAll = [top, mid, bot, ...necks, ...loop.add];
  const textZone = (C, ds) => dilate(C.raster(ds), C.W, C.H, 2.5 * C.res);
  const build = (shape, withLoop) => {
    const mine = textDs.filter(d => { const b = bboxOf([d]); const s = bboxOf(shape); return b && b.y0 >= s.y0 - 1 && b.y0 + b.h <= s.y0 + s.h + 1; });
    const layers = [{ add: shape }, ...(withLoop ? [{ sub: loop.sub }] : [])];
    if (cut && mine.length) layers.push({ sub: mine }, { fn: (m, C) => stencilFix(m, C.W, C.H, C.res, textZone(C, mine), 2.2) });
    return { d: traced(layers, { connect: true, smooth: 0.15, minHole: 0.6 }), mine };
  };
  const parts = [];
  if (!three) {
    const { d } = build(addAll, true);
    parts.push(partFrom('plaque', 'Three-panel plaque (one piece)', d, cut ? eng : [...eng, ...textDs], { main: true, hang: [0, -rf * 0.75] }));
  } else {
    const shapes = [[[top, ...loop.add], 'top', 'Top panel'], [[mid], 'middle', 'Middle panel'], [[bot], 'bottom', 'Bottom panel']];
    for (const [k, [shape, name, label]] of shapes.entries()) {
      const { d, mine } = build(shape, k === 0);
      const b = bboxOf(shape);
      const myEng = eng.filter(e => { const q = bboxOf([e]); return q && q.y0 >= b.y0 - 1 && q.y0 + q.h <= b.y0 + b.h + 1; });
      parts.push(partFrom(name, label, d, cut ? myEng : [...myEng, ...mine], { main: k === 0, ...(k === 0 ? { hang: [0, -rf * 0.75] } : {}) }));
    }
  }
  notes.push('The words are set from what you type in the Arabic font you pick, never traced. Check the Arabic before cutting.');
  notes.push(cut ? 'The words are cut through like a stencil: small wood bridges hold the middles of letters. A dark or gold board behind makes them stand out.' : 'The words, borders and flourishes are engraved; only the outline is cut.');
  if (three) notes.push('Three separate panels: glue them on a backing board one above the other, or hang them in a row.');
  if (o.nums && lines.length) notes.push('Each main line ends with its verse number in ornate brackets. Untick the verse numbers for other words.');
  steps.push('Engrave first, then cut.', 'Sand lightly and wipe the smoke marks off.', three ? 'Glue the three panels on a board, the top one with the loop above the others, a few millimetres apart.' : 'Hang it with a cord through the loop at the top.');
  const p0 = parts[0];
  const view = three ? { layout: parts.map((p, i) => ({ name: p.name, x: f((W - p.w) / 2), y: f(i === 0 ? 0 : [0, rf * 1.75 + yM, rf * 1.75 + yB][i]) })) } : undefined;
  return { parts, notes, warnings, steps, sizeText: three ? `${Math.round(W)} × ${Math.round(H)} mm plaque, in 3 panels` : `${Math.round(p0.w)} × ${Math.round(p0.h)} mm plaque`, ...(view ? { view } : {}) };
}

// ---------------------------------------------------------------- ornate tissue and napkin boxes
async function ornateBox(o, ctx, napkin) {
  const notes = [], steps = [];
  const t = o.t, kerf = o.kerf;
  let L = +o.size || (napkin ? 175 : 245);
  L = Math.max(napkin ? 120 : 160, Math.min(napkin ? 250 : 280, L));
  const Wd = napkin ? L : Math.round(L * 125 / 245), Hi = napkin ? Math.round(L * 0.4) : Math.round(L * 95 / 245);
  const X = L + 2 * t, Y = Wd + 2 * t, Z = Hi + t;
  const fb = fingerBox({ X, Y, Z, t, kerf, bottom: napkin, top: !napkin });
  const bar = 2.6;
  const parts = [];
  for (const nm of ['front', 'back', 'left', 'right']) {
    const w = nm === 'front' || nm === 'back' ? X : Y;
    const r = napkin ? [2 * t + 6, 7, w - 2 * t - 6, Z - t - 6] : [2 * t + 6, t + 6, w - 2 * t - 6, Z - 7];
    let keep = null, eng = [];
    if (nm === 'front' && o.name) {
      const pw = Math.min(w * 0.4, 110), cx = w / 2;
      keep = [cx - pw / 2, r[1], cx + pw / 2, r[3]];
      eng = [...insetRing(roundRectD(cx - pw / 2 + 2, r[1] + 2, cx + pw / 2 - 2, r[3] - 2, 6), 0, 0.8), ...await fitText(ctx, o.name, o.font, [cx - pw / 2 + 7, r[1] + 8, cx + pw / 2 - 7, r[3] - 8])];
    }
    let holes;
    if (keep) {
      const gap = 6;
      holes = [...swirlPanelHoles([r[0], r[1], keep[0] - gap, r[3]], { bar }), ...swirlPanelHoles([keep[2] + gap, r[1], r[2], r[3]], { bar })];
    } else holes = swirlPanelHoles(r, { bar });
    parts.push({ name: nm, label: { front: 'Front', back: 'Back', left: 'Left side', right: 'Right side' }[nm], w, h: Z, cut: [fb[nm].d, ...holes], eng, ...(nm === 'front' ? { main: true } : {}) });
  }
  if (!napkin) {
    const ol = Math.min(L * 0.6, 150) / 2 - kerf / 2, ow = Math.min(Wd * 0.36, 45) / 2 - kerf / 2;
    parts.push({ name: 'top', label: 'Top (with the opening)', w: X, h: Y, cut: [fb.top.d, ellipseD(X / 2, Y / 2, ol, ow)], eng: [] });
    notes.push(`Fits a tissue box up to ${L} × ${Wd} × ${Hi} mm inside. The cover slips on from above.`);
    steps.push('Cut the walls and the top. Lift the small pieces out of the windows gently.', 'Join the four walls at the finger joints and glue them.', 'Glue the top on.', 'Slip it over the tissue box from above.');
  } else {
    parts.push({ name: 'bottom', label: 'Bottom', w: X, h: Y, cut: [fb.bottom.d], eng: [] });
    const pw = L - 4, plate = [roundRectD(-kerf / 2, -kerf / 2, pw + kerf / 2, pw + kerf / 2, 4)];
    const knob = disc(pw / 2, pw / 2, 11, 40);
    const pe = insetRing(roundRectD(0, 0, pw, pw, 4), 6, 0.8);
    parts.push({ name: 'weight', label: 'Napkin weight plate (lies on the napkins)', w: pw, h: pw, cut: [...plate, knob], eng: pe });
    notes.push(`Holds square napkins up to ${L} mm inside, ${Hi} mm deep. The loose plate keeps them from blowing away; lift it by the finger hole.`);
    steps.push('Cut the walls, the bottom and the plate.', 'Glue the four walls into the finger joints of the bottom.', 'Put the napkins in and lay the plate on top.');
  }
  notes.push(`Finger joints are made for ${t} mm wood. The flowing swirl windows are our own Art Nouveau style drawing; every link is at least 2.4 mm.`);
  if (o.name) notes.push('The name is engraved in a plain panel in the middle of the front.');
  return { parts, notes, steps, sizeText: `${X} × ${Y} × ${Z} mm ${napkin ? 'napkin box' : 'tissue box cover'}` };
}

// ---------------------------------------------------------------- entry point
export async function decorParts(opts = {}, ctx = {}) {
  const kind = DECOR_KINDS[opts.kind] ? opts.kind : 'chalice';
  const D = DECOR_DEFAULTS[kind];
  const t = +opts.t > 0 ? +opts.t : 3, kerf = +opts.kerf >= 0 ? +opts.kerf : 0.1;
  const o = { ...opts, kind, t, kerf, slot: +opts.slot > 0 ? +opts.slot : t + 0.2, size: +opts.size || D.size, font: opts.font || D.font,
    text1: opts.text1 ?? D.text1, text2: opts.text2 ?? D.text2, text3: opts.text3 ?? D.text3, name: (opts.name || '').trim(),
    lines: opts.lines ?? D.lines ?? '', how: opts.how === 'cut' ? 'cut' : 'engrave', pieces: opts.pieces === 'three' ? 'three' : 'one', nums: opts.nums !== false };
  if (kind === 'chalice') return chaliceStand(o, ctx);
  if (kind === 'vase') return vaseStand(o, ctx);
  if (kind === 'lantern') return lantern(o, ctx);
  if (kind === 'medallions') return medallions(o, ctx);
  if (kind === 'cartouche') return cartouche(o, ctx);
  if (kind === 'trio') return trioPlaque(o, ctx);
  return ornateBox(o, ctx, kind === 'napkin');
}
