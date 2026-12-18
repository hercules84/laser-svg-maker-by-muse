import { LIBRARY } from './shapes.js';
import { MOTIFS2, GROUPS2 } from './motifs2.js';

// A small library of built-in shapes, drawn in a 100 x 100 box (y down). Overlaps are fine:
// everything is filled with the non-zero rule and re-traced into clean outlines.

const f = v => +v.toFixed(2);
function circle(cx, cy, r, ccw = false) {
  const k = 0.5523 * r;
  const p = ccw
    ? `M${f(cx + r)} ${f(cy)}C${f(cx + r)} ${f(cy - k)} ${f(cx + k)} ${f(cy - r)} ${f(cx)} ${f(cy - r)}C${f(cx - k)} ${f(cy - r)} ${f(cx - r)} ${f(cy - k)} ${f(cx - r)} ${f(cy)}C${f(cx - r)} ${f(cy + k)} ${f(cx - k)} ${f(cy + r)} ${f(cx)} ${f(cy + r)}C${f(cx + k)} ${f(cy + r)} ${f(cx + r)} ${f(cy + k)} ${f(cx + r)} ${f(cy)}Z`
    : `M${f(cx + r)} ${f(cy)}C${f(cx + r)} ${f(cy + k)} ${f(cx + k)} ${f(cy + r)} ${f(cx)} ${f(cy + r)}C${f(cx - k)} ${f(cy + r)} ${f(cx - r)} ${f(cy + k)} ${f(cx - r)} ${f(cy)}C${f(cx - r)} ${f(cy - k)} ${f(cx - k)} ${f(cy - r)} ${f(cx)} ${f(cy - r)}C${f(cx + k)} ${f(cy - r)} ${f(cx + r)} ${f(cy - k)} ${f(cx + r)} ${f(cy)}Z`;
  return p;
}
function poly(pts) { return 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z'; }
function rect(x0, y0, x1, y1) { return poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]); }
function rot(pts, a, cx = 50, cy = 50) {
  const c = Math.cos(a), s = Math.sin(a);
  return pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]);
}
function starPts(n, ro, ri, cx = 50, cy = 50, a0 = -Math.PI / 2) {
  const p = [];
  for (let i = 0; i < 2 * n; i++) { const a = a0 + Math.PI * i / n, r = i % 2 ? ri : ro; p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return p;
}

export const MOTIFS = {
  star: { label: 'Star', d: [poly(starPts(5, 50, 21, 50, 53))] },
  bethlehem: { label: 'Star of Bethlehem', d: [poly(starPts(4, 50, 9)), poly(rot(starPts(4, 30, 8), Math.PI / 4))] },
  heart: { label: 'Heart', d: ['M50 92C30 76 4 60 4 33C4 15 18 5 31 5C40 5 47 10 50 18C53 10 60 5 69 5C82 5 96 15 96 33C96 60 70 76 50 92Z'] },
  tree: { label: 'Christmas tree', d: [
    poly([[50, 10], [70, 36], [60, 36], [78, 60], [64, 60], [86, 86], [14, 86], [36, 60], [22, 60], [40, 36], [30, 36]]),
    rect(44, 84, 56, 98), poly(starPts(5, 10, 4.2, 50, 10))] },
  eastcross: { label: 'Church of the East cross', d: [
    rect(43, 14, 57, 86), rect(14, 43, 86, 57),
    ...[[50, 9], [50, 91], [9, 50], [91, 50]].map(([x, y]) => circle(x, y, 8)),
    ...[[42, 6], [58, 6], [42, 94], [58, 94], [6, 42], [6, 58], [94, 42], [94, 58]].map(([x, y]) => circle(x, y, 5))] },
  cross: { label: 'Latin cross', d: [rect(42, 4, 58, 96), rect(18, 26, 82, 42)] },
  snowflake: { label: 'Snowflake', d: (() => {
    const out = [circle(50, 50, 9)];
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3;
      out.push(poly(rot([[47.5, 50], [52.5, 50], [52.5, 3], [47.5, 3]], a)));
      for (const [y, L] of [[22, 12], [34, 9]]) {
        out.push(poly(rot(rot([[48.5, y], [51.5, y], [51.5, y - L], [48.5, y - L]], Math.PI / 4, 50, y), a)));
        out.push(poly(rot(rot([[48.5, y], [51.5, y], [51.5, y - L], [48.5, y - L]], -Math.PI / 4, 50, y), a)));
      }
    }
    return out; })() },
  bell: { label: 'Bell', d: ['M50 8C56 8 60 12 60 17C74 22 78 36 78 54C78 66 82 72 92 78L92 84L8 84L8 78C18 72 22 66 22 54C22 36 26 22 40 17C40 12 44 8 50 8Z', circle(50, 89, 8)] },
  bauble: { label: 'Christmas bauble', d: [circle(50, 60, 36), rect(41, 16, 59, 27), circle(50, 11, 7) + circle(50, 11, 3.2, true)] },
  tooth: { label: 'Tooth', d: ['M27 8C38 8 43 14 50 14C57 14 62 8 73 8C88 8 94 22 92 36C90 48 84 54 82 66C80 78 78 94 70 94C62 94 61 80 58 70C56 63 54 60 50 60C46 60 44 63 42 70C39 80 38 94 30 94C22 94 20 78 18 66C16 54 10 48 8 36C6 22 12 8 27 8Z'] },
  church: { label: 'Church', d: [rect(14, 52, 70, 94), poly([[10, 54], [42, 30], [74, 54]]), rect(62, 30, 86, 94), poly([[60, 32], [74, 16], [88, 32]]), rect(72, 2, 76, 16), rect(68, 6, 80, 9.5)] },
  candle: { label: 'Candle', d: [rect(38, 40, 62, 96), 'M50 4C58 16 62 24 62 30C62 36 57 38 50 38C43 38 38 36 38 30C38 24 42 16 50 4Z'] },
  gift: { label: 'Gift box', d: [rect(10, 40, 90, 94), rect(6, 28, 94, 42), 'M50 28C40 10 22 8 22 20C22 28 38 28 50 28Z', 'M50 28C60 10 78 8 78 20C78 28 62 28 50 28Z'] },
  flower: { label: 'Flower', d: [...Array.from({ length: 6 }, (_, k) => circle(50 + 26 * Math.cos(k * Math.PI / 3), 50 + 26 * Math.sin(k * Math.PI / 3), 19)), circle(50, 50, 16)] },
  crescent: { label: 'Crescent and star', d: (() => {
    // outer circle minus an offset circle, sampled as one polygon
    const c1 = [44, 50], r1 = 40, c2 = [58, 44], r2 = 34, pts = [];
    const inside = (p, c, r) => Math.hypot(p[0] - c[0], p[1] - c[1]) < r;
    for (let i = 0; i < 360; i++) { const a = i * Math.PI / 180; const p = [c1[0] + r1 * Math.cos(a), c1[1] + r1 * Math.sin(a)]; if (!inside(p, c2, r2)) pts.push({ p, a, k: 0 }); }
    // rotate the list so it starts right after the gap, then walk the inner arc back
    let start = pts.findIndex((q, i) => i > 0 && q.a - pts[i - 1].a > 0.05); if (start < 0) start = 0;
    const outer = pts.slice(start).concat(pts.slice(0, start)).map(q => q.p);
    const a0 = Math.atan2(outer[outer.length - 1][1] - c2[1], outer[outer.length - 1][0] - c2[0]);
    const a1 = Math.atan2(outer[0][1] - c2[1], outer[0][0] - c2[0]);
    let da = a1 - a0; while (da > 0) da -= 2 * Math.PI;
    const inner = Array.from({ length: 60 }, (_, i) => { const a = a0 + da * (i + 1) / 61; return [c2[0] + r2 * Math.cos(a), c2[1] + r2 * Math.sin(a)]; });
    return [poly(outer.concat(inner)), poly(starPts(5, 13, 5.5, 74, 46))];
  })() },
  sun: { label: 'Sun (Newroz)', d: [circle(50, 50, 22), ...Array.from({ length: 12 }, (_, k) => { const a = k * Math.PI / 6, b = 0.16;
    return poly([[50 + 27 * Math.cos(a - b), 50 + 27 * Math.sin(a - b)], [50 + 48 * Math.cos(a), 50 + 48 * Math.sin(a)], [50 + 27 * Math.cos(a + b), 50 + 27 * Math.sin(a + b)]]); })] },
  ring: { label: 'Wedding rings', d: [circle(38, 56, 26) + circle(38, 56, 19, true), circle(62, 44, 26) + circle(62, 44, 19, true)] },
  leafbranch: { label: 'Olive branch', d: (() => {
    const out = ['M8 92C30 70 60 40 92 8L94 10C62 42 32 72 10 94Z'];
    const leaf = (cx, cy, a, L = 18, W = 6) => poly(rot(Array.from({ length: 24 }, (_, i) => {
      const t = i / 23 * Math.PI * 2; return [cx + L / 2 * Math.cos(t), cy + W * Math.sin(t) * Math.abs(Math.cos(t / 2))];
    }), a, cx, cy));
    for (let i = 1; i <= 6; i++) { const t = i / 7; const x = 8 + 84 * t, y = 92 - 84 * t;
      out.push(leaf(x - 8, y - 8, -Math.PI / 4 - 0.9)); out.push(leaf(x + 8, y + 8, -Math.PI / 4 + 0.9)); }
    return out; })() },
};

// Groups for the shape lists and the shape gallery.
export const GROUPS = { faith: 'Faith', places: 'Places and landmarks', ...GROUPS2, celebrate: 'Other celebrations', mine: 'My SVG files' };
const FAITH = ['eastcross', 'cross', 'bethlehem', 'church', 'candle'];
const XMAS = ['star', 'tree', 'snowflake', 'bell', 'bauble', 'gift'];
for (const [k, m] of Object.entries(MOTIFS)) m.group = FAITH.includes(k) ? 'faith' : XMAS.includes(k) ? 'christmas' : k === 'crescent' ? 'ramadan' : 'celebrate';
for (const [k, m] of Object.entries(LIBRARY)) MOTIFS[k] = { label: m.label, group: m.group, d: m.d };
Object.assign(MOTIFS, MOTIFS2);
