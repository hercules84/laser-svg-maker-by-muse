// Gifts to make and sell: six small makes, our own designs made here in code (ideas from free laser-file pages, nothing copied).
//  earrings:   a pair of drop earrings (heart, teardrop, moon, leaf, star, circle), an open frame or a lace window, a hook hole
//  tablenum:   a wedding table number on an arched plate that stands in a slotted base
//  menu:       a weekly menu board: a title, the seven days with a line to write on (English, Arabic or French), two hanging holes
//  memorial:   a pet memorial ornament: a heart with a paw print, the name and the years, a hanging hole
//  tiered:     a two or three tier tray: round plates on a dowel, a words ring on the top plate and a cap
//  nightlight: a night light panel: a picture cut through, standing in a base with a round hole for an LED tea light behind it
// makerParts() returns raw project parts for finishProject() in core/projects.js.
import { parsePath, transformCmds, cmdsToD, flatten } from './geom.js';
import { bboxOf } from './text.js';
import { HT_HELPERS } from './hearttree.js';
import { MOTIFS } from './motifs.js';
import { offsetIn, morph } from './luban.js';

const { shapeText, fitInto } = HT_HELPERS;
const f1 = v => Math.round(v * 10) / 10;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const xf = (ds, m) => ds.map(d => cmdsToD(transformCmds(parsePath(d), m)));
const poly = pts => 'M' + pts.map(([x, y]) => `${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100}`).join('L') + 'Z';
const circ = (cx, cy, r, n = 48) => poly(Array.from({ length: n }, (_, i) => [cx + r * Math.cos(i / n * 2 * Math.PI), cy + r * Math.sin(i / n * 2 * Math.PI)]));
// a ring in one path: the inner circle runs the other way, so it is a hole whatever the fill rule
const ringD = (cx, cy, r1, r2, n = 120) => circ(cx, cy, r1, n) + poly(Array.from({ length: n }, (_, i) => [cx + r2 * Math.cos(-i / n * 2 * Math.PI), cy + r2 * Math.sin(-i / n * 2 * Math.PI)]));
const rect = (x0, y0, x1, y1) => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
const inPoly = (pts, x, y) => { let r = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) r = !r; } return r; };
// a shape fitted into a box (w x h at x0, y0), keeping its proportions
const fit = (ds, x0, y0, w, h) => { const b = bboxOf(ds), k = Math.min(w / b.w, h / b.h); return xf(ds, [k, 0, 0, k, x0 + (w - b.w * k) / 2 - b.x0 * k, y0 + (h - b.h * k) / 2 - b.y0 * k]); };
// only the outer outlines of a shape (for a window cut through: inner details would fall out)
function outerOnly(ds) {
  const rs = ds.flatMap(d => flatten(parsePath(d), 0.08)).filter(r => r.length > 2);
  return rs.filter((r, i) => !rs.some((o, j) => j !== i && inPoly(o, r[0][0], r[0][1]) && Math.abs(area(o)) > Math.abs(area(r)))).map(poly);
}
function area(r) { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return a / 2; }
async function words(eng, ctx, notes, s, font, box, maxH = Infinity) {
  s = String(s || '').trim(); if (!s) return null;
  const r = await shapeText(ctx, s, font, notes); if (!r) return null;
  const f = fitInto(r, box[0], box[1], box[2], box[3], maxH); eng.push(...f.ds); return f;
}

export const MK_KINDS = {
  earrings: 'Earrings (a pair)', tablenum: 'Wedding table number', menu: 'Weekly menu board', memorial: 'Pet memorial ornament',
  tiered: 'Tiered tray on a dowel', nightlight: 'Night light panel (LED tea light)',
};
export const MK_SHAPES = { heart: 'Heart', drop: 'Teardrop', moon: 'Crescent moon', leaf: 'Leaf', star: 'Star', circle: 'Circle' };
export const MK_STYLES = { frame: 'Open frame', lace: 'Lace window', solid: 'Solid with an engraved pattern' };
export const MK_PICS = { star: 'Star', crescent: 'Crescent and stars', tree: 'Christmas tree', church: 'Church', mosque: 'Mosque', heart: 'Heart', dove: 'Dove', tooth: 'Tooth' };
export const MK_LANGS = { en: 'English', ar: 'Arabic', fr: 'French' };
const DAYS = {
  en: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
  fr: ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'],
  ar: ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'],
};
const MENU_TITLE = { en: 'Weekly menu', fr: 'Menu de la semaine', ar: 'قائمة طعام الأسبوع' };
// ready words for each kind (the user can change them)
export const MK_WORDS = {
  earrings: { line1: '', line2: '', size: 45 },
  tablenum: { line1: '7', line2: 'Saleem Andraws', size: 150 },
  menu: { line1: '', line2: '', size: 280 },
  memorial: { line1: 'My friend', line2: '2012 - 2026', size: 90 },
  tiered: { line1: 'Home sweet home', line2: '', size: 280 },
  nightlight: { line1: 'Sweet dreams', line2: '', size: 160 },
};
export const MK_SIZE = {
  earrings: ['Height (mm)', 25, 80], tablenum: ['Height (mm)', 100, 240], menu: ['Width (mm)', 200, 380], memorial: ['Width (mm)', 60, 160],
  tiered: ['Bottom plate (mm across)', 160, 380], nightlight: ['Width (mm)', 100, 300],
};

function earShape(k) {
  if (k === 'drop') return [poly(Array.from({ length: 90 }, (_, i) => { const t = i / 90 * 2 * Math.PI; return [50 + 34 * Math.sin(t) * (1 - Math.cos(t)) * 0.75, 100 - 50 * (1 - Math.cos(t))]; }))];
  if (k === 'leaf') return [poly(Array.from({ length: 90 }, (_, i) => { const t = i / 90 * 2 * Math.PI; return [50 + 26 * Math.sin(t) * Math.abs(Math.sin(t / 2)) ** 0.2, 50 - 48 * Math.cos(t)]; }))];
  if (k === 'circle') return [circ(50, 50, 48, 96)];
  if (k === 'moon') {
    const A = [50, 50, 48], B = [64, 38, 40], n = 360, pts = [];
    for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI, p = [A[0] + A[2] * Math.cos(a), A[1] + A[2] * Math.sin(a)]; if (Math.hypot(p[0] - B[0], p[1] - B[1]) > B[2]) pts.push(p); }
    // the outer arc runs across the 0 angle: put it in order, then add the inner arc back
    const gap = pts.findIndex((p, i) => i && Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 2);
    const outer = gap > 0 ? [...pts.slice(gap), ...pts.slice(0, gap)] : pts, inner = [];
    for (let i = n; i > 0; i--) { const a = i / n * 2 * Math.PI, p = [B[0] + B[2] * Math.cos(a), B[1] + B[2] * Math.sin(a)]; if (Math.hypot(p[0] - A[0], p[1] - A[1]) < A[2]) inner.push(p); }
    const g2 = inner.findIndex((p, i) => i && Math.hypot(p[0] - inner[i - 1][0], p[1] - inner[i - 1][1]) > 2);
    return [poly([...outer, ...(g2 > 0 ? [...inner.slice(g2), ...inner.slice(0, g2)] : inner)])];
  }
  return MOTIFS[k]?.d || MOTIFS.heart.d;
}
function paw(cx, cy, s) {
  const e = (x, y, rx, ry) => poly(Array.from({ length: 36 }, (_, i) => [cx + (x + rx * Math.cos(i / 36 * 2 * Math.PI)) * s, cy + (y + ry * Math.sin(i / 36 * 2 * Math.PI)) * s]));
  return [e(0, 0.18, 0.36, 0.3), e(-0.42, -0.25, 0.13, 0.17), e(-0.15, -0.48, 0.13, 0.17), e(0.15, -0.48, 0.13, 0.17), e(0.42, -0.25, 0.13, 0.17)];
}
// a plate with an arched top and tabs under its flat bottom (the tabs go into the base)
function archPlate(w, h, t, tabW) {
  const pts = [], r = w / 2, n = 40;
  for (let i = 0; i <= n; i++) { const a = Math.PI + Math.PI * i / n; pts.push([r + r * Math.cos(a), r + r * Math.sin(a) * 0.8]); }
  const yb = h; pts.push([w, yb], [r + tabW / 2, yb], [r + tabW / 2, yb + t], [r - tabW / 2, yb + t], [r - tabW / 2, yb], [0, yb]);
  return poly(pts);
}
function slotBase(w, d, slots, t, kerf) {
  const sw = t + 0.2 - kerf, r = 6, cut = [poly([[r, 0], [w - r, 0], [w, r], [w, d - r], [w - r, d], [r, d], [0, d - r], [0, r]])];
  for (const [cx, cy, L] of slots) cut.push(rect(cx - (L + 0.5 - kerf) / 2, cy - sw / 2, cx + (L + 0.5 - kerf) / 2, cy + sw / 2));
  return cut;
}

export async function makerParts(opts = {}, ctx = {}) {
  const kind = MK_KINDS[opts.kind] ? opts.kind : 'earrings';
  const t = clamp(+opts.t || 3, 1.5, 8), kerf = opts.kerf ?? 0.1, notes = [], warnings = [];
  const [, smin, smax] = MK_SIZE[kind], size = clamp(+opts.size || MK_WORDS[kind].size, smin, smax);
  const line1 = String(opts.line1 ?? '').trim(), line2 = String(opts.line2 ?? '').trim();
  const font = opts.font || 'greatvibes', font2 = opts.font2 || 'poppins', parts = [];
  let steps = [], sizeText = '', view = null;

  if (kind === 'earrings') {
    const shape = MK_SHAPES[opts.shape] ? opts.shape : 'heart', style = MK_STYLES[opts.style] ? opts.style : 'frame';
    const H = size; let out = fit(earShape(shape), 0, 3.2, H, H);
    if (shape === 'moon' || shape === 'star') out = [morph(out, { open: 1.05 })];
    const b = bboxOf(out), W = b.x1;
    let hx = (b.x0 + b.x1) / 2;
    // a little loop on top for the hook: a round tab with a 1.6 mm hole
    const topAt = x => { const rs = out.flatMap(d => flatten(parsePath(d), 0.1)); let y = b.y1; for (let v = b.y0; v < b.y1; v += 0.2) if (rs.some(r => inPoly(r, x, v))) { y = v; break; } return y; };
    // the hook goes at the middle of the top, or at the very top point when the middle dips far down (a moon)
    if (topAt(hx) - b.y0 > H * 0.25) { const rs = out.flatMap(d => flatten(parsePath(d), 0.1)); let best = [hx, Infinity]; for (const r of rs) for (const [x, y] of r) if (y < best[1]) best = [x, y]; hx = clamp(best[0], b.x0 + 3.5, b.x1 - 3.5); }
    const loop = circ(hx, 3.4, 3.2, 32), hole = circ(hx, 3.2, 0.8, 20), stem = rect(hx - 1.6, 3.4, hx + 1.6, topAt(hx) + 2.5);
    for (const side of [0, 1]) {
      const m = side ? [-1, 0, 0, 1, W, 0] : [1, 0, 0, 1, 0, 0];
      const p = { name: `earring${side + 1}`, label: side ? 'Right earring' : 'Left earring', w: f1(W), h: f1(b.y1), cutUnion: xf([...out, loop, stem], m), cut: [xf([hole], m)[0]], eng: [], score: [], res: 24 };
      if (style === 'frame') { const inner = offsetIn(out, Math.max(2, H * 0.06)); if (inner) p.cut.push(...xf([inner], m)); }
      else if (style === 'lace') {
        const inner = offsetIn(out, Math.max(2.2, H * 0.07));
        if (inner) {
          // lace: a ring of small round windows inside the frame, and a flower in the middle
          const ib = bboxOf([inner]), cx = (ib.x0 + ib.x1) / 2, cy = (ib.y0 + ib.y1) / 2, rr = Math.min(ib.x1 - ib.x0, ib.y1 - ib.y0) / 2;
          const rings = flatten(parsePath(inner), 0.1).filter(r => r.length > 2);
          const ok = (x, y, rad) => Array.from({ length: 12 }, (_, i) => [x + rad * 1.5 * Math.cos(i / 6 * Math.PI), y + rad * 1.5 * Math.sin(i / 6 * Math.PI)]).every(([u, v]) => rings.some(r => inPoly(r, u, v)));
          const hr = Math.max(1.1, rr * 0.13), placed = [];
          const free = (x, y, rad) => placed.every(([u, v, q]) => Math.hypot(x - u, y - v) >= rad + q + 2.2) && (placed.push([x, y, rad]), true);
          for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * Math.PI, x = cx + rr * 0.68 * Math.cos(a), y = cy + rr * 0.68 * Math.sin(a); if (ok(x, y, hr) && free(x, y, hr)) p.cut.push(xf([circ(x, y, hr, 24)], m)[0]); }
          for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * Math.PI, x = cx + rr * 0.28 * Math.cos(a), y = cy + rr * 0.28 * Math.sin(a); if (ok(x, y, hr * 0.8) && free(x, y, hr * 0.8)) p.cut.push(xf([circ(x, y, hr * 0.8, 24)], m)[0]); }
        }
      } else {
        const ib = bboxOf(out); p.eng.push(...xf(fit(MOTIFS.flower.d, ib.x0 + W * 0.25, ib.y0 + (b.y1 - ib.y0) * 0.25, W * 0.5, (b.y1 - ib.y0) * 0.5), m));
      }
      parts.push(p);
    }
    notes.push('Cut earrings from 2 or 3 mm wood, acrylic or leather. Thin birch plywood (1.5 to 2 mm) is lighter to wear.');
    steps = ['Engrave, then cut both earrings.', 'Sand the edges lightly and seal them with a little varnish or oil.', 'Open a jump ring, pass it through the small hole, add the earring hook and close the ring.'];
    view = { kind: 'iso', az: 0, el: 70, t, faces: [{ name: 'earring1', o: [0, 0, t], u: [1, 0, 0], v: [0, 1, 0] }, { name: 'earring2', o: [W + 8, 0, t], u: [1, 0, 0], v: [0, 1, 0] }] };
    sizeText = `pair of earrings, ${f1(W)} × ${f1(b.y1)} mm each`;
  } else if (kind === 'tablenum') {
    const H = size, W = H * 0.72, tabW = Math.min(60, W * 0.4), num = line1 || '1';
    const plate = { name: 'plate', label: 'Number plate', w: f1(W), h: f1(H + t), cut: [archPlate(W, H, t, tabW)], eng: [], score: [], res: 14 };
    // the word over the number: Arabic when the number or the names are typed in Arabic
    const arabic = /[\u0600-\u06ff]/.test(line1 + line2);
    await words(plate.eng, ctx, notes, arabic ? 'طاولة' : 'Table', arabic ? 'naskh' : font, [W * 0.18, H * 0.12, W * 0.82, H * 0.3]);
    if (arabic) notes.push('The word over the number is "طاولة" (table). Check the wording before cutting.');
    await words(plate.eng, ctx, notes, num, font2, [W * 0.14, H * 0.32, W * 0.86, H * 0.76]);
    await words(plate.eng, ctx, notes, line2, font, [W * 0.1, H * 0.8, W * 0.9, H * 0.94]);
    plate.eng.push(...xf(fit(MOTIFS.heart.d, 0, 0, 1, 1), [W * 0.07, 0, 0, W * 0.07, W * 0.465, H * 0.035]));
    const BW = W * 0.9, BD = Math.max(45, H * 0.3);
    const base = { name: 'base', label: 'Base', w: f1(BW), h: f1(BD), cut: slotBase(BW, BD, [[BW / 2, BD * 0.45, tabW]], t, kerf), eng: [], score: [] };
    parts.push(plate, base);
    view = { kind: 'stand', t, front: 'plate', base: 'base', tab: [f1(W / 2), f1(H)], slot: [f1(BW / 2), f1(BD * 0.45)] };
    steps = ['Engrave, then cut both pieces.', 'Push the tab of the number plate into the slot of the base.', 'A drop of wood glue keeps it upright. Make one for every table: change the number each time.'];
    sizeText = `${f1(W)} × ${f1(H)} mm table number, base ${f1(BW)} × ${f1(BD)} mm`;
    if (!line1) notes.push('Type the table number in the first line.');
  } else if (kind === 'menu') {
    const lang = MK_LANGS[opts.lang] ? opts.lang : 'en', W = size, H = Math.min(390, W * 1.3), m = W * 0.06;
    const board = { name: 'board', label: 'Menu board', w: f1(W), h: f1(H), cut: [poly([[8, 0], [W - 8, 0], [W, 8], [W, H - 8], [W - 8, H], [8, H], [0, H - 8], [0, 8]])], eng: [], score: [], res: 14 };
    board.cut.push(circ(W * 0.2, 12, 2.5), circ(W * 0.8, 12, 2.5));
    const title = line1 || MENU_TITLE[lang], tf = lang === 'ar' ? 'naskh' : font;
    await words(board.eng, ctx, notes, title, tf, [m, 22, W - m, 22 + H * 0.11]);
    const top = 30 + H * 0.12, rowH = (H - top - m) / 7, rtl = lang === 'ar';
    for (let i = 0; i < 7; i++) {
      const y = top + i * rowH, lab = [rtl ? W - m - W * 0.3 : m, y + rowH * 0.12, rtl ? W - m : m + W * 0.3, y + rowH * 0.5];
      const f = await words(board.eng, ctx, notes, DAYS[lang][i], lang === 'ar' ? 'naskh' : font2, lab, rowH * 0.36);
      // keep the day name to the start of its box (left, or right for Arabic)
      if (f) { const dx = rtl ? (lab[2] - (lab[0] + lab[2]) / 2 - f.w / 2) : (lab[0] - ((lab[0] + lab[2]) / 2 - f.w / 2)); const n = f.ds.length; board.eng.splice(board.eng.length - n, n, ...xf(f.ds, [1, 0, 0, 1, dx, 0])); }
      board.eng.push(rect(m, y + rowH * 0.86, W - m, y + rowH * 0.86 + 0.6));
    }
    parts.push(board);
    notes.push('Write the meals with chalk pen or a dry-wipe marker: varnish the board first so it wipes clean.');
    if (lang === 'ar') notes.push('The Arabic day names start the week on Saturday. Check the wording before cutting.');
    steps = ['Engrave the title, the days and the lines, then cut the board.', 'Varnish or oil the board and let it dry.', 'Hang it from two small nails through the holes at the top.'];
    sizeText = `${f1(W)} × ${f1(H)} mm weekly menu board`;
  } else if (kind === 'memorial') {
    const W = size, out = fit(MOTIFS.heart.d, 0, 7, W, W), b = bboxOf(out), cx = W / 2;
    const p = { name: 'ornament', label: 'Memorial ornament', w: f1(W), h: f1(b.y1), cutUnion: [...out, circ(cx, 7, 6, 36), rect(cx - 4, 7, cx + 4, b.y0 + (b.y1 - b.y0) * 0.3)], cut: [circ(cx, 6, 2.2, 24)], eng: [], score: [], res: 16, hang: [cx, 6] };
    p.eng.push(...paw(cx, b.y0 + (b.y1 - b.y0) * 0.33, W * 0.17));
    await words(p.eng, ctx, notes, line1, font, [W * 0.22, b.y0 + (b.y1 - b.y0) * 0.5, W * 0.78, b.y0 + (b.y1 - b.y0) * 0.68]);
    await words(p.eng, ctx, notes, line2, font2, [W * 0.3, b.y0 + (b.y1 - b.y0) * 0.7, W * 0.7, b.y0 + (b.y1 - b.y0) * 0.8]);
    parts.push(p);
    steps = ['Engrave, then cut the ornament.', 'Tie a ribbon or a cord through the hole at the top.'];
    view = { kind: 'iso', az: 0, el: 70, t, faces: [{ name: 'ornament', o: [0, 0, t], u: [1, 0, 0], v: [0, 1, 0] }] };
    sizeText = `${f1(W)} × ${f1(b.y1)} mm memorial ornament`;
  } else if (kind === 'tiered') {
    const tiers = clamp(Math.round(+opts.tiers || 2), 2, 3), D = size, dowel = clamp(+opts.dowel || 8, 5, 16), hr = (dowel + 0.2 - kerf) / 2;
    const ds = tiers === 3 ? [D, D * 0.78, D * 0.56] : [D, D * 0.68];
    ds.forEach((d, i) => {
      const r = d / 2, p = { name: `plate${i + 1}`, label: `Plate ${i + 1}`, w: f1(d), h: f1(d), cut: [circ(r, r, r, 120), circ(r, r, hr, 32)], eng: [], score: [], res: 12 };
      // an engraved ring near the edge on every plate
      p.eng.push(ringD(r, r, r - 6, r - 7.4));
      parts.push(p);
    });
    // the ring of words goes on the top plate, round the dowel
    const topP = parts[parts.length - 1], tr = ds[ds.length - 1] / 2;
    await words(topP.eng, ctx, notes, line1, font, [tr - tr * 0.62, tr - tr * 0.62, tr + tr * 0.62, tr - hr - 5], tr * 0.25);
    const cap = { name: 'cap', label: 'Cap', w: 40, h: 40, cut: [circ(20, 20, 20, 60), circ(20, 20, hr, 32)], eng: [], score: [] };
    parts.push(cap);
    const gap = Math.round(D * 0.38), R = D / 2, faces = [];
    ds.forEach((d, i) => faces.push({ name: `plate${i + 1}`, o: [R - d / 2, R - d / 2, t + i * gap * 0.55], u: [1, 0, 0], v: [0, 1, 0], shade: 0.04 * (tiers - i) }));
    faces.push({ name: 'cap', o: [R - 20, R - 20, t + (tiers - 1) * gap * 0.55 + gap * 0.3], u: [1, 0, 0], v: [0, 1, 0] });
    view = { kind: 'iso', az: 30, el: 30, t, floor: [[0, 0], [D, 0], [D, D], [0, D]], faces };
    notes.push(`Buy a round ${f1(dowel)} mm wooden dowel about ${tiers * gap + 60} mm long. The holes are drawn for ${f1(dowel)} mm: if yours is thicker, change the dowel size.`);
    steps = [`Engrave, then cut the ${tiers} plates and the cap.`, 'Push the dowel through the biggest plate and glue it level with the bottom.',
      `Slide the next plate up the dowel about ${gap} mm above it and glue it; then the next.`, 'Glue the cap on the top of the dowel. Use it for dry things: sweets, jewellery, keys.'];
    sizeText = `${tiers}-tier tray, plates ${ds.map(d => f1(d)).join(', ')} mm across`;
  } else if (kind === 'nightlight') {
    const pic = MK_PICS[opts.pic] ? opts.pic : 'crescent', W = size, H = W * 1.15, tabW = Math.min(80, W * 0.4);
    const panel = { name: 'panel', label: 'Picture panel', w: f1(W), h: f1(H + t), cut: [archPlate(W, H, t, tabW)], eng: [], score: [], res: 16 };
    // the picture: its outline cut right through, so the light shines out of it
    let art;
    if (pic === 'crescent') art = [...earShape('moon').map(d => d), ...xf(MOTIFS.star.d, [0.18, 0, 0, 0.18, 70, 64]), ...xf(MOTIFS.star.d, [0.12, 0, 0, 0.12, 82, 20])];
    else art = MOTIFS[pic]?.d || MOTIFS.star.d;
    const box = [W * 0.16, H * 0.14, W * 0.68, H * (line1 ? 0.58 : 0.7)];
    panel.cut.push(...outerOnly([morph(fit(art, box[0], box[1], box[2] - box[0], box[3] - box[1]), { close: 1.2, solid: true })]));
    await words(panel.eng, ctx, notes, line1, font, [W * 0.1, H * 0.76, W * 0.9, H * 0.92]);
    const BW = W + 10, BD = 78, sy = 22;
    const base = { name: 'base', label: 'Base', w: f1(BW), h: BD, cut: [...slotBase(BW, BD, [[BW / 2, sy, tabW]], t, kerf), circ(BW / 2, 54, 19.6, 60)], eng: [], score: [] };
    parts.push(panel, base);
    view = { kind: 'stand', t, front: 'panel', base: 'base', tab: [f1(W / 2), f1(H)], slot: [f1(BW / 2), sy] };
    notes.push('The round hole behind the panel holds a battery LED tea light (about 38 mm across). Never use a real candle with wood.');
    steps = ['Engrave, then cut the panel and the base.', 'Push the panel into the slot of the base and glue it.', 'Put a battery LED tea light in the round hole behind the panel and switch it on.'];
    sizeText = `${f1(W)} × ${f1(H)} mm night light panel on a ${f1(BW)} × ${BD} mm base`;
  }
  for (const p of parts) if (p.w > 400 || p.h > 400) warnings.push(`${p.label} is ${p.w} × ${p.h} mm, bigger than the bed: make it smaller.`);
  if (+opts.size && +opts.size !== size) notes.push(`The size is kept between ${smin} and ${smax} mm for this design.`);
  if (line1 || line2) notes.push('Check the spelling of every line before cutting, above all words typed in Arabic or Sureth.');
  return { parts, notes, warnings, steps, sizeText, view, title: MK_KINDS[kind] };
}
