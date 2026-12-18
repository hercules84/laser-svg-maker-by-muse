// "I am ..." word cross: a tall cross for the wall with a heading word at the top beside the stem ("I am") and up
// to 8 lines down the stem, each a bold script word standing on a thin strip that carries a small reference line
// (engraved, or cut through as a stencil). The lines are joined to the stem so each one is one piece with the
// cross, or they are cut as separate raised pieces to glue on a plain cross. Words typed in Arabic or Sureth go on
// the left side of the stem. A cross taller than the bed is cut in parts that lock with a puzzle tab, and a splice
// plate glues across the back of each joint.
// Our own drawing, ideas only: nothing is traced from pictures.
// wordcrossParts() returns raw project parts for finishProject() in core/projects.js.
import { moveD } from './geom.js';
import { bboxOf, FONTS } from './text.js';
import { erode, dilate, and, andNot, not, edt, components, removeSmall, drawDisc } from './mask.js';
import { compose } from './xtrees.js';

export const WORDCROSS_LAYOUTS = { joined: 'Words joined to the cross (one piece)', raised: 'Plain cross, words as raised pieces to glue on' };
export const WORDCROSS_REFS = { engrave: 'Reference engraved on the strip', stencil: 'Reference cut through the strip', none: 'No reference line' };
export const WORDCROSS_ENDS = { square: 'Square ends', round: 'Round ends', pointed: 'Pointed ends' };
export const WORDCROSS_SIDES = { auto: 'Right side (left for Arabic or Sureth)', right: 'Right side of the stem', left: 'Left side of the stem' };
export const WORDCROSS_LINES = 'Strong | Philippians 4:13\nAble | Mark 10:27\nNever alone | Matthew 28:20\nChosen | 1 Thessalonians 1:4\nEnough | 2 Corinthians 12:9\nVictorious | Romans 8:37';

const TAU = Math.PI * 2;
const f = v => +v.toFixed(3);
const f1 = v => Math.round(v * 10) / 10;
const poly = pts => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
const rectD = (x0, y0, x1, y1) => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
const circPts = (cx, cy, r, n = 48) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(TAU * i / n), cy + r * Math.sin(TAU * i / n)]);
const disc = (cx, cy, r, n = 48) => poly(circPts(cx, cy, r, n));
function roundRectPts(x0, y0, x1, y1, r, n = 8) {
  r = Math.max(0.01, Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2));
  const c = [[x1 - r, y0 + r, -Math.PI / 2], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, Math.PI / 2], [x0 + r, y0 + r, Math.PI]], out = [];
  for (const [cx, cy, a0] of c) for (let i = 0; i <= n; i++) { const a = a0 + Math.PI / 2 * i / n; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return out;
}
// keep the part of a polygon between y = yA and y = yB
function clipBand(pts, yA, yB) {
  const cut = (P, keep, y) => {
    const out = [];
    for (let i = 0; i < P.length; i++) {
      const p = P[i], q = P[(i + 1) % P.length], kp = keep(p[1]), kq = keep(q[1]);
      if (kp) out.push(p);
      if (kp !== kq) { const t = (y - p[1]) / (q[1] - p[1]); out.push([p[0] + (q[0] - p[0]) * t, y]); }
    }
    return out;
  };
  return cut(cut(pts, v => v >= yA, yA), v => v <= yB, yB);
}

// a bar (stem or arm) with styled ends: along 'v' (vertical, x0..x1 wide, from y0 to y1) or 'h'
function barPts(dir, a0, a1, c, w, ends) {
  const hw = w / 2, pts = [], n = 16;
  // build it as if vertical: centre x = c, from y = a0 (top) to a1 (bottom)
  if (ends === 'round') {
    for (let i = 0; i <= n; i++) { const t = Math.PI + Math.PI * i / n; pts.push([c + hw * Math.cos(t), a0 + hw + hw * Math.sin(t)]); }
    for (let i = 0; i <= n; i++) { const t = Math.PI * i / n; pts.push([c + hw * Math.cos(t), a1 - hw + hw * Math.sin(t)]); }
  } else if (ends === 'pointed') {
    const s = hw * 0.95;
    pts.push([c - hw, a0 + s], [c, a0], [c + hw, a0 + s], [c + hw, a1 - s], [c, a1], [c - hw, a1 - s]);
  } else pts.push([c - hw, a0], [c + hw, a0], [c + hw, a1], [c - hw, a1]);
  return dir === 'v' ? pts : pts.map(([x, y]) => [y, x]);
}

// ---------------------------------------------------------------- joins
// Make a piece firm: wherever shaving 1 mm off every edge splits the wood (a loose bit, or one hanging on by a neck
// thinner than about 2 mm) add a bar 3.2 mm wide from the bit's thickest point to the nearest other wood.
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
// Arabic or Sureth with numbers in it ("فيلبي ٤:١٣"): the shaper sets the whole line right to left, which would turn
// the numbers round, so each number is set left to right on its own and the pieces are laid out from the right
async function shapeMixed(ctx, s, font, notes) {
  if (scriptOf(s) === 'Latn' || !/[0-9٠-٩۰-۹]/.test(s)) return shapeText(ctx, s, font, notes);
  const runs = s.match(/[0-9٠-٩۰-۹][0-9٠-٩۰-۹:.,\-–]*|[^0-9٠-٩۰-۹]+/g).map(r => r.trim()).filter(Boolean);
  const ds = []; let x = 0;
  for (const run of runs) {
    let piece = [], w = 0;
    if (/^[0-9٠-٩۰-۹]/.test(run)) {
      let cx = 0;
      for (const ch of run) {
        const r = await shapeText(ctx, ch, font === 'poppins' || !FONTS[font] || FONTS[font].script === 'Latn' ? fontFor(s, font) : font, notes); if (!r) continue;
        piece.push(...moveD(r.d, cx - r.b.x0, 0)); cx += r.b.w + 2.5;
      }
      w = Math.max(0, cx - 2.5);
    } else {
      const r = await shapeText(ctx, run, font, notes); if (!r) continue;
      piece = moveD(r.d, -r.b.x0, 0); w = r.b.w;
    }
    if (!piece.length) continue;
    x -= w; ds.push(...moveD(piece, x, 0)); x -= 12;
  }
  return ds.length ? { d: ds, b: bboxOf(ds) } : null;
}
// a word with its baseline at y = base, its tall letters capH high (or less, to fit maxW), starting at the stem
// side x0 and running away from the stem (s = 1 to the right, -1 to the left)
function placeWord(r, x0, s, base, capH, maxW) {
  const asc = Math.max(1, -r.b.y0), k = Math.min(capH / asc, maxW / r.b.w), w = r.b.w * k;
  const dx = s > 0 ? x0 - r.b.x0 * k : x0 - w - r.b.x0 * k;
  return { ds: moveD(r.d, dx, base, k), w, top: base + r.b.y0 * k, bottom: base + (r.b.y0 + r.b.h) * k };
}
// fit a line into a box, keeping its shape: against the stem side, centred up and down
function fitBox(r, x0, s, y0, y1, maxW) {
  const k = Math.min((y1 - y0) / r.b.h, maxW / r.b.w), w = r.b.w * k;
  const dx = s > 0 ? x0 - r.b.x0 * k : x0 - w - r.b.x0 * k;
  return { ds: moveD(r.d, dx, (y0 + y1) / 2 - (r.b.y0 + r.b.h / 2) * k, k), w, h: r.b.h * k };
}
// the thin slit round a word's tails where they cross its strip (so a g still looks like a g)
const slits = its => its.filter(it => it.slitDs?.length).map(it => ({ fn: (m, C) => {
  const w = C.raster(it.slitDs), ring = andNot(dilate(w, C.W, C.H, 0.9 * C.res), dilate(w, C.W, C.H, 0.2 * C.res));
  return andNot(m, and(ring, C.raster([rectD(-2000, it.slitBelow, 2000, it.slitBelow + 200)])));
} }));
const traced = (layers, opts) => { const c = compose(layers, opts); return c.d ? moveD([c.d], -c.dx, -c.dy)[0] : ''; };

export function parseWordLines(text) {
  return String(text ?? '').split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const i = l.indexOf('|');
    return i < 0 ? { word: l, ref: '' } : { word: l.slice(0, i).trim(), ref: l.slice(i + 1).trim() };
  }).filter(l => l.word || l.ref);
}

// ---------------------------------------------------------------- the cross
export async function wordcrossParts(o = {}, ctx = {}) {
  const notes = [], warnings = [], steps = [];
  const H = Math.max(400, Math.min(1000, +o.H || 600));
  const sw = Math.max(25, Math.min(80, +o.bar || 40)), a = sw / 2;
  const spanPct = Math.max(40, Math.min(80, +o.span || 55));
  const MAXP = 385;
  let S = Math.max(sw * 3, spanPct / 100 * H);
  if (S > 380) { S = 380; notes.push('The arms are kept to 380 mm across so the top part fits the 400 mm bed.'); }
  const layout = WORDCROSS_LAYOUTS[o.layout] ? o.layout : 'joined';
  const refHow = WORDCROSS_REFS[o.ref] ? o.ref : 'engrave';
  const ends = WORDCROSS_ENDS[o.ends] ? o.ends : 'square';
  const font = o.font || 'lobster', refFont = o.refFont || 'poppins';
  const heading = String(o.heading ?? 'I am').trim();
  let lines = parseWordLines(o.lines ?? WORDCROSS_LINES);
  if (lines.length > 8) { warnings.push(`Only the first 8 lines fit down the stem: ${lines.length - 8} more left out.`); lines = lines.slice(0, 8); }
  if (!lines.length && !heading) warnings.push('Type a heading or some lines, like "Strong | Philippians 4:13".');
  const rtl = s => scriptOf(s) !== 'Latn';
  const nRtl = [heading, ...lines.map(l => l.word)].filter(s => s && rtl(s)).length, nAll = [heading, ...lines.map(l => l.word)].filter(Boolean).length;
  const side = o.side === 'left' ? -1 : o.side === 'right' ? 1 : (nAll && nRtl * 2 >= nAll && nRtl ? -1 : 1);
  const raised = layout === 'raised';

  // ---- the cross: stem and arm, the arm's middle a quarter of the way down
  const ya = Math.max(H * 0.25, a + 60), armLen = S / 2 - a;
  const stemPts = barPts('v', 0, H, 0, sw, ends), armPts = barPts('h', -S / 2, S / 2, ya, sw, ends);
  const holeY = ends === 'pointed' ? Math.max(sw * 0.75, 10) : Math.max(8, Math.min(a, 14)), holeR = 2.6;
  const hang = o.hang !== false;

  // ---- the heading, standing on the arm beside the top of the stem
  const OV = 1.2, gapIn = 2.5, maxW = armLen - gapIn - 4;
  const xr = (s, inner, outer) => s > 0 ? [inner, outer] : [-outer, -inner];
  const plateD = ([x0, x1], y0, y1, r) => poly(roundRectPts(x0, y0, x1, y1, r));
  const items = []; // { kind, ds (cut, joined to the cross), eng, plate, y0, y1, label, glue }
  if (heading) {
    const r = await shapeText(ctx, heading, font, notes);
    if (r) {
      const base = ya - a + OV, capH = Math.min(H * 0.11, 64, ya - a - 12);
      const w = placeWord(r, side * (a + gapIn - (raised ? 0 : 1)), side, base, capH, maxW);
      const tab = raised ? Math.min(sw * 0.7, sw - 4) : 0;
      const plate = raised ? [plateD(xr(side, a - tab, a + gapIn + w.w + 2), base - OV, base - OV + Math.min(6, sw * 0.4), 1.5)] : [];
      items.push({ kind: 'heading', ds: w.ds, plate, eng: [], stencil: [], y0: w.top - 2, y1: Math.max(w.bottom, base) + 2, label: `Heading: ${heading}`, glue: raised ? [plateD(xr(side, a - tab, a), base - OV, base - OV + Math.min(6, sw * 0.4), 0.5)] : [] });
    }
  }

  // ---- the lines down the stem
  const yL0 = ya + a + Math.max(12, H * 0.03), yL1 = H - Math.max(sw * 0.9, H * 0.06);
  const n = lines.length;
  const pitch = n ? Math.min((yL1 - yL0) / n, Math.max(55, armLen * 0.55), 120) : 0;
  // first the words, so every strip can have the same depth (room for the deepest tail of a g or y)
  const capH = pitch * 0.46, placed = [];
  for (const [i, ln] of lines.entries()) {
    const top = yL0 + i * pitch, base = top + capH + 2, x0 = side * (a + gapIn);
    const w = ln.word ? await shapeText(ctx, ln.word, font, notes) : null;
    placed.push({ ln, base, x0, wp: w ? placeWord(w, x0, side, base, capH, maxW) : { ds: [], w: 0, top: base - capH, bottom: base } });
  }
  const desc = Math.max(0, ...placed.map(p => p.wp.bottom - p.base));
  const tails = desc > 1.5 && refHow !== 'none';
  const sten = refHow === 'stencil', refH = Math.max(sten ? 5 : 4.5, Math.min(9, pitch * 0.1)), edge = sten ? 2.4 : 1.2;
  for (const [i, { ln, base, x0, wp }] of placed.entries()) {
    const hasRef = refHow !== 'none' && ln.ref;
    const pt = base - OV;
    // the reference goes under the word's tails; a thin slit shows the tails' shape where they cross the strip
    const ry0 = tails ? base + desc + 0.9 + (sten ? 2.4 : 1.0) : pt + Math.max(OV + (sten ? 1.4 : 0.6), edge);
    const pb = refHow === 'none' ? pt + Math.max(4.5, Math.min(8, pitch * 0.08)) : ry0 + refH + edge;
    let ref = null; const eng = [], stencil = [];
    if (hasRef) {
      const rr = await shapeMixed(ctx, ln.ref, refFont, notes);
      if (rr) { ref = fitBox(rr, x0, side, ry0, ry0 + refH, maxW); (sten ? stencil : eng).push(...ref.ds); }
    }
    const len = Math.max(wp.w, ref ? ref.w : 0, 12) + 3;
    const tab = raised ? Math.min(sw * 0.7, sw - 4) : 1.5;
    const plate = [plateD(xr(side, a - tab, a + gapIn + len), pt, pb, Math.min(3, (pb - pt) / 3))];
    items.push({ kind: 'line', ds: wp.ds, plate, eng, stencil, slitBelow: tails ? base + 1.5 : null, slitDs: tails ? wp.ds.filter(d => (bboxOf([d])?.y1 ?? 0) > base + Math.max(2, desc * 0.5)) : [],
      y0: Math.min(wp.top, pt) - 2, y1: Math.max(pb, wp.bottom) + 2, label: `Line ${i + 1}: ${ln.word}${ln.ref ? ' (' + ln.ref + ')' : ''}`,
      glue: raised ? [plateD(xr(side, a - tab, a), pt, pb, 0.5)] : [] });
  }
  // the lines must stay on the stem
  const lastLine = items.filter(i => i.kind === 'line').pop();
  if (lastLine && lastLine.y1 > H - 4) warnings.push('The lines run past the bottom of the cross: make it taller or use fewer lines.');

  // ---- where to cut a tall cross: across the stem only, between lines, with a puzzle tab
  const hr = Math.max(4.5, Math.min(sw * 0.22, a - 6)), nw = hr * 1.1, nh = hr * 0.5, kh = nh + hr * 1.6;
  const knob = c => [rectD(-nw / 2, c - nh - hr * 0.6, nw / 2, c + 0.8), disc(0, c - nh - hr * 0.6, hr, 40)];
  const cuts = [];
  if (H > MAXP) {
    const busy = items.map(i => [i.y0 - 1, i.y1 + 1]);
    const ok = y => y >= ya + a + kh + 6 && y <= H - 40 && !busy.some(([u, v]) => y > u - 0 && y < v);
    let t0 = 0;
    while (H - t0 > MAXP) {
      let c = -1;
      for (let y = t0 + MAXP; y >= t0 + 60; y -= 0.5) if (ok(y)) { c = y; break; }
      if (c < 0) { c = t0 + MAXP; warnings.push('A joint had to cross a line of words: use fewer lines or a different height.'); }
      cuts.push(c); t0 = c - kh;
    }
  }
  const bands = [0, ...cuts, H].slice(0, -1).map((y, i) => [i ? y - kh : 0, [...cuts, H][i]]);

  // ---- pieces
  const parts = [], lay = [];
  const part = (name, label, d, eng = [], extra = {}) => {
    const b = bboxOf([d]);
    const p = { name, label, w: f(b.x1 - b.x0), h: f(b.y1 - b.y0), cut: moveD([d], -b.x0, -b.y0), eng: eng.length ? moveD(eng, -b.x0, -b.y0) : [], score: extra.score?.length ? moveD(extra.score, -b.x0, -b.y0) : [], res: 12 };
    if (extra.main) p.main = true;
    if (extra.hang) p.hang = [f(extra.hang[0] - b.x0), f(extra.hang[1] - b.y0)];
    parts.push(p); lay.push({ name, x: b.x0, y: b.y0 });
    return p;
  };
  const multi = cuts.length > 0;
  for (let i = 0; i < bands.length; i++) {
    const [yA0, yB] = bands[i], yTop = i ? cuts[i - 1] : 0, yA = Math.max(0, yA0 - 2);
    const shapes = [clipBand(stemPts, yA, yB + 2), clipBand(armPts, yA, yB + 2)].filter(p => p.length > 2).map(poly);
    const mine = raised ? [] : items.filter(it => it.y0 >= yTop - 1 && it.y1 <= yB + 1 || (it.y0 < yB && it.y1 > yTop && !multi));
    const region = [rectD(-1000, yTop, 1000, yB), ...(i ? knob(yTop) : [])];
    const nextKnob = i < cuts.length ? knob(cuts[i]) : [];
    const sten = mine.flatMap(it => it.stencil);
    const layers = [
      { add: shapes },
      ...(mine.length ? [{ add: mine.flatMap(it => it.ds), grow: 0.2 }, { add: mine.flatMap(it => it.plate) }, ...slits(mine),
        { fn: (m, C) => joinFirm(m, C.W, C.H, C.res) }] : []),
      { fn: (m, C) => and(m, C.raster(region)) },
      ...(nextKnob.length ? [{ sub: nextKnob }] : []),
      ...(sten.length ? [{ sub: sten }, { fn: (m, C) => removeSmall(m, C.W, C.H, 40 * C.res * C.res) }] : []),
      ...(i === 0 && hang ? [{ sub: [disc(0, holeY, holeR, 32)] }] : []),
    ];
    const d = traced(layers, { pad: 3, bridge: 3.2, minIsland: 1.5, minHole: 0.6, smooth: 0.18 });
    const name = multi ? 'cross-' + (i + 1) : 'cross';
    const label = multi ? `Cross part ${i + 1} of ${bands.length}${i === 0 ? ' (top, with the arms)' : i === bands.length - 1 ? ' (bottom)' : ''}` : (raised ? 'Plain cross' : 'Word cross');
    const score = raised ? items.filter(it => it.y0 >= yTop - 1 && it.y1 <= yB + 1).flatMap(it => it.glue) : [];
    part(name, label, d, mine.flatMap(it => it.eng), { main: i === 0, ...(i === 0 && hang ? { hang: [0, holeY] } : {}), score });
  }
  // splice plates across the back of each joint
  const spW = Math.max(14, sw - 6), spL = Math.min(150, Math.max(80, sw * 3));
  if (multi) cuts.forEach((c, k) => {
    const d = poly(roundRectPts(-spW / 2, c - kh / 2 - spL / 2, spW / 2, c - kh / 2 + spL / 2, Math.min(5, spW / 4)));
    parts.push({ name: 'splice-' + (k + 1), label: `Splice plate ${k + 1} (glue across the back of joint ${k + 1})`, w: f(spW), h: f(spL), cut: moveD([d], spW / 2, -(c - kh / 2 - spL / 2)), eng: [], score: [], res: 12 });
    lay.unshift({ name: 'splice-' + (k + 1), x: -spW / 2, y: c - kh / 2 - spL / 2 });
  });
  // raised pieces
  if (raised) for (const [k, it] of items.entries()) {
    const sten = it.stencil;
    const d = traced([{ add: it.ds, grow: 0.2 }, { add: it.plate }, ...slits([it]), { fn: (m, C) => joinFirm(m, C.W, C.H, C.res) },
      ...(sten.length ? [{ sub: sten }, { fn: (m, C) => removeSmall(m, C.W, C.H, 40 * C.res * C.res) }] : [])], { pad: 3, bridge: 3.2, minIsland: 1.5, minHole: 0.6, smooth: 0.18 });
    if (d) part(it.kind === 'heading' ? 'heading' : 'line-' + k, it.label, d, it.eng);
  }
  // the finished look: everything in place
  const lx = Math.min(...lay.map(l => l.x)), ly = Math.min(...lay.map(l => l.y));
  const view = { layout: lay.map(l => ({ name: l.name, x: f(l.x - lx), y: f(l.y - ly) })) };

  // ---- notes and steps
  const nLines = items.filter(i => i.kind === 'line').length;
  const wide = f1(Math.max(S, a + armLen + gapIn) );
  notes.push(`The cross is ${f1(H)} mm tall and ${f1(S)} mm across the arms, ${f1(sw)} mm wide bars, with ${nLines} line${nLines === 1 ? '' : 's'} of words on the ${side > 0 ? 'right' : 'left'} of the stem.`);
  if (multi) notes.push(`It is taller than the 400 mm bed, so the stem is cut in ${bands.length} parts. The parts lock together with a puzzle tab, and a splice plate (${f1(spW)} × ${f1(spL)} mm) glues across the back of each joint.`);
  if (refHow === 'stencil') notes.push('The small middles of letters in the cut-through references fall out: that is how a stencil looks.');
  if ([heading, ...lines.flatMap(l => [l.word, l.ref])].some(s => s && scriptOf(s) !== 'Latn')) notes.push('Check the spelling of the typed Arabic or Sureth words before cutting.');
  if (raised) notes.push('The cross is plain, with light marks where each word piece is glued. Each word piece has a tab at the stem end that lies on the cross.');
  steps.push('Sand the burn marks off the edges and wipe the soot off the engraving.');
  if (multi) steps.push('Lay the parts face down in order and push the puzzle tabs into their sockets with wood glue. Glue each splice plate across the back of its joint and press it flat under weights until dry.');
  if (raised) steps.push('Paint or stain the cross and the word pieces in two colours if you like, then glue each word piece on its marks with the tab lying on the stem, top to bottom in the order you typed them.');
  else steps.push('Paint or stain it in one colour, or pick out the words in a second colour with a small brush.');
  steps.push(hang ? 'Hang it on a nail through the hole at the top of the stem.' : 'Fix it to the wall with two small picture hooks on the back.');
  const sizeText = `${f1(H)} × ${wide} mm word cross, ${nLines} line${nLines === 1 ? '' : 's'}${multi ? `, in ${bands.length} parts` : ''}`;
  return { parts, notes, warnings, steps, sizeText, title: 'Word cross', view };
}
