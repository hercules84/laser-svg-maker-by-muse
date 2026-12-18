// Heart keepsakes: six love and family pieces, each cut as one firm piece that stands in a slotted base.
//  familyheart: a heart frame with a tree growing in from the left; the branches end in name hearts (raised
//               name hearts to glue on, or names engraved), words engraved on a solid heart behind it.
//  roundtree:   a round tree of life with roots, name hearts on the branches (raised, engraved, or open heart
//               frames with the name cut inside), and an optional word band over the roots.
//  heartbeat:   a heart frame with two heartbeat lines and a script "&" (or initials) in the middle.
//  coupletree:  a heart frame with a tree of little hearts, a kissing couple and words on the ground.
//  dovering:    a heart wreath of doves round an embracing couple.
//  couplestand: a couple in a heart, arch, circle or moon frame, with names and a date.
// Ideas from keepsakes people make; our own drawing, made here in code, nothing traced from pictures.
// keepsakeParts() returns raw project parts for finishProject() in core/projects.js.
import { moveD, parsePath, transformCmds, cmdsToD } from './geom.js';
import { bboxOf } from './text.js';
import { HT_HELPERS } from './hearttree.js';
import { XSTAND_MOTIFS } from './xstands.js';
import { WED_COUPLE, WED_HELPERS } from './weddings.js';

const { heartAt, heartLine, stroke, bez, rng, joinFirm, shapeText, fitInto, splitMsg, traced, roundRectPts, poly, rectD, disc, box } = HT_HELPERS;

export const KS_DESIGNS = {
  familyheart: 'Heart family tree with name hearts',
  roundtree: 'Round tree of life with roots and name hearts',
  heartbeat: 'Heartbeat heart with "&"',
  coupletree: 'Couple under a tree of hearts',
  dovering: 'Heart of doves round a couple',
  couplestand: 'Couple stand with names and date',
};
export const KS_NAMEHOW = { raised: 'Raised name hearts to glue on', engrave: 'Names engraved on the branches', open: 'Open heart frames, names cut inside' };
export const KS_FRAMES = { heart: 'Heart', arch: 'Arch', circle: 'Circle', moon: 'Moon' };
export const KS_POSES = { kiss: 'Kissing', embrace: 'Embracing', facing: 'Holding hands', lift: 'Groom lifting the bride' };
export const KS_BASES = { rounded: 'Rounded ends', plain: 'Plain with soft corners', oval: 'Oval' };
// ready words for each design (the user can change any of them)
export const KS_WORDS = {
  familyheart: { names: 'Saleem\nMom\nDad\nSister\nBrother\nGrandma\nGrandpa\nUncle', msg: "Grandma's little hearts", base: '', base2: '' },
  roundtree: { names: 'Saleem\nMom\nDad\nSister\nBrother\nGrandma', msg: 'Our family', base: 'Est. 2010', base2: '' },
  heartbeat: { names: '', msg: '&', base: 'Saleem Andraws', base2: '12.06.2026' },
  coupletree: { names: '', msg: 'You & Me', base: 'Saleem Andraws', base2: '12.06.2026' },
  dovering: { names: '', msg: 'You & Me', base: 'Saleem Andraws', base2: '12.06.2026' },
  couplestand: { names: 'Saleem Andraws', msg: '09.09.2026', base: 'Forever', base2: '' },
};

const TAU = Math.PI * 2;
const f1 = v => Math.round(v * 10) / 10;
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const xf = (ds, m) => ds.map(d => cmdsToD(transformCmds(parsePath(d), m)));
// fit art (path strings) into a box keeping its shape; ax/ay: 0 left/top, 0.5 centre, 1 right/bottom
function place(ds, x0, y0, x1, y1, ax = 0.5, ay = 1, flip = false) {
  const b = bboxOf(ds); if (!b) return { ds: [], w: 0, h: 0 };
  const k = Math.min((x1 - x0) / b.w, (y1 - y0) / b.h), w = b.w * k, h = b.h * k;
  const ox = x0 + (x1 - x0 - w) * ax, oy = y0 + (y1 - y0 - h) * ay;
  const m = flip ? [-k, 0, 0, k, ox + w + b.x0 * k, oy - b.y0 * k] : [k, 0, 0, k, ox - b.x0 * k, oy - b.y0 * k];
  return { ds: xf(ds, m), w, h, x0: ox, y0: oy };
}
// a leaf: a lens len long and wid wide, centred on (cx, cy), turned by ang
function leaf(cx, cy, len, wid, ang, n = 14) {
  const c = Math.cos(ang), s = Math.sin(ang), pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n, u = (t - 0.5) * len, v = wid / 2 * Math.sin(Math.PI * t); pts.push([cx + u * c - v * s, cy + u * s + v * c]); }
  for (let i = n - 1; i > 0; i--) { const t = i / n, u = (t - 0.5) * len, v = -wid / 2 * Math.sin(Math.PI * t); pts.push([cx + u * c - v * s, cy + u * s + v * c]); }
  return poly(pts);
}
// a heart turned by ang round its own centre
function heartTurned(cx, cy, w, ang, n = 40) {
  const c = Math.cos(ang), s = Math.sin(ang);
  return poly(heartAt(0, 0, w, n).map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]));
}
const inPoly = (pts, x, y) => { let r = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) r = !r; } return r; };
const edgeDist = (pts, x, y) => { let d = Infinity; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [ax, ay] = pts[j], [bx, by] = pts[i], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)); d = Math.min(d, Math.hypot(x - ax - t * dx, y - ay - t * dy)); } return d; };
const nearest = (pts, p) => pts.reduce((b, q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < Math.hypot(b[0] - p[0], b[1] - p[1]) ? q : b);
function arcPts(cx, cy, r, a0, a1, n = 48) { return Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }); }

// a branch from `from` to `to` that bends a little, with leaves along it (not inside keep-out circles)
function branch(wood, from, to, w0, w1, bendK, leafLen, R, keep, leaves = true) {
  const dx = to[0] - from[0], dy = to[1] - from[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, bend = L * bendK;
  const pts = bez(from, [from[0] + dx * 0.33 + nx * bend, from[1] + dy * 0.33 + ny * bend], [from[0] + dx * 0.7 + nx * bend * 0.4, from[1] + dy * 0.7 + ny * bend * 0.4], to, 16);
  wood.push(...stroke(pts, w0, w1));
  if (!leaves || !leafLen) return pts;
  const n = Math.max(1, Math.floor(L / (leafLen * 0.75)));
  for (let i = 1; i <= n; i++) {
    const t = i / (n + 1), k = Math.min(15, Math.round(t * 16)), p = pts[k], q = pts[Math.min(16, k + 1)], ang = Math.atan2(q[1] - p[1], q[0] - p[0]);
    const side = i % 2 ? 1 : -1, a = ang + side * (0.75 + 0.25 * R()), len = leafLen * (0.85 + 0.3 * R());
    const c = [p[0] + Math.cos(a) * len * 0.45, p[1] + Math.sin(a) * len * 0.45];
    if (keep.some(([x, y, r]) => Math.hypot(c[0] - x, c[1] - y) < r + len * 0.4)) continue;
    wood.push(leaf(c[0], c[1], len, len * 0.42, a));
  }
  return pts;
}

// the base: a plate with a slot for the tab and up to two engraved lines in front of it
async function makeBase({ tabW, layers, t, kerf, style, BW, BD, lines, font, ctx, notes }) {
  const slotL = tabW + 0.5 - kerf, slotW = layers * t + 0.2 - kerf, slotCy = BD * 0.36; // a little play along the slot: the traced tab can come out a hair wider
  let outline;
  if (style === 'oval') outline = Array.from({ length: 90 }, (_, i) => { const a = TAU * i / 90; return [BW / 2 + BW / 2 * Math.cos(a), BD / 2 + BD / 2 * Math.sin(a)]; });
  else if (style === 'plain') outline = roundRectPts(0, 0, BW, BD, 6, 8);
  else outline = roundRectPts(0, 0, BW, BD, BD / 2, 16);
  const slot = rectD(BW / 2 - slotL / 2, slotCy - slotW / 2, BW / 2 + slotL / 2, slotCy + slotW / 2);
  const eng = [], rows = lines.map(s => String(s || '').trim()).filter(Boolean).slice(0, 2);
  if (rows.length) {
    const y0 = slotCy + slotW / 2 + 5, y1 = BD - (style === 'plain' ? 7 : 9), x0 = BW * (style === 'plain' ? 0.12 : 0.2), hh = (y1 - y0) / rows.length;
    for (const [i, s] of rows.entries()) {
      const r = await shapeText(ctx, s, font, notes);
      if (r) { const fit = fitInto(r, x0, y0 + i * hh + hh * 0.08, BW - x0, y0 + (i + 1) * hh - hh * 0.08, i ? 9 : 13); eng.push(...fit.ds); if (i === 0 && rows.length === 1) for (const sd of [-1, 1]) eng.push(poly(heartAt(BW / 2 + sd * (fit.w / 2 + 8), (y0 + y1) / 2, Math.min(9, hh * 0.6), 36))); }
    }
  }
  return { part: { name: 'base', label: 'Base with slot', w: f1(BW), h: f1(BD), cut: [poly(outline), slot], eng, score: [] }, slot: [f1(BW / 2), f1(slotCy)], slotL, slotW };
}

// trace the wood into one outline cut flat at gy with a tab under it; returns the part moved to (0, 0)
function finishPiece(wood, { gy, tabW, t, name, label, extra = [], main = true, eng = [], subs = [], foot = false }) {
  const below = rectD(-5000, gy, 5000, gy + 5000), tab = rectD(-tabW / 2, gy - 1, tabW / 2, gy + t);
  // a small foot under a pointed bottom, so the piece has shoulders to sit on the base
  const fw = tabW + 18, ft = foot ? [{ add: [poly([[-fw / 2, gy + 1], [fw / 2, gy + 1], [fw * 0.18, gy - 16], [-fw * 0.18, gy - 16]])] }] : [];
  const layers = [...wood, ...ft, { sub: [below] }, ...subs, { fn: (m, C) => joinFirm(m, C.W, C.H, C.res) }, { add: [tab] }, ...extra];
  const adds = layers.flatMap(l => l.add || []), b = bboxOf(adds);
  const res = Math.min(8, Math.max(4, Math.sqrt(3.2e6 / ((b.w + 6) * (b.h + 6)))));
  const d = traced(layers, { pad: 3, res, bridge: 3.2, minIsland: 1.5, minHole: 1.2, smooth: 0.2 });
  const tb = bboxOf([d]);
  return { part: { name, label, w: f1(tb.w), h: f1(tb.h), cut: moveD([d], -tb.x0, -tb.y0), eng: moveD(eng, -tb.x0, -tb.y0), score: [], main }, tab: [f1(-tb.x0), f1(gy - tb.y0)], tb };
}

// name hearts laid out on one sheet part
async function nameHearts(names, hw, font, ctx, notes, short) {
  const cols = Math.min(5, names.length), gap = hw * 1.12, cut = [], eng = [];
  for (const [i, s] of names.entries()) {
    const cx = (i % cols) * gap + hw / 2 + 1, cy = Math.floor(i / cols) * gap * 0.95 + hw * 0.47 + 1;
    cut.push(poly(heartAt(cx, cy, hw, 60)));
    eng.push(heartLine(cx, cy, hw, 0.3));
    await nameIn(eng, s, cx, cy, hw, font, ctx, notes, short);
  }
  const rows = Math.ceil(names.length / cols);
  return { name: 'names', label: `Name hearts (${names.length})`, w: f1(cols * gap), h: f1(rows * gap * 0.95 + 2), cut, eng, score: [] };
}
async function nameIn(out, s, cx, cy, hw, font, ctx, notes, short, kx0 = 0.3) {
  const r = await shapeText(ctx, s, font, notes); if (!r) return null;
  const kx = s.length > 7 ? kx0 + 0.03 : kx0;
  const fit = fitInto(r, cx - hw * kx, cy - hw * 0.19, cx + hw * kx, cy + hw * 0.07);
  if (fit.h < 4 && short) short.push(s);
  out.push(...fit.ds);
  return fit;
}

// ================================================================ the parts
export async function keepsakeParts(opts = {}, ctx = {}) {
  const design = KS_DESIGNS[opts.design] ? opts.design : 'familyheart';
  const t = +opts.t || 3, kerf = opts.kerf ?? 0.1;
  // the widest piece must stay inside the 400 mm bed (hearts come out 1.1 x the size, the dove wreath 1.24 x)
  const maxS = { familyheart: 350, heartbeat: 350, coupletree: 350, dovering: 310, couplestand: 350, roundtree: 380 }[design];
  const asked = Math.max(150, Math.min(380, +opts.size || 260)), S = Math.min(asked, maxS);
  const R = rng((+opts.seed || 5) * 7919 + 31);
  const font = opts.font || 'greatvibes', font2 = opts.font2 || 'cinzel';
  const baseStyle = KS_BASES[opts.base] ? opts.base : 'rounded';
  const notes = [], warnings = [], steps = [], short = [];
  const msg = String(opts.msg ?? '').trim();
  if (asked > S) notes.push(`This design is made at most ${S} mm so it fits the 400 mm bed.`);
  let names = String(opts.names ?? '').split('\n').map(s => s.trim()).filter(Boolean);
  const r = await ({ familyheart, roundtree, heartbeat, coupletree, dovering, couplestand })[design]({ S, t, kerf, R, font, font2, msg, names, opts, ctx, notes, warnings, steps, short });
  if (short.length) warnings.push(`Some names come out small (under 4 mm tall): ${short.join(', ')}. A bigger size, or shorter names, helps.`);
  // the base
  const front = r.parts[0], BW = Math.max(r.tabW + 70, Math.min(front.w * 0.75, 0.8 * S)), BD = Math.max(55, Math.min(100, S * 0.26));
  const b = await makeBase({ tabW: r.tabW, layers: r.layers || 1, t, kerf, style: baseStyle, BW, BD, lines: r.baseLines ?? [opts.baseText, opts.baseText2], font: r.baseFont || font, ctx, notes });
  const parts = [...r.parts, b.part];
  for (const p of parts) if (p.w > 400 || p.h > 400) warnings.push(`The ${p.label.toLowerCase()} is ${p.w} × ${p.h} mm, bigger than the 400 × 400 mm bed: choose a smaller size.`);
  notes.push(`Cut every piece from ${f1(t)} mm wood. The tab is ${f1(r.tabW)} mm wide and the slot in the base is drawn ${f1(b.slotL)} × ${f1(b.slotW)} mm, so with the laser's kerf it opens to ${f1(r.tabW + 0.2)} × ${f1((r.layers || 1) * t + 0.2)} mm.`);
  notes.push('Check the spelling of every name and line before cutting, above all words typed in Arabic or Sureth.');
  steps.push(...r.steps, 'Push the tab down into the slot of the base, with the words on the base at the front.', 'If it should stay together, put a drop of wood glue in the slot first and let it dry standing up.');
  const view = { kind: 'stand', t, front: front.name, base: 'base', tab: r.tab, slot: b.slot };
  return { parts, notes, warnings, steps: [...new Set(steps)], sizeText: `${front.w} × ${front.h} mm ${r.what}, base ${b.part.w} × ${b.part.h} mm`, view, title: KS_DESIGNS[design] };
}

// ---------------------------------------------------------------- heart family tree (front frame + back heart + name hearts)
async function familyheart({ S, t, R, font, font2, msg, names, opts, ctx, notes, warnings, short }) {
  if (names.length > 10) { warnings.push(`Only the first 10 names fit (${names.length} were typed).`); names = names.slice(0, 10); }
  const N = names.length, W = S * 1.1, hp = heartAt(0, 0, W, 120), hb = box(hp), gy = hb.y1 - 0.07 * hb.h;
  const rim = Math.max(7, W * 0.034), how = opts.nameHow === 'engrave' ? 'engrave' : 'raised';
  const u = ([x, y]) => [x * W, y * W];
  const SLOTS = [[0.04, -0.25], [0.26, -0.23], [-0.2, -0.27], [0.33, -0.06], [0.11, -0.08], [0.21, 0.08], [-0.06, 0.0], [-0.32, -0.11], [0.05, 0.08], [-0.08, -0.16]].map(u);
  let hw = W * (N <= 5 ? 0.135 : N <= 7 ? 0.12 : 0.105);
  const slots = SLOTS.slice(0, N);
  // trunk: in from the left edge, curving up towards the middle
  const t0 = u([-0.47, 0.1]), trunk = bez(t0, u([-0.3, 0.1]), u([-0.21, 0.0]), u([-0.13, -0.15]), 20);
  const wood = [], keep = slots.map(([x, y]) => [x, y, hw * 0.55]);
  wood.push(...stroke(trunk, W * 0.085, W * 0.036));
  wood.push(...stroke(bez(u([-0.47, 0.18]), u([-0.4, 0.17]), u([-0.36, 0.13]), u([-0.31, 0.1]), 10), W * 0.03, W * 0.022)); // a root along the rim
  const bw = Math.max(3.4, W * 0.02), leafLen = Math.max(10, W * 0.06);
  for (const s of slots) {
    const from = nearest(trunk.slice(6), s);
    branch(wood, from, s, bw * 1.25, bw, (s[0] > from[0] ? -1 : 1) * 0.18, leafLen, R, keep);
  }
  // extra leafy twigs from the trunk top so the tree looks full even with few names
  for (const [a, l] of [[-2.2, 0.12], [-1.2, 0.1], [-0.4, 0.13]]) { const p = trunk[20]; branch(wood, p, [p[0] + Math.cos(a) * l * W, p[1] + Math.sin(a) * l * W], bw, bw * 0.7, 0.2, leafLen, R, keep); }
  const pads = slots.map(([x, y]) => poly(heartAt(x, y, hw, 60)));
  const front = finishPiece([{ add: [poly(hp)] }, { sub: [poly(hp)], grow: -rim }, { add: wood, clip: [poly(hp)] }, { add: pads }], { gy, tabW: tabWOf(W), t, name: 'front', label: 'Heart frame with the tree', foot: true });
  // names engraved on the pads (engrave), or a line round each pad to show where the raised heart goes
  const fEng = [];
  for (const [i, [x, y]] of slots.entries()) { fEng.push(heartLine(x, y, hw, 0.3)); if (how === 'engrave') await nameIn(fEng, names[i], x, y, hw, font, ctx, notes, short); }
  front.part.eng = moveD(fEng, -front.tb.x0, -front.tb.y0);
  // back: the solid heart with the words and small hearts
  const bEng = [];
  const lines = splitMsg(msg);
  if (lines.length) {
    const y0 = 0.07 * W, y1 = 0.24 * W, hh = (y1 - y0) / lines.length;
    for (const [i, s] of lines.entries()) { const rr = await shapeText(ctx, s, font, notes); const half = W * (0.3 - 0.13 * (i + 0.5) / lines.length); if (rr) bEng.push(...fitInto(rr, -half, y0 + i * hh, half, y0 + (i + 1) * hh, W * 0.09).ds); }
  }
  for (const [x, y, w] of [[-0.34, -0.02, 0.035], [0.34, -0.02, 0.035], [-0.27, 0.08, 0.025], [0.27, 0.08, 0.025]]) if (!slots.some(s => Math.hypot(s[0] - x * W, s[1] - y * W) < hw * 0.75)) bEng.push(poly(heartAt(x * W, y * W, w * W, 36)));
  const back = finishPiece([{ add: [poly(hp)] }], { gy, tabW: tabWOf(W), t, name: 'back', label: 'Heart back with the words', main: false, eng: bEng, foot: true });
  // the pads sit on the front, so the back's box is the front's box: move both the same way
  back.part.eng = moveD(bEng, -back.tb.x0, -back.tb.y0);
  const parts = [front.part, back.part];
  if (how === 'raised' && N) parts.push(await nameHearts(names, hw, font, ctx, notes, short));
  if (!N) notes.push('No names were typed: the tree has leaves only. Type one name per line (up to 10) for the hearts.');
  return {
    parts, tab: front.tab, tabW: tabWOf(W), layers: 2, what: `heart family tree, ${N} name${N === 1 ? '' : 's'}`,
    steps: ['Glue the heart frame onto the solid heart, edges and tabs lined up, so the words show through the opening.', ...(how === 'raised' && N ? ['Glue each name heart onto a heart at the end of a branch (the engraved line shows where).'] : [])],
  };
}
const tabWOf = W => Math.max(16, Math.min(34, W * 0.085));

// ---------------------------------------------------------------- round tree of life with roots
async function roundtree({ S, t, R, font, font2, msg, names, opts, ctx, notes, warnings, short }) {
  if (names.length > 10) { warnings.push(`Only the first 10 names fit (${names.length} were typed).`); names = names.slice(0, 10); }
  const N = names.length, D = S, Rr = D / 2, rim = Math.max(7, D * 0.034), gy = Rr * 0.97;
  const how = KS_NAMEHOW[opts.nameHow] ? opts.nameHow : 'raised';
  const u = ([x, y]) => [x * D, y * D];
  const SLOTS = [[0, -0.33], [-0.2, -0.27], [0.2, -0.27], [-0.31, -0.11], [0.31, -0.11], [-0.11, -0.15], [0.11, -0.15], [-0.25, 0.05], [0.25, 0.05], [0, -0.21]].map(u);
  let hw = D * (N <= 5 ? 0.14 : N <= 7 ? 0.122 : 0.105);
  if (how === 'open') hw *= 1.12;
  let nameFont = font;
  if (how === 'open' && /greatvibes|allura|parisienne|alexbrush|tangerine/i.test(font)) { nameFont = 'lobster'; notes.push('Cut names need thick letters, so the names use Lobster (thin script letters would break off).'); }
  const slots = N === 1 ? [u([0, -0.25])] : N % 2 === 0 && N < 10 ? SLOTS.slice(1, N + 1) : SLOTS.slice(0, N);
  const band = msg ? { y0: 0.15 * D, y1: 0.255 * D } : null;
  const ground = band ? band.y0 : 0.2 * D;
  const wood = [], keep = slots.map(([x, y]) => [x, y, hw * 0.55]);
  const trunk = bez([0, ground + 0.02 * D], [-0.02 * D, ground - 0.1 * D], [0.02 * D, -0.02 * D], [0, -0.08 * D], 18);
  wood.push(...stroke(trunk, D * 0.095, D * 0.045));
  // roots from the trunk foot down to the rim
  for (const a of [0.5, 0.78, 1.08, 1.28]) for (const sd of [-1, 1]) {
    const ang = Math.PI / 2 + sd * a, end = [Math.cos(ang) * (Rr - rim * 0.5), Math.sin(ang) * (Rr - rim * 0.5)];
    if (end[1] < ground) continue;
    const st = [sd * D * 0.02, (band ? band.y1 : ground) + 0.005 * D];
    const mid = [end[0] * 0.5 + sd * 0.03 * D, (st[1] + end[1]) / 2 - 0.01 * D];
    wood.push(...stroke(bez(st, [st[0] + sd * 0.08 * D, st[1] + 0.006 * D], [mid[0] - sd * 0.06 * D, mid[1] - 0.03 * D], mid, 10), D * 0.034, D * 0.026));
    wood.push(...stroke(bez(mid, [mid[0] + sd * 0.06 * D, mid[1] + 0.03 * D], [end[0] * 0.85 - sd * 0.03 * D, end[1] * 0.85], end, 10), D * 0.026, D * 0.016));
    if (a < 1.2) { const tw = [mid[0] + sd * 0.07 * D, mid[1] + 0.06 * D]; if (Math.hypot(...tw) < Rr - rim * 2) wood.push(...stroke(bez(mid, [mid[0] + sd * 0.03 * D, mid[1] + 0.03 * D], tw, tw, 6), D * 0.016, D * 0.009)); }
  }
  if (!band) wood.push(...stroke(arcPts(0, 0, Rr - rim, Math.PI / 2 - 1.2, Math.PI / 2 + 1.2), 2, 2)); // nothing; the rim holds it
  const bw = Math.max(3.4, D * 0.02), leafLen = Math.max(10, D * 0.058);
  for (const s of slots) {
    const from = s[1] > -0.06 * D ? nearest(trunk, [0, s[1] + 0.06 * D]) : trunk[18];
    branch(wood, from, s, bw * 1.3, bw, (s[0] >= 0 ? -1 : 1) * 0.2, leafLen, R, keep);
  }
  for (const a of [-2.6, -1.9, -1.25, -0.55]) { const p = trunk[18]; branch(wood, p, [p[0] + Math.cos(a) * 0.16 * D, p[1] + Math.sin(a) * 0.16 * D], bw, bw * 0.7, 0.18, leafLen, R, keep); }
  const circle = poly(arcPts(0, 0, Rr, 0, TAU, 160).slice(0, 160));
  const layers = [{ add: [circle] }, { sub: [circle], grow: -rim }, { add: wood, clip: [circle] }];
  if (band) layers.push({ add: [rectD(-Rr, band.y0, Rr, band.y1)], clip: [circle] });
  layers.push({ add: slots.map(([x, y]) => poly(heartAt(x, y, hw, 60))) });
  const eng = [];
  if (how === 'open') {
    const ring = Math.max(3, hw * 0.08);
    layers.push({ sub: slots.map(([x, y]) => poly(heartAt(x, y, hw, 60))), grow: -ring });
    const txt = [];
    for (const [i, [x, y]] of slots.entries()) {
      // the name runs right across the open heart so its first and last letters hold on to the ring
      const r = await shapeText(ctx, names[i], nameFont, notes); if (!r) continue;
      const fit = fitInto(r, x - hw * 0.47, y - hw * 0.24, x + hw * 0.47, y + hw * 0.1);
      if (fit.h < 4) short.push(names[i]);
      txt.push(...fit.ds);
    }
    layers.push({ add: txt, grow: 0.6 }); // cut letters need strokes of 2 mm or more to hold
  } else for (const [i, [x, y]] of slots.entries()) { eng.push(heartLine(x, y, hw, 0.3)); if (how === 'engrave') await nameIn(eng, names[i], x, y, hw, font, ctx, notes, short); }
  if (band) { const rr = await shapeText(ctx, msg, font, notes); if (rr) eng.push(...fitInto(rr, -0.36 * D, band.y0 + 0.01 * D, 0.36 * D, band.y1 - 0.01 * D).ds); }
  const pc = finishPiece(layers, { gy, tabW: tabWOf(D), t, name: 'tree', label: 'Tree of life (one piece)', eng });
  const parts = [pc.part];
  if (how === 'raised' && N) parts.push(await nameHearts(names, hw, font, ctx, notes, short));
  if (how === 'open') notes.push('The names are cut inside open hearts: script fonts whose letters join (Great Vibes, Lobster, Allura) hold together best.');
  return { parts, tab: pc.tab, tabW: tabWOf(D), what: `tree of life, ${N} name${N === 1 ? '' : 's'}`, steps: how === 'raised' && N ? ['Glue each name heart onto a heart at the end of a branch (the engraved line shows where).'] : [] };
}

// ---------------------------------------------------------------- heartbeat heart with "&"
async function heartbeat({ S, t, font, msg, ctx, notes }) {
  const W = S * 1.1, hp = heartAt(0, 0, W, 120), hb = box(hp), gy = hb.y1 - 0.07 * hb.h, rim = Math.max(8, W * 0.06);
  const lw = Math.max(3.4, W * 0.022), cy = -0.03 * W;
  const txt = [];
  let half = 0.06 * W;
  const word = msg || '&';
  const rr = await shapeText(ctx, word, font, notes);
  if (rr) { const fit = fitInto(rr, -0.22 * W, cy - 0.17 * W, 0.22 * W, cy + 0.13 * W); txt.push(...fit.ds); half = fit.w / 2 + 1; }
  const wood = [];
  for (const sd of [-1, 1]) {
    const x0 = sd * 0.5 * W, x1 = sd * half;
    const span = Math.abs(x1 - x0), at = k => x0 + (x1 - x0) * k;
    const pts = [[x0, cy], [at(0.38), cy], [at(0.47), cy - 0.07 * W], [at(0.58), cy + 0.09 * W], [at(0.7), cy - 0.15 * W], [at(0.8), cy + 0.04 * W], [at(0.88), cy], [x1 + sd * 2, cy]];
    if (span < 0.12 * W) pts.splice(1, 6);
    for (let i = 0; i < pts.length - 1; i++) wood.push(...stroke([pts[i], pts[i + 1]], lw, lw));
  }
  const pc = finishPiece([{ add: [poly(hp)] }, { sub: [poly(hp)], grow: -rim }, { add: wood, clip: [poly(hp)] }, { add: txt }], { gy, tabW: tabWOf(W), t, name: 'heart', label: 'Heartbeat heart (one piece)', foot: true });
  return { parts: [pc.part], tab: pc.tab, tabW: tabWOf(W), what: 'heartbeat heart', steps: [] };
}

// ---------------------------------------------------------------- couple under a tree of little hearts
async function coupletree({ S, t, R, font, msg, opts, ctx, notes }) {
  const W = S * 1.1, hp = heartAt(0, 0, W, 120), hb = box(hp), gy = hb.y1 - 0.07 * hb.h, rim = Math.max(7, W * 0.034);
  const yg = 0.2 * W; // the ground line
  const wood = [];
  // ground: a gentle hill filling the heart's point
  const hill = [...bez([-0.5 * W, yg - 0.02 * W], [-0.25 * W, yg - 0.06 * W], [0.1 * W, yg + 0.03 * W], [0.5 * W, yg - 0.01 * W], 24), [0.5 * W, gy + 5], [-0.5 * W, gy + 5]];
  const hillD = poly(hill);
  // the couple, standing on the hill on the right
  const pose = KS_POSES[opts.pose] ? opts.pose : 'kiss';
  const art = pose === 'kiss' ? XSTAND_MOTIFS.couplekiss.d : WED_COUPLE(2.2, pose).cut;
  const hc = 0.39 * W, cp = place(art, 0.03 * W, yg - hc + 0.012 * W, 0.35 * W, yg + 0.012 * W, 0.5, 1);
  // tree: trunk on the left, branches with clusters of little hearts
  const base = [-0.2 * W, yg], top = [-0.15 * W, -0.1 * W];
  const trunk = bez(base, [-0.21 * W, yg - 0.12 * W], [-0.13 * W, 0], top, 16);
  wood.push(...stroke(trunk, W * 0.06, W * 0.028));
  const ends = [[-0.34, -0.2], [-0.23, -0.31], [-0.08, -0.3], [-0.38, -0.04], [-0.02, -0.17], [-0.28, 0.04], [-0.14, -0.22]].map(([x, y]) => [x * W, y * W]);
  const away = (x, y) => x < cp.x0 - 0.03 * W || y < cp.y0 - 0.04 * W;
  const hs = Math.max(9, W * 0.045), bw = Math.max(3, W * 0.016);
  for (const e of ends) {
    const pts = branch(wood, nearest(trunk.slice(5), e), e, bw * 1.3, bw, -0.15, 0, R, [], false);
    // hearts along the branch's outer half and round its end
    for (let i = 0; i < 12; i++) {
      const p = i < 4 ? pts[6 + i * 3] : e, a = R() * TAU, rr = i < 4 ? hs * 0.45 : hs * (0.45 + 1.0 * R());
      const c = [p[0] + Math.cos(a) * rr, p[1] + Math.sin(a) * rr];
      if (!away(c[0] + hs * 0.6, c[1])) continue;
      wood.push(heartTurned(c[0], c[1], hs * (0.75 + 0.45 * R()), (R() - 0.5) * 0.8));
    }
  }
  const clip = [poly(hp)];
  const pc = finishPiece([{ add: [poly(hp)] }, { sub: [poly(hp)], grow: -rim }, { add: [...wood, hillD], clip }, { add: cp.ds }], { gy, tabW: tabWOf(W), t, name: 'heart', label: 'Couple and heart tree (one piece)', foot: true });
  // words engraved on the hill
  const eng = [];
  const lines = splitMsg(msg);
  if (lines.length) {
    const y0 = yg + 0.025 * W, y1 = gy - 0.03 * W, hh = (y1 - y0) / lines.length;
    for (const [i, s] of lines.entries()) { const rr = await shapeText(ctx, s, font, notes); const half = W * (0.2 - 0.07 * (i + 0.5) / lines.length); if (rr) eng.push(...fitInto(rr, -half, y0 + i * hh, half, y0 + (i + 1) * hh, W * 0.09).ds); }
  }
  pc.part.eng = moveD(eng, -pc.tb.x0, -pc.tb.y0);
  return { parts: [pc.part], tab: pc.tab, tabW: tabWOf(W), what: 'couple heart', steps: [] };
}

// ---------------------------------------------------------------- heart wreath of doves round a couple
async function dovering({ S, t, font, msg, opts, ctx, notes }) {
  const W = S * 1.1, hp = heartAt(0, 0, W, 240), hb = box(hp), gy = hb.y1 - 0.06 * hb.h;
  const ringW = Math.max(4, W * 0.02), dw = W * 0.17;
  const wood = [...stroke([...hp, hp[0]], ringW, ringW)];
  // doves along the outline, flying up both sides towards the top
  let L = 0; const acc = [0]; for (let i = 1; i < hp.length; i++) { L += Math.hypot(hp[i][0] - hp[i - 1][0], hp[i][1] - hp[i - 1][1]); acc.push(L); }
  const n = Math.max(8, Math.min(14, Math.round(L / (dw * 0.82))));
  const dove = XSTAND_MOTIFS.dovewing.d;
  const db = bboxOf(dove);
  for (let j = 0; j < n; j++) {
    const s = (j + 0.5) / n * L; let i = 1; while (i < hp.length - 1 && acc[i] < s) i++;
    const p = hp[i];
    if (p[1] > hb.y1 - 0.2 * hb.h || Math.abs(p[0]) < dw * 0.35 && p[1] < 0) continue; // keep the point and the top dip clear
    // every dove flies along the outline towards the top dip, kept upright (the art faces right)
    const q = p[0] > 0 ? hp[i - 1] : hp[(i + 1) % hp.length];
    let ang = Math.atan2(q[1] - p[1], q[0] - p[0]), flip = false;
    if (Math.cos(ang) < 0) { flip = true; ang += Math.PI; }
    const k = dw / db.w, c = Math.cos(ang), sn = Math.sin(ang), fx = flip ? -1 : 1;
    // centre the dove on p, then turn it
    const cx = db.x0 + db.w / 2, cy = db.y0 + db.h / 2;
    const m = [c * k * fx, sn * k * fx, -sn * k, c * k, p[0] - (c * k * fx * cx - sn * k * cy), p[1] - (sn * k * fx * cx + c * k * cy)];
    wood.push(...xf(dove, m));
  }
  // the couple on a ground bar inside
  const pose = KS_POSES[opts.pose] ? opts.pose : 'embrace';
  const art = pose === 'kiss' ? XSTAND_MOTIFS.couplekiss.d : WED_COUPLE(2.2, pose).cut;
  const yg = 0.22 * W, cp = place(art, -0.2 * W, yg - 0.48 * W, 0.2 * W, yg + 0.01 * W, 0.5, 1);
  const bar = rectD(-0.5 * W, yg, 0.5 * W, W);
  const pc = finishPiece([{ add: wood }, { add: [bar], clip: [poly(hp)] }, { add: cp.ds }], { gy, tabW: tabWOf(W), t, name: 'wreath', label: 'Dove heart with the couple (one piece)', foot: true });
  return { parts: [pc.part], tab: pc.tab, tabW: tabWOf(W), what: 'dove heart', steps: [], baseLines: [msg, opts.baseText, opts.baseText2].filter(Boolean).slice(0, 2) };
}

// ---------------------------------------------------------------- couple stand in a frame
async function couplestand({ S, t, font, font2, msg, names, opts, ctx, notes }) {
  const shape = KS_FRAMES[opts.frame] ? opts.frame : 'heart';
  const pose = KS_POSES[opts.pose] ? opts.pose : 'kiss';
  const art = pose === 'kiss' ? XSTAND_MOTIFS.couplekiss.d : WED_COUPLE(2.2, pose).cut;
  const rim = Math.max(6, S * 0.04);
  let outer, gy, yg, cw, ch, pad = null;
  const layers = [], wood = [];
  if (shape === 'heart') {
    const W = S * 1.1; outer = heartAt(0, 0, W, 120); const hb = box(outer); gy = hb.y1 - 0.07 * hb.h; yg = 0.2 * W; ch = 0.5 * W; cw = 0.5 * W; wood.push(rectD(-W, yg, W, W));
  } else if (shape === 'arch') {
    const w = 0.74 * S, r = w / 2; outer = [...arcPts(0, -S / 2 + r, r, Math.PI, TAU, 60), [r, S / 2], [-r, S / 2]]; gy = S / 2; yg = S / 2 - rim; ch = 0.5 * S; cw = 0.62 * w;
    pad = { cx: 0, cy: -0.27 * S, w: 0.32 * S };
  } else if (shape === 'circle') {
    outer = arcPts(0, 0, S / 2, 0, TAU, 160).slice(0, 160); gy = S / 2 * 0.97; yg = 0.3 * S; ch = 0.47 * S; cw = 0.6 * S;
    pad = { cx: 0, cy: -0.3 * S, w: 0.24 * S };
  } else { // moon: a crescent with its open side to the right, the couple on a ground bar
    outer = arcPts(0, 0, S / 2, 0, TAU, 160).slice(0, 160); gy = S / 2 * 0.97; yg = 0.32 * S; ch = 0.56 * S; cw = 0.5 * S;
  }
  const oD = poly(outer);
  layers.push({ add: [oD] });
  if (shape === 'moon') {
    const C = WED_HELPERS.crescentPts(0, 0, S / 2, 0.2 * S, -0.06 * S, 0.43 * S);
    layers.push({ sub: [oD] }, { add: [poly(C)] });
    wood.push(rectD(-0.5 * S, yg, 0.4 * S, S));
    // two small stars in the open sky, held to the moon's upper horn by thin strings
    for (const [x, y, rr] of [[0.17, -0.2, 0.045], [0.3, -0.08, 0.035]]) { const pts = WED_HELPERS.starPts(x * S, y * S, rr * S, rr * S * 0.45); wood.push(poly(pts)); wood.push(...stroke([[x * S, y * S], [x * S, -0.5 * S]], 2.6, 2.6)); }
  } else {
    layers.push({ sub: [oD], grow: -rim });
    if (shape === 'circle') wood.push(rectD(-S, yg, S, S));
  }
  const cx = shape === 'moon' ? 0.06 * S : 0;
  const cp = place(art, cx - cw / 2, yg - ch + 1, cx + cw / 2, yg + 1, 0.5, 1);
  layers.push({ add: wood, clip: shape === 'moon' ? [oD] : [oD] }, { add: cp.ds });
  const eng = [];
  const nm = names.join(' ');
  if (pad && nm) {
    layers.push({ add: [poly(heartAt(pad.cx, pad.cy, pad.w, 60))] }, { add: stroke([[pad.cx, pad.cy - pad.w * 0.4], [pad.cx, -S]], 4, 4), clip: [oD] });
    eng.push(heartLine(pad.cx, pad.cy, pad.w, 0.3));
    const r1 = await shapeText(ctx, nm, font, notes);
    if (r1) eng.push(...fitInto(r1, pad.cx - pad.w * 0.33, pad.cy - pad.w * 0.2, pad.cx + pad.w * 0.33, pad.cy + (msg ? 0 : 0.08) * pad.w).ds);
    const r2 = msg ? await shapeText(ctx, msg, font2, notes) : null;
    if (r2) eng.push(...fitInto(r2, pad.cx - pad.w * 0.2, pad.cy + 0.02 * pad.w, pad.cx + pad.w * 0.2, pad.cy + 0.13 * pad.w).ds);
  }
  const pc = finishPiece(layers, { gy, tabW: tabWOf(S), t, name: 'stand', label: 'Couple stand (one piece)', eng, foot: shape === 'heart' });
  const baseLines = pad && nm ? [opts.baseText, opts.baseText2] : [nm, msg];
  return { parts: [pc.part], tab: pc.tab, tabW: tabWOf(S), what: `couple stand (${KS_FRAMES[shape].toLowerCase()})`, steps: [], baseLines, baseFont: font };
}
