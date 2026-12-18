// Standing family tree: a leafy tree cut as ONE piece, with rounded name plates in the branches (1 to 12 names,
// placed in rows so they never overlap, each joined to the branches), standing in a base. The tree grows from a
// little grassy mound whose flat bottom rests on the base, and a tab under the mound pushes into a slot in the
// base (slot t + 0.2 wide). The family name is cut through the base as a stencil (letter middles held by small
// bridges) or engraved. An optional second foot slots crosswise into the bottom of the trunk for a sturdier stand.
// Our own drawing, built in code from simple shapes: ideas only, nothing is traced from pictures.
// treestandParts() returns raw project parts for finishProject() in core/projects.js.
import { moveD } from './geom.js';
import { bboxOf, FONTS } from './text.js';
import { erode, dilate, andNot, and, open, close, not, edt, components, removeSmall, drawDisc } from './mask.js';
import { compose } from './xtrees.js';

export const TREESTAND_NAMEHOW = { cut: 'Cut through the plates', engrave: 'Engraved on the plates' };
export const TREESTAND_BASES = { rect: 'Rectangular base', round: 'Rounded base' };
export const TREESTAND_FAMILY = { stencil: 'Cut through (stencil)', engrave: 'Engraved', none: 'No family name' };
export const TREESTAND_FOOT = { none: 'Base only', cross: 'Base and a second foot crosswise (sturdier)' };
export const TREESTAND_LEAVES = { leafy: 'Small pointed leaves', hearts: 'Little heart leaves' };

// ---------------------------------------------------------------- drawing helpers (mm, y down)
const TAU = Math.PI * 2;
const f = v => +v.toFixed(2);
const f1 = v => Math.round(v * 10) / 10;
const poly = pts => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
const rectD = (x0, y0, x1, y1) => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
const disc = (cx, cy, r, n = 20) => poly(Array.from({ length: n }, (_, i) => [cx + r * Math.cos(TAU * i / n), cy + r * Math.sin(TAU * i / n)]));
function roundRectPts(x0, y0, x1, y1, r, n = 8) {
  r = Math.max(0, Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2));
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
    const t = i / n, w = Math.max(wid / 2 * Math.sin(Math.PI * Math.pow(t, 0.8)), t < 0.35 ? 1.5 * (1 - t / 0.35) + 0.2 : 0), x = base[0] + Math.cos(a) * len * t, y = base[1] + Math.sin(a) * len * t;
    L.push([x - Math.sin(a) * w, y + Math.cos(a) * w]); R.push([x + Math.sin(a) * w, y - Math.cos(a) * w]);
  }
  return poly([...L, ...R.reverse().slice(1, -1)]);
}
// a little heart leaf opening along angle a, on a short stalk from base
function heartLeafD(base, a, len) {
  const k = len / 32, p = [];
  for (let i = 0; i < 40; i++) { const t = TAU * i / 40; p.push([k * 16 * Math.sin(t) ** 3, -k * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]); }
  const b = box(p), rot = a + Math.PI / 2, c = Math.cos(rot), s = Math.sin(rot), gap = len * 0.18;
  const heart = poly(p.map(([x, y]) => { const Y = y - b.y1 - gap; return [base[0] + x * c - Y * s, base[1] + x * s + Y * c]; }));
  return [heart, ...stroke([base, [base[0] + Math.cos(a) * (gap + len * 0.3), base[1] + Math.sin(a) * (gap + len * 0.3)]], 2.6)];
}
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// No join thinner than about 2 mm: thin necks go, and what falls off is joined back with bars 3.2 mm wide from the
// bit's thickest point to the nearest other wood. A bit held on by less than about 0.7 mm goes.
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
  const core = erode(m, W, H, r);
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
  return sc === 'Syrc' ? 'syrE' : sc === 'Arab' ? (FONTS.naskh ? 'naskh' : 'amiri') : (FONTS[font] ? font : 'cinzel');
}
async function shapeText(ctx, s, font, notes) {
  if (!s || !ctx.text) return null;
  try { const r = await ctx.text(s, fontFor(s, font)); return r?.d?.length ? { d: r.d, b: r.bbox || bboxOf(r.d) } : null; } catch (e) { notes.push('The words could not be shaped: ' + e.message); return null; }
}
// fit one line into a box, centred, keeping its shape
function fitInto(r, x0, y0, x1, y1) {
  const k = Math.min((x1 - x0) / r.b.w, (y1 - y0) / r.b.h);
  return { ds: moveD(r.d, (x0 + x1) / 2 - (r.b.x0 + r.b.w / 2) * k, (y0 + y1) / 2 - (r.b.y0 + r.b.h / 2) * k, k), w: r.b.w * k, h: r.b.h * k };
}
// glyphs moved apart (in order) so their boxes stand at least g apart
function spread(ds, g) {
  const out = []; let right = -Infinity;
  for (const d of ds) {
    const b = bboxOf([d]); if (!b) { out.push(d); continue; }
    const dx = Number.isFinite(right) ? Math.max(0, right + g - b.x0) : 0;
    out.push(dx ? moveD([d], dx, 0)[0] : d); right = Math.max(right, b.x1 + dx);
  }
  return out;
}
// trace layers, keeping the original coordinates
function traced(layers, opts) { const c = compose(layers, opts); return c.d ? moveD([c.d], -c.dx, -c.dy)[0] : ''; }
// wood narrower than about 2 mm between cut-out letters is widened (it eats a little into the letters, like a stencil's bridge)
function firmNecks(cutM, C, region) {
  const thin = and(andNot(cutM, open(cutM, C.W, C.H, 1.15 * C.res)), region);
  const wide = and(dilate(thin, C.W, C.H, 0.85 * C.res), region);
  const o = new Uint8Array(cutM.length);
  for (let i = 0; i < o.length; i++) o[i] = cutM[i] | wide[i];
  return o;
}
// letters stand at least g mm apart (Latin only), so the wood between them is firm
function spreadFit(r, x0, y0, x1, y1, g) {
  let fit = fitInto(r, x0, y0, x1, y1);
  if (scriptOf(r.text || '') === 'Latn' && r.d.length > 1) for (let k = 0; k < 2; k++) {
    const kk = fit.h / r.b.h, spaced = spread(r.d, g / kk);
    fit = fitInto({ d: spaced, b: bboxOf(spaced) }, x0, y0, x1, y1);
  }
  return fit;
}
// the inside rings of a traced outline (its holes), without the outer edge
function holesOf(d) {
  const subs = String(d).split(/(?=M)/).filter(s => s.trim());
  if (subs.length < 2) return [];
  const area = s => { const b = bboxOf([s]); return b ? b.w * b.h : 0; };
  let big = 0; subs.forEach((s, i) => { if (area(s) > area(subs[big])) big = i; });
  return subs.filter((_, i) => i !== big);
}

// ---------------------------------------------------------------- the tree (a list of strokes and leaves)
function drawTree({ S, cx, baseY, forkY, top, style, seed, keepIn, trunkW }) {
  const R = rng(seed), wood = [], leaves = [], skel = [];
  // the trunk: a gentle S curve from the mound to the fork, wide at the foot
  const trunk = bez([cx, baseY], [cx - S * 0.02, baseY - (baseY - forkY) * 0.35], [cx + S * 0.02, baseY - (baseY - forkY) * 0.7], [cx, forkY], 18);
  wood.push(...stroke(trunk, trunkW * 1.25, trunkW * 0.62));
  const twigs = [], minW = Math.max(3, S * 0.0095);
  const grow = (p, ang, len, w, depth) => {
    const bend = (R() - 0.5) * 0.55;
    const end = [p[0] + Math.cos(ang) * len, p[1] + Math.sin(ang) * len];
    const c1 = [p[0] + Math.cos(ang - bend) * len * 0.4, p[1] + Math.sin(ang - bend) * len * 0.4];
    const c2 = [end[0] - Math.cos(ang + bend) * len * 0.35, end[1] - Math.sin(ang + bend) * len * 0.35];
    let pts = bez(p, c1, c2, end, 10);
    const cut = pts.findIndex(q => !keepIn(q[0], q[1]));
    const out = cut >= 0;
    if (out) pts = pts.slice(0, Math.max(2, cut));
    if (pts.length < 2) return;
    const w1 = Math.max(minW, w * 0.68);
    wood.push(...stroke(pts, w, w1));
    pts.forEach(q => skel.push(q));
    if (depth >= 2) twigs.push({ pts, depth });
    if (out || depth >= 5 || len < S * 0.035) return;
    const kids = depth < 2 ? 3 : 2;
    for (let k = 0; k < kids; k++) {
      const da = kids === 3 ? (k - 1) * 0.68 : (k ? 1 : -1) * 0.45;
      grow(pts[pts.length - 1], ang + da + (R() - 0.5) * 0.3, len * (0.7 + R() * 0.1), w1, depth + 1);
    }
  };
  const L0 = (forkY - top) * 0.4;
  for (const da of [-1.2, -0.6, 0, 0.6, 1.2]) grow([cx, forkY + trunkW * 0.3], -Math.PI / 2 + da + (R() - 0.5) * 0.12, L0 * (Math.abs(da) > 1 ? 0.85 : Math.abs(da) > 0.3 ? 1 : 1.1), trunkW * 0.48, 1);
  // leaves along the twigs, both sides, and at the tips
  const len = S * (style === 'hearts' ? 0.03 : 0.034), wid = len * 0.48;
  const addLeaf = (p, a, l) => { if (style === 'hearts') leaves.push(...heartLeafD(p, a, l * 0.85)); else leaves.push(leafD(p, a, l, wid)); };
  for (const t of twigs) {
    const n = t.pts.length;
    for (let i = 1; i < n; i++) {
      if (R() > (t.depth < 3 ? 0.35 : 0.7)) continue;
      const p = t.pts[i], q = t.pts[i - 1], a = Math.atan2(p[1] - q[1], p[0] - q[0]), side = i % 2 ? 1 : -1;
      const la = a + side * (0.6 + R() * 0.4), l = len * (0.8 + R() * 0.45);
      const tip = [p[0] + Math.cos(la) * l, p[1] + Math.sin(la) * l];
      if (keepIn(tip[0], tip[1])) addLeaf(p, la, l);
    }
    const e = t.pts[n - 1], b = t.pts[n - 2], a = Math.atan2(e[1] - b[1], e[0] - b[0]);
    const tip = [e[0] + Math.cos(a) * len, e[1] + Math.sin(a) * len];
    if (keepIn(tip[0], tip[1])) addLeaf(e, a, len);
  }
  return { wood, leaves, skel };
}

// ---------------------------------------------------------------- the parts
export async function treestandParts(opts = {}, ctx = {}) {
  const S = Math.max(200, Math.min(380, Math.round(+opts.size || 300)));
  const t = Math.max(1.5, Math.min(10, +opts.t || 3)), kerf = Math.max(0, Math.min(0.5, opts.kerf ?? 0.1));
  let nameHow = TREESTAND_NAMEHOW[opts.nameHow] ? opts.nameHow : 'cut';
  const baseKind = TREESTAND_BASES[opts.base] ? opts.base : 'rect';
  const famHow = TREESTAND_FAMILY[opts.familyHow] ? opts.familyHow : 'stencil';
  const foot = opts.foot === 'cross';
  const style = TREESTAND_LEAVES[opts.leaves] ? opts.leaves : 'leafy';
  const allNames = String(opts.names ?? 'Saleem\nMom\nDad\nSister').split('\n').map(s => s.trim()).filter(Boolean);
  const names = allNames.slice(0, 12);
  const family = String(opts.family ?? 'The Andraws').trim();
  const font = opts.font || 'fredoka', famFont = opts.famFont || (opts.familyHow === 'engrave' ? 'cinzel' : 'anton');
  const notes = [], steps = [], warnings = [];
  if (allNames.length > 12) notes.push('Only the first 12 names were used.');
  if (!names.length) warnings.push('Type at least one name, one per line.');

  // ---- sizes
  const s = f(t + 0.2 - kerf);            // every slot is drawn this wide; the laser's kerf opens it to t + 0.2
  const Wt = S * 0.94, cx = Wt / 2, gy = S; // the tree's box; gy = the flat bottom of the mound (the shoulders)
  const cy0 = S * 0.41, rx = Wt / 2 - 1, ry = S * 0.4;
  const forkY = S * 0.68, trunkW = Math.max(14, S * 0.07);
  const hb = Math.max(26, Math.min(45, S * 0.12));                 // the cross foot's height at the trunk
  const tw = foot ? Math.max(12, Math.min(24, S * 0.06)) : Math.max(24, Math.min(44, S * 0.12));
  const mh = foot ? Math.max(S * 0.055, hb / 2 + 8) : Math.max(14, S * 0.055);
  const need = foot ? 2 * (s / 2 + 3 + tw) + 24 : tw + 24;
  const mw = Math.max(S * 0.36, need);
  const R0 = rng(5 + (opts.seed | 0)), ph1 = R0() * TAU, ph2 = R0() * TAU;
  // the crown: a bumpy oval
  const crown = (x, y, m = 0) => {
    const dx = (x - cx) / rx, dy = (y - cy0) / ry, a = Math.atan2(dy, dx);
    const r = 1 + 0.045 * Math.sin(5 * a + ph1) + 0.03 * Math.sin(9 * a + ph2) - m / ry;
    return dx * dx + dy * dy < r * r;
  };
  const keepIn = (x, y) => crown(x, y, 1.5) && y < gy - mh;
  // the crown's half width at a height, measured from the middle out
  const halfAt = (y, m) => { let a = -1; for (let x = cx; x < Wt; x += 0.5) { if (!crown(x, y, m)) break; a = x - cx; } return a; };

  // ---- the names, shaped once, then laid out in rows that fit the crown
  const shaped = [];
  for (const nm of names) { const r = await shapeText(ctx, nm, font, notes); if (r) shaped.push({ name: nm, r, tall: scriptOf(nm) !== 'Latn' }); }
  const plateW = (it, ph) => Math.max(ph * 1.7, Math.min(S * 0.44, it.r.b.w / it.r.b.h * ph * (it.tall ? 0.62 : nameHow === 'cut' ? 0.58 : 0.5) + (nameHow === 'cut' && !it.tall ? it.name.length * 1.2 : 0) + ph * 0.8));
  let plates = [], ph = Math.max(16, Math.min(30, S * 0.085));
  const phMin = Math.max(12, S * 0.045);
  const yA = cy0 - ry * 0.68, yB = forkY - S * 0.08;
  for (let tries = 0; tries < 30 && shaped.length; tries++) {
    const ws = shaped.map(it => plateW(it, ph)), gap = Math.max(7, ph * 0.45), m = Math.max(6, ph * 0.3);
    const kMax = Math.max(1, Math.floor((yB - yA) / (ph * 1.45)) + 1);
    let found = null;
    for (let k = 1; k <= Math.min(kMax, shaped.length) && !found; k++) {
      const ys = Array.from({ length: k }, (_, i) => k === 1 ? yA + (yB - yA) * 0.42 : yA + (yB - yA) * i / (k - 1));
      const spans = ys.map(y => Math.min(halfAt(y - ph / 2, m), halfAt(y, m), halfAt(y + ph / 2, m)));
      if (spans.some(h => h <= 0)) continue;
      // names per row: as even as can be, the extra ones in the widest rows
      const counts = Array(k).fill(Math.floor(shaped.length / k));
      [...spans.keys()].sort((a, b) => spans[b] - spans[a]).slice(0, shaped.length % k).forEach(i => counts[i]++);
      let at = 0, ok = true; const rows = [];
      for (let i = 0; i < k && ok; i++) {
        const idx = Array.from({ length: counts[i] }, (_, j) => at + j); at += counts[i];
        const total = idx.reduce((a, j) => a + ws[j], 0) + gap * (idx.length - 1);
        if (total > 2 * spans[i]) ok = false; else rows.push({ y: ys[i], idx, total, span: spans[i] });
      }
      if (ok) found = rows;
    }
    if (found) {
      plates = [];
      for (const row of found) {
        const g = gap + Math.min(ph * 1.2, (2 * row.span - row.total) / (row.idx.length + 1) * 0.6);
        let x = cx - (row.total + (g - gap) * (row.idx.length - 1)) / 2;
        for (const j of row.idx) { plates.push({ ...shaped[j], x0: x, x1: x + ws[j], y0: row.y - ph / 2, y1: row.y + ph / 2 }); x += ws[j] + g; }
      }
      break;
    }
    if (ph <= phMin) { warnings.push('There is not room for so many names at this size: make the tree bigger or use shorter or fewer names.'); break; }
    ph = Math.max(phMin, ph * 0.93);
  }
  if (shaped.length && !plates.length) {
    // last resort: one name per row, as many as fit
    const gap = Math.max(7, ph * 0.45), rows = Math.max(1, Math.floor((yB - yA) / (ph + gap)) + 1);
    for (let i = 0; i < Math.min(rows, shaped.length); i++) { const y = yA + i * (ph + gap), w = Math.min(plateW(shaped[i], ph), 2 * Math.max(10, halfAt(y, 6))); plates.push({ ...shaped[i], x0: cx - w / 2, x1: cx + w / 2, y0: y - ph / 2, y1: y + ph / 2 }); }
    notes.push(`Only ${plates.length} of the names fit.`);
  }

  // letters cut through need room: on small plates they would come out too thin to hold, so the names are engraved
  if (nameHow === 'cut' && plates.length && ph < 20) { nameHow = 'engrave'; notes.push('The name plates are small at this size, so the names are engraved (letters cut through would be too thin to hold). Make the tree bigger, or use fewer or shorter names, to cut them through.'); }

  // ---- the tree, then the plates set into it
  const seed = 17 + (opts.seed | 0);
  const outOfPlates = (x, y, pad) => !plates.some(p => x > p.x0 - pad && x < p.x1 + pad && y > p.y0 - pad && y < p.y1 + pad);
  const t1 = drawTree({ S, cx, baseY: gy - mh * 0.6, forkY, top: cy0 - ry, style, seed, keepIn, trunkW });
  const tree = t1;
  const gap = Math.max(2.4, S * 0.009), rr = ph * 0.32;
  const plateD = p => poly(roundRectPts(p.x0, p.y0, p.x1, p.y1, rr));
  const clearD = p => poly(roundRectPts(p.x0 - gap, p.y0 - gap, p.x1 + gap, p.y1 + gap, rr + gap));
  // two short twigs from the bottom corners of each plate to the nearest branch, so each plate sits on the tree
  const twigW = Math.max(3.2, S * 0.012), twigs = [];
  for (const p of plates) {
    for (const [x, y] of [[p.x0 + rr, p.y1 - 1], [p.x1 - rr, p.y1 - 1], [(p.x0 + p.x1) / 2, p.y0 + 1]]) {
      let best = null, bd = Infinity;
      for (const q of tree.skel) { if (!outOfPlates(q[0], q[1], gap + twigW)) continue; const d = Math.hypot(q[0] - x, q[1] - y); if (d < bd) { bd = d; best = q; } }
      if (best && bd < S * 0.12) twigs.push(...stroke([[x, y], best], twigW));
    }
  }
  // the mound under the trunk, flat on the bottom, with a few blades of grass
  const moundPts = [];
  for (let i = 0; i <= 40; i++) { const u = i / 40, x = cx - mw / 2 + mw * u; moundPts.push([x, gy - 3 - (mh - 3) * Math.pow(Math.sin(Math.PI * u), 0.7)]); }
  moundPts.push([cx + mw / 2, gy], [cx - mw / 2, gy]);
  const grass = [], Rg = rng(seed + 3), bladeH = Math.max(5, S * 0.02);
  for (let u = 0.08; u < 0.93; u += 0.07) {
    const x = cx - mw / 2 + mw * u; if (Math.abs(x - cx) < trunkW * 0.9) continue;
    const y = gy - 3 - (mh - 3) * Math.pow(Math.sin(Math.PI * u), 0.7) + 1, h = bladeH * (0.6 + Rg() * 0.6), lean = (Rg() - 0.5) * 3;
    grass.push(poly([[x - 1.8, y], [x + 1.8, y], [x + lean + 0.7, y - h], [x + lean - 0.7, y - h]]));
  }

  // ---- names: engraved, or cut through (letter middles stay, held by small bridges)
  const nameDs = [];
  for (const p of plates) {
    const th = (p.y1 - p.y0) * (p.tall ? 0.62 : nameHow === 'cut' ? 0.58 : 0.5), padX = (p.y1 - p.y0) * 0.4, ym = (p.y0 + p.y1) / 2;
    p.fit = fitInto(p.r, p.x0 + padX, ym - th / 2, p.x1 - padX, ym + th / 2);
    // letters cut through stand at least 2.4 mm apart, so the wood between them is firm
    if (nameHow === 'cut' && !p.tall && p.r.d.length > 1) for (let k = 0; k < 2; k++) {
      const kk = p.fit.h / p.r.b.h, spaced = spread(p.r.d, 2.4 / kk);
      p.fit = fitInto({ d: spaced, b: bboxOf(spaced) }, p.x0 + padX, ym - th / 2, p.x1 - padX, ym + th / 2);
    }
    nameDs.push(...p.fit.ds);
  }

  // ---- tabs and the cross slot go into the picture as whole pixels, so they come out exactly as wide as drawn
  const tabs = foot ? [cx - s / 2 - 3 - tw / 2, cx + s / 2 + 3 + tw / 2] : [cx];
  const res0 = Math.min(8, Math.max(4, Math.sqrt(3.2e6 / ((Wt + 6) * (S + t + 6))))), res = Math.round(res0 * s) / s;
  const twPx = Math.round(tw * res), twR = twPx / res;
  const pixFn = { fn: (m, C) => {
    const row = Math.round((gy - C.oy) * C.res), tRows = Math.round(t * C.res);
    // nothing below the mound but the tabs
    for (let y = Math.max(0, row); y < C.H; y++) for (let i = 0; i < C.W; i++) m[y * C.W + i] = 0;
    for (const x of tabs) {
      const a = Math.round((x - twR / 2 - C.ox) * C.res);
      for (let y = Math.max(0, row - 3); y < Math.min(C.H, row + tRows); y++) for (let i = Math.max(0, a); i < Math.min(C.W, a + twPx); i++) m[y * C.W + i] = 1;
    }
    if (foot) { // the slot from the bottom of the mound up, half the cross foot's height
      const n = Math.round(s * C.res), a = Math.round((cx - s / 2 - C.ox) * C.res), y0 = Math.max(0, Math.round((gy - hb / 2 - C.oy) * C.res));
      for (let y = y0; y < row + tRows; y++) for (let i = Math.max(0, a); i < Math.min(C.W, a + n); i++) m[y * C.W + i] = 0;
    }
    return m; } };
  const layers = [
    { add: tree.wood }, { add: tree.leaves },
    ...(plates.length ? [{ sub: plates.map(clearD) }] : []),
    { add: [...twigs, ...plates.map(plateD), poly(moundPts), ...grass] },
    // no join thinner than about 2 mm: thin necks go, and what falls off is bridged back on
    { fn: (m, C) => joinFirm(open(m, C.W, C.H, 1.3 * C.res), C.W, C.H, C.res) },
    // cut-through names: wood thinner than about 2 mm between the letters goes with them
    ...(nameHow === 'cut' && nameDs.length ? [{ fn: (m, C) => {
      const P = erode(C.raster(plates.map(plateD)), C.W, C.H, 1.5 * C.res);
      return firmNecks(andNot(m, close(C.raster(nameDs), C.W, C.H, 0.6 * C.res)), C, P); } }] : []),
    // (the tabs' box, so the picture reaches down to them; the next step draws them exactly)
    { add: tabs.map(x => rectD(x - twR / 2, gy - 1, x + twR / 2, gy + t)) },
    pixFn,
  ];
  const treeD = traced(layers, { pad: 3, res, bridge: 2.8, minIsland: 1.5, minHole: 0.5, smooth: 0.2 });
  const tb = bboxOf([treeD]);
  const treePart = { name: 'tree', label: `Tree with ${plates.length} name${plates.length === 1 ? '' : 's'} (one piece)`, w: f(tb.w), h: f(tb.h), cut: moveD([treeD], -tb.x0, -tb.y0),
    eng: nameHow === 'engrave' ? moveD(nameDs, -tb.x0, -tb.y0) : [], score: [], main: true };

  // ---- the base: the tree's slot(s) near the back, the family name across the front
  const Lfr = 14, tbL = Math.max(18, Math.min(34, S * 0.1)), Lbk = 3 + s / 2 + tbL + 6, Lfoot = Lfr + Lbk;
  const ys = foot ? s / 2 + 3 + tbL + 7 : 14;              // the tree's line, measured from the back edge
  const textH = Math.max(16, Math.min(30, S * 0.08));
  const yT0 = ys + s / 2 + (foot ? Lfr + 4 : 8), Db = Math.ceil(yT0 + textH + 8);
  const Lb = Math.round(Math.max(130, Math.min(380, Math.max(mw + 50, Wt * 0.62))));
  const bx = Lb / 2, rb = baseKind === 'round' ? Db * 0.45 : 3;
  const baseOutline = poly(roundRectPts(0, 0, Lb, Db, rb, 14));
  const slotL = f(twR + 0.2 - kerf);
  const baseSlots = tabs.map(x => rectD(bx + (x - cx) - slotL / 2, ys - s / 2, bx + (x - cx) + slotL / 2, ys + s / 2));
  if (foot) { const sl = tbL + 0.2 - kerf, yc = ys - s / 2 - 3 - tbL / 2; baseSlots.push(rectD(bx - s / 2, yc - sl / 2, bx + s / 2, yc + sl / 2)); }
  const tx0 = baseKind === 'round' ? Db * 0.42 : 10, baseEng = [], baseHoles = [];
  let famFit = null;
  if (family && famHow !== 'none') {
    const r = await shapeText(ctx, family, famFont, notes);
    if (r) {
      famFit = famHow === 'stencil' ? spreadFit({ ...r, text: family }, tx0, yT0, Lb - tx0, yT0 + textH, 2.4) : fitInto(r, tx0, yT0, Lb - tx0, yT0 + textH);
      if (famHow === 'engrave') baseEng.push(...famFit.ds);
      else {
        // the letters cut out of a strip of wood; the middles of letters like o and e are joined to the rest by bridges
        const fb = bboxOf(famFit.ds);
        const strip = rectD(fb.x0 - 4, fb.y0 - 4, fb.x1 + 4, fb.y1 + 4);
        const d = traced([{ add: [strip] }, { fn: (m, C) => firmNecks(andNot(m, close(C.raster(famFit.ds), C.W, C.H, 0.5 * C.res)), C, erode(C.raster([strip]), C.W, C.H, 1.5 * C.res)) }], { pad: 2, res: Math.min(14, Math.sqrt(1.5e6 / ((fb.w + 12) * (fb.h + 12)))), bridge: 2.2, minIsland: 0.6, minHole: 0.3, smooth: 0.12 });
        baseHoles.push(...holesOf(d));
      }
    }
  }
  const basePart = { name: 'base', label: `${TREESTAND_BASES[baseKind]} ${Lb} × ${Db} mm${famFit ? ', family name ' + (famHow === 'engrave' ? 'engraved' : 'cut through') : ''}`,
    w: Lb, h: Db, cut: [baseOutline, ...baseSlots, ...baseHoles], eng: baseEng, score: [], res: 12 };
  const parts = [treePart, basePart];

  // ---- the cross foot: a low brace that slots into the bottom of the trunk and has a tab into the base
  if (foot) {
    const hf = Math.max(10, hb * 0.45), hk = Math.max(8, hb * 0.3), uA = Lfr - s / 2 - 3, uB = Lfr + s / 2 + 3, ta = Lfr + s / 2 + 3, tb2 = ta + tbL;
    const pts = [[0, hb], [0, hb - hf], ...bez([0, hb - hf], [uA * 0.2, hb * 0.2], [uA * 0.6, 0], [uA, 0], 8).slice(1),
      [Lfr - s / 2, 0], [Lfr - s / 2, hb / 2], [Lfr + s / 2, hb / 2], [Lfr + s / 2, 0], [uB, 0],
      ...bez([uB, 0], [uB + (Lfoot - uB) * 0.45, 0], [Lfoot - (Lfoot - uB) * 0.2, hb - hk - 4], [Lfoot, hb - hk], 12).slice(1),
      [Lfoot, hb], [tb2, hb], [tb2, hb + t], [ta, hb + t], [ta, hb]];
    parts.push({ name: 'foot', label: 'Cross foot (slot from the top, tab into the base)', w: f(Lfoot), h: f(hb + t), cut: [poly(pts)], eng: [], score: [], res: 12 });
  }

  // ---- notes and steps
  const treeW = f1(tb.w), treeH = f1(tb.h);
  notes.push(`The tree is ${treeW} × ${treeH} mm in one piece, with ${plates.length} name plate${plates.length === 1 ? '' : 's'}; the base is ${Lb} × ${Db} mm.`,
    `Slots are ${f1(t + 0.2)} mm wide for ${f1(t)} mm wood (drawn ${s} mm, the laser's kerf opens them). The tree's tab${tabs.length > 1 ? 's are' : ' is'} ${f1(twR)} mm long and ${f1(t)} mm deep, so ${tabs.length > 1 ? 'they sit' : 'it sits'} flush with the base's underside.`);
  if (foot) notes.push(`The cross foot is ${f1(Lfoot)} mm long and ${f1(hb)} mm high at the trunk; its slot and the trunk's slot each go half way (${f1(hb / 2)} mm), so they lock in an X.`);
  if (nameHow === 'cut') notes.push('The middles of letters like o, a and e are held by small bridges, so nothing falls out.');
  if (names.some(n => scriptOf(n) !== 'Latn') || (family && scriptOf(family) !== 'Latn')) notes.push('Check the spelling of the typed names before cutting.');
  steps.push('Lift the tree out slowly: the leaves are fine. Push out any small bits left in the gaps' + (nameHow === 'cut' ? ' and inside the letters.' : '.'),
    'Sand the burn marks off lightly and wipe the soot away. Paint or stain the tree and the base if you like.');
  if (foot) steps.push('Turn the cross foot so its slot points up and slide it into the slot at the bottom of the trunk, until the bottoms are level. The foot sticks out a little in front and more behind.');
  steps.push(foot ? 'Push the tree\'s two tabs and the foot\'s tab into the slots in the base together, until the mound and the foot sit flat on the base.'
    : 'Push the tab under the mound into the slot in the base, with the family name in front, until the mound sits flat on the base.',
  'A drop of wood glue in the slot makes it permanent.');
  // the finished look: the base seen at a slant, the tree standing in it
  const sy = 0.42, treeCx = cx - tb.x0, shoulder = gy - tb.y0;
  const view = { layout: [{ name: 'base', x: 0, y: 0, sy }, { name: 'tree', x: f(bx - treeCx), y: f(ys * sy - shoulder) }] };
  const sizeText = `${treeW} × ${treeH} mm standing family tree, ${plates.length} name${plates.length === 1 ? '' : 's'}`;
  return { parts, notes, warnings, steps, sizeText, title: 'Standing family tree', view,
    fit: { nameHow, slotW: s, slotL, ys, baseX: bx, footH: foot ? hb : 0, tabW: f(twR), tabs: tabs.length, tabH: t, footSlot: foot ? f(tbL + 0.2 - kerf) : 0, footTab: foot ? tbL : 0, plates: plates.map(p => [f(p.x0 - tb.x0), f(p.y0 - tb.y0), f(p.x1 - tb.x0), f(p.y1 - tb.y0)]), ph: f(ph) } };
}
