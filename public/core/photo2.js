// Photo puzzles and photo standees.
//   puzzle:  your photo engraved on a jigsaw puzzle, a frame tray around it (names on top, an engraved border of
//            hearts, stars or dots, words and a date under it), a plain back and a small A-frame easel.
//   standee: the person or pet in your photo cut out along its outline (1.5 mm of wood around it), the photo
//            engraved on it, a tab that slots into a round base with a name, and a backdrop panel if you like
//            (an arched panel with a house, trees or a castle drawn on it, standing on two slotted feet).
// Pure code (no DOM). pic = { gray: Float32Array (0 black .. 255 white), rgba?: Uint8ClampedArray, w, h } or null.
// Without a photo, a sample drawing is used so you can see the piece; choose a photo on the Picture tab.
// All drawings here are our own simple shapes. Units mm, y down. Returns raw parts for finishProject().
import * as M from './mask.js';
import { traceField, ringsToPath } from './trace.js';
import { toneArt, puzzleLines } from './tones.js';
import { moveD, circleD, roundRectD } from './geom.js';
import { fitArt } from './templates.js';
import { bboxOf } from './text.js';
import { D } from './shapes.js';
import { WED_HELPERS } from './weddings.js';
import { dotsToCurves } from './merge.js';

const { circ, rect, heartPts, starPts, roundRect } = WED_HELPERS;
const f1 = v => Math.round(v * 10) / 10, f2 = v => Math.round(v * 100) / 100;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const PH2_KINDS = {
  puzzle: 'Photo puzzle in a frame tray (names, border, words, date, easel)',
  standee: 'Photo standee: the person or pet cut out, on a round base',
};
export const PH2_STYLES = { halftone: 'Dots (halftone)', stipple: 'Sprinkled dots', lines: 'Engraving lines', waves: 'Wavy lines', trace: 'Dark areas (line drawing look)' };
export const PH2_BORDERS = { hearts: 'Hearts', stars: 'Stars', dots: 'Dots', line: 'Plain double line', none: 'No border' };
export const PH2_SCENES = { none: 'No backdrop', house: 'Backdrop: a house and trees', trees: 'Backdrop: trees and hills', castle: 'Backdrop: a castle' };

// ---------------- helpers ----------------
const traceMask = (m, W, H, r, ox, oy, minArea = 0.3) => {
  const fld = new Float32Array(m.length); for (let i = 0; i < m.length; i++) fld[i] = m[i];
  return ringsToPath(traceField(M.blur(fld, W, H, 0.5), W, H, 0.5), r, ox, oy, { curves: true, tol: 0.05, minArea });
};
const rrD = (x0, y0, x1, y1, r) => D(roundRect(x0, y0, x1, y1, r));
async function textIn(ctx, s, font, box) {
  s = String(s || '').trim(); if (!s || !ctx.text) return [];
  try { const t = await ctx.text(s, font), d = t?.d; const ds = Array.isArray(d) ? d.filter(Boolean) : d ? [d] : []; return ds.length ? fitArt(ds, box) : []; } catch { return []; }
}
// The picture's grey values (and a mask) resampled into a w x h grid.
const resample = (g, sw, sh, dw, dh) => M.resampleGray(g, sw, sh, dw, dh);

// Engrave grey picture g (w x h, r px/mm, placed at ox, oy) where inside(x, y) (mm, relative) is true.
function engrave(g, w, h, r, ox, oy, style, cellMM, region) {
  const inside = region ? (x, y) => { const i = Math.floor(x * r), j = Math.floor(y * r); return i >= 0 && j >= 0 && i < w && j < h && region[j * w + i] === 1; } : () => true;
  if (style === 'trace') {
    const vals = []; for (let i = 0; i < g.length; i++) if (!region || region[i]) vals.push(g[i]);
    const t = vals.length ? M.otsu(Float32Array.from(vals)) : 128;
    const gb = M.blur(g, w, h, 0.3 * r), m = new Uint8Array(g.length);
    for (let i = 0; i < m.length; i++) m[i] = gb[i] < t && (!region || region[i]) ? 1 : 0;
    const d = traceMask(M.removeSmall(m, w, h, 0.2 * r * r), w, h, r, ox, oy, 0.15);
    return { eng: d, score: '' };
  }
  const a = toneArt(g, w, h, r, { style, cellMM, inside, ox, oy });
  return { eng: dotsToCurves(a.eng), score: a.score };
}

// Our own sample picture (a sun, hills, a tree and a heart) as a grey image, for when no photo is chosen.
function samplePicture(w, h) {
  const g = new Float32Array(w * h).fill(235);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / w, v = y / h; let val = 235 - 40 * v;
    if ((u - 0.75) ** 2 + ((v - 0.25) * h / w) ** 2 < 0.012) val = 120; // sun
    const hill1 = 0.68 + 0.08 * Math.sin(u * 5.5), hill2 = 0.78 + 0.06 * Math.sin(u * 3 + 1);
    if (v > hill1) val = 150; if (v > hill2) val = 90;
    if (Math.abs(u - 0.27) < 0.018 && v > 0.42 && v < 0.75) val = 60; // trunk
    if ((u - 0.27) ** 2 + ((v - 0.38) * h / w) ** 2 < 0.011) val = 70; // crown
    g[y * w + x] = val;
  }
  return { gray: g, w, h, sample: true };
}
// A simple person outline (head and shoulders, standing) of our own, as a mask, for when no photo is chosen.
function samplePerson(w, h) {
  const m = new Uint8Array(w * h), g = new Float32Array(w * h).fill(255);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / w - 0.5, v = y / h;
    const head = (u / 0.16) ** 2 + ((v - 0.15) / 0.13) ** 2 < 1;
    const body = v > 0.3 && Math.abs(u) < 0.18 + 0.3 * Math.min(1, (v - 0.3) / 0.12) * (v < 0.62 ? 1 : 0.75);
    const legs = v >= 0.62 && Math.abs(u) < 0.32 && !(Math.abs(u) < 0.03 && v > 0.7);
    if (head || body || legs) { m[y * w + x] = 1; g[y * w + x] = head ? 170 : 110; }
  }
  return { gray: g, w, h, mask: m, sample: true };
}

// The subject of a photo: flood from the picture edges through pixels close to the edge colour; the rest is the subject.
export function subjectMask(pic, tol = 40) {
  const { w, h } = pic, n = w * h;
  const val = pic.rgba ? i => [pic.rgba[4 * i], pic.rgba[4 * i + 1], pic.rgba[4 * i + 2]] : i => [pic.gray[i], pic.gray[i], pic.gray[i]];
  const edge = [];
  for (let x = 0; x < w; x += Math.max(1, w >> 7)) edge.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y += Math.max(1, h >> 7)) edge.push(y * w, y * w + w - 1);
  const med = k => { const v = edge.map(i => val(i)[k]).sort((a, b) => a - b); return v[v.length >> 1]; };
  const bg = [med(0), med(1), med(2)], t2 = tol * tol;
  const close = i => { const c = val(i); const a = c[0] - bg[0], b = c[1] - bg[1], d = c[2] - bg[2]; return a * a + b * b + d * d <= t2; };
  const seen = new Uint8Array(n), stack = [];
  const push = p => { if (!seen[p] && close(p)) { seen[p] = 1; stack.push(p); } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (stack.length) {
    const p = stack.pop(), x = p % w, y = (p - x) / w;
    if (x > 0) push(p - 1); if (x < w - 1) push(p + 1); if (y > 0) push(p - w); if (y < h - 1) push(p + w);
  }
  // a photo cut off at the bottom (a portrait from the waist up): let the bottom edge belong to the subject
  return M.not(seen);
}

// ---------------- the puzzle ----------------
function borderArt(kind, W, H, win, top, bottom) {
  const out = [], line = (x0, y0, x1, y1, r, th) => out.push(D(roundRect(x0, y0, x1, y1, r), roundRect(x0 + th, y0 + th, x1 - th, y1 - th, Math.max(0, r - th))));
  if (kind === 'none') return out;
  // a thin line round the window and one near the outside edge
  line(win.x0 - 4, win.y0 - 4, win.x1 + 4, win.y1 + 4, 2, 0.8);
  line(5, 5, W - 5, H - 5, 5, 0.8);
  if (kind === 'line') return out;
  const s = Math.min(8, Math.max(5, (win.x0 - 10) * 0.55)), step = s * 1.9;
  const mark = (cx, cy) => {
    if (kind === 'hearts') out.push(D(heartPts(cx, cy - s * 0.45, s)));
    else if (kind === 'stars') out.push(D(starPts(cx, cy, s * 0.55)));
    else out.push(D(circ(cx, cy, s * 0.28, 20)));
  };
  // down the two side bands
  const xs = [win.x0 / 2 + 2.5, W - win.x0 / 2 - 2.5];
  const ny = Math.max(1, Math.floor((win.y1 - win.y0) / step));
  for (const x of xs) for (let i = 0; i <= ny; i++) mark(x, win.y0 + (win.y1 - win.y0) * i / ny);
  // a few in the corners of the top and bottom bands, beside the words
  for (const [y, room] of [[top.y, top.free], [bottom.y, bottom.free]]) {
    const k = Math.max(0, Math.floor(room / step));
    for (let i = 0; i < k; i++) { mark(xs[0] + step * (i + 1), y); mark(xs[1] - step * (i + 1), y); }
  }
  return out;
}

async function puzzleParts(o, ctx, pic) {
  const t = o.t, notes = [], warnings = [];
  const PW = clamp(o.W || 200, 60, 360);
  const src = pic || samplePicture(400, 300);
  const aspect = clamp(src.h / src.w, 0.55, 1.6);
  const PH = f1(PW * aspect);
  const rows = clamp(Math.round(o.rows || 4), 2, 20), cols = clamp(Math.round(o.cols || 5), 2, 20);
  // the puzzle piece: the photo engraved, the outside edge and the inside puzzle lines
  const r = clamp(Math.sqrt(1.4e6 / (PW * PH)), 3, 8), w = Math.round(PW * r), h = Math.round(PH * r);
  const g = resample(src.gray, src.w, src.h, w, h);
  const art = engrave(g, w, h, r, 0, 0, o.style || 'halftone', o.cellMM || Math.max(0.9, PW / 150), null);
  const P = puzzleLines(0, 0, PW, PH, rows, cols, 3);
  const puzzle = { name: 'puzzle', label: `Puzzle, ${rows * cols} pieces`, w: PW, h: PH, cut: [`M0 0H${PW}V${PH}H0Z`, P.d], eng: [], engExact: art.eng ? [art.eng] : [], score: art.score ? [art.score] : [], res: 8 };
  if (P.pieceW < 18 || P.pieceH < 18) warnings.push(`The pieces are small (${f1(P.pieceW)} × ${f1(P.pieceH)} mm). Fewer rows and columns give stronger pieces.`);
  // the frame tray: front with the window, back plate under it
  const side = clamp(PW * 0.13, 20, 34), topB = clamp(PW * 0.15, 24, 40), botB = clamp(PW * 0.15, 24, 40);
  const W = f1(PW + 2 * side), H = f1(PH + topB + botB), cl = 0.3;
  const win = { x0: side - cl, y0: topB - cl, x1: side + PW + cl, y1: topB + PH + cl };
  const outer = rrD(0, 0, W, H, 6);
  const eng = [];
  const names = await textIn(ctx, o.names, o.font, { x0: W * 0.2, y0: topB * 0.22, x1: W * 0.8, y1: topB * 0.78 });
  eng.push(...names);
  const words = String(o.words || '').trim(), date = String(o.date || '').trim();
  const by0 = win.y1 + botB * 0.25, by1 = win.y1 + botB * 0.75;
  if (words && date) {
    eng.push(...await textIn(ctx, words, o.font2, { x0: side, y0: by0, x1: side + PW * 0.62, y1: by1 }));
    eng.push(...await textIn(ctx, date, o.font2, { x0: side + PW * 0.68, y0: by0 + (by1 - by0) * 0.15, x1: side + PW, y1: by1 - (by1 - by0) * 0.15 }));
  } else if (words || date) eng.push(...await textIn(ctx, words || date, o.font2, { x0: W * 0.2, y0: by0, x1: W * 0.8, y1: by1 }));
  const bxW = (ds, def) => { const b = ds.length ? bboxOf(ds) : null; return b ? b.w : def; };
  const topFree = (W - 2 * (side / 2 + 2.5) - bxW(names, 0)) / 2 - 6;
  const botFree = words && date ? 0 : (W - 2 * (side / 2 + 2.5) - W * 0.6) / 2 - 6;
  eng.push(...borderArt(o.border || 'hearts', W, H, win, { y: topB / 2, free: topFree }, { y: win.y1 + botB / 2, free: botFree }));
  const front = { name: 'tray-front', label: 'Frame tray, front', w: W, h: H, cut: [outer, `M${f1(win.x0)} ${f1(win.y0)}H${f1(win.x1)}V${f1(win.y1)}H${f1(win.x0)}Z`], eng, main: true };
  const back = { name: 'tray-back', label: 'Frame tray, back', w: W, h: H, cut: [outer], eng: [] };
  const parts = [front, back, puzzle];
  // the easel: an A-frame front and a back leg with a hook that goes through the slot near the top
  if (o.easel !== false) {
    const LA = clamp(H * 0.62, 80, 200), wA = clamp(W * 0.42, 60, 130), leg = 10, cx = wA / 2, s = o.slot || 3.2;
    const tongueH = 10, hook = 3, mortH = tongueH + hook + 0.6;
    const A = D([[cx - 8, 0], [cx + 8, 0], [wA, LA], [wA - leg * 1.15, LA], [cx, leg * 2.2], [leg * 1.15, LA], [0, LA]]);
    const bar = D(rect(wA * 0.2, LA * 0.58, wA * 0.8, LA * 0.58 + 9));
    const my = 14;
    const mort = `M${f2(cx - s / 2)} ${f2(my)}H${f2(cx + s / 2)}V${f2(my + mortH)}H${f2(cx - s / 2)}Z`;
    const easelA = { name: 'easel-front', label: 'Easel, A-frame', w: f1(wA), h: f1(LA), cutUnion: [A, bar, D(rect(cx - 7, my - 4, cx + 7, my + mortH + 4))], cut: [mort], eng: [] };
    const LB = f1(LA * 0.95), lw = 12, tl = t + 2.5;
    const Bpts = [[tl, 0], [tl + lw, 0], [tl + lw, LB], [tl, LB], [tl, tongueH], [tl - t - 0.2, tongueH], [tl - t - 0.2, tongueH + hook], [0, tongueH + hook], [0, 0]];
    const easelB = { name: 'easel-leg', label: 'Easel, back leg', w: f1(tl + lw), h: LB, cut: [D(Bpts)], eng: [] };
    parts.push(easelA, easelB);
  }
  if (!pic) notes.push('This is a sample drawing. Choose your photo on the Picture tab and it goes on the puzzle.');
  notes.push(`Puzzle ${f1(PW)} × ${f1(PH)} mm, ${rows} × ${cols} = ${rows * cols} pieces of about ${f1(P.pieceW)} × ${f1(P.pieceH)} mm.`,
    `The puzzle sits in the window of the tray: glue the front on the back, and the window is the same depth as the puzzle (${f1(t)} mm).`);
  const steps = [
    'Engrave first, then cut. Leave the puzzle sheet on the bed until all its cuts are done.',
    'Sand the backs lightly. Glue the tray front on the tray back, edges lined up.',
    'Lay the puzzle pieces into the tray window.',
    o.easel !== false ? 'Easel: push the hook of the back leg through the slot near the top of the A-frame, swing the leg back, and lean the tray on the easel.' : '',
  ].filter(Boolean);
  const view = { kind: 'flat', layout: [{ name: 'puzzle', x: side, y: topB }, { name: 'tray-front', x: 0, y: 0 }] };
  return { parts, notes, warnings, steps, view, sizeText: `Photo puzzle in a frame tray, <b>${f1(W)} × ${f1(H)} mm</b>, ${rows * cols} pieces` };
}

// ---------------- the standee ----------------
const SCENES = {
  house: (W, H) => {
    const out = [], gy = H * 0.9;
    out.push(D([[W * 0.42, gy], [W * 0.42, H * 0.55], [W * 0.58, H * 0.42], [W * 0.74, H * 0.55], [W * 0.74, gy]], rect(W * 0.55, H * 0.72, W * 0.61, gy - 0.01), rect(W * 0.46, H * 0.6, W * 0.51, H * 0.67), rect(W * 0.65, H * 0.6, W * 0.7, H * 0.67)));
    out.push(D(rect(W * 0.67, H * 0.43, W * 0.7, H * 0.52)));
    for (const [x, s] of [[0.2, 1], [0.86, 0.8]]) { out.push(D(circ(W * x, H * (0.62 - 0.08 * s), W * 0.07 * s, 28))); out.push(D(rect(W * x - 1.5, H * 0.66, W * x + 1.5, gy))); }
    out.push(D([[0, gy], [W, gy], [W, gy + 2], [0, gy + 2]]));
    return out;
  },
  trees: (W, H) => {
    const out = [], gy = H * 0.9;
    for (const [x, s] of [[0.14, 1], [0.3, 0.75], [0.72, 0.9], [0.88, 1.1]]) {
      const cx = W * x, tw = W * 0.08 * s, th = H * 0.32 * s;
      out.push(D([[cx, gy - th - 4], [cx + tw, gy - th * 0.4], [cx + tw * 0.4, gy - th * 0.4], [cx + tw * 1.25, gy - 4], [cx - tw * 1.25, gy - 4], [cx - tw * 0.4, gy - th * 0.4], [cx - tw, gy - th * 0.4]]));
      out.push(D(rect(cx - 1.5, gy - 5, cx + 1.5, gy)));
    }
    const hill = []; for (let i = 0; i <= 40; i++) hill.push([W * i / 40, gy - H * 0.05 * Math.sin(i / 40 * Math.PI * 2) - H * 0.03]); hill.push([W, gy + 2], [0, gy + 2]);
    out.push(D(hill));
    out.push(D(circ(W * 0.55, H * 0.32, W * 0.05, 28)));
    return out;
  },
  castle: (W, H) => {
    const out = [], gy = H * 0.9, pts = [];
    const tower = (x0, x1, top) => { const n = 3, w = (x1 - x0) / (2 * n - 1); pts.push([x0, top]); for (let i = 0; i < n; i++) { pts.push([x0 + 2 * i * w, top - 5], [x0 + (2 * i + 1) * w, top - 5]); if (i < n - 1) pts.push([x0 + (2 * i + 1) * w, top], [x0 + (2 * i + 2) * w, top]); } pts.push([x1, top]); };
    pts.push([W * 0.18, gy]);
    tower(W * 0.18, W * 0.3, H * 0.4); pts.push([W * 0.3, H * 0.55]);
    tower(W * 0.3, W * 0.7, H * 0.55); pts.push([W * 0.7, H * 0.4]);
    tower(W * 0.7, W * 0.82, H * 0.4); pts.push([W * 0.82, gy]);
    const door = []; for (let i = 0; i <= 16; i++) { const a = Math.PI + Math.PI * i / 16; door.push([W * 0.5 + W * 0.05 * Math.cos(a), H * 0.76 + W * 0.05 * Math.sin(a)]); } door.push([W * 0.55, gy - 0.01], [W * 0.45, gy - 0.01]);
    out.push(D(pts, door, rect(W * 0.22, H * 0.48, W * 0.26, H * 0.56), rect(W * 0.74, H * 0.48, W * 0.78, H * 0.56)));
    out.push(D([[W * 0.24, H * 0.4 - 5], [W * 0.24, H * 0.28], [W * 0.29, H * 0.31], [W * 0.245, H * 0.33], [W * 0.245, H * 0.4 - 5]]));
    out.push(D(rect(0, gy, W, gy + 2)));
    return out;
  },
};

async function standeeParts(o, ctx, pic) {
  const t = o.t, s = o.slot || 3.2, notes = [], warnings = [];
  const Hs = clamp(o.H || 150, 50, 300), off = 1.5;
  // the subject: a mask over the picture
  let src = pic, mask0;
  if (pic) mask0 = pic.mask || subjectMask(pic, o.tol || 40);
  else { src = samplePerson(240, 480); mask0 = src.mask; }
  const W0 = src.w, H0 = src.h, k0 = Math.max(W0, H0);
  let m = M.close(mask0, W0, H0, k0 * 0.006);
  m = M.fillHoles(M.removeSmall(m, W0, H0, k0 * k0 * 0.0004), W0, H0);
  const c = M.components(m, W0, H0);
  if (!c.n) return { message: 'No person or pet was found in the photo. Use a photo with a plain background, or tick "Remove the background" on the Picture tab.' };
  let big = 1; for (let i = 2; i <= c.n; i++) if (c.areas[i] > c.areas[big]) big = i;
  const keep = new Uint8Array(W0 * H0); let dropped = 0;
  for (let i = 0; i < keep.length; i++) { const L = c.labels[i]; if (L && c.areas[L] >= c.areas[big] * 0.08) keep[i] = 1; }
  for (let L = 1; L <= c.n; L++) if (L !== big && c.areas[L] < c.areas[big] * 0.08 && c.areas[L] > k0 * k0 * 0.001) dropped++;
  if (dropped) warnings.push(`${dropped} small part${dropped > 1 ? 's were' : ' was'} not joined to the person and ${dropped > 1 ? 'are' : 'is'} left out.`);
  const bb = M.maskBBox(keep, W0, H0);
  if (!bb) return { message: 'No person or pet was found in the photo.' };
  // into mm: the subject's height becomes Hs
  const sc = Hs / (bb.y1 - bb.y0), Ws = (bb.x1 - bb.x0) * sc;
  if (Ws > 380) return { message: 'This photo is very wide for that height. Make the standee shorter, or crop the photo.' };
  const r = clamp(Math.sqrt(1.6e6 / ((Ws + 10) * (Hs + 20))), 3, 10), pad = off + 2;
  const gw = Math.round((Ws + 2 * pad) * r), gh = Math.round((Hs + 2 * pad) * r);
  const cw = bb.x1 - bb.x0, ch = bb.y1 - bb.y0;
  const subG = M.crop(src.gray, W0, H0, bb).data, subM = M.crop(Float32Array.from(keep), W0, H0, bb).data;
  const iw = Math.round(Ws * r), ih = Math.round(Hs * r);
  const g1 = resample(subG, cw, ch, iw, ih), m1 = resample(subM, cw, ch, iw, ih);
  const gray = new Float32Array(gw * gh).fill(255), subj = new Uint8Array(gw * gh), p0 = Math.round(pad * r);
  for (let y = 0; y < ih; y++) for (let x = 0; x < iw; x++) { const i = (y + p0) * gw + x + p0; gray[i] = g1[y * iw + x]; subj[i] = m1[y * iw + x] >= 0.5 ? 1 : 0; }
  // bottom: the lowest row of the subject is the ground; the outline is cut flat there
  const sb = M.maskBBox(subj, gw, gh);
  if (!sb) return { message: 'The person or pet in the photo is too small. Use a bigger photo.' };
  const groundPx = sb.y1, groundMM = groundPx / r;
  let outline = M.dilate(subj, gw, gh, off * r);
  // join everything that stands on the ground with a strip along the bottom
  let fx0 = gw, fx1 = -1;
  for (let x = 0; x < gw; x++) for (let y = groundPx - Math.round(3 * r); y < groundPx; y++) if (subj[y * gw + x]) { fx0 = Math.min(fx0, x); fx1 = Math.max(fx1, x); break; }
  if (fx1 < fx0) { fx0 = sb.x0; fx1 = sb.x1; }
  M.drawRect(outline, gw, gh, fx0 - Math.round(off * r), groundPx - Math.round(5 * r), fx1 + Math.round(off * r), groundPx);
  for (let y = groundPx; y < gh; y++) outline.fill(0, y * gw, (y + 1) * gw);
  outline = M.fillHoles(outline, gw, gh);
  // the tab under the feet, in the middle of the ground strip
  const tabW = clamp((fx1 - fx0) / r * 0.5, 12, 30), tabL = t, tcx = (fx0 + fx1) / 2 / r;
  const outlineD = traceMask(outline, gw, gh, r, 0, 0, 2);
  const tab = D(rect(tcx - tabW / 2, groundMM - 1, tcx + tabW / 2, groundMM + tabL));
  // the photo engraved on the subject, a little in from the cut edge
  const region = M.erode(subj, gw, gh, 0.4 * r);
  for (let y = Math.max(0, groundPx - 1); y < gh; y++) region.fill(0, y * gw, (y + 1) * gw);
  const art = engrave(gray, gw, gh, r, 0, 0, o.style || 'halftone', o.cellMM || Math.max(0.8, Hs / 160), region);
  const ob = M.maskBBox(outline, gw, gh);
  const standee = { name: 'standee', label: 'Photo standee', w: f1(gw / r), h: f1(groundMM + tabL), cutUnion: [outlineD, tab], cut: [], eng: [], engExact: art.eng ? [art.eng] : [], score: art.score ? [art.score] : [], res: 10, main: true };
  // the round base with a slot for the tab and the name
  const Db = clamp(Math.max((ob.x1 - ob.x0) / r * 0.7, Hs * 0.45), 50, 140), bc = Db / 2;
  const sy = bc - Db * 0.12;
  const slotD = `M${f2(bc - tabW / 2 - 0.1)} ${f2(sy - s / 2)}H${f2(bc + tabW / 2 + 0.1)}V${f2(sy + s / 2)}H${f2(bc - tabW / 2 - 0.1)}Z`;
  const nameEng = await textIn(ctx, o.name, o.font, { x0: bc - Db * 0.3, y0: sy + Db * 0.1, x1: bc + Db * 0.3, y1: sy + Db * 0.34 });
  const ring = D(circ(bc, bc, bc - 3, 72), circ(bc, bc, bc - 3.7, 72));
  const base = { name: 'standee-base', label: 'Round base', w: f1(Db), h: f1(Db), cut: [circleD(bc, bc, bc), slotD], eng: [ring, ...nameEng] };
  const parts = [standee, base];
  // the backdrop
  if (o.scene && o.scene !== 'none' && SCENES[o.scene]) {
    const BW = clamp(Math.max(Ws * 1.8, 160), 120, 380), BH = clamp(Hs * 1.25, 100, 380), foot = 10;
    const arch = []; const n = 40, rx = BW / 2, ry = Math.min(BW * 0.3, BH * 0.35);
    for (let i = 0; i <= n; i++) { const a = Math.PI + Math.PI * i / n; arch.push([BW / 2 + rx * Math.cos(a), ry + ry * Math.sin(a)]); }
    const sl = (x) => [[x + s / 2, BH], [x + s / 2, BH - foot], [x - s / 2, BH - foot], [x - s / 2, BH]];
    const panel = [...arch, [BW, BH], ...sl(BW * 0.78), ...sl(BW * 0.22), [0, BH]];
    const scene = fitArt(SCENES[o.scene](100, 100), { x0: BW * 0.08, y0: ry * 0.6, x1: BW * 0.92, y1: BH - foot - 3 });
    parts.push({ name: 'backdrop', label: 'Backdrop panel', w: f1(BW), h: f1(BH), cut: [D(panel)], eng: scene });
    const FL = 60, FH = 2 * foot;
    for (const i of [1, 2]) parts.push({ name: `backdrop-foot-${i}`, label: `Backdrop foot ${i}`, w: FL, h: FH, cut: [D([[0, FH], [0, 4], [4, 0], [FL / 2 - s / 2, 0], [FL / 2 - s / 2, foot], [FL / 2 + s / 2, foot], [FL / 2 + s / 2, 0], [FL - 4, 0], [FL, 4], [FL, FH]])], eng: [] });
  }
  if (!pic) notes.push('This is a sample figure. Choose your photo on the Picture tab: the person or pet in it is cut out along its outline.');
  else notes.push('The person or pet is found by its edge colour. If the outline is wrong, tick "Remove the background" on the Picture tab, or use a photo on a plain background.');
  notes.push(`The cut runs ${off} mm outside the person, so thin parts stay strong. The tab under the feet fits the slot in the base.`);
  const steps = ['Engrave first, then cut.', 'Push the tab of the standee into the slot of the round base. A drop of glue keeps it firm.'];
  if (parts.some(p => p.name === 'backdrop')) steps.push('Backdrop: slide the two feet onto the slots at the bottom of the panel, and stand it behind the standee.');
  const bd = parts.find(p => p.name === 'backdrop');
  const view = bd ? { kind: 'flat', layout: [{ name: 'backdrop', x: 0, y: 0 }, { name: 'standee', x: f1(Math.max(0, Math.min(bd.w - standee.w, bd.w * ({ house: 0.27, trees: 0.5, castle: 0.7 }[o.scene] || 0.5) - standee.w / 2))), y: f1(bd.h - groundMM) }] } : { kind: 'flat' };
  return { parts, notes, warnings, steps, view, sizeText: `Photo standee <b>${f1(groundMM + tabL)} mm</b> tall on a ${f1(Db)} mm base` };
}

export async function photo2Parts(opts = {}, ctx = {}, pic = null) {
  const o = { kind: 'puzzle', t: 3, slot: 3.2, kerf: 0.1, ...opts };
  return o.kind === 'standee' ? standeeParts(o, ctx, pic) : puzzleParts(o, ctx, pic);
}
