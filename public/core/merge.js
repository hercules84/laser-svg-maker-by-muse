// "Put my picture in it": a photo, screenshot or saved design placed inside a project's main piece.
// Pure code (no DOM), so it runs in the page and in Node tests. Units mm.
// pic = { gray: Float32Array (0 black .. 255 white), w, h } in pixels.
// Three ways:
//   engrave: the picture is engraved (dots, lines or traced dark areas), clipped to the piece's window or its inner area.
//            A frame's window stays open and the picture goes on the back piece, where it shows through.
//   cut:     the light parts of the picture are cut out, so the dark parts stay as wood joined to the frame.
//   shape:   the picture's own outline becomes the piece, with the picture engraved on it.
// Typed words can go on top in each way (the picture is kept clear of them).
import * as M from './mask.js';
import { traceField, ringsToPath } from './trace.js';
import { toneArt } from './tones.js';
import { rasterizePaths, moveD, circleD, parsePath, flatten } from './geom.js';

export const MERGE_MODES = {
  engrave: 'Engrave the picture inside the piece',
  cut: 'Cut the picture into it (the dark parts stay joined)',
  shape: 'The picture outline becomes the shape',
};
export const MERGE_STYLES = {
  halftone: 'Dots (halftone)', stipple: 'Sprinkled dots', lines: 'Engraving lines', waves: 'Wavy lines', hatch: 'Cross-hatch lines', trace: 'Dark areas, traced',
};

const f1 = v => Math.round(v * 10) / 10;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function bboxDs(ds) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const d of ds || []) for (const r of flatten(parsePath(d), 0.2)) for (const [x, y] of r) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return x0 < x1 ? { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 } : null;
}
function maskBox(m, W, H) {
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (m[y * W + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
}
// grid over the piece: pixel (i, j) covers mm [ox + i / r, ox + (i + 1) / r)
function makeGrid(b, budget = 1.6e6) {
  const pad = 2, ox = b.x0 - pad, oy = b.y0 - pad, Wmm = b.w + 2 * pad, Hmm = b.h + 2 * pad;
  const r = clamp(Math.sqrt(budget / (Wmm * Hmm)), 2.5, 12);
  return { ox, oy, r, W: Math.ceil(Wmm * r), H: Math.ceil(Hmm * r) };
}
const fill = (G, ds) => {
  const m = new Uint8Array(G.W * G.H);
  if (!ds?.length) return m;
  const c = rasterizePaths(ds, G.W, G.H, G.r, G.ox, G.oy, 2);
  for (let i = 0; i < m.length; i++) m[i] = c[i] >= 0.5 ? 1 : 0;
  return m;
};
// A piece's outline paths and its hole paths, the way finishProject reads them.
function outlineOf(p) {
  if (p.cutUnion?.length) return { outer: p.cutUnion, holes: (p.cut || []).map((d, i) => ({ d, i })) };
  return { outer: p.cut?.length ? [p.cut[0]] : [], holes: (p.cut || []).slice(1).map((d, i) => ({ d, i: i + 1 })) };
}
function material(G, p) {
  const o = outlineOf(p), outer = fill(G, o.outer);
  const holes = o.holes.map(h => ({ ...h, m: fill(G, [h.d]) }));
  let mat = outer;
  for (const h of holes) mat = M.andNot(mat, h.m);
  if (p.cutArt?.length) mat = M.andNot(mat, fill(G, p.cutArt));
  return { outer, holes, mat };
}

// Sample the picture into the grid box gb (pixel box), placed by centre (cx, cy) mm, s mm per picture pixel, rot degrees.
function samplePic(pic, G, gb, cx, cy, s, rot) {
  const w = gb.x1 - gb.x0, h = gb.y1 - gb.y0, out = new Float32Array(w * h).fill(255);
  const a = -rot * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), pw = pic.w, ph = pic.h, g = pic.gray;
  for (let j = 0; j < h; j++) {
    const y = G.oy + (gb.y0 + j + 0.5) / G.r - cy;
    for (let i = 0; i < w; i++) {
      const x = G.ox + (gb.x0 + i + 0.5) / G.r - cx;
      const u = (x * ca - y * sa) / s + pw / 2 - 0.5, v = (x * sa + y * ca) / s + ph / 2 - 0.5;
      if (u < -0.5 || v < -0.5 || u > pw - 0.5 || v > ph - 0.5) continue;
      const u0 = clamp(Math.floor(u), 0, pw - 1), v0 = clamp(Math.floor(v), 0, ph - 1), u1 = Math.min(pw - 1, u0 + 1), v1 = Math.min(ph - 1, v0 + 1);
      const fu = clamp(u - u0, 0, 1), fv = clamp(v - v0, 0, 1);
      out[j * w + i] = (g[v0 * pw + u0] * (1 - fu) + g[v0 * pw + u1] * fu) * (1 - fv) + (g[v1 * pw + u0] * (1 - fu) + g[v1 * pw + u1] * fu) * fv;
    }
  }
  return out;
}
const sub = (m, W, gb) => { const w = gb.x1 - gb.x0, h = gb.y1 - gb.y0, o = new Uint8Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) o[j * w + i] = m[(gb.y0 + j) * W + gb.x0 + i]; return o; };
const put = (m, W, gb, s) => { const w = gb.x1 - gb.x0, h = gb.y1 - gb.y0, o = Uint8Array.from(m); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) o[(gb.y0 + j) * W + gb.x0 + i] = s[j * w + i]; return o; };
// Dark parts of a grey picture (only where it is covered by the picture). Threshold from the picture itself.
function darkOf(g, w, h, r, { invert = false, inArea = null } = {}) {
  const vals = [];
  for (let i = 0; i < g.length; i++) if (!inArea || inArea[i]) vals.push(g[i]);
  const t = vals.length ? M.otsu(Float32Array.from(vals)) : 128;
  const gb = M.blur(g, w, h, 0.35 * r);
  const m = new Uint8Array(g.length);
  for (let i = 0; i < m.length; i++) m[i] = (invert ? gb[i] > t && gb[i] < 254 : gb[i] < t) ? 1 : 0;
  return m;
}
const traceMask = (m, W, H, r, ox, oy, minArea = 0.2) => {
  const fld = new Float32Array(m.length); for (let i = 0; i < m.length; i++) fld[i] = m[i];
  return ringsToPath(traceField(M.blur(fld, W, H, 0.5), W, H, 0.5), r, ox, oy, { curves: true, tol: 0.05, minArea });
};
// The dot styles draw each dot with arcs; the rest of the app moves paths as curves only, so turn dots into curves.
const DOT = /M(-?[\d.]+) (-?[\d.]+)a([\d.]+) [\d.]+ 0 1 0 -?[\d.]+ 0a[\d.]+ [\d.]+ 0 1 0 -?[\d.]+ 0Z/g;
export const dotsToCurves = d => (d || '').replace(DOT, (_, x, y, r) => circleD(+x + +r, +y, +r));
// Darken or lighten the picture: invert swaps light and dark.
const prepGray = (g, invert) => invert ? Float32Array.from(g, v => 255 - v) : g;

// Fit typed words (raw path strings, any size) into a box, centred.
function fitText(ds, box) {
  const b = bboxDs(ds); if (!b) return { ds: [], b: null };
  const k = Math.min((box.x1 - box.x0) / b.w, (box.y1 - box.y0) / b.h);
  const w = b.w * k, h = b.h * k, x = (box.x0 + box.x1 - w) / 2, y = (box.y0 + box.y1 - h) / 2;
  return { ds: moveD(ds, x - b.x0 * k, y - b.y0 * k, k), b: { x0: x, y0: y, x1: x + w, y1: y + h } };
}
function textBand(rb, pos, pct) {
  const h = (rb.y1 - rb.y0) * pct;
  const y0 = pos === 'top' ? rb.y0 : pos === 'middle' ? (rb.y0 + rb.y1 - h) / 2 : rb.y1 - h;
  return { x0: rb.x0, y0, x1: rb.x1, y1: y0 + h };
}
const rectMask = (G, b, pad = 0) => {
  const m = new Uint8Array(G.W * G.H);
  const x0 = Math.max(0, Math.floor((b.x0 - pad - G.ox) * G.r)), x1 = Math.min(G.W, Math.ceil((b.x1 + pad - G.ox) * G.r));
  const y0 = Math.max(0, Math.floor((b.y0 - pad - G.oy) * G.r)), y1 = Math.min(G.H, Math.ceil((b.y1 + pad - G.oy) * G.r));
  for (let y = y0; y < y1; y++) m.fill(1, y * G.W + x0, y * G.W + Math.max(x0, x1));
  return m;
};

// Picture engraving into region mask (grid G), placed in box pb (mm). Returns { eng, score }.
function engraveInto(pic, G, region, pb, o) {
  const gb = maskBox(region, G.W, G.H); if (!gb) return { eng: '', score: '' };
  const s0 = Math.max((pb.x1 - pb.x0) / pic.w, (pb.y1 - pb.y0) / pic.h), s = s0 * (o.scale || 1);
  const cx = (pb.x0 + pb.x1) / 2 + (o.dx || 0), cy = (pb.y0 + pb.y1) / 2 + (o.dy || 0);
  const g = prepGray(samplePic(pic, G, gb, cx, cy, s, o.rot || 0), o.invert);
  const w = gb.x1 - gb.x0, h = gb.y1 - gb.y0, reg = sub(region, G.W, gb);
  const ox = G.ox + gb.x0 / G.r, oy = G.oy + gb.y0 / G.r;
  if (o.style === 'trace') {
    const dark = M.and(darkOf(g, w, h, G.r, { inArea: reg }), reg);
    return { eng: traceMask(M.removeSmall(dark, w, h, 0.15 * G.r * G.r), w, h, G.r, ox, oy), score: '' };
  }
  const inside = (x, y) => { const i = Math.floor(x * G.r), j = Math.floor(y * G.r); return i >= 0 && j >= 0 && i < w && j < h && reg[j * w + i] === 1; };
  const a = toneArt(g, w, h, G.r, { style: o.style || 'halftone', cellMM: o.cellMM || 1.4, inside, ox, oy });
  return { eng: dotsToCurves(a.eng), score: a.score };
}

/**
 * raw: a project input ({ parts, notes, warnings, ... }), changed in place and returned.
 * opts: { mode, style, scale, dx, dy, rot, invert, cellMM, inside, text: { ds }, textPos, textPct, rimMM }
 */
export function mergePicture(raw, pic, opts = {}) {
  const o = { mode: 'engrave', style: 'halftone', scale: 1, dx: 0, dy: 0, rot: 0, invert: false, cellMM: 1.4, inside: true, textPos: 'bottom', textPct: 0.22, ...opts };
  const notes = raw.notes || (raw.notes = []), warnings = raw.warnings || (raw.warnings = []);
  if (!raw?.parts?.length || !pic?.gray?.length) return raw;
  // the piece the picture goes on: the one marked main, else a lid, front or top, else the first
  let mi = raw.parts.findIndex(p => p.main);
  if (mi < 0) mi = raw.parts.findIndex(p => /^(lid|front|top|face|plate|sign)/i.test(p.name || ''));
  if (mi < 0) mi = 0;
  const main = raw.parts[mi];
  const words = o.text?.ds?.length ? o.text.ds : null;

  if (o.mode === 'shape') {
    if (['box', 'tree', 'lamp', 'frame'].includes(raw.view?.kind)) { warnings.push('"The picture outline becomes the shape" works on flat pieces (ornaments, tags, plaques, signs). For this project, engrave or cut the picture instead.'); return raw; }
    return shapeFromPicture(raw, mi, pic, o, words);
  }

  const b = bboxDs([...(outlineOf(main).outer), ...(main.cut || [])]) || { x0: 0, y0: 0, x1: main.w, y1: main.h, w: main.w, h: main.h };
  const G = makeGrid(b);
  const mm = material(G, main), outerA = M.count(mm.outer);
  // the window: the biggest hole, when it is a real opening (not a hanging hole)
  let win = null;
  for (const h of mm.holes) { const a = M.count(h.m); if (a > 0.06 * outerA && (!win || a > win.a)) win = { ...h, a }; }
  let target = main, region, tm = mm;
  const dropHole = () => { main.cut = main.cut.filter((_, i) => i !== win.i); };
  if (win && o.mode === 'engrave') {
    const back = raw.parts.find(q => q !== main && /back/i.test(q.name) && Math.abs(q.w - main.w) < 1.5 && Math.abs(q.h - main.h) < 1.5);
    if (back) {
      target = back; tm = material(G, back);
      region = o.inside ? M.and(M.dilate(win.m, G.W, G.H, 2 * G.r), tm.mat) : M.erode(tm.mat, G.W, G.H, 1 * G.r);
      notes.push(`Your picture is engraved on the ${(back.label || 'back').toLowerCase()}, so it shows through the window.`);
    } else {
      dropHole(); region = o.inside ? win.m : M.erode(M.or(mm.mat, win.m), G.W, G.H, 1 * G.r);
      notes.push('The window is not cut out now: your picture is engraved there instead.');
    }
  } else if (win && o.mode === 'cut') {
    dropHole(); region = win.m;
  } else {
    const rim = o.rimMM ?? clamp(Math.min(b.w, b.h) * 0.07, 2.5, 8);
    region = M.erode(mm.mat, G.W, G.H, (o.inside || o.mode === 'cut' ? rim : 1) * G.r);
    // keep clear of the hanging loop
    if (main.hang) region = M.andNot(region, rectMask(G, { x0: main.hang[0] - 6, y0: -1e3, x1: main.hang[0] + 6, y1: main.hang[1] + 6 }));
  }
  // keep the piece's own words and shapes readable: no picture under them
  const own = [...(target.eng || []), ...(target.cutArt || [])];
  if (own.length) region = M.andNot(region, M.dilate(fill(G, own), G.W, G.H, 1.2 * G.r));
  const rbP = maskBox(region, G.W, G.H);
  if (!rbP) { warnings.push('There is no room inside this piece for the picture. Make the piece bigger.'); return raw; }
  const rb = { x0: G.ox + rbP.x0 / G.r, y0: G.oy + rbP.y0 / G.r, x1: G.ox + rbP.x1 / G.r, y1: G.oy + rbP.y1 / G.r };
  // words: a band at the bottom, top or middle of the area; the picture fills the rest
  let pb = rb, band = null;
  if (words) {
    const tb = textBand(rb, o.textPos, o.textPct), m = Math.min(2, (tb.y1 - tb.y0) * 0.12);
    const t = fitText(words, { x0: tb.x0 + (rb.x1 - rb.x0) * 0.08, y0: tb.y0 + m, x1: tb.x1 - (rb.x1 - rb.x0) * 0.08, y1: tb.y1 - m });
    if (t.b) {
      target.eng = [...(target.eng || []), ...t.ds];
      band = o.mode === 'cut' ? rectMask(G, { x0: rb.x0 - 1, y0: tb.y0, x1: rb.x1 + 1, y1: tb.y1 }) : rectMask(G, t.b, 1.5);
      if (o.textPos === 'bottom') pb = { ...rb, y1: tb.y0 }; else if (o.textPos === 'top') pb = { ...rb, y0: tb.y1 };
    }
  }
  if (o.mode === 'cut') {
    const gb = rbP, w = gb.x1 - gb.x0, h = gb.y1 - gb.y0;
    const s = Math.max((pb.x1 - pb.x0) / pic.w, (pb.y1 - pb.y0) / pic.h) * o.scale;
    const g = samplePic(pic, G, gb, (pb.x0 + pb.x1) / 2 + o.dx, (pb.y0 + pb.y1) / 2 + o.dy, s, o.rot);
    const reg = sub(region, G.W, gb);
    // thicker dark lines, so thin parts of the picture stay strong enough to cut around
    let dark = M.dilate(darkOf(g, w, h, G.r, { invert: o.invert, inArea: reg }), w, h, (o.thickMM ?? 0.5) * G.r);
    let holes = M.andNot(reg, dark);
    if (band) holes = M.andNot(holes, sub(band, G.W, gb));
    holes = M.removeSmall(M.open(holes, w, h, 0.35 * G.r), w, h, 1.2 * G.r * G.r);
    // parts of the picture that are not joined to the rest would fall out: leave them out on purpose
    const matBase = win ? M.or(mm.mat, win.m) : mm.mat;
    const solid = M.andNot(matBase, put(new Uint8Array(G.W * G.H), G.W, gb, holes));
    const c = M.components(solid, G.W, G.H);
    let big = 1; for (let i = 2; i <= c.n; i++) if (c.areas[i] > c.areas[big]) big = i;
    // a picture part with no join (a face on a plain background) gets two small bridges to the nearest wood
    const bw = Math.max(2, o.bridgeMM ?? 2.5) * G.r;
    let bridged = 0;
    for (let L = 1; L <= c.n; L++) {
      if (L === big || c.areas[L] < 6 * G.r * G.r || bridged >= 30) continue;
      const bx = c.bbox[L], cx = Math.round((bx.x0 + bx.x1) / 2), cy = Math.round((bx.y0 + bx.y1) / 2);
      const hits = [];
      for (const [ux, uy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        for (let k = 1, x = cx, y = cy; ; k++) {
          x = cx + ux * k; y = cy + uy * k;
          if (x < 0 || y < 0 || x >= G.W || y >= G.H) break;
          if (c.labels[y * G.W + x] === big) { hits.push({ k, ux, uy }); break; }
        }
      }
      hits.sort((a, b) => a.k - b.k);
      for (const hb of hits.slice(0, 2)) {
        for (let k = 0; k <= hb.k + 1; k++) for (let t = -bw / 2; t <= bw / 2; t++) {
          const x = Math.round(cx + hb.ux * k + (hb.uy ? t : 0)) - gb.x0, y = Math.round(cy + hb.uy * k + (hb.ux ? t : 0)) - gb.y0;
          if (x >= 0 && y >= 0 && x < w && y < h) holes[y * w + x] = 0;
        }
      }
      if (hits.length) { bridged++; c.labels.forEach((v, i) => { if (v === L) c.labels[i] = big; }); }
    }
    if (bridged) notes.push(`${bridged} part${bridged > 1 ? 's' : ''} of the picture had no join, so small bridges hold ${bridged > 1 ? 'them' : 'it'} to the piece.`);
    let lost = 0;
    const loose = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const L = c.labels[(gb.y0 + j) * G.W + gb.x0 + i];
      if (L && L !== big && reg[j * w + i]) loose[j * w + i] = 1;
    }
    const left = new Set(c.labels);
    for (let i = 1; i <= c.n; i++) if (i !== big && c.areas[i] > 2 * G.r * G.r && left.has(i)) lost++;
    holes = M.or(holes, loose);
    const ox = G.ox + gb.x0 / G.r, oy = G.oy + gb.y0 / G.r;
    const cutD = traceMask(holes, w, h, G.r, ox, oy, 0.8);
    if (cutD) target.cut = [...(target.cut || []), cutD];
    if (lost) warnings.push(`${lost} small part${lost > 1 ? 's' : ''} of the picture ${lost > 1 ? 'were' : 'was'} not joined to the rest, so ${lost > 1 ? 'they are' : 'it is'} left out. Make the picture bigger or move it to keep ${lost > 1 ? 'them' : 'it'}.`);
    notes.push('The light parts of your picture are cut out; the dark parts stay as wood, joined to the piece. Lines are made a little thicker so they hold.');
  } else {
    if (band) region = M.andNot(region, band);
    const art = engraveInto(pic, G, region, pb, o);
    if (art.eng) target.engExact = [...(target.engExact || []), art.eng];
    if (art.score) target.score = [...(target.score || []), art.score];
    if (o.style !== 'trace') notes.push('Engrave the picture on light, even wood (birch or maple). Try the power on a scrap first.');
  }
  return raw;
}

// The picture's outline becomes the piece. Keeps the main piece's size; adds a hanging loop when it had one.
function shapeFromPicture(raw, mi, pic, o, words) {
  const main = raw.parts[mi], pw = pic.w, ph = pic.h;
  const g = prepGray(pic.gray, o.invert);
  let dark = darkOf(g, pw, ph, Math.max(pw, ph) / 200);
  dark = M.removeSmall(dark, pw, ph, Math.max(4, pw * ph * 0.0005));
  // the shape: dark parts, closed up, holes filled, with a rim of wood around them
  const k0 = Math.max(pw, ph);
  let sil = M.fillHoles(M.close(dark, pw, ph, k0 * 0.012), pw, ph);
  const rimPx = k0 * 0.03;
  sil = M.fillHoles(M.dilate(sil, pw, ph, rimPx), pw, ph);
  const c = M.components(sil, pw, ph);
  if (!c.n) { raw.warnings.push('No clear shape was found in the picture. Try a picture with a plain light background, or remove the background.'); return raw; }
  let big = 1; for (let i = 2; i <= c.n; i++) if (c.areas[i] > c.areas[big]) big = i;
  const one = new Uint8Array(pw * ph); for (let i = 0; i < one.length; i++) one[i] = c.labels[i] === big ? 1 : 0;
  const bb = c.bbox[big], bw = bb.x1 - bb.x0 + 1, bh = bb.y1 - bb.y0 + 1;
  const Wt = Math.max(30, main.w) * o.scale, Ht = Math.max(30, main.h) * o.scale;
  const s = Math.min(Wt / bw, Ht / bh), r = 1 / s; // s mm per pixel
  const ox = -bb.x0 * s, oy = -bb.y0 * s + (main.hang ? 8 : 0);
  const outline = traceMask(one, pw, ph, r, ox, oy, 4);
  const W = bw * s, H = bh * s + (main.hang ? 8 : 0);
  const part = { name: main.name || 'picture-shape', label: 'Your picture shape', w: f1(W), h: f1(H), cutUnion: [outline], cut: [], eng: [], score: [], res: 12, main: true };
  // hanging loop at the top middle, joined to the shape
  if (main.hang) {
    let top = 0; const cx = Math.round((bb.x0 + bb.x1) / 2);
    for (let y = bb.y0; y <= bb.y1; y++) if (one[y * pw + cx]) { top = y; break; }
    const hx = ox + (cx + 0.5) * s, hy = oy + top * s - 1;
    part.cutUnion.push(circleD(hx, hy, 5), `M${f1(hx - 3)} ${f1(hy)}H${f1(hx + 3)}V${f1(hy + 5)}H${f1(hx - 3)}Z`);
    part.cut.push(circleD(hx, hy, 2)); part.hang = [hx, hy];
  }
  // engraving inside, a little in from the edge
  let reg = M.erode(one, pw, ph, rimPx * 0.7);
  const regB = maskBox(reg, pw, ph);
  if (regB && words) {
    const rb = { x0: ox + regB.x0 * s, y0: oy + regB.y0 * s, x1: ox + regB.x1 * s, y1: oy + regB.y1 * s };
    const tb = textBand(rb, o.textPos, o.textPct);
    const t = fitText(words, { x0: tb.x0 + (rb.x1 - rb.x0) * 0.1, y0: tb.y0, x1: tb.x1 - (rb.x1 - rb.x0) * 0.1, y1: tb.y1 });
    if (t.b) {
      part.eng.push(...t.ds);
      const x0 = Math.floor((t.b.x0 - 1.5 - ox) * r), x1 = Math.ceil((t.b.x1 + 1.5 - ox) * r), y0 = Math.floor((t.b.y0 - 1.5 - oy) * r), y1 = Math.ceil((t.b.y1 + 1.5 - oy) * r);
      for (let y = Math.max(0, y0); y < Math.min(ph, y1); y++) for (let x = Math.max(0, x0); x < Math.min(pw, x1); x++) reg[y * pw + x] = 0;
    }
  }
  if (o.style === 'trace') {
    const d = traceMask(M.and(dark, reg), pw, ph, r, ox, oy, 0.2);
    if (d) part.engExact = [d];
  } else {
    const inside = (x, y) => { const i = Math.floor(x * r), j = Math.floor(y * r); return i >= 0 && j >= 0 && i < pw && j < ph && reg[j * pw + i] === 1; };
    const a = toneArt(g, pw, ph, r, { style: o.style, cellMM: o.cellMM, inside, ox, oy });
    if (a.eng) part.engExact = [dotsToCurves(a.eng)];
    if (a.score) part.score = [a.score];
  }
  raw.parts[mi] = part;
  raw.notes.push(`The piece now has the outline of your picture: ${f1(W)} × ${f1(H)} mm.`);
  if (raw.sizeText) raw.sizeText = `Your picture shape, <b>${f1(W)} × ${f1(H)} mm</b>`;
  return raw;
}

// The current design as a black-on-white drawing, for use as a picture in a new design.
// pieces: [{ cut: [d], eng: 'd' }] (a project result) or a sheet preview { cut, eng }.
export function designDrawing(res) {
  const items = res?.kind === 'project' && res.pieces?.length ? [res.pieces[0]] : res?.sheets?.[0]?.preview ? [{ cut: [res.sheets[0].preview.piece || res.sheets[0].preview.cut || ''], eng: res.sheets[0].preview.eng || '', score: res.sheets[0].preview.score || '' }] : [];
  const it = items[0]; if (!it) return null;
  const cut = (it.cut || []).filter(Boolean), b = bboxDs([...cut, it.eng || ''].filter(Boolean)); if (!b) return null;
  const pad = Math.max(b.w, b.h) * 0.04, sw = Math.max(0.6, Math.max(b.w, b.h) / 160);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f1(b.x0 - pad)} ${f1(b.y0 - pad)} ${f1(b.w + 2 * pad)} ${f1(b.h + 2 * pad)}" width="${Math.round((b.w + 2 * pad) * 8)}" height="${Math.round((b.h + 2 * pad) * 8)}">`
    + `<rect x="${f1(b.x0 - pad)}" y="${f1(b.y0 - pad)}" width="${f1(b.w + 2 * pad)}" height="${f1(b.h + 2 * pad)}" fill="#fff"/>`
    + (it.eng ? `<path d="${it.eng}" fill="#000" fill-rule="evenodd"/>` : '')
    + (it.score ? `<path d="${it.score}" fill="none" stroke="#000" stroke-width="${f1(sw * 0.6)}"/>` : '')
    + `<path d="${cut.join('')}" fill="none" stroke="#000" stroke-width="${f1(sw)}" stroke-linejoin="round"/></svg>`;
  return svg;
}
