// Party toppers and occasion signs: cake toppers with names and numbers, cupcake pick sets, baby, graduation,
// Mother's / Father's / Teacher's Day, Valentine, Eid, engagement, dental gifts (tooth clock, tooth fairy box,
// clinic door sign), a New Year table sign, a house key holder and a Ramadan countdown board.
// All pictures are drawn here as our own simple vector shapes (ideas only, nothing traced).
// events2Parts() returns raw project parts for finishProject() in core/projects.js.
import { D } from './shapes.js';
import { moveD, parsePath, flatten } from './geom.js';
import { bboxOf } from './text.js';
import { fitArt, fingerBox } from './templates.js';
import { WED_HELPERS } from './weddings.js';

const { stroke, circ, ell, rect, heartPts, starPts, roundRect, offsetPoly, weldBridges, roseHead, leaf, crescentPts, path, move, rot } = WED_HELPERS;
const TAU = 2 * Math.PI;

// ---------------- kinds ----------------
// use: cake topper, stand (tabs in a slotted base), hang (loop), wall (screw holes), plain
export const EV2_KINDS = {
  birthday: { label: 'Happy Birthday topper with a name', type: 'topper', line1: 'Happy Birthday', name: 'Saleem', W: 160 },
  number: { label: 'Birthday number topper (Happy 30th)', type: 'topper', line1: 'Happy', number: '30', name: 'Birthday', W: 150 },
  anniversary: { label: 'Happy Anniversary topper', type: 'topper', line1: 'Happy Anniversary', name: '25 years', W: 170 },
  retirement: { label: 'Happy Retirement topper', type: 'topper', line1: 'Happy Retirement', name: 'Saleem', W: 170 },
  sixteen: { label: 'Sweet Sixteen topper with a crown', type: 'topper', line1: 'Sweet Sixteen', name: 'Saleem', W: 150 },
  eid: { label: 'Eid Mubarak topper with crescent and star', type: 'topper', line1: 'عيد مبارك', name: '', W: 150 },
  engaged: { label: '"She said yes" engagement topper with a ring', type: 'topper', line1: 'She said yes!', name: '', W: 160 },
  valentine: { label: 'Valentine: Cupid arrow through a heart', type: 'topper', line1: 'Be mine', name: 'Saleem Andraws', W: 150 },
  bestmom: { label: '"Best Mom" topper with a rose', type: 'topper', line1: 'Best Mom', name: 'Ever', W: 140 },
  bestdad: { label: '"Best Dad Ever" topper with a moustache', type: 'topper', line1: 'Best Dad', name: 'Ever', W: 140 },
  stork: { label: 'Baby shower: stork with a bundle', type: 'topper', line1: 'Welcome', name: 'Saleem', W: 150 },
  welcomebaby: { label: 'Welcome Baby topper with moon and star', type: 'topper', line1: 'Welcome Baby', name: 'Saleem', W: 150 },
  graddiploma: { label: 'Graduation: cap and diploma topper', type: 'topper', line1: 'Congrats Grad', number: '2027', W: 150 },
  cupcakes: { label: 'Cupcake picks, 12 on a sheet', type: 'picks', W: 45 },
  pram: { label: 'Baby pram centerpiece with a name', type: 'silhouette', line1: 'Baby', name: 'Saleem', W: 180 },
  gradcap: { label: 'Graduation cap centerpiece with name and year', type: 'silhouette', line1: 'Class of', number: '2027', name: 'Saleem', W: 200 },
  babysign: { label: '"It\'s a Girl / Boy" sign', type: 'plate', line1: 'It\'s a Girl', name: 'Saleem', W: 200 },
  classof: { label: '"Class of 2027" sign', type: 'plate', line1: 'Class of', number: '2027', name: 'Saleem', W: 200 },
  newyear: { label: 'Happy New Year table sign', type: 'plate', line1: 'Happy New Year', number: '2027', W: 220 },
  teacher: { label: 'Teacher\'s Day plaque with apple and pencil', type: 'plate', line1: 'Best Teacher', name: 'Dr. Saleem', W: 200 },
  doorsign: { label: 'Clinic door sign with a tooth', type: 'plate', line1: 'Dental Clinic', name: 'Dr. Saleem Andraws', W: 260 },
  toothclock: { label: 'Tooth-shaped wall clock', type: 'clock', line1: 'Keep smiling', W: 260 },
  fairybox: { label: 'Tooth fairy box with a tooth window', type: 'box', line1: 'Tooth Fairy', name: 'Saleem', W: 70 },
  keyholder: { label: 'House key holder with family name', type: 'house', line1: 'Home Sweet Home', name: 'The Andraws Family', number: '4', W: 260 },
  ramadancount: { label: 'Ramadan countdown board (30 days)', type: 'countdown', line1: 'رمضان كريم', number: '30', W: 280 },
};
export const EV2_USES = { cake: 'Cake topper with spikes', stand: 'Stand in a slotted base', hang: 'Hanging, with a loop', wall: 'Wall plaque, two screw holes', plain: 'Plain piece' };
// which uses each type offers; the first is the default
export const EV2_TYPE_USES = { topper: ['cake', 'stand', 'hang', 'plain'], silhouette: ['stand', 'cake', 'plain'], plate: ['stand', 'wall', 'plain'], picks: ['cake'], clock: ['wall'], box: ['plain'], house: ['wall'], countdown: ['wall'] };
export const EV2_THEMES = { hearts: 'Hearts', stars: 'Stars', balloons: 'Balloons', football: 'Football', music: 'Music notes', tooth: 'Teeth (dental)', crescent: 'Crescent and star (Eid)', crown: 'Crowns', names: 'Names from the list', initials: 'Initials from the list' };

// ---------------- pictures (about a 100 box, y down) ----------------
function band(pts, w) { // a thin slit along a line, as a closed point list (for holes)
  const n = pts.length, L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    const h = w / 2 * (0.35 + 0.65 * Math.sin(Math.PI * i / (n - 1)));
    L.push([pts[i][0] - dy / l * h, pts[i][1] + dx / l * h]); R.push([pts[i][0] + dy / l * h, pts[i][1] - dx / l * h]);
  }
  return [...L, ...R.reverse()];
}
const TOOTH_D = 'M27 8C38 8 43 14 50 14C57 14 62 8 73 8C88 8 94 22 92 36C90 48 84 54 82 66C80 78 78 94 70 94C62 94 61 80 58 70C56 63 54 60 50 60C46 60 44 63 42 70C39 80 38 94 30 94C22 94 20 78 18 66C16 54 10 48 8 36C6 22 12 8 27 8Z';
const toothRing = () => flatten(parsePath(TOOTH_D), 0.08).filter(r => r.length > 2)[0];

const ART = {
  heart: () => [D(heartPts(50, 6, 88))],
  star: () => [D(starPts(50, 52, 48, 21))],
  stars3: () => [D(starPts(50, 30, 28, 12)), D(starPts(18, 52, 17, 7.5)), D(starPts(82, 52, 17, 7.5)), ...stroke([[22, 46], [40, 36]], 5), ...stroke([[78, 46], [60, 36]], 5)],
  balloon: () => [D(ell(50, 36, 26, 32)), D([[44, 72], [56, 72], [50, 66]]), ...stroke(path([50, 70], [[44, 80], [56, 88], [50, 100]]), 3.4)],
  balloons: () => [
    D(ell(26, 34, 16, 20, -0.25), ell(22, 28, 4, 7, -0.25)), D(ell(50, 24, 17, 21), ell(45, 17, 4, 7)), D(ell(74, 34, 16, 20, 0.25), ell(70, 28, 4, 7, 0.25)),
    ...stroke([[30, 53], [46, 92]], 3), ...stroke([[50, 45], [50, 92]], 3), ...stroke([[70, 53], [54, 92]], 3), D(circ(50, 92, 5)),
  ],
  crown: () => [D([[10, 66], [8, 28], [30, 46], [50, 14], [70, 46], [92, 28], [90, 66]]), D(rect(10, 62, 90, 80), circ(30, 71, 4), circ(50, 71, 4.5), circ(70, 71, 4)), D(circ(8, 25, 6)), D(circ(50, 11, 7)), D(circ(92, 25, 6))],
  crescentStar: () => [D(crescentPts(44, 52, 44, 62, 42, 37, 120)), D(starPts(72, 54, 15, 6.5, 5, -1.2)), ...stroke([[62, 66], [70, 60]], 4)],
  ring: () => [D(circ(50, 64, 32, 64), circ(50, 64, 23, 64)), D([[40, 14], [60, 14], [70, 26], [50, 44], [30, 26]], [[42, 22], [58, 22], [50, 34]]), ...stroke([[50, 30], [50, 36]], 3)],
  stork: () => {
    const body = ell(58, 46, 23, 12.5, -0.25);
    const wing = band([[44, 42], [56, 38], [70, 38], [80, 42]], 2.4), wing2 = band([[48, 47], [62, 44], [74, 46]], 2);
    return [
      D(body, wing, wing2), D([[76, 40], [97, 34], [93, 48], [78, 51]]),
      ...stroke(path([44, 44], [[33, 41], [26, 30], [30, 17]]), 7.5, 6), D(circ(31, 14, 7.5, 32), circ(33.5, 12, 1.6, 16)),
      D([[25, 11], [27.5, 18], [7, 29], [5.5, 26.5]]),
      ...stroke([[56, 56], [54, 70], [50, 88]], 3), ...stroke([[63, 56], [65, 70], [68, 88]], 3), ...stroke([[50, 88], [44, 90]], 3), ...stroke([[68, 88], [74, 90]], 3),
      ...stroke([[7, 28], [3, 38]], 2.4), ...stroke([[7, 28], [15, 38]], 2.4),
      D(ell(9, 52, 11.5, 15), circ(9, 46, 4.6, 24)), D([[1, 38], [17, 38], [14, 42], [4, 42]]),
    ];
  },
  pram: (plain = false) => {
    const bowl = []; for (let i = 0; i <= 32; i++) { const a = Math.PI * i / 32; bowl.push([45 + 32 * Math.cos(a), 50 + 30 * Math.sin(a)]); }
    const hood = [[45, 50]]; for (let i = 0; i <= 20; i++) { const a = Math.PI + Math.PI / 2 * i / 20; hood.push([45 + 32 * Math.cos(a), 48 + 32 * Math.sin(a)]); }
    return [
      plain ? D(bowl) : D(bowl, heartPts(45, 57, 18)), plain ? D(hood) : D(hood, band([[16, 44], [28, 26]], 2.4), band([[25, 47], [42, 22]], 2.4)),
      ...stroke([[77, 50], [88, 30], [97, 26]], 4.5), D(circ(97, 25, 4.5)),
      D(circ(26, 92, 10, 40), circ(26, 92, 4.5, 24)), D(circ(66, 92, 10, 40), circ(66, 92, 4.5, 24)),
      ...stroke([[33, 76], [26, 92]], 3.4), ...stroke([[58, 77], [66, 92]], 3.4),
    ];
  },
  mortarboard: () => [
    D([[50, 8], [98, 24], [50, 40], [2, 24]]), D([[26, 30], [74, 30], [74, 50], [50, 56], [26, 50]]),
    ...stroke([[50, 24], [84, 30], [86, 54]], 3.6), D([[80, 52], [92, 52], [95, 72], [77, 72]]),
  ],
  diploma: () => {
    const body = rot(roundRect(6, 40, 94, 60, 10), -0.32, 50, 50);
    const e0 = rot([[12, 50]], -0.32, 50, 50)[0];
    return [D(body, circ(e0[0], e0[1], 3.4, 20)), D(ell(42, 40, 9, 6, -0.9)), D(ell(58, 40, 9, 6, 0.9)), D(circ(50, 46, 4.5)), D([[46, 48], [40, 66], [45, 64]]), D([[54, 48], [60, 66], [55, 64]])];
  },
  capDiploma: () => [...moveD(ART.diploma(), 30, 40, 0.7), ...moveD(ART.mortarboard(), 0, 6, 0.66)],
  apple: () => [D(circ(38, 60, 30, 48)), D(circ(62, 60, 30, 48)), D(ell(50, 70, 30, 24)), ...stroke([[50, 34], [53, 16]], 4.5), leaf([54, 22], [80, 10], 13, 1)],
  pencil: () => { const r = p => rot(p, -0.9, 50, 50); return [D(r([[14, 44], [78, 44], [78, 56], [14, 56]]), r(band([[20, 50], [72, 50]], 1.6))), D(r([[78, 44], [96, 50], [78, 56]])), D(r(roundRect(4, 44, 16, 56, 3)))]; },
  applePencil: () => [...moveD(ART.apple(), 0, 14, 0.72), ...moveD(ART.pencil(), 66, 8, 0.56)],
  cupidHeart: () => [D(heartPts(50, 20, 64)), ...stroke([[8, 82], [86, 20]], 3.6), D(rot([[86, 12], [100, 20], [86, 28], [89, 20]], -0.67, 89, 20)),
    D(rot([[4, 74], [16, 74], [22, 80], [10, 80]], -0.67, 12, 80)), D(rot([[4, 82], [16, 82], [22, 88], [10, 88]], -0.67, 12, 80))],
  moustache: () => {
    const half = s => { const c = x => 50 + s * x; return [D(ell(c(17), 52, 18, 10, s * 0.22)), ...stroke(path([c(30), 56], [[c(40), 60], [c(48), 54], [c(46), 46]]), 8, 4), D(circ(c(46), 45, 3.6))]; };
    return [...half(-1), ...half(1), D(ell(50, 48, 9, 7))];
  },
  tie: () => [D([[44, 4], [56, 4], [58, 16], [42, 16]]), D([[42, 18], [58, 18], [66, 70], [50, 88], [34, 70]], band([[44, 40], [58, 30]], 2), band([[42, 60], [60, 48]], 2))],
  rose: () => [...roseHead(50, 30, 1.25, 2.6), ...stroke([[50, 55], [50, 98]], 4), leaf([50, 72], [24, 60], 13, -1), leaf([50, 82], [76, 70], 13, 1)],
  roses: () => [...moveD(ART.rose(), 0, 0, 0.7), ...moveD(ART.rose(), 60, 0, 0.7), D(heartPts(50, 30, 30))],
  moonStar: () => [D(crescentPts(42, 50, 40, 58, 40, 33, 100)), D(starPts(72, 30, 16, 7.5)), D(starPts(80, 62, 12, 5.6)), ...stroke([[68, 40], [60, 46]], 6), ...stroke([[74, 66], [64, 70]], 5)],
  cloud: () => [D(circ(30, 60, 18)), D(circ(52, 50, 24)), D(circ(74, 60, 18)), D(roundRect(14, 58, 90, 78, 10))],
  football: () => {
    const pent = (cx, cy, r, a0) => Array.from({ length: 5 }, (_, i) => [cx + r * Math.cos(a0 + TAU * i / 5), cy + r * Math.sin(a0 + TAU * i / 5)]);
    const holes = [pent(50, 50, 12, -Math.PI / 2)];
    for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + TAU * i / 5 + Math.PI / 5; holes.push(pent(50 + 31 * Math.cos(a), 50 + 31 * Math.sin(a), 8.5, a)); }
    return [D(circ(50, 50, 46, 72), ...holes)];
  },
  music: () => [D(ell(26, 80, 12, 8.5, -0.4)), D(ell(70, 72, 12, 8.5, -0.4)), D(rect(34, 16, 40, 80)), D(rect(78, 8, 84, 72)), D([[34, 14], [84, 4], [84, 17], [34, 27]])],
  tooth: () => [D(toothRing())],
  house: () => [D([[50, 4], [96, 44], [88, 44], [88, 96], [12, 96], [12, 44], [4, 44]], roundRect(42, 66, 58, 96.5, 6), rect(22, 54, 34, 66), rect(66, 54, 78, 66)), D(rect(68, 12, 80, 34))],
};

// pictures offered in the shape list: each fitted into the 100 box once, when first used
const ART_LABELS = { stork: 'Stork with a baby bundle', pram: 'Baby pram', mortarboard: 'Graduation cap', capDiploma: 'Graduation cap and diploma', diploma: 'Rolled diploma', applePencil: 'Apple and pencil', cupidHeart: 'Cupid arrow through a heart', ring: 'Engagement ring', crown: 'Crown', balloons: 'Three balloons', moustache: 'Moustache', tie: 'Tie', football: 'Football', music: 'Music notes', crescentStar: 'Crescent and star', moonStar: 'Moon and stars', roses: 'Two roses with a heart', cloud: 'Cloud', stars3: 'Three stars' };
export const EV2_MOTIFS = {};
for (const [k, label] of Object.entries(ART_LABELS)) {
  let cache = null;
  EV2_MOTIFS['ev2' + k[0].toUpperCase() + k.slice(1)] = { label, group: 'events2', get d() { if (!cache) { const a = ART[k](), b = bboxOf(a); cache = fitArt(a, { x0: 50 - 50 * Math.min(1, b.w / b.h), y0: 50 - 50 * Math.min(1, b.h / b.w), x1: 50 + 50 * Math.min(1, b.w / b.h), y1: 50 + 50 * Math.min(1, b.h / b.w) }); } return cache; } };
}
export const EV2_GROUP = { events2: 'Party and occasion pictures' };

// ---------------- text ----------------
const AR_FONTS = new Set(['amiri', 'naskh', 'kufi', 'vazir', 'reemkufi', 'harmattan', 'lateef', 'scheher', 'ruqaa', 'mirza', 'jomhuria', 'cairo', 'lalezar', 'rakkas']);
const isArabic = s => /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/.test(s || '');
const THIN = { greatvibes: 1.9, sacramento: 2.1, dancing: 1.3, amatic: 1.6, playfair: 1.2, amiri: 1.3, scheher: 1.2, ruqaa: 1.2, berkshire: 1.1, cinzel: 1.1 };
const f1 = v => Math.round(v * 10) / 10;
const ringD = r => 'M' + r.map(([x, y]) => `${+x.toFixed(3)} ${+y.toFixed(3)}`).join('L') + 'Z';
const outline = (pts, kerf) => ringD(offsetPoly(pts, kerf / 2));
const holeD = (pts, kerf) => ringD(offsetPoly(pts, -kerf / 2));
function boldenDs(ds, mm) { return mm ? ds.flatMap(d => flatten(parsePath(d), 0.05).filter(r => r.length > 2).flatMap(r => stroke([...r, r[0], r[1]], mm, mm, false))) : []; }

// ---------------- the parts ----------------
export async function events2Parts(opts = {}, ctx = {}) {
  const kind = EV2_KINDS[opts.kind] ? opts.kind : 'birthday', K = EV2_KINDS[kind];
  const uses = EV2_TYPE_USES[K.type];
  const use = uses.includes(opts.use) ? opts.use : uses[0];
  const t = +opts.t || 3, kerf = opts.kerf ?? 0.1;
  const W = Math.max(K.type === 'picks' ? 30 : K.type === 'box' ? 50 : 80, Math.min(K.type === 'picks' ? 80 : K.type === 'box' ? 160 : 380, +opts.W || K.W));
  const pick = (k, d = '') => (opts[k] ?? K[k] ?? d).toString().trim();
  const line1 = pick('line1'), name = pick('name'), number = pick('number');
  const font = opts.font || 'lobster', font2 = opts.font2 || 'alfa', fontAr = opts.fontAr || 'naskh';
  const notes = [], steps = [];
  if (!ctx.text) notes.push('No text engine: the words were left out.');
  const shape = async (s, f) => {
    if (!s || !ctx.text) return null;
    const fk = isArabic(s) && !AR_FONTS.has(f) ? fontAr : f;
    try { const tx = await ctx.text(s, fk); return tx?.d?.length ? { ...tx, fk } : null; } catch (e) { notes.push('The words could not be shaped: ' + e.message); return null; }
  };
  const args = { kind, K, use, t, kerf, W, line1, name, number, font, font2, fontAr, notes, steps, shape, opts };
  const fn = { topper: topperParts, silhouette: silhouetteParts, plate: plateParts, picks: pickParts, clock: clockParts, box: boxParts, house: houseParts, countdown: countdownParts }[K.type];
  const r = await fn(args);
  return { parts: r.parts, notes, steps, sizeText: r.sizeText, title: K.label };
}

// stack rows (text or pictures) into one welded piece, W wide; returns { cut, rail: {x0,x1,y}, w, h }
async function stackRows(rows, W, a) {
  const cut = []; let y = 0, x0 = 1e9, x1 = -1e9, lastBase = null, lastBox = null, prevH = 0;
  for (const r of rows) {
    let ds, b, s, base = null, fk = null;
    if (r.art) { ds = ART[r.art](); b = bboxOf(ds); s = Math.min(W * r.wf / b.w, W * r.mh / b.h); }
    else {
      const tx = await a.shape(r.text, r.font); if (!tx) continue;
      ds = tx.d; fk = tx.fk; b = bboxOf(ds); s = Math.min(W * r.wf / b.w, W * r.mh / b.h);
    }
    const h = b.h * s, w = b.w * s, ov = prevH ? Math.min(prevH, h) * (r.ov ?? 0.12) : 0;
    const top = y - ov, xl = W / 2 - w / 2;
    const placed = moveD(ds, xl - b.x0 * s, top - b.y0 * s, s);
    cut.push(...placed);
    if (!r.art) { const bm = THIN[fk] ?? 0.9; cut.push(...boldenDs(placed, Math.max(a.boldMin || 0.6, bm * Math.min(1, W / 150)))); base = top - b.y0 * s; }
    x0 = Math.min(x0, xl); x1 = Math.max(x1, xl + w);
    lastBase = base; lastBox = { xl, w, top, bottom: top + h };
    y = top + h; prevH = h;
  }
  const by = lastBase != null ? lastBase : lastBox.bottom - 2;
  return { cut, x0, x1, h: y, lastBox, railY: by };
}

// tabs into a slotted base, or spikes, or a loop; and the base part
function addJoints(cut, foot, a, pieceTop = 0) {
  const { use, t, kerf } = a;
  const parts = [];
  const fx0 = foot.x0, fx1 = foot.x1, fy = foot.y, fw = fx1 - fx0;
  let hang = null;
  if (use === 'hang') {
    const tx = foot.cx, ty = pieceTop;
    cut.push(D(circ(tx, ty - 6, 5.4, 32), circ(tx, ty - 6, 2.6, 24)), ...stroke([[tx, ty - 6 + 4.6], [tx, ty + 3]], 3.4));
    hang = [tx, ty - 6];
  }
  const nTabs = fw >= 60 ? 2 : 1;
  const tabW = nTabs === 2 ? Math.max(10, Math.min(18, fw * 0.12)) : Math.max(8, Math.min(16, fw * 0.4));
  const tabX = nTabs === 2 ? [fx0 + fw * 0.22, fx1 - fw * 0.22] : [(fx0 + fx1) / 2];
  let spikeL = 0;
  if (use === 'stand') for (const x of tabX) cut.push(D(rect(x - tabW / 2, fy - 1.5, x + tabW / 2, fy + t)));
  if (use === 'cake') {
    spikeL = Math.max(30, Math.min(45, fw * 0.25));
    const sx = fw >= 50 ? [fx0 + fw * 0.26, fx1 - fw * 0.26] : [(fx0 + fx1) / 2];
    for (const x of sx) cut.push(D([[x - 4.5, fy - 1.5], [x + 4.5, fy - 1.5], [x + 1.6, fy + spikeL - 1.5], [x, fy + spikeL], [x - 1.6, fy + spikeL - 1.5]]));
  }
  if (use === 'stand') {
    const span = tabX[tabX.length - 1] - tabX[0] + tabW;
    const bw = Math.min(390, Math.max(fw + 24, span + 30, 70)), bh = Math.max(40, Math.min(80, bw * 0.32));
    const pts = ell(bw / 2, bh / 2, bw / 2, bh / 2, 0, 120);
    const base = { name: 'base', label: 'Oval slotted base', w: bw, h: bh, cut: [outline(pts, kerf)], eng: [], score: [] };
    const sy = bh / 2 - t / 2, shift = bw / 2 - (fx0 + fx1) / 2;
    for (const x of tabX) base.cut.push(holeD(rect(shift + x - tabW / 2 - 0.2 - kerf / 2, sy - kerf / 2, shift + x + tabW / 2 + 0.2 + kerf / 2, sy + t + kerf / 2), kerf));
    base.slots = { count: tabX.length, w: t, len: tabW + 0.4 };
    parts.push(base);
    a.steps.push(`Push the ${tabX.length > 1 ? 'two tabs' : 'tab'} into the base and glue from below.`);
    a.notes.push(`Slots are ${f1(t + kerf)} × ${f1(tabW + 0.4)} mm once cut, for ${f1(t)} mm material.`);
  } else if (use === 'cake') {
    a.steps.push('Seal the wood with a food-safe finish, or cut it from food-safe acrylic.', 'Wrap the spikes in cling film or food-safe tape, then push them into the cake.');
    a.notes.push(`Spikes are ${f1(spikeL)} mm long.`);
  } else if (use === 'hang') a.steps.push('Tie a ribbon through the loop.');
  return { parts, hang, below: use === 'cake' ? spikeL : use === 'stand' ? t : 0 };
}

// ---- cake toppers: welded words and pictures ----
const TOPPER_ROWS = {
  birthday: a => [{ art: 'balloons', wf: 0.32, mh: 0.3 }, { text: a.line1, font: a.font, wf: 1, mh: 0.3 }, { text: a.name, font: a.font, wf: 0.75, mh: 0.3, ov: 0.16 }],
  number: a => [{ text: a.line1, font: a.font, wf: 0.6, mh: 0.24 }, { text: a.number, font: a.font2, wf: 0.72, mh: 0.56, ov: 0.3 }, { text: a.name, font: a.font, wf: 0.95, mh: 0.26, ov: 0.14 }],
  anniversary: a => [{ art: 'heart', wf: 0.2, mh: 0.18 }, { text: a.line1, font: a.font, wf: 1, mh: 0.3 }, { text: a.name, font: a.font, wf: 0.6, mh: 0.24, ov: 0.16 }],
  retirement: a => [{ art: 'stars3', wf: 0.35, mh: 0.2 }, { text: a.line1, font: a.font, wf: 1, mh: 0.3 }, { text: a.name, font: a.font, wf: 0.6, mh: 0.26, ov: 0.16 }],
  sixteen: a => [{ art: 'crown', wf: 0.34, mh: 0.26 }, { text: a.line1, font: a.font, wf: 1, mh: 0.3 }, { text: a.name, font: a.font, wf: 0.6, mh: 0.26, ov: 0.16 }],
  eid: a => [{ art: 'crescentStar', wf: 0.36, mh: 0.34 }, { text: a.line1, font: a.font, wf: 1, mh: 0.42 }, { text: a.name, font: a.font, wf: 0.72, mh: 0.3, ov: 0.06 }],
  engaged: a => [{ art: 'ring', wf: 0.26, mh: 0.3 }, { text: a.line1, font: a.font, wf: 1, mh: 0.3 }, { text: a.name, font: a.font, wf: 0.7, mh: 0.24, ov: 0.16 }],
  valentine: a => [{ art: 'cupidHeart', wf: 0.62, mh: 0.5 }, { text: a.line1, font: a.font, wf: 0.8, mh: 0.28 }, { text: a.name, font: a.font, wf: 0.95, mh: 0.24, ov: 0.16 }],
  bestmom: a => [{ art: 'roses', wf: 0.62, mh: 0.42 }, { text: a.line1, font: a.font, wf: 1, mh: 0.34 }, { text: a.name, font: a.font, wf: 0.5, mh: 0.26, ov: 0.18 }],
  bestdad: a => [{ art: 'moustache', wf: 0.5, mh: 0.22 }, { text: a.line1, font: a.font, wf: 1, mh: 0.34 }, { text: a.name, font: a.font, wf: 0.5, mh: 0.26, ov: 0.18 }],
  stork: a => [{ art: 'stork', wf: 0.72, mh: 0.66 }, { text: a.line1, font: a.font, wf: 0.8, mh: 0.26, ov: 0.1 }, { text: a.name, font: a.font, wf: 0.7, mh: 0.3, ov: 0.16 }],
  welcomebaby: a => [{ art: 'moonStar', wf: 0.34, mh: 0.32 }, { text: a.line1, font: a.font, wf: 1, mh: 0.3 }, { text: a.name, font: a.font, wf: 0.6, mh: 0.28, ov: 0.16 }],
  graddiploma: a => [{ art: 'capDiploma', wf: 0.5, mh: 0.42 }, { text: a.line1, font: a.font, wf: 1, mh: 0.3 }, { text: a.number, font: a.font2, wf: 0.5, mh: 0.24, ov: 0.12 }],
};
async function topperParts(a) {
  const rows = TOPPER_ROWS[a.kind](a);
  const S = await stackRows(rows, a.W, a);
  const cut = S.cut;
  // a rail along the baseline of the last line ties the letters together and carries the spikes or tabs
  const lb = S.lastBox, rx0 = lb.xl + lb.w * 0.06, rx1 = lb.xl + lb.w * 0.94, ry = S.railY;
  const railH = Math.max(3, a.W * 0.022);
  cut.push(D(roundRect(rx0, ry - railH * 0.45, rx1, ry + railH * 0.55, railH / 2)));
  const foot = { x0: rx0, x1: rx1, y: ry + railH * 0.55, cx: a.W / 2 };
  const top = bboxOf(cut).y0;
  const j = addJoints(cut, foot, a, top);
  const bridges = weldBridges(cut, Math.max(2.4, a.W * 0.018));
  cut.push(...bridges);
  if (bridges.length) a.notes.push(`${bridges.length / 3} small bridge${bridges.length > 3 ? 's join' : ' joins'} loose bits of the letters, so it stays in one piece.`);
  const b = bboxOf(cut);
  a.steps.unshift('Sand the burn marks off the edges.');
  const main = { name: a.use === 'cake' ? 'topper' : 'sign', label: a.K.label, w: b.x1, h: b.y1, cut: [], cutUnion: cut, eng: [], score: [], res: 12, main: true, ...(j.hang ? { hang: j.hang } : {}) };
  return { parts: [main, ...j.parts], sizeText: `${f1(b.w)} × ${f1(b.h)} mm ${EV2_USES[a.use].toLowerCase()}` };
}

// ---- silhouette centerpieces with the name engraved ----
async function silhouetteParts(a) {
  const W = a.W, eng = [];
  let art, engRects, foot;
  if (a.kind === 'pram') {
    art = [...ART.pram(true), D(rect(12, 100.5, 80, 105))];
    engRects = [{ s: a.name, x0: 20, y0: 56, x1: 70, y1: 72, f: a.font }, { s: a.line1, x0: 20, y0: 32, x1: 42, y1: 44, f: a.font }];
    foot = { x0: 12, x1: 80, y: 105 };
  } else {
    art = [...ART.mortarboard(), D(rect(42, 54, 58, 80)), D(roundRect(16, 78, 84, 86, 3))];
    engRects = [{ s: a.name, x0: 30, y0: 18, x1: 70, y1: 30, f: a.font }, { s: [a.line1, a.number].filter(Boolean).join(' '), x0: 29, y0: 34, x1: 71, y1: 47, f: a.font2 }];
    foot = { x0: 16, x1: 84, y: 86 };
  }
  const b = bboxOf(art), k = W / b.w;
  const T = ds => moveD(ds, -b.x0 * k, -b.y0 * k, k), X = x => (x - b.x0) * k, Y = y => (y - b.y0) * k;
  const cut = T(art);
  for (const r of engRects) { const tx = await a.shape(r.s, r.f); if (tx) eng.push(...fitArt(tx.d, { x0: X(r.x0), y0: Y(r.y0), x1: X(r.x1), y1: Y(r.y1) })); }
  const j = addJoints(cut, { x0: X(foot.x0), x1: X(foot.x1), y: Y(foot.y), cx: W / 2 }, a, 0);
  cut.push(...weldBridges(cut, 2.6));
  const bb = bboxOf(cut);
  a.steps.unshift('Sand the burn marks off the edges.');
  const main = { name: 'centerpiece', label: a.K.label, w: bb.x1, h: bb.y1, cut: [], cutUnion: cut, eng, score: [], res: 10, main: true };
  return { parts: [main, ...j.parts], sizeText: `${f1(bb.w)} × ${f1(bb.h)} mm centerpiece` };
}

// ---- engraved signs on a rounded plate ----
async function plateParts(a) {
  const W = a.W, H = a.kind === 'doorsign' ? W * 0.36 : W * 0.62, eng = [];
  const r = Math.min(14, H * 0.12), m = Math.max(5, W * 0.035);
  const plate = roundRect(0, 0, W, H, r);
  const bw = Math.max(1, W * 0.006);
  eng.push(D(roundRect(m, m, W - m, H - m, r * 0.6), roundRect(m + bw, m + bw, W - m - bw, H - m - bw, Math.max(0.5, r * 0.6 - bw))));
  const ix0 = m * 2, iy0 = m * 2, ix1 = W - m * 2, iy1 = H - m * 2, iw = ix1 - ix0, ih = iy1 - iy0;
  const put = async (s, f, x0, y0, x1, y1) => { const tx = await a.shape(s, f); if (tx) eng.push(...fitArt(tx.d, { x0, y0, x1, y1 })); };
  const pic = (k, x0, y0, x1, y1) => eng.push(...fitArt(ART[k](), { x0, y0, x1, y1 }));
  if (a.kind === 'babysign') {
    pic('heart', ix0, iy0 + ih * 0.12, ix0 + iw * 0.12, iy0 + ih * 0.32); pic('heart', ix1 - iw * 0.12, iy0 + ih * 0.12, ix1, iy0 + ih * 0.32);
    await put(a.line1, a.font, ix0 + iw * 0.14, iy0, ix1 - iw * 0.14, iy0 + ih * 0.5);
    await put(a.name, a.font, ix0 + iw * 0.15, iy0 + ih * 0.56, ix1 - iw * 0.15, iy1);
  } else if (a.kind === 'classof') {
    pic('mortarboard', ix0 + iw * 0.38, iy0, ix1 - iw * 0.38, iy0 + ih * 0.26);
    await put(a.line1, a.font, ix0 + iw * 0.2, iy0 + ih * 0.28, ix1 - iw * 0.2, iy0 + ih * 0.48);
    await put(a.number, a.font2, ix0 + iw * 0.15, iy0 + ih * 0.5, ix1 - iw * 0.15, iy0 + ih * 0.8);
    await put(a.name, a.font, ix0 + iw * 0.25, iy0 + ih * 0.83, ix1 - iw * 0.25, iy1);
  } else if (a.kind === 'newyear') {
    pic('stars3', ix0 + iw * 0.35, iy0, ix1 - iw * 0.35, iy0 + ih * 0.2);
    await put(a.line1, a.font, ix0, iy0 + ih * 0.22, ix1, iy0 + ih * 0.55);
    await put(a.number, a.font2, ix0 + iw * 0.22, iy0 + ih * 0.6, ix1 - iw * 0.22, iy1);
  } else if (a.kind === 'teacher') {
    pic('applePencil', ix0, iy0 + ih * 0.1, ix0 + iw * 0.3, iy1 - ih * 0.1);
    await put(a.line1, a.font, ix0 + iw * 0.34, iy0 + ih * 0.08, ix1, iy0 + ih * 0.5);
    await put(a.name, a.font, ix0 + iw * 0.38, iy0 + ih * 0.56, ix1 - iw * 0.04, iy1 - ih * 0.06);
  } else { // doorsign
    pic('tooth', ix0, iy0, ix0 + ih, iy1);
    await put(a.line1, a.font2 === 'alfa' ? 'cinzel' : a.font2, ix0 + ih * 1.2, iy0 + ih * 0.05, ix1, iy0 + ih * 0.42);
    await put(a.name, a.font, ix0 + ih * 1.2, iy0 + ih * 0.52, ix1, iy1);
  }
  const parts = [];
  if (a.use === 'stand') {
    const cut = [D(plate)];
    const j = addJoints(cut, { x0: r, x1: W - r, y: H, cx: W / 2 }, a, 0);
    parts.push({ name: 'sign', label: a.K.label, w: W, h: H + a.t, cut: [], cutUnion: cut, eng, score: [], res: 10, main: true }, ...j.parts);
  } else {
    const holes = a.use === 'wall' ? [circ(m * 1.6, H / 2, 2.1, 24), circ(W - m * 1.6, H / 2, 2.1, 24)].map(h => holeD(h, a.kerf)) : [];
    if (a.use === 'wall') { a.notes.push('Two 4.2 mm screw holes, one at each end.'); a.steps.push('Screw it to the wall or door through the two holes, or use double-sided tape.'); }
    parts.push({ name: 'sign', label: a.K.label, w: W, h: H, cut: [outline(plate, a.kerf), ...holes], eng, score: [], res: 10, main: true });
  }
  a.steps.unshift('Engrave first, then cut the outline.');
  return { parts, sizeText: `${f1(W)} × ${f1(H)} mm sign` };
}

// ---- cupcake picks ----
async function pickParts(a) {
  const theme = EV2_THEMES[a.opts.theme] ? a.opts.theme : 'hearts';
  const list = (a.opts.list || '').split(/\n|,/).map(s => s.trim()).filter(Boolean);
  const n = Math.max(1, Math.min(24, list.length && ['names', 'initials'].includes(theme) ? list.length : (+a.opts.count || 12)));
  const pw = a.W, stickL = Math.max(32, Math.min(45, pw * 0.9)), parts = [];
  const artFor = i => ({ hearts: 'heart', stars: 'star', balloons: 'balloon', football: 'football', music: 'music', tooth: 'tooth', crescent: 'crescentStar', crown: 'crown' })[theme];
  for (let i = 0; i < n; i++) {
    let cut = [], foot;
    if (theme === 'names' || theme === 'initials') {
      const word = list.length ? list[i % list.length] : ['Saleem', 'Mom', 'Dad', 'Friend'][i % 4];
      const s = theme === 'initials' ? (isArabic(word) ? word.split(/\s+/)[0][0] : word.split(/\s+/).map(w => w[0]).join('').toUpperCase()) : word;
      const ww = theme === 'initials' ? pw : Math.min(pw * 1.9, pw * Math.max(1, [...s].length / 5));
      const S = await stackRows([{ art: 'heart', wf: 0.28 * pw / ww, mh: 0.28 * pw / ww }, { text: s, font: a.font, wf: 1, mh: theme === 'initials' ? 0.7 : 0.5 * pw / ww, ov: 0.2 }], ww, { ...a, boldMin: 1.1 });
      cut = S.cut;
      const lb = S.lastBox, ry = S.railY;
      cut.push(D(roundRect(lb.xl + lb.w * 0.08, ry - 1.4, lb.xl + lb.w * 0.92, ry + 1.8, 1.6)));
      foot = { y: ry + 1.8, cx: ww / 2 };
    } else {
      const art = ART[artFor(i)](), b = bboxOf(art), k = Math.min(pw / b.w, pw / b.h);
      cut = moveD(art, pw / 2 - (b.x0 + b.w / 2) * k, -b.y0 * k, k);
      foot = { y: b.h * k, cx: pw / 2, top: b.h * k * 0.5 };
    }
    const x = foot.cx, y = foot.y, y0 = foot.top ?? y - 4;
    cut.push(D([[x - 2.4, y0], [x + 2.4, y0], [x + 2.1, y], [x + 1.4, y + stickL - 2], [x, y + stickL], [x - 1.4, y + stickL - 2], [x - 2.1, y]]));
    cut.push(...weldBridges(cut, 2.2));
    const bb = bboxOf(cut);
    parts.push({ name: 'pick-' + (i + 1), label: 'Cupcake pick', w: bb.x1, h: bb.y1, cut: [], cutUnion: cut, eng: [], score: [], res: 16, ...(i === 0 ? { main: true } : {}) });
  }
  a.steps.push('Sand the edges, and seal the picks with a food-safe finish (or cut them from food-safe acrylic).', 'Push one pick into each cupcake.');
  a.notes.push(`${n} picks, each about ${f1(pw)} mm wide with a ${f1(stickL)} mm stick.`);
  return { parts, sizeText: `${n} cupcake picks, ${f1(pw)} mm` };
}

// ---- tooth wall clock ----
async function clockParts(a) {
  const ring = toothRing(), b = bboxOf([ringD(ring)]), k = a.W / b.w;
  const pts = ring.map(([x, y]) => [(x - b.x0) * k, (y - b.y0) * k]);
  const cx = (50 - b.x0) * k, cy = (33 - b.y0) * k, R = 19 * k, eng = [];
  for (let i = 0; i < 12; i++) {
    const ang = -Math.PI / 2 + TAU * i / 12, big = i % 3 === 0, l = big ? R * 0.2 : R * 0.1, w = big ? Math.max(2.2, R * 0.05) : Math.max(1.4, R * 0.028);
    eng.push(...stroke([[cx + (R - l) * Math.cos(ang), cy + (R - l) * Math.sin(ang)], [cx + R * Math.cos(ang), cy + R * Math.sin(ang)]], w));
  }
  for (const [i, s] of [[0, '12'], [3, '3'], [6, '6'], [9, '9']]) {
    const nx = await a.shape(s, a.font2), ang = -Math.PI / 2 + TAU * i / 12, rr = R * 0.56, h = R * 0.15;
    if (nx) eng.push(...fitArt(nx.d, { x0: cx + rr * Math.cos(ang) - h, y0: cy + rr * Math.sin(ang) - h / 2, x1: cx + rr * Math.cos(ang) + h, y1: cy + rr * Math.sin(ang) + h / 2 }));
  }
  const tx = await a.shape(a.line1, a.font);
  if (tx) eng.push(...fitArt(tx.d, { x0: cx - 16 * k, y0: (55 - b.y0) * k, x1: cx + 16 * k, y1: (62 - b.y0) * k }));
  const hole = holeD(circ(cx, cy, 4.25, 48), a.kerf);
  a.notes.push('The centre hole is 8.5 mm, for a standard quartz clock movement (shaft about 7.5 to 8 mm). Hang it on the movement\'s own hanger.');
  a.steps.push('Engrave, then cut.', 'Push the clock movement shaft through the centre hole from the back, tighten the nut, then press on the hands.');
  const H = Math.max(...pts.map(p => p[1]));
  return { parts: [{ name: 'clock', label: 'Tooth clock face', w: a.W, h: H, cut: [outline(pts, a.kerf), hole], eng, score: [], res: 10, main: true }], sizeText: `${f1(a.W)} × ${f1(H)} mm tooth clock` };
}

// ---- tooth fairy box ----
async function boxParts(a) {
  const X = a.W, Y = a.W, Z = Math.round(a.W * 0.6), t = a.t, kerf = a.kerf;
  const fb = fingerBox({ X, Y, Z, t, kerf, bottom: true, top: false });
  const parts = [];
  const engFront = [];
  const tx = await a.shape(a.line1, a.font), nx = await a.shape(a.name, a.font);
  if (tx) engFront.push(...fitArt(tx.d, { x0: X * 0.14, y0: Z * 0.18, x1: X * 0.86, y1: Z * 0.5 }));
  if (nx) engFront.push(...fitArt(nx.d, { x0: X * 0.2, y0: Z * 0.56, x1: X * 0.8, y1: Z * 0.84 }));
  // lid: plate a little bigger than the box, with a tooth-shaped window, and a frame glued under it to keep it in place
  const lw = X + 1, lh = Y + 1;
  const ring = toothRing(), rb = bboxOf([ringD(ring)]), k = Math.min(lw, lh) * 0.42 / rb.w;
  const tooth = ring.map(([x, y]) => [lw / 2 + (x - 50) * k, lh / 2 + (y - 52) * k]);
  const lidEng = [];
  for (let i = 0; i < 4; i++) { const ang = TAU * i / 4 + Math.PI / 4; lidEng.push(D(starPts(lw / 2 + lw * 0.36 * Math.cos(ang), lh / 2 + lh * 0.36 * Math.sin(ang), lw * 0.05, lw * 0.022))); }
  parts.push({ name: 'lid', label: 'Lid with a tooth window', w: lw, h: lh, cut: [outline(roundRect(0, 0, lw, lh, 4), kerf), holeD(tooth, kerf)], eng: lidEng, score: [], main: true });
  const iw = X - 2 * t - 0.6, ih = Y - 2 * t - 0.6, fr = Math.max(4, Math.min(8, X * 0.1));
  parts.push({ name: 'lid-frame', label: 'Frame under the lid', w: iw, h: ih, cut: [outline(rect(0, 0, iw, ih), kerf), holeD(rect(fr, fr, iw - fr, ih - fr), kerf)], eng: [], score: [] });
  for (const [k2, p] of Object.entries(fb)) if (p) parts.push({ name: k2, label: k2[0].toUpperCase() + k2.slice(1), w: p.w, h: p.h, cut: [p.d], eng: k2 === 'front' ? engFront : [], score: [] });
  a.steps.push('Glue the four walls and the bottom together by their finger joints.', 'Glue the frame centred under the lid, so the lid sits in the box and does not slide.', 'Put the tooth in the box: it shows through the tooth window.');
  a.notes.push(`Box ${f1(X)} × ${f1(Y)} × ${f1(Z)} mm outside, finger joints for ${f1(t)} mm wood.`);
  return { parts, sizeText: `${f1(X)} × ${f1(Y)} × ${f1(Z)} mm tooth fairy box` };
}

// ---- house key holder ----
async function houseParts(a) {
  const W = a.W, H = W * 0.92, n = Math.max(2, Math.min(8, Math.round(+a.number || 4)));
  const pts = [[W / 2, 0], [W, H * 0.4], [W * 0.92, H * 0.4], [W * 0.92, H], [W * 0.08, H], [W * 0.08, H * 0.4], [0, H * 0.4]];
  const eng = [];
  const put = async (s, f, x0, y0, x1, y1) => { const tx = await a.shape(s, f); if (tx) eng.push(...fitArt(tx.d, { x0, y0, x1, y1 })); };
  eng.push(...fitArt(ART.heart(), { x0: W * 0.44, y0: H * 0.16, x1: W * 0.56, y1: H * 0.28 }));
  await put(a.line1, a.font, W * 0.2, H * 0.31, W * 0.8, H * 0.43);
  await put(a.name, a.font, W * 0.14, H * 0.47, W * 0.86, H * 0.66);
  const holes = [];
  for (let i = 0; i < n; i++) { const x = W * 0.16 + (W * 0.68) * (n === 1 ? 0.5 : i / (n - 1)); holes.push(holeD(circ(x, H * 0.84, 1.6, 20), a.kerf)); eng.push(D(circ(x, H * 0.84, 4.2, 28), circ(x, H * 0.84, 2.6, 24))); }
  holes.push(holeD(circ(W * 0.15, H * 0.72, 2.1, 24), a.kerf), holeD(circ(W * 0.85, H * 0.72, 2.1, 24), a.kerf));
  a.notes.push(`${n} small 3.2 mm pilot holes for screw-in hooks, and two 4.2 mm holes to fix it to the wall.`);
  a.steps.push('Engrave, then cut.', 'Screw the hooks into the small holes, then fix the board to the wall through the two big holes.');
  return { parts: [{ name: 'key-holder', label: 'House key holder', w: W, h: H, cut: [outline(pts, a.kerf), ...holes], eng, score: [], res: 10, main: true }], sizeText: `${f1(W)} × ${f1(H)} mm key holder with ${n} hooks` };
}

// ---- Ramadan countdown board: a crescent with numbered slots and a star peg ----
async function countdownParts(a) {
  const W = a.W, t = a.t, kerf = a.kerf, n = Math.max(7, Math.min(31, Math.round(+a.number || 30)));
  const k = W / 96, C = [48 * k, 50 * k], R = 48 * k, I = [70 * k, 38 * k], r = 36 * k;
  const pts = crescentPts(C[0], C[1], R, I[0], I[1], r, 180);
  // the crescent's material along each ray from the big circle's centre: from s0 to R
  const thick = ang => { const u = [Math.cos(ang), Math.sin(ang)], dx = C[0] - I[0], dy = C[1] - I[1], bq = 2 * (u[0] * dx + u[1] * dy), cq = dx * dx + dy * dy - r * r, disc = bq * bq - 4 * cq; const s2 = disc < 0 ? 0 : Math.max(0, (-bq + Math.sqrt(disc)) / 2); return { s0: s2, th: R - s2 }; };
  const angs = []; for (let i = 0; i <= 900; i++) { const g = 0.1 + (TAU - 0.2) * i / 900; if (thick(g).th > 15 * k) angs.push(g); }
  const g0 = angs[0], g1 = angs[angs.length - 1];
  // leave a gap at the bottom for the greeting
  const gapA = Math.PI / 2 - 0.42, gapB = Math.PI / 2 + 0.42, span = (g1 - g0) - (gapB - gapA);
  const angAt = u => { const g = g1 - span * u; return g < gapB ? g - (gapB - gapA) : g; };
  const cut = [outline(pts, kerf)], eng = [], slotL = 6;
  for (let i = 0; i < n; i++) {
    const g = angAt((i + 0.5) / n), { s0, th } = thick(g), u = [Math.cos(g), Math.sin(g)], v = [-u[1], u[0]];
    const s = R - Math.min(9, th * 0.22), P = [C[0] + u[0] * s, C[1] + u[1] * s];
    const hw = (t + kerf) / 2, hl = (slotL + kerf) / 2, sl = [[-hw, -hl], [hw, -hl], [hw, hl], [-hw, hl]].map(([x, y]) => [P[0] + v[0] * x + u[0] * y, P[1] + v[1] * x + u[1] * y]);
    cut.push(holeD(sl, kerf));
    const tx = await a.shape(String(i + 1), 'poppins');
    if (tx) {
      const sn = s - slotL / 2 - 7, gap = sn * span / n, h = Math.min(th * 0.22, gap * 0.5, 9);
      const Q = [C[0] + u[0] * sn, C[1] + u[1] * sn];
      eng.push(...fitArt(tx.d, { x0: Q[0] - h * 0.8, y0: Q[1] - h / 2, x1: Q[0] + h * 0.8, y1: Q[1] + h / 2 }));
    }
  }
  const gt = await a.shape(a.line1, a.font);
  if (gt) { const { s0, th } = thick(Math.PI / 2); const y0 = C[1] + s0 + th * 0.12, y1 = C[1] + s0 + th * 0.62, hw = (y1 - y0) * 2.6; eng.push(...fitArt(gt.d, { x0: C[0] - hw / 2, y0, x1: C[0] + hw / 2, y1 })); }
  for (const g of [g0 + 0.05, g1 - 0.05]) { const { th } = thick(g), s = R - th * 0.55; cut.push(holeD(circ(C[0] + Math.cos(g) * s, C[1] + Math.sin(g) * s, 2.1, 24), kerf)); }
  const bb = bboxOf(cut);
  // the peg: a star with a tab that slides into a slot
  const pr = Math.max(9, W * 0.045), pw = pr * 2, ph = pr * 2 + slotL + 1;
  const peg = [D(starPts(pr, pr, pr, pr * 0.46)), D(rect(pr - slotL / 2 + 0.2, pr * 1.6, pr + slotL / 2 - 0.2, pr * 2 + slotL))];
  a.notes.push(`${n} numbered slots, ${f1(t + kerf)} × ${f1(slotL)} mm once cut. Move the star peg one slot each day.`, 'Two 4.2 mm holes near the tips hang it on the wall.');
  a.steps.push('Engrave, then cut.', 'Hang the crescent on two small nails, and push the star peg into the slot for today.');
  return {
    parts: [
      { name: 'countdown', label: 'Crescent countdown board', w: bb.x1, h: bb.y1, cut, eng, score: [], res: 10, main: true, slots: { count: n, w: t, len: slotL } },
      { name: 'peg', label: 'Star peg', w: pw, h: ph, cut: [], cutUnion: peg, eng: [], score: [], res: 16 },
    ], sizeText: `${f1(bb.w)} × ${f1(bb.h)} mm countdown board, ${n} days`,
  };
}
