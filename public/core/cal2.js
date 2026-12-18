// Calendars for the year: a year plate with 12 month grids (themed art, on a stand or for the wall), a perpetual
// block calendar (two day cubes and three month bars in a tray), a slider calendar (strips slide behind windows),
// a perpetual peg board (months and days 1 to 31, pegs mark today) and a 3D scene frame with 12 month cards.
// Every drawing is the app's own, built in code from simple shapes (ideas only, nothing traced or copied).
// Month grids are computed (a weekday formula, checked against JavaScript dates in test/cal2.mjs).
// Language tables come from core/gifts.js: Kurdish (Badini) and Sureth use numbers unless the user types names.
import { parsePath, cmdsToD, flatten, circleD, roundRectD, moveD, transformCmds } from './geom.js';
import { bboxOf, fontsFor, detectLang } from './text.js';
import { compose } from './xtrees.js';
import { fingerPanel, fingerBox } from './templates.js';
import { D } from './shapes.js';
import { CAL_LANGS, CAL_MONTHS, CAL_DAYS, CAL_DAYS_SHORT, CAL_WEEK_START, CAL_RTL } from './gifts.js';
import { WED_HELPERS, WED_COUPLE } from './weddings.js';

// ---------------------------------------------------------------- options
export const CAL2_KINDS = {
  yearplate: { label: 'Year calendar plate (12 months, the year at the top)', size: 300, min: 200, max: 560, sizeWhat: 'width' },
  blocks:    { label: 'Perpetual block calendar (two day cubes, three month bars, tray)', size: 60, min: 54, max: 100, sizeWhat: 'cube size' },
  slider:    { label: 'Slider calendar (date and month strips slide behind windows)', size: 170, min: 140, max: 240, sizeWhat: 'width' },
  pegboard:  { label: 'Perpetual peg calendar (months, days 1 to 31, pegs mark today)', size: 300, min: 200, max: 390, sizeWhat: 'width' },
  cube3d:    { label: '3D desk calendar (scene frame with 12 month cards)', size: 170, min: 130, max: 260, sizeWhat: 'width' },
};
export const CAL2_THEMES = {
  modern: 'Plain modern',
  floral: 'Floral bouquet',
  mountains: 'Mountain landscape',
  sunflowers: 'Sunflower field',
  cats: 'Cats',
  couple: 'Couple with hearts (two names, a heart on the day)',
};
export const CAL2_SCENES = { cat: 'Cat on the window sill', kitchen: 'Kitchen shelf', flowers: 'Flower pots' };
export const CAL2_WEEKS = { auto: 'As usual for the language', 1: 'Monday', 0: 'Sunday', 6: 'Saturday' };
export const CAL2_LAYOUTS = { wide: '4 across, 3 down (wide)', tall: '3 across, 4 down (tall)', strip: '6 across, 2 down (long)' };
export const CAL2_USES = { stand: 'Stands on two feet', wall: 'Wall plate, two hanging holes' };
export const CAL2_DIGITS = { latin: 'Western digits 0 1 2 3', arabic: 'Arabic digits ٠ ١ ٢ ٣' };
export const CAL2_SLIDES = { digits: 'Date and month', week: 'Weekday, date and month' };
export const CAL2_PEGS = { heart: 'Heart pegs', star: 'Star pegs', flower: 'Flower pegs', round: 'Round pegs' };
export { CAL_LANGS as CAL2_LANGS };

// ---------------------------------------------------------------- small helpers
const f = v => +(+v).toFixed(2);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TAU = Math.PI * 2, DEG = Math.PI / 180;
const poly = p => 'M' + p.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
const rect = (x0, y0, x1, y1) => `M${f(x0)} ${f(y0)}L${f(x1)} ${f(y0)}L${f(x1)} ${f(y1)}L${f(x0)} ${f(y1)}Z`;
const circ = (cx, cy, r, n = 48) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(TAU * i / n), cy + r * Math.sin(TAU * i / n)]);
const ell = (cx, cy, rx, ry, a = 0, n = 44) => Array.from({ length: n }, (_, i) => { const t = TAU * i / n, x = rx * Math.cos(t), y = ry * Math.sin(t); return [cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a)]; });
const mv = (pts, dx, dy, s = 1) => pts.map(([x, y]) => [x * s + dx, y * s + dy]);
const rotP = (pts, a, cx = 0, cy = 0) => { const c = Math.cos(a), s = Math.sin(a); return pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]); };
const flipP = (pts, m) => pts.map(([x, y]) => [2 * m - x, y]).reverse();
const xformD = (ds, m) => ds.filter(Boolean).map(d => cmdsToD(transformCmds(parsePath(d), m)));
const mirrorD = (ds, cx) => xformD(ds, [-1, 0, 0, 1, 2 * cx, 0]);
const ringPath = (pts, w) => D(pts, offsetPts(pts, -w)); // a band along the inside of a closed outline
function rrPts(x0, y0, x1, y1, r, n = 8) {
  r = Math.max(0, Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2));
  const o = [];
  for (const [cx, cy, a0] of [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]])
    for (let i = 0; i <= n; i++) { const a = (a0 + 90 * i / n) * DEG; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return o;
}
const areaP = r => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
// offset a closed polygon (outward positive), mitre limited
function offsetPts(pts, d) {
  const s = Math.sign(areaP(pts)) || 1, n = pts.length, N = [];
  for (let i = 0; i < n; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % n], L = Math.hypot(x1 - x0, y1 - y0) || 1; N.push([s * (y1 - y0) / L, -s * (x1 - x0) / L]); }
  return pts.map((p, i) => { const a = N[(i - 1 + n) % n], b = N[i], k = Math.max(0.3, 1 + a[0] * b[0] + a[1] * b[1]); return [p[0] + d * (a[0] + b[0]) / k, p[1] + d * (a[1] + b[1]) / k]; });
}
// a line of width w (tapering w0 -> w1) as one closed outline with round ends
function stroke(pts, w0, w1 = w0) {
  const n = pts.length, L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    const w = (w0 + (w1 - w0) * i / Math.max(1, n - 1)) / 2;
    L.push([pts[i][0] - dy / l * w, pts[i][1] + dx / l * w]); R.push([pts[i][0] + dy / l * w, pts[i][1] - dx / l * w]);
  }
  return [D([...L, ...R.reverse()]), D(circ(pts[0][0], pts[0][1], w0 / 2, 14)), D(circ(pts[n - 1][0], pts[n - 1][1], w1 / 2, 14))];
}
// points along a cubic Bezier
function bez(p0, p1, p2, p3, n = 24) {
  const o = [];
  for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; o.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]); }
  return o;
}
function heartPts(cx, cy, w, n = 72) { // centred on cx, cy; about w wide and 0.92 w tall
  const k = w / 32, o = [];
  for (let i = 0; i < n; i++) { const t = TAU * i / n; o.push([cx + 16 * Math.sin(t) ** 3 * k, cy - (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * k - 1.6 * k]); }
  return o;
}
const starPts = (cx, cy, R, ri = R * 0.45, n = 5, a0 = -Math.PI / 2) => Array.from({ length: 2 * n }, (_, i) => { const a = a0 + Math.PI * i / n, r = i % 2 ? ri : R; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
// a pointed leaf from base to tip (width wid), with a light vein slit along the middle when vein > 0
function leafPts(base, tip, wid, bend = 0) {
  const [bx, by] = base, [tx, ty] = tip, L = Math.hypot(tx - bx, ty - by) || 1, ux = (tx - bx) / L, uy = (ty - by) / L, nx = -uy, ny = ux;
  const side = s => Array.from({ length: 15 }, (_, i) => { const u = i / 14, w = wid / 2 * Math.sin(Math.PI * u) ** 0.85 * (1 - 0.25 * u), b = bend * L * Math.sin(Math.PI * u) * 0.12; return [bx + ux * L * u + nx * (s * w + b), by + uy * L * u + ny * (s * w + b)]; });
  return [...side(1), ...side(-1).reverse().slice(1, -1)];
}
function leafD(base, tip, wid, vein = 0.5, bend = 0) {
  const p = leafPts(base, tip, wid, bend);
  if (!vein || wid < 3) return D(p);
  const [bx, by] = base, [tx, ty] = tip, L = Math.hypot(tx - bx, ty - by), ux = (tx - bx) / L, uy = (ty - by) / L, nx = -uy, ny = ux;
  const v = Array.from({ length: 9 }, (_, i) => { const u = 0.12 + 0.68 * i / 8, b = bend * L * Math.sin(Math.PI * u) * 0.12; return [bx + ux * L * u + nx * b, by + uy * L * u + ny * b]; });
  const slit = [...v.map(([x, y], i) => [x + nx * vein / 2 * (1 - i / 9), y + ny * vein / 2 * (1 - i / 9)]), ...v.slice().reverse().map(([x, y], i) => [x - nx * vein / 2 * (i / 9), y - ny * vein / 2 * (i / 9)])];
  return D(p, slit);
}
// five (or n) round petals and a centre with a hole: a small engraved flower
function blossom(cx, cy, r, n = 5, a0 = -Math.PI / 2) {
  const out = [];
  for (let i = 0; i < n; i++) { const a = a0 + TAU * i / n; out.push(D(ell(cx + r * 0.52 * Math.cos(a), cy + r * 0.52 * Math.sin(a), r * 0.5, r * 0.34, a, 28))); }
  out.push(D(circ(cx, cy, r * 0.3, 20), circ(cx, cy, r * 0.14, 14)));
  return out;
}
// seeded random numbers, so a design always comes out the same
function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

// ---------------------------------------------------------------- calendar maths
// weekday of a date (0 = Sunday), month 1-12, Gregorian (Sakamoto's method; no Date object, so the test is a real check)
export function weekdayOf(y, m, d) {
  const t = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4];
  if (m < 3) y -= 1;
  return (((y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) + t[m - 1] + d) % 7) + 7) % 7;
}
export function daysIn(y, m) { return m === 2 ? ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28) : [31, 0, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]; }
// month m (0-11) as rows of 7 cells starting on weekday ws (0 = Sunday, 1 = Monday, 6 = Saturday)
export function monthGrid(y, m, ws) {
  const first = weekdayOf(y, m + 1, 1), days = daysIn(y, m + 1), lead = (first - ws + 7) % 7;
  const cells = [];
  for (let d = 1; d <= days; d++) { const k = lead + d - 1; cells.push({ d, row: Math.floor(k / 7), col: k % 7 }); }
  return { first, lead, days, rows: Math.ceil((lead + days) / 7), cells };
}

// ---------------------------------------------------------------- names and numbers
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const lines = (v, n) => { const a = Array.isArray(v) ? v : String(v || '').split(/\n|,/); const b = a.map(s => String(s).trim()).filter(Boolean); return b.length === n ? b : null; };
const fontForText = (s, want) => { const l = detectLang(s) || 'en', ok = fontsFor(l); if (want && ok.includes(want)) return want; return { ar: 'naskh', ku: 'naskh', syr: 'syriac' }[l] || (ok.includes('poppins') ? 'poppins' : ok[0]); };
function calNames(o) {
  const lang = CAL_LANGS[o.lang] ? o.lang : 'en';
  const userM = lines(o.months, 12), userD = lines(o.days, 7);
  const months = userM || CAL_MONTHS[lang] || Array.from({ length: 12 }, (_, i) => String(i + 1));
  let heads = null;
  if (userD) heads = userD;
  else if (lang === 'en' || lang === 'fr') heads = CAL_DAYS[lang].map(s => s[0].toUpperCase());
  else if (CAL_DAYS_SHORT[lang]) heads = CAL_DAYS_SHORT[lang];
  const ar = o.digits === 'arabic';
  const wk = String(o.week ?? 'auto');
  const ws = /^[016]$/.test(wk) ? +wk : CAL_WEEK_START[lang];
  const mFont = userM ? fontForText(userM.join(' '), o.font) : (CAL_RTL[lang] ? 'naskh' : (fontsFor(lang).includes(o.font) ? o.font : 'playfair'));
  const dFont = userD ? fontForText(userD.join(' '), 'poppins') : (CAL_RTL[lang] ? 'naskh' : 'poppins');
  return {
    lang, months, heads, ws, rtl: !!CAL_RTL[lang], ar, mFont, dFont, numFont: ar ? 'naskh' : (o.numFont || 'poppins'),
    numberedMonths: !userM && !CAL_MONTHS[lang], numberedDays: !userD && !CAL_DAYS[lang],
    // a number as the text to shape: Arabic digits are shaped right to left, so they go in reversed
    num: n => ar ? [...String(n)].map(c => AR_DIGITS[c] ?? c).reverse().join('') : String(n),
  };
}
function langNotes(n) {
  const out = [];
  const L = CAL_LANGS[n.lang];
  if (n.numberedMonths) out.push(`${L}: the months are shown as numbers 1 to 12, because we only use names we are sure of. Type your own 12 month names to replace them.`);
  if (!n.heads) out.push(`${L}: the weekday row is left out. Type your own 7 weekday names (Sunday first) to add it.`);
  if (n.rtl) out.push('Right to left: the first day of the week is on the right. Check the words before cutting.');
  return out;
}

// ---------------------------------------------------------------- text
const TXC = new Map();
async function shapeT(ctx, s, font) {
  if (!ctx?.text) throw new Error('Text tool not ready');
  const key = font + '|' + s;
  if (TXC.has(key)) return TXC.get(key);
  const r = await ctx.text(String(s), font);
  const b = r.bbox && r.bbox.w ? r.bbox : (bboxOf(r.d || []) || { x0: 0, y0: 0, w: 0, h: 0 });
  const t = { d: r.d || [], b: { x0: b.x0, y0: b.y0, w: b.w, h: b.h } };
  if (TXC.size > 4000) TXC.clear();
  TXC.set(key, t);
  return t;
}
// put shaped text centred at cx, cy inside maxW x maxH; hFix = wanted capital height in mm (an em of 50 is ~36 units tall)
function place(tx, cx, cy, maxW, maxH, hFix) {
  if (!tx?.b?.w) return [];
  let k = Math.min(maxW / tx.b.w, maxH / tx.b.h);
  if (hFix) k = Math.min(k, hFix / 36);
  return moveD(tx.d, cx - (tx.b.x0 + tx.b.w / 2) * k, cy - (tx.b.y0 + tx.b.h / 2) * k, k);
}
// like place, but the text sits on a baseline at by (so digits and letters line up)
function placeBase(tx, cx, by, maxW, hFix) {
  if (!tx?.b?.w) return [];
  const k = Math.min(maxW / tx.b.w, hFix / 36);
  return moveD(tx.d, cx - (tx.b.x0 + tx.b.w / 2) * k, by, k);
}
const fitK = (tx, maxW, maxH, hFix) => tx?.b?.w ? Math.min(maxW / tx.b.w, maxH / tx.b.h, hFix ? hFix / 36 : Infinity) : Infinity;

// ---------------------------------------------------------------- one month grid
// Draws month m of year y in the box (x0, y0, w): title, weekday row, 6 rows of dates. Returns { eng, exact, h }.
// eng = art to clean (Arabic words), exact = clean glyphs (Latin letters and digits) kept as they are.
async function monthBlock(ctx, n, y, m, x0, y0, w, { title = true, mark = 0, rowK = 0.118, titleK = 0.17, heartMark = true, yearInTitle = false, lineW = 0 } = {}) {
  const eng = [], exact = [];
  const put = (ds, font) => (font === 'naskh' || font === 'syriac' || /amiri|kufi|vazir/.test(font) ? eng : exact).push(...ds);
  const g = monthGrid(y, m, n.ws), cw = w / 7, rowH = w * rowK, titleH = title ? w * titleK : 0, headH = n.heads ? w * 0.1 : 0;
  let yy = y0;
  if (title) {
    const s = n.months[m], font = n.numberedMonths ? n.numFont : n.mFont;
    const t = await shapeT(ctx, n.numberedMonths ? n.num(s) : s, font);
    if (yearInTitle) {
      const ty = await shapeT(ctx, n.num(y), n.numFont), side = w * 0.26;
      put(place(t, n.rtl ? x0 + w - (w - side) / 2 : x0 + (w - side) / 2, yy + titleH * 0.45, (w - side) * 0.92, titleH * 0.72, titleH * 0.6), font);
      put(place(ty, n.rtl ? x0 + side / 2 : x0 + w - side / 2, yy + titleH * 0.5, side * 0.9, titleH * 0.5, titleH * 0.38), n.numFont);
    } else put(place(t, x0 + w / 2, yy + titleH * 0.45, w * 0.94, titleH * 0.74, titleH * 0.56), font);
    yy += titleH;
  }
  const colX = c => n.rtl ? x0 + w - cw * (c + 0.5) : x0 + cw * (c + 0.5);
  if (n.heads) {
    const hs = await Promise.all(n.heads.map(s => shapeT(ctx, s, n.dFont)));
    const k = Math.min(...hs.map(t => fitK(t, cw * 0.92, headH * 0.7, headH * 0.6)));
    for (let c = 0; c < 7; c++) { const t = hs[(c + n.ws) % 7]; if (t.b.w) put(moveD(t.d, colX(c) - (t.b.x0 + t.b.w / 2) * k, yy + headH * 0.5 - (t.b.y0 + t.b.h / 2) * k, k), n.dFont); }
    eng.push(rect(x0 + cw * 0.15, yy + headH * 0.98 - (lineW || w * 0.004) / 2, x0 + w - cw * 0.15, yy + headH * 0.98 + (lineW || w * 0.004) / 2));
    yy += headH;
  }
  const dh = Math.min(rowH * 0.5, cw * 0.48);
  for (const c of g.cells) {
    const t = await shapeT(ctx, n.num(c.d), n.numFont);
    const cx = colX(c.col), cy = yy + rowH * (c.row + 0.5) + (6 - g.rows) * rowH * 0.25;
    if (c.d === mark && heartMark) {
      const hp = heartPts(cx, cy + dh * 0.08, Math.min(cw * 1.02, rowH * 1.15));
      eng.push(D(hp, offsetPts(hp, -Math.max(0.45, w * 0.006))));
      put(place(t, cx, cy, cw * 0.55, rowH * 0.42, dh * 0.72), n.numFont);
    } else put(place(t, cx, cy, cw * 0.84, rowH * 0.7, dh), n.numFont);
  }
  return { eng, exact, h: titleH + headH + 6 * rowH };
}

// ---------------------------------------------------------------- polygon clipping (for plates split in parts)
// Clip each ring of each path to the box (exact half-plane clipping keeps holes right), returns path strings.
function clipBox(ds, x0, y0, x1, y1) {
  const out = [];
  const cl = (r, inside, cut) => { const o = []; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length], ip = inside(p), iq = inside(q); if (ip) o.push(p); if (ip !== iq) o.push(cut(p, q)); } return o; };
  const ix = X => (p, q) => [X, p[1] + (q[1] - p[1]) * (X - p[0]) / (q[0] - p[0])];
  const iy = Y => (p, q) => [p[0] + (q[0] - p[0]) * (Y - p[1]) / (q[1] - p[1]), Y];
  for (const d of ds) {
    if (!d) continue;
    let s = '';
    for (let r of flatten(parsePath(d), 0.05)) {
      r = cl(r, p => p[0] >= x0, ix(x0)); if (r.length < 3) continue;
      r = cl(r, p => p[0] <= x1, ix(x1)); if (r.length < 3) continue;
      r = cl(r, p => p[1] >= y0, iy(y0)); if (r.length < 3) continue;
      r = cl(r, p => p[1] <= y1, iy(y1)); if (r.length < 3) continue;
      if (Math.abs(areaP(r)) > 0.01) s += poly(r);
    }
    if (s) out.push(s);
  }
  return out;
}

// ---------------------------------------------------------------- art (all our own, drawn from simple shapes)
// a rose seen from above: a wavy bloom with a spiral and two petal lines left light
function roseD(cx, cy, r, a0 = 0) {
  const bloom = Array.from({ length: 80 }, (_, i) => { const a = TAU * i / 80; const rr = r * (1 + 0.07 * Math.sin(5 * a + a0)); return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)]; });
  const sw = Math.max(0.45, r * 0.085), holes = [];
  const sp = []; for (let i = 0; i <= 50; i++) { const u = i / 50, a = a0 + u * 2.2 * TAU, rr = r * (0.08 + 0.52 * u); sp.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]); }
  const band = (pts, w) => { const L = [], R = []; for (let i = 0; i < pts.length; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, ww = w / 2 * Math.sin(Math.PI * (0.15 + 0.85 * i / (pts.length - 1))); L.push([pts[i][0] - dy / l * ww, pts[i][1] + dx / l * ww]); R.push([pts[i][0] + dy / l * ww, pts[i][1] - dx / l * ww]); } return [...L, ...R.reverse()]; };
  holes.push(band(sp, sw));
  for (const [a, k] of [[a0 + 0.6, 0.8], [a0 + 2.9, 0.8], [a0 + 4.6, 0.78]]) holes.push(band(Array.from({ length: 16 }, (_, i) => { const t = a + 1.3 * i / 15; return [cx + r * k * Math.cos(t), cy + r * k * Math.sin(t)]; }), sw * 0.9));
  return D(bloom, ...holes);
}
// draw layers back to front with a thin light gap round each new shape, traced into one engraving (and its outline)
function layered(items, gap, res = 0) {
  const layers = [];
  for (const it of items) { if (it.knock) layers.push({ sub: it.knock, grow: gap }); layers.push({ add: it.add }); if (it.sub) layers.push({ sub: it.sub }); }
  const c = compose(layers, { connect: false, pad: 1, minIsland: 0.15, minHole: 0.08, smooth: 0.12, res });
  return c.d ? moveD([c.d], -c.dx, -c.dy) : [];
}
// a floral corner: roses on the corner (cx, cy), leaves running along both edges. qa = angle of the corner's
// diagonal pointing out of the plate (top left = -135 degrees). Returns { eng, sil }.
function floralCorner(cx, cy, S, qa, seed = 3) {
  const R = rng(seed), items = [], sil = [];
  const ex = qa + 135 * DEG; // along the first edge (top edge for the top-left corner)
  const P = (u, v) => [cx + u * Math.cos(ex) - v * Math.sin(ex), cy + u * Math.sin(ex) + v * Math.cos(ex)]; // u along edge 1, v along edge 2
  const leaf = (b, tp, w) => { sil.push(poly(leafPts(b, tp, w))); return { add: [leafD(b, tp, w, Math.max(0.5, S * 0.012), (R() - 0.5) * 0.8)] }; };
  const lv = [];
  for (const [u0, u1, v1, w] of [[0.14, 0.6, -0.12, 0.24], [0.4, 0.9, 0.08, 0.2], [0.66, 1.1, -0.07, 0.15]]) { lv.push(leaf(P(S * u0, 0), P(S * u1, S * v1), S * w)); lv.push(leaf(P(0, S * u0), P(S * v1, S * u1), S * w)); }
  lv.push(leaf(P(0, 0), P(-S * 0.4, -S * 0.14), S * 0.18), leaf(P(0, 0), P(-S * 0.14, -S * 0.4), S * 0.18));
  items.push(...lv);
  const roses = [[0.02, 0.02, 0.2], [0.34, -0.04, 0.14], [-0.04, 0.34, 0.14]];
  for (const [u, v, r] of roses) { const [x, y] = P(S * u, S * v), c = circ(x, y, S * r, 40); items.push({ knock: [D(c)], add: [roseD(x, y, S * r, R() * 6)] }); sil.push(D(c)); }
  for (const [u, v] of [[0.66, 0.11], [0.11, 0.66], [0.98, -0.02], [-0.02, 0.98]]) { const [x, y] = P(S * u, S * v), r = S * (u > 0.9 || v > 0.9 ? 0.06 : 0.08); items.push({ knock: [D(circ(x, y, r, 20))], add: blossom(x, y, r, 5, R() * 3) }); sil.push(D(circ(x, y, r, 20))); }
  for (const [u, v] of [[-0.3, -0.3], [-0.36, 0.06], [0.06, -0.36]]) { const [x, y] = P(S * u, S * v), r = S * 0.025; items.push({ add: [D(circ(x, y, r, 12))] }); sil.push(D(circ(x, y, r * 1.6, 12))); }
  return { eng: layered(items, Math.max(0.5, S * 0.012)), sil };
}
// a small spray: a curved stem with leaves and a flower at the end, from (x, y) going in direction s (+1 right, -1 left)
function spray(x, y, L, s, seed = 2) {
  const R = rng(seed), st = bez([x, y], [x + s * L * 0.35, y - L * 0.12], [x + s * L * 0.7, y + L * 0.1], [x + s * L, y - L * 0.02], 20), items = [];
  items.push({ add: stroke(st, Math.max(0.6, L * 0.035), Math.max(0.5, L * 0.025)) });
  for (const [i, up] of [[4, -1], [8, 1], [11, -1], [15, 1]]) { const p = st[i], q = st[i + 2], a = Math.atan2(q[1] - p[1], q[0] - p[0]) + up * 0.75 * s, l = L * (0.3 - i * 0.008); items.push({ add: [leafD(p, [p[0] + l * Math.cos(a), p[1] + l * Math.sin(a)], l * 0.42, Math.max(0.45, L * 0.018), up * 0.5)] }); }
  const e = st[st.length - 1];
  items.push({ knock: [D(circ(e[0], e[1], L * 0.15, 20))], add: blossom(e[0], e[1], L * 0.14, 5, R() * 3) });
  items.push({ add: [D(circ(x + s * L * 0.18, y + L * 0.12, L * 0.03, 10)), D(circ(x + s * L * 0.26, y + L * 0.17, L * 0.025, 10))] });
  return layered(items, Math.max(0.45, L * 0.02));
}
// a sunflower head: separate petals with a vein, a light ring, a dark seed disc with light seed dots
function sunflowerHead(cx, cy, R, seed = 1) {
  const eng = [], sil = [], np = R > 14 ? 17 : 12, rd = R * 0.48, gap = Math.max(0.5, R * 0.05);
  for (let i = 0; i < np; i++) {
    const a = TAU * i / np + seed * 0.37, b = [cx + (rd + gap) * Math.cos(a), cy + (rd + gap) * Math.sin(a)], tp = [cx + R * Math.cos(a), cy + R * Math.sin(a)];
    const w = Math.min(TAU * rd / np * 1.35, (R - rd) * 0.55);
    eng.push(leafD(b, tp, w, Math.max(0.45, R * 0.04)));
    sil.push(poly(leafPts([cx + rd * 0.8 * Math.cos(a), cy + rd * 0.8 * Math.sin(a)], tp, w)));
  }
  const dots = [], nd = Math.round(clamp(rd * rd / 3.4, 10, 150)), dr = clamp(rd * 0.065, 0.42, 1.3);
  for (let i = 1; i <= nd; i++) { const r = rd * 0.84 * Math.sqrt(i / nd), a = i * 2.39996; dots.push(circ(cx + r * Math.cos(a), cy + r * Math.sin(a), dr * (0.55 + 0.45 * r / rd), 10)); }
  eng.push(D(circ(cx, cy, rd, 48), ...dots));
  sil.push(D(circ(cx, cy, rd + gap, 40)));
  return { eng, sil };
}
// a whole sunflower: stem from (x, yb) up to the head at height h, two leaves
function sunflowerPlant(x, yb, h, R, lean = 0, seed = 1) {
  const top = [x + lean * h * 0.15, yb - h], st = bez([x, yb], [x, yb - h * 0.4], [top[0], top[1] + h * 0.35], top, 20);
  const eng = [...stroke(st, Math.max(1, R * 0.16), Math.max(0.8, R * 0.12))];
  const s1 = st[8], s2 = st[13];
  eng.push(leafD(s1, [s1[0] - R * 1.3, s1[1] - R * 0.5], R * 0.6, Math.max(0.45, R * 0.04), 0.6));
  eng.push(leafD(s2, [s2[0] + R * 1.2, s2[1] - R * 0.6], R * 0.55, Math.max(0.45, R * 0.04), -0.6));
  const hd = sunflowerHead(top[0], top[1], R, seed);
  return [...eng, ...hd.eng];
}
// a cat sitting, seen from the front, its feet at (cx, by), S tall. Returns { body (silhouette), eyes, nose (holes) }
function catSit(cx, by, S, flip = 1, look = 0, tail = true) {
  const p = (x, y) => [cx + flip * x * S, by + y * S];
  const sh = [];
  sh.push(ell(...p(0, -0.3), 0.27 * S, 0.3 * S));
  sh.push(ell(...p(0, -0.55), 0.18 * S, 0.22 * S));
  const hx = 0.02 * look, head = p(hx, -0.8);
  sh.push(ell(head[0], head[1], 0.19 * S, 0.165 * S));
  sh.push([p(hx - 0.18, -0.84), p(hx - 0.15, -1.0), p(hx - 0.05, -0.93)]);
  sh.push([p(hx + 0.18, -0.84), p(hx + 0.15, -1.0), p(hx + 0.05, -0.93)]);
  sh.push(ell(...p(-0.1, -0.025), 0.085 * S, 0.035 * S), ell(...p(0.1, -0.025), 0.085 * S, 0.035 * S));
  const body = sh.map(s => D(s));
  if (tail) body.push(...stroke(bez(p(0.2, -0.06), p(0.42, -0.02), p(0.52, -0.25), p(0.44, -0.4), 18), 0.075 * S, 0.055 * S));
  const eyes = [ell(...p(hx - 0.075, -0.8), 0.03 * S, 0.042 * S, 0, 16), ell(...p(hx + 0.075, -0.8), 0.03 * S, 0.042 * S, 0, 16)];
  const nose = [p(hx - 0.022, -0.745), p(hx + 0.022, -0.745), p(hx, -0.72)];
  return { body, eyes, nose };
}
// a cat curled up asleep, side view, lying on the line y = by, L long; flip = -1 faces right
function catLie(cx, by, L, flip = 1) {
  const p = (x, y) => [cx + flip * x * L, by + y * L];
  const sh = [ell(...p(0.04, -0.15), 0.3 * L, 0.15 * L), ell(...p(0.2, -0.17), 0.15 * L, 0.17 * L), ell(...p(-0.27, -0.2), 0.13 * L, 0.115 * L)];
  sh.push([p(-0.38, -0.25), p(-0.39, -0.38), p(-0.3, -0.3)], [p(-0.24, -0.31), p(-0.17, -0.41), p(-0.15, -0.28)]);
  sh.push(ell(...p(-0.3, -0.03), 0.14 * L, 0.032 * L));
  const body = [...sh.map(s => D(s)), ...stroke(bez(p(0.33, -0.05), p(0.4, 0.02), p(0.1, 0.0), p(-0.08, -0.03), 18), 0.055 * L, 0.04 * L)];
  const eye = (x, y) => { const pts = Array.from({ length: 9 }, (_, i) => { const a = Math.PI * i / 8; return p(x + 0.035 * Math.cos(a), y + 0.014 * Math.sin(a)); }); return pts.concat(pts.slice().reverse().map(([u, v]) => [u, v + 0.012 * L])); };
  return { body, eyes: [eye(-0.31, -0.21), eye(-0.215, -0.215)] };
}
function pawPrint(cx, cy, s, a = 0) {
  const P = (x, y) => { const c = Math.cos(a), si = Math.sin(a); return [cx + (x * c - y * si) * s, cy + (x * si + y * c) * s]; };
  const out = [D(ell(...P(0, 0.18), 0.32 * s, 0.26 * s, a, 24))];
  for (const [x, y] of [[-0.36, -0.12], [-0.13, -0.33], [0.13, -0.33], [0.36, -0.12]]) out.push(D(ell(...P(x, y), 0.11 * s, 0.14 * s, a, 16)));
  return out;
}
function yarnBall(cx, cy, r) { // a dark ball with light wound threads
  const sw = Math.max(0.45, r * 0.07), holes = [];
  for (const [a, k] of [[0.5, 0.55], [0.5, 0.15], [0.5, -0.25], [-0.9, 0.35], [-0.9, -0.1]]) {
    const pts = [];
    for (let i = 0; i <= 18; i++) { const t = -1.15 + 2.3 * i / 18, x = r * 0.86 * Math.sin(t), y = k * r + r * 0.2 * Math.cos(t) - r * 0.2; const c = Math.cos(a), s2 = Math.sin(a); pts.push([cx + x * c - y * s2, cy + x * s2 + y * c]); }
    const ok = pts.filter(([x, y]) => Math.hypot(x - cx, y - cy) < r - sw * 1.6);
    if (ok.length > 3) { const L = [], R = []; for (let i = 0; i < ok.length; i++) { const p = ok[Math.max(0, i - 1)], q = ok[Math.min(ok.length - 1, i + 1)], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; L.push([ok[i][0] - dy / l * sw / 2, ok[i][1] + dx / l * sw / 2]); R.push([ok[i][0] + dy / l * sw / 2, ok[i][1] - dx / l * sw / 2]); } holes.push([...L, ...R.reverse()]); }
  }
  return [D(circ(cx, cy, r, 48), ...holes)];
}
// a mountain ridge across x0..x1 (peaks up to h above base); seeded so it is the same every time
function ridgePts(x0, x1, base, h, seed, peaks, deep = 0.5) {
  const R = rng(seed), pts = [];
  const tops = peaks || [[0, 0.3], [0.13, 0.72], [0.27, 0.48], [0.43, 1], [0.57, 0.62], [0.74, 0.88], [0.88, 0.5], [1, 0.34]];
  for (let i = 0; i < tops.length - 1; i++) {
    const [u0, v0] = tops[i], [u1, v1] = tops[i + 1], um = (u0 + u1) / 2 + (R() - 0.5) * 0.03, vm = Math.min(v0, v1) * (1 - deep) * (0.84 + 0.32 * R());
    const seg = [[u0, v0], [u0 + (um - u0) * 0.5, v0 - (v0 - vm) * (0.45 + 0.2 * R())], [um, vm], [um + (u1 - um) * 0.5, vm + (v1 - vm) * (0.5 + 0.2 * R())]];
    for (const [u, v] of seg) pts.push([x0 + (x1 - x0) * u, base - h * v]);
  }
  pts.push([x1, base - h * tops[tops.length - 1][1]]);
  return pts;
}
// snow caps under each peak of a ridge (returned as holes for the engraved mountain)
function snowCaps(ridge, depth, peaks) {
  const caps = [];
  for (let i = 1; i < ridge.length - 1; i++) {
    const [x, y] = ridge[i];
    if (!(y < ridge[i - 1][1] && y < ridge[i + 1][1])) continue;
    const [lx, ly] = ridge[i - 1], [rx, ry] = ridge[i + 1], d = depth;
    const kl = d / Math.max(d, ly - y), kr = d / Math.max(d, ry - y);
    const L = [x + (lx - x) * kl, y + (ly - y) * kl], Rr = [x + (rx - x) * kr, y + (ry - y) * kr];
    const z = [], n = 6;
    for (let j = 0; j <= n; j++) { const u = j / n, px = L[0] + (Rr[0] - L[0]) * u, py = L[1] + (Rr[1] - L[1]) * u; z.push([px, py + (j % 2 ? d * 0.28 : -d * 0.05)]); }
    caps.push([[x, y + 0.6], ...z.reverse().map(([px, py]) => [px, py])].map(([px, py], k) => k ? [px, py - 0.4] : [px, py]));
  }
  return caps.filter(c => Math.abs(areaP(c)) > 2);
}
function pine(x, yb, h, w = h * 0.5) {
  const tiers = 4, pts = [];
  for (let i = 0; i < tiers; i++) { const yT = yb - h + h * 0.82 * i / tiers, yB = yb - h + h * 0.82 * (i + 1.35) / tiers, ww = w * (0.35 + 0.65 * (i + 1) / tiers) / 2; pts.push([[x, yT], [x + ww, yB], [x - ww, yB]]); }
  pts.push([[x - w * 0.06, yb - h * 0.2], [x + w * 0.06, yb - h * 0.2], [x + w * 0.06, yb], [x - w * 0.06, yb]]);
  return pts.map(p => D(p));
}
function bird(x, y, s) {
  const L = bez([x - s, y - s * 0.15], [x - s * 0.6, y - s * 0.55], [x - s * 0.2, y - s * 0.45], [x, y], 10);
  const R = bez([x, y], [x + s * 0.2, y - s * 0.45], [x + s * 0.6, y - s * 0.55], [x + s, y - s * 0.15], 10);
  return stroke([...L, ...R.slice(1)], Math.max(0.6, s * 0.16), Math.max(0.5, s * 0.1));
}
// a garland: a wavy vine from x0 to x1 around y with leaves and little flowers
function vine(x0, x1, y, amp, s, seed = 5) {
  const R = rng(seed), out = [], n = Math.max(8, Math.round((x1 - x0) / (s * 1.2)));
  const pts = Array.from({ length: n * 6 + 1 }, (_, i) => { const u = i / (n * 6); return [x0 + (x1 - x0) * u, y + amp * Math.sin(u * n * Math.PI)]; });
  out.push(...stroke(pts, Math.max(0.6, s * 0.09)));
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, x = x0 + (x1 - x0) * u, yy = y + amp * Math.sin((i + 0.5) * Math.PI), up = i % 2 ? 1 : -1;
    out.push(leafD([x, yy], [x + s * 0.55 * (R() - 0.5), yy + up * s * 0.75], s * 0.38, Math.max(0.45, s * 0.04)));
    if (i % 2 === 0) out.push(...blossom(x + s * 0.45, yy - up * s * 0.15, s * 0.3, 5, R() * 3));
  }
  return out;
}
// a couple holding hands (the app's own wedding couple), fitted into a box
function coupleArt(x0, y0, x1, y1) {
  const c = WED_COUPLE(2.2);
  const ds = [...[].concat(c.cut)];
  const b = bboxOf(ds), k = Math.min((x1 - x0) / b.w, (y1 - y0) / b.h);
  const eng = [...[].concat(c.eng || [])];
  const m = ds2 => moveD(ds2, (x0 + x1) / 2 - (b.x0 + b.w / 2) * k, y1 - (b.y0 + b.h) * k, k);
  return { sil: m(ds), lines: m(eng) };
}

// ---------------------------------------------------------------- shared parts: feet with a brace, splice plates
const slotOf = (t, kerf) => t + 0.2 - kerf;
// a foot with a slot for the plate's tab and a slot for the brace behind it
function footPart(name, label, tw, t, kerf, fd) {
  const sw = slotOf(t, kerf), fl = f(tw + 34), ys = f(fd * 0.36), bd = f(Math.min(fd - ys - sw / 2 - 10, 120));
  const cut = [poly(rrPts(-kerf / 2, -kerf / 2, fl + kerf / 2, fd + kerf / 2, 10)), rect(fl / 2 - (tw + 0.4 - kerf) / 2, ys - sw / 2, fl / 2 + (tw + 0.4 - kerf) / 2, ys + sw / 2)];
  const bs = [ys + sw / 2 + 4, ys + sw / 2 + 4 + bd - 10];
  cut.push(rect(fl / 2 - sw / 2, bs[0], fl / 2 + sw / 2, bs[1]));
  return { part: { name, label, w: fl, h: f(fd), cut, eng: [], score: [] }, slot: [fl / 2, ys], braceLen: bd - 10, bd };
}
// a brace: glued behind the plate, its tab in the foot's second slot
function bracePart(name, label, hb, bd, t, kerf) {
  const k2 = kerf / 2, tabL = bd - 10;
  const curve = bez([9, 0], [9 + bd * 0.12, hb * 0.55], [bd * 0.55, hb * 0.92], [bd, hb], 16);
  const pts = [[0, 0], ...curve, [bd, hb], [4 + tabL, hb], [4 + tabL, hb + t], [4, hb + t], [4, hb], [0, hb]];
  return { name, label, w: f(bd), h: f(hb + t), cut: [poly(offsetPts(pts, k2))], eng: [], score: [] };
}
function splicePart(name, label, w, h, kerf) {
  return { name, label, w: f(w), h: f(h), cut: [poly(rrPts(-kerf / 2, -kerf / 2, w + kerf / 2, h + kerf / 2, 4))], eng: [], score: [] };
}

// ---------------------------------------------------------------- the year plate
const PLATE_K = { // header and footer height (x width), how far art rises above the top
  modern: { head: 0.12, foot: 0 },
  floral: { head: 0.12, foot: 0.06 },
  mountains: { head: 0.22, foot: 0.08 },
  sunflowers: { head: 0.12, foot: 0.13 },
  cats: { head: 0.12, foot: 0.085 },
  couple: { head: 0.14, foot: 0.13 },
};
function parseDate(s) { const m = String(s || '').match(/(\d{4})\D(\d{1,2})\D(\d{1,2})/); return m ? { y: +m[1], m: +m[2], d: +m[3] } : null; }

// horizontal hatch lines (each w wide, every step) inside a polygon: an engraved light shade
function hatch(pts, step, w) {
  let y0 = Infinity, y1 = -Infinity; for (const [, y] of pts) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const out = [];
  for (let y = y0 + step * 0.6; y < y1; y += step) {
    const xs = [];
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; if ((p[1] <= y) !== (q[1] <= y)) xs.push(p[0] + (y - p[1]) * (q[0] - p[0]) / (q[1] - p[1])); }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) if (xs[k + 1] - xs[k] > w * 2) out.push(rect(xs[k] + w * 0.6, y - w / 2, xs[k + 1] - w * 0.6, y + w / 2));
  }
  return out;
}
// theme art for a plate W x H (border m, header box head, footer box foot).
// crown = shapes joined to the outline (they stick out), grown = silhouettes joined to the outline with a margin,
// eng = engraving, frames = frame lines (cut back where knock shapes sit on them).
async function plateArt(th, A, o, ctx, { frame = true, crownArt = true } = {}) {
  const { W, H, m, head, foot } = A, crown = [], grown = [], eng = [], frames = [], knock = [];
  const lw = clamp(W * 0.0022, 0.55, 1.1), hasFoot = foot && foot.y1 > foot.y0 + 1, fh = hasFoot ? foot.y1 - foot.y0 : 0;
  const frameLine = (inset, w, from = 0) => { if (!frame) return; const r = ringPath(rrPts(inset, inset, W - inset, H - inset, Math.max(2, W * 0.03 - inset * 0.6)), w); frames.push(...(from ? clipBox([r], -1, from, W + 1, H + 1) : [r])); };
  const silhouette = (body, holes) => { const k = compose([{ add: body }, { sub: holes }], { connect: false, pad: 1, smooth: 0.12 }); return k.d ? moveD([k.d], -k.dx, -k.dy) : []; };
  if (th === 'modern') {
    frameLine(m * 0.4, lw * 1.4); frameLine(m * 0.7, lw * 0.6);
    A.rules = true;
  }
  if (th === 'floral') {
    frameLine(m * 0.55, lw);
    if (crownArt) {
      const S = W * 0.2;
      for (const [cx, cy, qa, sd] of [[m * 0.55, m * 0.55, -135 * DEG, 3], [W - m * 0.55, H - m * 0.55, 45 * DEG, 8]]) {
        const b = floralCorner(cx, cy, S, qa, sd); eng.push(...b.eng); grown.push(...b.sil); knock.push(...b.sil);
      }
    }
    if (A.yearSprays !== false) { const yc = (head.y0 + head.y1) / 2 + (head.y1 - head.y0) * 0.05, L = W * 0.12; A.sprays = { yc, L }; }
    if (hasFoot) eng.push(...vine(foot.x0 + W * 0.16, foot.x1 - W * 0.16, (foot.y0 + foot.y1) / 2, fh * 0.12, fh * 0.75, 7));
  }
  if (th === 'mountains') {
    const hc = W * 0.1, hh = head.y1 - head.y0, y0 = crownArt ? 0 : head.y0 + hc;
    const ridge = ridgePts(0, W, y0, hc, 11, [[0, 0.35], [0.12, 0.62], [0.3, 0.42], [0.47, 1], [0.62, 0.55], [0.8, 0.85], [0.92, 0.5], [1, 0.38]], 0.55);
    if (crownArt) crown.push(poly([[0, y0 + 4], ...ridge, [W, y0 + 4]]));
    // the far peaks: a line along the edge and a jagged snow line under each peak
    eng.push(...stroke(ridge.map(([x, y]) => [x, y + 2.2]).filter(([x]) => x > 2 && x < W - 2), lw * 1.1));
    for (let i = 1; i < ridge.length - 1; i++) {
      const [x, y] = ridge[i];
      if (!(y < ridge[i - 1][1] - 2 && y < ridge[i + 1][1] - 2)) continue;
      const dd = Math.min(hc * 0.42, ridge[i - 1][1] - y, ridge[i + 1][1] - y) * 0.8, L = ridge[i - 1], Rr = ridge[i + 1];
      const a = [x + (L[0] - x) * dd / (L[1] - y), y + dd], b = [x + (Rr[0] - x) * dd / (Rr[1] - y), y + dd];
      const z = Array.from({ length: 7 }, (_, j) => [a[0] + (b[0] - a[0]) * j / 6, a[1] + (j % 2 ? -dd * 0.25 : 0) + 2]);
      eng.push(...stroke(z, lw * 1.2));
      eng.push(...hatch([[x + 0.6, y + 3.3], [b[0] - 0.8, b[1] + 1.2], [x + (b[0] - x) * 0.45, y + dd * 0.75]], Math.max(1.1, lw * 1.7), lw * 0.6));
    }
    // the middle range, shaded with lines, deep valleys
    const yM = y0 + hh * 0.42;
    const mid = ridgePts(-2, W + 2, yM, hh * 0.38, 17, [[0, 0.5], [0.1, 0.85], [0.24, 0.45], [0.37, 0.75], [0.53, 0.35], [0.67, 0.95], [0.82, 0.5], [0.93, 0.7], [1, 0.45]], 0.85);
    eng.push(...hatch([...mid, [W + 2, yM + 2], [-2, yM + 2]], Math.max(1.3, lw * 2), lw * 0.7));
    // a forest line on a gentle hill, then the ground
    const yG = y0 + hh * 0.52, R = rng(6), hill = x => yG - hh * 0.05 * Math.sin(Math.PI * x / W * 2.2 + 0.4);
    const hillPts = Array.from({ length: 41 }, (_, i) => [-1 + (W + 2) * i / 40, hill(-1 + (W + 2) * i / 40)]);
    eng.push(D([...hillPts, [W + 1, yG + 2.5], [-1, yG + 2.5]]));
    for (let x = m * 0.8; x < W - m * 0.8; x += hh * (0.07 + 0.05 * R())) { if (Math.abs(x - W / 2) < W * 0.28 && R() < 0.65) continue; eng.push(...pine(x, hill(x) + 1, hh * (0.12 + 0.12 * R()))); }
    for (const [x, y, sz] of [[W * 0.3, y0 - hc * 0.15, W * 0.013], [W * 0.335, y0 - hc * 0.32, W * 0.009], [W * 0.66, y0 - hc * 0.05, W * 0.011]]) eng.push(...bird(x, y, sz));
    A.yearBox = { x0: head.x0 + W * 0.16, y0: yG + 4, x1: head.x1 - W * 0.16, y1: head.y1 + hh * 0.04 };
    if (frame) frames.push(...clipBox([ringPath(rrPts(m * 0.55, m * 0.55, W - m * 0.55, H - m * 0.55, 4), lw)], -1, yG + 2, W + 1, H + 1));
    if (hasFoot) {
      const yb = foot.y1, R2 = rng(4);
      eng.push(...stroke(bez([foot.x0, yb - fh * 0.05], [W * 0.35, yb - fh * 0.3], [W * 0.65, yb + fh * 0.1], [foot.x1, yb - fh * 0.12], 30), lw * 1.2));
      for (let x = foot.x0 + fh * 0.3; x < foot.x1 - fh * 0.2; x += fh * (0.42 + 0.2 * R2())) { const h = fh * (0.55 + 0.4 * R2()); eng.push(...pine(x, yb - fh * 0.1 + (x / W - 0.5) * fh * 0.08, h)); }
    }
  }
  if (th === 'sunflowers') {
    frameLine(m * 0.55, lw);
    if (crownArt) {
      const R = W * 0.085;
      for (const [cx, sd] of [[R * 0.7, 2], [W - R * 0.7, 5]]) { const hd = sunflowerHead(cx, R * 0.7, R, sd); eng.push(...hd.eng); grown.push(...hd.sil); knock.push(...hd.sil); }
    }
    if (hasFoot) {
      const yb = foot.y1 - fh * 0.02, Rr = rng(9);
      eng.push(...stroke(bez([foot.x0, yb - fh * 0.12], [W * 0.3, yb - fh * 0.32], [W * 0.7, yb - fh * 0.05], [foot.x1, yb - fh * 0.25], 30), lw * 1.1));
      const n = Math.max(5, Math.round((foot.x1 - foot.x0) / (fh * 0.66)));
      for (let i = 0; i < n; i++) {
        const x = foot.x0 + (foot.x1 - foot.x0) * (i + 0.5) / n + (Rr() - 0.5) * fh * 0.1, hh = fh * [0.95, 0.68, 0.84, 0.6, 0.9, 0.72][i % 6], r = fh * (0.2 + 0.05 * Rr());
        eng.push(...sunflowerPlant(x, yb, hh - r, r, (Rr() - 0.5) * 0.8, i));
      }
    }
  }
  if (th === 'cats') {
    frameLine(m * 0.55, lw);
    if (crownArt) {
      const S1 = W * 0.13, S2 = W * 0.1;
      const c1 = catSit(W * 0.14, 2.5, S1, 1, 1, true), c2 = catSit(W * 0.83, 2.5, S2, -1, -1, false);
      for (const c of [c1, c2]) { grown.push(...c.body); eng.push(...silhouette(c.body, [...c.eyes.map(e => D(e)), D(c.nose)])); }
      // the small cat's tail hangs down over the edge
      const tx = W * 0.83 + S2 * 0.12, tail = bez([tx, -S2 * 0.08], [tx + S2 * 0.32, S2 * 0.25], [tx - S2 * 0.12, S2 * 0.55], [tx + S2 * 0.1, S2 * 0.85], 22);
      const td = stroke(tail, S2 * 0.08, S2 * 0.055); eng.push(...td); grown.push(...stroke(tail.slice(0, 5), S2 * 0.08)); knock.push(...td);
    }
    if (hasFoot) {
      const L = fh * 2.1, cl = catLie(foot.x0 + L * 0.45, foot.y1 - fh * 0.04, L, 1);
      eng.push(...silhouette(cl.body, cl.eyes.map(e => D(e))));
      const yr = fh * 0.3, bx = foot.x1 - yr * 1.3, by = foot.y1 - yr - fh * 0.04;
      eng.push(...yarnBall(bx, by, yr));
      eng.push(...stroke(bez([bx - yr * 0.9, by + yr * 0.5], [bx - fh * 1.1, foot.y1 + fh * 0.02], [bx - fh * 1.7, foot.y0 + fh * 0.45], [bx - fh * 2.4, foot.y1 - fh * 0.08], 30), lw));
      const xa = foot.x0 + L * 0.95, xb = bx - fh * 2.7, nP = Math.max(3, Math.round((xb - xa) / (fh * 0.55)));
      for (let i = 0; i < nP; i++) { const x = xa + (xb - xa) * i / Math.max(1, nP - 1), y = foot.y0 + fh * (i % 2 ? 0.3 : 0.62); eng.push(...pawPrint(x, y, fh * 0.24, 1.45 + (i % 2 ? -0.15 : 0.15))); }
    }
  }
  if (th === 'couple') {
    frameLine(m * 0.55, lw * 0.8);
    const hw = clamp(W * 0.3, 60, 120), hcy = crownArt ? hw * 0.14 - hw * 0.48 : head.y0 + hw * 0.43, hp = heartPts(W / 2, hcy, hw);
    if (crownArt) { crown.push(D(hp)); knock.push(D(hp)); }
    eng.push(ringPath(offsetPts(hp, -hw * 0.04), lw * 1.4));
    const n1 = String(o.name1 || '').trim(), n2 = String(o.name2 || '').trim(), jn = String(o.joiner ?? '&').trim(), dt = parseDate(o.date);
    const nf = o.nameFont || 'greatvibes';
    if (n1 && n2) {
      const t1 = await shapeT(ctx, n1, fontForText(n1, nf)), t2 = await shapeT(ctx, n2, fontForText(n2, nf));
      eng.push(...place(t1, W / 2, hcy - hw * 0.135, hw * 0.66, hw * 0.15, hw * 0.12), ...place(t2, W / 2, hcy + hw * 0.08, hw * 0.56, hw * 0.16, hw * 0.13));
      if (jn) eng.push(...place(await shapeT(ctx, jn, fontForText(jn, nf)), W / 2, hcy - hw * 0.03, hw * 0.2, hw * 0.07, hw * 0.055));
    } else if (n1 || n2) eng.push(...place(await shapeT(ctx, n1 || n2, fontForText(n1 || n2, nf)), W / 2, hcy - hw * 0.08, hw * 0.62, hw * 0.24, hw * 0.18));
    if (dt) { const ds = A.num ? `${A.num(dt.d)} . ${A.num(dt.m)} . ${A.num(dt.y)}` : `${dt.d} . ${dt.m} . ${dt.y}`; eng.push(...place(await shapeT(ctx, A.ar ? [ds].join('') : ds, A.ar ? 'naskh' : 'poppins'), W / 2, hcy + hw * 0.205, hw * 0.3, hw * 0.06, hw * 0.042)); }
    else if (!n1 && !n2) eng.push(D(heartPts(W / 2, hcy, hw * 0.3)));
    if (crownArt) A.yearBox = { x0: head.x0 + W * 0.2, y0: Math.max(head.y0, hcy + hw * 0.5), x1: head.x1 - W * 0.2, y1: head.y1 };
    for (const s of [0, 1]) for (let y = H * 0.12; y < H - m * 2; y += m * 1.9) { const x = s ? W - m * 0.55 : m * 0.55; eng.push(D(heartPts(x, y, m * 0.55))); }
    if (hasFoot) {
      const ca = coupleArt(W / 2 - fh * 0.5, foot.y0 + fh * 0.04, W / 2 + fh * 0.5, foot.y1 - fh * 0.02);
      eng.push(...ca.sil);
      for (const [dx, dy, s] of [[-0.62, 0.3, 0.2], [-0.92, 0.55, 0.13], [-1.18, 0.22, 0.1], [0.62, 0.35, 0.18], [0.9, 0.6, 0.12], [1.15, 0.25, 0.09]]) eng.push(D(heartPts(W / 2 + dx * fh, foot.y0 + dy * fh, s * fh)));
    }
  }
  if (frames.length) {
    if (knock.length) { const c = compose([{ add: frames }, { sub: knock, grow: Math.max(1.2, W * 0.004) }], { connect: false, pad: 1, minIsland: 0.3, smooth: 0.1 }); if (c.d) eng.push(...moveD([c.d], -c.dx, -c.dy)); }
    else eng.push(...frames);
  }
  return { crown, grown, eng };
}

async function yearPlateParts(o, ctx) {
  const t = o.t, kerf = o.kerf;
  const n = calNames(o), year = clamp(Math.round(+o.year) || 2027, 1900, 2200);
  const th = CAL2_THEMES[o.theme] ? o.theme : 'modern', PK = PLATE_K[th];
  const [cols, rows] = { wide: [4, 3], tall: [3, 4], strip: [6, 2] }[o.layout] || [4, 3];
  const W = o.size, m = clamp(W * 0.04, 8, 16), pad = W * 0.018, gx = W * 0.024, gy = W * 0.018;
  const bw = (W - 2 * (m + pad) - (cols - 1) * gx) / cols;
  const blockH = bw * (0.17 + (n.heads ? 0.1 : 0) + 6 * 0.118);
  const headH = W * PK.head * (cols === 6 ? 0.8 : 1), footH = W * PK.foot * (cols === 6 ? 0.75 : 1);
  const words = String(o.words || '').trim(), wordsH = words ? W * 0.05 : 0;
  let y = m + pad;
  const head = { x0: m + pad, y0: y, x1: W - m - pad, y1: y + headH };
  y += headH + gy;
  const gridY = y;
  y += rows * blockH + (rows - 1) * gy;
  const wordsBox = { x0: m + pad, y0: y + gy * 0.6, x1: W - m - pad, y1: y + gy * 0.6 + wordsH };
  if (wordsH) y += gy * 0.6 + wordsH;
  const foot = { x0: m + pad, y0: y + (footH ? gy * 0.6 : 0), x1: W - m - pad, y1: y + (footH ? gy * 0.6 + footH : 0) };
  y = foot.y1;
  const H = y + pad + m;
  const notes = [], steps = [], warnings = [];
  const A = { W, H, m, head, foot, num: n.num, ar: n.ar, yearBox: { x0: head.x0 + W * 0.18, y0: head.y0, x1: head.x1 - W * 0.18, y1: head.y1 } };
  // the special day (couple theme): a heart round it when it falls in this year
  const dt = th === 'couple' ? parseDate(o.date) : null, markM = dt && dt.y === year ? dt.m - 1 : -1;
  if (dt && dt.y !== year) notes.push(`The date ${o.date} is not in ${year}, so no day gets a heart. Set the year to ${dt.y} to mark it.`);
  const art = await plateArt(th, A, o, ctx);
  const eng = [...art.eng], exact = [], solid = [];
  // the year
  const yTx = await shapeT(ctx, n.num(year), n.ar ? 'naskh' : (o.yearFont || o.font || 'playfair'));
  const yb = A.yearBox, yh = (yb.y1 - yb.y0);
  const yearDs = place(yTx, (yb.x0 + yb.x1) / 2, (yb.y0 + yb.y1) / 2, yb.x1 - yb.x0, yh * 0.82, yh * 0.78);
  (n.ar ? eng : exact).push(...yearDs);
  if (A.sprays) { const b = bboxOf(yearDs), L = Math.min(A.sprays.L, (b.x0 - head.x0) * 0.8); if (L > 12) { eng.push(...spray(b.x0 - W * 0.02, A.sprays.yc, L, -1, 2), ...spray(b.x1 + W * 0.02, A.sprays.yc, L, 1, 5)); } }
  if (A.rules) { const b = bboxOf(yearDs), cy = (yb.y0 + yb.y1) / 2, lw = clamp(W * 0.0022, 0.55, 1.1); eng.push(rect(head.x0 + 2, cy - lw / 2, b.x0 - W * 0.03, cy + lw / 2), rect(b.x1 + W * 0.03, cy - lw / 2, head.x1 - 2, cy + lw / 2)); }
  // twelve months
  for (let i = 0; i < 12; i++) {
    const r = Math.floor(i / cols), c = i % cols, cc = n.rtl ? cols - 1 - c : c;
    const x0 = m + pad + cc * (bw + gx), y0 = gridY + r * (blockH + gy);
    const b = await monthBlock(ctx, n, year, i, x0, y0, bw, { mark: i === markM ? dt.d : 0 });
    eng.push(...b.eng); exact.push(...b.exact);
  }
  if (words) { const wt = await shapeT(ctx, words, fontForText(words, o.font2 || o.font)); eng.push(...place(wt, W / 2, (wordsBox.y0 + wordsBox.y1) / 2, W * 0.7, wordsH * 0.9, wordsH * 0.75)); }
  // the outline: a rounded plate, art that sticks out, tabs for the feet (stand) or two holes (wall)
  const stand = o.use !== 'wall', tw = f(clamp(W * 0.12, 24, 50)), tabX = [W * 0.25, W * 0.75];
  const base = [poly(rrPts(0, 0, W, H, th === 'mountains' ? 2 : Math.max(4, W * 0.03)))];
  if (stand) for (const x of tabX) base.push(rect(x - tw / 2, H - 2, x + tw / 2, H + t));
  const layers = [{ add: [...base, ...art.crown] }];
  if (art.grown.length) layers.push({ add: art.grown, grow: 1.3 });
  const holes = [];
  if (!stand) for (const x of [W / 2 - W * 0.22, W / 2 + W * 0.22]) { holes.push(circleD(x, m * 0.62 + 0.6, 2.25)); eng.push(ringPath(circ(x, m * 0.62 + 0.6, 4.2, 40), 0.7)); }
  if (holes.length) layers.push({ sub: holes });
  const c = compose(layers, { pad: 2, bridge: 3, minIsland: 2, minHole: 2, smooth: 0.25 });
  const outline = moveD([c.d], -c.dx, -c.dy)[0]; // back in plate coordinates
  const ob = bboxOf([outline]);
  // split in parts when it is bigger than the bed
  const MAXP = 392, xs = [], ys = [];
  const gapsX = Array.from({ length: cols - 1 }, (_, i) => m + pad + (i + 1) * (bw + gx) - gx / 2);
  const gapsY = [head.y1 + gy / 2, ...Array.from({ length: rows - 1 }, (_, i) => gridY + (i + 1) * (blockH + gy) - gy / 2)];
  const pick = (lo, hi, gaps, out) => { const nP = Math.ceil((hi - lo) / MAXP); for (let k = 1; k < nP; k++) { const want = lo + (hi - lo) * k / nP; const g = gaps.slice().sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0]; if (g !== undefined && !out.includes(g)) out.push(g); } out.sort((a, b) => a - b); };
  if (ob.w > MAXP) pick(ob.x0, ob.x1, gapsX, xs);
  if (ob.h > MAXP) pick(ob.y0, ob.y1, gapsY, ys);
  const bx = [ob.x0 - 1, ...xs, ob.x1 + 1], by = [ob.y0 - 1, ...ys, ob.y1 + 1];
  const parts = [], lay = [];
  const nParts = (bx.length - 1) * (by.length - 1);
  for (let j = 0; j < by.length - 1; j++) for (let i = 0; i < bx.length - 1; i++) {
    const k = j * (bx.length - 1) + i + 1;
    const X0 = bx[i], X1 = bx[i + 1], Y0 = by[j], Y1 = by[j + 1];
    const cut = nParts > 1 ? clipBox([outline], X0, Y0, X1, Y1) : [outline];
    const pb = bboxOf(cut);
    const sh = ds => moveD(ds.filter(Boolean), -pb.x0, -pb.y0);
    const pe = nParts > 1 ? clipBox(eng, X0, Y0, X1, Y1) : eng, px = nParts > 1 ? clipBox(exact, X0, Y0, X1, Y1) : exact, ps = nParts > 1 ? clipBox(solid, X0, Y0, X1, Y1) : solid;
    const name = nParts > 1 ? `plate-${k}` : 'plate';
    parts.push({ name, label: nParts > 1 ? `Calendar plate, part ${k} of ${nParts}` : 'Calendar plate', w: f(pb.w), h: f(pb.h), cut: sh(cut), eng: sh([...pe, ...ps]), engExact: sh(px), score: [], res: 10 });
    lay.push({ name, x: pb.x0, y: pb.y0 });
  }
  parts[0].main = true;
  // splice plates across the back of each joint
  for (const [k, x] of xs.entries()) { const h = Math.min(MAXP, (H - 2 * m) * 0.7); parts.push(splicePart(`splice-v${k + 1}`, `Splice plate (glue across the back of the upright joint ${k + 1})`, 70, h, kerf)); }
  for (const [k, yy] of ys.entries()) { const w = Math.min(MAXP, W * 0.7); parts.push(splicePart(`splice-h${k + 1}`, `Splice plate (glue across the back of the level joint ${k + 1})`, w, 60, kerf)); }
  const view = { kind: 'cal2', t, layout: [] };
  if (stand) {
    const fd = clamp(H * 0.3, 60, 120), hb = f(clamp(H * 0.4, 50, 170));
    tabX.forEach((x, i) => {
      const F = footPart(`foot-${i + 1}`, `Foot ${i + 1} (slots for the plate and the brace)`, tw, t, kerf, fd);
      parts.push(F.part);
      parts.push(bracePart(`brace-${i + 1}`, `Brace ${i + 1} (glue behind the plate)`, hb, F.bd, t, kerf));
      view.layout.push({ name: F.part.name, x: x - F.slot[0], y: H + t * 0.5 - F.slot[1] * 0.36, sy: 0.36 });
    });
  }
  view.layout.push(...lay);
  notes.push(...langNotes(n));
  notes.push(`${year}: weeks start on ${CAL_DAYS.en[n.ws]}. Every month grid is worked out for this year.`);
  if (nParts > 1) notes.push(`The plate is bigger than the 400 × 400 mm bed, so it is cut in ${nParts} parts along the gaps between the months. Splice plates glue across the back of each joint.`);
  if (bw / 7 < 7) warnings.push(`The day numbers are small (${f(bw / 7 * 0.45)} mm). Make the plate wider or choose fewer months across.`);
  steps.push('Engrave first (the numbers are fine detail: use a fine line interval), then cut.');
  if (nParts > 1) steps.push('Lay the parts face down in order, glue the joints and glue the splice plates across the back. Press flat under weights until dry.');
  if (stand) {
    steps.push('Push each brace tab into the long slot of its foot, then push the plate tabs into the front slots.');
    steps.push('Glue each brace to the back of the plate so the plate stands straight.');
  } else steps.push('Hang it on two small nails or screws through the holes at the top.');
  steps.push('Seal with clear oil or spray varnish so the engraving stays clean.');
  const sizeText = `${Math.round(ob.w)} × ${Math.round(ob.h)} mm ${year} calendar plate (${CAL_LANGS[n.lang]})${nParts > 1 ? `, in ${nParts} parts` : ''}`;
  return { parts, notes, steps, warnings, sizeText, view };
}

// ---------------------------------------------------------------- helpers for the desk calendars
const isArFont = font => /naskh|syriac|amiri|kufi|vazir/.test(font);
const newPart = (name, label, w, h, cut, extra = {}) => ({ name, label, w: f(w), h: f(h), cut, eng: [], engExact: [], score: [], ...extra });
// text into a part: Arabic script goes to eng (cleaned), Latin to engExact (kept as it is)
async function putText(ctx, p, s, font, cx, cy, maxW, maxH, hFix, align = 'c') {
  const tx = await shapeT(ctx, s, font);
  if (!tx?.b?.w) return null;
  const k = fitK(tx, maxW, maxH, hFix);
  const x = align === 'l' ? cx - tx.b.x0 * k : align === 'r' ? cx - (tx.b.x0 + tx.b.w) * k : cx - (tx.b.x0 + tx.b.w / 2) * k;
  const ds = moveD(tx.d, x, cy - (tx.b.y0 + tx.b.h / 2) * k, k);
  (isArFont(font) ? p.eng : p.engExact).push(...ds);
  return bboxOf(ds);
}
// a rounded plate as exact points, with notches cut down into the top edge and tabs down from the bottom edge
function plateWith(W, H, r, { notches = [], tabs = [] } = {}) {
  const rr = rrPts(0, 0, W, H, r), n = (rr.length / 4) | 0;
  const pts = [];
  for (let i = 0; i < rr.length; i++) {
    pts.push(rr[i]);
    if (i === 2 * n - 1) for (const tb of [...tabs].sort((a, b) => b.x - a.x)) pts.push([tb.x + tb.w / 2, H], [tb.x + tb.w / 2, H + tb.L], [tb.x - tb.w / 2, H + tb.L], [tb.x - tb.w / 2, H]);
  }
  for (const nt of [...notches].sort((a, b) => a.x0 - b.x0)) pts.push([nt.x0, 0], [nt.x0, nt.d], [nt.x1, nt.d], [nt.x1, 0]);
  return pts;
}
// a wall with tabs on its bottom edge; top = points along the top from x = 0 to x = len (y down), h = bottom
function tabWall(name, label, len, top, h, tabs, tw, tabL, kerf) {
  const pts = [...top, [len, h]];
  for (const xc of [...tabs].sort((a, b) => b - a)) pts.push([xc + tw / 2, h], [xc + tw / 2, h + tabL], [xc - tw / 2, h + tabL], [xc - tw / 2, h]);
  pts.push([0, h]);
  return newPart(name, label, len, h + tabL, [poly(offsetPts(pts, kerf / 2))]);
}
const tabSpots = (len, tw) => { const k = Math.max(1, Math.round(len / 50)); return Array.from({ length: k }, (_, i) => (i + 0.5) * len / k); };
// a slot for a tab: along x (horizontal) or along y, centred on (cx, cy)
const slotR = (cx, cy, tw, t, kerf, alongX = true) => { const L = tw + 0.4 - kerf, s = slotOf(t, kerf); return alongX ? rect(cx - L / 2, cy - s / 2, cx + L / 2, cy + s / 2) : rect(cx - s / 2, cy - L / 2, cx + s / 2, cy + L / 2); };
// the thin engraved frame round a face
const faceRing = (w, h, inset, lw, r) => ringPath(rrPts(inset, inset, w - inset, h - inset, r ?? Math.max(1.5, Math.min(w, h) * 0.08)), lw);
const sampleDay = (o, year) => { const d = parseDate(o.date); return d ? { d: d.d, m: d.m - 1, y: year } : { d: 27, m: 11, y: year }; };

// ---------------------------------------------------------------- 2. perpetual block calendar
async function blockParts(o, ctx) {
  const t = o.t, kerf = o.kerf, c = f(o.size), n = calNames(o);
  const s = f(c / 3), L = f(clamp(c * 1.75, 80, 190));
  const parts = [], notes = [], steps = [], warnings = [];
  const FACES = ['front', 'top', 'back', 'bottom', 'left', 'right'];
  const digitFont = n.ar ? 'naskh' : (o.numFont || 'playfair');
  const CUBES = [[0, 1, 2, 3, 4, 5], [0, 1, 2, 6, 7, 8]];
  const lw = clamp(c * 0.012, 0.5, 0.9);
  if (t > c / 9) warnings.push(`The wood is thick for ${c} mm cubes. Make the cubes bigger or use thinner wood.`);
  for (let k = 0; k < 2; k++) {
    const B = fingerBox({ X: c, Y: c, Z: c, t, kerf, top: true, bottom: true });
    for (let i = 0; i < 6; i++) {
      const dg = CUBES[k][i], p = newPart(`cube${k + 1}-${dg}`, dg === 6 ? `Day cube ${k + 1}, side 6 and 9` : `Day cube ${k + 1}, side ${dg}`, c, c, [B[FACES[i]].d]);
      p.eng.push(faceRing(c, c, t + c * 0.05, lw));
      if (dg === 6 && n.ar) { // Arabic 6 and 9 do not turn into each other: both on one side, one upside down
        const t6 = await shapeT(ctx, n.num(6), 'naskh'), t9 = await shapeT(ctx, n.num(9), 'naskh');
        p.eng.push(...place(t6, c / 2, c * 0.33, c * 0.5, c * 0.28, c * 0.26));
        p.eng.push(...xformD(place(t9, c / 2, c * 0.33, c * 0.5, c * 0.28, c * 0.26), [-1, 0, 0, -1, c, c]));
        p.eng.push(rect(c * 0.3, c / 2 - lw / 2, c * 0.7, c / 2 + lw / 2));
      } else {
        const tx = await shapeT(ctx, n.num(dg), digitFont), ds = place(tx, c / 2, c / 2, c * 0.6, c * 0.6, c * 0.56), b = bboxOf(ds);
        p.eng.push(...ds); // cleaned: some digits are drawn from overlapping strokes
        if (dg === 6 && b) p.eng.push(circleD(b.x1 + c * 0.065, b.y1 - c * 0.035, c * 0.035)); // the dot tells 6 from 9
      }
      parts.push(p);
    }
  }
  // three month bars, four months each (front, top, back, bottom), plain ends
  const mFont = n.numberedMonths ? n.numFont : n.mFont, BF = ['front', 'top', 'back', 'bottom'];
  for (let b = 0; b < 3; b++) {
    const B = fingerBox({ X: L, Y: s, Z: s, t, kerf, top: true, bottom: true });
    for (let i = 0; i < 4; i++) {
      const m = b + 3 * i, p = newPart(`bar${b + 1}-m${m + 1}`, `Month bar ${b + 1}, side ${m + 1}`, L, s, [B[BF[i]].d]);
      p.eng.push(faceRing(L, s, t + 1.2, lw * 0.8, s * 0.12));
      for (const x of [t + 1.2 + s * 0.3, L - t - 1.2 - s * 0.3]) p.eng.push(poly([[x, s / 2 - s * 0.09], [x + s * 0.07, s / 2], [x, s / 2 + s * 0.09], [x - s * 0.07, s / 2]]));
      await putText(ctx, p, n.numberedMonths ? n.num(m + 1) : n.months[m], mFont, L / 2, s / 2, L - 2 * t - s * 1.3, s - 2 * t - 3, s * 0.4);
      parts.push(p);
    }
    for (const e of ['left', 'right']) {
      const p = newPart(`bar${b + 1}-${e}`, `Month bar ${b + 1}, end`, s, s, [B[e].d]);
      for (let j = 0; j <= b; j++) p.eng.push(circleD(s / 2 + (j - b / 2) * s * 0.2, s / 2, s * 0.06));
      parts.push(p);
    }
  }
  // the tray: a base with slots, a stepped front, a back, two sides and a divider (tabs into the base)
  const g = 1.5, cw = 2 * c + 2 * g + 1, bl = L + 2, Li = cw + t + bl, Di = c + 2, OL = Li + 2 * t;
  const hw = f(2 * s + 1), hl = f(clamp(c * 0.2, 8, 16)), e = 7, tw = 12, xd = t + cw; // xd = divider's left face
  const front = tabWall('front', 'Tray front (low before the cubes, high before the bars)', OL, [[0, hw - hl], [xd + t / 2, hw - hl], [xd + t / 2, 0], [OL, 0]], hw, tabSpots(OL, tw), tw, t, kerf);
  front.eng.push(...moveD([faceRing(xd - 0.5, hl, 1.6, lw * 0.8, 2)], 0, hw - hl));
  const words = String(o.words || '').trim();
  if (words) await putText(ctx, front, words, fontForText(words, o.font2 || o.font), xd + t + bl / 2, hw / 2, bl * 0.84, hw * 0.6, hw * 0.4);
  else front.eng.push(...moveD([faceRing(bl - 2, hw - 3, 1.5, lw * 0.8, 3)], xd + t + 1, 1.5));
  parts.push(front);
  parts.push(tabWall('back', 'Tray back', OL, [[0, 0], [OL, 0]], hw, tabSpots(OL, tw), tw, t, kerf));
  parts.push(tabWall('side-1', 'Tray side, by the cubes', Di, [[0, hw - hl], [Di, 0]], hw, tabSpots(Di, tw), tw, t, kerf));
  parts.push(tabWall('side-2', 'Tray side, by the bars', Di, [[0, 0], [Di, 0]], hw, tabSpots(Di, tw), tw, t, kerf));
  parts.push(tabWall('divider', 'Tray divider (between cubes and bars)', Di, [[0, 0], [Di, 0]], hw, tabSpots(Di, tw), tw, t, kerf));
  // base: the back at the top of the drawing, the front at the bottom
  const BW = OL + 2 * e, BD = Di + 2 * t + 2 * e;
  const base = newPart('base', 'Tray base (slots for the walls)', BW, BD, [poly(rrPts(-kerf / 2, -kerf / 2, BW + kerf / 2, BD + kerf / 2, 5))]);
  for (const x of tabSpots(OL, tw)) base.cut.push(slotR(e + x, e + t / 2, tw, t, kerf), slotR(e + x, BD - e - t / 2, tw, t, kerf));
  for (const xw of [e + t / 2, e + xd + t / 2, e + OL - t / 2]) for (const yv of tabSpots(Di, tw)) base.cut.push(slotR(xw, BD - e - t - yv, tw, t, kerf, false));
  parts.push(base);
  // finished look, seen from the front: walls, cubes showing a date, the month bar on top
  const sd = sampleDay(o, 2027), T = Math.floor(sd.d / 10), U = sd.d % 10;
  const onA = q => CUBES[0].includes(q), onB = q => CUBES[1].includes(q === 9 ? 6 : q);
  const [lc, rc] = onA(T) && onB(U) ? [1, 2] : [2, 1];
  const dz = 0.3, mb = sd.m % 3, layout = [
    { name: 'base', x: -e, y: e * dz - BD * dz, sy: dz },
    { name: 'back', x: 0, y: -hw - (Di + t) * dz },
    { name: `cube${lc}-${T === 9 ? 6 : T}`, x: t + g, y: -c - t * dz },
    { name: `cube${rc}-${U === 9 ? 6 : U}`, x: t + 2 * g + c, y: -c - t * dz, rot: U === 9 ? 180 : 0 },
    { name: `bar${((mb + 1) % 3) + 1}-m${((mb + 1) % 3) + 1}`, x: xd + t + 1, y: -s - t * dz },
    { name: `bar${((mb + 2) % 3) + 1}-m${((mb + 2) % 3) + 1}`, x: xd + t + 1, y: -2 * s - t * dz },
    { name: `bar${mb + 1}-m${sd.m + 1}`, x: xd + t + 1, y: -3 * s - t * dz },
    { name: 'front', x: 0, y: -hw },
  ];
  notes.push(...langNotes(n).filter(x => !/weekday/.test(x)));
  notes.push('Cube 1: 0 1 2 3 4 5. Cube 2: 0 1 2 6 7 8, and its 6 turned over is the 9. Together they show every date from 01 to 31.');
  if (n.ar) notes.push('Arabic digits: ٦ and ٩ do not turn into each other, so one side of cube 2 has both. Turn the cube so the one you need is upright on top.');
  notes.push(`Month bars: bar 1 has ${[0, 3, 6, 9].map(i => CAL_MONTHS.en[i]).join(', ')}; bar 2 has ${[1, 4, 7, 10].map(i => CAL_MONTHS.en[i]).join(', ')}; bar 3 has ${[2, 5, 8, 11].map(i => CAL_MONTHS.en[i]).join(', ')}.`);
  steps.push('Engrave, then cut. Each piece name says which cube or bar it belongs to: keep them in groups.');
  steps.push('Glue each cube from its six sides; the fingers lock it square. Cube 1 gets 0 1 2 3 4 5, cube 2 gets 0 1 2 6 7 8.');
  steps.push('Why these digits: 11 and 22 need a 1 and a 2 on both cubes, and 01 to 09 need a 0 on both. That leaves 3 4 5 6 7 8 9 for six sides, so the 6 turned over is the 9.');
  steps.push('Glue the three month bars the same way: four months round each bar, a plain end on each side.');
  steps.push('Push the tabs of the front, back, two sides and the divider into the base slots and glue them.');
  steps.push('Put the cubes in the low side and the three bars in the high side: the bar with this month goes on top, its month to the front. The two bars under it hide behind the front.');
  steps.push('Each morning turn the cubes to the date; each new month swap the top bar.');
  return { parts, notes, steps, warnings, sizeText: `${Math.round(BW)} × ${Math.round(BD)} mm tray, ${c} mm cubes, ${Math.round(L)} mm month bars`, view: { kind: 'cal2', t, layout } };
}

// ---------------------------------------------------------------- 3. slider desk calendar
async function sliderParts(o, ctx) {
  const t = o.t, kerf = o.kerf, W = o.size, n = calNames(o), year = clamp(Math.round(+o.year) || 2027, 1900, 2200);
  const th = CAL2_THEMES[o.theme] ? o.theme : 'modern', PK = PLATE_K[th];
  const notes = [], steps = [], warnings = [], parts = [];
  const dayNames = lines(o.days, 7) || CAL_DAYS[n.lang] || null;
  let week = o.slides === 'week';
  if (week && !dayNames) { week = false; notes.push(`${CAL_LANGS[n.lang]}: no weekday strip, because we only use names we are sure of. Type your own 7 weekday names (Sunday first) to add it.`); }
  const dFont = lines(o.days, 7) ? fontForText(lines(o.days, 7).join(' '), 'poppins') : (n.rtl ? 'naskh' : (o.font || 'playfair'));
  const mFont = n.numberedMonths ? n.numFont : n.mFont;
  let order = week ? ['wd', 'tens', 'ones', 'mon'] : ['tens', 'ones', 'mon'];
  if (n.rtl) order = week ? ['mon', 'tens', 'ones', 'wd'] : ['mon', 'tens', 'ones'];
  const RATIO = { wd: 2.3, tens: 1, ones: 1, mon: 3.1 }, COUNT = { wd: 7, tens: 4, ones: 10, mon: 12 };
  const m = clamp(W * 0.05, 8, 14), pad = W * 0.02, gBig = W * 0.03, gSmall = W * 0.012;
  const gaps = order.slice(1).map((k, i) => (order[i] === 'tens' && k === 'ones') ? gSmall : gBig);
  const avail = W - 2 * (m + pad) - gaps.reduce((a, b) => a + b, 0), unit = avail / order.reduce((a, k) => a + RATIO[k], 0);
  const p = f(clamp(Math.min(W * 0.085, unit * 1.05), 11, 18)); // pitch: one item's height
  const gy = W * 0.03, yw = m + pad + p / 2 + 1.5; // the window line, near the top
  const grip = f(clamp(p * 1.05, 12, 18));
  let x = m + pad;
  const cols = order.map((k, i) => { const w = RATIO[k] * unit, c = { k, x0: x, x1: x + w, N: COUNT[k] }; x += w + (gaps[i] || 0); c.depth = yw + (c.N - 1) * p + p / 2 + 3.5; return c; });
  const dMax = Math.max(...cols.map(c => c.depth));
  const H = f(dMax + m * 0.8);
  const r = th === 'mountains' ? 2 : Math.max(4, W * 0.03);
  // the picture under the windows: theme art in the upper part, the footer art at the bottom
  const pic = { x0: m + pad, y0: yw + p / 2 + gy, x1: W - m - pad, y1: H - m - pad }, ph = pic.y1 - pic.y0;
  const footH = PK.foot ? Math.min(W * PK.foot * 1.1, ph * 0.4) : 0;
  const A = { W, H, m, num: n.num, ar: n.ar, head: { ...pic, y1: pic.y1 - footH - gy }, foot: { ...pic, y0: pic.y1 - footH }, yearSprays: false };
  A.yearBox = { x0: pic.x0 + W * 0.08, y0: A.head.y0, x1: pic.x1 - W * 0.08, y1: A.head.y1 };
  const art = await plateArt(th, A, o, ctx, { crownArt: th === 'cats' || th === 'couple' }); // corner art would cover the windows
  // the front: windows in one line
  const front = newPart('front', 'Front with the windows', W, H, [], { res: 10 });
  front.eng.push(...art.eng);
  const words = String(o.words || '').trim();
  const yb = A.yearBox, ybh = yb.y1 - yb.y0, ycx = (yb.x0 + yb.x1) / 2, ycy = (yb.y0 + yb.y1) / 2;
  if (words) await putText(ctx, front, words, fontForText(words, o.font2 || o.font), ycx, ycy, yb.x1 - yb.x0, ybh * 0.5, W * 0.075);
  if (th === 'modern') { // a quiet ornament: two rules and three diamonds
    const lw2 = clamp(W * 0.0025, 0.55, 1), dy = words ? ybh * 0.3 : 0;
    for (const yy of words ? [ycy - dy, ycy + dy] : [ycy]) {
      front.eng.push(rect(yb.x0 + W * 0.04, yy - lw2 / 2, ycx - W * 0.06, yy + lw2 / 2), rect(ycx + W * 0.06, yy - lw2 / 2, yb.x1 - W * 0.04, yy + lw2 / 2));
      for (const dx of [-W * 0.035, 0, W * 0.035]) { const q = W * (dx ? 0.009 : 0.015); front.eng.push(poly([[ycx + dx, yy - q], [ycx + dx + q, yy], [ycx + dx, yy + q], [ycx + dx - q, yy]])); }
    }
  }
  const layers = [{ add: [poly(rrPts(0, 0, W, H, r)), ...art.crown] }];
  if (art.grown.length) layers.push({ add: art.grown, grow: 1.3 });
  const cc = compose(layers, { pad: 2, bridge: 3, minIsland: 2, minHole: 2, smooth: 0.25 });
  front.cut.push(moveD([cc.d], -cc.dx, -cc.dy)[0]);
  const wh = p - 1.2, lw = clamp(W * 0.0025, 0.55, 1);
  for (const c of cols) front.cut.push(rect(c.x0 + 1.5 + kerf / 2, yw - wh / 2 + kerf / 2, c.x1 - 1.5 - kerf / 2, yw + wh / 2 - kerf / 2));
  front.eng.push(ringPath(rrPts(cols[0].x0 - 2.5, yw - wh / 2 - 2.5, cols[cols.length - 1].x1 + 2.5, yw + wh / 2 + 2.5, 3), lw));
  front.main = true;
  parts.push(front);
  // the spacer: channels open at the top, the strips slide in them
  const notches = cols.map(c => ({ x0: c.x0, x1: c.x1, d: c.depth }));
  parts.push(newPart('spacer', 'Middle layer with the channels', W, H, [poly(offsetPts(plateWith(W, H, r, { notches }), kerf / 2))]));
  // the back: tabs for the feet, or holes to hang it
  const stand = o.use !== 'wall', tw = f(clamp(W * 0.12, 20, 40)), tabX = [W * 0.25, W * 0.75];
  const back = newPart('back', 'Back', W, H + (stand ? t : 0), [poly(offsetPts(plateWith(W, H, r, { tabs: stand ? tabX.map(x0 => ({ x: x0, w: tw, L: t })) : [] }), kerf / 2))]);
  if (!stand) for (const hx of [W * 0.3, W * 0.7]) back.cut.push(circleD(hx, H * 0.2, 2.25 - kerf / 2));
  parts.push(back);
  // the strips: a grip with a finger hole at the top, then the items one under the other
  const ws = n.ws;
  for (const c of cols) {
    const sw = c.x1 - c.x0 - 0.8, Ls = grip + c.depth - 0.5, rr = Math.min(sw * 0.3, 5);
    const sp = newPart(`strip-${c.k}`, { wd: 'Weekday strip', tens: 'Strip for the first digit of the date', ones: 'Strip for the second digit of the date', mon: 'Month strip' }[c.k], sw, Ls, [poly(offsetPts(rrPts(0, 0, sw, Ls, rr), kerf / 2)), circleD(sw / 2, grip * 0.48, Math.min(sw * 0.2, 3.5) - kerf / 2)]);
    for (let i = 0; i < c.N; i++) {
      const cy = grip + yw + i * p, label = c.k === 'mon' ? (n.numberedMonths ? n.num(i + 1) : n.months[i]) : c.k === 'wd' ? dayNames[(ws + i) % 7] : n.num(i);
      const font = c.k === 'mon' ? mFont : c.k === 'wd' ? dFont : n.numFont;
      await putText(ctx, sp, label, font, sw / 2, cy, sw - 6, p * 0.66, p * 0.5);
      if (i) sp.eng.push(rect(sw * 0.3, cy - p / 2 - lw * 0.25, sw * 0.7, cy - p / 2 + lw * 0.25));
    }
    parts.push(sp);
  }
  const view = { kind: 'cal2', t, layout: [] };
  const sd = sampleDay(o, year), wd = weekdayOf(year, sd.m + 1, sd.d);
  const showK = { wd: (wd - ws + 7) % 7, tens: Math.floor(sd.d / 10), ones: sd.d % 10, mon: sd.m };
  if (stand) {
    const fd = clamp(H * 0.32, 60, 110), hb = f(clamp(H * 0.4, 50, 150));
    tabX.forEach((tx, i) => {
      const F = footPart(`foot-${i + 1}`, `Foot ${i + 1} (slots for the back and the brace)`, tw, t, kerf, fd);
      parts.push(F.part, bracePart(`brace-${i + 1}`, `Brace ${i + 1} (glue behind the back)`, hb, F.bd, t, kerf));
      view.layout.push({ name: F.part.name, x: tx - F.slot[0], y: H + t * 0.5 - F.slot[1] * 0.36, sy: 0.36 });
    });
  }
  view.layout.push({ name: 'back', x: 0, y: 0 });
  for (const c of cols) view.layout.push({ name: `strip-${c.k}`, x: c.x0 + 0.4, y: -grip - showK[c.k] * p });
  const fb = bboxOf(front.cut.slice(0, 1));
  view.layout.push({ name: 'front', x: Math.min(0, fb.x0), y: Math.min(0, fb.y0) });
  notes.push(...langNotes(n).filter(q => !/weekday row/.test(q)));
  notes.push(`The strips are ${t} mm wood sliding in a ${t} mm gap: sand them smooth, or glue a sheet of paper under the middle layer for an easy slide.`);
  steps.push('Engrave, then cut the front, the middle layer, the back and the strips.');
  steps.push('Glue the middle layer on the back, edges lined up, the channels open at the top. Then glue the front on, windows over the channels. Keep glue away from the channels.');
  steps.push('Slide each strip in from the top, grip up: weekday, the two date digits and the month. Pull a strip up to move it one step.');
  if (stand) steps.push('Push each brace into the long slot of its foot and the back tabs into the front slots, then glue the braces to the back.');
  else steps.push('Hang it on two small nails through the two holes in the back.');
  return { parts, notes, steps, warnings, sizeText: `${Math.round(W)} × ${Math.round(H)} mm slider calendar, ${cols.length} strips`, view };
}

// ---------------------------------------------------------------- 4. peg calendar
function pegHead(kind, cx, cy, S) {
  if (kind === 'heart') return D(heartPts(cx, cy + S * 0.03, S));
  if (kind === 'star') return D(starPts(cx, cy + S * 0.04, S * 0.55, S * 0.26));
  if (kind === 'flower') { const pts = Array.from({ length: 120 }, (_, i) => { const a = TAU * i / 120, rr = S * (0.36 + 0.13 * Math.abs(Math.cos(2.5 * a))); return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)]; }); return D(pts); }
  return D(circ(cx, cy, S * 0.48, 48));
}
async function pegParts(o, ctx) {
  const t = o.t, kerf = o.kerf, W = o.size, n = calNames(o);
  const th = CAL2_THEMES[o.theme] ? o.theme : 'modern', PK = PLATE_K[th];
  const notes = [], steps = [], warnings = [], parts = [];
  const week = o.slides === 'week' && !!(lines(o.days, 7) || CAL_DAYS[n.lang]);
  if (o.slides === 'week' && !week) notes.push(`${CAL_LANGS[n.lang]}: no weekday row, because we only use names we are sure of. Type your own 7 weekday names (Sunday first) to add it.`);
  const dayNames = lines(o.days, 7) || CAL_DAYS[n.lang];
  const dFont = lines(o.days, 7) ? fontForText(lines(o.days, 7).join(' '), 'poppins') : (n.rtl ? 'naskh' : 'poppins');
  const mFont = n.numberedMonths ? n.numFont : n.mFont;
  const words = String(o.words || '').trim();
  const m = clamp(W * 0.045, 8, 15), pad = W * 0.02, gy = W * 0.025;
  const ix0 = m + pad, ix1 = W - m - pad, iw = ix1 - ix0;
  const mw = iw * 0.3, gx = iw * 0.05, dw = iw - mw - gx, cwd = dw / 7, ch = cwd * 1.08;
  const headH = words || th === 'mountains' ? W * PK.head * 0.9 + (words ? W * 0.06 : 0) : W * 0.015, footH = W * PK.foot * 0.85;
  const gridY = m + pad + headH + gy, gridH = 5 * ch, wkY = gridY + gridH + (week ? gy : 0), wkH = week ? ch * 0.95 : 0;
  const H = f(wkY + wkH + (footH ? gy + footH : 0) + pad + m);
  const r = th === 'mountains' ? 2 : Math.max(4, W * 0.03);
  const A = { W, H, m, num: n.num, ar: n.ar, head: { x0: ix0, y0: m + pad, x1: ix1, y1: m + pad + headH }, foot: { x0: ix0, y0: H - m - pad - footH, x1: ix1, y1: H - m - pad }, yearSprays: false };
  A.yearBox = { x0: ix0 + W * 0.12, y0: A.head.y0, x1: ix1 - W * 0.12, y1: A.head.y1 };
  const art = await plateArt(th, A, o, ctx);
  const front = newPart('front', 'Front with the names and numbers', W, H, [], { res: 10 });
  front.eng.push(...art.eng);
  if (words) await putText(ctx, front, words, fontForText(words, o.font2 || o.font), W / 2, (A.yearBox.y0 + A.yearBox.y1) / 2 + headH * 0.08, A.yearBox.x1 - A.yearBox.x0, headH * 0.5, W * 0.055);
  const hs = slotOf(t, kerf), holes = [], lw = clamp(W * 0.0022, 0.5, 1);
  const hole = (cx, cy) => { holes.push(rect(cx - hs / 2, cy - hs / 2, cx + hs / 2, cy + hs / 2)); front.eng.push(ringPath(rrPts(cx - hs / 2 - 1.6, cy - hs / 2 - 1.6, cx + hs / 2 + 1.6, cy + hs / 2 + 1.6, 1.2), lw * 0.8)); };
  const X = x => n.rtl ? W - x : x; // mirrored for right to left
  // months: a hole, then the name
  const mh = gridH / 12;
  const mTx = await Promise.all(Array.from({ length: 12 }, (_, i) => shapeT(ctx, n.numberedMonths ? n.num(i + 1) : n.months[i], mFont)));
  const Sm = f(clamp(mh * 1.15, 8, clamp(cwd * 0.7, 12, 24))), tx0 = hs / 2 + 1.8 + Sm / 2 + 2.5; // month pegs are smaller
  const mk = Math.min(...mTx.map(tx => fitK(tx, mw - tx0 - 2, mh * 0.66, mh * 0.5)));
  for (let i = 0; i < 12; i++) {
    const cy = gridY + mh * (i + 0.5), hx = X(ix0 + hs / 2 + 1.8), tx = mTx[i];
    hole(hx, cy);
    const xs = n.rtl ? X(ix0 + tx0) - (tx.b.x0 + tx.b.w) * mk : ix0 + tx0 - tx.b.x0 * mk;
    (isArFont(mFont) ? front.eng : front.engExact).push(...moveD(tx.d, xs, cy - (tx.b.y0 + tx.b.h / 2) * mk, mk));
  }
  front.eng.push(rect(X(ix0 + mw + gx / 2) - lw / 2, gridY + 2, X(ix0 + mw + gx / 2) + lw / 2, gridY + gridH - 2));
  // days 1 to 31: the number, the hole under it
  const dx0 = ix0 + mw + gx;
  for (let d = 1; d <= 31; d++) {
    const col = (d - 1) % 7, row = Math.floor((d - 1) / 7), cx = X(dx0 + cwd * (col + 0.5)), cy = gridY + ch * row;
    await putText(ctx, front, n.num(d), n.numFont, cx, cy + ch * 0.33, cwd * 0.8, ch * 0.4, ch * 0.3);
    hole(cx, cy + ch * 0.74);
  }
  if (week) {
    const wtx = await Promise.all(dayNames.map(s => shapeT(ctx, s, dFont))), cwk = iw / 7;
    const k = Math.min(...wtx.map(tx => fitK(tx, cwk * 0.9, wkH * 0.36, wkH * 0.26)));
    front.eng.push(rect(ix0 + 4, wkY - gy / 2 - lw / 2, ix1 - 4, wkY - gy / 2 + lw / 2));
    for (let i = 0; i < 7; i++) {
      const tx = wtx[(n.ws + i) % 7], cx = X(ix0 + cwk * (i + 0.5)), cy = wkY + wkH * 0.3;
      (isArFont(dFont) ? front.eng : front.engExact).push(...moveD(tx.d, cx - (tx.b.x0 + tx.b.w / 2) * k, cy - (tx.b.y0 + tx.b.h / 2) * k, k));
      hole(cx, wkY + wkH * 0.72);
    }
  }
  const layers = [{ add: [poly(rrPts(0, 0, W, H, r)), ...art.crown] }];
  if (art.grown.length) layers.push({ add: art.grown, grow: 1.3 });
  const stand = o.use !== 'wall', wallH = [];
  if (!stand) for (const hx of [W / 2 - W * 0.22, W / 2 + W * 0.22]) { wallH.push(circleD(hx, m * 0.62 + 0.6, 2.25)); front.eng.push(ringPath(circ(hx, m * 0.62 + 0.6, 4.2, 40), 0.7)); }
  if (wallH.length) layers.push({ sub: wallH });
  const cc = compose(layers, { pad: 2, bridge: 3, minIsland: 2, minHole: 2, smooth: 0.25 });
  front.cut.push(moveD([cc.d], -cc.dx, -cc.dy)[0], ...holes.map(q => q));
  front.main = true;
  parts.push(front);
  // the back: the same holes (the pegs go through both), tabs for the feet
  const tw = f(clamp(W * 0.12, 22, 44)), tabX = [W * 0.25, W * 0.75];
  const back = newPart('back', 'Back (glue behind the front)', W, H + (stand ? t : 0), [poly(offsetPts(plateWith(W, H, r, { tabs: stand ? tabX.map(x0 => ({ x: x0, w: tw, L: t })) : [] }), kerf / 2)), ...holes]);
  if (!stand) for (const hx of [W / 2 - W * 0.22, W / 2 + W * 0.22]) back.cut.push(circleD(hx, m * 0.62 + 0.6, 2.25 - kerf / 2));
  parts.push(back);
  // pegs: a head with a square hole and a stem through it
  const pk = CAL2_PEGS[o.peg] ? o.peg : 'heart', S = f(clamp(cwd * 0.7, 12, 24)), nPeg = week ? 4 : 3, stemL = f(3 * t - 0.4);
  for (let i = 0; i < nPeg; i++) {
    const S1 = i ? S : Sm, hd = newPart(`peg-${i + 1}`, i ? `Peg head ${i + 1}` : 'Peg head 1 (small, for the month)', S1, S1, []);
    const c2 = compose([{ add: [pegHead(pk, S1 / 2, S1 / 2, S1)] }], { connect: false, pad: 1, smooth: 0.1 });
    const pb2 = bboxOf([moveD([c2.d], -c2.dx, -c2.dy)[0]]);
    hd.cut.push(moveD([c2.d], -c2.dx, -c2.dy)[0], rect(S1 / 2 - hs / 2, S1 / 2 - hs / 2, S1 / 2 + hs / 2, S1 / 2 + hs / 2));
    hd.ofs = [pb2.x0, pb2.y0];
    parts.push(hd);
    parts.push(newPart(`stem-${i + 1}`, `Peg stem ${i + 1}`, t, stemL, [rect(-kerf / 2, -kerf / 2, t + kerf / 2, stemL + kerf / 2)]));
  }
  const view = { kind: 'cal2', t, layout: [] };
  if (stand) {
    const fd = clamp(H * 0.3, 60, 120), hb = f(clamp(H * 0.4, 50, 170));
    tabX.forEach((tx, i) => {
      const F = footPart(`foot-${i + 1}`, `Foot ${i + 1} (slots for the back and the brace)`, tw, t, kerf, fd);
      parts.push(F.part, bracePart(`brace-${i + 1}`, `Brace ${i + 1} (glue behind the back)`, hb, F.bd, t, kerf));
      view.layout.push({ name: F.part.name, x: tx - F.slot[0], y: H + t * 0.5 - F.slot[1] * 0.36, sy: 0.36 });
    });
  }
  const fb = bboxOf(front.cut.slice(0, 1));
  view.layout.push({ name: 'front', x: Math.min(0, fb.x0), y: Math.min(0, fb.y0) });
  const sd = sampleDay(o, 2027), pegOf = k => parts.find(q => q.name === `peg-${k}`);
  const pegAt = (cx, cy, k = 2) => { const q = pegOf(k), S1 = k === 1 ? Sm : S; return { x: cx - S1 / 2 + Math.min(0, q.ofs[0]), y: cy - S1 / 2 + Math.min(0, q.ofs[1]) }; };
  const dcol = (sd.d - 1) % 7, drow = Math.floor((sd.d - 1) / 7);
  view.layout.push({ name: 'peg-1', ...pegAt(X(ix0 + hs / 2 + 1.8), gridY + mh * (sd.m + 0.5), 1) });
  view.layout.push({ name: 'peg-2', ...pegAt(X(dx0 + cwd * (dcol + 0.5)), gridY + ch * drow + ch * 0.74) });
  if (week) { const wd = weekdayOf(2027, sd.m + 1, sd.d); view.layout.push({ name: 'peg-3', ...pegAt(X(ix0 + iw / 7 * (((wd - n.ws + 7) % 7) + 0.5)), wkY + wkH * 0.72, 3) }); }
  notes.push(...langNotes(n).filter(q => !/weekday row/.test(q)));
  steps.push('Engrave the front, then cut all pieces.');
  steps.push('Glue the back behind the front with the holes lined up (push two stems through to line them up while the glue sets).');
  steps.push('Push each stem through the square hole of a peg head and glue it, so the stem sticks out at the back.');
  steps.push('Put one peg in the month and one in the day' + (week ? ', and one in the weekday.' : '.') + ' Move them each morning.');
  if (stand) steps.push('Push each brace into the long slot of its foot and the back tabs into the front slots, then glue the braces to the back.');
  else steps.push('Hang it on two small nails through the holes at the top.');
  return { parts, notes, steps, warnings, sizeText: `${Math.round(W)} × ${Math.round(H)} mm peg calendar`, view };
}

// ---------------------------------------------------------------- 5. desk frame with a scene and 12 month cards
function teapot(cx, by, S) { // S tall, standing on by
  const body = [D(ell(cx, by - S * 0.36, S * 0.5, S * 0.36)), D(ell(cx, by - S * 0.7, S * 0.26, S * 0.09)), D(circ(cx, by - S * 0.8, S * 0.07, 20)), rect(cx - S * 0.3, by - S * 0.04, cx + S * 0.3, by)];
  body.push(...stroke(bez([cx + S * 0.38, by - S * 0.35], [cx + S * 0.62, by - S * 0.38], [cx + S * 0.66, by - S * 0.6], [cx + S * 0.8, by - S * 0.72], 16), S * 0.1, S * 0.06));
  body.push(D(ell(cx - S * 0.55, by - S * 0.42, S * 0.17, S * 0.2), ell(cx - S * 0.55, by - S * 0.42, S * 0.09, S * 0.12)));
  const light = [D(ell(cx, by - S * 0.36, S * 0.36, S * 0.05)), ...blossom(cx, by - S * 0.47, S * 0.09)];
  return { body, light };
}
function jar(cx, by, w, h) {
  const body = [poly(rrPts(cx - w / 2, by - h * 0.86, cx + w / 2, by, w * 0.18)), poly(rrPts(cx - w * 0.42, by - h, cx + w * 0.42, by - h * 0.84, w * 0.05))];
  const light = [poly(rrPts(cx - w * 0.3, by - h * 0.55, cx + w * 0.3, by - h * 0.28, w * 0.05)), rect(cx - w * 0.42, by - h * 0.885, cx + w * 0.42, by - h * 0.865)];
  return { body, light };
}
function cup(cx, by, S) {
  const body = [poly([[cx - S * 0.45, by - S * 0.8], [cx + S * 0.45, by - S * 0.8], [cx + S * 0.34, by], [cx - S * 0.34, by]]), D(ell(cx + S * 0.5, by - S * 0.45, S * 0.2, S * 0.22), ell(cx + S * 0.5, by - S * 0.45, S * 0.1, S * 0.12))];
  return { body, light: [rect(cx - S * 0.3, by - S * 0.55, cx + S * 0.3, by - S * 0.48)] };
}
function flowerPot(cx, by, S, kind = 'tulip', seed = 1) { // pot and flowers, S tall
  const R = rng(seed), pw = S * 0.42, ph = S * 0.3;
  const body = [poly([[cx - pw / 2, by - ph], [cx + pw / 2, by - ph], [cx + pw * 0.38, by], [cx - pw * 0.38, by]]), rect(cx - pw * 0.56, by - ph - S * 0.06, cx + pw * 0.56, by - ph + S * 0.01)];
  const light = [rect(cx - pw * 0.4, by - ph * 0.62, cx + pw * 0.4, by - ph * 0.56)];
  const n = kind === 'tulip' ? 3 : 4;
  for (let i = 0; i < n; i++) {
    const a = (i - (n - 1) / 2) * 0.38, L = S * (0.56 + 0.12 * R()), x0 = cx + (i - (n - 1) / 2) * pw * 0.18, y0 = by - ph - S * 0.04;
    const tip = [x0 + Math.sin(a) * L, y0 - Math.cos(a) * L];
    body.push(...stroke(bez([x0, y0], [x0, y0 - L * 0.4], [tip[0], tip[1] + L * 0.3], tip, 14), S * 0.035));
    body.push(leafD([x0 + Math.sin(a) * L * 0.25, y0 - L * 0.25], [x0 + Math.sin(a) * L * 0.25 + (a >= 0 ? 1 : -1) * S * 0.16, y0 - L * 0.5], S * 0.07, 0));
    if (kind === 'tulip') {
      const hw = S * 0.11, [tx, ty] = tip;
      body.push(poly([[tx - hw, ty - hw * 0.3], [tx - hw * 0.55, ty - hw * 1.5], [tx - hw * 0.15, ty - hw * 0.85], [tx, ty - hw * 1.75], [tx + hw * 0.15, ty - hw * 0.85], [tx + hw * 0.55, ty - hw * 1.5], [tx + hw, ty - hw * 0.3], [tx + hw * 0.6, ty + hw * 0.5], [tx - hw * 0.6, ty + hw * 0.5]]));
    } else {
      const pts = Array.from({ length: 96 }, (_, j) => { const b = TAU * j / 96, rr = S * 0.1 * (0.62 + 0.38 * Math.abs(Math.cos(4 * b))); return [tip[0] + rr * Math.cos(b), tip[1] + rr * Math.sin(b)]; });
      body.push(D(pts)); light.push(D(circ(tip[0], tip[1], S * 0.03, 16)));
    }
  }
  return { body, light };
}
const SCENE_TOP = { cat: 0.16, kitchen: 0.17, flowers: 0.3 }; // how far the scene rises above the frame (x width)
async function sceneParts(o, ctx) {
  const t = o.t, kerf = o.kerf, W = o.size, n = calNames(o), year = clamp(Math.round(+o.year) || 2027, 1900, 2200);
  const sc = CAL2_SCENES[o.scene] ? o.scene : 'cat';
  const notes = [], steps = [], warnings = [], parts = [];
  const bw = W * 0.085, sb = W * 0.15, tb = W * 0.05, wB = W - 2 * bw - 8, lw = clamp(W * 0.0028, 0.55, 1);
  const blockH = wB * (0.17 + (n.heads ? 0.1 : 0) + 6 * 0.118);
  const Hf = f(sb + blockH + 6 + tb), up = 9, Hc = f(Hf + up), Wc = f(W - 2 * t - 1.6);
  // twelve cards, each a month of the chosen year
  const dt = parseDate(o.date), mark = dt && dt.y === year ? dt : null;
  for (let i = 0; i < 12; i++) {
    const p = newPart(`card-${i + 1}`, `Card ${i + 1} (${CAL_MONTHS.en[i]} ${year})`, Wc, Hc, [poly(offsetPts(rrPts(0, 0, Wc, Hc, 3), kerf / 2))]);
    p.cut.push(circleD(Wc / 2, up * 0.5, 2.4 - kerf / 2));
    const b = await monthBlock(ctx, n, year, i, (Wc - wB) / 2, up + tb + 3, wB, { yearInTitle: true, mark: mark && mark.m === i + 1 ? mark.d : 0 });
    p.eng.push(...b.eng); p.engExact.push(...b.exact);
    parts.push(p);
  }
  // the front frame: a window for the card, the scene round it
  const crown = [], light = [], eng = [], inWin = [];
  const win = [poly(rrPts(bw, tb, W - bw, Hf - sb, W * 0.02))];
  eng.push(ringPath(rrPts(bw - 2.5, tb - 2.5, W - bw + 2.5, Hf - sb + 2.5, W * 0.025), lw));
  eng.push(rect(bw * 0.5, Hf - sb + W * 0.03, W - bw * 0.5, Hf - sb + W * 0.03 + lw * 1.6)); // the sill line
  if (sc === 'cat') {
    const c1 = catSit(W * 0.78, 0.5, W * 0.17, -1, -1, true);
    crown.push(...c1.body); light.push(...c1.eyes.map(e => D(e)), D(c1.nose));
    for (const s of [0, 1]) { // curtains on the side bands
      const x0 = s ? W - bw * 0.85 : bw * 0.85, dir = s ? -1 : 1;
      for (let k = 0; k < 3; k++) eng.push(...stroke(bez([x0 - dir * k * bw * 0.22, tb * 0.6], [x0 - dir * k * bw * 0.2, Hf * 0.35], [x0 + dir * bw * 0.1, Hf * 0.5], [x0 - dir * k * bw * 0.1, Hf - sb * 1.1], 20), lw * 1.1));
      eng.push(D(ell(x0 - dir * bw * 0.25, Hf * 0.52, bw * 0.32, bw * 0.1)));
    }
    eng.push(...yarnBall(W * 0.24, Hf - sb * 0.45, sb * 0.26));
    for (let i = 0; i < 3; i++) eng.push(...pawPrint(W * (0.42 + i * 0.11), Hf - sb * (i % 2 ? 0.35 : 0.55), sb * 0.2, 1.57));
    // a little bird on the frame top, left
    eng.push(...bird(W * 0.2, tb * 0.6, W * 0.025));
  } else if (sc === 'kitchen') {
    const tp = teapot(W * 0.2, 0.5, W * 0.16); crown.push(...tp.body); light.push(...tp.light);
    const c1 = cup(W * 0.35, 0.5, W * 0.07); crown.push(...c1.body); light.push(...c1.light);
    for (const [x, w, h] of [[W * 0.68, W * 0.09, W * 0.15], [W * 0.79, W * 0.08, W * 0.11], [W * 0.89, W * 0.07, W * 0.13]]) { const j = jar(x, 0.5, w, h); crown.push(...j.body); light.push(...j.light); }
    // hanging spoons on the sides, tiles on the bottom band
    for (const s of [0, 1]) {
      const x = s ? W - bw / 2 : bw / 2;
      eng.push(rect(x - bw * 0.3, tb * 0.5, x + bw * 0.3, tb * 0.5 + lw * 1.5));
      eng.push(...stroke([[x, tb * 0.5], [x, tb + Hf * 0.3]], lw * 1.4), D(ell(x, tb + Hf * 0.3 + bw * 0.28, bw * 0.17, bw * 0.28)));
    }
    const ty0 = Hf - sb + W * 0.05, ty1 = Hf - W * 0.02, nT = Math.round((W - bw) / ((ty1 - ty0) / 2));
    for (let i = 0; i < nT; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2 === 0) { const x0 = bw / 2 + (W - bw) * i / nT, y0 = ty0 + (ty1 - ty0) * j / 2; eng.push(rect(x0, y0, x0 + (W - bw) / nT, y0 + (ty1 - ty0) / 2)); }
  } else {
    for (const [x, S, k, sd] of [[W * 0.17, W * 0.3, 'tulip', 2], [W * 0.83, W * 0.27, 'daisy', 5]]) { const fp = flowerPot(x, 0.5, S, k, sd); crown.push(...fp.body); light.push(...fp.light); }
    eng.push(...vine(bw, W - bw, Hf - sb * 0.45, sb * 0.1, sb * 0.42, 3));
    for (const s of [0, 1]) for (let y = tb + W * 0.06; y < Hf - sb - W * 0.04; y += W * 0.11) { const x = s ? W - bw / 2 : bw / 2; eng.push(leafD([x, y], [x + (s ? -1 : 1) * bw * 0.3, y + W * 0.06], bw * 0.32, lw * 0.7)); }
  }
  const stand = true, tw = f(clamp(W * 0.12, 20, 40)), tabX = [W * 0.25, W * 0.75];
  const front = newPart('front', 'Front frame with the scene', W, Hf + t, [], { res: 10 });
  const tabs = tabX.map(x => rect(x - tw / 2, Hf - 2, x + tw / 2, Hf + t));
  const cc = compose([{ add: [poly(rrPts(0, 0, W, Hf, Math.max(3, W * 0.025))), ...tabs] }, { add: crown, grow: 1.1 }, { sub: win }, { add: inWin }], { pad: 2, bridge: 3, minIsland: 2, minHole: 2, smooth: 0.2 });
  const outline = moveD([cc.d], -cc.dx, -cc.dy)[0];
  front.cut.push(outline);
  // the scene silhouettes are engraved dark, with their light details left as wood
  if (crown.length) { const s = compose([{ add: crown }, { sub: light }], { connect: false, pad: 1, smooth: 0.1 }); if (s.d) eng.push(...moveD([s.d], -s.dx, -s.dy)); }
  const words = String(o.words || '').trim();
  if (words) await putText(ctx, front, words, fontForText(words, o.font2 || o.font), W / 2, Hf - sb * 0.3, W - 2 * bw, sb * 0.42, sb * 0.32);
  front.eng.push(...eng);
  front.main = true;
  parts.push(front);
  // the back, two low sides and the base: the cards stand one behind the other between front and back
  const gap = f(12 * t + 2), Hb = f(Hc * 0.62), hs = f(Hc * 0.32), e = 6;
  const back = tabWall('back', 'Back', W, [[0, 0], [W, 0]], Hb, tabX, tw, t, kerf);
  parts.push(back);
  for (const i of [1, 2]) parts.push(tabWall(`side-${i}`, `Side ${i}`, gap, [[0, hs * 0.45], [gap, 0]], hs, [gap / 2], Math.min(tw, gap * 0.5), t, kerf));
  const BW = W + 2 * e, BD = gap + 2 * t + 2 * e;
  const base = newPart('base', 'Base (slots for the frame, the back and the sides)', BW, BD, [poly(rrPts(-kerf / 2, -kerf / 2, BW + kerf / 2, BD + kerf / 2, 5))]);
  for (const x of tabX) base.cut.push(slotR(e + x, BD - e - t / 2, tw, t, kerf), slotR(e + x, e + t / 2, tw, t, kerf));
  for (const xs of [e + t / 2, e + W - t / 2]) base.cut.push(slotR(xs, e + t + gap / 2, Math.min(tw, gap * 0.5), t, kerf, false));
  parts.push(base);
  // finished look from the front
  const sd = sampleDay(o, year), dz = 0.3;
  const layout = [
    { name: 'base', x: -e, y: e * dz - BD * dz, sy: dz },
    { name: 'back', x: 0, y: -Hb - (gap + t) * dz },
    { name: `card-${((sd.m + 1) % 12) + 1}`, x: t + 0.8, y: -Hc - (t + 2) * dz - 1 },
    { name: `card-${sd.m + 1}`, x: t + 0.8, y: -Hc - t * dz },
    { name: 'front', x: Math.min(0, bboxOf([outline]).x0), y: -Hf + Math.min(0, bboxOf([outline]).y0) },
  ];
  notes.push(...langNotes(n));
  notes.push(`${year}: weeks start on ${CAL_DAYS.en[n.ws]}. Each card is one month, worked out for this year.`);
  if (dt && !mark) notes.push(`The date ${o.date} is not in ${year}, so no day gets a heart.`);
  steps.push('Engrave the cards and the frame, then cut all pieces.');
  steps.push('Push the tabs of the frame, the back and the two sides into the base slots and glue them.');
  steps.push('Stand the twelve cards between the frame and the back, this month at the front. The hole at the top of each card helps to pull it out.');
  steps.push('When a month ends, move its card to the back.');
  return { parts, notes, steps, warnings, sizeText: `${Math.round(BW)} × ${Math.round(BD)} mm base, ${Math.round(W)} mm wide frame, 12 cards ${Math.round(Wc)} × ${Math.round(Hc)} mm`, view: { kind: 'cal2', t, layout } };
}

// ---------------------------------------------------------------- entry
export async function cal2Parts(opts = {}, ctx = {}) {
  const kind = CAL2_KINDS[opts.kind] ? opts.kind : 'yearplate';
  const K = CAL2_KINDS[kind];
  const o = { kind, size: K.size, year: 2027, lang: 'en', week: 'auto', digits: 'latin', theme: 'modern', layout: 'wide', use: 'stand', font: 'playfair', t: 3, kerf: 0.1, ...opts };
  o.t = clamp(+o.t || 3, 1.5, 8); o.kerf = +o.kerf >= 0 ? Math.min(0.5, +o.kerf) : 0.1;
  const want = +o.size || K.size;
  o.size = clamp(want, K.min, K.max);
  const notes = [];
  if (want !== o.size) notes.push(`The ${K.sizeWhat} was set to ${o.size} mm (this calendar works from ${K.min} to ${K.max} mm).`);
  const fn = { yearplate: yearPlateParts, blocks: blockParts, slider: sliderParts, pegboard: pegParts, cube3d: sceneParts }[kind];
  const r = await fn(o, ctx);
  if (!r.parts.some(p => p.main)) r.parts[0].main = true;
  r.notes = [...notes, ...(r.notes || []), `Cut from ${o.t} mm plywood or MDF. Slots are ${f(o.t + 0.2)} mm wide once cut (${o.t} mm wood, 0.2 mm play, the ${o.kerf} mm kerf taken off the drawing).`];
  r.warnings = r.warnings || [];
  return r;
}
