// Christmas ornaments, door signs and gift cards: a money holder card, a two-layer photo frame ornament, an initial
// ornament (any letter, any script), "Baby's first Christmas" with a hanging charm, sports balls wearing a Santa hat,
// a layered "Welcome" door sign with Santa and friends, a door or shelf corner peeker, a "Santa's nice list" ticket,
// a carol ornament with a music staff, and letters wearing Santa hats. Every drawing here is our own, made in code.
// Units mm, y points down. One-piece shapes are drawn as masks and traced, so every piece holds together with
// joins of about 2 mm or more; cut-through decoration is opened up where its walls would be thinner than that.
import * as M from './mask.js';
import { traceField, ringsToPath } from './trace.js';
import { rasterizePaths, moveD, circleD, ellipseD, roundRectD, parsePath, transformCmds, cmdsToD, flatten } from './geom.js';
import { bboxOf } from './text.js';
import { fitArt } from './templates.js';
import { XMAS_MOTIFS } from './xmas.js';
import { MOTIFS } from './motifs.js';

export const XFLAT_KINDS = {
  moneycard: 'Money holder card (fir trees, snowflakes, a folded note)',
  frameorn: 'Photo frame ornament (2 layers)',
  initial: 'Initial ornament (a big letter, any script)',
  babyfirst: 'Baby\'s first Christmas (frame and a hanging charm)',
  sports: 'Sports ball wearing a Santa hat',
  doorhanger: 'Welcome door sign with Santa and friends (2 layers)',
  doorcorner: 'Door or shelf corner peeker (gnome, elf, penguin...)',
  niceticket: 'Santa\'s nice list ticket (engraved)',
  songorn: 'Carol ornament (music staff and a carol line)',
  hatletters: 'Letters wearing Santa hats (one piece per letter)',
};
// size: what the main number means, its default and limits; style and how: the two choices each kind offers;
// fields: which boxes the kind uses; the rest are its starting words
export const XFLAT_DEFAULTS = {
  moneycard: { size: 160, min: 120, max: 300, sizeLabel: 'Card width', styleLabel: 'Design', howLabel: 'Holds the note', style: 'trees', how: 'slots', fields: ['words', 'name', 'line'], words: 'Merry Christmas', name: 'For Saleem', line: 'Love, Grandma' },
  frameorn: { size: 14, min: 9, max: 40, sizeLabel: 'Border width', styleLabel: 'Frame', howLabel: 'Photo size', style: 'pine', how: 'p40x50', fields: ['name', 'year'], words: '', name: 'Our family', line: '', year: '2026' },
  initial: { size: 90, min: 60, max: 300, sizeLabel: 'Ornament width', styleLabel: 'Border', howLabel: 'Letter', style: 'snowflakes', how: 'cut', fields: ['letter', 'name'], words: '', name: 'Saleem', line: '', letter: '' },
  babyfirst: { size: 100, min: 75, max: 300, sizeLabel: 'Frame width', styleLabel: 'Charm', howLabel: 'Frame', style: 'teddy', how: 'circle', fields: ['words', 'name', 'year'], words: 'Baby\'s first Christmas', name: 'Saleem', line: '', year: '2026' },
  sports: { size: 85, min: 60, max: 280, sizeLabel: 'Ball width', styleLabel: 'Ball', howLabel: 'Name', style: 'soccer', how: 'band', fields: ['name', 'year'], words: '', name: 'Saleem', line: '', year: '2026' },
  doorhanger: { size: 300, min: 200, max: 390, sizeLabel: 'Sign width', styleLabel: 'Board', howLabel: 'Layers', style: 'plank', how: 'two', fields: ['words', 'line'], words: 'Welcome', name: '', line: 'Merry Christmas' },
  doorcorner: { size: 150, min: 100, max: 300, sizeLabel: 'Arm length', styleLabel: 'Peeker', howLabel: 'Where', style: 'gnome', how: 'left', fields: ['name'], words: '', name: 'Ho ho ho', line: '' },
  niceticket: { size: 160, min: 100, max: 300, sizeLabel: 'Ticket width', styleLabel: 'Ticket', howLabel: 'Hole', style: 'stub', how: 'flat', fields: ['words', 'name', 'year', 'line'], words: 'Santa\'s Nice List', name: 'Saleem', line: 'APPROVED', year: '2026' },
  songorn: { size: 90, min: 60, max: 300, sizeLabel: 'Ornament width', styleLabel: 'Shape', howLabel: 'Bells and stars', style: 'bauble', how: 'cut', fields: ['words', 'name'], words: 'Joy to the world', name: 'Saleem', line: '' },
  hatletters: { size: 90, min: 40, max: 300, sizeLabel: 'Letter height', styleLabel: 'Hats', howLabel: 'Letters', style: 'santa', how: 'stand', fields: ['name'], words: '', name: 'NOEL', line: '' },
};
export const XFLAT_STYLES = {
  moneycard: { trees: 'Fir trees and snowflakes', forest: 'Snowy forest and stars', gifts: 'Gifts and stars' },
  frameorn: { pine: 'Pine branches and a star', star: 'Big star', cottage: 'Cottage with a snowy roof' },
  initial: { snowflakes: 'Snowflakes', snowmen: 'Snowmen', gifts: 'Gift boxes', trees: 'Fir trees' },
  babyfirst: { teddy: 'Teddy bear', horse: 'Rocking horse', star: 'Sleepy star', moon: 'Moon with a nightcap' },
  sports: { soccer: 'Football (soccer)', basketball: 'Basketball', volleyball: 'Volleyball', tennis: 'Tennis ball', baseball: 'Baseball', golf: 'Golf ball', billiards: 'Billiard 8-ball' },
  doorhanger: { plank: 'Plank with a double border', banner: 'Ribbon banner', snowy: 'Snowy top and icicles' },
  doorcorner: { gnome: 'Gnome', elf: 'Elf', penguin: 'Penguin', santa: 'Santa', reindeer: 'Reindeer', snowman: 'Snowman' },
  niceticket: { stub: 'Ticket with a tear-off stub', plain: 'Ticket without a stub' },
  songorn: { bauble: 'Bauble', bell: 'Bell', round: 'Round with a beaded edge' },
  hatletters: { santa: 'Santa hats', elf: 'Elf hats', mixed: 'Santa and elf hats in turn' },
};
export const XFLAT_HOWS = {
  moneycard: { slots: 'Two slots: weave a folded note', strap: 'Raised strap: the note slides under (2 layers)' },
  frameorn: { p40x50: 'Photo 40 × 50 mm', p50x50: 'Photo 50 × 50 mm', p50x70: 'Photo 50 × 70 mm', round50: 'Round photo, 50 mm' },
  initial: { cut: 'Letter cut out (open background)', engrave: 'Letter engraved on a solid disc' },
  babyfirst: { circle: 'Round frame', bauble: 'Bauble frame with a cap' },
  sports: { band: 'Name on a band', engrave: 'Name engraved on the ball', none: 'No name' },
  doorhanger: { two: 'Two layers (raised word)', one: 'One layer (word engraved)' },
  doorcorner: { left: 'Door, top left corner', right: 'Door, top right corner', shelf: 'Shelf corner (stands in the corner)' },
  niceticket: { flat: 'No hole', hole: 'Hole for a ribbon' },
  songorn: { cut: 'Cut through', engrave: 'Engraved' },
  hatletters: { stand: 'Standing, each on a small base', hang: 'Hanging, a loop in each pompom', flat: 'Flat, to glue on a sign' },
};

// ---------------- small drawing helpers ----------------
const f2 = v => +v.toFixed(2);
const P = pts => 'M' + pts.map(([x, y]) => `${f2(x)} ${f2(y)}`).join('L') + 'Z';
const Prev = pts => P(pts.slice().reverse());
const R = (x0, y0, x1, y1) => P([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
const RR = (x0, y0, x1, y1, r) => roundRectD(x0, y0, x1, y1, r);
const C = (cx, cy, r) => circleD(cx, cy, r);
const E = (cx, cy, rx, ry) => ellipseD(cx, cy, rx, ry);
const TAU = 2 * Math.PI;
const arcPts = (cx, cy, rx, ry, a0, a1, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
const starPts = (n, ro, ri, cx, cy, a0 = -Math.PI / 2) => Array.from({ length: 2 * n }, (_, i) => { const a = a0 + Math.PI * i / n, r = i % 2 ? ri : ro; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
const ellPts = (cx, cy, rx, ry, rotA = 0, n = 40) => Array.from({ length: n }, (_, i) => { const a = TAU * i / n, x = rx * Math.cos(a), y = ry * Math.sin(a), c = Math.cos(rotA), s = Math.sin(rotA); return [cx + x * c - y * s, cy + x * s + y * c]; });
const xf = (ds, m) => ds.filter(Boolean).map(d => cmdsToD(transformCmds(parsePath(d), m), 2));
const rot = (ds, a, cx = 0, cy = 0) => { const c = Math.cos(a), s = Math.sin(a); return xf(ds, [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy]); };
const mirrorX = (ds, x) => xf(ds, [-1, 0, 0, 1, 2 * x, 0]);
const mirrorY = (ds, y) => xf(ds, [1, 0, 0, -1, 0, 2 * y]);
// art drawn in a 100 box: put its (bx, by) point at (x, y), scale k, turn a (radians) around that point
const place = (ds, bx, by, x, y, k, a = 0) => { const c = Math.cos(a) * k, s = Math.sin(a) * k; return xf(ds, [c, s, -s, c, x - c * bx + s * by, y - s * bx - c * by]); };
const placePt = ([px, py], bx, by, x, y, k, a = 0) => { const c = Math.cos(a) * k, s = Math.sin(a) * k; return [x + c * (px - bx) - s * (py - by), y + s * (px - bx) + c * (py - by)]; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lines = s => String(s ?? '').split(/\r?\n/).map(v => v.trim()).filter(Boolean);
// thick polyline: one quad per segment and a disc at every joint
function stroke(pts, w) {
  const out = [], h = w / 2;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L * h, ny = (x1 - x0) / L * h;
    out.push(P([[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]]));
  }
  for (const [x, y] of pts) out.push(C(x, y, h));
  return out;
}
// stroke an svg path (open or closed) with width w
const sl = (d, w) => flatten(parsePath(d), 0.25).flatMap(r => stroke(r, w));
// smooth curve through points (Catmull-Rom)
function spline(pts, n = 8) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(j => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3))); }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
const ring = (cx, cy, r, w) => C(cx, cy, r) + Prev(arcPts(cx, cy, r - w, r - w, 0, TAU, 48).slice(0, -1));
const ringE = (cx, cy, rx, ry, w) => E(cx, cy, rx, ry) + Prev(ellPts(cx, cy, rx - w, ry - w, 0, 48));
// outline of a closed shape as a band w wide (inside the shape)
const outlineOf = (d, w) => sl(d, w);
const art = key => { const m = XMAS_MOTIFS[key] || MOTIFS[key]; const d = m ? (typeof m.d === 'function' ? m.d() : m.d) : []; return d.filter(Boolean); };

// ---------------- mask canvas (pixels r per mm) ----------------
class Canvas {
  constructor(x0, y0, x1, y1, r) { this.r = r; this.ox = x0; this.oy = y0; this.W = Math.ceil((x1 - x0) * r); this.H = Math.ceil((y1 - y0) * r); }
  static fit(x0, y0, x1, y1, max = 14, px = 2.2e6) { return new Canvas(x0, y0, x1, y1, Math.max(4, Math.min(max, Math.sqrt(px / ((x1 - x0) * (y1 - y0)))))); }
  m(ds) { const z = new Uint8Array(this.W * this.H); if (!ds?.length) return z; return M.fieldToMask(rasterizePaths(ds.filter(Boolean), this.W, this.H, this.r, this.ox, this.oy, 2), 0.5); }
  or(...a) { return a.reduce((p, q) => M.or(p, q)); }
  and(a, b) { return M.and(a, b); }
  sub(a, b) { return M.andNot(a, b); }
  dil(a, mm) { return mm > 0 ? M.dilate(a, this.W, this.H, mm * this.r) : a; }
  ero(a, mm) { return mm > 0 ? M.erode(a, this.W, this.H, mm * this.r) : a; }
  open(a, mm) { return M.open(a, this.W, this.H, mm * this.r); }
  idx(x, y) { return clamp(Math.round((y - this.oy) * this.r), 0, this.H - 1) * this.W + clamp(Math.round((x - this.ox) * this.r), 0, this.W - 1); }
  // give every loose body (or one that only hangs on a neck under ~2.2 mm) a 2.3 mm bridge to the main piece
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
      for (const l of loose.sort((a, b) => ce.areas[b] - ce.areas[a]).slice(0, 80)) {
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
// cut-through holes in a solid region: holes are filled solid (no islands) and wood walls thinner than ~2 mm
// between them are opened up, so the piece stays strong
function lace(cv, wood, holes, keep) {
  const reg = wood, h = cv.and(M.fillHoles(holes, cv.W, cv.H, Infinity), reg);
  let w = cv.sub(reg, h);
  w = cv.or(cv.and(cv.open(w, 1.0), reg), cv.sub(reg, cv.dil(h, 1.2)));
  return cv.finish(w, keep);
}

// ---------------- text ----------------
async function txt(ctx, s, font) {
  if (!s || !String(s).trim() || !ctx?.text) return null;
  const t = await ctx.text(String(s).trim(), font);
  const d = (t?.d || []).filter(Boolean); if (!d.length) return null;
  const b = bboxOf(d); return b && b.w > 0 ? { d, b } : null;
}
const fitT = (t, x0, y0, x1, y1) => t ? fitArt(t.d, { x0, y0, x1, y1 }) : [];
// text bent along a circle. top: reads over the top, letters standing outwards; otherwise along the bottom.
// r = radius of the letters' feet, h = letter height; it never spans more than maxA radians.
function arcText(t, cx, cy, r, h, top = true, maxA = 2.2) {
  if (!t) return [];
  let k = h / t.b.h; const rm = top ? r + h / 2 : r - h / 2;
  if (t.b.w * k > rm * maxA) k = rm * maxA / t.b.w;
  const hh = t.b.h * k, xm = t.b.x0 + t.b.w / 2;
  const map = ([x, y]) => {
    const u = (x - xm) * k, v = (t.b.y1 - y) * k;
    if (top) { const a = -Math.PI / 2 + u / rm, rr = r + v; return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)]; }
    const a = Math.PI / 2 - u / rm, rr = r - v; return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)];
  };
  return t.d.map(d => flatten(parsePath(d), 0.08).map(rg => P(rg.map(map))).join('')).filter(Boolean);
}
// keep only the hanging point of a loop: a 5 mm disc with a 2 mm hole
const HOLE = 2;
function loop(cx, y, r = 5) { return { add: [C(cx, y, r)], hole: C(cx, y, HOLE), hang: [cx, y] }; }
// part record; pieces drawn anywhere are moved so their outline starts at 0,0 (dx, dy say how far)
function part(name, label, cut, eng = [], extra = {}) {
  const b = bboxOf(cut.filter(Boolean)) || { x0: 0, y0: 0, w: 1, h: 1 };
  const dx = -b.x0, dy = -b.y0;
  const p = { name, label, w: f2(b.w), h: f2(b.h), cut: moveD(cut.filter(Boolean), dx, dy), eng: moveD(eng.filter(Boolean), dx, dy), score: [], res: 14, ...extra };
  if (extra.hang) p.hang = [f2(extra.hang[0] + dx), f2(extra.hang[1] + dy)];
  p.ox = b.x0; p.oy = b.y0;
  return p;
}

// ================= our own drawings (100 box unless said) =================
// snowflake with V branches and a diamond tip
function flake(cx, cy, r, arm = 0.16, a0 = -Math.PI / 2) {
  const out = [P(arcPts(cx, cy, r * 0.24, r * 0.24, a0, a0 + TAU, 6).slice(0, -1))];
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
// a fir tree, apex (cx, top), standing on y = bottom, w wide: tiers with drooping tips and a trunk
function fir(cx, top, bottom, w, tiers = 4) {
  const h = bottom - top, trunkH = h * 0.1, body = h - trunkH, out = [], tw = w * 0.13;
  for (let i = 0; i < tiers; i++) {
    const t0 = top + body * (i === 0 ? 0 : (i - 0.45) / tiers), t1 = top + body * (i + 1) / tiers, hw = w / 2 * (0.38 + 0.62 * (i + 1) / tiers), sag = body / tiers * 0.2;
    const pts = [[cx, t0], [cx + hw * 0.5, t0 + (t1 - t0) * 0.55], [cx + hw, t1], [cx + hw * 0.55, t1 - sag * 0.55], [cx, t1 - sag], [cx - hw * 0.55, t1 - sag * 0.55], [cx - hw, t1], [cx - hw * 0.5, t0 + (t1 - t0) * 0.55]];
    out.push(P(pts));
  }
  out.push(R(cx - tw / 2, bottom - trunkH - body * 0.06, cx + tw / 2, bottom));
  return out;
}
// gift box with a bow (100 box)
const gift = () => [RR(12, 40, 88, 96, 3), RR(6, 28, 94, 42, 3), 'M50 30C42 12 22 8 20 20C19 28 36 30 50 30Z', 'M50 30C58 12 78 8 80 20C81 28 64 30 50 30Z'];
// a gift as cut-through holes: box and lid in halves either side of a wood ribbon, two bow loops; base on y = base
function giftHoles(cx, base, w) {
  const bh = w * 0.62, rb = Math.max(2.6, w * 0.1), gap = Math.max(2.3, w * 0.06), lw = w * 1.12, lh = w * 0.2, ly1 = base - bh - gap, ly0 = ly1 - lh;
  return [R(cx - w / 2, base - bh, cx - rb / 2, base), R(cx + rb / 2, base - bh, cx + w / 2, base), R(cx - lw / 2, ly0, cx - rb / 2, ly1), R(cx + rb / 2, ly0, cx + lw / 2, ly1),
    P(ellPts(cx - w * 0.2, ly0 - gap - w * 0.1, w * 0.2, w * 0.085, 0.45)), P(ellPts(cx + w * 0.2, ly0 - gap - w * 0.1, w * 0.2, w * 0.085, -0.45))];
}
const giftEng = () => [R(45, 42, 55, 96), R(45, 28.5, 55, 41.5)];
// snowman with a top hat and scarf (100 box, base on y = 98)
const snowmanWood = () => [C(50, 76, 22), C(50, 42, 16), RR(36, 22, 64, 28, 1.5), RR(41, 4, 59, 24, 2), ...stroke([[28, 66], [12, 52]], 4), ...stroke([[72, 66], [88, 52]], 4), ...stroke([[16, 56], [10, 58]], 3), ...stroke([[84, 56], [90, 58]], 3)];
const snowmanEng = () => [C(44, 39, 2.2), C(56, 39, 2.2), P([[50, 44], [62, 47], [50, 48.5]]), C(50, 70, 2.4), C(50, 80, 2.4), R(41, 19, 59, 22),
  ...sl('M36 53C44 57 56 57 64 53', 2.2), ...sl('M58 55L62 66', 2.6)];

// ---- peeking heads: face centre (50, 60), head radius about 22; return { wood, eng } ----
function santaHead(lw = 1.6) {
  const wood = [
    'M24 48C24 26 42 9 62 10C75 11 85 19 89 33L80 36C77 28 70 24 63 26C71 31 75 39 76 48Z', C(86, 38, 8.5),
    RR(20, 40, 80, 54, 7), E(50, 62, 20, 16),
    'M29 58C24 76 31 92 41 101C45 105 48 107 50 107C52 107 55 105 59 101C69 92 76 76 71 58C66 70 58 75 50 75C42 75 34 70 29 58Z',
  ];
  const eng = [
    ...sl('M23 47C36 44 64 44 77 47', lw), ...sl('M24 52C38 55 62 55 76 52', lw * 0.8),
    C(42.5, 59, 2.3), C(57.5, 59, 2.3), ring(50, 66.5, 4, lw * 0.8), ring(36, 66, 3.3, lw * 0.6), ring(64, 66, 3.3, lw * 0.6),
    ...sl('M49 70C44 76 36 75 33 69', lw), ...sl('M51 70C56 76 64 75 67 69', lw),
    ...sl('M45 82C48 85 52 85 55 82', lw * 0.9), ...sl('M38 79C40 89 44 96 50 101', lw * 0.7), ...sl('M62 79C60 89 56 96 50 101', lw * 0.7),
    ...sl('M40 36C46 30 54 26 64 26', lw * 0.7), ring(86, 38, 5.6, lw * 0.6),
  ];
  return { wood, eng };
}
function reindeerHead(lw = 1.6) {
  const ant = s => [...stroke([[50 + s * 10, 42], [50 + s * 18, 26], [50 + s * 22, 10]], 5), ...stroke([[50 + s * 18, 27], [50 + s * 31, 22]], 4.4), ...stroke([[50 + s * 21, 14], [50 + s * 29, 6]], 4), ...stroke([[50 + s * 15, 34], [50 + s * 8, 26]], 3.8)];
  const wood = [E(50, 60, 19, 21), E(50, 80, 15, 13), ...ant(-1), ...ant(1), P(ellPts(27, 50, 11, 5, -0.45)), P(ellPts(73, 50, 11, 5, 0.45)), C(50, 86, 7.5)];
  const eng = [C(50, 86, 6.4), C(42, 58, 3), C(58, 58, 3), ...sl('M44 96C48 99 52 99 56 96', lw), P(ellPts(27, 50, 6, 2.2, -0.45)), P(ellPts(73, 50, 6, 2.2, 0.45)),
    ring(37, 72, 3.2, lw * 0.7), ring(63, 72, 3.2, lw * 0.7)];
  return { wood, eng };
}
function penguinHead(lw = 1.6) {
  const wood = [C(50, 64, 25), 'M27 52C26 36 36 24 50 24C64 24 74 36 73 52Z', C(50, 20, 7), RR(24, 46, 76, 56, 5)];
  const mask = 'M50 60C44 52 32 54 32 66C32 80 42 88 50 88C58 88 68 80 68 66C68 54 56 52 50 60Z';
  const eng = [...sl(mask, lw), C(43, 65, 2.6), C(57, 65, 2.6), P([[44.5, 72], [55.5, 72], [50, 79]]), ...sl('M25 51C38 48 62 48 75 51', lw * 0.8),
    ...[30, 38, 46, 54, 62, 70].flatMap(x => sl(`M${x} 47L${x + 2} 55`, lw * 0.7)), ring(50, 20, 4, lw * 0.7)];
  return { wood, eng };
}
function snowmanHead(lw = 1.6) {
  const wood = [C(50, 62, 22), RR(28, 36, 72, 43, 2), RR(35, 8, 65, 40, 2.5), RR(30, 82, 70, 92, 4), ...stroke([[62, 86], [70, 104]], 8)];
  const eng = [C(42, 58, 2.6), C(58, 58, 2.6), P([[50, 63], [66, 67], [50, 69.5]]), ...[38, 44, 50, 56, 62].map((x, i) => C(x, 74 + Math.abs(i - 2) * -1.2 + 2, 1.5)),
    R(36, 30, 64, 35), ...sl('M34 87L66 87', lw * 0.7), ...sl('M64 92L68 102', lw * 0.7)];
  return { wood, eng };
}
function gnomeHead(lw = 1.6) {
  // tall floppy hat down to the nose, round nose, big beard
  const wood = ['M22 56C20 36 30 12 52 2C60 -1 66 4 64 10C74 22 80 40 78 56Z', C(50, 62, 9.5),
    'M24 56C22 76 30 96 50 108C70 96 78 76 76 56C70 66 60 70 50 70C40 70 30 66 24 56Z'];
  const eng = [...sl('M22 55C36 51 64 51 78 55', lw), ...sl('M52 3C56 12 60 26 61 40', lw * 0.7), C(50, 62, 7.8),
    ...sl('M36 74C40 86 44 96 50 104', lw * 0.7), ...sl('M64 74C60 86 56 96 50 104', lw * 0.7), ...sl('M50 76L50 98', lw * 0.6),
    ...sl('M38 70C42 74 46 74 50 71C54 74 58 74 62 70', lw * 0.8)];
  return { wood, eng };
}
function elfHead(lw = 1.6) {
  const wood = [E(50, 64, 19, 21), P([[30, 60], [14, 48], [32, 70]]), P([[70, 60], [86, 48], [68, 70]]),
    'M28 50C30 30 40 14 58 6C70 1 84 6 90 16L84 20C78 14 70 14 64 18C70 28 72 40 72 50Z', C(88, 22, 6),
    P([[26, 46], [32, 54], [38, 46], [44, 54], [50, 46], [56, 54], [62, 46], [68, 54], [74, 46], [74, 42], [26, 42]])];
  const eng = [C(43, 62, 2.6), C(57, 62, 2.6), ...sl('M42 73C46 78 54 78 58 73', lw), ring(36, 70, 3, lw * 0.6), ring(64, 70, 3, lw * 0.6), ...sl('M48 66C49 69 51 69 52 66', lw * 0.8),
    ...sl('M26 43L74 43', lw * 0.7), ring(88, 22, 3.6, lw * 0.7), P([[21, 51], [16, 49], [24, 57]]), P([[79, 51], [84, 49], [76, 57]])];
  return { wood, eng };
}
const HEADS = { santa: santaHead, reindeer: reindeerHead, penguin: penguinHead, snowman: snowmanHead, gnome: gnomeHead, elf: elfHead };
// a mitten (or flipper or hoof) gripping an edge: centre (x, y), size s mm, turned a
function mitten(kind, x, y, s, a = 0, lw = 0.7) {
  const k = s / 20;
  if (kind === 'penguin') return { wood: place([P(ellPts(10, 10, 6, 11, 0.2))], 10, 10, x, y, k, a), eng: [] };
  if (kind === 'reindeer') return { wood: place([RR(3, 2, 17, 19, 6)], 10, 10, x, y, k, a), eng: place(sl('M10 10L10 19', lw / k), 10, 10, x, y, k, a) };
  const wood = place([E(10, 10, 7, 8.5), P(ellPts(3.2, 8, 2.6, 4.2, -0.5))], 10, 10, x, y, k, a);
  const eng = place(sl('M3.6 15.2C7 17.4 13 17.4 16.4 15.2', lw / k), 10, 10, x, y, k, a);
  return { wood, eng };
}

// ---- Santa and elf hats for balls and letters: in a 100 x 100 box, brim along y 70..90 ----
function santaHat(lw = 1.6) {
  // the top folds over to the right and the tip hangs down to a pompom beside the brim
  const wood = ['M13 74C13 48 24 25 45 17C61 11 80 15 90 29C95 37 98 45 98 54L87 54C86 47 83 41 78 38C71 34 65 38 66 46C67 56 72 65 76 74Z', C(93, 59, 9.5), RR(4, 68, 96, 91, 11)];
  const eng = [...sl('M8 72C36 66 64 66 92 72', lw * 0.7), ...sl('M8 87C36 92 64 92 92 87', lw * 0.7), ...sl('M28 64C30 46 40 32 56 26', lw * 0.7), ...sl('M70 22C78 26 84 32 87 40', lw * 0.6), ring(93, 59, 6.4, lw * 0.6),
    ...[16, 29, 42, 55, 68, 81].map((x, i) => C(x + 2, 78 + (i % 2) * 2.5, lw * 0.9))];
  return { wood, eng, hole: [42, 36] };
}
function elfHat(lw = 1.6) {
  const wood = ['M16 74C20 50 34 26 54 14C66 7 80 6 90 14C94 18 92 24 88 26C80 20 70 20 64 26C72 40 80 56 84 74Z', C(90, 30, 7),
    P([[6, 70], [94, 70], [94, 80], [88, 90], [80, 80], [72, 90], [64, 80], [56, 90], [48, 80], [40, 90], [32, 80], [24, 90], [16, 80], [8, 90], [6, 80]])];
  const eng = [...sl('M8 72L92 72', lw * 0.7), ...sl('M34 56C42 40 52 30 64 26', lw * 0.7), ring(90, 30, 4.6, lw * 0.6), ...sl('M86 30L94 30', lw * 0.6)];
  return { wood, eng, hole: [44, 48] };
}

// ---- charms for Baby's first Christmas (100 box, hang point at (50, 4)) ----
function teddy(lw = 1.6) {
  const wood = [C(50, 30, 19), C(34, 15, 8), C(66, 15, 8), E(50, 68, 21, 24), E(27, 60, 7, 13), E(73, 60, 7, 13), E(36, 88, 11, 9), E(64, 88, 11, 9), C(50, 7, 5.5), R(47, 7, 53, 14)];
  const eng = [C(42, 27, 2.4), C(58, 27, 2.4), E(50, 36, 7, 5.4), E(50, 34, 2.8, 2), ...sl('M50 36L50 40M46 41C48 43 52 43 54 41', lw * 0.8), C(34, 15, 4.2), C(66, 15, 4.2),
    'M50 82C44 76 38 72 38 66C38 62 41 60 44 60C47 60 49 62 50 64C51 62 53 60 56 60C59 60 62 62 62 66C62 72 56 76 50 82Z', E(36, 90, 5, 4), E(64, 90, 5, 4)];
  return { wood, eng, hole: [50, 7] };
}
function rockingHorse(lw = 1.6) {
  const wood = [
    'M30 40C34 36 52 36 62 38C64 30 66 22 72 16C74 10 80 8 84 12L92 22C94 26 92 30 88 30L80 28C78 34 74 42 70 48C68 54 62 58 54 58L38 58C30 58 24 52 24 46C20 48 14 54 12 60C10 54 14 44 22 40Z',
    ...stroke([[36, 56], [27, 84]], 8.5), ...stroke([[48, 56], [45, 84]], 8.5), ...stroke([[57, 54], [62, 84]], 8.5), ...stroke([[66, 50], [77, 82]], 8.5),
    'M6 80C26 92 74 92 94 80L96 87C74 101 26 101 4 87Z', C(74, 7, 5.5), R(71, 7, 77, 14),
  ];
  const eng = [C(82, 18, 2), ...sl('M66 22C62 26 60 32 60 38M70 18C66 22 64 28 63 34', lw * 0.8), RR(38, 38, 52, 46, 2), ...sl('M45 46L45 56', lw * 0.7), ...sl('M10 87C30 96 70 96 90 87', lw * 0.7),
    ...sl('M84 26L88 26', lw * 0.7), C(18, 88, 2.4), C(82, 88, 2.4)];
  return { wood, eng, hole: [74, 7] };
}
function sleepyStar(lw = 1.6) {
  const wood = [P(starPts(5, 46, 24, 50, 56)), C(50, 6, 5.5), R(47, 6, 53, 14)];
  const eng = [...sl('M37 55C39 59 43 59 45 55', lw), ...sl('M55 55C57 59 61 59 63 55', lw), ...sl('M45 65C48 68 52 68 55 65', lw), ring(35, 63, 3, lw * 0.6), ring(65, 63, 3, lw * 0.6)];
  return { wood, eng, hole: [50, 6], round: 3.2 };
}
function moonCap(lw = 1.6) {
  // a crescent opening to the right, a nightcap on its upper horn with a pompom, a little star on the lower horn
  const wood = [C(46, 58, 38), 'M22 34C20 22 30 10 44 8C56 6 66 12 72 20L64 25C60 19 54 17 48 19C54 22 58 26 60 31Z', RR(18, 28, 60, 37, 4.5), C(74, 21, 6), P(starPts(5, 10, 4.5, 80, 86))];
  const sub = [C(64, 50, 31)];
  const eng = [...sl('M22 58C24 62 29 62 31 58', lw), ...sl('M24 74C28 77 33 76 35 72', lw * 0.8), ring(22, 67, 3, lw * 0.6), ...sl('M19 32L59 32', lw * 0.6), ring(74, 21, 3.6, lw * 0.6), ...sl('M30 26C36 18 46 14 56 15', lw * 0.6)];
  return { wood, eng, sub, hole: [74, 21] };
}
const CHARMS = { teddy, horse: rockingHorse, star: sleepyStar, moon: moonCap };

// ---- music: staff lines, a treble clef and notes; staff top at y0, line gap s ----
function trebleClef(x, y0, s, w) {
  const pts = [[1.15, 3.2], [0.95, 3.45], [0.66, 3.2], [0.72, 2.7], [1.18, 2.38], [1.7, 2.66], [1.8, 3.35], [1.25, 3.86], [0.5, 3.72], [0.12, 3.0], [0.38, 2.0], [1.1, 1.05], [1.5, 0.1], [1.45, -0.85], [1.2, -1.2], [0.92, -0.75], [0.9, 0.4], [1.1, 2.5], [1.3, 4.5], [1.22, 5.3], [0.85, 5.58], [0.5, 5.4]];
  const sp = spline(pts, 6).map(([u, v]) => [x + u * s, y0 + v * s]);
  return [...stroke(sp, w), C(x + 0.58 * s, y0 + 5.1 * s, 0.34 * s)];
}
function note(x, y, s, w, up = true) {
  const head = P(ellPts(x, y, 0.62 * s, 0.44 * s, -0.35, 20));
  const sx = up ? x + 0.56 * s : x - 0.56 * s;
  return [head, ...stroke([[sx, y], [sx, up ? y - 3.2 * s : y + 3.2 * s]], w)];
}
function notePair(x, y1, y2, s, w) {
  const dx = 2.2 * s, top = Math.min(y1, y2) - 3.1 * s;
  return [...note(x, y1, s, w), ...note(x + dx, y2, s, w), P([[x + 0.56 * s - w / 2, top], [x + dx + 0.56 * s + w / 2, top - 0.2 * s], [x + dx + 0.56 * s + w / 2, top + 0.45 * s], [x + 0.56 * s - w / 2, top + 0.65 * s]])];
}
const bellShape = () => ['M50 10C58 10 62 16 62 22C76 28 80 42 80 58C80 70 84 76 92 82L92 88L8 88L8 82C16 76 20 70 20 58C20 42 24 28 38 22C38 16 42 10 50 10Z', C(50, 92, 7)];

// ================= the builds =================
async function moneycard(o, ctx) {
  const W = o.size, H = W / 2, rc = W * 0.05, t = o.t, k = o.kerf, strap = o.how === 'strap';
  const cv = Canvas.fit(-2, -2, W + 2, H + 2, 12);
  const card = RR(0, 0, W, H, rc);
  // decoration cut through on both sides of the middle
  const holes = [], zone = W * 0.27;
  const side = (fn) => { holes.push(...fn(false)); holes.push(...mirrorX(fn(true), W / 2)); };
  if (o.style === 'trees') side(() => [...fir(zone * 0.42, H * 0.2, H * 0.86, zone * 0.52, 4), ...fir(zone * 0.82, H * 0.42, H * 0.86, zone * 0.34, 3),
    ...flake(zone * 0.83, H * 0.22, H * 0.085), ...flake(zone * 0.2, H * 0.2, H * 0.05)]);
  else if (o.style === 'forest') side(() => [...fir(zone * 0.24, H * 0.46, H * 0.88, zone * 0.3, 3), ...fir(zone * 0.55, H * 0.3, H * 0.88, zone * 0.4, 4), ...fir(zone * 0.84, H * 0.52, H * 0.88, zone * 0.26, 3),
    P(starPts(5, H * 0.07, H * 0.03, zone * 0.25, H * 0.2)), P(starPts(5, H * 0.045, H * 0.019, zone * 0.72, H * 0.14)), ...flake(zone * 0.5, H * 0.14, H * 0.04)]);
  else side(() => [...giftHoles(zone * 0.36, H * 0.86, zone * 0.54), ...giftHoles(zone * 0.84, H * 0.86, zone * 0.28),
    P(starPts(5, H * 0.08, H * 0.034, zone * 0.4, H * 0.24)), P(starPts(5, H * 0.045, H * 0.019, zone * 0.8, H * 0.38)), ...flake(zone * 0.78, H * 0.16, H * 0.045)]);
  let wood = cv.m([card]);
  const slotL = clamp(H * 0.42, 24, 40), slotW = 3.2 - k;
  const sx = [W * 0.31, W * 0.69];
  let slots = [];
  if (!strap) slots = sx.map(x => RR(x - slotW / 2, H / 2 - slotL / 2, x + slotW / 2, H / 2 + slotL / 2, slotW / 2));
  wood = lace(cv, wood, cv.m(holes), [W / 2, H / 2]);
  const eng = [...sl(RR(3.2, 3.2, W - 3.2, H - 3.2, rc * 0.7), 0.6)];
  const cx = W / 2, tw = W * 0.34;
  const tW = await txt(ctx, o.words, o.font2), tN = await txt(ctx, o.name, o.font), tL = await txt(ctx, o.line, o.font2);
  eng.push(...fitT(tW, cx - tw / 2, H * 0.09, cx + tw / 2, tL && !strap ? H * 0.22 : H * 0.27));
  const parts = [];
  if (!strap) {
    eng.push(...fitT(tN, cx - tw / 2, H * 0.68, cx + tw / 2, H * 0.87));
    if (tL) eng.push(...fitT(tL, cx - tw / 2, H * 0.25, cx + tw / 2, H * 0.32));
  } else {
    if (tL) eng.push(...fitT(tL, cx - tw / 2, H * 0.76, cx + tw / 2, H * 0.88));
  }
  // the slots are drawn exactly (not traced) so their width stays 3.2 mm less the kerf
  const p = part('card', 'Money card', [cv.trace(wood), ...slots], eng, { main: true, res: 12 });
  parts.push(p);
  if (strap) {
    const sw = W * 0.44, sh = clamp(H * 0.26, 14, 40), x0 = cx - sw / 2, y0 = H * 0.5 - sh / 2 + H * 0.02, pad = Math.min(12, sw * 0.14);
    const se = [...sl(RR(1.6, 1.6, sw - 1.6, sh - 1.6, sh * 0.2), 0.5), ...fitT(tN, pad + 1, sh * 0.2, sw - pad - 1, sh * 0.8)];
    const sp = part('strap', 'Raised strap (glued on the two pads)', [RR(0, 0, sw, sh, sh * 0.22)], se, { place: [x0, y0], res: 14 });
    parts.push(sp);
    for (const i of [1, 2]) parts.push(part(`pad-${i}`, `Pad ${i} (under the strap end)`, [RR(0, 0, pad, sh, 1.5)]));
    return { parts, notes: [`Glue a pad under each end of the strap, then the strap across the card: a folded note slides under it (the gap is ${t} mm).`],
      steps: ['Engrave, then cut.', 'Glue the two pads at the ends of the strap, then glue the strap in the middle of the card.', 'Fold the note lengthwise and slide it under the strap.'],
      sizeText: `Money card <b>${Math.round(W)} × ${Math.round(H)} mm</b> with a raised strap` };
  }
  const warn = slotL < 25 ? ['The slots are short: fold the note narrower than ' + Math.round(slotL - 2) + ' mm.'] : [];
  return { parts, warnings: warn, notes: [`Fold a banknote lengthwise in three (about ${Math.round(slotL - 4)} mm wide), push it in through one slot from the back, across the front and out through the other.`],
    steps: ['Engrave, then cut.', 'Fold the note in three lengthwise and weave it through the two slots.'], sizeText: `Money card <b>${Math.round(W)} × ${Math.round(H)} mm</b>` };
}

// engraved pine branch along a spine (points), needles fanning forward on both sides, shorter at the tip
function pineBranch(spine, L, w = 0.42, step = 1.15) {
  const pts = spline(spine, 10), out = [...stroke(pts, w * 1.4)];
  let acc = 0, total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], d = Math.hypot(x1 - x0, y1 - y0) || 1e-6;
    for (let s = (step - acc % step) % step; s < d; s += step) {
      const u = (acc + s) / total, x = x0 + (x1 - x0) * s / d, y = y0 + (y1 - y0) * s / d, tx = (x1 - x0) / d, ty = (y1 - y0) / d;
      const len = L * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, u * 1.6 + 0.15))) * (u > 0.92 ? 0.7 : 1);
      for (const sg of [-1, 1]) { const a = 0.75, nx = tx * Math.cos(a) - sg * ty * Math.sin(a), ny = ty * Math.cos(a) + sg * tx * Math.sin(a); out.push(...stroke([[x, y], [x + nx * len, y + ny * len]], w)); }
    }
    acc += d;
  }
  return out;
}
function pineCone(x, y, s, a = 0) {
  const out = [P(ellPts(x, y, s * 0.36, s * 0.6, a, 24))];
  return out;
}
const PHOTOS = { p40x50: [40, 50, false], p50x50: [50, 50, false], p50x70: [50, 70, false], round50: [50, 50, true] };
async function frameorn(o, ctx) {
  const [pw, ph, round] = PHOTOS[o.how] || PHOTOS.p40x50, m = o.size, lap = 3;
  const ww = pw - 2 * lap, wh = ph - 2 * lap; // window, centred on 0,0
  const bandH = clamp(m * 1.3, 13, 34);
  const win = round ? C(0, 0, ww / 2) : RR(-ww / 2, -wh / 2, ww / 2, wh / 2, 2.5);
  const bevel = round ? [ring(0, 0, ww / 2 + 2.4, 0.6)] : sl(RR(-ww / 2 - 2.4, -wh / 2 - 2.4, ww / 2 + 2.4, wh / 2 + 2.4, 4.5), 0.6);
  let outline = [], top = 0, bandBox, engMask = {}, engF = [...bevel];
  if (o.style === 'star') {
    const need = round ? ww / 2 + 2 : Math.hypot(ww / 2, wh / 2) * 0.9;
    const ri = need + m * 0.55, ro = ri * 2.0, cy = ri * 0.16;
    outline = [P(starPts(5, ro, ri, 0, cy))];
    top = cy - ro;
    const by = cy + ri * 0.62, bw = ri * 2.35, n = bandH * 0.42;
    const banner = P([[-bw / 2, by], [bw / 2, by], [bw / 2, by + bandH], [-bw / 2, by + bandH]]);
    const tails = [P([[-bw / 2 + 2, by + bandH * 0.35], [-bw / 2 - n * 2.2, by + bandH * 0.35], [-bw / 2 - n * 1.3, by + bandH * 0.85], [-bw / 2 - n * 2.2, by + bandH * 1.35], [-bw / 2 + 2, by + bandH * 1.35]])];
    tails.push(...mirrorX(tails, 0));
    outline.push(banner, ...tails);
    bandBox = { x0: -bw / 2 + 3, y0: by + 1.5, x1: bw / 2 - 3, y1: by + bandH - 1.5 };
    engF.push(...sl(banner, 0.6));
    engMask = { star: P(starPts(5, ro, ri, 0, cy)), banner, tails };
  } else if (o.style === 'cottage') {
    const hw = ww / 2 + m, wy0 = -wh / 2 - m * 0.8, wy1 = wh / 2 + m * 0.45 + bandH, ov = m * 0.55, roofH = (hw + ov) * 0.78;
    const roof = P([[-hw - ov, wy0 + 1], [0, wy0 - roofH], [hw + ov, wy0 + 1], [hw + ov, wy0 + m * 0.35], [-hw - ov, wy0 + m * 0.35]]);
    const chim = R(hw * 0.42, wy0 - roofH * 0.82, hw * 0.42 + m * 0.85, wy0 - roofH * 0.3);
    outline = [R(-hw, wy0, hw, wy1), roof, chim, RR(hw * 0.42 - 1.2, wy0 - roofH * 0.82 - m * 0.3, hw * 0.42 + m * 0.85 + 1.2, wy0 - roofH * 0.82 + 1, 1.5)];
    for (const s of [-1, 1]) { const ax = s * (hw + ov), ay = wy0 + 1, bx = 0, by = wy0 - roofH, L = Math.hypot(bx - ax, by - ay), n = Math.round(L / (m * 0.5)), nx = -(by - ay) / L * s, ny = (bx - ax) / L * s;
      for (let i = 1; i < n; i++) { const u = i / n; outline.push(C(ax + (bx - ax) * u - nx * m * 0.06 * -1, ay + (by - ay) * u - Math.abs(ny) * m * 0.06, m * (0.2 + 0.05 * (i % 2)))); } }
    top = wy0 - roofH;
    bandBox = { x0: -hw + 4, y0: wh / 2 + m * 0.45, x1: hw - 4, y1: wy1 - 3 };
    // snow along the eaves: a wavy line under the roof edges, an attic window, logs beside the photo
    const sn = [];
    for (const s of [-1, 1]) { const a = [s * (hw + ov - 3), wy0 - 1.5], b = [0, wy0 - roofH + 5.5]; const N = 9; const pts = [];
      for (let i = 0; i <= N * 16; i++) { const u = i / (N * 16), x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u + Math.abs(Math.sin(u * N * Math.PI)) * m * 0.22 + m * 0.3; pts.push([x, y]); }
      sn.push(...stroke(pts, 0.55)); }
    engF.push(...sn, ring(0, wy0 - roofH * 0.42, Math.min(m * 0.55, roofH * 0.18), 0.7), ...stroke([[0, wy0 - roofH * 0.42 - m * 0.5], [0, wy0 - roofH * 0.42 + m * 0.5]], 0.5), ...stroke([[-m * 0.5, wy0 - roofH * 0.42], [m * 0.5, wy0 - roofH * 0.42]], 0.5));
    engF.push(...sl(R(-hw + 2.2, wy0 + m * 0.35 + 1.5, hw - 2.2, wy1 - 2.2), 0.55));
    for (let y = wy0 + m * 0.35 + 6; y < wh / 2 + 3; y += Math.max(4, m * 0.36)) for (const s of [-1, 1]) engF.push(...stroke([[s * (ww / 2 + 4.5), y], [s * (hw - 4), y]], 0.45));
  } else {
    // pine: a rounded frame with engraved pine branches along the top, berries and a star on top
    const hw = ww / 2 + m, y0 = -wh / 2 - m, y1 = wh / 2 + m * 0.45 + bandH, rc = Math.min(m * 0.75, 10), sR = m * 1.2, sy = y0 - sR * 0.42;
    outline = [RR(-hw, y0, hw, y1, rc), P(starPts(5, sR, sR * 0.45, 0, sy))];
    top = sy - sR;
    bandBox = { x0: -hw + m * 0.5, y0: wh / 2 + m * 0.42, x1: hw - m * 0.5, y1: y1 - m * 0.4 };
    const c = m / 2, L = m * 0.3;
    for (const s of [-1, 1]) {
      const sp = [[s * m * 0.7, y0 + c], [s * (ww / 2 * 0.6), y0 + c + 0.4], [s * (hw - c - rc * 0.3), y0 + c + 0.8], [s * (hw - c), y0 + c + rc * 0.7], [s * (hw - c), wh * 0.32]];
      engF.push(...pineBranch(sp, L, 0.4, 1.5));
    }
    for (const [x, y] of [[-m * 0.5, y0 + c + m * 0.05], [m * 0.5, y0 + c + m * 0.05], [0, y0 + c + m * 0.28]]) engF.push(C(x, y, m * 0.14));
    engF.push(...sl(P(starPts(5, sR * 0.68, sR * 0.3, 0, sy)), 0.5));
  }
  const lp = loop(0, top - 2.5, 5);
  const bb = bboxOf([...outline, ...lp.add]);
  const cv = Canvas.fit(bb.x0 - 2, bb.y0 - 2, bb.x1 + 2, bb.y1 + 2, 12);
  const keep = [0, (bandBox.y0 + bandBox.y1) / 2];
  let solid = cv.m([...outline, ...lp.add, R(-2.5, top - 3, 2.5, top + 4)]);
  if (o.style === 'star') solid = cv.or(cv.open(solid, m * 0.22), cv.m([...lp.add, R(-2.5, top - 3, 2.5, top + 6)]));
  const back = cv.sub(cv.finish(solid, keep), cv.m([lp.hole]));
  const front = cv.sub(cv.finish(cv.sub(solid, cv.m([win])), keep), cv.m([lp.hole]));
  if (engMask.star) {
    const ecv = Canvas.fit(bb.x0 - 2, bb.y0 - 2, bb.x1 + 2, bb.y1 + 2, 12), st = ecv.open(ecv.m([engMask.star]), m * 0.22);
    let band = ecv.sub(ecv.ero(st, m * 0.38), ecv.ero(st, m * 0.38 + 0.6));
    band = ecv.sub(band, ecv.dil(ecv.m([engMask.banner, ...engMask.tails, win]), 2.2));
    const tl = ecv.sub(ecv.m(engMask.tails.flatMap(t => sl(t, 0.5))), ecv.dil(ecv.m([engMask.banner]), 0.2));
    engF.push(ecv.trace(ecv.or(band, tl)));
  }
  // name and year on the band
  const tN = await txt(ctx, o.name, o.font), tY = await txt(ctx, o.year, o.font2);
  const bx = bandBox, bh = bx.y1 - bx.y0;
  if (tN && tY) engF.push(...fitT(tN, bx.x0, bx.y0, bx.x1, bx.y0 + bh * 0.62), ...fitT(tY, bx.x0, bx.y0 + bh * 0.7, bx.x1, bx.y1));
  else if (tN || tY) engF.push(...fitT(tN || tY, bx.x0, bx.y0 + bh * 0.08, bx.x1, bx.y1 - bh * 0.08));
  const pb = part('back', 'Back plate (the photo is glued on it)', [cv.trace(back)], [], { main: true, hang: lp.hang, res: 12 });
  const pf = part('front', 'Front frame with the window', [cv.trace(front)], engF, { hang: lp.hang, res: 12 });
  pf.place = [f2(pf.ox - pb.ox), f2(pf.oy - pb.oy)];
  const sz = round ? `${pw} mm round` : `${pw} × ${ph} mm`;
  return { parts: [pb, pf], notes: [`Print or cut the photo to ${sz}: the window is ${round ? ww + ' mm across' : ww + ' × ' + wh + ' mm'}, so it overlaps the photo by ${lap} mm all round.`],
    steps: ['Engrave the front, then cut both layers.', `Glue the photo (${sz}) on the back plate, centred under the window.`, 'Glue the front frame on top, lining up the loops, and add a ribbon.'],
    sizeText: `Photo frame ornament <b>${Math.round(pb.w)} × ${Math.round(pb.h)} mm</b>, 2 layers` };
}

// border motif for the initial ornament, centred at (x, y), about s mm tall: { wood, eng, holes }
function borderMotif(kind, x, y, s, a) {
  const k = s / 100;
  if (kind === 'snowmen') return { wood: place(snowmanWood(), 50, 52, x, y, k), eng: place(snowmanEng(), 50, 52, x, y, k), holes: place(snowmanWood().slice(0, 4), 50, 52, x, y, k) };
  if (kind === 'gifts') return { wood: place(gift(), 50, 62, x, y, k * 0.8), eng: place([...giftEng(), R(12, 66, 88, 70)], 50, 62, x, y, k * 0.8), holes: giftHoles(x, y + s * 0.38, s * 0.62) };
  if (kind === 'trees') { const tr = fir(x, y - s * 0.5, y + s * 0.5, s * 0.72, 4); return { wood: tr, eng: [], holes: tr }; }
  const fl = chunkyFlake(x, y, s * 0.5, a, s * 0.5 >= 10); return { wood: fl, eng: [], holes: [P(starPts(6, s * 0.46, s * 0.2, x, y, a))] };
}
// a sturdy little snowflake: six arms with one V each, arm width about r/4.5 (at least 1.7 mm)
function chunkyFlake(cx, cy, r, a0 = -Math.PI / 2, vs = true) {
  const w = Math.max(2.1, r * 0.22), out = [C(cx, cy, w * (vs ? 1.05 : 1.3))];
  for (let k = 0; k < 6; k++) {
    const a = a0 + k * Math.PI / 3, ca = Math.cos(a), sa = Math.sin(a), pt = (t, o) => [cx + ca * t - sa * o, cy + sa * t + ca * o];
    out.push(...stroke([pt(0, 0), pt(r - w / 2, 0)], w));
    if (!vs) { out.push(C(...pt(r - w * 0.6, 0), w * 0.85)); continue; }
    for (const sg of [-1, 1]) { const b = a + sg * 0.85, [bx, by] = pt(r * 0.5, 0); out.push(...stroke([[bx, by], [bx + Math.cos(b) * r * 0.34, by + Math.sin(b) * r * 0.34]], Math.max(2.05, w * 0.85))); }
  }
  return out;
}
async function initial(o, ctx) {
  const D = o.size, Rr = D / 2, cx = Rr, cy = Rr + 8, rim = Math.max(3, D * 0.055), ri = Rr - rim, engrave = o.how === 'engrave';
  const letter = (Array.from(String(o.letter || '').trim())[0]) || (Array.from(String(o.name || '').trim())[0]) || 'A';
  const tL = await txt(ctx, letter.toLocaleUpperCase(), o.font2), tN = await txt(ctx, o.name, o.font);
  const cv = Canvas.fit(-2, -2, D + 2, D + 12, 14);
  const lp = loop(cx, cy - Rr - 2.5);
  const by0 = cy + ri * 0.4, by1 = by0 + Math.max(10, D * 0.16);
  // border motifs round the inside of the rim, upright, kept clear of the name band
  const ms = D * (o.style === 'snowflakes' ? 0.16 : 0.17), rr = ri - ms * (engrave ? 0.62 : o.style === 'gifts' ? 0.44 : 0.36), n = Math.max(8, Math.round(TAU * rr / (ms * (engrave ? 1.3 : 1.2))));
  const mot = { wood: [], eng: [], holes: [] };
  for (let j = 0; j < n; j++) {
    const a = -Math.PI / 2 + TAU * j / n, x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
    if (tN && y + ms * 0.55 > by0 - 1) continue;
    if (!tN && y > cy + ri * 0.55 && Math.abs(x - cx) < ri * 0.3) continue;
    const b = borderMotif(o.style, x, y, ms, a);
    mot.wood.push(...b.wood, ...stroke([[x, y], [cx + Math.cos(a) * (ri + 1), cy + Math.sin(a) * (ri + 1)]], 2.4)); mot.eng.push(...b.eng); mot.holes.push(...b.holes);
  }
  const bandD = P([[cx - ri - 1, by0], [cx + ri + 1, by0], [cx + ri + 1, by1], [cx - ri - 1, by1]]);
  const lb = { x0: cx - ri * 0.56, y0: cy - ri * 0.62, x1: cx + ri * 0.56, y1: tN ? by0 + (engrave ? -2 : 2) : cy + ri * 0.55 };
  const L = fitT(tL, lb.x0, lb.y0, lb.x1, lb.y1);
  const disc = C(cx, cy, Rr), eng = [];
  let wood;
  if (!engrave) {
    const inner = cv.m([C(cx, cy, ri)]);
    wood = cv.or(cv.sub(cv.m([disc, ...lp.add]), inner), cv.and(cv.m(mot.wood), inner), cv.dil(cv.m(L), 0.45), tN ? cv.and(cv.m([bandD]), cv.m([C(cx, cy, Rr - 0.5)])) : cv.m([]));
    eng.push(...mot.eng);
    if (tN) eng.push(...stroke([[cx - ri * 0.9, by0 + 1.8], [cx + ri * 0.9, by0 + 1.8]], 0.45), ...stroke([[cx - ri * 0.9, by1 - 1.8], [cx + ri * 0.9, by1 - 1.8]], 0.45));
  } else {
    wood = lace(cv, cv.m([disc]), cv.and(cv.m(mot.holes), cv.m([C(cx, cy, ri - 1.2)])), [cx, cy]);
    eng.push(...L, ring(cx, cy, Rr - 2.2, 0.6));
    if (tN) { const ecv = Canvas.fit(-2, -2, D + 2, D + 12, 10); eng.push(ecv.trace(ecv.and(ecv.m([...stroke([[cx - Rr, by0], [cx + Rr, by0]], 0.6), ...stroke([[cx - Rr, by1], [cx + Rr, by1]], 0.6)]), ecv.m([C(cx, cy, Rr - 2.2)])))); }
  }
  wood = cv.sub(cv.finish(cv.or(wood, cv.m(lp.add)), [cx, cy + Rr - rim / 2]), cv.m([lp.hole]));
  if (tN) eng.push(...fitT(tN, cx - ri * 0.72, by0 + (by1 - by0) * 0.17, cx + ri * 0.72, by1 - (by1 - by0) * 0.17));
  const p = part('initial', `Initial ornament: ${letter}${tN ? ' ' + o.name : ''}`, [cv.trace(wood)], eng, { main: true, hang: lp.hang, res: 14 });
  return { parts: [p], notes: ['Type any letter in the Letter box (any script); empty takes the first letter of the name.', ...(engrave ? [] : ['The letter is cut out: a bold font keeps it strong.'])], steps: ['Engrave, then cut.', 'Add a ribbon through the loop.'], sizeText: `Initial ornament <b>${Math.round(D)} mm</b>` };
}

async function babyfirst(o, ctx) {
  const D = o.size, Rr = D / 2, cx = Rr, cy = Rr + (o.how === 'bauble' ? 14 : 8), rw = D * 0.14, ri = Rr - rw;
  const cv = Canvas.fit(-3, -3, D + 3, cy + Rr + 3, 12);
  const add = [C(cx, cy, Rr)];
  let topY = cy - Rr;
  if (o.how === 'bauble') { const cw = D * 0.2; add.push(RR(cx - cw / 2, cy - Rr - D * 0.08, cx + cw / 2, cy - Rr + 4, 2)); topY = cy - Rr - D * 0.08; }
  const lp = loop(cx, topY - 3);
  add.push(...lp.add, R(cx - 2.5, topY - 3, cx + 2.5, topY + 2));
  // hook tab inside the top of the ring for the charm, and the name banner across the lower ring
  const tabR = Math.max(4.5, D * 0.045), tabY = cy - ri + tabR * 0.6;
  add.push(C(cx, tabY, tabR));
  const by0 = cy + ri * 0.54, by1 = by0 + Math.max(11, D * 0.15), bx = Math.sqrt(Rr * Rr - (by1 - cy) ** 2) + D * 0.045;
  const banner = P([[cx - bx, by0], [cx + bx, by0], [cx + bx - D * 0.05, (by0 + by1) / 2], [cx + bx, by1], [cx - bx, by1], [cx - bx + D * 0.05, (by0 + by1) / 2]]);
  let wood = cv.or(cv.sub(cv.m(add), cv.m([C(cx, cy, ri)])), cv.m([banner, C(cx, tabY, tabR)]));
  wood = cv.sub(cv.finish(wood, [cx, cy + Rr - rw / 2]), cv.m([lp.hole, C(cx, tabY, Math.min(HOLE, tabR - 2.2))]));
  const eng = [ring(cx, cy, Rr - 1.6, 0.5), ring(cx, cy, ri + 1.6, 0.5), ...sl(banner, 0.55)];
  const tW = await txt(ctx, o.words, o.font2), tN = await txt(ctx, o.name, o.font), tY = await txt(ctx, o.year, o.font2);
  const th = rw * 0.56;
  eng.push(...arcText(tW, cx, cy, ri + (rw - th) / 2, th, true, 2.3));
  if (tY) eng.push(...arcText(tY, cx, cy, ri + (rw - th) / 2 + th, th * 0.9, false, 1.2));
  for (const s of [-1, 1]) { const a = -Math.PI / 2 + s * (tW ? Math.min(1.25, (tW.b.w * th / tW.b.h) / (ri + rw / 2) / 2 + 0.2) : 0.6), rm = ri + rw / 2; eng.push(P(starPts(5, rw * 0.26, rw * 0.11, cx + Math.cos(a) * rm, cy + Math.sin(a) * rm))); }
  if (tN) eng.push(...fitT(tN, cx - bx + D * 0.09, by0 + 2, cx + bx - D * 0.09, by1 - 2));
  const parts = [part('frame', 'Frame', [cv.trace(wood)], eng, { main: true, hang: lp.hang, res: 12 })];
  // the charm: fills the opening between the hook tab and the banner, hanging 4 mm under the tab's hole
  const ch = (by0 - 3) - (tabY + 4 + 2), cw = ri * 1.25;
  const fig = CHARMS[o.style] || teddy, f0 = fig(1), fb = bboxOf(f0.wood);
  const k = Math.min(ch / (fb.y1 - f0.hole[1] + 5.5), cw / fb.w), f = fig(0.7 / k);
  const cv2 = Canvas.fit(fb.x0 - 4, fb.y0 - 4, fb.x1 + 4, fb.y1 + 4, Math.min(14, 1 / k * 12));
  let cw2 = cv2.sub(cv2.m(f.wood), cv2.m(f.sub || []));
  if (f.round) cw2 = cv2.or(cv2.open(cw2, f.round), cv2.m([C(...f.hole, 5.5), R(f.hole[0] - 3, f.hole[1], f.hole[0] + 3, f.hole[1] + 9)]));
  cw2 = cv2.sub(cv2.finish(cw2, [(fb.x0 + fb.x1) / 2, (fb.y0 + fb.y1) / 2]), cv2.m([C(...f.hole, HOLE / k)]));
  const pc = part('charm', `Hanging charm: ${XFLAT_STYLES.babyfirst[o.style] || ''}`, moveD([cv2.trace(cw2)], 0, 0, k), moveD(f.eng, 0, 0, k), { hang: [f.hole[0] * k, f.hole[1] * k], res: 16 });
  parts.push(pc);
  const pfr = parts[0];
  const lay = [{ name: 'frame', x: 0, y: 0 }, { name: 'charm', x: f2(cx - pfr.ox - pc.hang[0]), y: f2(tabY - pfr.oy + 4 - pc.hang[1]) }];
  return { parts, view: { layout: lay }, notes: ['Hang the charm from the little tab inside the ring with a jump ring or a short ribbon.'],
    steps: ['Engrave, then cut both pieces.', 'Link the charm to the tab with a jump ring or ribbon so it swings in the middle.', 'Add a ribbon through the top loop.'],
    sizeText: `Baby's first Christmas <b>${Math.round(pfr.w)} × ${Math.round(pfr.h)} mm</b> with a hanging charm` };
}

// ---- sports balls: engraved pattern in a unit disc (centre 0,0 radius 1), line width w (in units) ----
function ballPattern(kind, w) {
  const out = [];
  const arcL = (cx, cy, r, a0, a1) => stroke(arcPts(cx, cy, r, r, a0, a1, 40), w);
  if (kind === 'soccer') {
    const a = 0.3, pent = (x, y, s, a0) => P(starPts(5, s, s, x, y, a0).filter((_, i) => i % 2 === 0));
    out.push(pent(0, 0, a, -Math.PI / 2));
    for (let i = 0; i < 5; i++) {
      const t = -Math.PI / 2 + i * TAU / 5, vx = Math.cos(t) * a, vy = Math.sin(t) * a;
      out.push(...stroke([[vx, vy], [Math.cos(t) * 0.62, Math.sin(t) * 0.62]], w));
      out.push(pent(Math.cos(t) * 0.92, Math.sin(t) * 0.92, a * 0.95, t));
      const t2 = t + TAU / 10;
      out.push(...stroke([[Math.cos(t) * 0.62, Math.sin(t) * 0.62], [Math.cos(t2) * 0.7, Math.sin(t2) * 0.7], [Math.cos(t + TAU / 5) * 0.62, Math.sin(t + TAU / 5) * 0.62]], w));
      out.push(...stroke([[Math.cos(t2) * 0.7, Math.sin(t2) * 0.7], [Math.cos(t2) * 1.05, Math.sin(t2) * 1.05]], w));
    }
  } else if (kind === 'basketball') {
    out.push(...stroke([[0, -1.1], [0, 1.1]], w), ...stroke([[-1.1, 0], [1.1, 0]], w), ...arcL(-1.35, 0, 1.05, -0.9, 0.9), ...arcL(1.35, 0, 1.05, Math.PI - 0.9, Math.PI + 0.9));
  } else if (kind === 'volleyball') {
    for (let i = 0; i < 3; i++) { const t = -Math.PI / 2 + i * TAU / 3, c = [Math.cos(t), Math.sin(t)];
      for (const r of [1.0, 0.66]) out.push(...stroke(arcPts(c[0] * 1.0, c[1] * 1.0, r, r, t + Math.PI * 0.5, t + Math.PI * 1.0, 40), w)); }
  } else if (kind === 'tennis' || kind === 'baseball') {
    const seam = s => arcPts(s * 1.55, 0, 1.05, 1.05, s > 0 ? Math.PI - 0.95 : -0.95, s > 0 ? Math.PI + 0.95 : 0.95, 40);
    for (const s of [-1, 1]) {
      const pts = seam(s);
      out.push(...stroke(pts, w * (kind === 'tennis' ? 1.6 : 1)));
      if (kind === 'baseball') for (let i = 1; i < pts.length - 1; i += 2) { const [x, y] = pts[i], [x2, y2] = pts[i + 1], L = Math.hypot(x2 - x, y2 - y), tx = (x2 - x) / L, ty = (y2 - y) / L, nx = -ty, ny = tx;
        for (const sg of [-1, 1]) out.push(...stroke([[x + sg * nx * 0.05, y + sg * ny * 0.05], [x + sg * nx * 0.13 - tx * 0.05, y + sg * ny * 0.13 - ty * 0.05]], w * 0.8)); }
    }
  } else if (kind === 'golf') {
    const s = 0.17;
    for (let r = -8; r <= 8; r++) for (let q = -8; q <= 8; q++) { const x = (q + r * 0.5) * s, y = r * s * 0.866, d = Math.hypot(x, y); if (d < 0.97) { const rr = 0.055 * Math.sqrt(Math.max(0.2, 1 - d * d)); out.push(ring(x, y, rr + w * 0.4, w * 0.8)); } }
  } else if (kind === 'billiards') {
    // dark ball with a white circle (the 8 goes in it) and a shine
    out.push(C(0, 0, 1.2) + Prev(arcPts(0, -0.05, 0.42, 0.42, 0, TAU, 40).slice(0, -1)) + Prev(arcPts(-0.42, -0.52, 0.16, 0.09, 0, TAU, 20).slice(0, -1).map(([x, y]) => [x, y])));
  }
  return out;
}
async function sports(o, ctx) {
  const D = o.size, Rr = D / 2, cx = Rr + D * 0.08, cy = Rr + D * 0.36;
  const hatW = D * 0.76, hk = hatW / 100, ha = -0.2;
  // hat: the brim sits across the top of the ball, the hanging hole goes through the hat
  const hx = cx - D * 0.04, hy = cy - Rr * 0.74;
  const hat = santaHat(0.7 / hk), hatWood = place(hat.wood, 50, 79, hx, hy, hk, ha), hatEng = place(hat.eng, 50, 79, hx, hy, hk, ha);
  const [pcx, pcy] = placePt(hat.hole, 50, 79, hx, hy, hk, ha);
  const band = o.how === 'band' && String(o.name || '').trim();
  const by0 = cy + Rr * 0.18, by1 = by0 + Math.max(10, D * 0.17), bxw = Rr + D * 0.07;
  const bandD = P([[cx - bxw, by0], [cx + bxw, by0], [cx + bxw - D * 0.05, (by0 + by1) / 2], [cx + bxw, by1], [cx - bxw, by1], [cx - bxw + D * 0.05, (by0 + by1) / 2]]);
  const all = [C(cx, cy, Rr), ...hatWood, ...(band ? [bandD] : [])];
  const bb = bboxOf(all);
  const cv = Canvas.fit(bb.x0 - 3, bb.y0 - 3, bb.x1 + 3, bb.y1 + 3, 12);
  let wood = cv.m(all);
  const hole = C(pcx, pcy, HOLE);
  wood = cv.sub(cv.finish(wood, [cx, cy]), cv.m([hole]));
  // ball pattern: engraved, kept off the hat and band
  const ecv = Canvas.fit(bb.x0 - 3, bb.y0 - 3, bb.x1 + 3, bb.y1 + 3, 12);
  const lw = 0.75 / Rr;
  let pat = ecv.m(xf(ballPattern(o.style, lw), [Rr, 0, 0, Rr, cx, cy]));
  pat = ecv.or(ecv.and(pat, ecv.m([C(cx, cy, Rr - 1.2)])), ecv.m([ring(cx, cy, Rr - 1.2, 0.55)]));
  pat = ecv.sub(pat, ecv.dil(ecv.m([...hatWood, ...(band ? [bandD] : [])]), 1.0));
  const eng = [ecv.trace(pat), ...hatEng];
  const tN = await txt(ctx, o.name, o.font), tY = await txt(ctx, o.year, o.font2);
  if (band) eng.push(...sl(bandD, 0.55), ...fitT(tN, cx - Rr * 0.78, by0 + (by1 - by0) * 0.16, cx + Rr * 0.78, by1 - (by1 - by0) * 0.16));
  else if (o.how === 'engrave' && tN) {
    const y0 = cy + Rr * 0.2, y1 = cy + Rr * 0.48;
    const clear = Canvas.fit(bb.x0 - 3, bb.y0 - 3, bb.x1 + 3, bb.y1 + 3, 12);
    const tt = fitT(tN, cx - Rr * 0.62, y0, cx + Rr * 0.62, y1);
    // a white patch behind the name so it reads over the pattern
    eng[0] = ecv.trace(ecv.sub(pat, ecv.dil(ecv.m(tt), 1.6)));
    eng.push(...tt); void clear;
  }
  if (o.style === 'billiards') {
    const t8 = await txt(ctx, '8', 'alfa');
    if (t8) eng.push(...fitT(t8, cx - Rr * 0.22, cy - Rr * 0.3, cx + Rr * 0.22, cy + Rr * 0.2));
  }
  if (tY) {
    const brim = place([RR(6, 68, 94, 90, 10)], 50, 79, hx, hy, hk, ha);
    const yt = place(fitT(tY, 24, 72.5, 76, 85.5), 0, 0, 0, 0, 1);
    eng.push(...place(fitT(tY, 24, 72.5, 76, 85.5), 50, 79, hx, hy, hk, ha)); void brim; void yt;
  }
  const label = XFLAT_STYLES.sports[o.style] || 'Ball';
  const p = part('ball', `${label} with a Santa hat${tN ? ': ' + o.name : ''}`, [cv.trace(wood)], eng, { main: true, hang: [pcx, pcy], res: 12 });
  return { parts: [p], notes: ['Paint the hat red and white, or leave the wood plain: the hat, the ball lines and the band are engraved.'], steps: ['Engrave, then cut.', 'Thread a ribbon through the hole in the pompom.'], sizeText: `${label} ornament <b>${Math.round(p.w)} × ${Math.round(p.h)} mm</b>` };
}

async function doorhanger(o, ctx) {
  const W = o.size, bh = W * 0.36, two = o.how !== 'one';
  const fk = W * 0.29 / 100, top = W * 0.3, by0 = top, by1 = top + bh;
  const chars = ['santa', 'reindeer', 'penguin', 'snowman'], xs = [0.15, 0.383, 0.617, 0.85];
  const add = [], eng = [], heng = [];
  // the board
  let board;
  if (o.style === 'banner') {
    const n = W * 0.06;
    board = P([[0, by0], [W, by0], [W - n, (by0 + by1) / 2], [W, by1], [0, by1], [n, (by0 + by1) / 2]]);
    eng.push(...sl(P([[n * 0.5 + 4, by0 + 4], [W - n * 0.5 - 4, by0 + 4], [W - n - 1, (by0 + by1) / 2], [W - n * 0.5 - 4, by1 - 4], [n * 0.5 + 4, by1 - 4], [n + 1, (by0 + by1) / 2]]), 0.7));
    eng.push(...stroke([[W * 0.08, by0 + 4], [W * 0.08, by1 - 4]], 0.6), ...stroke([[W * 0.92, by0 + 4], [W * 0.92, by1 - 4]], 0.6));
  } else if (o.style === 'snowy') {
    board = RR(0, by0, W, by1 - W * 0.02, W * 0.03);
    for (let i = 0; i <= 14; i++) { const x = W * (0.02 + 0.96 * i / 14), L = W * (0.03 + 0.03 * ((i * 7) % 5) / 4); add.push(P([[x - W * 0.018, by1 - W * 0.03], [x + W * 0.018, by1 - W * 0.03], [x, by1 - W * 0.03 + L]])); }
    for (let i = 0; i <= 18; i++) { const x = W * i / 18; add.push(E(x, by0 + 1, W * 0.04, W * 0.022)); }
    eng.push(...sl(RR(4, by0 + W * 0.035, W - 4, by1 - W * 0.02 - 4, W * 0.02), 0.6));
  } else {
    board = RR(0, by0, W, by1, W * 0.035);
    eng.push(...sl(RR(4, by0 + 4, W - 4, by1 - 4, W * 0.025), 0.7), ...sl(RR(7, by0 + 7, W - 7, by1 - 7, W * 0.02), 0.45));
    for (const [x, y] of [[10.5, by0 + 10.5], [W - 10.5, by0 + 10.5], [10.5, by1 - 10.5], [W - 10.5, by1 - 10.5]]) eng.push(C(x, y, 1.4));
  }
  add.push(board);
  // the four friends peeking over the top, hands on the edge
  chars.forEach((c, i) => {
    const x = W * xs[i], f = HEADS[c](0.7 / fk), hy = by0 + W * 0.02;
    add.push(...place([...f.wood, R(36, 72, 64, 112)], 50, 100, x, hy, fk)); heng.push(...place(f.eng, 50, 100, x, hy, fk));
    for (const s of [-1, 1]) { const mt = mitten(c, x + s * W * 0.085, by0 + W * 0.008, W * 0.062, s * 0.25); add.push(...mt.wood); heng.push(...mt.eng); }
  });
  const holes = [C(W * 0.045, by0 + W * 0.065, 2.5), C(W * 0.955, by0 + W * 0.065, 2.5)];
  const bb = bboxOf(add);
  const cv = Canvas.fit(bb.x0 - 3, bb.y0 - 3, bb.x1 + 3, bb.y1 + 3, 8);
  let wood = cv.sub(cv.finish(cv.m(add), [W / 2, (by0 + by1) / 2]), cv.m(holes));
  // the faces stay on the wood (the hidden necks behind the board are cut away by the board)
  eng.push(cv.trace(cv.and(cv.m(heng), cv.ero(wood, 0.3))));
  // words
  const tW = await txt(ctx, o.words, o.font), tL = await txt(ctx, o.line, o.font2);
  const tx0 = W * 0.13, tx1 = W * 0.87, ty0 = by0 + bh * 0.13, ty1 = by0 + bh * (tL ? 0.66 : 0.84);
  const word = fitT(tW, tx0, ty0, tx1, ty1);
  if (tL) eng.push(...fitT(tL, W * 0.22, by0 + bh * 0.7, W * 0.78, by0 + bh * 0.86));
  const parts = [];
  const pb = part('board', two ? 'Back layer: board and friends' : 'Door sign', [cv.trace(wood)], two ? eng : [...eng, ...word], { main: true, res: 10 });
  parts.push(pb);
  if (two && word.length) {
    const wb = bboxOf(word), cv2 = Canvas.fit(wb.x0 - 6, wb.y0 - 6, wb.x1 + 6, wb.y1 + 6, 14);
    // a thin outline round the letters joins them into one piece; the letters are engraved on it
    const g = clamp(wb.h * 0.05, 1.8, 4);
    let wm = cv2.dil(cv2.m(word), g);
    wm = cv2.finish(wm, [wb.x0 + wb.w / 2, wb.y0 + wb.h / 2]);
    const pw = part('word', `Raised word: ${o.words}`, [cv2.trace(wm)], word, { res: 14 });
    pw.place = [f2(pw.ox - pb.ox), f2(pw.oy - pb.oy)];
    parts.push(pw);
  }
  return { parts, notes: [two ? 'Two layers: glue the cut-out word on the board (paint it white or red first for contrast).' : 'One layer: the word is engraved on the board.', 'Two holes at the top corners take a ribbon or twine.'],
    steps: ['Engrave, then cut.', ...(two ? ['Paint the word, then glue it in the middle of the board.'] : []), 'Paint Santa, the reindeer, the penguin and the snowman if you like.', 'Tie a ribbon through the two holes and hang it on the door.'],
    sizeText: `Welcome door sign <b>${Math.round(pb.w)} × ${Math.round(pb.h)} mm</b>${two ? ', 2 layers' : ''}` };
}

async function doorcorner(o, ctx) {
  const A = o.size, bw = Math.max(14, A * 0.13), shelf = o.how === 'shelf', fk = A * 0.5 / 100;
  const kind = HEADS[o.style] ? o.style : 'gnome', f = HEADS[kind](0.7 / fk);
  // drawn for the top left door corner (corner at 0,0): the figure hides behind the top beam and
  // peeks out under it, holding the side post. The shelf version sits on the shelf beam instead.
  const beams = [R(0, 0, A, bw), R(0, 0, bw, A)];
  const hb = bboxOf(f.wood), fx = bw + A * 0.21, fy = shelf ? A - bw - 36 * fk : bw - 5 + (60 - hb.y0) * fk, tilt = shelf ? 0 : -0.12;
  const wood = [...place([...f.wood, R(30, 40, 70, 70), ...(shelf ? [E(50, 98, 31, 20)] : [])], 50, 60, fx, fy, fk, tilt)], eng = [...place(f.eng, 50, 60, fx, fy, fk, tilt)];
  const hs = A * 0.13;
  const hands = shelf ? [[bw + hs * 0.1, fy + 8 * fk, -1.3], [fx + 30 * fk, A - bw - hs * 0.15, 0.3]] : [[bw + hs * 0.1, fy + 22 * fk, -1.3], [fx + 34 * fk, bw + hs * 0.1, 0.3]];
  for (const [x, y, a] of hands) { const m = mitten(kind, x, y, hs, a); wood.push(...m.wood); eng.push(...m.eng); }
  let all = shelf ? [...mirrorY(beams, A / 2), ...wood] : [...beams, ...wood], engr = eng;
  if (o.how === 'right') { all = mirrorX(all, A / 2); engr = mirrorX(engr, A / 2); }
  const cv = Canvas.fit(-2, -2, A + 2, A + 2, 10);
  let m = cv.and(cv.m(all), cv.m([R(0, 0, A, A)]));
  m = cv.finish(m, shelf ? [bw / 2, A - bw / 2] : o.how === 'right' ? [A - bw / 2, bw / 2] : [bw / 2, bw / 2]);
  // the figure's lines stay on the figure, not on the beams it hides behind
  const beamM = cv.m(shelf ? (o.how === 'right' ? mirrorX(mirrorY(beams, A / 2), A / 2) : mirrorY(beams, A / 2)) : (o.how === 'right' ? mirrorX(beams, A / 2) : beams));
  let em = cv.sub(cv.and(cv.m(engr), cv.ero(m, 0.3)), shelf ? cv.m([]) : beamM);
  const p = part('corner', `Corner peeker: ${XFLAT_STYLES.doorcorner[kind] || ''}`, [cv.trace(m)], [cv.trace(em)], { main: true, res: 12 });
  // the name along the long arm, and a thin line along both arms
  const tN = await txt(ctx, o.name, o.font);
  if (tN) {
    const right = o.how === 'right';
    const nx0 = right ? 4 : A * 0.56, nx1 = right ? A * 0.44 : A - 4;
    const nm = shelf ? fitT(tN, nx0, A - bw + 3, nx1, A - 3) : fitT(tN, nx0, 3, nx1, bw - 3);
    p.eng.push(...moveD(nm, -p.ox, -p.oy));
  }
  return { parts: [p], notes: ['The two straight edges meet at a right angle: they sit against the door frame (or the shelf and the side wall).', 'Fix it with removable mounting strips.'],
    steps: ['Engrave, then cut.', 'Paint the figure if you like.', 'Press it into the corner with removable mounting strips on the straight arms.'],
    sizeText: `Corner peeker <b>${Math.round(p.w)} × ${Math.round(p.h)} mm</b>` };
}

async function niceticket(o, ctx) {
  const W = o.size, H = W * 0.45, nr = H * 0.11, stub = o.style !== 'plain' ? W * 0.22 : 0;
  // ticket outline: concave notches at the corners, and half-round notches where the stub tears off
  const cv = Canvas.fit(-2, -2, W + 2, H + 2, 12);
  const notches = [C(0, 0, nr), C(W, 0, nr), C(0, H, nr), C(W, H, nr)];
  if (stub) notches.push(C(stub, 0, nr * 0.55), C(stub, H, nr * 0.55));
  const holes = o.how === 'hole' ? [C(stub ? stub * 0.5 : W * 0.06, H * 0.16 + nr * 0.4, 2.5)] : [];
  let wood = cv.sub(cv.m([R(0, 0, W, H)]), cv.m([...notches, ...holes]));
  wood = cv.finish(wood, [W / 2, H / 2]);
  const ecv = Canvas.fit(-2, -2, W + 2, H + 2, 12);
  const inset = 3.5, b0 = [...notches.map(d => d), R(inset, inset, W - inset, H - inset)];
  let em = ecv.sub(ecv.m([R(inset, inset, W - inset, H - inset)]), ecv.m([R(inset + 0.7, inset + 0.7, W - inset - 0.7, H - inset - 0.7)]));
  em = ecv.sub(em, ecv.dil(ecv.m(notches), inset - 0.3));
  for (const n of [[0, 0], [W, 0], [0, H], [W, H]]) em = ecv.or(em, ecv.and(ecv.m([ring(n[0], n[1], nr + inset + 0.35, 0.7)]), ecv.m([R(inset, inset, W - inset, H - inset)])));
  void b0;
  const eng = [ecv.trace(em)];
  // perforation dots along the stub line
  if (stub) for (let y = nr * 0.55 + 3; y < H - nr * 0.55 - 2; y += 2.6) eng.push(C(stub, y, 0.55));
  const tW = await txt(ctx, o.words, o.font2), tN = await txt(ctx, o.name, o.font), tY = await txt(ctx, o.year, o.font2), tS = await txt(ctx, o.line, 'alfa');
  const x0 = stub + W * 0.04, x1 = W - W * 0.05, cxm = (x0 + x1) / 2;
  eng.push(...fitT(tW, x0 + W * 0.04, H * 0.1, x1 - W * 0.04, H * 0.27));
  eng.push(...stroke([[x0 + W * 0.06, H * 0.31], [x1 - W * 0.06, H * 0.31]], 0.45));
  eng.push(...fitT(tN, x0 + W * 0.02, H * 0.36, x1 - H * 0.56, H * 0.63));
  // signature line, with Santa's reindeer flying over it
  const sgx0 = x0 + W * 0.02, sgx1 = x0 + (x1 - x0) * 0.55, sgy = H * 0.84;
  eng.push(...stroke([[sgx0, sgy], [sgx1, sgy]], 0.5));
  const tSig = await txt(ctx, 'Santa Claus', 'cinzel');
  eng.push(...fitT(tSig, sgx0, sgy + H * 0.025, sgx0 + (sgx1 - sgx0) * 0.5, sgy + H * 0.075));
  eng.push(...fitArt(art('sleigh'), { x0: sgx0 + (sgx1 - sgx0) * 0.35, y0: H * 0.66, x1: sgx1 + W * 0.04, y1: H * 0.8 }));
  // the stamp: a double ring with stars, the stamp word and the year, turned a little
  const sr = H * 0.25, scx = x1 - sr * 1.02, scy = H * 0.63, sa = -0.22;
  const st = [ring(scx, scy, sr, 0.9), ring(scx, scy, sr * 0.68, 0.5)];
  st.push(...arcText(tY, scx, scy, sr * 0.73, sr * 0.19, true, 1.3), ...rot([P(starPts(5, sr * 0.09, sr * 0.036, scx - sr * 0.84, scy)), P(starPts(5, sr * 0.09, sr * 0.036, scx + sr * 0.84, scy))], 0, 0, 0));
  if (tS) st.push(...fitT(tS, scx - sr * 0.56, scy - sr * 0.2, scx + sr * 0.56, scy + sr * 0.2));
  st.push(...arcText(await txt(ctx, 'NICE LIST', 'cinzel'), scx, scy, sr * 0.92, sr * 0.17, false, 1.5));
  eng.push(...rot(st, sa, scx, scy));
  // the stub: a star and the year, standing on its side
  if (stub) {
    eng.push(P(starPts(5, stub * 0.2, stub * 0.08, stub / 2, H * 0.28)));
    if (tY) eng.push(...rot(fitT(tY, stub / 2 - H * 0.24, stub / 2 - stub * 0.18, stub / 2 + H * 0.24, stub / 2 + stub * 0.18), -Math.PI / 2, stub / 2, stub / 2).map(d => moveD([d], 0, H * 0.62 - stub / 2)[0]));
  }
  const p = part('ticket', `Nice list ticket${tN ? ': ' + o.name : ''}`, [cv.trace(wood)], eng, { main: true, res: 16, ...(holes.length ? { hang: [stub ? stub * 0.5 : W * 0.06, H * 0.16 + nr * 0.4] } : {}) });
  return { parts: [p], notes: ['Everything is engraved: it works on thin plywood, MDF or thick card. Sign it on the line.'], steps: ['Engrave first, then cut the outline.', 'Sign on the line and give it with a gift.'], sizeText: `Nice list ticket <b>${Math.round(W)} × ${Math.round(H)} mm</b>` };
}

async function songorn(o, ctx) {
  const D = o.size, Rr = D / 2, cx = Rr + 2, cut = o.how !== 'engrave';
  let shape, cy, topY, inner;
  if (o.style === 'bell') {
    const k = D / 84, bx = cx - 50 * k, byT = 10;
    shape = moveD(bellShape(), bx, byT, k); cy = byT + 58 * k; topY = byT + 10 * k; inner = { x0: bx + 14 * k, x1: bx + 86 * k, y0: byT + 26 * k, y1: byT + 86 * k };
  } else {
    cy = Rr + (o.style === 'bauble' ? 12 : 8);
    shape = [C(cx, cy, Rr)];
    if (o.style === 'bauble') { const cw = D * 0.22; shape.push(RR(cx - cw / 2, cy - Rr - D * 0.07, cx + cw / 2, cy - Rr + 4, 2)); topY = cy - Rr - D * 0.07; }
    else { topY = cy - Rr; for (let j = 0; j < 36; j++) { const a = TAU * j / 36; shape.push(C(cx + Math.cos(a) * Rr, cy + Math.sin(a) * Rr, D * 0.028)); } topY -= D * 0.028; }
    inner = { x0: cx - Rr * 0.86, x1: cx + Rr * 0.86, y0: cy - Rr * 0.86, y1: cy + Rr * 0.86 };
  }
  const lp = loop(cx, topY - 2.5);
  const all = [...shape, ...lp.add, R(cx - 2.5, topY - 2.5, cx + 2.5, topY + 3)];
  const bb = bboxOf(all), cv = Canvas.fit(bb.x0 - 2, bb.y0 - 2, bb.x1 + 2, bb.y1 + 2, 12);
  // the staff: five lines across the middle, a clef and notes
  const sW = (inner.x1 - inner.x0) * (o.style === 'bell' ? 0.98 : 1.0), s = D * 0.026, st0 = cy - 2 * s - D * 0.02;
  const clip = o.style === 'bell' ? cv.m(moveD([bellShape()[0]], 0, 0, 1).map(() => '')) : null; void clip;
  const sx0 = cx - sW / 2, sx1 = cx + sW / 2, lw = Math.max(0.5, s * 0.16);
  const staff = [];
  for (let i = 0; i < 5; i++) staff.push(...stroke([[sx0, st0 + i * s], [sx1, st0 + i * s]], lw));
  staff.push(...trebleClef(sx0 + s * 1.6, st0, s, Math.max(0.55, s * 0.22)));
  const nx = sx0 + s * 5.2, nw = Math.max(0.5, s * 0.14);
  staff.push(...note(nx, st0 + 3 * s, s, nw), ...notePair(nx + s * 3.2, st0 + 2 * s, st0 + 1.5 * s, s, nw), ...note(nx + s * 8.6, st0 + 1 * s, s, nw), ...notePair(nx + s * 11.6, st0 + 2.5 * s, st0 + 3.5 * s, s, nw));
  staff.push(...stroke([[sx1 - s * 0.3, st0], [sx1 - s * 0.3, st0 + 4 * s]], lw * 1.6));
  // bells and stars above the staff
  const topH = st0 - s * 2.2 - (inner.y0), deco = [];
  const dy = inner.y0 + topH * 0.55, ds = Math.min(topH * 0.85, D * 0.2);
  if (ds > 6) {
    deco.push(...fitArt(bellShape(), { x0: cx - ds * 1.25, y0: dy - ds * 0.45, x1: cx - ds * 0.3, y1: dy + ds * 0.45 }), ...fitArt(bellShape(), { x0: cx + ds * 0.3, y0: dy - ds * 0.45, x1: cx + ds * 1.25, y1: dy + ds * 0.45 }));
    deco.push(P(starPts(5, ds * 0.42, ds * 0.18, cx, dy - ds * 0.12)), P(starPts(5, ds * 0.2, ds * 0.085, cx - ds * 1.8, dy + ds * 0.2)), P(starPts(5, ds * 0.2, ds * 0.085, cx + ds * 1.8, dy + ds * 0.2)));
  }
  const solid = cv.m(all);
  let wood = cut && deco.length ? lace(cv, solid, cv.m(deco), [cx, cy + 4]) : cv.finish(solid, [cx, cy]);
  wood = cv.sub(wood, cv.m([lp.hole]));
  const eng = [...staff, ...(cut ? [] : deco)];
  if (o.style === 'bauble') eng.push(...stroke([[cx - D * 0.11, cy - Rr + 1.2], [cx + D * 0.11, cy - Rr + 1.2]], 0.5));
  // the carol line under the staff, the name at the bottom
  const tW = await txt(ctx, o.words, o.font), tN = await txt(ctx, o.name, o.font2);
  const ly0 = st0 + 4 * s + s * 1.4, ly1 = ly0 + D * 0.17;
  const wspan = o.style === 'bell' ? (inner.x1 - inner.x0) * 0.95 : Rr * 1.55;
  eng.push(...fitT(tW, cx - wspan / 2, ly0, cx + wspan / 2, ly1));
  if (tN) eng.push(...fitT(tN, cx - wspan * 0.32, ly1 + D * 0.025, cx + wspan * 0.32, ly1 + D * 0.1));
  const p = part('song', `Carol ornament${tW ? ': ' + o.words : ''}`, [cv.trace(wood)], eng, { main: true, hang: lp.hang, res: 16 });
  return { parts: [p], notes: ['Type your own carol line (any language) in the Words box.'], steps: ['Engrave, then cut.', 'Add a ribbon through the loop.'], sizeText: `Carol ornament <b>${Math.round(p.w)} × ${Math.round(p.h)} mm</b>` };
}

async function hatletters(o, ctx) {
  const Hl = o.size, t = o.t, k = o.kerf, how = o.how;
  const chars = Array.from(String(o.name || '').replace(/\s+/g, '')).slice(0, 24);
  if (!chars.length) chars.push('N', 'O', 'E', 'L');
  const glyphs = [];
  for (const ch of chars) glyphs.push({ ch, t: await txt(ctx, ch, o.font) });
  const maxH = Math.max(...glyphs.map(g => g.t ? g.t.b.h : 1));
  const kk = Hl * 0.8 / maxH; // the tallest letter is 80 % of the height, the hat takes the rest
  const parts = [], lay = [];
  let lx = 0;
  for (const [i, g] of glyphs.entries()) {
    if (!g.t) continue;
    const L = moveD(g.t.d, -g.t.b.x0 * kk, -g.t.b.y0 * kk, kk), lb = bboxOf(L);
    const elf = o.style === 'elf' || (o.style === 'mixed' && i % 2 === 1);
    const hatW = clamp(lb.w * 0.9, Hl * 0.4, Hl * 0.75), hk = hatW / 100, ha = (i % 2 ? 0.18 : -0.18);
    const hat = (elf ? elfHat : santaHat)(0.6 / hk);
    const hx = lb.w / 2, hy = lb.y0 + hatW * 0.04;
    const hw = place(hat.wood, 50, 82, hx, hy, hk, ha), he = place(hat.eng, 50, 82, hx, hy, hk, ha);
    const [pcx, pcy] = placePt(hat.hole, 50, 82, hx, hy, hk, ha);
    const add = [...L, ...hw];
    const footH = Math.max(4, Hl * 0.05);
    if (how === 'stand') add.push(RR(-1, lb.y1 - footH * 0.4, lb.w + 1, lb.y1 + footH, 1.2), R(lb.w / 2 - Math.max(8, lb.w * 0.2) / 2 + k / 2, lb.y1 + footH - 0.5, lb.w / 2 + Math.max(8, lb.w * 0.2) / 2 - k / 2, lb.y1 + footH + t));
    const bb = bboxOf(add);
    const cv = Canvas.fit(bb.x0 - 3, bb.y0 - 3, bb.x1 + 3, bb.y1 + 3, 14);
    let wood = cv.or(cv.dil(cv.m(L), 0.2), cv.m(add));
    wood = cv.finish(wood, [lb.w / 2, lb.y1 - 1]);
    // the tab has square shoulders: cut it back to its exact width
    if (how === 'stand') {
      const tabW = Math.max(8, lb.w * 0.2) - k, ty = lb.y1 + footH;
      wood = cv.sub(wood, cv.m([R(bb.x0 - 5, ty, lb.w / 2 - tabW / 2, ty + t + 5), R(lb.w / 2 + tabW / 2, ty, bb.x1 + 5, ty + t + 5)]));
    }
    if (how === 'hang') wood = cv.sub(wood, cv.m([C(pcx, pcy, HOLE)]));
    const p = part(`letter-${i + 1}`, `Letter ${g.ch}`, [cv.trace(wood)], he, { res: 14, ...(how === 'hang' ? { hang: [pcx, pcy] } : {}), ...(i === 0 ? { main: true } : {}) });
    parts.push(p);
    lay.push({ name: p.name, x: f2(lx), y: f2(Hl * 1.15 - p.h) });
    lx += p.w + Hl * 0.06;
    if (how === 'stand') {
      const tabW = Math.max(8, lb.w * 0.2), bl = Math.max(lb.w + 10, 34), bd = Math.max(24, Hl * 0.32), sw = t + 0.2 - k, sL = tabW - k + 0.2;
      const base = [RR(0, 0, bl, bd, bd * 0.3) + Prev([[bl / 2 - sL / 2, bd / 2 - sw / 2], [bl / 2 + sL / 2, bd / 2 - sw / 2], [bl / 2 + sL / 2, bd / 2 + sw / 2], [bl / 2 - sL / 2, bd / 2 + sw / 2]])];
      parts.push(part(`base-${i + 1}`, `Base for ${g.ch}`, base, [ring(bl / 2, bd / 2, 0, 0)].filter(() => false), { res: 14 }));
    }
  }
  // the layout picture lines the letters up on one baseline
  const lay2 = lay.map(l => { const p = parts.find(q => q.name === l.name); const tab = how === 'stand' ? t : 0; return { ...l, y: f2(Hl * 1.2 - p.h + tab) }; });
  return { parts, view: { layout: lay2 }, notes: [`${parts.filter(p => p.name.startsWith('letter')).length} letters, each its own piece with a hat.`, ...(how === 'stand' ? ['Each letter has a tab that slots into its own little base.'] : [])],
    steps: ['Engrave the hat details, then cut.', ...(how === 'stand' ? ['Push each letter\'s tab into its base (a drop of glue holds it).'] : how === 'hang' ? ['Thread the letters on a ribbon through the pompoms.'] : ['Glue the letters on a board or a door sign.']), 'Paint the hats red and white if you like.'],
    sizeText: `${chars.length} letters, <b>${Math.round(Hl)} mm</b> tall with the hat` };
}

// ---------------- main entry ----------------
const BUILD = { moneycard, frameorn, initial, babyfirst, sports, doorhanger, doorcorner, niceticket, songorn, hatletters };
export async function xflatParts(opts = {}, ctx = {}) {
  const kind = XFLAT_KINDS[opts.kind] ? opts.kind : 'moneycard', def = XFLAT_DEFAULTS[kind];
  const o = { words: '', name: '', line: '', year: '', letter: '', font: 'lobster', font2: 'cinzel', t: 3, kerf: 0.1, ...opts, kind };
  o.size = clamp(+o.size || def.size, def.min, def.max);
  o.t = clamp(+o.t || 3, 1, 10); o.kerf = clamp(+o.kerf || 0, 0, 0.5);
  if (!XFLAT_STYLES[kind][o.style]) o.style = def.style;
  if (!XFLAT_HOWS[kind][o.how]) o.how = def.how;
  const res = await BUILD[kind](o, ctx);
  for (const p of res.parts) { p.cut = p.cut.filter(Boolean); p.eng = (p.eng || []).filter(Boolean); delete p.ox; delete p.oy; }
  if (!res.parts.some(p => p.main)) res.parts[0].main = true;
  res.notes ||= []; res.warnings ||= []; res.steps ||= [];
  res.title = XFLAT_KINDS[kind].split(' (')[0];
  return res;
}
export const XFLAT_GROUP = { xflat: 'Christmas ornaments, door signs and cards' };
