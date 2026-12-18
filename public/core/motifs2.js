// More ready shapes, drawn for this app in a 100 x 100 box (y down): Christmas, Easter, New Year,
// school, Ramadan and Eid, and the twelve star signs. Same rules as shapes.js: every path string is
// filled on its own and all strings are joined, so a hole sits in the same string as its outline.

const f = v => +v.toFixed(2);
const area = r => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
const orient = (r, s) => (Math.sign(area(r)) === s ? r : r.slice().reverse());
const ringD = r => 'M' + r.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
const D = (outer, ...holes) => ringD(orient(outer, 1)) + holes.map(h => ringD(orient(h, -1))).join('');
const circ = (cx, cy, r, n = 40) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(2 * Math.PI * i / n), cy + r * Math.sin(2 * Math.PI * i / n)]);
const ell = (cx, cy, rx, ry, deg = 0, n = 40) => rot(Array.from({ length: n }, (_, i) => [cx + rx * Math.cos(2 * Math.PI * i / n), cy + ry * Math.sin(2 * Math.PI * i / n)]), deg, cx, cy);
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const rrect = (x0, y0, x1, y1, r, n = 6) => {
  const c = [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]], out = [];
  for (const [cx, cy, a0] of c) for (let i = 0; i <= n; i++) { const a = (a0 + 90 * i / n) * Math.PI / 180; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return out;
};
function rot(pts, deg, cx = 50, cy = 50) {
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]);
}
const mirror = pts => pts.map(([x, y]) => [100 - x, y]);
const starPts = (n, ro, ri, cx = 50, cy = 50, a0 = -90) => Array.from({ length: 2 * n }, (_, i) => {
  const a = (a0 + 180 * i / n) * Math.PI / 180, r = i % 2 ? ri : ro; return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
});
// cubic curve points (without the start point)
const cub = (p0, p1, p2, p3, n = 16) => Array.from({ length: n }, (_, i) => {
  const t = (i + 1) / n, u = 1 - t;
  return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]];
});
// a path of points as [start, ...segments]; C(...) adds a cubic from the last point
function path(start, ...parts) {
  const pts = [start];
  for (const p of parts) {
    if (p.c) pts.push(...cub(pts[pts.length - 1], ...p.c, p.n || 16));
    else pts.push(p);
  }
  return pts;
}
const C = (a, b, c, n) => ({ c: [a, b, c], n });
const arcPts = (cx, cy, r, a0, a1, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });

// A line of width w with round ends, as one outline (plus the two end caps).
function stroke(pts, w = 8) {
  const p = pts.filter((q, i) => i === 0 || Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) > 0.01);
  if (p.length < 2) return [];
  const h = w / 2, L = [], R = [];
  const nrm = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; };
  for (let i = 0; i < p.length; i++) {
    let n;
    if (i === 0) n = nrm(p[0], p[1]);
    else if (i === p.length - 1) n = nrm(p[i - 1], p[i]);
    else {
      const a = nrm(p[i - 1], p[i]), b = nrm(p[i], p[i + 1]);
      let m = [a[0] + b[0], a[1] + b[1]]; const ml = Math.hypot(...m) || 1; m = [m[0] / ml, m[1] / ml];
      const k = Math.min(2.5, 1 / Math.max(0.2, m[0] * a[0] + m[1] * a[1]));
      n = [m[0] * k, m[1] * k];
    }
    L.push([p[i][0] + n[0] * h, p[i][1] + n[1] * h]); R.push([p[i][0] - n[0] * h, p[i][1] - n[1] * h]);
  }
  return [D([...L, ...R.reverse()]), D(circ(...p[0], h, 18)), D(circ(...p[p.length - 1], h, 18))];
}
// a sharp corner drawn as two strokes, so the outline never folds over itself
const ring = (cx, cy, r, w) => D(circ(cx, cy, r + w / 2, 48), circ(cx, cy, r - w / 2, 48));

// ---------------- Christmas ----------------
const snowman = () => [
  D(circ(50, 70, 25), circ(50, 62, 2.6, 16), circ(50, 74, 2.6, 16), circ(50, 86, 2.6, 16)),
  D(circ(50, 35, 16), circ(44, 31, 2.4, 16), circ(56, 31, 2.4, 16)),
  D(rect(37, 6, 63, 20)), D(rect(31, 18, 69, 23)),
  D([[50, 37], [66, 40], [50, 41]]),
  ...stroke([[30, 56], [12, 42]], 3.5), ...stroke([[17, 46], [10, 48]], 3), ...stroke([[70, 56], [88, 42]], 3.5), ...stroke([[83, 46], [90, 48]], 3),
];
const candycane = () => [
  ...stroke(path([62, 94], [62, 32], C([62, 8], [26, 8], [26, 32], 20), [26, 40]), 13),
];
const stocking = () => [
  D(path([34, 20], [66, 20], [66, 58], C([66, 66], [62, 72], [56, 77]), [44, 88], C([34, 98], [14, 94], [14, 80]), C([14, 70], [24, 64], [34, 58]))),
  D(rrect(28, 6, 72, 24, 4)),
];
const gingerbread = () => [
  D(circ(50, 21, 14), circ(45, 18, 2.3, 16), circ(55, 18, 2.3, 16)),
  ...stroke([[22, 44], [78, 44]], 15),
  D(rrect(37, 32, 63, 72, 8), circ(50, 58, 2.6, 16), circ(50, 66, 2.6, 16)),
  ...stroke([[44, 66], [30, 90]], 15), ...stroke([[56, 66], [70, 90]], 15),
];
const wreath = () => {
  const out = [D(circ(50, 48, 40, 64), circ(50, 48, 22, 64))];
  for (let k = 0; k < 14; k++) { const a = k * 2 * Math.PI / 14; out.push(D(ell(50 + 31 * Math.cos(a), 48 + 31 * Math.sin(a), 12, 6.5, k * 360 / 14 + 60, 24))); }
  out.push(D([[50, 86], [30, 98], [32, 80]]), D([[50, 86], [70, 98], [68, 80]]), D(circ(50, 86, 6, 20)));
  return out;
};
const angel = () => [
  ring(50, 7, 7, 3), D(circ(50, 23, 10)),
  D(path([46, 40], C([30, 18], [6, 22], [4, 42]), C([14, 44], [22, 56], [42, 62]))),
  D(mirror(path([46, 40], C([30, 18], [6, 22], [4, 42]), C([14, 44], [22, 56], [42, 62])))),
  D(path([40, 34], [60, 34], C([66, 50], [74, 74], [82, 94]), [18, 94], C([26, 74], [34, 50], [40, 34]))),
];
const hollyLeaf = (deg) => {
  // spikes on both sides with scooped edges between them; the leaf runs from (50,50) to the right
  const L = 46, Wd = 13, n = 4, top = [], bot = [];
  const half = t => Math.sin(Math.PI * Math.min(1, Math.max(0, t))) * Wd;
  for (let i = 0; i <= n; i++) {
    const t0 = i / n;
    top.push([50 + t0 * L, 50 - half(t0) - (i > 0 && i < n ? 3 : 0)]);
    if (i < n) for (let j = 1; j < 6; j++) { const t = (i + j / 6) / n, dip = Math.sin(Math.PI * j / 6) * 4.5; top.push([50 + t * L, 50 - half(t) + dip]); }
  }
  for (const [x, y] of top) bot.push([x, 100 - y]);
  return D(rot([...top, ...bot.reverse()], deg));
};
const holly = () => [hollyLeaf(145), hollyLeaf(35), D(circ(50, 50, 6.5)), D(circ(43, 40, 6)), D(circ(57, 40, 6))];
const reindeer = () => [
  // head and neck, side view, with antlers
  D(path([30, 92], [36, 58], C([36, 46], [42, 38], [52, 36]), [78, 38], C([90, 40], [92, 52], [84, 56]), [62, 58], [56, 92])),
  D(circ(88, 50, 6, 20)),
  ...stroke(path([52, 36], C([46, 22], [44, 14], [36, 6])), 5), ...stroke([[46, 22], [30, 20]], 5), ...stroke([[42, 12], [48, 4]], 4.5),
  ...stroke(path([60, 36], C([62, 22], [66, 14], [74, 6])), 5), ...stroke([[64, 22], [80, 18]], 5), ...stroke([[68, 12], [64, 4]], 4.5),
  D(ell(44, 42, 8, 4, -30, 20)),
];

// ---------------- Easter ----------------
const eggPts = (cx = 50, cy = 54, rx = 34, ry = 44) => Array.from({ length: 64 }, (_, i) => {
  const a = 2 * Math.PI * i / 64, s = Math.sin(a); return [cx + rx * Math.cos(a) * (1 + 0.12 * s) / 1.12, cy + ry * s * (s < 0 ? 1.05 : 0.95)];
});
const fancyegg = () => {
  const zig = [], n = 8;
  for (let i = 0; i <= n; i++) zig.push([22 + 56 * i / n, i % 2 ? 46 : 56]);
  const band = [...zig, ...zig.slice().reverse().map(([x, y]) => [x, y + 7])];
  return [D(eggPts(), band, ...[30, 42, 54, 66].map(x => circ(x + 4, 30, 3.2, 16)), ...[34, 50, 66].map(x => circ(x, 74, 3.6, 16)))];
};
const bunny = () => [
  D(ell(44, 70, 28, 22)), D(circ(70, 44, 15)),
  D(ell(62, 16, 6.5, 19, -12, 30)), D(ell(78, 18, 6.5, 19, 14, 30)),
  D(circ(16, 66, 8, 20)), D(ell(62, 90, 14, 6, 0, 24)),
];
const chick = () => [
  D(circ(44, 62, 30), path([30, 56], C([36, 74], [52, 76], [60, 62]), C([50, 64], [40, 62], [30, 56]))),
  D(circ(68, 30, 17), circ(72, 26, 3, 16)),
  D([[83, 28], [96, 33], [83, 38]]),
  D(ell(66, 12, 4, 7, 20, 16)),
  ...stroke([[40, 90], [36, 98]], 3.5), ...stroke([[52, 90], [56, 98]], 3.5),
];
const tulip = () => [
  D(path([50, 50], C([30, 50], [22, 34], [24, 10]), [36, 22], [50, 6], [64, 22], [76, 10], C([78, 34], [70, 50], [50, 50]))),
  ...stroke([[50, 48], [50, 96]], 5),
  D(path([50, 92], C([38, 86], [24, 74], [20, 56]), C([34, 62], [46, 74], [50, 86]))),
  D(path([50, 86], C([60, 78], [72, 72], [82, 66]), C([80, 80], [66, 90], [50, 94]))),
];
const lamb = () => {
  const fl = [];
  for (let k = 0; k < 12; k++) { const a = k * 2 * Math.PI / 12; fl.push(D(circ(46 + 28 * Math.cos(a), 54 + 18 * Math.sin(a), 11, 24))); }
  return [D(ell(46, 54, 30, 20)), ...fl, D(ell(80, 40, 11, 13, -20, 30), circ(82, 37, 2.2, 14)), D(ell(70, 34, 8, 4, 30, 16)),
    D(rect(28, 66, 34, 92)), D(rect(58, 66, 64, 92))];
};

// ---------------- New Year ----------------
const firework = () => {
  const out = [D(circ(50, 50, 6, 24))];
  for (let k = 0; k < 12; k++) {
    const a = k * Math.PI / 6;
    out.push(...stroke([[50 + 12 * Math.cos(a), 50 + 12 * Math.sin(a)], [50 + 38 * Math.cos(a), 50 + 38 * Math.sin(a)]], 4));
    out.push(D(circ(50 + 45 * Math.cos(a), 50 + 45 * Math.sin(a), 3.6, 16)));
    const b = a + Math.PI / 12;
    out.push(D(circ(50 + 26 * Math.cos(b), 50 + 26 * Math.sin(b), 2.4, 12)));
  }
  return out;
};
const clock = () => {
  const out = [ring(50, 56, 34, 8), ...stroke([[50, 56], [50, 34]], 5), ...stroke([[50, 56], [66, 62]], 5), D(circ(50, 56, 5, 20))];
  for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; out.push(...stroke([[50 + 24 * Math.cos(a), 56 + 24 * Math.sin(a)], [50 + 28 * Math.cos(a), 56 + 28 * Math.sin(a)]], k % 3 ? 2.5 : 4)); }
  out.push(D(ell(22, 18, 13, 8, -40, 24)), D(ell(78, 18, 13, 8, 40, 24)), ...stroke([[26, 86], [18, 96]], 5), ...stroke([[74, 86], [82, 96]], 5));
  return out;
};
const flute = (deg, cx) => [
  D(rot([[cx - 9, 22], [cx + 9, 22], [cx + 7, 56], [cx + 2, 62], [cx - 2, 62], [cx - 7, 56]], deg, cx, 60)),
  D(rot(rect(cx - 1.8, 60, cx + 1.8, 86), deg, cx, 60)), D(rot(rect(cx - 9, 85, cx + 9, 90), deg, cx, 60)),
];
const glasses = () => [...flute(-14, 38), ...flute(14, 62), D(starPts(4, 10, 3, 50, 12)), D(starPts(4, 6, 2, 30, 8)), D(starPts(4, 6, 2, 70, 8))];
const balloons = () => [
  D(ell(30, 30, 15, 19)), D(ell(52, 22, 15, 19)), D(ell(72, 36, 14, 18)),
  D([[30, 49], [27, 54], [33, 54]]), D([[52, 41], [49, 46], [55, 46]]), D([[72, 54], [69, 59], [75, 59]]),
  ...stroke(path([30, 54], C([34, 70], [44, 80], [48, 96])), 2.4), ...stroke(path([52, 46], C([48, 66], [52, 80], [48, 96])), 2.4), ...stroke(path([72, 59], C([66, 72], [52, 84], [48, 96])), 2.4),
];
const partyhat = () => [
  D([[50, 14], [78, 88], [22, 88]], [[44, 46], [56, 46], [58, 52], [42, 52]], [[38, 64], [62, 64], [64, 70], [36, 70]]),
  D(circ(50, 10, 8, 24)), D(rrect(16, 84, 84, 94, 4)),
];

// ---------------- School ----------------
const pencil = () => [
  D(rot([[14, 42], [70, 42], [70, 58], [14, 58]], -45), rot([[20, 46], [64, 46], [64, 48], [20, 48]], -45)),
  D(rot([[70, 42], [90, 50], [70, 58]], -45)),
  D(rot(rrect(4, 42, 15, 58, 3), -45)),
];
const book = () => [
  D(path([48, 28], C([36, 18], [18, 16], [4, 22]), [4, 80], C([18, 74], [36, 76], [48, 86])), path([12, 34], C([22, 31], [32, 32], [40, 36]), [40, 39], C([32, 35], [22, 34], [12, 37])), path([12, 46], C([22, 43], [32, 44], [40, 48]), [40, 51], C([32, 47], [22, 46], [12, 49]))),
  D(mirror(path([48, 28], C([36, 18], [18, 16], [4, 22]), [4, 80], C([18, 74], [36, 76], [48, 86]))), mirror(path([12, 34], C([22, 31], [32, 32], [40, 36]), [40, 39], C([32, 35], [22, 34], [12, 37]))), mirror(path([12, 46], C([22, 43], [32, 44], [40, 48]), [40, 51], C([32, 47], [22, 46], [12, 49])))),
  D([[46, 86], [54, 86], [54, 92], [46, 92]]),
];
const gradcap = () => [
  D([[50, 14], [96, 34], [50, 54], [4, 34]]),
  D(path([24, 44], [24, 64], C([36, 76], [64, 76], [76, 64]), [76, 44], [50, 56])),
  ...stroke([[50, 34], [86, 40], [86, 66]], 3), D(rrect(82, 64, 90, 80, 2)),
];
const apple = () => [
  D(path([50, 32], C([36, 20], [10, 24], [10, 52]), C([10, 78], [32, 98], [50, 88]), C([68, 98], [90, 78], [90, 52]), C([90, 24], [64, 20], [50, 32]))),
  ...stroke(path([50, 34], C([50, 24], [52, 16], [56, 8])), 5),
  D(ell(68, 16, 12, 6, -25, 24)),
];
const backpack = () => [
  D(rrect(16, 22, 84, 94, 14), rrect(30, 58, 70, 84, 6)),
  ring(50, 22, 10, 6),
  D(rrect(30, 50, 70, 54, 2)),
];
const ruler = () => {
  const out = [D(rot(rect(4, 38, 96, 62), -20), ...Array.from({ length: 9 }, (_, i) => rot(rect(12 + i * 9.5, 38, 13.6 + i * 9.5, 38 + (i % 2 ? 7 : 12)), -20)))];
  return out;
};

// ---------------- Ramadan and Eid ----------------
const lanternPts = () => path([40, 30], [60, 30], [68, 38], [64, 76], [56, 86], [44, 86], [36, 76], [32, 38]);
const archHole = (x0, x1, yb, yt) => { const r = (x1 - x0) / 2, cx = (x0 + x1) / 2; return [[x0, yb], [x0, yt + r], ...arcPts(cx, yt + r, r, 180, 360, 10).slice(1, -1), [x1, yt + r], [x1, yb]]; };
const lantern = () => [
  ring(50, 8, 5, 3),
  D([[50, 12], [66, 30], [34, 30]]),
  D(lanternPts(), archHole(38, 46, 74, 42), archHole(54, 62, 74, 42), archHole(47, 53, 72, 46)),
  D([[42, 86], [58, 86], [54, 94], [46, 94]]),
];
const islamicstar = () => [D([...rect(22, 22, 78, 78)], circ(50, 50, 9, 32)), D(rot(rect(22, 22, 78, 78), 45), circ(50, 50, 9, 32))];
const crescentPts = (cx, cy, r, cut) => {
  const c2 = [cx + r * 0.34, cy - r * 0.16], r2 = r * cut, pts = [];
  for (let i = 0; i < 180; i++) { const a = i * 2 * Math.PI / 180, p = [cx + r * Math.cos(a), cy + r * Math.sin(a)]; if (Math.hypot(p[0] - c2[0], p[1] - c2[1]) > r2) pts.push([p, a]); }
  let s = pts.findIndex((q, i) => i > 0 && q[1] - pts[i - 1][1] > 0.06); if (s < 0) s = 0;
  const outer = pts.slice(s).concat(pts.slice(0, s)).map(q => q[0]);
  const e = outer[outer.length - 1], b = outer[0];
  let a0 = Math.atan2(e[1] - c2[1], e[0] - c2[0]); const a1 = Math.atan2(b[1] - c2[1], b[0] - c2[0]);
  let da = a1 - a0; while (da > 0) da -= 2 * Math.PI;
  return outer.concat(Array.from({ length: 50 }, (_, i) => { const a = a0 + da * (i + 1) / 51; return [c2[0] + r2 * Math.cos(a), c2[1] + r2 * Math.sin(a)]; }));
};
const miniLantern = (cx, top, len) => [...stroke([[cx, top], [cx, top + len]], 1.6), D([[cx - 5, top + len + 4], [cx, top + len], [cx + 5, top + len + 4], [cx + 5, top + len + 14], [cx, top + len + 18], [cx - 5, top + len + 14]])];
const moonlanterns = () => [D(crescentPts(42, 40, 36, 0.86)), D(starPts(5, 7, 3, 64, 22)), ...miniLantern(30, 70, 6), ...miniLantern(50, 70, 14), ...miniLantern(70, 54, 10)];
const dates = () => [
  ...[[30, 60, -30], [50, 66, 0], [70, 60, 30]].map(([x, y, d]) => D(ell(x, y, 10, 20, d, 30))),
  ...stroke(path([50, 44], C([44, 28], [36, 18], [24, 10])), 3), ...stroke(path([50, 44], C([56, 28], [64, 18], [76, 10])), 3),
  ...stroke([[50, 44], [50, 8]], 3),
];
const coffeepot = () => [
  D(path([40, 32], [60, 32], C([72, 44], [74, 70], [70, 92]), [30, 92], C([26, 70], [28, 44], [40, 32]))),
  D([[38, 20], [62, 20], [60, 34], [40, 34]]), D(circ(50, 14, 6, 20)),
  ...stroke(path([30, 56], C([18, 50], [12, 36], [4, 24])), 6),
  D(path([70, 40], C([88, 42], [92, 66], [72, 76]), [72, 70], C([84, 64], [82, 48], [70, 46]))),
];

// ---------------- the twelve star signs (symbols) ----------------
const W = 8.5;
const z = (...strokes) => strokes.flatMap(s => stroke(s, W));
const ZODIAC = {
  aries: { label: 'Aries ♈', d: () => z(path([50, 92], [50, 42], C([50, 14], [14, 6], [12, 30]), C([12, 40], [18, 46], [26, 44])), mirror(path([50, 92], [50, 42], C([50, 14], [14, 6], [12, 30]), C([12, 40], [18, 46], [26, 44])))) },
  taurus: { label: 'Taurus ♉', d: () => [ring(50, 64, 22, W), ...z(path([12, 12], C([16, 38], [84, 38], [88, 12])))] },
  gemini: { label: 'Gemini ♊', d: () => z([[36, 24], [36, 76]], [[64, 24], [64, 76]], path([12, 14], C([36, 28], [64, 28], [88, 14])), path([12, 86], C([36, 72], [64, 72], [88, 86]))) },
  cancer: { label: 'Cancer ♋', d: () => [ring(28, 40, 11, W), ring(72, 60, 11, W), ...z(path([28, 29], C([48, 16], [74, 16], [92, 30])), path([72, 71], C([52, 84], [26, 84], [8, 70])))] },
  leo: { label: 'Leo ♌', d: () => [ring(26, 60, 13, W), ...z(path([36, 52], C([28, 20], [70, 4], [74, 32]), C([76, 52], [58, 66], [62, 82]), C([66, 94], [84, 92], [90, 80])))] },
  virgo: { label: 'Virgo ♍', d: () => z([[8, 24], [16, 20], [16, 86]], path([16, 42], C([16, 18], [38, 18], [38, 42]), [38, 86]), path([38, 42], C([38, 18], [60, 18], [60, 42]), [60, 80], C([60, 90], [66, 94], [74, 92])), path([60, 60], C([80, 46], [96, 66], [82, 82]), C([76, 88], [70, 92], [60, 96]))) },
  libra: { label: 'Libra ♎', d: () => z([[10, 86], [90, 86]], [[10, 66], [32, 66]], path([32, 66], C([14, 26], [86, 26], [68, 66])), [[68, 66], [90, 66]]) },
  scorpio: { label: 'Scorpio ♏', d: () => [...z([[6, 24], [14, 20], [14, 84]], path([14, 42], C([14, 18], [36, 18], [36, 42]), [36, 84]), path([36, 42], C([36, 18], [58, 18], [58, 42]), [58, 74], C([58, 88], [72, 90], [84, 80]))), D([[94, 72], [76, 74], [88, 88]])] },
  sagittarius: { label: 'Sagittarius ♐', d: () => z([[14, 86], [84, 16]], [[86, 14], [54, 16]], [[86, 14], [84, 46]], [[28, 50], [50, 72]]) },
  capricorn: { label: 'Capricorn ♑', d: () => [ring(70, 68, 12, W), ...z([[8, 24], [16, 18], [28, 82]], path([28, 82], [38, 30], C([44, 54], [50, 66], [58, 68])), path([70, 80], C([68, 94], [52, 96], [42, 90])))] },
  aquarius: { label: 'Aquarius ♒', d: () => z([[8, 42], [24, 30], [40, 42], [56, 30], [72, 42], [90, 30]], [[8, 72], [24, 60], [40, 72], [56, 60], [72, 72], [90, 60]]) },
  pisces: { label: 'Pisces ♓', d: () => z(path([16, 10], C([42, 32], [42, 68], [16, 90])), path([84, 10], C([58, 32], [58, 68], [84, 90])), [[22, 50], [78, 50]]) },
};
// Star sign from a date: returns a key of ZODIAC.
export function signOf(month, day) {
  const cut = [20, 19, 21, 20, 21, 21, 23, 23, 23, 23, 22, 22];
  const after = ['aquarius', 'pisces', 'aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn'];
  return day >= cut[month - 1] ? after[month - 1] : after[(month + 10) % 12];
}
export const SIGN_NAMES = Object.fromEntries(Object.entries(ZODIAC).map(([k, v]) => [k, v.label.replace(/\s*\S$/, '')]));

export const GROUPS2 = { christmas: 'Christmas', easter: 'Easter', newyear: 'New Year', school: 'School', ramadan: 'Ramadan and Eid', zodiac: 'Star signs' };
const make = (group, list) => Object.fromEntries(Object.entries(list).map(([k, [label, fn]]) => [k, { label, group, d: fn() }]));
export const MOTIFS2 = {
  ...make('christmas', { snowman: ['Snowman', snowman], candycane: ['Candy cane', candycane], stocking: ['Christmas stocking', stocking], gingerbread: ['Gingerbread man', gingerbread], wreath: ['Wreath with bow', wreath], angel: ['Angel', angel], holly: ['Holly leaves', holly], reindeer: ['Reindeer', reindeer] }),
  ...make('easter', { fancyegg: ['Decorated egg', fancyegg], bunny: ['Bunny', bunny], chick: ['Chick', chick], tulip: ['Tulip', tulip], lamb: ['Lamb', lamb] }),
  ...make('newyear', { firework: ['Fireworks', firework], clock: ['Clock at midnight', clock], glasses: ['Cheers glasses', glasses], balloons: ['Balloons', balloons], partyhat: ['Party hat', partyhat] }),
  ...make('school', { pencil: ['Pencil', pencil], book: ['Open book', book], gradcap: ['Graduation cap', gradcap], apple: ['Apple', apple], backpack: ['School bag', backpack], ruler: ['Ruler', ruler] }),
  ...make('ramadan', { lantern: ['Ramadan lantern', lantern], islamicstar: ['Eight-point star', islamicstar], moonlanterns: ['Moon and lanterns', moonlanterns], dates: ['Dates', dates], coffeepot: ['Coffee pot (dallah)', coffeepot] }),
  ...Object.fromEntries(Object.entries(ZODIAC).map(([k, v]) => [k, { label: v.label.replace(/\s*\S$/, ''), group: 'zodiac', d: v.d() }])),
};
