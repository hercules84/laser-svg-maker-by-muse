// Love and weddings: a wedding calendar plate (month, a heart round the day, names in a wreath, the couple),
// name necklaces and pendants, an infinity sign with two names and a date, a heart with two names, two joined
// hearts with initials, love words ("Love", "Will you marry me?", "Mr & Mrs", "Forever"), a heart photo frame
// for a couple photo and a set of Valentine gift tags.
// All pictures are drawn here as our own simple vector shapes (ideas only, nothing traced).
// loveParts() returns raw project parts for finishProject() in core/projects.js.
import { D } from './shapes.js';
import { moveD, parsePath, flatten } from './geom.js';
import { bboxOf } from './text.js';
import { fitArt } from './templates.js';
import { WED_HELPERS, WED_COUPLE } from './weddings.js';

const { stroke, circ, ell, rect, heartPts, starPts, roundRect, offsetPoly, weldBridges, roseHead, leaf, path, rot } = WED_HELPERS;
const TAU = 2 * Math.PI;

// ---------------- kinds ----------------
export const LOVE_KINDS = {
  calplate: { label: 'Wedding calendar plate: the month, a heart on the day, names in a wreath', type: 'calplate', W: 200, name1: 'Saleem', name2: 'Family', joiner: '&', date: '2027-05-16', line: 'Mr & Mrs' },
  clockplaque: { label: 'Wedding clock plaque: names, calendar, clock and date, raised layers (big letter if you want)', type: 'clockplaque', W: 260, name1: 'Saleem', name2: 'Saleem Andraws', date: '2027-05-16', time: '19:30', line: '' },
  necklace: { label: 'Name necklace with a heart, crown, butterfly or rose', type: 'necklace', W: 55, name1: 'Saleem' },
  infinity: { label: 'Infinity sign with two names and a date', type: 'infinity', W: 120, name1: 'Saleem', name2: 'Family', date: '14.02.2027' },
  heartnames: { label: 'Heart with two names', type: 'heartnames', W: 100, name1: 'Saleem', name2: 'Family', joiner: '&', date: '' },
  doublehearts: { label: 'Two joined hearts with initials', type: 'doublehearts', W: 110, name1: 'Saleem', name2: 'Family' },
  loveword: { label: '"Love" in script with a heart', type: 'word', W: 160, line: 'Love', art: 'heartEnd' },
  proposal: { label: '"Will you marry me?" with a ring', type: 'word', W: 180, line: 'Will you marry me?', art: 'ring' },
  mrmrs: { label: '"Mr & Mrs" with two hearts', type: 'word', W: 170, line: 'Mr & Mrs', name1: '', art: 'hearts2' },
  forever: { label: '"Forever" with an infinity sign and names', type: 'word', W: 170, line: 'Forever', name1: 'Saleem Andraws', art: 'infinity' },
  photoheart: { label: 'Heart photo frame for a couple photo', type: 'photoheart', W: 180, name1: 'Saleem', name2: 'Family', joiner: '&', date: '14.02.2027' },
  valtags: { label: 'Valentine gift tags, a set of hearts', type: 'tags', W: 50, list: 'Love\nXOXO\nBe mine\nYou & me\nForever\nMy heart\nHugs\nKisses' },
};
export const LOVE_USES = { pendant: 'Pendant, two loops for a chain', hang: 'Hanging, with a loop', stand: 'Stand in a slotted base', cake: 'Cake topper with spikes', wall: 'Wall plate, one hanging hole', plain: 'Plain piece' };
export const LOVE_TYPE_USES = { calplate: ['wall', 'plain'], clockplaque: ['wall', 'stand', 'plain'], necklace: ['pendant', 'hang', 'plain'], infinity: ['pendant', 'stand', 'hang'], heartnames: ['hang', 'pendant', 'stand', 'cake'], doublehearts: ['hang', 'stand', 'pendant'], word: ['stand', 'cake', 'hang'], photoheart: ['stand'], tags: ['hang'] };
export const LOVE_ACCENTS = { heart: 'Heart', crown: 'Crown', butterfly: 'Butterfly', rose: 'Rose', none: 'No picture' };
export const LOVE_LANGS = { en: 'English', ar: 'Arabic', fr: 'French', tr: 'Turkish', own: 'My own names (typed below)' };

// ---------------- calendar names (real names only; Kurdish and Sureth: type your own) ----------------
const MONTHS = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  fr: ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'],
  tr: ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'],
  ar: ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'],
};
const DAYS_SHORT = { // Sunday first
  en: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'],
  fr: ['Di', 'Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa'],
  tr: ['Pz', 'Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct'],
  ar: ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'],
};
const WEEK_START = { en: 0, fr: 1, tr: 1, ar: 6, own: 0 };
function parseDate(s) {
  s = String(s || '').trim();
  let m = s.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/);
  if (m) return { y: +m[1], m: +m[2], d: +m[3] };
  m = s.match(/^(\d{1,2})[-./](\d{1,2})[-./](\d{4})$/);
  if (m) return { y: +m[3], m: +m[2], d: +m[1] };
  return null;
}

// ---------------- pictures (about a 100 box, y down) ----------------
const ART = {
  heart: () => [D(heartPts(50, 6, 88))],
  crown: () => [D([[10, 66], [8, 28], [30, 46], [50, 14], [70, 46], [92, 28], [90, 66]]), D(rect(10, 62, 90, 80), circ(30, 71, 4), circ(50, 71, 4.5), circ(70, 71, 4)), D(circ(8, 25, 6)), D(circ(50, 11, 7)), D(circ(92, 25, 6))],
  butterfly: () => {
    const wing = (s, up) => { const c = x => 50 + s * x; return up ? D(rot(ell(c(24), 34, 22, 15), s * -0.5, c(24), 34), rot(ell(c(26), 34, 8, 5), s * -0.5, c(26), 34)) : D(rot(ell(c(19), 64, 15, 11), s * 0.55, c(19), 64), circ(c(20), 64, 3.6, 20)); };
    return [wing(-1, true), wing(1, true), wing(-1, false), wing(1, false), D(ell(50, 50, 4.5, 24)), D(circ(50, 25, 5)),
      ...stroke(path([48, 22], [[44, 12], [40, 8], [34, 6]]), 2.6), D(circ(34, 6, 3.4)), ...stroke(path([52, 22], [[56, 12], [60, 8], [66, 6]]), 2.6), D(circ(66, 6, 3.4))];
  },
  butterflySolid: () => {
    const w = s => [D(rot(ell(50 + s * 24, 34, 22, 15), s * -0.5, 50 + s * 24, 34)), D(rot(ell(50 + s * 19, 64, 15, 11), s * 0.55, 50 + s * 19, 64))];
    return [...w(-1), ...w(1), D(ell(50, 50, 6, 26)), ...stroke([[48, 26], [38, 10]], 7), ...stroke([[52, 26], [62, 10]], 7)];
  },
  roseSolid: () => {
    const bloom = flatten(parsePath(roseHead(50, 34, 1.4, 2.6)[0]), 0.1).filter(r => r.length > 2).sort((p, q) => q.length - p.length)[0];
    return [D(bloom), ...stroke([[50, 60], [50, 96]], 7), leaf([50, 76], [24, 64], 16, -1, false), leaf([50, 86], [76, 74], 16, 1, false)];
  },
  rose: () => [...roseHead(50, 34, 1.4, 2.6), ...stroke([[50, 62], [50, 96]], 4), leaf([50, 76], [26, 64], 13, -1), leaf([50, 86], [74, 74], 13, 1)],
  ring: () => [D(circ(50, 64, 32, 64), circ(50, 64, 23, 64)), D([[40, 14], [60, 14], [70, 26], [50, 44], [30, 26]], [[42, 22], [58, 22], [50, 34]]), ...stroke([[50, 30], [50, 36]], 3)],
  rings2: () => [D(circ(36, 50, 30, 64), circ(36, 50, 23, 64)), D(circ(64, 50, 30, 64), circ(64, 50, 23, 64))],
  hearts2: () => [D(rot(heartPts(32, 10, 56), -0.25, 32, 40)), D(rot(heartPts(68, 10, 56), 0.25, 68, 40))],
  infinity: () => infinityRing(50, 50, 46, 8),
  heartEnd: () => [D(heartPts(50, 6, 88))],
};
export const LOVE_MOTIFS = {};
const ART_LABELS = { butterfly: 'Butterfly', rings2: 'Two wedding rings', hearts2: 'Two hearts', infinity: 'Infinity sign' };
for (const [k, label] of Object.entries(ART_LABELS)) {
  let cache = null;
  LOVE_MOTIFS['love' + k[0].toUpperCase() + k.slice(1)] = { label, group: 'love', get d() { if (!cache) cache = fitArt(ART[k](), { x0: 2, y0: 2, x1: 98, y1: 98 }); return cache; } };
}
export const LOVE_GROUP = { love: 'Love and wedding pictures' };

// a heart and a smaller heart inside it, `band` mm in from the top and sides (an offset makes a fish tail at the tip)
function innerHeart(cx, top, w, band) {
  const sc = Math.max(0.2, (w - 2.2 * band) / w), py = top + band / (1 - sc);
  return heartPts(cx, top, w).map(([x, y]) => [cx + (x - cx) * sc, py + (y - py) * sc]);
}
const heartRing = (cx, top, w, band) => D(heartPts(cx, top, w), innerHeart(cx, top, w, band));

// lemniscate (an 8 lying down), centred on cx, cy, half width a, band th: two loops as rings
function lemniscate(cx, cy, a, side, n = 90) {
  // side = 1: right loop, -1: left loop; t runs over one loop
  const pts = [];
  for (let i = 0; i < n; i++) { const t = -Math.PI / 2 + Math.PI * i / n, s = Math.sin(t), c = Math.cos(t), k = 1 + s * s; pts.push([cx + side * a * c / k, cy + a * s * c / k * 1.25]); }
  return pts;
}
function infinityRing(cx, cy, a, th) {
  return [-1, 1].map(side => { const l = lemniscate(cx, cy, a, side, 120); return D(offsetPoly(l, th / 2), offsetPoly(l, -th / 2)); });
}

// ---------------- text ----------------
const AR_FONTS = new Set(['amiri', 'naskh', 'kufi', 'vazir', 'reemkufi', 'harmattan', 'lateef', 'scheher', 'ruqaa', 'mirza', 'jomhuria', 'cairo', 'lalezar', 'rakkas']);
const SYR_FONTS = new Set(['syriac', 'syrE', 'syrW', 'syrEstr']);
const isArabic = s => /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/.test(s || '');
const isSyriac = s => /[܀-ݏ]/.test(s || '');
const THIN = { greatvibes: 1.9, sacramento: 2.1, dancing: 1.3, amatic: 1.6, playfair: 1.2, amiri: 1.3, scheher: 1.2, ruqaa: 1.2, berkshire: 1.1, cinzel: 1.1 };
const f1 = v => Math.round(v * 10) / 10;
const ringD = r => 'M' + r.map(([x, y]) => `${+x.toFixed(3)} ${+y.toFixed(3)}`).join('L') + 'Z';
const outline = (pts, kerf) => ringD(offsetPoly(pts, kerf / 2));
const holeD = (pts, kerf) => ringD(offsetPoly(pts, -kerf / 2));
function boldenDs(ds, mm) { return mm ? ds.flatMap(d => flatten(parsePath(d), 0.05).filter(r => r.length > 2).flatMap(r => stroke([...r, r[0], r[1]], mm, mm, false))) : []; }
const initialOf = s => { const t = (s || '').trim(); if (!t) return ''; return isArabic(t) || isSyriac(t) ? t.split(/\s+/)[0] : Array.from(t)[0].toUpperCase(); };

// ---------------- the parts ----------------
export async function loveParts(opts = {}, ctx = {}) {
  const kind = LOVE_KINDS[opts.kind] ? opts.kind : 'calplate', K = LOVE_KINDS[kind];
  const uses = LOVE_TYPE_USES[K.type];
  const use = uses.includes(opts.use) ? opts.use : uses[0];
  const t = +opts.t || 3, kerf = opts.kerf ?? 0.1;
  const lim = { necklace: [30, 120], tags: [30, 90], calplate: [120, 380], clockplaque: [160, 380] }[K.type] || [60, 380];
  const W = Math.max(lim[0], Math.min(lim[1], +opts.W || K.W));
  const pick = (k, d = '') => (opts[k] ?? K[k] ?? d).toString().trim();
  // an empty field is left out of the design (the "&" only shows between two names)
  const name1 = pick('name1'), name2 = pick('name2'), joiner = name1 && name2 ? pick('joiner') : '', date = pick('date'), line = pick('line');
  const font = opts.font || (['calplate', 'clockplaque'].includes(K.type) ? 'greatvibes' : 'lobster'), font2 = opts.font2 || 'cinzel';
  const notes = [], steps = [];
  if (!ctx.text) notes.push('No text engine: the words were left out.');
  const shape = async (s, f) => {
    if (!s || !ctx.text) return null;
    const fk = isSyriac(s) && !SYR_FONTS.has(f) ? 'syrE' : isArabic(s) && !AR_FONTS.has(f) ? (opts.fontAr || (K.type === 'necklace' ? 'ruqaa' : 'naskh')) : f;
    try { const tx = await ctx.text(s, fk); return tx?.d?.length ? { ...tx, fk } : null; } catch (e) { notes.push('The words could not be shaped: ' + e.message); return null; }
  };
  const a = { kind, K, use, t, kerf, W, name1, name2, joiner, date, line, font, font2, notes, steps, shape, opts };
  const fn = { calplate: calPlateParts, clockplaque: clockPlaqueParts, necklace: necklaceParts, infinity: infinityParts, heartnames: heartNamesParts, doublehearts: doubleHeartParts, word: wordParts, photoheart: photoHeartParts, tags: tagParts }[K.type];
  const r = await fn(a);
  return { parts: r.parts, notes, steps, sizeText: r.sizeText, title: K.label };
}

// shape a word, scale it into a w x h box (keeping its shape), make it a little bolder; returns { ds, box, base }
async function cutWord(a, s, f, x0, y0, x1, y1, bold = 1) {
  const tx = await a.shape(s, f); if (!tx) return null;
  const b = bboxOf(tx.d), k = Math.min((x1 - x0) / b.w, (y1 - y0) / b.h);
  const w = b.w * k, h = b.h * k, ox = (x0 + x1) / 2 - w / 2 - b.x0 * k, oy = (y0 + y1) / 2 - h / 2 - b.y0 * k;
  const ds = moveD(tx.d, ox, oy, k);
  const bm = Math.max(0.8 * bold, (THIN[tx.fk] ?? 0.9) * bold * Math.min(1.2, Math.max(0.5, h / 14)));
  return { ds: [...ds, ...boldenDs(ds, bm)], box: { x0: ox + b.x0 * k, y0: oy + b.y0 * k, x1: ox + b.x1 * k, y1: oy + b.y1 * k }, base: oy };
}
async function engWord(a, s, f, x0, y0, x1, y1) { const tx = await a.shape(s, f); return tx ? fitArt(tx.d, { x0, y0, x1, y1 }) : []; }
const loopAt = (x, y, ro = 3.9, ri = 1.5) => D(circ(x, y, ro, 32), circ(x, y, ri, 24));

// loops, tabs, spikes and the base; welds every loose bit; returns the finished main part and any extra parts
function finishPiece(cut, a, o = {}) {
  const { use, t, kerf } = a;
  const parts = [];
  let b = bboxOf(cut), hang = null;
  if (use === 'pendant') {
    const y = o.loopY ?? b.y0 + b.h * 0.32, lx = o.loopX ?? [b.x0 - 2.4, b.x1 + 2.4];
    cut.push(loopAt(lx[0], y), loopAt(lx[1], y));
    a.steps.push('Open two jump rings, put one through each loop and close them on the chain.');
    a.notes.push('Each loop has a 3 mm hole for a jump ring.');
  } else if (use === 'hang') {
    const x = o.hangX ?? (b.x0 + b.x1) / 2, y = (o.hangY ?? b.y0) - 2.6;
    cut.push(loopAt(x, y, 4.6, 2.2)); hang = [x, y];
    a.steps.push('Tie a ribbon or a cord through the loop.');
  } else if (use === 'stand' || use === 'cake') {
    const fx0 = b.x0 + b.w * 0.16, fx1 = b.x1 - b.w * 0.16, railH = Math.max(3, a.W * 0.022), ry = o.railY ?? b.y1 - railH * 0.4;
    cut.push(D(roundRect(fx0, ry - railH / 2, fx1, ry + railH / 2, railH / 2)));
    const fy = ry + railH / 2, fw = fx1 - fx0;
    if (use === 'stand') {
      const nTabs = fw >= 60 ? 2 : 1, tabW = nTabs === 2 ? Math.max(10, Math.min(18, fw * 0.12)) : Math.max(8, Math.min(16, fw * 0.4));
      const tabX = nTabs === 2 ? [fx0 + fw * 0.22, fx1 - fw * 0.22] : [(fx0 + fx1) / 2];
      for (const x of tabX) cut.push(D(rect(x - tabW / 2, fy - 1.5, x + tabW / 2, fy + t)));
      const span = tabX[tabX.length - 1] - tabX[0] + tabW;
      const bw = Math.min(390, Math.max(fw + 24, span + 30, 70)), bh = Math.max(40, Math.min(80, bw * 0.32));
      const base = { name: 'base', label: 'Oval slotted base', w: bw, h: bh, cut: [outline(ell(bw / 2, bh / 2, bw / 2, bh / 2, 0, 120), kerf)], eng: [], score: [] };
      const sy = bh / 2 - t / 2, shift = bw / 2 - (fx0 + fx1) / 2;
      for (const x of tabX) base.cut.push(holeD(rect(shift + x - tabW / 2 - 0.2 - kerf / 2, sy - kerf / 2, shift + x + tabW / 2 + 0.2 + kerf / 2, sy + t + kerf / 2), kerf));
      base.slots = { count: tabX.length, w: t, len: tabW + 0.4 };
      parts.push(base);
      a.steps.push(`Push the ${tabX.length > 1 ? 'two tabs' : 'tab'} into the base and glue from below.`);
      a.notes.push(`Slots are ${f1(t + kerf)} × ${f1(tabW + 0.4)} mm once cut, for ${f1(t)} mm material.`);
    } else {
      const spikeL = Math.max(30, Math.min(45, fw * 0.25)), sx = fw >= 50 ? [fx0 + fw * 0.26, fx1 - fw * 0.26] : [(fx0 + fx1) / 2];
      for (const x of sx) cut.push(D([[x - 4.5, fy - 1.5], [x + 4.5, fy - 1.5], [x + 1.6, fy + spikeL - 1.5], [x, fy + spikeL], [x - 1.6, fy + spikeL - 1.5]]));
      a.steps.push('Seal the wood with a food-safe finish, or cut it from food-safe acrylic.', 'Wrap the spikes in cling film or food-safe tape, then push them into the cake.');
      a.notes.push(`Spikes are ${f1(spikeL)} mm long.`);
    }
  }
  const bridges = weldBridges(cut, o.bridge || Math.max(2.2, Math.min(3, a.W * 0.02)));
  cut.push(...bridges);
  if (bridges.length) a.notes.push(`${bridges.length / 3} small bridge${bridges.length > 3 ? 's join' : ' joins'} loose bits, so it cuts in one piece.`);
  b = bboxOf(cut);
  a.steps.unshift('Sand the burn marks off the edges.');
  const main = { name: o.name || 'piece', label: a.K.label, w: b.x1, h: b.y1, cut: [], cutUnion: cut, eng: o.eng || [], score: [], res: o.res || 12, main: true, ...(hang ? { hang } : {}) };
  return { parts: [main, ...parts], b };
}

// ---- wedding calendar plate ----
function wreath(cx, cy, r, lw) {
  const out = [], leaves = 9;
  for (const s of [-1, 1]) {
    const arc = []; for (let i = 0; i <= 40; i++) { const g = Math.PI / 2 + s * (0.18 + 2.35 * i / 40); arc.push([cx + r * Math.cos(g), cy + r * Math.sin(g)]); }
    out.push(...stroke(arc, lw, lw * 0.6));
    for (let i = 0; i < leaves; i++) {
      const u = (i + 0.7) / (leaves + 0.4), g = Math.PI / 2 + s * (0.18 + 2.35 * u), side = i % 2 ? 1 : -1, len = r * (0.36 - 0.12 * u);
      const p = [cx + r * Math.cos(g), cy + r * Math.sin(g)], tang = g + s * Math.PI / 2, dir = tang + side * 0.6;
      out.push(leaf(p, [p[0] + len * Math.cos(dir), p[1] + len * Math.sin(dir)], len * 0.42, side));
    }
  }
  out.push(...roseHead(cx, cy + r, r * 0.011, lw), ...roseHead(cx - r * 0.2, cy + r * 0.93, r * 0.007, lw), ...roseHead(cx + r * 0.2, cy + r * 0.93, r * 0.007, lw));
  return out;
}
function coupleArt(lw) {
  const c = WED_COUPLE(lw);
  const lines = c.cut.flatMap(d => flatten(parsePath(d), 0.05).filter(r => r.length > 2).flatMap(r => stroke([...r, r[0], r[1]], lw * 0.42, lw * 0.42, false)));
  return [...lines, ...c.eng];
}
async function calPlateParts(a) {
  const Dm = a.W, R = Dm / 2, k = Dm / 200, eng = [];
  const lang = LOVE_LANGS[a.opts.lang] ? a.opts.lang : 'en';
  const noDate = !a.date, dt = parseDate(a.date) || { y: 2027, m: 5, d: 16 };
  if (a.date && !parseDate(a.date)) a.notes.push('Type the date as day.month.year (like 16.05.2027) to set the month.');
  const typed = String(a.opts.days || '').split(/\n|,/).map(s => s.trim()).filter(Boolean);
  const days = typed.length === 7 ? typed : DAYS_SHORT[lang] || ['1', '2', '3', '4', '5', '6', '7'];
  if (!noDate && lang === 'own' && typed.length !== 7) a.notes.push('Type 7 weekday names (Sunday first) to show them; until then the weekdays are numbers 1 to 7 (1 = Sunday).');
  const ws = a.opts.weekStart !== undefined && a.opts.weekStart !== '' && a.opts.weekStart !== 'auto' ? +a.opts.weekStart : WEEK_START[lang];
  const rtl = lang === 'ar';
  const title = String(a.opts.monthTitle || '').trim() || (MONTHS[lang] ? `${MONTHS[lang][dt.m - 1]} ${dt.y}` : `${dt.m} / ${dt.y}`);
  // border
  eng.push(D(circ(R, R, R - 5 * k, 180), circ(R, R, R - 6.3 * k, 180)));
  // names in a wreath, at the top
  const wc = [R, 0.27 * Dm], wr = 0.15 * Dm;
  eng.push(...wreath(wc[0], wc[1], wr, 1.1 * k));
  eng.push(...await engWord(a, a.name1, a.font, wc[0] - wr * 0.72, wc[1] - wr * 0.66, wc[0] + wr * 0.72, wc[1] - wr * 0.12));
  eng.push(...await engWord(a, a.joiner, a.font, wc[0] - wr * 0.2, wc[1] - wr * 0.12, wc[0] + wr * 0.2, wc[1] + wr * 0.16));
  eng.push(...await engWord(a, a.name2, a.font, wc[0] - wr * 0.72, wc[1] + wr * 0.16, wc[0] + wr * 0.72, wc[1] + wr * 0.68));
  // the calendar, on the left (on the right for Arabic); left out when the date is empty
  if (!noDate) {
  const cx0 = rtl ? 0.5 * Dm : 0.13 * Dm, cx1 = rtl ? 0.87 * Dm : 0.5 * Dm, cy0 = 0.46 * Dm, cw = (cx1 - cx0) / 7, numF = 'poppins';
  if (rtl && !String(a.opts.monthTitle || '').trim()) { // the shaper does not reorder digits inside Arabic: month and year apart
    const tw = cx1 - cx0;
    eng.push(...await engWord(a, MONTHS.ar[dt.m - 1], 'naskh', cx0 + tw * 0.4, cy0, cx1, cy0 + 0.05 * Dm));
    eng.push(...await engWord(a, String(dt.y), 'poppins', cx0 + tw * 0.08, cy0 + 0.01 * Dm, cx0 + tw * 0.36, cy0 + 0.042 * Dm));
  } else eng.push(...await engWord(a, title, lang === 'ar' ? 'naskh' : a.font2, cx0, cy0, cx1, cy0 + 0.05 * Dm));
  const rowH = 0.045 * Dm, hy = cy0 + 0.065 * Dm;
  const colX = i => rtl ? cx1 - cw * (i + 0.5) : cx0 + cw * (i + 0.5);
  for (let i = 0; i < 7; i++) eng.push(...await engWord(a, days[(ws + i) % 7], lang === 'ar' ? 'naskh' : numF, colX(i) - cw * 0.45, hy, colX(i) + cw * 0.45, hy + rowH * 0.55));
  eng.push(...stroke([[cx0, hy + rowH * 0.75], [cx1, hy + rowH * 0.75]], 0.35 * k));
  const first = new Date(Date.UTC(dt.y, dt.m - 1, 1)).getUTCDay(), nDays = new Date(Date.UTC(dt.y, dt.m, 0)).getUTCDate();
  const off = (first - ws + 7) % 7;
  const digits = {};
  for (let d = 1; d <= nDays; d++) {
    const cell = off + d - 1, row = Math.floor(cell / 7), col = cell % 7, x = colX(col), y = hy + rowH * (1.05 + row);
    const s = String(d), h = rowH * 0.5;
    if (!digits[s]) { const tx = await a.shape(s, numF); digits[s] = tx ? tx.d : null; }
    if (digits[s]) { const bb = bboxOf(digits[s]), kk = h / 36; eng.push(...moveD(digits[s], x - (bb.x0 + bb.w / 2) * kk, y + h * 0.5 - (bb.y0 + bb.h / 2) * kk, kk)); }
    if (d === dt.d) { const hw = cw * 1.1; eng.push(heartRing(x, y + h * 0.5 - hw * 0.5, hw, 0.7 * k)); }
  }
  }
  // the couple, on the other side (in the middle when there is no calendar)
  const pb = noDate ? [0.3 * Dm, 0.42 * Dm, 0.7 * Dm, 0.8 * Dm] : rtl ? [0.14 * Dm, 0.4 * Dm, 0.5 * Dm, 0.8 * Dm] : [0.52 * Dm, 0.4 * Dm, 0.88 * Dm, 0.8 * Dm];
  eng.push(...fitArt(coupleArt(1.3), { x0: pb[0], y0: pb[1], x1: pb[2], y1: pb[3] }));
  // the bottom line and two rings
  eng.push(...await engWord(a, a.line, a.font, 0.3 * Dm, 0.81 * Dm, 0.7 * Dm, 0.87 * Dm));
  eng.push(...fitArt(ART.rings2(), { x0: R - 0.035 * Dm, y0: 0.88 * Dm, x1: R + 0.035 * Dm, y1: 0.92 * Dm }));
  const holes = a.use === 'wall' ? [holeD(circ(R, 9 * k, 2.6, 28), a.kerf)] : [];
  if (a.use === 'wall') a.steps.push('Hang it on a small nail through the hole at the top, or stand it on a plate stand.');
  else a.steps.push('Stand it on a plate stand (easel).');
  a.steps.unshift('Engrave first, then cut the circle.');
  if (noDate) a.notes.push('The date is empty, so the calendar is left out. Type the wedding date to add it.');
  else a.notes.push(`${MONTHS[lang] ? '' : 'Month title and weekdays as typed. '}The day ${dt.d} is ringed by a heart.`);
  if (lang === 'ar') a.notes.push('Check the Arabic words before cutting.');
  return { parts: [{ name: 'plate', label: a.K.label, w: Dm, h: Dm, cut: [outline(circ(R, R, R, 240), a.kerf), ...holes], eng, score: [], res: 10, main: true }], sizeText: `${f1(Dm)} mm round calendar plate` };
}

// ---- wedding clock plaque: a round base with the month engraved, and raised pieces glued on top ----
// (the big letter, the first name, a clock set to the time, the date in script, hearts and stars)
function parseTime(s) {
  const m = String(s || '').trim().match(/^(\d{1,2})[:.h ]?(\d{2})?\s*(am|pm)?$/i);
  if (!m) return { h: 19, m: 30 };
  let h = +m[1] % 24; const mi = Math.min(59, +(m[2] || 0));
  if (m[3] && /pm/i.test(m[3]) && h < 12) h += 12; if (m[3] && /am/i.test(m[3]) && h === 12) h = 0;
  return { h, m: mi };
}
// engraved month calendar in a box starting at (x0, y0), x1 wide; returns the bottom y
async function calendarInto(a, eng, x0, y0, x1, k, lang, dt, ws, days) {
  const rtl = lang === 'ar', cw = (x1 - x0) / 7, numF = 'poppins', tw = x1 - x0;
  const own = String(a.opts.monthTitle || '').trim();
  if (rtl && !own) {
    eng.push(...await engWord(a, MONTHS.ar[dt.m - 1], 'naskh', x0 + tw * 0.4, y0, x1, y0 + tw * 0.13));
    eng.push(...await engWord(a, String(dt.y), numF, x0 + tw * 0.08, y0 + tw * 0.025, x0 + tw * 0.36, y0 + tw * 0.11));
  } else eng.push(...await engWord(a, own || (MONTHS[lang] ? `${MONTHS[lang][dt.m - 1]} ${dt.y}` : `${dt.m} / ${dt.y}`), rtl ? 'naskh' : a.font2, x0, y0, x1, y0 + tw * 0.13));
  const rowH = cw * 0.82, hy = y0 + tw * 0.17;
  const colX = i => rtl ? x1 - cw * (i + 0.5) : x0 + cw * (i + 0.5);
  for (let i = 0; i < 7; i++) eng.push(...await engWord(a, days[(ws + i) % 7], rtl ? 'naskh' : numF, colX(i) - cw * 0.42, hy, colX(i) + cw * 0.42, hy + rowH * 0.5));
  eng.push(...stroke([[x0, hy + rowH * 0.72], [x1, hy + rowH * 0.72]], 0.35 * k));
  const first = new Date(Date.UTC(dt.y, dt.m - 1, 1)).getUTCDay(), nDays = new Date(Date.UTC(dt.y, dt.m, 0)).getUTCDate(), off = (first - ws + 7) % 7;
  const digits = {}; let yEnd = hy;
  for (let d = 1; d <= nDays; d++) {
    const cell = off + d - 1, row = Math.floor(cell / 7), col = cell % 7, x = colX(col), y = hy + rowH * (1.0 + row), h = rowH * 0.48, s = String(d);
    if (!(s in digits)) { const tx = await a.shape(s, numF); digits[s] = tx ? tx.d : null; }
    if (digits[s]) { const bb = bboxOf(digits[s]), kk = h / 36; eng.push(...moveD(digits[s], x - (bb.x0 + bb.w / 2) * kk, y + h * 0.5 - (bb.y0 + bb.h / 2) * kk, kk)); }
    if (d === dt.d) { const hw = cw * 1.12; eng.push(heartRing(x, y + h * 0.5 - hw * 0.5, hw, 0.6 * k)); }
    yEnd = y + rowH;
  }
  return yEnd;
}
// a raised piece: welded into one, moved to the origin; also returns where it sits on the base
function raisedPart(name, label, ds, a, extra = {}) {
  const cut = [...ds]; const br = weldBridges(cut, Math.max(1.8, Math.min(2.6, a.W * 0.008))); cut.push(...br);
  const b = bboxOf(cut), m = 1;
  return { part: { name, label, w: b.w + 2 * m, h: b.h + 2 * m, cut: [], cutUnion: moveD(cut, m - b.x0, m - b.y0, 1), eng: (extra.eng || []).flatMap(d => moveD([d], m - b.x0, m - b.y0, 1)), score: [], res: 14, place: [b.x0 - m, b.y0 - m] }, box: b };
}
async function clockPlaqueParts(a) {
  const Dm = a.W, R = Dm / 2, k = Dm / 260, kerf = a.kerf, t = a.t, eng = [], parts = [];
  const lang = LOVE_LANGS[a.opts.lang] ? a.opts.lang : 'en', rtl = lang === 'ar';
  const noDate = !a.date, dt = parseDate(a.date) || { y: 2027, m: 5, d: 16 };
  const timeTyped = String(a.opts.time ?? a.K.time ?? '').trim(), tm = parseTime(timeTyped);
  // the big letter is only added when "Add a big letter" is ticked
  const bigOn = a.opts.bigLetter === true || a.opts.bigLetter === 'on';
  const typed = String(a.opts.days || '').split(/\n|,/).map(s => s.trim()).filter(Boolean);
  const days = typed.length === 7 ? typed : DAYS_SHORT[lang] || ['1', '2', '3', '4', '5', '6', '7'];
  const ws = a.opts.weekStart !== undefined && a.opts.weekStart !== '' && a.opts.weekStart !== 'auto' ? +a.opts.weekStart : WEEK_START[lang];
  const initial = bigOn ? String(a.opts.initial ?? '').trim() || initialOf(a.name2 || a.name1) : '';
  const dateText = noDate ? '' : String(a.opts.dateText || '').trim() || (rtl ? `${dt.d} ${MONTHS.ar[dt.m - 1]} ${dt.y}` : MONTHS[lang] ? `${MONTHS[lang][dt.m - 1]} ${dt.d} ${dt.y}` : `${dt.d}.${dt.m}.${dt.y}`);
  const guide = pts => D(pts, offsetPoly(pts, -0.45 * k)); // thin engraved outline: where a raised piece goes
  // the base: border and the engraved calendar
  eng.push(D(circ(R, R, R - 4.5 * k, 200), circ(R, R, R - 5.6 * k, 200)));
  // the calendar sits beside the big letter, or in the middle when there is no big letter; no date, no calendar
  const calX0 = !initial ? 0.3 * Dm : rtl ? 0.5 * Dm : 0.12 * Dm, calX1 = !initial ? 0.7 * Dm : rtl ? 0.88 * Dm : 0.5 * Dm;
  const calBottom = noDate ? 0.3 * Dm : await calendarInto(a, eng, calX0, 0.3 * Dm, calX1, k, lang, dt, ws, days);
  // first name in script, raised, across the top
  const raised = [];
  const n1 = a.name1 && await cutWord(a, a.name1, a.font, 0.22 * Dm, 0.08 * Dm, 0.78 * Dm, 0.2 * Dm, 1.3);
  if (n1) raised.push(['name', 'Raised first name', n1.ds]);
  if (a.name2) eng.push(...await engWord(a, a.name2, a.font2, 0.32 * Dm, (n1 ? n1.box.y1 : 0.2 * Dm) + 1.5 * k, 0.68 * Dm, (n1 ? n1.box.y1 : 0.2 * Dm) + 9 * k));
  // the big letter, raised, beside the calendar
  const lx0 = rtl ? 0.14 * Dm : 0.56 * Dm, lx1 = rtl ? 0.46 * Dm : 0.86 * Dm;
  const lt = initial && await cutWord(a, initial, isArabic(initial) || isSyriac(initial) ? a.font : (a.opts.font3 || 'cinzel'), lx0, 0.29 * Dm, lx1, 0.6 * Dm, 1.6);
  if (lt) raised.push(['letter', 'Raised big letter', lt.ds]);
  // the clock, raised, bottom left (right for Arabic); left out when the time is empty
  const cr = 0.13 * Dm, ccx = rtl ? 0.68 * Dm : 0.32 * Dm, ccy = Math.max(calBottom + cr + 3 * k, 0.73 * Dm);
  const ccy2 = Math.min(ccy, R + Math.sqrt(Math.max(0, (R - cr - 8 * k) ** 2 - (ccx - R) ** 2)));
  const ceng = [D(circ(ccx, ccy2, cr - 2.2 * k, 120), circ(ccx, ccy2, cr - 3 * k, 120))];
  for (let i = 0; i < 12; i++) {
    const g = TAU * i / 12 - Math.PI / 2, q = i % 3 === 0, r0 = cr - (q ? 11 : 7.5) * k, r1 = cr - 4.5 * k;
    ceng.push(...stroke([[ccx + r0 * Math.cos(g), ccy2 + r0 * Math.sin(g)], [ccx + r1 * Math.cos(g), ccy2 + r1 * Math.sin(g)]], (q ? 2.2 : 1.2) * k));
  }
  const hand = (ang, len, w0, w1) => stroke([[ccx - Math.cos(ang) * len * 0.16, ccy2 - Math.sin(ang) * len * 0.16], [ccx + Math.cos(ang) * len, ccy2 + Math.sin(ang) * len]], w0, w1);
  const ha = TAU * ((tm.h % 12) + tm.m / 60) / 12 - Math.PI / 2, ma = TAU * tm.m / 60 - Math.PI / 2;
  ceng.push(...hand(ha, cr * 0.5, 3.4 * k, 1.6 * k), ...hand(ma, cr * 0.74, 2.4 * k, 1 * k), D(circ(ccx, ccy2, 2.6 * k, 24)));
  const clockPts = circ(ccx, ccy2, cr, 160);
  if (timeTyped) eng.push(guide(clockPts));
  if (timeTyped) parts.push({ name: 'clock', label: `Raised clock showing ${String(tm.h).padStart(2, '0')}:${String(tm.m).padStart(2, '0')}`, w: 2 * cr + 2, h: 2 * cr + 2, cut: [outline(circ(cr + 1, cr + 1, cr, 160), kerf)], eng: ceng.flatMap(d => moveD([d], cr + 1 - ccx, cr + 1 - ccy2, 1)), score: [], res: 12, place: [ccx - cr - 1, ccy2 - cr - 1] });
  // the date in script, raised, bottom right; the date in numbers engraved under it
  const dx0 = rtl ? 0.12 * Dm : 0.5 * Dm, dx1 = rtl ? 0.5 * Dm : 0.88 * Dm;
  // Arabic with numbers: the shaper keeps the words in typed order, so each word is shaped alone and set right to left
  let dw = null;
  if (isArabic(dateText) && /\d/.test(dateText)) {
    const toks = dateText.split(/\s+/).filter(Boolean), ds = []; let x = 0;
    for (const tk of toks) {
      const tx = await a.shape(tk, /^[\d.\/-]+$/.test(tk) ? 'poppins' : 'ruqaa'); if (!tx) continue;
      const b = bboxOf(tx.d), kk = /^[\d.\/-]+$/.test(tk) ? 0.8 : 1;
      ds.push(...moveD(tx.d, x - b.x1 * kk, 0, kk)); x -= b.w * kk + 26;
    }
    if (ds.length) {
      const b = bboxOf(ds), x0 = dx0, y0 = ccy2 - cr * 0.6, x1 = dx1, y1 = ccy2 + cr * 0.05, kk = Math.min((x1 - x0) / b.w, (y1 - y0) / b.h);
      const m = moveD(ds, (x0 + x1) / 2 - (b.x0 + b.w / 2) * kk, (y0 + y1) / 2 - (b.y0 + b.h / 2) * kk, kk), mb = bboxOf(m);
      dw = { ds: [...m, ...boldenDs(m, 0.9)], box: mb };
    }
  } else if (dateText) dw = await cutWord(a, dateText, isArabic(dateText) ? 'ruqaa' : a.font, dx0, ccy2 - cr * 0.7, dx1, ccy2 + cr * 0.05, 1.3);
  if (dw) raised.push(['date', 'Raised date', dw.ds]);
  if (!noDate) eng.push(...await engWord(a, `${String(dt.d).padStart(2, '0')}.${String(dt.m).padStart(2, '0')}.${dt.y}`, 'poppins', dx0 + (dx1 - dx0) * 0.25, (dw ? dw.box.y1 : ccy2) + 3 * k, dx1 - (dx1 - dx0) * 0.25, (dw ? dw.box.y1 : ccy2) + 9.5 * k));
  if (a.line) eng.push(...await engWord(a, a.line, a.font, 0.3 * Dm, 0.86 * Dm, 0.7 * Dm, 0.92 * Dm));
  for (const [nm, lab, ds] of raised) { const r = raisedPart(nm, lab, ds, a); parts.push(r.part); }
  // hearts and stars: small raised pieces; their places are engraved on the base
  const spots = [[0.25, 0.2, 'h', 0.05], [0.75, 0.2, 's', 0.045], [0.52, 0.9, 'h', 0.04], [0.92, 0.42, 's', 0.03], [0.08, 0.56, 'h', 0.035]].map(([x, y, ty, w]) => [rtl ? 1 - x : x, y, ty, w]);
  let nSmall = 0;
  for (const [x, y, ty, s] of spots) {
    const w = s * Dm, pts = ty === 'h' ? heartPts(x * Dm, y * Dm - w * 0.45, w) : starPts(x * Dm, y * Dm, w * 0.55, w * 0.24, 5);
    if (Math.hypot(x * Dm - R, y * Dm - R) > R - w - 8 * k) continue;
    eng.push(guide(pts));
    const b = bboxOf([D(pts)]); nSmall++;
    parts.push({ name: (ty === 'h' ? 'heart-' : 'star-') + nSmall, label: ty === 'h' ? 'Raised heart' : 'Raised star', w: b.w + 2, h: b.h + 2, cut: [outline(pts.map(([px, py]) => [px - b.x0 + 1, py - b.y0 + 1]), kerf)], eng: [], score: [], res: 14, place: [b.x0 - 1, b.y0 - 1] });
  }
  // the base: wall hole, or a tab for the stand foot
  const baseCut = [D(circ(R, R, R, 240))];
  const holes = [];
  if (a.use === 'wall') { holes.push(holeD(circ(R, 9 * k, 2.6, 28), kerf)); a.steps.push('Hang it on a small nail through the hole at the top.'); }
  let tabW = 0;
  if (a.use === 'stand') {
    tabW = Math.min(70, Math.max(30, Dm * 0.26));
    const yb = R + Math.sqrt(R * R - (tabW / 2 + 2) ** 2);
    baseCut.push(D(rect(R - tabW / 2, yb - 4, R + tabW / 2, Dm + t)));
    const bw = Math.min(390, Math.max(tabW + 50, Dm * 0.55)), bh = Math.max(45, Math.min(90, Dm * 0.24));
    const foot = { name: 'foot', label: 'Stand foot with a slot', w: bw, h: bh, cut: [outline(ell(bw / 2, bh / 2, bw / 2, bh / 2, 0, 120), kerf)], eng: [], score: [] };
    const sy = bh / 2 - t / 2;
    foot.cut.push(holeD(rect(bw / 2 - tabW / 2 - 0.2 - kerf / 2, sy - kerf / 2, bw / 2 + tabW / 2 + 0.2 + kerf / 2, sy + t + kerf / 2), kerf));
    foot.slots = { count: 1, w: t, len: tabW + 0.4 };
    parts.push(foot);
    a.steps.push('Push the tab at the bottom of the plaque into the foot and glue it from below.');
    a.notes.push(`The foot's slot is ${f1(t + kerf)} × ${f1(tabW + 0.4)} mm once cut, for ${f1(t)} mm material.`);
  } else if (a.use === 'plain') a.steps.push('Stand it on a plate stand (easel).');
  const base = { name: 'base', label: 'Round base (layer 1)', w: Dm, h: a.use === 'stand' ? Dm + t : Dm, cut: holes, cutUnion: baseCut, eng, score: [], res: 10, main: true };
  a.steps.unshift('Engrave and cut every piece. Cut the raised pieces from a second sheet, or from a contrast colour (painted wood or coloured acrylic).');
  a.steps.push('Glue the raised pieces on the base (layer 2) on their engraved outlines: ' + [n1 && 'the name across the top', initial && 'the big letter beside the calendar', timeTyped && 'the clock', dw && 'the date', 'the hearts and stars'].filter(Boolean).join(', ') + '.', 'Use a little wood glue and press each piece flat for a few minutes.');
  const pieces = [n1 && 'name', initial && 'big letter', timeTyped && `clock at ${String(tm.h).padStart(2, '0')}:${String(tm.m).padStart(2, '0')}`, dw && `the date "${dateText}"`, 'hearts and stars'].filter(Boolean).join(', ');
  a.notes.push(`Layer 1: the round base${noDate ? '' : ` with the month engraved (day ${dt.d} has a heart)`}. Layer 2: ${parts.filter(p => p.place).length} raised pieces (${pieces}).`);
  const empty = [noDate && 'date', !timeTyped && 'time'].filter(Boolean);
  if (empty.length) a.notes.push(`Empty fields are left out of the design: ${empty.join(' and ')}.`);
  if (rtl || isArabic(a.name1) || isArabic(a.name2)) a.notes.push('Check the Arabic words before cutting.');
  return { parts: [base, ...parts], sizeText: `${f1(Dm)} mm round wedding clock plaque, 2 layers` };
}

// ---- name necklace / pendant ----
async function necklaceParts(a) {
  const W = a.W, accent = LOVE_ACCENTS[a.opts.accent] ? a.opts.accent : 'heart';
  const lx0 = 5, lx1 = W - 5, tw = lx1 - lx0 - 6, th = W * 0.42;
  const word = await cutWord(a, a.name1 || 'Saleem', a.font, lx0 + 3, 0, lx0 + 3 + tw, th, 1.1);
  const cut = word ? word.ds : [];
  const bb = word ? word.box : { x0: lx0, y0: 0, x1: lx1, y1: th }, base = Math.min(bb.y1, word ? word.base : bb.y1);
  // a swash under the name joins the letters and runs up to the two loops
  const ly = bb.y0 + (bb.y1 - bb.y0) * 0.45, sw = Math.max(1.8, W * 0.035);
  const yb = base + sw * 0.15;
  cut.push(...stroke(path([lx0, ly], [[lx0 + 2, yb], [bb.x0 + 2, yb], [bb.x0 + (bb.x1 - bb.x0) * 0.25, yb]], [[(bb.x0 + bb.x1) / 2, yb + sw * 0.4], [bb.x1 - (bb.x1 - bb.x0) * 0.25, yb], [bb.x1 - 2, yb]], [[lx1 - 2, yb], [lx1, ly + 2], [lx1, ly]]), sw, sw));
  if (accent !== 'none') {
    const s = (bb.y1 - bb.y0) * 0.6, isRtl = isArabic(a.name1) || isSyriac(a.name1);
    const at = { crown: [isRtl ? bb.x1 - s * 0.9 : bb.x0 + s * 0.1, bb.y0 - s * 0.7], heart: [isRtl ? bb.x0 - s * 0.2 : bb.x1 - s * 0.8, bb.y0 - s * 0.45], butterfly: [isRtl ? bb.x0 - s * 0.1 : bb.x1 - s * 0.9, bb.y0 - s * 0.6], rose: [isRtl ? bb.x1 - s * 0.9 : bb.x0 - s * 0.1, bb.y0 - s * 0.6] }[accent];
    cut.push(...fitArt(ART[{ butterfly: 'butterflySolid', rose: 'roseSolid' }[accent] || accent](), { x0: at[0], y0: at[1], x1: at[0] + s, y1: at[1] + s }));
  }
  const r = finishPiece(cut, a, { loopY: ly, loopX: [lx0 - 2.6, lx1 + 2.6], name: 'necklace', bridge: 2, res: 20 });
  a.notes.push('For a necklace, cut it from 2 or 3 mm acrylic or hard wood; thin plywood can break at the letters.');
  if (isArabic(a.name1)) a.notes.push('Check the Arabic name before cutting.');
  return { parts: r.parts, sizeText: `${f1(r.b.w)} × ${f1(r.b.h)} mm ${LOVE_USES[a.use].toLowerCase()}` };
}

// ---- infinity sign with two names and a date ----
async function infinityParts(a) {
  const W = a.W, A = W * 0.44, cx = W / 2, cy = A * 0.5, band = Math.max(3, W * 0.04);
  const cut = infinityRing(cx, cy, A, band);
  const hx = (side) => [cx + side * A * 0.22, cx + side * A * 0.8].sort((p, q) => p - q);
  const [lx0, lx1] = hx(-1), [rx0, rx1] = hx(1), hh = A * 0.18;
  const n1 = await cutWord(a, a.name1, a.font, lx0, cy - hh, lx1, cy + hh, 1.1), n2 = await cutWord(a, a.name2, a.font, rx0, cy - hh, rx1, cy + hh, 1.1);
  if (n1) cut.push(...n1.ds); if (n2) cut.push(...n2.ds);
  cut.push(D(heartPts(cx, cy - A * 0.13, A * 0.3)));
  let railY;
  if (a.date) { const dw = await cutWord(a, a.date, a.font2 === 'cinzel' ? 'alfa' : a.font2, cx - A * 0.46, cy + A * 0.48, cx + A * 0.46, cy + A * 0.7, 1.3); if (dw) { cut.push(...dw.ds); railY = dw.box.y1 + 1; } }
  const r = finishPiece(cut, a, { loopY: cy, loopX: [cx - A - band / 2 - 2.6, cx + A + band / 2 + 2.6], hangX: cx, hangY: bboxOf(cut).y0, railY, name: 'infinity', res: 16 });
  return { parts: r.parts, sizeText: `${f1(r.b.w)} × ${f1(r.b.h)} mm infinity sign` };
}

// ---- heart with two names ----
async function heartNamesParts(a) {
  const W = a.W, band = Math.max(3.2, W * 0.065), H = W * 0.9;
  const cut = [heartRing(W / 2, 0, W, band)];
  const ix0 = W * 0.2, ix1 = W * 0.8;
  const one = !!a.name1 !== !!a.name2;
  const rows = one ? [[a.name1 || a.name2, a.font, H * 0.24, H * 0.56, 0]] : [[a.name1, a.font, H * 0.19, H * 0.39, 0], [a.joiner, a.font, H * 0.39, H * 0.48, 0], [a.name2, a.font, H * 0.47, H * 0.64, 0.05]];
  if (a.date) rows.push([a.date, a.font2 === 'cinzel' ? 'alfa' : a.font2, H * 0.645, H * 0.745, 0.14]);
  for (const [s, f, y0, y1, nar] of rows) {
    const w = await cutWord(a, s, f, ix0 + W * nar, y0, ix1 - W * nar, y1, 1.1); if (w) cut.push(...w.ds);
  }
  const r = finishPiece(cut, a, { loopY: H * 0.22, hangX: W / 2, hangY: H * 0.12, name: 'heart', res: 14 });
  return { parts: r.parts, sizeText: `${f1(r.b.w)} × ${f1(r.b.h)} mm heart with names` };
}

// ---- two joined hearts with initials ----
async function doubleHeartParts(a) {
  const W = a.W, hw = W * 0.56, band = Math.max(3.2, W * 0.05), cut = [];
  const hs = [[hw * 0.5, -0.22], [W - hw * 0.5, 0.22]];
  for (const [cx, ang] of hs) cut.push(D(rot(heartPts(cx, 0, hw), ang, cx, hw * 0.45), rot(innerHeart(cx, 0, hw, band), ang, cx, hw * 0.45)));
  const ins = [initialOf(a.name1), initialOf(a.name2)];
  for (let i = 0; i < 2; i++) {
    const [cx] = hs[i], w = await cutWord(a, ins[i], a.font2 === 'cinzel' ? 'alfa' : a.font2, cx - hw * 0.22, hw * 0.16, cx + hw * 0.22, hw * 0.56, 1);
    if (w) cut.push(...w.ds);
  }
  const r = finishPiece(cut, a, { loopY: hw * 0.2, hangX: W / 2, hangY: hw * 0.1, name: 'hearts', res: 14 });
  return { parts: r.parts, sizeText: `${f1(r.b.w)} × ${f1(r.b.h)} mm joined hearts` };
}

// ---- love words ----
async function wordParts(a) {
  const W = a.W, cut = [];
  let y = 0;
  const art = a.K.art;
  if (art === 'ring' || art === 'hearts2' || art === 'infinity') {
    const aw = W * (art === 'ring' ? 0.2 : art === 'hearts2' ? 0.32 : 0.36), ah = aw * (art === 'infinity' ? 0.45 : art === 'hearts2' ? 0.55 : 1);
    const ds = art === 'infinity' ? infinityRing(0, 0, 50, 12) : ART[art]();
    cut.push(...fitArt(ds, { x0: W / 2 - aw / 2, y0: 0, x1: W / 2 + aw / 2, y1: ah })); y = ah * 0.92;
  }
  const lh = W * (a.line.length > 10 ? 0.2 : 0.36);
  const wd = await cutWord(a, a.line, a.font, 0, y, W, y + lh, 1.2);
  let last = wd;
  if (wd) {
    cut.push(...wd.ds);
    if (art === 'heartEnd') { const s = (wd.box.y1 - wd.box.y0) * 0.42; cut.push(D(heartPts(wd.box.x1 + s * 0.1, wd.box.y0 - s * 0.2, s))); }
  }
  if (a.name1) { const nw = await cutWord(a, a.name1, a.font, W * 0.15, (wd?.box.y1 ?? y + lh) - 1, W * 0.85, (wd?.box.y1 ?? y + lh) - 1 + W * 0.13, 1.2); if (nw) { cut.push(...nw.ds); last = nw; } }
  const railY = last ? Math.min(last.box.y1, last.base) + 1 : undefined;
  const r = finishPiece(cut, a, { railY, name: 'sign', res: 12 });
  return { parts: r.parts, sizeText: `${f1(r.b.w)} × ${f1(r.b.h)} mm ${LOVE_USES[a.use].toLowerCase()}` };
}

// ---- heart photo frame ----
async function photoHeartParts(a) {
  const W = a.W, H = W * 0.9, t = a.t, kerf = a.kerf, outer = heartPts(W / 2, 0, W);
  const ww = W * 0.5, win = heartPts(W / 2, H * 0.11, ww);
  const flatY = H * 0.93;
  const clip = pts => pts.map(([x, y]) => [x, Math.min(y, flatY)]);
  const front = clip(outer), eng = [];
  eng.push(D(heartPts(W / 2, H * 0.11 - 3.6, ww + 7.2), innerHeart(W / 2, H * 0.11 - 3.6, ww + 7.2, 1)));
  eng.push(...await engWord(a, [a.name1, a.joiner, a.name2].filter(Boolean).join(' '), a.font, W * 0.27, H * 0.63, W * 0.73, H * 0.72));
  if (a.date) eng.push(...await engWord(a, a.date, a.font2, W * 0.38, H * 0.73, W * 0.62, H * 0.79));
  for (const [x, y, s] of [[0.2, 0.24, 0.07], [0.8, 0.24, 0.07], [0.16, 0.38, 0.05], [0.84, 0.38, 0.05]]) eng.push(D(heartPts(W * x, H * y, W * s)));
  const tabW = Math.min(30, W * 0.18), backPts = [...clip(outer)];
  const back = [D(backPts), D(rect(W / 2 - tabW / 2, flatY - 2, W / 2 + tabW / 2, flatY + t))];
  const parts = [
    { name: 'front', label: 'Front with the heart window', w: W, h: flatY, cut: [outline(front, kerf), holeD(win, kerf)], eng, score: [], res: 10, main: true },
    { name: 'back', label: 'Back with the tab', w: W, h: flatY + t, cut: [], cutUnion: back, eng: [], score: [], res: 10 },
  ];
  const bw = Math.max(70, tabW + 40), bh = Math.max(40, bw * 0.45);
  const base = { name: 'base', label: 'Oval slotted base', w: bw, h: bh, cut: [outline(ell(bw / 2, bh / 2, bw / 2, bh / 2, 0, 120), kerf), holeD(rect(bw / 2 - tabW / 2 - 0.2 - kerf / 2, bh / 2 - t / 2 - kerf / 2, bw / 2 + tabW / 2 + 0.2 + kerf / 2, bh / 2 + t / 2 + kerf / 2), kerf)], eng: [], score: [], slots: { count: 1, w: t, len: tabW + 0.4 } };
  parts.push(base);
  a.steps.push('Engrave, then cut.', 'Cut the photo to the heart that falls out of the window, a few millimetres bigger all round.', 'Lay the photo face down behind the window and glue the back on round the edge (no glue on the photo).', 'Push the back\'s tab into the base and glue from below.');
  a.notes.push(`The window is about ${f1(ww)} mm wide; the heart that falls out of it is your photo template.`);
  return { parts, sizeText: `${f1(W)} × ${f1(flatY)} mm heart photo frame` };
}

// ---- Valentine gift tags ----
async function tagParts(a) {
  const W = a.W, H = W * 0.9, list = (a.opts.list || a.K.list).split(/\n|,/).map(s => s.trim()).filter(Boolean).slice(0, 24);
  const parts = [];
  for (let i = 0; i < Math.max(1, list.length); i++) {
    const s = list[i] || 'Love', hp = heartPts(W / 2, 0, W), eng = [];
    eng.push(D(innerHeart(W / 2, 0, W, 2), innerHeart(W / 2, 0, W, 2.8)));
    eng.push(...await engWord(a, s, a.font, W * 0.22, H * 0.34, W * 0.78, H * 0.6));
    parts.push({ name: 'tag-' + (i + 1), label: 'Gift tag: ' + s, w: W, h: H, cut: [outline(hp, a.kerf), holeD(circ(W / 2, H * 0.2, 2.2, 24), a.kerf)], eng, score: [], res: 12, ...(i === 0 ? { main: true } : {}), hang: [W / 2, H * 0.2] });
  }
  a.steps.push('Engrave, then cut.', 'Tie each tag on with a ribbon through its hole.');
  a.notes.push(`${parts.length} heart tags, each ${f1(W)} mm wide.`);
  return { parts, sizeText: `${parts.length} heart gift tags, ${f1(W)} mm` };
}
