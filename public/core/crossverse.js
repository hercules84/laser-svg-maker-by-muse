// Cross with a verse: a wall sign cut as ONE piece. A tall cross stands on one side, the verse sits beside it as
// stacked lines that take turns in a script font and a block font (each line as wide as the column allows), and a
// plate at the foot carries the reference, cut through or engraved. Every line rests on a thin rail that runs into
// the cross, and the plate joins the cross foot, so it all holds together. Arabic or Sureth verses put the cross on
// the right and the lines right-aligned. Our own drawing, ideas only: nothing is traced from pictures.
// crossverseParts() returns raw project parts for finishProject() in core/projects.js.
import { moveD } from './geom.js';
import { bboxOf, FONTS } from './text.js';
import { erode, dilate, and, or, andNot, not, open, edt, components, removeSmall, drawDisc } from './mask.js';
import { compose } from './xtrees.js';

export const CV_STYLES = { plain: 'Plain cross', rounded: 'Cross with rounded ends', budded: 'Budded cross (three buds on each end)', east: 'Church of the East cross (flared ends)' };
// Public-domain wording (King James Version). "own" keeps the typed words.
export const CV_PRESETS = {
  joshua: { label: 'Joshua 24:15: As for me and my house', lines: 'As for me\nand my\nhouse,\nwe will\nserve\nthe Lord', ref: 'Joshua 24:15' },
  psalm23: { label: 'Psalm 23:1: The Lord is my shepherd', lines: 'The Lord\nis my\nshepherd;\nI shall\nnot want', ref: 'Psalm 23:1' },
  phil413: { label: 'Philippians 4:13: I can do all things', lines: 'I can do\nall things\nthrough\nChrist\nwhich\nstrengtheneth\nme', ref: 'Philippians 4:13' },
  john316: { label: 'John 3:16: For God so loved the world', lines: 'For God\nso loved\nthe\nworld', ref: 'John 3:16' },
  jer2911: { label: 'Jeremiah 29:11: For I know the thoughts', lines: 'For I know\nthe thoughts\nthat I\nthink\ntoward\nyou', ref: 'Jeremiah 29:11' },
  psalm4610: { label: 'Psalm 46:10: Be still, and know', lines: 'Be still,\nand know\nthat I\nam God', ref: 'Psalm 46:10' },
  own: { label: 'My own words', lines: '', ref: '' },
};
export const CV_PATTERNS = { script: 'Script first, then block, in turn', block: 'Block first, then script, in turn', allscript: 'All lines in the script font', allblock: 'All lines in the block font' };
export const CV_SIDES = { auto: 'Cross on the left (on the right for Arabic or Sureth)', left: 'Cross on the left', right: 'Cross on the right, lines right-aligned' };
export const CV_REFHOW = { cut: 'Reference cut through the plate', engrave: 'Reference engraved on the plate', none: 'Plain plate, no reference' };
export const CV_HOLES = { none: 'No holes (glue or stand it)', two: 'Two hanging holes', key: 'Keyhole slot in the cross' };

// ---------------------------------------------------------------- drawing helpers (mm, y down)
const TAU = Math.PI * 2;
const f = v => +v.toFixed(2);
const f1 = v => Math.round(v * 10) / 10;
const poly = pts => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
const disc = (cx, cy, r, n = 28) => poly(Array.from({ length: n }, (_, i) => [cx + r * Math.cos(TAU * i / n), cy + r * Math.sin(TAU * i / n)]));
function roundRect(x0, y0, x1, y1, r, n = 8) {
  r = Math.max(0.01, Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2));
  const c = [[x1 - r, y0 + r, -Math.PI / 2], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, Math.PI / 2], [x0 + r, y0 + r, Math.PI]], out = [];
  for (const [cx, cy, a0] of c) for (let i = 0; i <= n; i++) { const a = a0 + Math.PI / 2 * i / n; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return poly(out);
}
const rectD = (x0, y0, x1, y1) => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);

// ---------------------------------------------------------------- text
const scriptOf = s => /[܀-ݏ]/.test(s) ? 'Syrc' : /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/.test(s) ? 'Arab' : 'Latn';
// the font for a line: the chosen one when it writes that script, else a fitting one for the style
function lineFont(s, font, block) {
  const sc = scriptOf(s);
  if (FONTS[font] && FONTS[font].script === sc) return font;
  if (sc === 'Syrc') return block ? 'syrE' : (FONTS.syriac ? 'syriac' : 'syrE');
  if (sc === 'Arab') return block ? (FONTS.lalezar ? 'lalezar' : 'naskh') : (FONTS.ruqaa ? 'ruqaa' : 'naskh');
  return FONTS[font] ? font : block ? 'alfa' : 'lobster';
}
async function shapeText(ctx, s, font, notes) {
  if (!s || !ctx.text) return null;
  try { const r = await ctx.text(s, font); return r?.d?.length ? { d: r.d, b: r.bbox || bboxOf(r.d) } : null; } catch (e) { notes.push('The words could not be shaped: ' + e.message); return null; }
}
function traced(layers, opts) { const c = compose(layers, opts); return c.d ? moveD([c.d], -c.dx, -c.dy)[0] : ''; }

// ---------------------------------------------------------------- firm joins (no neck under about 2 mm)
// Shave the edges; wherever that splits the wood, add a bar from the loose bit's thickest point to the nearest wood.
function joinFirm(m, W, H, res) {
  m = removeSmall(m, W, H, 3 * res * res);
  m = joinPass(m, W, H, res, 1.1 * res, 0.03 * res * res);
  m = joinPass(m, W, H, res, 0.9 * res, 0.3 * res * res);
  // a bit held on by less than about 0.7 mm goes; a loose bit stays whole and is joined by the tracer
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

// ---------------------------------------------------------------- the cross (left-to-right coordinates)
// stem centred on cx from top y0 down to y1; arms centred at ay, reaching `reach` beyond the stem on each side
function crossShapes(style, cx, y0, y1, ay, sw, reach) {
  const h = sw / 2, out = [];
  const ends = [[cx, y0, 0, -1], [cx - h - reach, ay, -1, 0], [cx + h + reach, ay, 1, 0]]; // tip point and direction
  if (style === 'east') {
    // flared ends: each end widens to 1.9 stem widths
    const fl = sw * 0.95, len = Math.min(reach, sw * 2.2);
    out.push(rectD(cx - h, y0 + len * 0.6, cx + h, y1), rectD(cx - h - reach + len * 0.6, ay - h, cx + h + reach - len * 0.6, ay + h));
    out.push(poly([[cx - h, y0 + len], [cx - fl, y0], [cx + fl, y0], [cx + h, y0 + len]]));
    for (const s of [-1, 1]) { const tx = cx + s * (h + reach); out.push(poly([[tx - s * len, ay - h], [tx, ay - fl], [tx, ay + fl], [tx - s * len, ay + h]])); }
    out.push(disc(cx, ay, sw * 0.62, 24)); // a round boss where the arms meet
    return out;
  }
  const r = style === 'rounded' ? h : 0;
  out.push(r ? roundRect(cx - h, y0, cx + h, y1 + sw, r) : rectD(cx - h, y0, cx + h, y1));
  out.push(r ? roundRect(cx - h - reach, ay - h, cx + h + reach, ay + h, r) : rectD(cx - h - reach, ay - h, cx + h + reach, ay + h));
  if (style === 'budded') {
    // three buds round each upper end: one on the tip and one each side, just behind it
    const br = sw * 0.42;
    for (const [tx, ty, dx, dy] of ends) {
      const px = -dy, py = dx; // across the arm
      out.push(disc(tx + dx * br * 0.55, ty + dy * br * 0.55, br, 24));
      for (const s of [-1, 1]) out.push(disc(tx - dx * br * 0.55 + px * s * (h + br * 0.35), ty - dy * br * 0.55 + py * s * (h + br * 0.35), br * 0.92, 24));
    }
  }
  return out;
}
// how far the cross reaches out at the arm, counting buds and flares
const armReach = (style, sw, reach) => reach + sw / 2 + (style === 'budded' ? sw * 0.42 * 1.55 : 0);
const armHalf = (style, sw) => style === 'east' ? sw * 0.95 : style === 'budded' ? sw / 2 + sw * 0.42 * 1.3 : sw / 2;

// ---------------------------------------------------------------- the parts
export async function crossverseParts(opts = {}, ctx = {}) {
  const notes = [], warnings = [], steps = [];
  const style = CV_STYLES[opts.style] ? opts.style : 'plain';
  const pattern = CV_PATTERNS[opts.pattern] ? opts.pattern : 'script';
  const refHow = CV_REFHOW[opts.refHow] ? opts.refHow : 'cut';
  const holes = CV_HOLES[opts.holes] ? opts.holes : 'none';
  const preset = CV_PRESETS[opts.preset] ? opts.preset : 'own';
  const text = opts.verse != null && String(opts.verse).trim() ? String(opts.verse) : CV_PRESETS[preset].lines || CV_PRESETS.joshua.lines;
  let lines = text.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 12);
  if (text.split('\n').filter(s => s.trim()).length > 12) notes.push('Only the first 12 lines are used.');
  const ref = (opts.ref != null ? String(opts.ref) : CV_PRESETS[preset].ref).trim();
  const H = Math.max(300, Math.min(600, +opts.height || 380));
  const scriptFont = opts.font || 'lobster', blockFont = opts.font2 || 'alfa';
  const rtlText = lines.some(s => scriptOf(s) !== 'Latn');
  const right = opts.side === 'right' || (opts.side !== 'left' && rtlText);

  // ---- layout, left to right: cross, then the verse column
  const sw = H * 0.07, reach = H * 0.12, ay = H * 0.25;
  const plateH = Math.max(24, H * 0.085), plateTop = H - plateH;
  const topY = style === 'budded' ? sw * 0.42 * 1.5 : 0;
  const cx = armReach(style, sw, reach);
  const colL = cx + sw / 2, colR = cx + sw / 2 + H * 0.44, W = colR;
  const armL = cx + armReach(style, sw, reach), armT = ay - armHalf(style, sw) - 1.5, armB = ay + armHalf(style, sw) + 1.5;
  const capH = H * 0.17, ov = H * 0.004, gapX = H * 0.008;

  // shape each line; script and block take turns
  const shaped = [];
  for (let i = 0; i < lines.length; i++) {
    const block = pattern === 'allblock' || (pattern === 'script' && i % 2 === 1) || (pattern === 'block' && i % 2 === 0);
    const s = block && scriptOf(lines[i]) === 'Latn' ? lines[i].toUpperCase() : lines[i];
    const r = await shapeText(ctx, s, lineFont(s, block ? blockFont : scriptFont, block), notes);
    if (r && r.b.w > 0 && r.b.h > 0) shaped.push({ r, block, s });
  }
  if (!shaped.length && lines.length) notes.push('The verse could not be shaped, so the sign is cut without it.');
  // sizes: as wide as the free run of the column at that height (shorter beside the arm), no line taller than capH
  const avail = plateTop + ov - Math.max(topY, H * 0.02);
  let fits = [];
  for (let pass = 0; pass < 3; pass++) {
    const inArm = fits.length ? fits.map(ft => ft.y0 < armB && ft.y1 > armT) : shaped.map(() => false);
    let hs = shaped.map(({ r }, i) => { const x0 = (inArm[i] ? armL : colL) + gapX; const w = colR - x0; return { x0, w, h: Math.min(capH, w * r.b.h / r.b.w) }; });
    let total = hs.reduce((a, q) => a + q.h, 0) - ov * Math.max(0, hs.length - 1);
    const k = total > avail ? avail / total : 1;
    hs = hs.map(q => ({ ...q, h: q.h * k }));
    total = hs.reduce((a, q) => a + q.h, 0) - ov * Math.max(0, hs.length - 1);
    let y = plateTop + ov - total;
    fits = hs.map((q, i) => { const ft = { x0: q.x0, y0: y, y1: y + q.h, h: q.h }; y += q.h - ov; return ft; });
  }
  const mirror = x => right ? W - x : x;
  const verseDs = [], rails = [];
  for (let i = 0; i < shaped.length; i++) {
    const { r } = shaped[i], ft = fits[i], k = ft.h / r.b.h, tw = r.b.w * k;
    const lx = right ? mirror(ft.x0) - tw : ft.x0;
    const ox = lx - r.b.x0 * k, oy = ft.y0 - r.b.y0 * k, base = oy;
    verseDs.push(...moveD(r.d, ox, oy, k));
    // the rail: from inside the cross (or arm) to the end of the line, on the baseline
    const rt = Math.max(2.6, Math.min(5, ft.h * 0.075));
    const a = ft.x0 - gapX - 2, bEnd = ft.x0 + tw - Math.min(tw * 0.04, 3);
    const xa = right ? mirror(bEnd) : a, xb = right ? mirror(a) : bEnd;
    rails.push(roundRect(xa, base - rt * 0.4, xb, base + rt * 0.6, rt / 2, 4));
  }

  // the cross and the plate (mirrored for the right side)
  const flip = ds => right ? ds.map(d => moveD([d], 0, 0, 1)[0]).map(d => d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (m0, x, y) => `${f(W - +x)} ${y}`)) : ds;
  const crossDs = flip(crossShapes(style, cx, topY, plateTop + 2, ay, sw, reach));
  const plateX0 = cx - sw / 2 - plateH * 0.35, plateR = Math.min(plateH * 0.3, 8);
  const plateD = flip([roundRect(plateX0, plateTop, colR, H, plateR)])[0];
  const pX0 = right ? W - colR : plateX0, pX1 = right ? W - plateX0 : colR;
  const ccx = mirror(cx);

  // reference on the plate
  const eng = [], refCut = [];
  let refBox = null;
  if (ref && refHow !== 'none') {
    const latin = scriptOf(ref) === 'Latn', s = latin ? ref.toUpperCase() : ref, font = lineFont(s, blockFont, true);
    let r = null;
    if (latin && refHow === 'cut') {
      // cut-through capitals are set one by one with a wide gap, so the plate keeps a firm strip between them
      const ch = [];
      for (const c of [...s]) ch.push(c === ' ' ? null : await shapeText(ctx, c, font, notes));
      const hs = ch.filter(Boolean).map(q => q.b.y0 + q.b.h), top = Math.min(...ch.filter(Boolean).map(q => q.b.y0));
      const capT = hs.length ? Math.max(...hs) - top : 1, gap = capT * 0.16, sp = capT * 0.45, d = [];
      let x = 0;
      for (const q of ch) { if (!q) { x += sp; continue; } d.push(...moveD(q.d, x - q.b.x0, 0)); x += q.b.w + gap; }
      if (d.length) r = { d, b: bboxOf(d) };
    } else r = await shapeText(ctx, s, font, notes);
    if (r) {
      const m = Math.max(4.5, plateH * 0.2), hx = holes === 'two' ? plateH * 0.75 : 0, bx0 = pX0 + m * 1.6 + (right ? hx : 0), bx1 = pX1 - m * 1.6 - (right ? 0 : hx), by0 = plateTop + m, by1 = H - m;
      const k = Math.min((bx1 - bx0) / r.b.w, (by1 - by0) / r.b.h);
      const ds = moveD(r.d, (bx0 + bx1) / 2 - (r.b.x0 + r.b.w / 2) * k, (by0 + by1) / 2 - (r.b.y0 + r.b.h / 2) * k, k);
      (refHow === 'cut' ? refCut : eng).push(...ds);
      refBox = latin || refHow !== 'cut' ? null : rectD(bx0 - m * 0.8, by0 - m * 0.5, bx1 + m * 0.8, by1 + m * 0.5);
    }
  }

  // hanging holes and keyhole
  const holeDs = [];
  let hang = null;
  const hr = 2.4, holeY = topY + Math.min(sw * 1.3, ay - sw);
  if (holes === 'two') {
    holeDs.push(disc(ccx, holeY, hr));
    const px = right ? pX0 + plateH * 0.5 : pX1 - plateH * 0.5;
    holeDs.push(disc(px, plateTop + plateH * 0.5, hr));
    hang = [ccx, holeY];
  } else if (holes === 'key') {
    const ky = ay + sw * 0.15, kr = Math.min(4.2, sw * 0.2), ks = kr * 0.5;
    holeDs.push(disc(ccx, ky, kr), roundRect(ccx - ks, ky - kr * 2.6, ccx + ks, ky, ks, 4));
  }

  // ---- one piece
  const lw = 0.15;
  const layers = [
    { add: crossDs }, { add: [plateD] },
    ...(rails.length ? [{ add: rails }] : []),
    ...(verseDs.length ? [{ add: verseDs, grow: lw }] : []),
    { fn: (m, C) => joinFirm(m, C.W, C.H, C.res) },
    // joined (Arabic) letters cut through: any strip of plate left between them narrower than about 2 mm goes too
    ...(refCut.length ? [{ sub: refCut }] : []),
    ...(refBox ? [{ fn: (m, C) => { const z = C.raster([refBox]); return or(andNot(m, z), and(open(m, C.W, C.H, 1.05 * C.res), z)); } }] : []),
    ...(holeDs.length ? [{ sub: holeDs }] : []),
  ];
  const res = Math.min(8, Math.max(4, Math.sqrt(3.2e6 / ((W + 6) * (H + 6)))));
  const d = traced(layers, { pad: 3, res, bridge: 3.2, minIsland: 1.5, minHole: 1.2, smooth: 0.2 });
  const b = bboxOf([d]);
  const parts = [{ name: 'sign', label: 'Cross with a verse (one piece)', w: f(b.x1 - b.x0), h: f(b.y1 - b.y0), cut: moveD([d], -b.x0, -b.y0), eng: eng.length ? moveD(eng, -b.x0, -b.y0) : [], score: [], main: true,
    ...(hang ? { hang: [f(hang[0] - b.x0), f(hang[1] - b.y0)] } : {}) }];

  const Wr = b.x1 - b.x0, Hr = b.y1 - b.y0;
  notes.push(`${f1(Wr)} × ${f1(Hr)} mm in one piece: ${CV_STYLES[style].toLowerCase()}, ${shaped.length} verse line${shaped.length === 1 ? '' : 's'}${ref && refHow !== 'none' ? ', reference ' + (refHow === 'cut' ? 'cut through' : 'engraved') : ''}.`);
  if (rtlText) notes.push('Check the spelling of the typed verse before cutting.');
  if (Wr > 401 || Hr > 401) warnings.push(`At ${f1(Wr)} × ${f1(Hr)} mm the sign is bigger than the 400 × 400 mm bed of the Atomstack X20 Pro. Choose 400 mm tall or less, or cut it on a bigger laser.`);
  steps.push('Cut it from 3 to 6 mm plywood or acrylic. Lift it out slowly: the letters are fine. Push out any small bits left in the gaps.',
    'Sand the burn marks off lightly and wipe the soot away.',
    'Paint or stain it if you like. White, gold or black look good on a wall.');
  if (holes === 'two') steps.push('Hang it on two small nails: one through the hole in the cross, one through the hole in the plate.');
  else if (holes === 'key') steps.push('Put a screw in the wall with its head 3 mm out, and slide the keyhole slot down over it.');
  else steps.push('Fix it with picture hanging strips on the back, or stand it on a shelf.');
  return { parts, notes, warnings, steps, sizeText: `${f1(Wr)} × ${f1(Hr)} mm cross with a verse`, title: 'Cross with a verse' };
}
