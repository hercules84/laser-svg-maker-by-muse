// Bed tools for Laser SVG Maker: copies on the bed (an array of the same design), and splitting a
// design that is bigger than the bed into pieces that join with butterfly keys or glued plates.
// Ideas from LightBurn's Array and Atomstack Studio's array; the split from the open idea of
// mylasertools/laser-split (MIT). All code here is our own. (c) Doctor Saleem Andraws.
import { pathToRings } from './svgimport.js';
import { moveD } from './geom.js';
import { numberRings } from './laserjob.js';

const f3 = v => +(+v).toFixed(3);
const fmt1 = v => Math.round(v * 10) / 10;

// ---------- the SVG wrapper, same header as the app's own files ----------
function headOf(svg) {
  const i = svg.indexOf('<svg'); const j = svg.indexOf('>', i);
  return i < 0 || j < 0 ? null : { pre: svg.slice(0, i), open: svg.slice(i, j + 1), body: svg.slice(j + 1, svg.lastIndexOf('</svg>')) };
}
function resize(open, W, H) {
  return open.replace(/\bwidth="[^"]*"/, `width="${fmt1(W)}mm"`).replace(/\bheight="[^"]*"/, `height="${fmt1(H)}mm"`).replace(/\bviewBox="[^"]*"/, `viewBox="0 0 ${fmt1(W)} ${fmt1(H)}"`);
}
const META = '\n<title>Laser SVG Maker design</title>\n<desc>Made with Laser SVG Maker. Copyright (c) Doctor Saleem Andraws.</desc>\n<!-- Laser file: units mm. Red 0.1 mm stroke = cut, black fill = engrave, blue stroke = score. Made with Laser SVG Maker, (c) Doctor Saleem Andraws. -->\n';
const stripMeta = body => body.replace(/<title>[\s\S]*?<\/title>/g, '').replace(/<desc>[\s\S]*?<\/desc>/g, '').replace(/<!--[\s\S]*?-->/g, '').trim();
function svgOf(W, H, { eng = '', score = '', cut = '' }, rule = 'evenodd') {
  let s = '';
  if (eng) s += `<g id="engrave" fill="#000000" stroke="none" fill-rule="${rule}"><path d="${eng}"/></g>`;
  if (score) s += `<g id="score" fill="none" stroke="#0000ff" stroke-width="0.1"><path d="${score}"/></g>`;
  if (cut) s += `<g id="cut" fill="none" stroke="#ff0000" stroke-width="0.1"><path d="${cut}"/></g>`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${fmt1(W)}mm" height="${fmt1(H)}mm" viewBox="0 0 ${fmt1(W)} ${fmt1(H)}">${META}${s}\n</svg>\n`;
}
function sideBySide(sheets, gap = 5) {
  let x = 0, H = 0; const parts = [];
  for (const s of sheets) {
    const h = headOf(s.svg); if (!h) continue;
    parts.push(`<g transform="translate(${f3(x)} 0)">${stripMeta(h.body)}</g>`);
    x += s.preview.Wmm + gap; H = Math.max(H, s.preview.Hmm);
  }
  const W = Math.max(1, x - gap);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${fmt1(W)}mm" height="${fmt1(H)}mm" viewBox="0 0 ${fmt1(W)} ${fmt1(H)}">${META}${parts.join('\n')}\n</svg>\n`;
}

// ---------------- copies on the bed ----------------
// The box round what will actually burn on a sheet (project sheets are often the size of the bed).
export function contentBox(pv) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const k of ['eng', 'score', 'cut']) {
    if (!pv[k]) continue;
    for (const r of pathToRings(pv[k], 0.5)) for (const [x, y] of r.pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (!(x1 > x0 && y1 > y0)) return { x0: 0, y0: 0, x1: pv.Wmm, y1: pv.Hmm, w: pv.Wmm, h: pv.Hmm };
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}
// How many copies of a design fit on the bed, with a gap between them. pv: a sheet's preview.
export function fitCount(pv, bedW, bedH, gap = 3) {
  const b = contentBox(pv), mx = Math.min(b.x0, 2), my = Math.min(b.y0, 2);
  return { cols: Math.max(1, Math.floor((bedW - 2 * mx + gap) / (b.w + gap))), rows: Math.max(1, Math.floor((bedH - 2 * my + gap) / (b.h + gap))) };
}

// res: the app's result. Returns a new result with every sheet repeated rows x cols times.
export function copiesResult(res, { rows = 1, cols = 1, gap = 3, bedW = 400, bedH = 400 } = {}) {
  rows = Math.max(1, Math.min(30, Math.round(rows) || 1)); cols = Math.max(1, Math.min(30, Math.round(cols) || 1));
  if (rows * cols === 1 || !res?.sheets?.length) return res;
  if (res.photo) return { ...res, warnings: [...res.warnings, 'Copies on the bed do not work for photo engraving yet. Make one, then repeat the job.'] };
  gap = Math.max(0, +gap || 0);
  const warnings = [...res.warnings];
  const sheets = res.sheets.map(s => {
    const pv = s.preview, W = pv.Wmm, H = pv.Hmm, b = contentBox(pv);
    const offs = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) offs.push([c * (b.w + gap), r * (b.h + gap)]);
    const rep = d => d ? offs.map(([dx, dy]) => dx || dy ? moveD([d], dx, dy)[0] : d).join('') : d;
    // keep the margin before the design, and the same margin after the last copy (an empty rest of a bed-size sheet goes)
    const W2 = b.x0 + cols * b.w + (cols - 1) * gap + Math.max(0, Math.min(W - b.x1, b.x0)), H2 = b.y0 + rows * b.h + (rows - 1) * gap + Math.max(0, Math.min(H - b.y1, b.y0));
    const preview = { ...pv, Wmm: W2, Hmm: H2 };
    for (const k of ['eng', 'score', 'cut', 'thin', 'piece', 'puzzle']) if (pv[k]) preview[k] = rep(pv[k]);
    const h = headOf(s.svg);
    let svg = s.svg;
    if (h) {
      const body = stripMeta(h.body);
      const groups = offs.map(([dx, dy], i) => `<g transform="translate(${f3(dx)} ${f3(dy)})">${i ? body.replace(/\sid="[^"]*"/g, '') : body}</g>`);
      svg = `${h.pre}${resize(h.open, W2, H2)}${META}${groups.join('\n')}\n</svg>\n`;
    }
    return { ...s, svg, preview, parts: s.parts ? [...s.parts.map(p => `${p} (x${rows * cols})`)] : s.parts };
  });
  const big = sheets.find(s => s.preview.Wmm > bedW + 0.01 || s.preview.Hmm > bedH + 0.01);
  if (big) warnings.push(`${rows * cols} copies take ${fmt1(big.preview.Wmm)} × ${fmt1(big.preview.Hmm)} mm, more than your ${bedW} × ${bedH} mm bed. Use fewer copies, a smaller gap, or "Fill the bed".`);
  const notes = [...(res.notes || []), `${rows * cols} copies on the bed (${cols} across, ${rows} down, ${fmt1(gap)} mm apart).`];
  const out = { ...res, sheets, warnings, notes, copies: rows * cols };
  if (res.combined) out.combined = sideBySide(sheets);
  if (res.stats) out.stats = { ...res.stats };
  return out;
}

// ---------------- splitting into bed-size pieces ----------------
const ringD = r => {
  if (r.pts.length < 2) return '';
  return 'M' + r.pts.map(p => `${f3(p[0])} ${f3(p[1])}`).join('L') + (r.closed ? 'Z' : '');
};
// clip a closed ring to a rectangle (Sutherland-Hodgman); keeps the ring's direction, so even-odd and
// non-zero filling stay right piece by piece.
function clipRing(pts, x0, y0, x1, y1) {
  let poly = pts.slice();
  if (poly.length > 1) { const a = poly[0], b = poly[poly.length - 1]; if (a[0] === b[0] && a[1] === b[1]) poly.pop(); }
  const edges = [
    [p => p[0] >= x0, (a, b) => { const t = (x0 - a[0]) / (b[0] - a[0]); return [x0, a[1] + t * (b[1] - a[1])]; }],
    [p => p[0] <= x1, (a, b) => { const t = (x1 - a[0]) / (b[0] - a[0]); return [x1, a[1] + t * (b[1] - a[1])]; }],
    [p => p[1] >= y0, (a, b) => { const t = (y0 - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), y0]; }],
    [p => p[1] <= y1, (a, b) => { const t = (y1 - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), y1]; }],
  ];
  for (const [inside, cross] of edges) {
    if (!poly.length) break;
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const cur = poly[i], prev = poly[(i + poly.length - 1) % poly.length];
      const ci = inside(cur), pi = inside(prev);
      if (ci) { if (!pi) out.push(cross(prev, cur)); out.push(cur); } else if (pi) out.push(cross(prev, cur));
    }
    poly = out;
  }
  return poly.length >= 3 ? poly : null;
}
// clip a line (open or closed) to a rectangle (Liang-Barsky), as open pieces
function clipLine(r, x0, y0, x1, y1) {
  const pts = r.pts.slice(); if (r.closed && pts.length > 2) { const a = pts[0], b = pts[pts.length - 1]; if (a[0] !== b[0] || a[1] !== b[1]) pts.push(a); }
  const inside = p => p[0] >= x0 - 1e-9 && p[0] <= x1 + 1e-9 && p[1] >= y0 - 1e-9 && p[1] <= y1 + 1e-9;
  if (pts.every(inside)) return [{ pts, closed: r.closed }];
  const out = []; let cur = null;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dy = b[1] - a[1];
    let t0 = 0, t1 = 1, ok = true;
    for (const [p, q] of [[-dx, a[0] - x0], [dx, x1 - a[0]], [-dy, a[1] - y0], [dy, y1 - a[1]]]) {
      if (Math.abs(p) < 1e-12) { if (q < 0) { ok = false; break; } continue; }
      const t = q / p;
      if (p < 0) { if (t > t1) { ok = false; break; } if (t > t0) t0 = t; } else { if (t < t0) { ok = false; break; } if (t < t1) t1 = t; }
    }
    if (!ok || t1 - t0 < 1e-9) { if (cur) { out.push(cur); cur = null; } continue; }
    const A = [a[0] + t0 * dx, a[1] + t0 * dy], B = [a[0] + t1 * dx, a[1] + t1 * dy];
    if (cur && t0 < 1e-9) cur.pts.push(B);
    else { if (cur) out.push(cur); cur = { pts: [A, B], closed: false }; }
    if (t1 < 1 - 1e-9) { out.push(cur); cur = null; }
  }
  if (cur) out.push(cur);
  return out.filter(p => p.pts.length > 1);
}
// where a straight joint line crosses the material: intervals along it that lie inside the pieces
function insideIntervals(rings, vertical, at, lo, hi) {
  if (!rings.length) return [[lo, hi]];
  const xs = [];
  for (const r of rings) {
    const p = r.pts, n = p.length;
    for (let i = 0; i < n; i++) {
      const a = p[i], b = p[(i + 1) % n];
      const [ua, va, ub, vb] = vertical ? [a[0], a[1], b[0], b[1]] : [a[1], a[0], b[1], b[0]];
      if ((ua <= at) !== (ub <= at)) xs.push(va + (at - ua) / (ub - ua) * (vb - va));
    }
  }
  xs.sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i + 1 < xs.length; i += 2) { const a = Math.max(lo, xs[i]), b = Math.min(hi, xs[i + 1]); if (b - a > 0.5) out.push([a, b]); }
  return out;
}
function pointIn(pt, rings) {
  let inside = false;
  for (const r of rings) {
    const p = r.pts;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      if ((p[i][1] > pt[1]) !== (p[j][1] > pt[1]) && pt[0] < (p[j][0] - p[i][0]) * (pt[1] - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) inside = !inside;
    }
  }
  return inside;
}
// a butterfly key centred on a joint. along: the joint's direction ('v' joint runs up and down).
function bowtie(vertical, at, c, { a = 12, neck = 8, wide = 18 } = {}) {
  const P = (u, v) => vertical ? [u, v] : [v, u];
  return [P(at - a, c - wide / 2), P(at, c - neck / 2), P(at + a, c - wide / 2), P(at + a, c + wide / 2), P(at, c + neck / 2), P(at - a, c + wide / 2)];
}
// a jigsaw knob on the joint line `at`, centred at c along it, sticking into the next piece (dir 1) or the one before (-1):
// a 7.2 mm neck and an 11.2 mm round head that reaches 14.6 mm past the joint, so the pieces lock together flat
function knob(vertical, at, c, dir = 1, neck = 3.6, r = 5.6, far = 9) {
  const P = (u, v) => vertical ? [u, v] : [v, u], th = Math.asin(neck / r), n = 30, pts = [P(at, c - neck)];
  for (let i = 0; i <= n; i++) { const a = -Math.PI + th + (2 * Math.PI - 2 * th) * i / n; pts.push(P(at + dir * (far + r * Math.cos(a)), c + r * Math.sin(a))); }
  pts.push(P(at, c + neck));
  return pts;
}
const KNOB = 15; // room a knob needs past the joint (mm)
const keySpots = (a, b, every = 90, margin = 16) => {
  const L = b - a; if (L < 2 * margin + 10) return [];
  const n = Math.max(1, Math.floor((L - 2 * margin) / every) + 1);
  return Array.from({ length: n }, (_, i) => a + margin + (L - 2 * margin) * (n === 1 ? 0.5 : i / (n - 1)));
};

// Split each sheet that is bigger than maxW x maxH into pieces.
// joint: 'keys' (butterfly keys cut across the joints, made on an extra sheet) or 'plates' (straight
// joints, with plates to glue on the back, on an extra sheet). numbers: engrave a small piece number.
export function splitResult(res, { maxW = 400, maxH = 400, joint = 'keys', numbers = true, kerf = 0.1, pad = 1 } = {}) {
  if (!res?.sheets?.length) return res;
  if (res.photo) return { ...res, warnings: [...res.warnings, 'Splitting into pieces does not work for photo engraving yet.'] };
  const padT = joint === 'puzzle' ? pad + KNOB : pad; // knobs stick out of a piece's box
  const usable = (v) => Math.max(40, v - 2 * padT - 2);
  const mw = usable(maxW), mh = usable(maxH);
  const out = [], notes = [...(res.notes || [])], keys = [], plates = [];
  let splitAny = false, pieceNo = 0, knobs = 0, bareJoints = 0;
  for (const s of res.sheets) {
    const pv = s.preview, W = pv.Wmm, H = pv.Hmm;
    if (W - 2 * pad <= mw + 0.01 && H - 2 * pad <= mh + 0.01) { out.push(s); continue; }
    splitAny = true;
    const nx = Math.ceil((W - 2 * pad) / mw), ny = Math.ceil((H - 2 * pad) / mh);
    const tw = (W - 2 * pad) / nx, th = (H - 2 * pad) / ny;
    const X = i => pad + i * tw, Y = j => pad + j * th;
    const rings = (d, tol) => (d ? pathToRings(d, tol) : []).filter(r => r.pts.length > 1);
    const eng = rings(pv.eng, 0.03).filter(r => r.closed && r.pts.length > 2), score = rings(pv.score, 0.05), cut = rings(pv.cut, 0.03);
    const material = rings(pv.piece || '', 0.05).filter(r => r.closed && r.pts.length > 2);
    const mat = material.length ? material : cut.filter(r => r.closed && r.pts.length > 2);
    // joint lines and their keys or plates
    const extraCut = new Map(); // tile key -> extra cut rings (joint lines, key notches)
    const addCut = (i, j, r) => { const k = i + ',' + j; if (!extraCut.has(k)) extraCut.set(k, []); extraCut.get(k).push(r); };
    const extraWood = new Map(); // tile key -> knob outlines (wood gained, or a hole where the knob of the next piece goes)
    const addWood = (i, j, r) => { const k = i + ',' + j; if (!extraWood.has(k)) extraWood.set(k, []); extraWood.get(k).push(r); };
    const joints = [];
    for (let i = 1; i < nx; i++) for (let j = 0; j < ny; j++) joints.push({ vertical: true, at: X(i), lo: Y(j), hi: Y(j + 1), A: [i - 1, j], B: [i, j] });
    for (let j = 1; j < ny; j++) for (let i = 0; i < nx; i++) joints.push({ vertical: false, at: Y(j), lo: X(i), hi: X(i + 1), A: [i, j - 1], B: [i, j] });
    const P = (vertical, at, v) => vertical ? [at, v] : [v, at];
    for (const jt of joints) {
      for (const [a, b] of insideIntervals(mat, jt.vertical, jt.at, jt.lo, jt.hi)) {
        let cuts = [[a, b]];
        if (joint === 'keys') {
          for (const c of keySpots(a, b)) {
            const bt = bowtie(jt.vertical, jt.at, c);
            if (mat.length && !bt.every(p => pointIn(p, mat))) continue;
            const ring = { pts: [...bt, bt[0]], closed: true };
            addCut(...jt.A, ring); addCut(...jt.B, ring);
            cuts = cuts.flatMap(([u, v]) => c - 4 >= v || c + 4 <= u ? [[u, v]] : [[u, c - 4], [c + 4, v]].filter(([p, q]) => q - p > 0.3));
            const g = kerf / 2; keys.push(bowtie(true, 0, 0, { a: 12 + g, neck: 8 + 2 * g, wide: 18 + 2 * g }));
          }
        } else if (joint === 'puzzle') {
          let k = 0;
          for (const c of keySpots(a, b, 70, 20)) {
            const dir = k % 2 ? -1 : 1, kp = knob(jt.vertical, jt.at, c, dir);
            const xs = kp.map(p => p[0]), ys = kp.map(p => p[1]), bx0 = Math.min(...xs) - 1, bx1 = Math.max(...xs) + 1, by0 = Math.min(...ys) - 1, by1 = Math.max(...ys) + 1;
            const centre = jt.vertical ? [jt.at + dir * 9, c] : [c, jt.at + dir * 9];
            if (mat.length && !kp.every(p => pointIn(p, mat))) continue;
            if (eng.some(r => r.pts.some(([x, y]) => x > bx0 && x < bx1 && y > by0 && y < by1)) || (eng.length && pointIn(centre, eng))) continue;
            if (cut.some(r => r.pts.some(([x, y]) => x > bx0 && x < bx1 && y > by0 && y < by1))) continue;
            k++;
            const line = { pts: kp, closed: false }; addCut(...jt.A, line); addCut(...jt.B, line);
            const ring = { pts: [...kp, kp[0]], closed: true }; addWood(...jt.A, { ...ring, gain: dir > 0 }); addWood(...jt.B, { ...ring, gain: dir < 0 });
            cuts = cuts.flatMap(([u, v]) => c - 3.6 >= v || c + 3.6 <= u ? [[u, v]] : [[u, c - 3.6], [c + 3.6, v]].filter(([p, q]) => q - p > 0.3));
            knobs++;
          }
          if (!k && b - a > 40) bareJoints++;
        } else {
          for (const c of keySpots(a, b, 90, 8)) plates.push({ w: 30, h: Math.min(60, b - a - 6) });
          if (b - a < 26 && b - a > 6) plates.push({ w: 30, h: b - a - 4 });
        }
        for (const [u, v] of cuts) { const line = { pts: [P(jt.vertical, jt.at, u), P(jt.vertical, jt.at, v)], closed: false }; addCut(...jt.A, line); addCut(...jt.B, line); }
      }
    }
    // the pieces
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x0 = X(i), x1 = X(i + 1), y0 = Y(j), y1 = Y(j + 1);
      const e = 1e-6;
      const tEng = eng.map(r => clipRing(r.pts, x0, y0, x1, y1)).filter(Boolean).map(p => ({ pts: [...p, p[0]], closed: true }));
      const tScore = score.flatMap(r => clipLine(r, x0, y0, x1, y1));
      const tCut = [...cut.flatMap(r => clipLine(r, x0 - e, y0 - e, x1 + e, y1 + e)), ...(extraCut.get(i + ',' + j) || []).flatMap(r => r.closed ? clipLine(r, x0 - e, y0 - e, x1 + e, y1 + e) : [r])];
      const tPiece = mat.map(r => clipRing(r.pts, x0, y0, x1, y1)).filter(Boolean).map(p => ({ pts: [...p, p[0]], closed: true }));
      // knobs: wood this piece gains winds like the piece, a knob hole the other way (so any fill rule shows them right)
      const sgn = pts => { let a = 0; for (let q = 0; q + 1 < pts.length; q++) a += pts[q][0] * pts[q + 1][1] - pts[q + 1][0] * pts[q][1]; return Math.sign(a) || 1; };
      const base = tPiece.length ? sgn(tPiece.reduce((m, r) => r.pts.length > m.pts.length ? r : m).pts) : 1;
      for (const kr of extraWood.get(i + ',' + j) || []) { const want = kr.gain ? base : -base, pts = sgn(kr.pts) === want ? kr.pts : [...kr.pts].reverse(); tPiece.push({ pts, closed: true }); }
      if (!tEng.length && !tScore.length && !tCut.length) continue;
      pieceNo++;
      const no = pieceNo;
      // piece number: a small engraved number where there is wood and no engraving
      if (numbers) {
        const nw = String(no).length * 2.2 + 1, nh = 3.2;
        for (let tries = 0, done = false; tries < 400 && !done; tries++) {
          const fx = (tries % 20 + 0.5) / 20, fy = (Math.floor(tries / 20) + 0.5) / 20;
          const px = x0 + 4 + fx * (x1 - x0 - 8 - nw), py = y0 + 4 + fy * (y1 - y0 - 8 - nh);
          const box = [[px, py], [px + nw, py], [px, py + nh], [px + nw, py + nh], [px + nw / 2, py + nh / 2]];
          const inWood = !tPiece.length || box.every(p => pointIn(p, tPiece));
          const clear = !box.some(p => pointIn(p, tEng));
          if (inWood && clear) { tEng.push(...numberRings(String(no), px + 0.5, py + 0.2, 1.6, 2.8)); done = true; }
        }
      }
      const dx = padT - x0, dy = padT - y0, W2 = x1 - x0 + 2 * padT, H2 = y1 - y0 + 2 * padT;
      const mv = list => list.map(r => ({ pts: r.pts.map(([x, y]) => [x + dx, y + dy]), closed: r.closed }));
      const d = list => mv(list).map(ringD).join('');
      const preview = { Wmm: W2, Hmm: H2, eng: d(tEng), score: d(tScore), cut: d(tCut), piece: d(tPiece), engRule: pv.engRule, hatch: pv.hatch };
      out.push({ name: `piece-${no}`, label: `Piece ${no}`, svg: svgOf(W2, H2, preview, pv.engRule || 'evenodd'), preview, parts: [`piece ${no} (row ${j + 1}, column ${i + 1})`] });
    }
    notes.push(`Split into ${nx * ny} pieces (${nx} across, ${ny} down), each up to ${fmt1(tw)} × ${fmt1(th)} mm. Pieces are numbered left to right, top to bottom.`);
  }
  if (!splitAny) return { ...res, notes: [...notes, `The design already fits a ${fmt1(maxW)} × ${fmt1(maxH)} mm piece, so it is not split.`] };
  // extra sheet with the keys or the plates
  const extra = (items, label, name) => {
    let x = 2, y = 2, rowH = 0; const r = [];
    for (const it of items) {
      const w = it.w, h = it.h;
      if (x + w > 380) { x = 2; y += rowH + 3; rowH = 0; }
      r.push(it.poly ? { pts: [...it.poly.map(([u, v]) => [u + x + w / 2, v + y + h / 2]), [it.poly[0][0] + x + w / 2, it.poly[0][1] + y + h / 2]], closed: true }
        : { pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], closed: true });
      x += w + 3; rowH = Math.max(rowH, h);
    }
    const W2 = Math.max(...r.flatMap(q => q.pts.map(p => p[0]))) + 2, H2 = Math.max(...r.flatMap(q => q.pts.map(p => p[1]))) + 2;
    const preview = { Wmm: W2, Hmm: H2, eng: '', score: '', cut: r.map(ringD).join(''), piece: r.map(ringD).join('') };
    return { name, label, svg: svgOf(W2, H2, preview), preview, parts: [`${items.length} ${label.toLowerCase()}`] };
  };
  if (keys.length) {
    const g = kerf / 2;
    out.push(extra(keys.map(poly => ({ poly: poly.map(([u, v]) => [v, u]), w: 18 + 2 * g, h: 24 + g })), 'Keys', 'keys'));
    notes.push(`${keys.length} butterfly keys hold the pieces together: tap one into each bow-shaped hole across a joint, with a little wood glue.`);
  }
  if (bareJoints) notes.push(`${bareJoints} joint${bareJoints > 1 ? 's have' : ' has'} no room for a knob (engraving or cuts are in the way): glue ${bareJoints > 1 ? 'those edges' : 'that edge'}, or choose butterfly keys or plates.`);
  if (knobs) notes.push(`${knobs} jigsaw knobs join the pieces: press each knob into its hole in the next piece. A little wood glue on the edges makes the joint firm.`);
  if (plates.length) {
    out.push(extra(plates, 'Plates', 'plates'));
    notes.push(`${plates.length} plates: glue them on the back across the joints to hold the pieces together.`);
  }
  const warnings = res.warnings.filter(w => !/bigger than your/.test(w));
  const result = { ...res, sheets: out, warnings, notes, split: true };
  result.combined = sideBySide(out);
  return result;
}
