// Kids' name rulers: a ruler 15, 20 or 30 cm long with every millimetre engraved (longer ticks at 5 mm and at
// each cm, numbered), the child's name in a script font (English, Arabic or Sureth, as typed), a hanging hole and
// a shaped end drawn here in code: a ship, an owl, a rocket, flowers, butterflies, planets or a plain round end.
// Two ways: one layer with the name engraved, or two layers with the name and little hearts cut through the top
// and a plain backing (coloured acrylic, card or painted wood) of the same outline behind it.
// Our own drawing, ideas only: nothing is traced from pictures.
// rulerParts() returns raw project parts for finishProject() in core/projects.js.
import { moveD, parsePath, flatten } from './geom.js';
import { bboxOf, FONTS } from './text.js';

export const RULER_THEMES = { ship: 'Sailing ship', owl: 'Owl', rocket: 'Rocket', flowers: 'Flowers', butterflies: 'Butterflies', planets: 'Planet with a ring', round: 'Plain round end' };
export const RULER_LENGTHS = { 15: '15 cm', 20: '20 cm', 30: '30 cm' };
export const RULER_LAYERS = { one: 'One layer, name engraved', two: 'Two layers, name and hearts cut through over a coloured backing' };

const TAU = Math.PI * 2;
const f = v => +v.toFixed(3);
const f1 = v => Math.round(v * 10) / 10;
const poly = pts => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
const rectD = (x0, y0, x1, y1) => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
const circPts = (cx, cy, r, n = 48) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(TAU * i / n), cy + r * Math.sin(TAU * i / n)]);
const disc = (cx, cy, r, n = 48) => poly(circPts(cx, cy, r, n));
// a ring (outer one way round, inner the other, so it fills the same with either fill rule)
const ringD = (cx, cy, r0, r1, n = 48) => disc(cx, cy, r0, n) + poly(circPts(cx, cy, r1, n).reverse());
function ellPts(cx, cy, rx, ry, rot = 0, n = 48) {
  const c = Math.cos(rot), s = Math.sin(rot);
  return Array.from({ length: n }, (_, i) => { const a = TAU * i / n, x = rx * Math.cos(a), y = ry * Math.sin(a); return [cx + x * c - y * s, cy + x * s + y * c]; });
}
const ell = (...a) => poly(ellPts(...a));
// every outline piece turned the same way round, so overlapping pieces join (and never cancel) when traced
function sameWay(d) {
  return flatten(parsePath(d), 0.02).filter(r => r.length > 2).map(r => {
    let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; }
    return poly(a < 0 ? [...r].reverse() : r);
  }).join('');
}
function roundRectPts(x0, y0, x1, y1, r, n = 8) {
  const c = [[x1 - r, y0 + r, -Math.PI / 2], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, Math.PI / 2], [x0 + r, y0 + r, Math.PI]], out = [];
  for (const [cx, cy, a0] of c) for (let i = 0; i <= n; i++) { const a = a0 + Math.PI / 2 * i / n; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return out;
}
function heartPts(cx, cy, w, n = 60) {
  const k = w / 32, pts = [];
  for (let i = 0; i < n; i++) { const t = TAU * i / n; pts.push([16 * k * Math.sin(t) ** 3, -k * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]); }
  const b = box(pts);
  return pts.map(([x, y]) => [cx + x - (b.x0 + b.x1) / 2, cy + y - (b.y0 + b.y1) / 2]);
}
const box = pts => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 }; };
function bez(p0, p1, p2, p3, n = 16) {
  const out = [];
  for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; out.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]); }
  return out;
}
// a line of width w along points (quads and round joints)
function stroke(pts, w) {
  const ds = [], a = w / 2;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], l = Math.hypot(x1 - x0, y1 - y0) || 1e-6, nx = -(y1 - y0) / l * a, ny = (x1 - x0) / l * a;
    ds.push(poly([[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]]), disc(x0, y0, a, 12));
  }
  const [xe, ye] = pts[pts.length - 1]; ds.push(disc(xe, ye, a, 12));
  return ds;
}
const arc = (cx, cy, r, a0, a1, n = 16) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
function starPts(cx, cy, r, k = 0.45, n = 5) { return Array.from({ length: 2 * n }, (_, i) => { const a = -Math.PI / 2 + Math.PI * i / n, rr = i % 2 ? r * k : r; return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)]; }); }

// ---------------------------------------------------------------- the shaped ends
// Each is drawn with its left side on the ruler's right end (x = 0 here) and the ruler 0..H tall; s = H / 34.
// Returns { add: outline pieces to join to the ruler, eng: engraving, hole: [x, y] }.
const HOLE_R = 2.6;
function shipEnd(s) {
  const P = (x, y) => [x * s, y * s];
  const add = [
    poly([P(-4, 20), P(44, 20), P(37, 34), P(2, 34)]),               // hull
    rectD(19 * s, -22 * s, 22.5 * s, 21 * s),                        // mast
    poly([P(22, -20), P(22, 17), P(41, 17)]),                          // big sail
    poly([P(20, -14), P(20, 17), P(4, 17)]),                           // small sail
    poly([P(22, -22.5), P(31, -19.5), P(22, -16.5)]),                  // flag
  ];
  const eng = [
    ...stroke([P(20.75, -18), P(20.75, 16)], 0.6 * s),               // the mast between the sails
    ...[12, 22, 32].map(x => ringD(x * s, 26.5 * s, 2.4 * s, 1.5 * s, 24)),
    ...stroke([P(1, 30.5), P(40, 30.5)], 0.7 * s),                     // a line along the hull
    ...stroke(bez(P(8, 15), P(11, 8), P(14, 4), P(18, -9), 10), 0.6 * s), // a seam on the small sail
  ];
  return { add, eng, hole: [28 * s, 8 * s] };
}
function owlEnd(s) {
  const P = (x, y) => [x * s, y * s];
  const add = [ell(20 * s, 12 * s, 20 * s, 22 * s),
    poly([P(4, -2), P(8, -15), P(16, -7)]), poly([P(36, -2), P(32, -15), P(24, -7)]),  // ear tufts
    ell(14 * s, 33 * s, 4.5 * s, 2.6 * s), ell(26 * s, 33 * s, 4.5 * s, 2.6 * s)];      // feet
  const eng = [
    ...[12.5, 27.5].flatMap(x => [ringD(x * s, 6 * s, 6 * s, 4.4 * s), disc(x * s, 6.5 * s, 2.2 * s, 24)]),
    poly([P(18, 10.5), P(22, 10.5), P(20, 15)]),                       // beak
    ...[[-1, 2], [1, 38]].flatMap(([d, x]) => stroke(arc(x * s, 22 * s, 11 * s, d < 0 ? -0.5 : Math.PI - 0.6, d < 0 ? 0.6 : Math.PI + 0.5, 12), 0.8 * s)), // wings
  ];
  // little feather scallops on the belly
  for (const [row, n] of [[19, 3], [23.5, 4], [28, 3]]) for (let i = 0; i < n; i++) {
    const x = 20 + (i - (n - 1) / 2) * 5.2;
    eng.push(...stroke(arc(x * s, row * s, 2.2 * s, 0.15, Math.PI - 0.15, 8), 0.6 * s));
  }
  return { add, eng, hole: [20 * s, -3 * s] };
}
function rocketEnd(s) {
  const P = (x, y) => [x * s, y * s];
  const nose = [...bez(P(26, 5), P(36, 5), P(44, 10), P(50, 17), 14), ...bez(P(50, 17), P(44, 24), P(36, 29), P(26, 29), 14).slice(1)];
  const add = [poly([P(-3, 5), P(26, 5), ...nose.slice(1, -1), P(26, 29), P(-3, 29)]),
    poly([P(0, 6), P(12, 6), P(2, -7), P(-2, -7)]),            // top fin
    poly([P(0, 28), P(12, 28), P(2, 41), P(-2, 41)])];         // bottom fin
  const eng = [ringD(17 * s, 17 * s, 6 * s, 4.4 * s), disc(17 * s, 17 * s, 2.6 * s, 24),
    ...stroke([P(25.5, 6.5), P(25.5, 27.5)], 0.7 * s), ...stroke([P(4, 6.5), P(4, 27.5)], 0.7 * s)];
  return { add, eng, hole: [36.5 * s, 17 * s] };
}
function flowerD(cx, cy, r, petals = 6, rot = 0) {
  const pr = r * 0.45, pd = r - pr;
  return [disc(cx, cy, pd + pr * 0.2, 32), ...Array.from({ length: petals }, (_, i) => { const a = rot + TAU * i / petals; return disc(cx + pd * Math.cos(a), cy + pd * Math.sin(a), pr, 32); })];
}
function flowersEnd(s) {
  const big = [20 * s, 17 * s, 16.5 * s], small1 = [34 * s, 3 * s, 9.5 * s], small2 = [3 * s, -4.5 * s, 9 * s];
  const add = [...flowerD(...big, 6), ...flowerD(...small1, 5, 0.3), ...flowerD(...small2, 5, -0.2),
    ell(36 * s, 25 * s, 7 * s, 3.4 * s, -0.5),                 // a leaf
    rectD(-3 * s, 7 * s, 18 * s, 27 * s)];                        // joins the big flower to the ruler
  const eng = [ringD(big[0], big[1], 6.2 * s, 4.8 * s), ringD(small1[0], small1[1], 3 * s, 1.9 * s, 24), ringD(small2[0], small2[1], 3 * s, 1.9 * s, 24),
    ...stroke([[31.5 * s, 27.5 * s], [41 * s, 22.5 * s]], 0.6 * s)];
  // a vein in each big petal
  for (let i = 0; i < 6; i++) { const a = TAU * (i + 0.5) / 6; eng.push(...stroke([[big[0] + 8.4 * s * Math.cos(a), big[1] + 8.4 * s * Math.sin(a)], [big[0] + 13.6 * s * Math.cos(a), big[1] + 13.6 * s * Math.sin(a)]], 0.6 * s)); }
  return { add, eng, hole: [big[0], big[1]] };
}
function butterflyD(cx, cy, k) {
  const add = [ell(cx - 9 * k, cy - 8 * k, 10.5 * k, 8 * k, 0.5), ell(cx + 9 * k, cy - 8 * k, 10.5 * k, 8 * k, -0.5),
    ell(cx - 7 * k, cy + 8 * k, 7.5 * k, 6 * k, -0.55), ell(cx + 7 * k, cy + 8 * k, 7.5 * k, 6 * k, 0.55),
    ell(cx, cy, 2.6 * k, 13 * k),
    ...stroke(bez([cx - 0.8 * k, cy - 11 * k], [cx - 2 * k, cy - 16 * k], [cx - 4 * k, cy - 19 * k], [cx - 6.5 * k, cy - 21 * k], 8), 2.4 * Math.max(k, 0.9)),
    ...stroke(bez([cx + 0.8 * k, cy - 11 * k], [cx + 2 * k, cy - 16 * k], [cx + 4 * k, cy - 19 * k], [cx + 6.5 * k, cy - 21 * k], 8), 2.4 * Math.max(k, 0.9)),
    disc(cx - 6.5 * k, cy - 21 * k, 2.2 * Math.max(k, 0.9), 16), disc(cx + 6.5 * k, cy - 21 * k, 2.2 * Math.max(k, 0.9), 16)];
  const ringOn = (x, y, r) => ringD(cx + x * k, cy + y * k, r * k, r * k * 0.66, 24);
  const eng = { left: ringOn(-10, -9, 3.6), right: ringOn(10, -9, 3.6), low: [ringOn(-8, 9.5, 2.4), ringOn(8, 9.5, 2.4)],
    body: stroke([[cx, cy - 9 * k], [cx, cy + 10 * k]], 0.5 * k) };
  return { add, eng };
}
function butterfliesEnd(s) {
  const a = butterflyD(22 * s, 16 * s, 1.15 * s), b = butterflyD(45 * s, -5 * s, 0.6 * s);
  // the hole is in the big one's upper left wing; the small one sits on its upper right wing
  return { add: [...a.add, ...b.add], eng: [a.eng.right, ...a.eng.low, ...a.eng.body, b.eng.left, b.eng.right], hole: [11.6 * s, 6.8 * s] };
}
function planetsEnd(s) {
  const cx = 17 * s, cy = 17 * s, R = 15 * s, tilt = -0.32;
  const add = [disc(cx, cy, R, 64), ell(cx, cy, 27 * s, 6.5 * s, tilt, 64), disc(28 * s, 3 * s, 6 * s, 32), poly(starPts(29 * s, 29 * s, 7 * s, 0.5)), rectD(-3 * s, 8 * s, 8 * s, 26 * s)];
  // the ring crossing the planet, and the planet's bands
  const ringLine = (rx, ry) => stroke([...ellPts(cx, cy, rx, ry, tilt, 72), ellPts(cx, cy, rx, ry, tilt, 72)[0]], 0.7 * s);
  const eng = [...ringLine(23 * s, 4.2 * s),
    ringD(28 * s, 3 * s, 2.2 * s, 1.3 * s, 20)];
  return { add, eng, hole: [cx, cy - 8.5 * s] };
}
function roundEnd(s, H) { return { add: [disc(0, H / 2, H / 2, 64)], eng: [], hole: [H * 0.24, H / 2] }; }
const ENDS = { ship: shipEnd, owl: owlEnd, rocket: rocketEnd, flowers: flowersEnd, butterflies: butterfliesEnd, planets: planetsEnd };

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
function fitInto(r, x0, y0, x1, y1) {
  const k = Math.min((x1 - x0) / r.b.w, (y1 - y0) / r.b.h);
  return { ds: moveD(r.d, (x0 + x1) / 2 - (r.b.x0 + r.b.w / 2) * k, (y0 + y1) / 2 - (r.b.y0 + r.b.h / 2) * k, k), w: r.b.w * k, h: r.b.h * k };
}

// ---------------------------------------------------------------- the ruler
// The scale: the 0 mark is ZERO mm in from the left end; ticks hang down from the top edge.
export const RULER_TICKS = { mm: 3, half: 4.8, cm: 7, w: 0.25, zero: 7 };

export async function rulerParts(o, ctx = {}) {
  const notes = [], warnings = [], steps = [];
  const len = [15, 20, 30].includes(+o.length) ? +o.length : 20;
  const theme = RULER_THEMES[o.theme] ? o.theme : 'owl';
  const two = o.layers === 'two';
  const H = Math.max(28, Math.min(45, +o.width || 34)), s = H / 34;
  const name = String(o.name ?? '').trim();
  const hearts = o.hearts !== false;
  const T = RULER_TICKS, L = len * 10, Lb = T.zero + L + 7; // the ruler's straight body, 0..Lb by 0..H

  // ---- outline: the body with round corners on the left, then the shaped end on the right
  const end = theme === 'round' ? roundEnd(s, H) : ENDS[theme](s);
  const mv = ds => moveD(ds, Lb, 0);
  const outline = [poly(roundRectPts(0, 0, Lb + 3, H, 3)), ...mv(end.add)].map(sameWay);
  const hole = [Lb + end.hole[0], end.hole[1]];
  const holeD = disc(hole[0], hole[1], HOLE_R, 40);

  // ---- the scale: one tick each mm, exact, as thin bars from the top edge
  const ticks = [];
  for (let i = 0; i <= L; i++) {
    const x = T.zero + i, h = i % 10 === 0 ? T.cm : i % 5 === 0 ? T.half : T.mm;
    ticks.push(`M${f(x - T.w / 2)} 0H${f(x + T.w / 2)}V${f(h)}H${f(x - T.w / 2)}Z`);
  }
  // numbers under the cm ticks
  const eng = [], digitH = Math.min(3.6, H * 0.105), numTop = T.cm + 1.2;
  const zero = await shapeText(ctx, '0', 'poppins', notes);
  if (zero) {
    const k = digitH / zero.b.h;
    for (let c = 0; c <= len; c++) {
      const r = c === 0 ? zero : await shapeText(ctx, String(c), 'poppins', notes); if (!r) continue;
      const w = r.b.w * k;
      eng.push(...moveD(r.d, T.zero + c * 10 - w / 2 - r.b.x0 * k, numTop - r.b.y0 * k, k));
    }
    const cm = await shapeText(ctx, 'cm', 'poppins', notes);
    if (cm) { const k2 = digitH * 0.55 / cm.b.h; eng.push(...moveD(cm.d, T.zero + 5 - cm.b.w * k2 / 2 - cm.b.x0 * k2, numTop + digitH * 0.45 - cm.b.y0 * k2, k2)); }
  }
  const numBottom = numTop + digitH;

  // ---- the name, with little hearts beside it
  const nameEng = [], nameCut = [];
  const gapTop = two ? 3.2 : 2.2, ny0 = numBottom + gapTop, ny1 = H - (two ? 3.6 : 3), nx0 = T.zero + 2, nx1 = Lb - 4;
  const bh = ny1 - ny0;
  let nameBox = null;
  if (name) {
    const r = await shapeText(ctx, name, o.font || 'lobster', notes);
    if (r) {
      const hw = hearts ? bh * 0.5 : 0, reserve = hearts ? 2 * (hw * 1.75 + 3) : 0;
      // the name no taller than the band and no wider than about five times its height (a long name gets smaller)
      const maxW = Math.min(nx1 - nx0 - reserve, bh * 6.5);
      const cx = (nx0 + nx1) / 2;
      const fit = fitInto(r, cx - maxW / 2, ny0, cx + maxW / 2, ny1);
      nameBox = { x0: cx - fit.w / 2, x1: cx + fit.w / 2 };
      (two ? nameCut : nameEng).push(...fit.ds);
      if (hearts) {
        const ym = (ny0 + ny1) / 2;
        for (const side of [-1, 1]) {
          const edge = side < 0 ? nameBox.x0 - 3 : nameBox.x1 + 3;
          const big = heartPts(edge + side * hw / 2, ym - bh * 0.12, hw), small = heartPts(edge + side * (hw + 2.6 + hw * 0.3), ym + bh * 0.18, hw * 0.6);
          (two ? nameCut : nameEng).push(poly(big), poly(small));
        }
      }
      if (fit.h < bh * 0.55) notes.push('The name is long, so it is set smaller: a shorter name (or a longer ruler) makes it bigger.');
    }
  } else warnings.push('Type a name for the ruler.');

  // ---- pieces (moved so the outline starts at 0, 0)
  const ob = bboxOf(outline), dx = -ob.x0, dy = -ob.y0;
  const at = ds => moveD(ds, dx, dy);
  const W = f(ob.w), Hh = f(ob.h);
  const themeLabel = RULER_THEMES[theme].toLowerCase();
  const top = {
    name: two ? 'top' : 'ruler', label: two ? `Top layer: ${len} cm ruler, name cut through` : `${len} cm name ruler, ${themeLabel} end`,
    w: W, h: Hh, cut: at([holeD]), cutUnion: at(outline), cutArt: two ? at(nameCut) : [],
    eng: at([...eng, ...nameEng, ...mv(end.eng)]), engExact: [at(ticks).join('')], score: [], res: 14, main: true,
    hang: [hole[0] + dx, hole[1] + dy], scale: { zero: T.zero + dx, top: dy, mm: L },
  };
  const parts = [top];
  if (two) parts.push({ name: 'back', label: 'Backing layer (plain, coloured)', w: W, h: Hh, cut: at([holeD]), cutUnion: at(outline), eng: [], score: [], res: 14 });

  notes.push(`${len} cm ruler, ${f1(ob.w)} × ${f1(ob.h)} mm. The 0 mark is ${T.zero} mm from the left end; every mm is marked, with longer marks at 5 mm and each cm.`,
    'Measure the first ruler against a real one: if the marks are off, check your laser\'s steps per mm before cutting more.');
  if (name && scriptOf(name) !== 'Latn') notes.push('Check the spelling of the typed name before cutting.');
  if (two) {
    notes.push('The small middles of letters like a, e and o fall out of the top layer: keep them and glue them back on the backing.');
    steps.push('Cut the backing from coloured acrylic or card, or paint a wood backing in a bright colour before gluing.',
      'Glue the top layer onto the backing, lining up the outline and the hanging hole. Press it flat under a book until dry.',
      'Glue the little letter middles back in their places on the backing.');
  }
  steps.push('Thread a ribbon through the hole to hang it, or keep it in a pencil case.');
  const sizeText = `${len} cm name ruler, ${f1(ob.w)} × ${f1(ob.h)} mm${two ? ', 2 layers' : ''}`;
  const view = two ? { layout: [{ name: 'back', x: 0, y: 0 }, { name: 'top', x: 0, y: 0 }] } : null;
  return { parts, notes, warnings, steps, sizeText, title: 'Name ruler', ...(view ? { view } : {}) };
}
