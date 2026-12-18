// Office stands: eight desk pieces that slot together, our own designs made here in code (nothing traced).
//  phone:     phone stand, two side pieces joined by two bars, the name engraved on the front bar
//  tablet:    the same, bigger, for a tablet or a book
//  laptop:    laptop riser, two long sloped sides joined by two bars, with a front stop
//  cards:     business card holder: a base, a low front with the name and a tall back with a picture
//  nameplate: desk name plate standing in a slotted base (name and a second line, a picture on the left)
//  pencup:    pen and pencil cup with finger joints, the name on the front
//  headphone: headphone stand, two pieces that cross (half-lap slots), the name down the post
//  bookends:  a pair of bookends, each an upright plate slotted into a base
// Each side or plate can carry a picture: a window cut through (tooth, heart, star) or an engraved one.
// officeParts() returns raw project parts for finishProject() in core/projects.js.
import { parsePath, transformCmds, cmdsToD } from './geom.js';
import { bboxOf } from './text.js';
import { HT_HELPERS } from './hearttree.js';
import { MOTIFS } from './motifs.js';
import { fingerBox } from './templates.js';

const { shapeText, fitInto, roundRectPts, poly, rectD } = HT_HELPERS;

export const OF_DESIGNS = {
  phone: 'Phone stand',
  tablet: 'Tablet or book stand',
  laptop: 'Laptop riser',
  cards: 'Business card holder',
  nameplate: 'Desk name plate',
  pencup: 'Pen and pencil cup',
  headphone: 'Headphone stand',
  bookends: 'Bookends (a pair)',
};
export const OF_DECO = {
  none: 'No picture',
  tooth: 'Tooth window (cut through)',
  heart: 'Heart window (cut through)',
  star: 'Star window (cut through)',
  etooth: 'Engraved tooth',
  eflower: 'Engraved flower',
  esun: 'Engraved sun',
  edove: 'Engraved dove',
  eleaf: 'Engraved leafy branch',
};
// ready words and sizes for each design (the user can change any of them)
export const OF_WORDS = {
  phone: { width: 62, line1: 'Dr. Saleem', line2: '', deco: 'tooth', size: 110, slot: 13, angle: 65 },
  tablet: { width: 140, line1: 'Saleem Andraws', line2: '', deco: 'heart', size: 170, slot: 16, angle: 65 },
  laptop: { width: 220, line1: 'Doctor Saleem Andraws', line2: '', deco: 'tooth', size: 240, slot: 0, angle: 15 },
  cards: { line1: 'Dr. Saleem Andraws', line2: 'Dental Clinic', deco: 'tooth', size: 100, slot: 20, angle: 0 },
  nameplate: { line1: 'Dr. Saleem Andraws', line2: 'Dentist', deco: 'etooth', size: 220, slot: 0, angle: 0 },
  pencup: { line1: 'Saleem', line2: '', deco: 'star', size: 100, slot: 0, angle: 0 },
  headphone: { line1: 'Saleem', line2: '', deco: 'none', size: 260, slot: 0, angle: 0 },
  bookends: { line1: 'Read more', line2: '', deco: 'heart', size: 150, slot: 0, angle: 0 },
};
// what the Size box means for each design, and its limits (everything stays inside the 400 mm bed)
export const OF_SIZE = {
  phone: ['Height of the back (mm)', 80, 160], tablet: ['Height of the back (mm)', 120, 240], laptop: ['Length (mm)', 180, 330],
  cards: ['Width (mm)', 80, 160], nameplate: ['Width (mm)', 140, 360], pencup: ['Height (mm)', 70, 160],
  headphone: ['Height (mm)', 200, 330], bookends: ['Height (mm)', 110, 220],
};

const f1 = v => Math.round(v * 10) / 10;
const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const xf = (ds, m) => ds.map(d => cmdsToD(transformCmds(parsePath(d), m)));
const inPoly = (pts, x, y) => { let r = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) r = !r; } return r; };
const edgeDist = (pts, x, y) => { let d = Infinity; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [ax, ay] = pts[j], [bx, by] = pts[i], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)); d = Math.min(d, Math.hypot(x - ax - t * dx, y - ay - t * dy)); } return d; };
// a rounded corner: replace point i of a closed polygon by a small arc of radius r
function roundCorners(pts, r, only = null, n = 8) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], a = pts[(i - 1 + pts.length) % pts.length], b = pts[(i + 1) % pts.length];
    if (only && !only.includes(i)) { out.push(p); continue; }
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), rr = Math.min(r, la * 0.45, lb * 0.45);
    const pa = [p[0] + (a[0] - p[0]) / la * rr, p[1] + (a[1] - p[1]) / la * rr], pb = [p[0] + (b[0] - p[0]) / lb * rr, p[1] + (b[1] - p[1]) / lb * rr];
    for (let k = 0; k <= n; k++) { const s = k / n, u = 1 - s; out.push([u * u * pa[0] + 2 * u * s * p[0] + s * s * pb[0], u * u * pa[1] + 2 * u * s * p[1] + s * s * pb[1]]); }
  }
  return out;
}
// a rectangle of size L x W centred on (cx, cy), its long side along angle a
function rotRect(cx, cy, L, W, a) {
  const c = Math.cos(a), s = Math.sin(a), u = [c * L / 2, s * L / 2], v = [-s * W / 2, c * W / 2];
  return [[cx - u[0] - v[0], cy - u[1] - v[1]], [cx + u[0] - v[0], cy + u[1] - v[1]], [cx + u[0] + v[0], cy + u[1] + v[1]], [cx - u[0] + v[0], cy - u[1] + v[1]]];
}
const rectPts = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

// one line of words fitted in a box (engraved); returns the fit or null
async function words(eng, s, font, box, ctx, notes, maxH = Infinity) {
  s = String(s || '').trim(); if (!s) return null;
  const r = await shapeText(ctx, s, font, notes); if (!r) return null;
  const fit = fitInto(r, box[0], box[1], box[2], box[3], maxH);
  eng.push(...fit.ds);
  return fit;
}
// the picture: a window (cut) or an engraving, fitted in a square of side `side` centred on (cx, cy)
function picture(part, deco, cx, cy, side, engOnly = false) {
  if (!deco || deco === 'none' || side < 14) return false;
  const win = ['tooth', 'heart', 'star'].includes(deco), key = win ? deco : { etooth: 'tooth', eflower: 'flower', esun: 'sun', edove: 'dove', eleaf: 'leafbranch' }[deco];
  const m = MOTIFS[key]; if (!m) return false;
  const b = bboxOf(m.d), k = side / Math.max(b.w, b.h);
  const ds = xf(m.d, [k, 0, 0, k, cx - (b.x0 + b.w / 2) * k, cy - (b.y0 + b.h / 2) * k]);
  (win && !engOnly ? part.cut : part.eng).push(...ds);
  return true;
}
// the biggest free circle inside an outline, away from the given keep-out points (x, y, radius)
function freeSpot(pts, keep, step = 2) {
  const b = { x0: Math.min(...pts.map(p => p[0])), x1: Math.max(...pts.map(p => p[0])), y0: Math.min(...pts.map(p => p[1])), y1: Math.max(...pts.map(p => p[1])) };
  let best = { r: 0, x: 0, y: 0 };
  for (let y = b.y0 + step; y < b.y1; y += step) for (let x = b.x0 + step; x < b.x1; x += step) {
    if (!inPoly(pts, x, y)) continue;
    let r = edgeDist(pts, x, y);
    for (const [kx, ky, kr] of keep) r = Math.min(r, Math.hypot(x - kx, y - ky) - kr);
    if (r > best.r) best = { r, x, y };
  }
  return best;
}
// a hole fits where all its corners stay `pad` mm inside the outline
const holeFits = (pts, rect, pad) => rect.every(([x, y]) => inPoly(pts, x, y) && edgeDist(pts, x, y) >= pad);

// ================================================================ the parts
export async function officeParts(opts = {}, ctx = {}) {
  const design = OF_DESIGNS[opts.design] ? opts.design : 'phone';
  const t = clamp(+opts.t || 3, 1.5, 8), kerf = opts.kerf ?? 0.1;
  const W0 = OF_WORDS[design], [, smin, smax] = OF_SIZE[design];
  const size = clamp(+opts.size || W0.size, smin, smax);
  const notes = [], warnings = [], steps = [];
  const o = { design, t, kerf, size, notes, warnings, steps, ctx,
    line1: String(opts.line1 ?? '').trim(), line2: String(opts.line2 ?? '').trim(),
    deco: OF_DECO[opts.deco] ? opts.deco : 'none', font: opts.font || 'cinzel', font2: opts.font2 || 'poppins',
    slot: +opts.slot || W0.slot, angle: +opts.angle || W0.angle, width: +opts.width || 0 };
  if (+opts.size && +opts.size !== size) notes.push(`The size is kept between ${smin} and ${smax} mm for this design, so it fits the 400 mm bed.`);
  const r = await ({ phone: sideStand, tablet: sideStand, laptop: sideStand, cards, nameplate, pencup, headphone, bookends })[design](o);
  for (const p of r.parts) if (p.w > 400 || p.h > 400) warnings.push(`A piece is ${p.w} × ${p.h} mm, bigger than the 400 × 400 mm bed: choose a smaller size.`);
  notes.push(`Cut every piece from ${f1(t)} mm wood. The slots are drawn for ${f1(t)} mm wood with a ${f1(kerf)} mm kerf: if your wood is thicker or thinner, change the wood thickness first.`);
  if (o.line1 || o.line2) notes.push('Check the spelling of every line before cutting, above all words typed in Arabic or Sureth.');
  steps.push(...r.steps);
  return { parts: r.parts, notes: [...notes, ...(r.notes || [])], warnings, steps: [...new Set(steps)], sizeText: r.sizeText, view: r.view, title: OF_DESIGNS[design] };
}

// ---------------------------------------------------------------- two sides joined by bars (phone, tablet, laptop)
// The side outline is worked out with y up (0 = the desk), then turned the right way for the file.
async function sideStand(o) {
  const { design, t, kerf, size, notes, ctx } = o;
  const sh = 4, cut0 = t + 0.15 - kerf;
  let prof, G, bars, what, devNote;
  if (design === 'laptop') {
    const L = size, Hf = 32, lip = 10, lipT = 10, a = clamp(o.angle, 8, 22) * DEG, Hb = Hf + (L - lipT - 14) * Math.tan(a);
    G = clamp(o.width || 220, 160, 300);
    prof = roundCorners([[0, 0], [0, Hf + lip], [lipT, Hf + lip], [lipT + 3, Hf], [L - 14, Hb], [L, Hb - 4], [L, 0]], 6, [1, 2, 4, 5]);
    bars = [{ x: 30, y: 18, len: 26 }, { x: L - 34, y: Math.min(Hb * 0.45, 42), len: Math.min(40, Hb * 0.55) }];
    what = `laptop riser, ${f1(o.angle)}° slope`;
    devNote = `The laptop sits on the sloped tops; the stop at the front keeps it from sliding. The sides stand ${f1(G)} mm apart inside.`;
  } else {
    const big = design === 'tablet', H = size, k = H / (big ? 170 : 110);
    const lipT = (big ? 11 : 9) * Math.sqrt(k), lipUp = (big ? 14 : 10) * Math.sqrt(k), ledgeY = (big ? 34 : 26) * Math.sqrt(k), dev = clamp(o.slot, 6, 30);
    const th = clamp(o.angle, 50, 80) * DEG, P0 = [lipT + dev, ledgeY], s = (H - ledgeY) / Math.sin(th), top = [P0[0] + s * Math.cos(th), H];
    const topW = big ? 14 : 12, back = [top[0] + topW, H], L = back[0] + H * 0.42;
    G = clamp(o.width || (big ? 140 : 62), big ? 90 : 45, big ? 260 : 120);
    prof = roundCorners([[0, 0], [0, ledgeY + lipUp], [lipT, ledgeY + lipUp], [lipT, ledgeY], P0, top, back, [L, 0]], 4, [1, 2, 5, 6, 7]);
    bars = [{ x: (lipT + dev) / 2, y: ledgeY / 2, len: Math.min(ledgeY - 6, big ? 28 : 20) }, { x: L * 0.72, y: big ? 26 : 20, len: big ? 36 : 28 }];
    what = design === 'tablet' ? `tablet stand, ${f1(o.angle)}° lean, ${f1(dev)} mm slot` : `phone stand, ${f1(o.angle)}° lean, ${f1(dev)} mm slot`;
    devNote = design === 'tablet' ? `The tablet rests on the two ledges and leans back at ${f1(o.angle)}°. The slot is ${f1(dev)} mm deep: make it bigger for a thick case. The sides stand ${f1(G)} mm apart inside.` : `The phone rests on the two ledges and leans back at ${f1(o.angle)}°. The slot is ${f1(dev)} mm deep: make it bigger for a thick case. The sides stand ${f1(G)} mm apart inside.`;
  }
  // move the back bar forward until its hole sits well inside the outline
  for (const b of bars) {
    for (let i = 0; i < 120; i++) { const rr = rotRect(b.x, b.y, cut0, b.len - 2 * sh + 4, 0); if (holeFits(prof, rr, 3.5)) break; b.x += b.x > 60 ? -2 : 0.5; b.y += 0.3; }
  }
  const Hs = Math.max(...prof.map(p => p[1])), Ls = Math.max(...prof.map(p => p[0]));
  const flip = pts => pts.map(([x, y]) => [x, Hs - y]);
  const side = (name, label) => ({ name, label, w: f1(Ls), h: f1(Hs), cut: [poly(flip(prof))], eng: [], score: [] });
  const A = side('left', 'Left side'), B = side('right', 'Right side');
  const holes = bars.map(b => flip(rotRect(b.x, b.y, b.len - 2 * sh + 0.2 - kerf, cut0, Math.PI / 2)));
  for (const h of holes) { A.cut.push(poly(h)); B.cut.push(poly(h)); }
  // a picture in the free middle of each side (mirror-same, so the pair matches)
  const spot = freeSpot(prof, bars.map(b => [b.x, b.y, b.len / 2 + 6]));
  const sideP = Math.min(spot.r * 1.25, design === 'laptop' ? 70 : 60);
  if (o.deco !== 'none' && sideP >= 14) { picture(A, o.deco, spot.x, Hs - spot.y, sideP); picture(B, o.deco, spot.x, Hs - spot.y, sideP); }
  else if (o.deco !== 'none') notes.push('The sides are too small for a picture at this size.');
  // the bars: tabs at both ends go through the sides, shoulders keep the sides square
  const T = t + 1, parts = [A, B];
  for (const [i, b] of bars.entries()) {
    const len = b.len, Wb = G + 2 * T;
    const pts = [[0, sh], [T, sh], [T, 0], [T + G, 0], [T + G, sh], [Wb, sh], [Wb, len - sh], [T + G, len - sh], [T + G, len], [T, len], [T, len - sh], [0, len - sh]];
    const bar = { name: i ? 'backbar' : 'frontbar', label: i ? 'Back bar' : 'Front bar (with the name)', w: f1(Wb), h: f1(len), cut: [poly(pts)], eng: [], score: [] };
    if (!i) {
      const two = o.line1 && o.line2 && len >= 22, x0 = T + 5, x1 = T + G - 5;
      if (two) { await words(bar.eng, o.line1, o.font, [x0, 2.5, x1, len * 0.58], ctx, notes); await words(bar.eng, o.line2, o.font2, [x0, len * 0.62, x1, len - 2.5], ctx, notes); }
      else await words(bar.eng, o.line1 || o.line2, o.line1 ? o.font : o.font2, [x0, 3, x1, len - 3], ctx, notes);
    }
    parts.push(bar);
  }
  notes.push(devNote);
  const steps = ['Engrave, then cut all pieces.', 'Push the tabs of both bars through the slots of one side, the front bar (with the name) at the front.', 'Put the other side on the free tabs and press it home. A drop of wood glue in each slot keeps it firm.'];
  // 3D look: x across, y towards us, z up
  const D = Ls, face = (name, x, shade) => ({ name, o: [x, D, Hs], u: [0, -1, 0], v: [0, 0, -1], shade });
  const barFace = (i, b) => ({ name: i ? 'backbar' : 'frontbar', o: [-1, D - b.x - t / 2, b.y + b.len / 2], u: [1, 0, 0], v: [0, 0, -1], shade: i ? 0.25 : 0 });
  const view = { kind: 'iso', az: 34, el: 20, t, floor: [[-T, 0], [G + 2 * t + T, 0], [G + 2 * t + T, D], [-T, D]], faces: [face('left', 0, 0.2), barFace(1, bars[1]), barFace(0, bars[0]), face('right', G + t, 0.08)] };
  return { parts, steps, view, sizeText: `${f1(Ls)} × ${f1(Hs)} mm sides, ${f1(G + 2 * t)} mm wide ` + what };
}

// ---------------------------------------------------------------- plates standing in a slotted base
function tabbedPlate(name, label, w, h, t, tabs, shape = 'rounded') {
  // outline with y down: rounded or arched top, flat bottom with tabs under it (the tabs go into the base)
  const pts = [], n = 10;
  if (shape === 'arch') {
    const ah = Math.min(w / 2, h * 0.5), m = 40;
    for (let i = 0; i <= m; i++) { const a = Math.PI + Math.PI * i / m; pts.push([w / 2 + w / 2 * Math.cos(a), ah + ah * Math.sin(a)]); }
  } else {
    const R = Math.min(8, w * 0.08, h * 0.2);
    for (let i = 0; i <= n; i++) { const a = Math.PI + Math.PI / 2 * i / n; pts.push([R + R * Math.cos(a), R + R * Math.sin(a)]); }
    for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + Math.PI / 2 * i / n; pts.push([w - R + R * Math.cos(a), R + R * Math.sin(a)]); }
  }
  pts.push([w, h]);
  for (const cx of [...tabs].sort((p, q) => q - p)) { const hw = tabs.tw / 2; pts.push([cx + hw, h], [cx + hw, h + t], [cx - hw, h + t], [cx - hw, h]); }
  pts.push([0, h]);
  return { name, label, w: f1(w), h: f1(h + t), cut: [poly(pts)], eng: [], score: [] };
}
function slottedBase(name, label, w, d, rows, t, kerf, tw) {
  const cut = [poly(roundRectPts(0, 0, w, d, 6, 8))];
  for (const { y, xs } of rows) for (const cx of xs) cut.push(rectD(cx - (tw + 0.5 - kerf) / 2, y - (t + 0.2 - kerf) / 2, cx + (tw + 0.5 - kerf) / 2, y + (t + 0.2 - kerf) / 2));
  return { name, label, w: f1(w), h: f1(d), cut, eng: [], score: [] };
}
const tabsAt = (xs, tw) => Object.assign(xs, { tw });

async function cards(o) {
  const { t, kerf, size, notes, ctx } = o;
  const W = size, gap = clamp(o.slot, 10, 40), tw = Math.min(24, W * 0.22), xs = [W * 0.22, W * 0.78];
  const frontH = 22, backH = 82, D = 12 + gap + t + 14;
  const front = tabbedPlate('front', 'Front (with the name)', W, frontH, t, tabsAt([...xs], tw));
  const back = tabbedPlate('back', 'Back', W, backH, t, tabsAt([...xs], tw), 'arch');
  const base = slottedBase('base', 'Base with two slots', W + 8, D, [{ y: 9, xs: xs.map(x => x + 4) }, { y: 9 + gap + t, xs: xs.map(x => x + 4) }], t, kerf, tw);
  if (o.line1 && o.line2) { await words(front.eng, o.line1, o.font, [6, 2.5, W - 6, frontH * 0.58], ctx, notes); await words(front.eng, o.line2, o.font2, [10, frontH * 0.62, W - 10, frontH - 2.5], ctx, notes); }
  else await words(front.eng, o.line1 || o.line2, o.font, [6, 3, W - 6, frontH - 3], ctx, notes);
  // the picture sits in the arch, above where the cards stand (cards are 55 mm tall)
  const room = backH - 58;
  if (!picture(back, o.deco, W / 2, Math.max(room / 2 + 2, 14), Math.min(room - 2, W * 0.36))) if (o.deco !== 'none') notes.push('The back is too small for a picture at this size.');
  notes.push(`Cards stand between the front and the back: ${f1(gap)} mm holds about ${Math.round(gap / 0.35)} cards (85 × 55 mm).`);
  const view = { kind: 'iso', az: 28, el: 22, t, floor: [[0, 0], [W + 8, 0], [W + 8, D], [0, D]], faces: [
    { name: 'base', o: [0, 0, t], u: [1, 0, 0], v: [0, 1, 0], shade: 0.05 },
    { name: 'back', o: [4, D - 9 - gap - t / 2, backH + t], u: [1, 0, 0], v: [0, 0, -1], shade: 0.18 },
    { name: 'front', o: [4, D - 9 + t / 2, frontH + t], u: [1, 0, 0], v: [0, 0, -1] }] };
  return { parts: [front, back, base], view, sizeText: `${f1(W + 8)} × ${f1(D)} mm card holder, ${f1(backH + t)} mm tall`,
    steps: ['Engrave, then cut all pieces.', 'Push the back (with the arch) into the back slots of the base and the front (with the name) into the front slots.', 'A drop of wood glue in each slot keeps it firm. Stand your cards between them.'] };
}

async function nameplate(o) {
  const { t, kerf, size, notes, ctx } = o;
  const W = size, H = clamp(W * 0.3, 50, 100), tw = Math.min(30, W * 0.14), xs = [W * 0.2, W * 0.8];
  const plate = tabbedPlate('plate', 'Name plate', W, H, t, tabsAt([...xs], tw));
  // a fine engraved frame line, then the picture on the left and the two lines beside it
  const inset = 4.5, wl = 1;
  plate.eng.push(poly(roundRectPts(inset, inset, W - inset, H - inset, 5, 8)) + poly(roundRectPts(inset + wl, inset + wl, W - inset - wl, H - inset - wl, 4, 8).reverse()));
  let x0 = inset + 6;
  if (picture(plate, o.deco, x0 + (H - 2 * inset - 12) / 2, H / 2, H - 2 * inset - 14)) x0 += H - 2 * inset - 8;
  const x1 = W - inset - 6;
  if (o.line1 && o.line2) { await words(plate.eng, o.line1, o.font, [x0, inset + 6, x1, H * 0.62], ctx, notes); await words(plate.eng, o.line2, o.font2, [x0 + 6, H * 0.66, x1 - 6, H - inset - 6], ctx, notes); }
  else await words(plate.eng, o.line1 || o.line2, o.font, [x0, inset + 8, x1, H - inset - 8], ctx, notes);
  const BW = W + 16, BD = clamp(H * 0.55, 38, 60);
  const base = slottedBase('base', 'Base with two slots', BW, BD, [{ y: BD * 0.42, xs: xs.map(x => x + 8) }], t, kerf, tw);
  const view = { kind: 'stand', t, front: 'plate', base: 'base', tab: [f1(W / 2), f1(H)], slot: [f1(BW / 2), f1(BD * 0.42)] };
  return { parts: [plate, base], view, sizeText: `${f1(W)} × ${f1(H)} mm name plate, base ${f1(BW)} × ${f1(BD)} mm`,
    steps: ['Engrave, then cut both pieces.', 'Push the two tabs of the plate into the slots of the base, with the words facing you.', 'A drop of wood glue in each slot keeps it upright.'] };
}

async function bookends(o) {
  const { t, kerf, size, notes, ctx } = o;
  const H = size, W = clamp(H * 0.8, 90, 170), D = clamp(H * 0.7, 80, 150), tw = Math.min(26, W * 0.2), xs = [W * 0.2, W * 0.5, W * 0.8];
  const parts = [];
  for (const [i, side] of ['left', 'right'].entries()) {
    const plate = tabbedPlate('plate' + (i + 1), `Bookend ${i + 1} upright`, W, H, t, tabsAt([...xs], tw), 'arch');
    const pic = Math.min(W * 0.55, H * 0.42);
    picture(plate, o.deco, W / 2, W / 2 * 0.95 + 4, pic);
    if (o.line1) await words(plate.eng, o.line1, o.font, [W * 0.14, H * 0.72, W * 0.86, H * 0.9], ctx, notes);
    const base = slottedBase('base' + (i + 1), `Bookend ${i + 1} base`, W, D, [{ y: 8, xs }], t, kerf, tw);
    parts.push(plate, base);
  }
  const view = { kind: 'stand', t, front: 'plate1', base: 'base1', tab: [f1(W / 2), f1(H)], slot: [f1(W / 2), 8] };
  return { parts, view, sizeText: `pair of bookends, ${f1(W)} × ${f1(H)} mm, base ${f1(W)} × ${f1(D)} mm`,
    steps: ['Engrave, then cut all four pieces.', 'Push the three tabs of each upright into the slots at the back edge of its base and glue them.', 'Let the glue dry with the upright square to the base. The books stand on the base.'],
    notes: ['Glue is needed here: the books push on the uprights.'] };
}

async function pencup(o) {
  const { t, kerf, size, notes, ctx } = o;
  const Z = size, X = clamp(size * 0.75, 60, 110), Y = X;
  const b = fingerBox({ X, Y, Z, t, kerf, bottom: true, top: false });
  const part = (name, label, p) => ({ name, label, w: f1(p.w), h: f1(p.h), cut: [p.d], eng: [], score: [] });
  const front = part('front', 'Front (with the name)', b.front), back = part('back', 'Back', b.back), left = part('left', 'Left side', b.left), right = part('right', 'Right side', b.right), bottom = part('bottom', 'Bottom', b.bottom);
  const inner = X - 2 * t - 8;
  const has = picture(front, o.deco, X / 2, Z * 0.36, Math.min(inner, Z * 0.38));
  await words(front.eng, o.line1, o.font, [t + 5, has ? Z * 0.62 : Z * 0.3, X - t - 5, has ? Z * 0.84 : Z * 0.7], ctx, notes, has ? 22 : 34);
  if (o.line2) await words(back.eng, o.line2, o.font2, [t + 5, Z * 0.4, X - t - 5, Z * 0.6], ctx, notes);
  // small windows in the sides too, for a lighter look
  if (['tooth', 'heart', 'star'].includes(o.deco)) for (const s of [left, right]) picture(s, o.deco, Y / 2, Z * 0.36, Math.min(Y - 2 * t - 14, Z * 0.26));
  const view = { kind: 'iso', az: 30, el: 22, t, floor: [[0, 0], [X, 0], [X, Y], [0, Y]], faces: [
    { name: 'back', o: [0, t, Z], u: [1, 0, 0], v: [0, 0, -1], shade: 0.3 },
    { name: 'left', o: [t, Y, Z], u: [0, -1, 0], v: [0, 0, -1], shade: 0.35 },
    { name: 'front', o: [0, Y, Z], u: [1, 0, 0], v: [0, 0, -1] },
    { name: 'right', o: [X, Y, Z], u: [0, -1, 0], v: [0, 0, -1], shade: 0.16 }] };
  return { parts: [front, back, left, right, bottom], view, sizeText: `${f1(X)} × ${f1(Y)} × ${f1(Z)} mm pen cup`,
    steps: ['Engrave, then cut all five pieces.', 'Push the four walls into the bottom; the fingers lock the corners.', 'Glue the joints and press the corners square while it dries.'] };
}

async function headphone(o) {
  const { t, kerf, size, notes, ctx } = o;
  const H = size, Wf = clamp(H * 0.62, 130, 200), post = 44, saddle = clamp(H * 0.46, 100, 140), sT = 24, footH = 16;
  const c = Wf / 2, sw = t + 0.15 - kerf, sl = H / 2, n = 24;
  // the top is a gentle arch for the headband; the ends drop into a post, the post opens into a wide foot
  const arcY = x => sT - sT * 0.45 * Math.sqrt(Math.max(0, 1 - ((x - c) / (saddle / 2)) ** 2));
  const top = Array.from({ length: n + 1 }, (_, i) => { const x = c - saddle / 2 + saddle * i / n; return [x, arcY(x)]; });
  const archW = Wf * 0.5, archH = 8;
  const bot = Array.from({ length: 17 }, (_, i) => { const s = i / 16, x = c + archW / 2 - archW * s; return [x, H - archH * Math.sin(Math.PI * s)]; });
  const botY = x => H - archH * Math.sin(Math.PI * (c + archW / 2 - x) / archW);
  const right = [[c + saddle / 2, sT + 3], [c + post / 2 + 10, sT + 8], [c + post / 2, sT + 22], [c + post / 2, H - footH - 26], [c + post / 2 + 20, H - footH - 6], [Wf, H - footH], [Wf, H]];
  const left = [[0, H], [0, H - footH], [c - post / 2 - 20, H - footH - 6], [c - post / 2, H - footH - 26], [c - post / 2, sT + 22], [c - post / 2 - 10, sT + 8], [c - saddle / 2, sT + 3]];
  const xl = c - sw / 2, xr = c + sw / 2;
  // piece A: a slot from the top down to the middle; piece B: a slot from the bottom up to the middle
  const topA = [...top.filter(p => p[0] < xl), [xl, arcY(xl)], [xl, sl + 0.5], [xr, sl + 0.5], [xr, arcY(xr)], ...top.filter(p => p[0] > xr)];
  const botB = [...bot.filter(p => p[0] > xr), [xr, botY(xr)], [xr, sl - 0.5], [xl, sl - 0.5], [xl, botY(xl)], ...bot.filter(p => p[0] < xl)];
  const A = { name: 'pieceA', label: 'Piece A (slot from the top)', w: f1(Wf), h: f1(H), cut: [poly([...topA, ...right, ...bot, ...left])], eng: [], score: [] };
  const B = { name: 'pieceB', label: 'Piece B (slot from the bottom)', w: f1(Wf), h: f1(H), cut: [poly([...top, ...right, ...botB, ...left])], eng: [], score: [] };
  // the name runs down the post of piece A, under its slot; an engraved picture on piece B's post above its slot
  const s = o.line1 || o.line2;
  if (s) {
    const r = await shapeText(ctx, s, o.line1 ? o.font : o.font2, notes);
    if (r) { const L = H - footH - 32 - (sl + 6), Wp = post - 8; const fit = fitInto(r, 0, 0, L, Wp, Wp); A.eng.push(...xf(fit.ds, [0, 1, -1, 0, c + Wp / 2, sl + 6])); }
  }
  // the post is too narrow for a window, so a window picture is engraved there instead
  picture(B, o.deco, c, sT + 22 + (post - 8) / 2 + 4, post - 8, true);
  const view = { kind: 'iso', az: 24, el: 14, t, faces: [
    { name: 'pieceB', o: [0, c, H], u: [1, 0, 0], v: [0, 0, -1], shade: 0.2, clip: [0, 0, Wf, sl] },
    { name: 'pieceA', o: [c, Wf, H], u: [0, -1, 0], v: [0, 0, -1] },
    { name: 'pieceB', o: [0, c, H], u: [1, 0, 0], v: [0, 0, -1], shade: 0.06, clip: [c, 0, Wf, H] }] };
  return { parts: [A, B], view, sizeText: `${f1(Wf)} × ${f1(H)} mm headphone stand (two pieces cross)`,
    steps: ['Engrave, then cut both pieces.', 'Turn piece B so its slot opens downwards and slide it onto piece A from above, slot into slot, until all four feet sit flat.', 'The two pieces now cross at right angles. Hang your headphones on the top.'] };
}
