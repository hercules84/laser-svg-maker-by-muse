// Gift projects to cut from wood: a guitar-shaped box, a gift basket, a round-bottom handbag, a shoulder purse
// with a living-hinge body, a perpetual ring calendar and a desk calendar with flip pages and a spinning photo cube.
// Every drawing is our own, built in code from simple shapes (ideas only, nothing traced or copied).
// Decorated pieces are composed on a fine grid and traced once into one cut outline with its holes;
// joints, slots and tabs are exact paths, so wood fits wood.
import { fingerPanel, fingerBox } from './templates.js';
import { parsePath, transformCmds, cmdsToD, flatten, circleD, roundRectD, moveD } from './geom.js';
import { bboxOf, FONTS, fontsFor, detectLang } from './text.js';
import { compose } from './xtrees.js';
import { outlineFromDs, offsetPts, polyLength, pointIn } from './flex.js';

// ---------------------------------------------------------------- small helpers
const f = v => +(+v).toFixed(2);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TAU = Math.PI * 2, DEG = Math.PI / 180;
const rect = (x0, y0, x1, y1) => `M${f(x0)} ${f(y0)}L${f(x1)} ${f(y0)}L${f(x1)} ${f(y1)}L${f(x0)} ${f(y1)}Z`;
const poly = p => 'M' + p.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
const xform = (ds, m) => ds.filter(Boolean).map(d => cmdsToD(transformCmds(parsePath(d), m)));
function rot(ds, a, cx = 0, cy = 0) { const c = Math.cos(a), s = Math.sin(a); return xform(ds, [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy]); }
const mirrorX = (ds, cx = 0) => xform(ds, [-1, 0, 0, 1, 2 * cx, 0]);
function circPts(cx, cy, r, n = 72) { const o = []; for (let i = 0; i < n; i++) { const a = TAU * i / n; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return o; }
function arcPts(cx, cy, r, a0, a1, n = 24) { const o = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return o; }
function ellPts(cx, cy, rx, ry, ang = 0, n = 40) { const c = Math.cos(ang), s = Math.sin(ang), o = []; for (let i = 0; i < n; i++) { const a = TAU * i / n, x = rx * Math.cos(a), y = ry * Math.sin(a); o.push([cx + x * c - y * s, cy + x * s + y * c]); } return o; }
const ellD = (cx, cy, rx, ry, ang = 0) => poly(ellPts(cx, cy, rx, ry, ang));
// one path: a band between two circles (inner reversed, so it reads as a ring for both cutting and engraving)
const ringD = (cx, cy, r1, r2) => circleD(cx, cy, r1) + poly(circPts(cx, cy, r2).reverse());
const rectRingD = (x0, y0, x1, y1, r, bw) => roundRectD(x0, y0, x1, y1, r) + poly(rrPts(x0 + bw, y0 + bw, x1 - bw, y1 - bw, Math.max(0.5, r - bw)).reverse());
function rrPts(x0, y0, x1, y1, r, n = 8) {
  const o = [];
  for (const [cx, cy, a0] of [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]])
    for (let i = 0; i <= n; i++) { const a = (a0 + 90 * i / n) * DEG; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return o;
}
// a slot (rectangle) of length len along angle ang, width wid, centred at cx, cy
function slotD(cx, cy, len, wid, ang = 0) {
  const c = Math.cos(ang), s = Math.sin(ang), hx = len / 2, hy = wid / 2;
  return poly([[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]));
}
// thick polyline as a union of quads and round joints (separate paths, so directions never cancel)
function stroke(pts, w) {
  const out = [], r = w / 2;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], L = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / L * r, ny = (bx - ax) / L * r;
    out.push(poly([[ax + nx, ay + ny], [bx + nx, by + ny], [bx - nx, by - ny], [ax - nx, ay - ny]]));
  }
  for (const [x, y] of pts) out.push(circleD(x, y, r));
  return out;
}
function heartPts(cx, cy, s, n = 56) {
  const o = [], k = s / 32;
  for (let i = 0; i < n; i++) {
    const t = TAU * i / n;
    o.push([cx + 16 * Math.sin(t) ** 3 * k, cy - (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * k - 1.5 * k]);
  }
  return o;
}
const heartD = (cx, cy, s) => poly(heartPts(cx, cy, s));
// a five-petal flower as separate petal circles (union)
function flowerDs(cx, cy, r, petals = 5, a0 = -90 * DEG) {
  const pr = r * 0.42, out = [circleD(cx, cy, r * 0.42)];
  for (let i = 0; i < petals; i++) { const a = a0 + TAU * i / petals; out.push(circleD(cx + (r - pr) * Math.cos(a), cy + (r - pr) * Math.sin(a), pr)); }
  return out;
}
// Offset a closed straight-edged polygon by h (outward positive), mitred corners. Used for kerf on exact parts.
function offsetPoly(p, h) {
  if (!h) return p;
  let a = 0; for (let i = 0; i < p.length; i++) { const q = p[i], s = p[(i + 1) % p.length]; a += q[0] * s[1] - s[0] * q[1]; }
  const sg = a > 0 ? 1 : -1, n = p.length, N = [];
  for (let i = 0; i < n; i++) { const q = p[i], s = p[(i + 1) % n], L = Math.hypot(s[0] - q[0], s[1] - q[1]) || 1; N.push([sg * (s[1] - q[1]) / L, -sg * (s[0] - q[0]) / L]); }
  return p.map((q, i) => {
    const n1 = N[(i - 1 + n) % n], n2 = N[i], dot = n1[0] * n2[0] + n1[1] * n2[1], k = h / Math.max(0.25, 1 + dot);
    return [q[0] + (n1[0] + n2[0]) * k, q[1] + (n1[1] + n2[1]) * k];
  });
}
const kp = (pts, k2) => poly(offsetPoly(pts, k2));
// Living hinge: open cut lines across a strip of height H, between x0 and x1, staggered in alternate columns.
function hinge(x0, x1, H, pitch = 2.2) {
  const n = Math.max(2, Math.round(H / 25)), P = H / n, g = 3, cutLen = Math.max(2, P - g), out = [];
  const cols = Math.max(0, Math.floor((x1 - x0) / pitch)), xs = x0 + ((x1 - x0) - cols * pitch) / 2;
  for (let c = 0; c <= cols; c++) {
    const x = f(xs + c * pitch);
    if (c % 2 === 0) for (let k = 0; k < n; k++) out.push(`M${x} ${f(k * P + g / 2)}L${x} ${f(k * P + g / 2 + cutLen)}`);
    else for (let k = 0; k <= n; k++) {
      const a = Math.max(-0.4, k * P - P / 2 + g / 2), b = Math.min(H + 0.4, k * P + P / 2 - g / 2);
      if (b - a > 1) out.push(`M${x} ${f(a)}L${x} ${f(b)}`);
    }
  }
  return out;
}
// Reverse the direction of every subpath (keeps curves), so holes can run against their outline.
function reverseD(d) {
  const cmds = parsePath(d), subs = [];
  let cur = null, x = 0, y = 0;
  for (const c of cmds) {
    if (c[0] === 'M') { cur = { s: [c[1], c[2]], segs: [], closed: false }; subs.push(cur); x = c[1]; y = c[2]; }
    else if (c[0] === 'Z') { if (cur) { if (Math.hypot(x - cur.s[0], y - cur.s[1]) > 1e-6) cur.segs.push({ c: ['L'], from: [x, y], to: cur.s }); cur.closed = true; x = cur.s[0]; y = cur.s[1]; } }
    else if (cur) { const to = [c[c.length - 2], c[c.length - 1]]; cur.segs.push({ c, from: [x, y], to }); x = to[0]; y = to[1]; }
  }
  const out = [];
  for (const sp of subs) {
    if (!sp.segs.length) continue;
    const last = sp.segs[sp.segs.length - 1].to; out.push(['M', ...last]);
    for (let i = sp.segs.length - 1; i >= 0; i--) {
      const { c, from } = sp.segs[i];
      if (sp.closed && i === 0 && c[0] === 'L') continue; // closed by Z
      if (c[0] === 'C') out.push(['C', c[3], c[4], c[1], c[2], ...from]);
      else if (c[0] === 'Q') out.push(['Q', c[1], c[2], ...from]);
      else out.push(['L', ...from]);
    }
    if (sp.closed) out.push(['Z']);
  }
  return cmdsToD(out);
}
const areaOf = d => { const r = flatten(parsePath(d), 0.2)[0]; if (!r) return 0; let a = 0; for (let i = 0; i < r.length; i++) { const q = r[i], s = r[(i + 1) % r.length]; a += q[0] * s[1] - s[0] * q[1]; } return a; };
// Holes run against their outline, so previews (non-zero fill) show them open. Cut lines are unchanged.
function orientHoles(p) {
  if (p.nested || !p.cut?.length) return;
  const ref = Math.sign(areaOf(p.cut[0]));
  p.cut = p.cut.map((d, i) => (i && /Z\s*$/i.test(d) && (d.match(/M/g) || []).length === 1 && Math.sign(areaOf(d)) === ref) ? reverseD(d) : d);
}
// A composed (traced) piece: eng, score and exact extra cuts follow the same shift as the outline.
function piece(name, label, layers, { eng = [], score = [], cut = [], copts, ...rest } = {}) {
  const c = compose(layers, copts);
  return { name, label, w: f(c.w), h: f(c.h), cut: [c.d, ...moveD(cut.filter(Boolean), c.dx, c.dy)], eng: moveD(eng.filter(Boolean), c.dx, c.dy), score: moveD(score.filter(Boolean), c.dx, c.dy), pieces: c.pieces, ...rest };
}
// An exact piece: outline and holes given as path strings; shifted so its box starts at 0,0.
function exact(name, label, outline, holes = [], { eng = [], score = [], ...rest } = {}) {
  const b = bboxOf([outline]);
  const mv = ds => moveD(ds.filter(Boolean), -b.x0, -b.y0);
  return { name, label, w: f(b.w), h: f(b.h), cut: mv([outline, ...holes]), eng: mv(eng), score: mv(score), ...rest };
}
function panelPart(name, label, W, H, edges, t, kerf, { holes = [], eng = [], score = [] } = {}) {
  return { name, label, w: f(W), h: f(H), cut: [fingerPanel(W, H, edges, t, kerf), ...holes], eng: eng.filter(Boolean), score };
}

// ---------------------------------------------------------------- text
async function shape(ctx, s, font) {
  if (!ctx?.text) throw new Error('Text tool not ready');
  const r = await ctx.text(String(s), font);
  const b = r.bbox && r.bbox.w ? r.bbox : (bboxOf(r.d || []) || { x0: 0, y0: 0, w: 0, h: 0 });
  return { d: r.d || [], b: { x0: b.x0, y0: b.y0, w: b.w, h: b.h } };
}
// Centre shaped text at cx, cy inside maxW x maxH. hFix: wanted letter height in mm (an em of 50 is ~36 units tall).
function place(tx, cx, cy, maxW, maxH, hFix) {
  if (!tx?.b?.w) return [];
  let k = Math.min(maxW / tx.b.w, maxH / tx.b.h);
  if (hFix) k = Math.min(k, hFix / 36);
  return moveD(tx.d, cx - (tx.b.x0 + tx.b.w / 2) * k, cy - (tx.b.y0 + tx.b.h / 2) * k, k);
}
const SCRIPT_FONT = { ar: 'naskh', ku: 'naskh', syr: 'syriac' };
function fontFor(lang, want) {
  const ok = fontsFor(lang);
  if (want && ok.includes(want)) return want;
  if (SCRIPT_FONT[lang]) return SCRIPT_FONT[lang];
  return ok.includes('poppins') ? 'poppins' : ok[0] || 'poppins';
}
const textFont = (s, want) => fontFor(detectLang(s) || 'en', want);
const NUM_FONT = 'poppins';

// ---------------------------------------------------------------- calendar names
// Real names only where we are sure. Kurdish (Badini) and Sureth get numbers unless the user types their own names.
const MONTHS = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  fr: ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'],
  tr: ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'],
  ar: ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'],
};
const DAYS = { // Sunday first
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  fr: ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'],
  tr: ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'],
  ar: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
};
const DAYS_SHORT = {
  en: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'],
  fr: ['Di', 'Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa'],
  tr: ['Pz', 'Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct'],
  ar: ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'],
};
const WEEK_START = { en: 0, fr: 1, tr: 1, ar: 6, ku: 6, syr: 0 };
const RTL = { ar: 1, ku: 1, syr: 1 };
export const CAL_LANGS = { en: 'English', ar: 'Arabic', ku: 'Kurdish (Badini)', syr: 'Sureth', tr: 'Turkish', fr: 'French' };
export { MONTHS as CAL_MONTHS, DAYS as CAL_DAYS, DAYS_SHORT as CAL_DAYS_SHORT, WEEK_START as CAL_WEEK_START, RTL as CAL_RTL }; // shared with core/cal2.js
const lines = (v, n) => { const a = Array.isArray(v) ? v : String(v || '').split(/\n|,/); const b = a.map(s => String(s).trim()).filter(Boolean); return b.length === n ? b : null; };
function calNames(o) {
  const lang = CAL_LANGS[o.lang] ? o.lang : 'en';
  const userM = lines(o.months, 12), userD = lines(o.days, 7);
  const months = userM || MONTHS[lang] || Array.from({ length: 12 }, (_, i) => String(i + 1));
  const days = userD || DAYS[lang] || Array.from({ length: 7 }, (_, i) => String(i + 1));
  const short = userD ? userD.map(s => [...s].slice(0, 3).join('')) : DAYS_SHORT[lang] || null;
  const numbered = { months: !userM && !MONTHS[lang], days: !userD && !DAYS[lang] };
  const nameFont = fontFor(lang, o.font);
  return { lang, months, days, short, numbered, nameFont, rtl: !!RTL[lang], weekStart: Number.isInteger(o.weekStart) ? o.weekStart : WEEK_START[lang] };
}
function langNote(n) {
  const L = CAL_LANGS[n.lang];
  if (n.numbered.months || n.numbered.days)
    return `${L}: months are shown as numbers 1–12${n.numbered.days ? ' and weekdays as numbers 1–7 (1 = Sunday)' : ''}, because we only use names we are sure of. Type your own 12 month names (and 7 weekday names, Sunday first) to replace them.`;
  return `${L} month and weekday names.`;
}

// ---------------------------------------------------------------- kinds
export const GIFT_KINDS = {
  guitar:   { label: 'Guitar box (front, plain back, hinge wall, neck, head and base)', size: 300, min: 200, max: 380, sizeWhat: 'height' },
  basket:   { label: 'Gift basket (lattice, arched handle, bow)', size: 200, min: 120, max: 300, sizeWhat: 'width' },
  handbag:  { label: 'Round-bottom handbag (flower lattice, braided handles, orchid)', size: 220, min: 140, max: 340, sizeWhat: 'width' },
  purse:    { label: 'Shoulder purse (living-hinge body, lid flap, turn latch)', size: 180, min: 120, max: 300, sizeWhat: 'width' },
  ringcal:  { label: 'Perpetual ring calendar (dates, months, weekdays)', size: 200, min: 140, max: 380, sizeWhat: 'diameter' },
  deskcal:  { label: 'Desk calendar with flip pages and a spinning photo cube', size: 150, min: 110, max: 260, sizeWhat: 'stand width' },
};

export async function giftParts(opts = {}, ctx = {}) {
  const kind = GIFT_KINDS[opts.kind] ? opts.kind : 'guitar';
  const o = { kind, size: GIFT_KINDS[kind].size, words: '', name: '', year: 2027, lang: 'en', font: 'lobster', t: 3, kerf: 0.1, ...opts };
  o.t = +o.t || 3; o.kerf = +o.kerf >= 0 ? +o.kerf : 0.1;
  const K = GIFT_KINDS[kind];
  const want = +o.size || K.size;
  o.size = clamp(want, K.min, K.max);
  const notes = [];
  if (want !== o.size) notes.push(`The ${K.sizeWhat} was set to ${o.size} mm (this gift works from ${K.min} to ${K.max} mm on a 400 × 400 mm bed).`);
  const fn = { guitar: guitarParts, basket: basketParts, handbag: handbagParts, purse: purseParts, ringcal: ringCalParts, deskcal: deskCalParts }[kind];
  const r = await fn(o, ctx);
  r.parts[0].main = true;
  for (const p of r.parts) orientHoles(p);
  r.notes = [...notes, ...r.notes, `Cut from ${o.t} mm plywood or MDF. Slots and finger joints are ${f(o.t + o.kerf)} mm wide (${o.t} mm wood plus ${o.kerf} mm kerf).`];
  return r;
}

// ---------------------------------------------------------------- guitar box
function guitarShape(Ht) {
  const W = Ht * 0.4, Hb = Ht * 0.58, r1 = W / 2, r2 = W * 0.37;
  const pts = outlineFromDs([circleD(W / 2, Hb - r1, r1), circleD(W / 2, r2, r2)], W * 0.14);
  let x0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const cx = (x0 + x1) / 2, bh = y1;
  const Lh = Ht * 0.13, Ln = Ht - bh - Lh;
  const sy = bh * 0.37, sr = W * 0.145, by = bh * 0.76;
  return { W, bh, pts, cx, Ln, Lh, sy, sr, by };
}
function guitarFrontLayers(G, t, k2) {
  const { cx, Ln, Lh, pts } = G;
  const head = roundRectD(cx - 19, -Ln - Lh, cx + 19, -Ln + 2, 9);
  const pegs = [0.28, 0.52, 0.76].flatMap(q => [circleD(cx - 11, -Ln - Lh * q, 2.2), circleD(cx + 11, -Ln - Lh * q, 2.2)]);
  return [{ add: [poly(offsetPts(pts, t + k2)), rect(cx - 13, -Ln, cx + 13, 12), head] }, { sub: [circleD(cx, G.sy, G.sr), ...pegs] }];
}
async function guitarParts(o, ctx) {
  const t = o.t, kerf = o.kerf, k2 = kerf / 2, slotW = t + kerf;
  const Ht = o.size, G = guitarShape(Ht), { cx, bh, pts, Ln, Lh, sy, sr, by } = G;
  const D = clamp(+o.depth || 40, 25, 80);
  const parts = [], notes = [], steps = [];
  // strings: from the bridge to the top of the body, skipping the sound hole
  const xb = [-10, -6, -2, 2, 6, 10], xn = [-7, -4.2, -1.4, 1.4, 4.2, 7];
  const at = (i, y) => cx + xb[i] + (xn[i] - xb[i]) * (by - y) / (by + Ln);
  const strings = xb.flatMap((_, i) => [`M${f(at(i, by))} ${f(by)}L${f(at(i, sy + sr + 1))} ${f(sy + sr + 1)}`, `M${f(at(i, sy - sr - 1))} ${f(sy - sr - 1)}L${f(at(i, 4))} 4`]);
  const front = piece('front', 'Front (lid, engraved side up)', guitarFrontLayers(G, t, k2), {
    eng: [ringD(cx, sy, sr + 6, sr + 2.5), rect(cx - 18, by - 3.5, cx + 18, by + 3.5), rect(cx - 13, by - 6, cx + 13, by - 4.6)],
    score: strings,
  });
  parts.push(front);
  // plain back with a tab that plugs into the base
  const tabW = 30;
  const backEng = [];
  if (o.name) backEng.push(...place(await shape(ctx, o.name, textFont(o.name, o.font)), cx, bh * 0.62, G.W * 0.7, 26));
  parts.push(piece('back', 'Back (plain, tab down)', [{ add: [poly(offsetPts(pts, k2)), rect(cx - tabW / 2, bh - 6, cx + tabW / 2, bh + t)] }], { eng: backEng }));
  // living-hinge wall wrapped round the back's edge
  const mid = offsetPts(pts, t / 2), L = polyLength(mid), nS = Math.ceil(L / 370), len = L / nS;
  for (let s = 0; s < nS; s++) parts.push({ name: `wall-${s + 1}`, label: nS > 1 ? `Hinge wall ${s + 1} of ${nS}` : 'Hinge wall', w: f(len), h: f(D), cut: [rect(-k2, -k2, len + k2, D + k2), ...hinge(4, len - 4, D)], eng: [], score: [] });
  for (let s = 0; s < nS; s++) parts.push({ name: `patch-${s + 1}`, label: 'Wall joint patch', w: 20, h: f(D - 2 * t - 1), cut: [rect(-k2, -k2, 20 + k2, D - 2 * t - 1 + k2)], eng: [], score: [] });
  // lip under the front, so the lid sits inside the wall
  parts.push(piece('lip', 'Lid lip (glue under the front)', [{ add: [poly(offsetPts(pts, -0.3 + k2))] }, { sub: [poly(offsetPts(pts, -9 - k2))] }], { copts: { connect: false } }));
  // fretboard with comb slots for the frets, and a head cap with peg holes
  const S = Ln + by, fb = [], fl = Ln + 10;
  for (let n = 1; n < 30; n++) { const d = S * (1 - 2 ** (-n / 12)); if (d > Ln - 3) break; fb.push(rect(3.5, d - 0.6, 20.5, d + 0.6)); }
  parts.push({ name: 'fretboard', label: 'Neck fretboard (comb slots)', w: 24, h: f(fl), cut: [rect(-k2, -k2, 24 + k2, fl + k2), rect(2.5, 2, 21.5, 4), ...fb], eng: [], score: xn.map(x => `M${f(12 + x)} 6L${f(12 + x * 1.15)} ${f(fl - 2)}`) });
  const pegs = [0.28, 0.52, 0.76].flatMap(q => [circleD(8, Lh + 2 - Lh * q, 2.2), circleD(30, Lh + 2 - Lh * q, 2.2)]);
  parts.push({ name: 'head', label: 'Head cap (peg holes)', w: 38, h: f(Lh + 2), cut: [roundRectD(-k2, -k2, 38 + k2, Lh + 2 + k2, 9), ...pegs], eng: [heartD(19, Lh * 0.5, 9)], score: [] });
  // small square base with finger joints
  const BX = f(clamp(G.W, 100, 150)), BY = f(Math.max(80, D + t + 34)), BZ = 30;
  const box = fingerBox({ X: BX, Y: BY, Z: BZ, t, kerf, bottom: false, top: true });
  const slotY = BY / 2 - (D + t) / 2 + t / 2;
  const baseEng = [];
  if (o.words || o.name) baseEng.push(...place(await shape(ctx, o.words || o.name, textFont(o.words || o.name, o.font)), BX / 2, BZ / 2 + 1, BX - 2 * t - 10, BZ - 2 * t - 8));
  parts.push({ name: 'base-top', label: 'Base top (slot for the back)', w: BX, h: BY, cut: [box.top.d, rect(BX / 2 - (tabW + kerf) / 2, slotY - slotW / 2, BX / 2 + (tabW + kerf) / 2, slotY + slotW / 2)], eng: [], score: [] });
  parts.push({ name: 'base-front', label: 'Base front', w: BX, h: BZ, cut: [box.front.d], eng: baseEng, score: [] });
  parts.push({ name: 'base-back', label: 'Base back', w: BX, h: BZ, cut: [box.back.d], eng: [], score: [] });
  parts.push({ name: 'base-left', label: 'Base left', w: BY, h: BZ, cut: [box.left.d], eng: [], score: [] });
  parts.push({ name: 'base-right', label: 'Base right', w: BY, h: BZ, cut: [box.right.d], eng: [], score: [] });

  notes.push(`The wall is ${Math.round(L)} mm long${nS > 1 ? `, cut as ${nS} strips` : ''} and ${D} mm wide. Test the hinge on a scrap: it should bend round a mug without cracking.`);
  notes.push('Strings are scored lines (light power, blue). The fretboard frets are thin cut slots, like the teeth of a comb.');
  steps.push('Engrave and score first, then cut all the pieces.');
  steps.push('Build the base: glue the four sides into the top (finger joints), with the slot running left to right.');
  steps.push(`Lay the back flat. Wrap the hinge wall round its edge with the hinge cuts inside, gluing as you go and starting at the bottom${nS > 1 ? '; glue a joint patch behind each seam' : ''}. Tape it while it dries.`);
  steps.push('Glue the lid lip under the front, in the middle, so the front drops into the wall like a lid. Do not glue the front to the wall.');
  steps.push('Glue the fretboard on the neck (nut end at the top) and the head cap on the head, lining up the peg holes.');
  steps.push('Push the tab under the back into the base slot and glue it. Add string through the peg holes if you like.');
  return { parts, notes, steps, sizeText: `${Math.round(front.w)} × ${Math.round(front.h)} mm guitar, ${f(D + t)} mm deep, on a ${BX} × ${BY} mm base` };
}

// ---------------------------------------------------------------- gift basket
function latticeHoles(x0, y0, x1, y1, c = 16, bar = 3) {
  const a = (c - bar * Math.SQRT2) / 2, out = [], cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const nx = Math.ceil((x1 - x0) / c) + 2, ny = Math.ceil((y1 - y0) / (c / 2)) + 2;
  for (let j = -ny; j <= ny; j++) for (let i = -nx; i <= nx; i++) {
    const x = cx + i * c + (j % 2 ? c / 2 : 0), y = cy + j * c / 2;
    if (x - a < x0 || x + a > x1 || y - a < y0 || y + a > y1) continue;
    out.push(poly([[x, y - a], [x + a, y], [x, y + a], [x - a, y]]));
  }
  return out;
}
function bowLayers(bw) {
  const L = [ellD(-bw * 0.26, -bw * 0.02, bw * 0.26, bw * 0.17, -14 * DEG)], Lh = [ellD(-bw * 0.27, -bw * 0.02, bw * 0.15, bw * 0.075, -14 * DEG)];
  const tail = poly([[-bw * 0.04, 0], [-bw * 0.13, 0], [-bw * 0.33, bw * 0.42], [-bw * 0.24, bw * 0.36], [-bw * 0.19, bw * 0.46]]);
  return [
    { add: [...L, ...mirrorX(L), tail, ...mirrorX([tail])] },
    { sub: [...Lh, ...mirrorX(Lh)] },
    { add: [ellD(0, 0, bw * 0.09, bw * 0.12)] },
  ];
}
async function basketParts(o, ctx) {
  const t = o.t, kerf = o.kerf, k2 = kerf / 2, slotW = t + kerf;
  const W = o.size, H = f(W * 0.55), D = f(W * 0.65);
  const parts = [], notes = [], steps = [];
  const lat = latticeHoles(t + 7, 9, W - t - 7, H - t - 7, W < 170 ? 14 : 16, 3);
  parts.push(panelPart('front', 'Front (lattice)', W, H, ['flat', 'A', 'A', 'A'], t, kerf, { holes: lat }));
  parts.push(panelPart('back', 'Back (lattice)', W, H, ['flat', 'A', 'A', 'A'], t, kerf, { holes: lat }));
  // sides with a ring of holes round a round window
  const cx = D / 2, cy = (H - t) / 2 + 2, r = Math.min(D, H) * 0.2;
  const ringHoles = [circleD(cx, cy, r), ...Array.from({ length: 10 }, (_, i) => circleD(cx + (r + 7) * Math.cos(i * TAU / 10), cy + (r + 7) * Math.sin(i * TAU / 10), 2.4))];
  for (const s of ['left', 'right']) parts.push(panelPart(`side-${s}`, `Side ${s} (ring window)`, D, H, ['flat', 'B', 'A', 'B'], t, kerf, { holes: ringHoles, eng: [ringD(cx, cy, r + 3.2, r + 1.6)] }));
  // base with two slots for the handle's feet
  const b = 14, legX = t + 0.3 + b / 2;
  const footSlots = [legX, W - legX].map(x => rect(x - (8 + kerf) / 2, D / 2 - slotW / 2, x + (8 + kerf) / 2, D / 2 + slotW / 2));
  parts.push(panelPart('base', 'Base (two handle slots)', W, D, ['B', 'B', 'B', 'B'], t, kerf, { holes: footSlots }));
  // arched handle: its legs stand inside the side walls, feet in the base slots
  const Wi = W - 2 * t - 0.6, R = Wi / 2, Lleg = H - t + 8;
  const hearts = [-150, -120, -90, -60, -30].map(a => heartD((R - b / 2) * Math.cos(a * DEG), (R - b / 2) * Math.sin(a * DEG) + 0.4, 7));
  parts.push(piece('handle', 'Arched handle', [
    { add: [circleD(0, 0, R + k2)] }, { sub: [circleD(0, 0, R - b - k2)] }, { sub: [rect(-R - 2, 0, R + 2, R + 2)] },
    { add: [rect(-R - k2, -1, -R + b + k2, Lleg), rect(R - b - k2, -1, R + k2, Lleg)] },
    { add: [rect(-R + b / 2 - 4 - k2, Lleg - 1, -R + b / 2 + 4 + k2, Lleg + t), rect(R - b / 2 - 4 - k2, Lleg - 1, R - b / 2 + 4 + k2, Lleg + t)] },
    { sub: hearts },
  ]));
  const bw = clamp(W * 0.42, 60, 110);
  parts.push(piece('bow', 'Bow (glue on the handle)', bowLayers(bw), { eng: [rect(-bw * 0.045, -bw * 0.07, -bw * 0.03, bw * 0.07), rect(bw * 0.03, -bw * 0.07, bw * 0.045, bw * 0.07)] }));
  if (o.name || o.words) {
    const s = o.name || o.words, tx = await shape(ctx, s, textFont(s, o.font));
    parts.push({ name: 'tag', label: 'Name tag', w: 80, h: 30, cut: [roundRectD(-k2, -k2, 80 + k2, 30 + k2, 8), circleD(8, 15, 2.5)], eng: place(tx, 45, 15, 62, 20), score: [] });
  }
  notes.push(`Basket ${W} × ${D} × ${H} mm; the handle rises ${Math.round(R + 8)} mm above the rim.`);
  steps.push('Cut all the pieces.');
  steps.push('Glue the front, back and sides round the base (finger joints): the open edges go up.');
  steps.push('Slide the handle down inside the basket so each leg sits against a side wall, and push its two feet into the slots in the base. Glue.');
  steps.push('Glue the bow at the top of the handle.' + (o.name || o.words ? ' Tie the name tag on with ribbon.' : ''));
  return { parts, notes, steps, sizeText: `${W} × ${D} × ${H} mm basket with handle` };
}

// ---------------------------------------------------------------- handbag (round bottom)
function bagPts(W) {
  const h1 = W * 0.22, ry = W * 0.36, pts = [[0, 0], [W, 0], [W, h1]];
  for (let i = 1; i < 40; i++) { const a = Math.PI * i / 40; pts.push([W / 2 + W / 2 * Math.cos(a), h1 + ry * Math.sin(a)]); }
  pts.push([0, h1]);
  return { pts, h1, ry, H: h1 + ry };
}
function orchidLayers(S) {
  const sep = [0, 125, 235].map(a => ellD(0.3 * S * Math.sin(a * DEG), -0.3 * S * Math.cos(a * DEG), 0.11 * S, 0.27 * S, a * DEG));
  const pet = [-1, 1].map(s => ellD(s * 0.25 * S, -0.06 * S, 0.24 * S, 0.17 * S, s * 12 * DEG));
  const lip = [ellD(0, 0.24 * S, 0.15 * S, 0.17 * S), circleD(-0.12 * S, 0.33 * S, 0.07 * S), circleD(0.12 * S, 0.33 * S, 0.07 * S), circleD(0, 0.39 * S, 0.075 * S)];
  return [{ add: [...sep, ...pet, ...lip] }, { sub: [ellD(0, 0.02 * S, 0.035 * S, 0.05 * S)] }];
}
function orchidEng(S) {
  const v = [];
  for (const a of [0, 125, 235]) v.push(...stroke([[0.06 * S * Math.sin(a * DEG), -0.06 * S * Math.cos(a * DEG)], [0.48 * S * Math.sin(a * DEG), -0.48 * S * Math.cos(a * DEG)]], 0.7));
  for (const s of [-1, 1]) v.push(...stroke([[s * 0.06 * S, -0.03 * S], [s * 0.3 * S, -0.08 * S], [s * 0.45 * S, -0.12 * S]], 0.7));
  for (let i = 0; i < 7; i++) v.push(circleD(-0.08 * S + (i % 4) * 0.055 * S, 0.17 * S + Math.floor(i / 4) * 0.06 * S, 0.012 * S + 0.4));
  return v;
}
function braidLayers(Rh, legH = 26) {
  const n = Math.max(12, Math.round(Math.PI * Rh / 8.5)), add = [], eng = [];
  for (let i = 0; i <= n; i++) {
    const a = Math.PI + Math.PI * i / n, rr = Rh + (i % 2 ? 1.6 : -1.6), x = rr * Math.cos(a), y = rr * Math.sin(a), tang = a + Math.PI / 2, tilt = (i % 2 ? 0.55 : -0.55);
    add.push(ellD(x, y, 7.6, 4, tang + tilt));
    eng.push(...stroke([[x - 4.5 * Math.cos(tang + tilt), y - 4.5 * Math.sin(tang + tilt)], [x + 4.5 * Math.cos(tang + tilt), y + 4.5 * Math.sin(tang + tilt)]], 0.6));
  }
  add.push(...stroke(arcPts(0, 0, Rh, Math.PI, TAU, 40), 6));
  const legs = [rect(-Rh - 6, -1, -Rh + 6, legH), rect(Rh - 6, -1, Rh + 6, legH)];
  const pins = [-Rh, Rh].flatMap(x => [circleD(x, legH * 0.45, 1.6), circleD(x, legH * 0.8, 1.6)]);
  return { layers: [{ add }, { add: legs }, { sub: pins }], eng };
}
async function handbagParts(o, ctx) {
  const t = o.t, kerf = o.kerf, k2 = kerf / 2;
  const W = o.size, { pts, h1, H } = bagPts(W), D = clamp(+o.depth || W * 0.3, 40, 120);
  const parts = [], notes = [], steps = [];
  // front: flower lattice with a plain heart in the middle where the orchid goes
  const S = W * 0.34, oc = [W / 2, H * 0.44], rf = 4.6, sp = 12.5;
  const heart = heartPts(oc[0], oc[1] + S * 0.04, S * 1.3), keep = offsetPts(heart, rf + 2.6);
  const inner = offsetPts(pts, -(t + 8 + rf)), holes = [];
  for (let j = 0; j * sp * 0.866 < H + sp; j++) for (let i = -1; i * sp < W + sp; i++) {
    const x = W / 2 + (i - Math.round(W / sp / 2)) * sp + (j % 2 ? sp / 2 : 0), y = 8 + j * sp * 0.866;
    if (!pointIn(inner, x, y) || pointIn(keep, x, y)) continue;
    holes.push(...flowerDs(x, y, rf));
  }
  const heartLine = poly(offsetPts(heart, 1.6)) + poly(heart.slice().reverse());
  // each flower hole is a union of petals: subtract them as one layer
  parts.push(piece('front', 'Front (flower lattice)', [{ add: [poly(offsetPts(pts, k2))] }, { sub: holes }], { eng: [heartLine] }));
  const backEng = [];
  if (o.name) backEng.push(...place(await shape(ctx, o.name, textFont(o.name, o.font)), W / 2, H * 0.5, W * 0.6, H * 0.3));
  parts.push(piece('back', 'Back', [{ add: [poly(offsetPts(pts, k2))] }], { eng: backEng }));
  // wall strip between front and back, hinged where the bag is round
  const mid = offsetPts(pts, -t / 2), L = polyLength(mid) - (W - t), Hs = D - 2 * t;
  const nS = Math.ceil(L / 370), len = L / nS;
  for (let s = 0; s < nS; s++) {
    const a = Math.max(2, h1 - 6 - s * len), b = Math.min(len - 2, L - h1 + 6 - s * len);
    parts.push({ name: `wall-${s + 1}`, label: nS > 1 ? `Hinge wall ${s + 1} of ${nS}` : 'Hinge wall', w: f(len), h: f(Hs), cut: [rect(-k2, -k2, len + k2, Hs + k2), ...(b > a ? hinge(a, b, Hs) : [])], eng: [], score: [] });
  }
  if (nS > 1) parts.push({ name: 'patch-1', label: 'Wall joint patch', w: 20, h: f(Hs - 2), cut: [rect(-k2, -k2, 20 + k2, Hs - 2 + k2)], eng: [], score: [] });
  // two braided handles
  const Rh = W * 0.3, br = braidLayers(Rh);
  for (const n of [1, 2]) parts.push(piece(`handle-${n}`, `Braided handle ${n}`, br.layers, { eng: br.eng }));
  parts.push(piece('orchid', 'Orchid (glue on the front)', orchidLayers(S), { eng: orchidEng(S) }));
  notes.push(`Bag ${W} × ${Math.round(H)} mm, ${D} mm deep. The wall strip is ${Math.round(L)} mm long; trim the ends flush with the top after gluing.`);
  notes.push('The handle feet have pin holes: glue them inside the top of the front and back, and add small dowels or brass pins through the holes if you like.');
  steps.push('Engrave, then cut all the pieces.');
  steps.push('Lay the back flat. Stand the wall strip on it along the edge (hinge cuts inside), from one top corner round the bottom to the other, gluing as you go.');
  steps.push('Glue the front on top of the wall, lined up with the back.');
  steps.push('Glue a handle foot inside the top of the front and of the back, one handle on each side.');
  steps.push('Glue the orchid in the plain heart of the flower lattice.');
  return { parts, notes, steps, sizeText: `${W} × ${Math.round(H)} × ${Math.round(D)} mm handbag` };
}

// ---------------------------------------------------------------- shoulder purse (living-hinge body)
function sprayEng(cx, cy, s, flip = 1) {
  const out = [...stroke([[cx - s * 0.5 * flip, cy + s * 0.35], [cx - s * 0.15 * flip, cy + s * 0.05], [cx + s * 0.2 * flip, cy - s * 0.05], [cx + s * 0.5 * flip, cy - s * 0.3]], Math.max(0.7, s * 0.035))];
  const fl = (x, y, r) => [ringD(x, y, r, r * 0.6), ...Array.from({ length: 5 }, (_, i) => ellD(x + r * 1.35 * Math.cos(i * TAU / 5), y + r * 1.35 * Math.sin(i * TAU / 5), r * 0.75, r * 0.45, i * TAU / 5))];
  out.push(...fl(cx + s * 0.18 * flip, cy - s * 0.06, s * 0.11), ...fl(cx - s * 0.3 * flip, cy + s * 0.22, s * 0.08), ...fl(cx + s * 0.5 * flip, cy - s * 0.3, s * 0.07));
  for (const [q, a] of [[0.0, -40], [-0.15, 50], [0.35, 30], [-0.4, -30]]) out.push(ellD(cx + q * s * flip, cy + s * (0.12 - q * 0.4), s * 0.1, s * 0.04, a * DEG * flip));
  return out;
}
async function purseParts(o, ctx) {
  const t = o.t, kerf = o.kerf, k2 = kerf / 2;
  const W = o.size;
  let Hg = W * 0.6, Dg = W * 0.3, F = Hg * 0.56;
  const r = clamp(Dg * 0.22, 8, 16), arc = Math.PI / 2 * (r + t / 2);
  const total = () => 2 * (Hg - 2 * r) + 2 * (Dg - 2 * r) + 4 * arc + F;
  while (total() > 380) { Hg *= 0.96; Dg *= 0.97; F *= 0.96; }
  const parts = [], notes = [], steps = [];
  // strip: front, arc, bottom, arc, back, arc, top (lid), arc, flap
  const seg = [Hg - 2 * r, arc, Dg - 2 * r, arc, Hg - 2 * r, arc, Dg - 2 * r, arc, F];
  const xs = [0]; for (const s of seg) xs.push(xs[xs.length - 1] + s);
  const L = xs[9], rc = Math.min(W * 0.22, F * 0.6);
  const outline = [[-k2, -k2], [L - rc, -k2], ...arcPts(L - rc, rc, rc + k2, -90 * DEG, 0, 10).slice(1), ...arcPts(L - rc, W - rc, rc + k2, 0, 90 * DEG, 10).slice(1), [-k2, W + k2]];
  const hinges = [1, 3, 5, 7].flatMap(i => hinge(xs[i] - 2, xs[i + 1] + 2, W, 2));
  const slotX = L - 16, frontX = F - 16;
  const cuts = [poly(outline), ...hinges,
    roundRectD(slotX - 13 - k2, W / 2 - 6 - k2, slotX + 13 + k2, W / 2 + 6 + k2, 5.5), // flap slot for the turn latch
    circleD(frontX, W / 2, 3.3)]; // latch hole in the front
  // engraving on the flap: flowers either side of the latch, the name above it
  const fs = Math.min(F * 0.62, W * 0.3), bx = (xs[4] + xs[5]) / 2;
  const eng = [...sprayEng(slotX - F * 0.2, W * 0.2, fs, 1), ...sprayEng(slotX - F * 0.2, W * 0.8, fs, -1),
    ...sprayEng(bx, W * 0.3, Math.min(xs[5] - xs[4], W * 0.5) * 0.8, 1), ...sprayEng(bx, W * 0.7, Math.min(xs[5] - xs[4], W * 0.5) * 0.8, -1)];
  if (o.name || o.words) {
    const s = o.name || o.words, tx = await shape(ctx, s, textFont(s, o.font));
    // reads upright when the flap hangs down over the front, above the latch slot
    const g = place(tx, 0, 0, W * 0.34, Math.max(8, F - 36));
    eng.push(...xform(g, [0, -1, 1, 0, L - F + (F - 30) / 2 + 1, W / 2]));
  }
  parts.push({ name: 'body', label: 'Body wrap (front, bottom, back, lid, flap)', w: f(L), h: f(W), cut: cuts, eng, score: [] });
  // side gussets with strap holes
  const gEng = [...sprayEng(Dg / 2, Hg * 0.6, Dg * 0.75, 1)];
  for (const s of ['left', 'right']) parts.push({ name: `side-${s}`, label: `Side ${s} (strap holes)`, w: f(Dg), h: f(Hg), cut: [roundRectD(-k2, -k2, Dg + k2, Hg + k2, r), circleD(Dg * 0.3, r + 9, 3), circleD(Dg * 0.7, r + 9, 3)], eng: gEng, score: [] });
  // turn latch: oval head with a stem, and a keeper glued on the stem inside
  parts.push(piece('latch', 'Turn latch (oval head and stem)', [{ add: [ellD(0, 0, 12 + k2, 5 + k2), rect(-2.5 - k2, 3, 2.5 + k2, 5 + 2 * t + 1.5)] }], { eng: [ellD(0, 0, 9, 2.4)] }));
  parts.push({ name: 'keeper', label: 'Latch keeper (inside)', w: 14, h: 14, cut: [circleD(7, 7, 7 + k2), rect(7 - 2.5 - k2, 7 - (t + kerf) / 2, 7 + 2.5 + k2, 7 + (t + kerf) / 2)], eng: [], score: [] });
  notes.push(`Purse ${f(W)} wide, ${Math.round(Hg)} tall and ${Math.round(Dg)} deep. The body is one ${Math.round(L)} mm strip with four living hinges at the corners.`);
  notes.push('Thread a cord, chain or leather strap through the two holes in each side and knot it inside.');
  steps.push('Engrave the flap and the sides, then cut all the pieces. Test-bend a hinge on a scrap first.');
  steps.push('Start at the front end of the strip: glue the front face to the front edge of one side, then bend round the bottom corner, along the bottom and up the back, gluing to both sides. Tape while it dries.');
  steps.push('Bend the lid over the top. Do not glue the lid or the flap: it opens over the back hinge.');
  steps.push('Push the latch stem through the round hole in the front from the outside and glue the keeper on the stem inside, so the latch still turns.');
  steps.push('Turn the latch upright, close the flap over it, then turn it across to lock.');
  return { parts, notes, steps, sizeText: `${f(W)} × ${Math.round(Hg)} × ${Math.round(Dg)} mm shoulder purse` };
}

// ---------------------------------------------------------------- perpetual ring calendar
// two lines of shaped text, centred one above the other
function stack2(a, b) {
  const gap = 6, y2 = a.b.y0 + a.b.h + gap - b.b.y0;
  const d = [...moveD(a.d, -(a.b.x0 + a.b.w / 2), 0), ...moveD(b.d, -(b.b.x0 + b.b.w / 2), y2)];
  const w = Math.max(a.b.w, b.b.w);
  return { d, b: { x0: -w / 2, y0: a.b.y0, w, h: a.b.h + gap + b.b.h }, two: true };
}
async function ringItems(ctx, items, font, rIn, rOut, cx, cy, hFrac = 0.5) {
  const out = [], N = items.length, rm = (rIn + rOut) / 2, band = rOut - rIn;
  const maxW = TAU * rm / N * 0.8, maxH = band * 0.7, hFix = band * hFrac;
  const fit = x => x.b.w ? Math.min(maxW / x.b.w, maxH / x.b.h, hFix / 36 * (x.two ? 0.8 : 1)) : Infinity;
  const txs = [];
  for (const s of items) {
    let best = await shape(ctx, s, font);
    const w = String(s).trim().split(/\s+/);
    if (w.length > 1) { // a two-word name may read bigger on two lines
      const cut = Math.ceil(w.length / 2), two = stack2(await shape(ctx, w.slice(0, cut).join(' '), font), await shape(ctx, w.slice(cut).join(' '), font));
      if (fit(two) > fit(best)) best = two;
    }
    txs.push(best);
  }
  // one letter size for the whole ring, so every name reads the same
  const k = Math.min(...txs.map(fit));
  for (let i = 0; i < N; i++) {
    const tx = txs[i];
    if (tx.b.w) out.push(...rot(moveD(tx.d, cx - (tx.b.x0 + tx.b.w / 2) * k, cy - rm - (tx.b.y0 + tx.b.h / 2) * k, k), TAU * i / N, cx, cy));
    const a = TAU * (i + 0.5) / N - Math.PI / 2; // a small dot between items
    out.push(circleD(cx + rm * Math.cos(a), cy + rm * Math.sin(a), Math.min(0.9, band * 0.045)));
  }
  return out;
}
async function ringCalParts(o, ctx) {
  const t = o.t, kerf = o.kerf, k2 = kerf / 2, slotW = t + kerf;
  const n = calNames(o);
  const R0 = o.size / 2, fw = clamp(R0 * 0.1, 7, 14), Rf = R0 - fw, g = 0.5, Rh0 = R0 * 0.3;
  const avail = Rf - Rh0 - 3 * g, wd = avail * 0.31, wm = avail * 0.38, wy = avail - wd - wm;
  const a = Rf - g, b = a - wd, c = b - g, d = c - wm, e = d - g, h = e - wy, hub = h - g;
  const C = R0;
  const parts = [], notes = [], steps = [];
  const dates = Array.from({ length: 31 }, (_, i) => String(i + 1));
  const eng = [
    ...await ringItems(ctx, dates, NUM_FONT, b, a, C, C, 0.36),
    ...await ringItems(ctx, n.months, n.numbered.months ? NUM_FONT : n.nameFont, d, c, C, C, 0.4),
    ...await ringItems(ctx, n.days, n.numbered.days ? NUM_FONT : n.nameFont, h, e, C, C, 0.4),
  ];
  const label = o.words || o.name;
  if (label) eng.push(...place(await shape(ctx, label, textFont(label, o.font)), C, C, hub * 1.4, hub * 0.8));
  else eng.push(heartD(C, C, hub * 0.7));
  const circles = [[R0, 1], [Rf, -1], [a, 1], [b, -1], [c, 1], [d, -1], [e, 1], [h, -1], [hub, 1]].map(([r, s]) => s > 0 ? circleD(C, C, r + k2) : reverseD(circleD(C, C, r - k2)));
  parts.push({ name: 'rings', label: 'Ring set (frame, dates, months, weekdays, hub: cut nested)', w: f(2 * R0), h: f(2 * R0), cut: circles, eng, score: [], nested: 5 });
  // back plate with a tab for the foot
  const tw = f(R0 * 0.5);
  parts.push(piece('back', 'Back plate', [{ add: [circleD(0, 0, R0 + k2), rect(-tw / 2, R0 - 4, tw / 2, R0 + t)] }]));
  // window bar: three windows at the top, one for each ring
  const barW = 36, wins = [[b, a, 31], [d, c, 12], [h, e, 7]].map(([ri, ro, N]) => { const rm = (ri + ro) / 2, ww = Math.min(barW - 7, TAU * rm / N * 0.85), wh = ro - ri - 2.5; return roundRectD(-ww / 2, -rm - wh / 2, ww / 2, -rm + wh / 2, 2); });
  parts.push(piece('window-bar', 'Window bar (3 windows)', [{ add: [roundRectD(-barW / 2, -(R0 - 1.5), barW / 2, 0, 6), circleD(0, 0, barW / 2)] }, { sub: wins }], { eng: [poly([[0, -(R0 - 3)], [-3, -(R0 - 7.5)], [3, -(R0 - 7.5)]])] }));
  parts.push({ name: 'hub-spacer', label: 'Hub spacer', w: f(2 * Math.min(hub - 2, barW / 2)), h: f(2 * Math.min(hub - 2, barW / 2)), cut: [circleD(Math.min(hub - 2, barW / 2), Math.min(hub - 2, barW / 2), Math.min(hub - 2, barW / 2) + k2)], eng: [], score: [] });
  parts.push({ name: 'frame-spacer', label: 'Frame spacer', w: barW, h: f(fw - 1.5), cut: [rect(-k2, -k2, barW + k2, fw - 1.5 + k2)], eng: [], score: [] });
  const FL = f(Math.max(110, R0 * 1.2));
  parts.push({ name: 'foot', label: 'Foot (slot for the back plate)', w: FL, h: 60, cut: [roundRectD(-k2, -k2, FL + k2, 60 + k2, 10), rect(FL / 2 - (tw + kerf) / 2, 30 - slotW / 2, FL / 2 + (tw + kerf) / 2, 30 + slotW / 2)], eng: [], score: [] });
  notes.push(langNote(n));
  notes.push(`The ring set is cut in one go: the frame, the dates ring, the months ring, the weekdays ring and the hub lie inside each other with ${g} mm gaps, so the three rings turn freely.`);
  steps.push('Engrave the ring set, then cut everything. Keep the rings in order as they come out.');
  steps.push('Glue the frame and the hub onto the back plate, centred. Drop the three rings back in between them: they must turn.');
  steps.push('Glue the hub spacer on the hub and the frame spacer on the frame at the top, then glue the window bar on both, pointing straight up.');
  steps.push("Push the back plate's tab into the foot. Each morning turn the rings so today's date, month and weekday show in the windows.");
  return { parts, notes, steps, sizeText: `${f(2 * R0)} mm perpetual calendar (${CAL_LANGS[n.lang]})` };
}

// ---------------------------------------------------------------- desk calendar with photo cube
async function deskCalParts(o, ctx) {
  const t = o.t, kerf = o.kerf, k2 = kerf / 2, slotW = t + kerf;
  const n = calNames(o), year = +o.year || 2027;
  const W = o.size, Wp = W - 2 * t - 0.6, Wc = f(Wp - 8), Hc = f(Wc * 0.78);
  const al = 20 * DEG, sa = Math.sin(al), ca = Math.cos(al), P = Hc + 22, e = 4, s0 = 24, S = s0 + P + 10;
  const Ht = S * ca, bh = S * sa, tabL = 16, ttab = 14;
  const parts = [], notes = [], steps = [];

  // cards first: the cover card is the main piece
  const holeX = [Wp / 4 - 4, 3 * Wp / 4 - 4];
  const cardCut = () => [rect(-k2, -k2, Wc + k2, Hc + k2), ...holeX.map(x => circleD(x, 7, 3.25))];
  const coverEng = [];
  const greet = o.words || 'Happy New Year';
  coverEng.push(...place(await shape(ctx, greet, textFont(greet, o.font)), Wc / 2, Hc * 0.45, Wc - 16, Hc * 0.34));
  coverEng.push(...place(await shape(ctx, String(year), NUM_FONT), Wc / 2, Hc * 0.75, Wc * 0.5, Hc * 0.16));
  if (o.name) coverEng.push(...place(await shape(ctx, o.name, textFont(o.name, o.font)), Wc / 2, Hc * 0.9, Wc * 0.6, Hc * 0.1));
  parts.push({ name: 'card-cover', label: 'Cover card', w: Wc, h: Hc, cut: cardCut(), eng: coverEng, score: [] });
  const num = {}; for (let i = 1; i <= 31; i++) num[i] = await shape(ctx, String(i), NUM_FONT);
  const yearTx = await shape(ctx, String(year), NUM_FONT);
  const heads = n.short || (n.numbered.days ? null : n.days);
  const headTx = heads ? await Promise.all(heads.map(s => shape(ctx, s, n.numbered.days ? NUM_FONT : n.nameFont))) : null;
  for (let m = 0; m < 12; m++) {
    const eng = [];
    const mTx = await shape(ctx, n.months[m], n.numbered.months ? NUM_FONT : n.nameFont);
    const titleY = 21, tx0 = 14, tx1 = Wc - 8;
    eng.push(...place(mTx, n.rtl ? tx1 - (tx1 - tx0) * 0.33 : tx0 + (tx1 - tx0) * 0.33, titleY, (tx1 - tx0) * 0.62, 11, 11));
    eng.push(...place(yearTx, n.rtl ? tx0 + 14 : tx1 - 14, titleY, 26, 7, 7));
    const first = new Date(Date.UTC(year, m, 1)).getUTCDay(), days = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
    const lead = (first - n.weekStart + 7) % 7, rows = Math.ceil((lead + days) / 7);
    const gx0 = 7, gx1 = Wc - 7, gy0 = headTx ? 36 : 31, gy1 = Hc - 5, cw = (gx1 - gx0) / 7, ch = (gy1 - gy0) / 6;
    const colX = c => n.rtl ? gx1 - cw * (c + 0.5) : gx0 + cw * (c + 0.5);
    if (headTx) for (let c = 0; c < 7; c++) eng.push(...place(headTx[(c + n.weekStart) % 7], colX(c), 31, cw * 0.9, 5, 5));
    for (let d = 1; d <= days; d++) {
      const k = lead + d - 1, c = k % 7, r = Math.floor(k / 7);
      eng.push(...place(num[d], colX(c), gy0 + ch * (r + 0.5) + (6 - rows) * ch * 0.3, cw * 0.8, ch * 0.62, Math.min(ch * 0.55, cw * 0.4)));
    }
    eng.push(rect(gx0, titleY + 7, gx1, titleY + 7.6));
    parts.push({ name: `card-${String(m + 1).padStart(2, '0')}`, label: `Month card ${m + 1}`, w: Wc, h: Hc, cut: cardCut(), eng, score: [] });
  }

  // triangle sides: apex at 0,0, slanted edges at +-20 degrees, two slots along each edge for the panels
  const top = 4;
  const triPts = [[-top * sa / ca, top], [top * sa / ca, top], [bh, Ht]];
  for (const x of [bh * 0.5, -bh * 0.5]) triPts.push([x + ttab / 2, Ht], [x + ttab / 2, Ht + t], [x - ttab / 2, Ht + t], [x - ttab / 2, Ht]);
  triPts.push([-bh, Ht]);
  const triSlots = [];
  for (const sx of [-1, 1]) for (const q of [0.25, 0.75]) {
    const s = s0 + P * q, ux = sx * sa, uy = ca, nx = -sx * ca, ny = sa; // along the edge, and inward
    triSlots.push(slotD(ux * s + nx * (e + t / 2), uy * s + ny * (e + t / 2), tabL + kerf, slotW, Math.atan2(uy, ux)));
  }
  const hs = Math.min(2 * (Ht * 0.6 * sa / ca - e - t - 5), Ht * 0.28);
  const triEng = [];
  if (hs > 12) triSlots.push(heartD(0, Ht * 0.62, hs));
  for (const s of ['left', 'right']) parts.push(exact(`side-${s}`, `Triangle side ${s}`, kp(triPts, k2), triSlots, { eng: triEng }));
  // front and back panels with side tabs and two ring holes at the top
  const panelPts = [[0, 0], [Wp, 0]];
  for (const q of [0.25, 0.75]) { const y = P * q; panelPts.push([Wp, y - tabL / 2], [Wp + t, y - tabL / 2], [Wp + t, y + tabL / 2], [Wp, y + tabL / 2]); }
  panelPts.push([Wp, P], [0, P]);
  for (const q of [0.75, 0.25]) { const y = P * q; panelPts.push([0, y + tabL / 2], [-t, y + tabL / 2], [-t, y - tabL / 2], [0, y - tabL / 2]); }
  const rings = [circleD(Wp / 4, 7, 3.25), circleD(3 * Wp / 4, 7, 3.25)];
  parts.push(exact('panel-front', 'Front panel (cards hang here)', kp(panelPts, k2), rings));
  parts.push(exact('panel-back', 'Back panel', kp(panelPts, k2), rings));

  // spinning photo cube
  const c = f(clamp(W * 0.42, 50, 90)), cube = fingerBox({ X: c, Y: c, Z: c, t, kerf, bottom: true, top: true });
  const m = t + 3, frame = rectRingD(m, m, c - m, c - m, 4, 3);
  const faceText = async (s, font) => place(await shape(ctx, s, font), c / 2, c / 2, c - 2 * m - 6, c * 0.4);
  parts.push({ name: 'cube-front', label: 'Cube face (photo frame)', w: c, h: c, cut: [cube.front.d], eng: [frame], score: [] });
  parts.push({ name: 'cube-back', label: 'Cube face (photo frame)', w: c, h: c, cut: [cube.back.d], eng: [frame], score: [] });
  parts.push({ name: 'cube-left', label: 'Cube face (name)', w: c, h: c, cut: [cube.left.d], eng: o.name ? await faceText(o.name, textFont(o.name, o.font)) : [heartD(c / 2, c / 2, c * 0.45)], score: [] });
  parts.push({ name: 'cube-right', label: 'Cube face (greeting)', w: c, h: c, cut: [cube.right.d], eng: await faceText(greet, textFont(greet, o.font)), score: [] });
  parts.push({ name: 'cube-top', label: 'Cube top (year)', w: c, h: c, cut: [cube.top.d], eng: [...await faceText(String(year), NUM_FONT)], score: [] });
  parts.push({ name: 'cube-bottom', label: 'Cube bottom (spindle hole)', w: c, h: c, cut: [cube.bottom.d, circleD(c / 2, c / 2, 4.5)], eng: [], score: [] });
  // base: two triangle slots pairs and the cube spindle
  const mg = 12, Lb = f(mg + W + 18 + c + mg), Db = f(2 * bh + 16), cxC = mg + W + 18 + c / 2;
  const baseSlots = [];
  for (const x of [mg + t / 2, mg + W - t / 2]) for (const y of [Db / 2 - bh * 0.5, Db / 2 + bh * 0.5]) baseSlots.push(rect(x - slotW / 2, y - (ttab + kerf) / 2, x + slotW / 2, y + (ttab + kerf) / 2));
  baseSlots.push(rect(cxC - (6 + kerf) / 2, Db / 2 - slotW / 2, cxC + (6 + kerf) / 2, Db / 2 + slotW / 2));
  parts.push({ name: 'base', label: 'Base', w: Lb, h: Db, cut: [roundRectD(-k2, -k2, Lb + k2, Db + k2, 8), ...baseSlots], eng: [], score: [] });
  const wr = f(c * 0.25);
  parts.push({ name: 'washer', label: 'Turntable washer', w: 2 * wr, h: 2 * wr, cut: [circleD(wr, wr, wr + k2), rect(wr - (6 + kerf) / 2, wr - slotW / 2, wr + (6 + kerf) / 2, wr + slotW / 2)], eng: [], score: [] });
  const spL = f(2 * t + c * 0.45);
  parts.push({ name: 'spindle', label: 'Spindle', w: 6, h: spL, cut: [rect(-k2, -k2, 6 + k2, spL + k2)], eng: [], score: [] });

  notes.push(langNote(n));
  notes.push(`${year} calendar, weeks start on ${DAYS.en[n.weekStart]}${n.rtl ? ', laid out right to left' : ''}.`);
  notes.push('Hang the cards on two 25–30 mm binder rings through the holes at the top of the front and back panels. Cards can also be cut from thick card.');
  steps.push('Engrave the cards and the cube faces, then cut everything.');
  steps.push('Stand the two triangle sides in the base slots. Slide the front and back panels in between, their side tabs in the triangle slots. Glue.');
  steps.push('Put the binder rings through the panel holes and thread on the cover card and the twelve month cards. Flip a card over the top each month.');
  steps.push('Glue the cube together (finger joints) with the spindle hole underneath. Glue a photo inside each frame face.');
  steps.push('Glue the spindle into its base slot, slide on the washer, and drop the cube on the spindle so it spins.');
  return { parts, notes, steps, sizeText: `${Math.round(W)} mm desk calendar for ${year} with a ${c} mm photo cube (${CAL_LANGS[n.lang]})` };
}

// ---------------------------------------------------------------- motifs (silhouettes for the art library)
function motif(label, build) { let c; return { label, group: 'gifts', get d() { if (!c) { const r = build(); const b = bboxOf([r]); c = b ? moveD([r], -b.x0 * 100 / b.w, -b.y0 * 100 / b.w, 100 / b.w) : []; } return c; } }; }
export const GIFT_MOTIFS = {
  giftGuitar: motif('Guitar', () => compose(guitarFrontLayers(guitarShape(300), 3, 0)).d),
  giftBow: motif('Gift bow', () => compose(bowLayers(100)).d),
  giftOrchid: motif('Orchid', () => compose(orchidLayers(100)).d),
  giftHandbag: motif('Handbag', () => { const { pts } = bagPts(100), br = braidLayers(30, 10); return compose([{ add: [poly(pts), ...moveD(br.layers[0].add, 50, 2), ...moveD(br.layers[1].add, 50, 2)] }, { sub: flowerDs(50, 40, 9) }]).d; }),
  giftBasket: motif('Gift basket', () => compose([
    { add: [ringD(50, 62, 46, 39)] }, { sub: [rect(-1, 62, 101, 200)] },
    { add: [rect(0, 60, 100, 115)] }, { sub: latticeHoles(6, 66, 94, 109, 12, 2.5) },
    ...bowLayers(40).map(l => l.add ? { add: moveD(l.add, 50, 18) } : { sub: moveD(l.sub, 50, 18) }),
  ]).d),
  giftPurse: motif('Shoulder purse', () => compose([{ add: [roundRectD(0, 30, 100, 90, 12), ...stroke(arcPts(50, 34, 44, Math.PI, TAU, 30), 3)] }, { sub: [rect(4, 62, 96, 63.6)] }, { sub: [roundRectD(44, 54, 56, 60, 3)] }]).d),
  giftRingCal: motif('Ring calendar', () => compose([{ add: [circleD(50, 50, 50)] }, { sub: [ringD(50, 50, 40, 39), ringD(50, 50, 27, 26), ringD(50, 50, 15, 14)] }, { sub: [roundRectD(45, 2, 55, 34, 2)] }]).d),
};
