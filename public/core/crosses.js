// Faith crosses to cut from wood: budded, pattée, trefoil, Celtic-style, ornate fretwork, word crosses,
// a 'Jesus' cross, and scene crosses (first communion, Bible story, Christmas) plus a standing cross.
// Every drawing here is our own, built in code from simple shapes; nothing is traced from pictures.
// Each cross is composed on a fine grid (wood added, windows cut away), floating bits are joined with
// short wood bridges, and the result is traced once into one exact cut outline with its holes.
import { circleD, ellipseD, roundRectD, moveD, parsePath, transformCmds, cmdsToD } from './geom.js';
import { and, andNot, or, erode, dilate, open, components } from './mask.js';
import { bboxOf, FONTS } from './text.js';
import { compose, FIG } from './xtrees.js';

export const CROSS_STYLES = {
  ornate: 'Ornate hanging cross with scrolls',
  budded: 'Budded cross',
  pattee: 'Flared (pattée) cross',
  trefoil: 'Trefoil cross',
  celtic: 'Celtic-style ring cross',
  double: 'Double outline cross (engraved line inside)',
  word: 'Word cross (one word across, one down)',
  jesus: '"Jesus" cross with a flowing line',
  communion: 'First communion cross (dove, child, chalice, Bible, church)',
  bible: 'Bible story cross (rays, last supper, prayer, three crosses)',
  xmas: 'Christmas fretwork cross (star, bow, holly, stable)',
  standing: 'Standing cross with praying hands and a dove',
  celticdove: 'Celtic cross with a dove, on a stand',
  nativity: 'Nativity cross (star, stable, wise men)',
};
export const CROSS_HOW = {
  hang: 'Hang (loop at the top)',
  stand: 'Stand (tab into a slotted base)',
  wall: 'Wall (two screw holes)',
  plain: 'Plain (no fixing)',
};
const SCENE = { communion: 1, bible: 1, xmas: 1 };

// ---------------------------------------------------------------- drawing helpers (mm or box units, y down)
const f = v => +v.toFixed(2);
const TAU = Math.PI * 2;
const poly = pts => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
const rect = (x0, y0, x1, y1) => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
const disc = (x, y, r, n = 24) => poly(Array.from({ length: n }, (_, i) => [x + r * Math.cos(TAU * i / n), y + r * Math.sin(TAU * i / n)]));
function starPts(cx, cy, R, r = R * 0.42, n = 5, a0 = -Math.PI / 2) {
  const p = [];
  for (let i = 0; i < 2 * n; i++) { const a = a0 + Math.PI * i / n, q = i % 2 ? r : R; p.push([cx + q * Math.cos(a), cy + q * Math.sin(a)]); }
  return p;
}
const star = (cx, cy, R, r, n, a0) => poly(starPts(cx, cy, R, r, n, a0));
function bethStar(cx, cy, R) {
  const p = [];
  for (let i = 0; i < 16; i++) {
    const a = -Math.PI / 2 + Math.PI * i / 8;
    const q = i % 2 ? R * 0.17 : (i % 4 === 0 ? (i === 8 ? R * 1.3 : R) : R * 0.52);
    p.push([cx + q * Math.cos(a), cy + q * Math.sin(a)]);
  }
  return poly(p);
}
function bez(p0, p1, p2, p3, n = 24) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
  }
  return out;
}
function spiral(cx, cy, r0, r1, a0, turns, dir = 1, n = 60) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = a0 + dir * t * turns * TAU, r = r0 + (r1 - r0) * Math.pow(t, 0.8);
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return out;
}
function stroke(pts, w0, w1 = w0, cap = true) {
  const ds = [], n = pts.length;
  let L = 0; const acc = [0];
  for (let i = 1; i < n; i++) { L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); acc.push(L); }
  const wAt = i => w0 + (w1 - w0) * (L ? acc[i] / L : 0);
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    const l = Math.hypot(x1 - x0, y1 - y0) || 1e-6, nx = -(y1 - y0) / l, ny = (x1 - x0) / l;
    const a = wAt(i) / 2, b = wAt(i + 1) / 2;
    ds.push(poly([[x0 + nx * a, y0 + ny * a], [x1 + nx * b, y1 + ny * b], [x1 - nx * b, y1 - ny * b], [x0 - nx * a, y0 - ny * a]]));
    if (i > 0 || cap) ds.push(disc(x0, y0, a, 14));
  }
  if (cap) ds.push(disc(pts[n - 1][0], pts[n - 1][1], wAt(n - 1) / 2, 14));
  return ds;
}
// closed shape along a curve, widest at 35%, pointed at the tip
function leafAlong(pts, wMax, at = 0.35) {
  const n = pts.length, L = [], R = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[Math.min(n - 1, i + 1)], o = pts[Math.max(0, i - 1)];
    const dx = q[0] - o[0], dy = q[1] - o[1], l = Math.hypot(dx, dy) || 1;
    const t = i / (n - 1), w = wMax * (t < at ? 0.35 + 0.65 * t / at : Math.pow((1 - t) / (1 - at), 0.8)) / 2;
    L.push([p[0] - dy / l * w, p[1] + dx / l * w]); R.push([p[0] + dy / l * w, p[1] - dx / l * w]);
  }
  return poly([...L, ...R.reverse()]);
}
const xform = (ds, m) => ds.map(d => cmdsToD(transformCmds(parsePath(d), m)));
const flipX = (ds, cx = 50) => xform(ds, [-1, 0, 0, 1, 2 * cx, 0]);
const mirrorPts = (pts, cx = 50) => pts.map(([x, y]) => [2 * cx - x, y]);
// a holly leaf from p0 (stalk) to p1 (tip), with spiky edges
function hollyLeaf(p0, p1, w, spikes = 4) {
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
  const side = s => {
    const pts = [];
    const n = spikes * 2;
    for (let i = 0; i <= n; i++) {
      const t = 0.08 + 0.84 * i / n, base = w / 2 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.05)), 0.6);
      const q = i % 2 ? base * 0.72 : base * 1.12;
      pts.push([p0[0] + ux * L * t + nx * q * s, p0[1] + uy * L * t + ny * q * s]);
    }
    return pts;
  };
  return poly([p0, ...side(1), p1, ...side(-1).reverse()]);
}

// ---------------------------------------------------------------- motif drawings (our own, about a 100 x 100 box)
const DRAW = {
  dove2() { // flying to the right, wings raised
    const add = [
      leafAlong(bez([14, 66], [34, 70], [56, 64], [76, 50]), 24),
      disc(77, 47, 8.5), poly([[83, 43.5], [96, 47], [83, 51]]),
      poly([[22, 62], [2, 52], [0, 62], [3, 74], [24, 72]]),
      leafAlong(bez([42, 58], [40, 38], [32, 22], [14, 8]), 24),
      leafAlong(bez([50, 60], [54, 38], [62, 22], [78, 6]), 26),
    ];
    const sub = [disc(79, 45, 1.8),
      ...stroke(bez([44, 50], [40, 38], [34, 28], [26, 20], 10), 2.2),
      ...stroke(bez([53, 50], [56, 38], [61, 29], [68, 20], 10), 2.2),
      ...stroke([[8, 60], [18, 64]], 2), ...stroke([[6, 68], [18, 68]], 2)];
    return { add, sub };
  },
  doveDown() { // descending dove: head down, wings raised (the Holy Spirit)
    const wing = leafAlong(bez([45, 58], [30, 46], [14, 30], [3, 6]), 24, 0.3);
    const add = [
      leafAlong(bez([50, 18], [49, 36], [50, 56], [50, 72]), 24, 0.72),
      disc(50, 75, 8.5), poly([[46.5, 81], [50, 94], [53.5, 81]]),
      poly([[44, 24], [35, 3], [50, 10], [65, 3], [56, 24]]),
      wing, ...flipX([wing]),
    ];
    const fl = [bez([40, 50], [30, 42], [22, 32], [14, 20], 10), bez([42, 58], [32, 54], [22, 46], [12, 34], 10)];
    const sub = [disc(46.6, 74, 1.5), disc(53.4, 74, 1.5), ...fl.flatMap(q => [...stroke(q, 2.1), ...stroke(mirrorPts(q), 2.1)]), ...stroke([[50, 12], [50, 20]], 1.8)];
    return { add, sub };
  },
  child(veil = true) { // kneeling and praying, facing right
    const add = [
      disc(61, 22, 9), rect(57, 28, 64, 34),
      poly([[50, 32], [66, 32], [70, 46], [70, 62], [88, 76], [93, 92], [24, 92], [28, 82], [40, 70], [44, 50]]),
      ...stroke([[62, 39], [71, 47], [74, 41]], 6),
      leafAlong(bez([73, 44], [75, 36], [76, 28], [74, 19]), 8),
    ];
    if (veil) add.push(leafAlong(bez([58, 12], [44, 16], [36, 42], [28, 80]), 20), 'M53 14C56 9 64 9 67 14C62 12 57 12 53 14Z');
    else add.push(leafAlong(bez([62, 13], [50, 13], [47, 24], [49, 34]), 13));
    const sub = [...stroke(bez([45, 74], [56, 74], [66, 78], [74, 86], 10), 2.2)];
    if (veil) sub.push(...stroke(bez([56, 14], [52, 20], [52, 28], [56, 34], 8), 1.8));
    return { add, sub };
  },
  pray() { // kneeling adult, arms raised to heaven, facing right
    const add = [
      disc(58, 20, 8.2), rect(54.5, 26, 61, 32),
      leafAlong(bez([60, 13], [49, 13], [46, 24], [48, 34]), 12),
      poly([[46, 30], [62, 30], [65, 44], [62, 58], [47, 58], [44, 44]]),
      ...stroke([[61, 35], [72, 30], [79, 12]], 6),
      leafAlong(bez([78, 15], [80, 9], [81, 4], [82, 0]), 8),
      poly([[44, 54], [63, 54], [84, 70], [88, 82], [86, 92], [26, 92], [30, 80], [42, 70]]),
    ];
    const sub = [...stroke(bez([44, 76], [56, 74], [70, 78], [82, 88], 10), 2.2), ...stroke([[56, 36], [52, 54]], 1.8)];
    return { add, sub };
  },
  chalice() {
    const add = [
      disc(50, 27, 16),
      'M27 40C27 58 39 67 50 67C61 67 73 58 73 40Z', rect(25, 38.5, 75, 43.5),
      rect(46, 64, 54, 84), ellipseD(50, 74, 8, 4.5),
      poly([[42, 82], [58, 82], [67, 92], [33, 92]]), roundRectD(30, 90, 70, 96, 2),
    ];
    const sub = [rect(48, 15, 52, 36), rect(42, 21, 58, 25), rect(48.4, 47, 51.6, 60), rect(44, 51, 56, 54)];
    return { add, sub };
  },
  ihs() { // the IHS monogram with a cross over the H
    const serif = (x0, x1, y) => rect(x0 - 3, y, x1 + 3, y + 5);
    const add = [
      rect(10, 34, 19, 82), serif(10, 19, 31), serif(10, 19, 80),
      rect(31, 34, 40, 82), rect(53, 34, 62, 82), rect(38, 54, 55, 61), serif(31, 40, 31), serif(31, 40, 80), serif(53, 62, 31), serif(53, 62, 80),
      rect(44.5, 14, 48.5, 56), rect(38, 20, 55, 24),
      ...stroke([...bez([92, 38], [86, 29], [70, 30], [71, 43], 12), ...bez([71, 43], [72, 54], [91, 54], [91, 68], 12).slice(1), ...bez([91, 68], [91, 84], [72, 86], [68, 75], 12).slice(1)], 8.5),
    ];
    return { add, sub: [] };
  },
  grapes() {
    const add = [];
    [[34, [16, 30, 44, 58]], [47, [23, 37, 51]], [60, [23, 37, 51]], [73, [30, 44]], [86, [37]]].forEach(([y, xs]) => xs.forEach(x => add.push(disc(x, y, 8))));
    add.push(leafAlong(bez([40, 24], [50, 12], [62, 6], [78, 6]), 17, 0.4), ...stroke(bez([37, 28], [36, 18], [32, 12], [26, 8], 10), 3.6),
      ...stroke(spiral(20, 12, 6, 1, 0, 1.2, -1, 24), 2.6));
    const sub = [...stroke(bez([44, 21], [52, 13], [62, 9], [72, 8], 10), 1.6), disc(30, 34, 1.7), disc(37, 47, 1.7), disc(44, 60, 1.7)];
    return { add, sub };
  },
  wheat() {
    const add = [], stalks = [[[50, 98], [46, 70], [40, 40], [30, 14]], [[52, 98], [52, 68], [54, 40], [56, 8]], [[54, 98], [60, 70], [68, 42], [80, 16]]];
    for (const s of stalks) {
      const pts = bez(s[0], s[1], s[2], s[3], 40);
      add.push(...stroke(pts, 3.2));
      for (let i = 0; i < 6; i++) {
        const t = 0.62 + i * 0.06, j = Math.round(t * 40), p = pts[j], q = pts[Math.min(40, j + 2)];
        const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy);
        for (const sd of [-1, 1]) {
          const tip = [p[0] + (dx / l) * 8 + sd * (-dy / l) * 5.5, p[1] + (dy / l) * 8 + sd * (dx / l) * 5.5];
          add.push(leafAlong([[p[0], p[1]], [(p[0] + tip[0]) / 2, (p[1] + tip[1]) / 2], tip], 5.6, 0.5));
        }
      }
      const tp = pts[40], tq = pts[37]; add.push(leafAlong([tq, tp, [tp[0] + (tp[0] - tq[0]) * 2, tp[1] + (tp[1] - tq[1]) * 2]], 5, 0.4));
    }
    add.push(leafAlong(bez([52, 84], [40, 76], [32, 70], [24, 72]), 6), leafAlong(bez([54, 80], [66, 72], [74, 68], [82, 70]), 6));
    return { add, sub: [] };
  },
  bible() {
    const add = ['M50 40C40 30 22 28 8 32L8 80C22 76 40 78 50 86Z', 'M50 40C60 30 78 28 92 32L92 80C78 76 60 78 50 86Z',
      'M50 86C40 79 22 78 4 82L4 88C22 84 40 86 50 93C60 86 78 84 96 88L96 82C78 78 60 79 50 86Z',
      poly([[48, 88], [52, 88], [53, 100], [50, 97], [47, 100]])];
    const sub = [...stroke([[50, 49], [50, 80]], 1.8),
      rect(25, 43, 29.5, 70), rect(18.5, 50, 36, 54),
      ...[48, 59, 70].flatMap(y => stroke(bez([59, y], [66, y - 3], [77, y - 3], [84, y - 1], 8), 2.4))];
    return { add, sub };
  },
  church() {
    const add = [rect(14, 52, 70, 92), poly([[9, 54], [42, 30], [75, 54]]), rect(64, 28, 86, 92), poly([[61, 30], [75, 8], [89, 30]]),
      rect(73.4, -6, 76.6, 10), rect(69.5, -1.5, 80.5, 1.8), rect(2, 90, 98, 95)];
    const sub = [rect(35, 74, 47, 95), disc(41, 74, 6), disc(41, 61, 4),
      rect(72, 40, 78, 52), disc(75, 40, 3), rect(20, 64, 26, 76), disc(23, 64, 3), rect(56, 64, 62, 76), disc(59, 64, 3)];
    return { add, sub };
  },
  candle() {
    const add = [ellipseD(50, 90, 24, 5.5), rect(28, 84, 72, 90), rect(39, 34, 61, 86), disc(43, 35, 4), ...stroke([[57, 34], [58, 44]], 4),
      rect(49, 24, 51, 36), leafAlong(bez([50, 29], [42, 22], [45, 10], [50, 0]), 14, 0.3)];
    const sub = [leafAlong(bez([50, 24], [47, 20], [48, 15], [50, 11]), 4.6, 0.3), ...stroke([[45, 46], [45, 74]], 2.6)];
    return { add, sub };
  },
  crosses3() { // three crosses on a hill
    const add = ['M0 98C18 72 38 60 50 60C62 60 82 72 100 98Z',
      rect(46.5, 6, 53.5, 64), rect(34, 18, 66, 25),
      rect(21.5, 36, 26.5, 82), rect(13, 45, 35, 50), rect(73.5, 36, 78.5, 82), rect(65, 45, 87, 50)];
    const sub = [...stroke(bez([20, 90], [34, 80], [44, 78], [52, 80], 10), 2.2)];
    return { add, sub };
  },
  supper() { // the last supper: a long table with thirteen at it (wide drawing)
    const add = [rect(6, 54, 164, 61), rect(10, 60, 160, 71), rect(14, 70, 20, 88), rect(150, 70, 156, 88)];
    const sub = [];
    for (let i = 0; i < 13; i++) {
      const x = 15 + i * 11.6, c = i === 6, y = c ? 34 : 37 + (i % 2) * 1.6;
      add.push(disc(x, y, c ? 5.2 : 4.4), ellipseD(x, y + 15, c ? 6.4 : 5.6, 11), rect(x - 1.6, y, x + 1.6, y + 7));
      if (c) { add.push(disc(x, y, 9)); sub.push('M' + [...Array(25)].map((_, j) => { const a = Math.PI + Math.PI * j / 24; return `${f(x + 7.2 * Math.cos(a))} ${f(y + 7.2 * Math.sin(a))}`; }).join('L') + `L${f(x + 6)} ${f(y)}` + [...Array(25)].map((_, j) => { const a = -Math.PI * j / 24; return `L${f(x + 6 * Math.cos(a))} ${f(y + 6 * Math.sin(a))}`; }).join('') + 'Z'); }
    }
    sub.push(...[30, 60, 110, 140].map(x => rect(x, 63, x + 2, 71)));
    add.push(...stroke([[82, 50], [82, 54]], 4), ellipseD(82, 49, 3.5, 2.5), ellipseD(98, 52, 6, 2.6));
    return { add, sub };
  },
  rays() { // glory rays with a small cross at the centre
    const add = [disc(50, 50, 13)];
    for (let i = 0; i < 24; i++) {
      const a = TAU * i / 24, R = i % 2 ? 36 : 48, h = 0.06;
      add.push(poly([[50 + 12 * Math.cos(a - h), 50 + 12 * Math.sin(a - h)], [50 + R * Math.cos(a), 50 + R * Math.sin(a)], [50 + 12 * Math.cos(a + h), 50 + 12 * Math.sin(a + h)]]));
    }
    const sub = ['M' + [...Array(30)].map((_, j) => { const a = TAU * j / 30; return `${f(50 + 9.5 * Math.cos(a))} ${f(50 + 9.5 * Math.sin(a))}`; }).join('L') + 'Z'];
    return { add: [...add], sub, after: [rect(48.3, 42, 51.7, 58), rect(44, 46.5, 56, 49.9)] };
  },
  hands() { // praying hands seen from the side, with sleeves
    const add = [
      'M34 78C30 64 28 50 32 38C34 26 40 12 48 4C52 1 56 4 56 9C58 22 62 32 64 40C70 44 72 52 68 58C66 64 64 70 62 78Z',
      'M31 75L65 75C68 84 71 92 74 100L22 100C25 92 28 84 31 75Z',
    ];
    const sub = [...stroke(bez([50, 11], [44, 22], [40, 32], [38, 42], 10), 1.5), ...stroke(bez([52, 18], [47, 28], [44, 38], [43, 48], 10), 1.5),
      ...stroke(bez([60, 41], [63, 46], [63, 52], [61, 58], 8), 1.5), ...stroke(bez([54, 12], [55, 30], [57, 50], [56, 70], 12), 1.6),
      ...stroke([[30, 82], [66, 82]], 2)];
    return { add, sub };
  },
  handsLight() { // praying hands holding up a small cross
    const h = DRAW.hands();
    return { add: [...moveD(h.add, 0, 38), rect(49, 4, 54.5, 44), rect(40, 13, 63.5, 18.5)], sub: moveD(h.sub, 0, 38) };
  },
  olive() { // an olive branch, lying along x
    const pts = bez([2, 58], [30, 48], [62, 46], [98, 40], 40), add = [...stroke(pts, 3.2, 2)], sub = [];
    for (let i = 3; i < 39; i += 5) {
      const p = pts[i], q = pts[i + 1], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy), sd = (i / 5) % 2 < 1 ? 1 : -1;
      const tip = [p[0] + dx / l * 9 + sd * -dy / l * 14, p[1] + dy / l * 9 + sd * dx / l * 14];
      add.push(leafAlong(bez(p, [p[0] + (tip[0] - p[0]) * 0.3, p[1] + (tip[1] - p[1]) * 0.3], [p[0] + (tip[0] - p[0]) * 0.7, p[1] + (tip[1] - p[1]) * 0.7], tip, 8), 6.5, 0.45));
    }
    add.push(ellipseD(40, 60, 4, 5.4), ellipseD(70, 54, 4, 5.4), ...stroke([[40, 50], [40, 55]], 1.8), ...stroke([[70, 46], [70, 49]], 1.8));
    return { add, sub };
  },
  holly() { // a holly sprig with three berries
    const add = [hollyLeaf([54, 54], [4, 34], 19, 5), hollyLeaf([52, 58], [16, 92], 17, 4), hollyLeaf([58, 50], [84, 6], 17, 4),
      disc(62, 58, 7.5), disc(74, 54, 7.5), disc(67, 68, 7.5)];
    const sub = [...stroke(bez([52, 54], [40, 49], [26, 44], [12, 38], 8), 1.5), ...stroke(bez([51, 60], [44, 70], [36, 78], [22, 86], 8), 1.5),
      ...stroke(bez([58, 50], [64, 40], [72, 26], [80, 14], 8), 1.5), disc(60, 56, 1.8), disc(72, 52, 1.8), disc(65, 66, 1.8)];
    return { add, sub };
  },
  bow() {
    const loop = 'M50 44C36 24 6 18 6 38C6 56 34 52 50 44Z', hole = 'M44 43C34 32 15 29 15 39C15 48 32 47 44 43Z';
    const add = [loop, ...flipX([loop]), disc(50, 44, 8),
      leafAlong(bez([47, 48], [42, 62], [36, 76], [28, 92]), 11, 0.2), leafAlong(bez([53, 48], [58, 62], [64, 76], [72, 92]), 11, 0.2)];
    const sub = [hole, ...flipX([hole])];
    return { add, sub };
  },
  stable() { // a stable with the baby in the manger and the star above
    const add = [rect(2, 88, 98, 93), ...stroke([[3, 44], [50, 17], [97, 44]], 7.5), rect(9, 42, 16, 90), rect(84, 42, 91, 90),
      bethStar(50, 6, 11),
      poly([[28, 66], [72, 66], [64, 80], [36, 80]]), ...stroke([[31, 70], [44, 90]], 4), ...stroke([[69, 70], [56, 90]], 4),
      ellipseD(54, 62, 15, 5.5), disc(37, 60, 6), disc(37, 60, 10)];
    const sub = ['M' + [...Array(19)].map((_, j) => { const a = Math.PI + Math.PI * j / 18; return `${f(37 + 8.6 * Math.cos(a))} ${f(60 + 8.6 * Math.sin(a))}`; }).join('L') + 'L44.6 60' + [...Array(19)].map((_, j) => { const a = -Math.PI * j / 18; return `L${f(37 + 7.4 * Math.cos(a))} ${f(60 + 7.4 * Math.sin(a))}`; }).join('') + 'Z',
      ...stroke([[30, 72], [70, 72]], 1.8)];
    return { add, sub };
  },
  scrolls() { // a fretwork pair of scrolls meeting at a heart
    const sp = spiral(28, 50, 18, 3, 0, 1.15, -1, 50), add = [...stroke(sp, 4.2, 3.2), ...stroke(mirrorPts(sp), 4.2, 3.2), disc(50, 52, 5), poly([[44, 50], [56, 50], [50, 62]])];
    add.push(...stroke([[46, 50], [54, 50]], 4));
    return { add, sub: [] };
  },
  tree() {
    const add = [poly([[50, 6], [70, 36], [30, 36]]), poly([[50, 22], [77, 58], [23, 58]]), poly([[50, 40], [84, 84], [16, 84]]), rect(44, 82, 56, 96), star(50, 6, 7, 3)];
    return { add, sub: [] };
  },
  budCross() { return crossDrawing('budded'); },
  patCross() { return crossDrawing('pattee'); },
  celtCross() { return crossDrawing('celtic'); },
};
function crossDrawing(kind) { const b = BODY[kind](); return { add: b.add, sub: b.sub || [] }; }

// motif keys for the shape library (group faith2): lazy, traced once when first used
const motifCache = new Map();
function motif(label, fn) {
  const m = { label, group: 'faith2' };
  Object.defineProperty(m, 'd', { enumerable: true, get() {
    if (!motifCache.has(fn)) {
      const { add, sub, after } = fn();
      const c = compose([{ add }, { sub: sub || [] }, { add: after || [] }], { pad: 1, res: 7, bridge: 2, minIsland: 0.6 });
      const k = 100 / Math.max(c.w, c.h);
      motifCache.set(fn, moveD([c.d], (100 - c.w * k) / 2, (100 - c.h * k) / 2, k));
    }
    return motifCache.get(fn);
  } });
  return m;
}
export const CROSS_MOTIFS = {
  prayingHands: motif('Praying hands', DRAW.hands),
  prayingChild: motif('Praying child with veil', () => DRAW.child(true)),
  prayingFigure: motif('Kneeling, praying figure', DRAW.pray),
  chaliceHost: motif('Chalice with host', DRAW.chalice),
  ihs: motif('IHS monogram with cross', DRAW.ihs),
  grapesWheat: motif('Grapes and wheat', () => { const g = DRAW.grapes(), w = DRAW.wheat(); return { add: [...g.add, ...moveD(w.add, 48, 0)], sub: g.sub }; }),
  openBible: motif('Open Bible', DRAW.bible),
  church2: motif('Church with tower', DRAW.church),
  candle2: motif('Candle', DRAW.candle),
  threeCrosses: motif('Three crosses on a hill', DRAW.crosses3),
  lastSupper: motif('Last supper table', DRAW.supper),
  glory: motif('Glory rays with a cross', DRAW.rays),
  dove2: motif('Dove flying', DRAW.dove2),
  doveDown: motif('Dove descending', DRAW.doveDown),
  hollySprig: motif('Holly sprig', DRAW.holly),
  oliveBranch: motif('Olive branch', DRAW.olive),
  bow2: motif('Bow', DRAW.bow),
  stable2: motif('Nativity stable', DRAW.stable),
  budCross: motif('Budded cross', DRAW.budCross),
  pateeCross: motif('Flared cross', DRAW.patCross),
  celticCross: motif('Celtic-style ring cross', DRAW.celtCross),
};
export const CROSS_GROUP = { faith2: 'Faith: crosses and scenes' };

// ---------------------------------------------------------------- cross bodies (units: the cross is 100 tall, x centred on 0)
// end frame: u runs outward along the arm, v across it
const ENDS = (g) => ({ top: { p: [0, 0], d: [0, -1] }, left: { p: [-g.wb, g.barY], d: [-1, 0] }, right: { p: [g.wb, g.barY], d: [1, 0] }, bottom: { p: [0, 100], d: [0, 1] } });
const at = e => (u, v) => [e.p[0] + e.d[0] * u - e.d[1] * v, e.p[1] + e.d[1] * u + e.d[0] * v];
const ptsAt = (e, pts) => pts.map(([u, v]) => at(e)(u, v));
// arms ending `inset` units short of each end
function latin(g, inset = 0, skipBottom = false) {
  const { s, barY, wb } = g;
  return [rect(-s, inset, s, skipBottom ? 100 : 100 - inset), rect(-wb + inset, barY - s, wb - inset, barY + s)];
}
const endList = (g, stand) => Object.entries(ENDS(g)).filter(([k]) => !(stand && k === 'bottom')).map(([, e]) => e);

const BODY = {
  budded(stand) {
    const g = { s: 5.6, barY: 30, wb: 33 };
    const add = latin(g, 6, stand);
    for (const e of endList(g, stand)) {
      const A = at(e);
      add.push(disc(...A(-6.2, 0), 6.2), disc(...A(-13.6, 7.6), 4.8), disc(...A(-13.6, -7.6), 4.8), poly(ptsAt(e, [[-15, -5], [-9, 0], [-15, 5]])));
    }
    return { g, add };
  },
  pattee(stand) {
    const g = { s: 4.2, barY: 30, wb: 31 };
    const add = [disc(0, g.barY, 5.4)];
    for (const [k, e] of Object.entries(ENDS(g))) {
      const len = k === 'top' ? g.barY : k === 'bottom' ? 100 - g.barY : g.wb, hw1 = k === 'bottom' ? 13 : 11.5;
      const side = sg => bez([-len, sg * g.s], [-len * 0.4, sg * g.s * 1.05], [-len * 0.12, sg * hw1 * 0.7], [0, sg * hw1], 16);
      const endC = (stand && k === 'bottom') ? [[0, hw1], [0, -hw1]] : bez([0, hw1], [-3.2, hw1 * 0.35], [-3.2, -hw1 * 0.35], [0, -hw1], 12);
      add.push(poly(ptsAt(e, [...side(1), ...endC.slice(1, -1), ...side(-1).reverse()])));
    }
    return { g, add };
  },
  trefoil(stand) {
    const g = { s: 5.4, barY: 30, wb: 33 };
    const add = latin(g, 8, stand), sub = [];
    for (const e of endList(g, stand)) {
      const A = at(e);
      add.push(disc(...A(-6.6, 0), 6.6), disc(...A(-11.5, 6.4), 5.6), disc(...A(-11.5, -6.4), 5.6), poly(ptsAt(e, [[-17, -6], [-8, -6], [-6, 0], [-8, 6], [-17, 6]])));
      sub.push(disc(...A(-6.8, 0), 1.9, 16), disc(...A(-11.8, 6.8), 1.6, 16), disc(...A(-11.8, -6.8), 1.6, 16));
    }
    for (const [dx, dy] of [[0, -1.9], [0, 1.9], [-1.9, 0], [1.9, 0]]) sub.push(disc(dx, g.barY + dy, 1.9, 16));
    return { g, add, sub };
  },
  celtic(stand, reserve = {}) {
    const g = { s: 5.8, barY: 33, wb: 31 };
    const add = latin(g, 0, stand), sub = [];
    for (const e of endList(g, stand)) add.push(poly(ptsAt(e, [[-7, -g.s], [0, -g.s - 2.2], [0, g.s + 2.2], [-7, g.s]])));
    const R1 = 20, R0 = 15.8, c = [0, g.barY];
    add.push(`M${R1} ${g.barY}` + ringPath(0, g.barY, R1, R0));
    const dia = (x, y, a, b) => poly([[x, y - b], [x + a, y], [x, y + b], [x - a, y]]);
    sub.push(dia(0, 7 + (reserve.top ? 3 : 0), 2.4, 3.6), dia(-25.8, g.barY, 3.6, 2.4), dia(25.8, g.barY, 3.6, 2.4));
    const yEnd = 100 - (reserve.bot || 0);
    for (let y = 61; y < yEnd - 6; y += 11) sub.push(dia(0, y, 2.4, 3.6));
    sub.push(rect(-1.1, g.barY - 7, 1.1, g.barY + 7), rect(-7, g.barY - 1.1, 7, g.barY + 1.1));
    for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) sub.push(disc(c[0] + dx * 10.8, c[1] + dy * 10.8, 1.5, 14));
    return { g, add, sub };
  },
  plain(stand) {
    const g = { s: 9.6, barY: 28, wb: 35 };
    const add = [roundRectD(-g.s, 0, g.s, 100, 2.4), roundRectD(-g.wb, g.barY - g.s, g.wb, g.barY + g.s, 2.4)];
    return { g, add };
  },
  ornate(stand) {
    const g = { s: 7.4, barY: 30, wb: 33 };
    const add = latin(g, 10, stand), sub = [];
    for (const e of endList(g, stand)) {
      add.push(leafAlong(ptsAt(e, bez([-13, 0], [-9, 0], [-4, 0], [0, 0], 10)), 12, 0.45));
      for (const sg of [1, -1]) add.push(leafAlong(ptsAt(e, bez([-14, sg * 3], [-11, sg * 13], [-4, sg * 15.5], [-3, sg * 9.5], 16)), 7, 0.4));
      add.push(poly(ptsAt(e, [[-15, -g.s], [-9.5, -5.5], [-9.5, 5.5], [-15, g.s]])));
      sub.push(leafAlong(ptsAt(e, bez([-9.5, 0], [-7, 0], [-5, 0], [-2.6, 0], 8)), 3.6, 0.4));
      for (const sg of [1, -1]) sub.push(disc(...at(e)(-7.6, sg * 10.6), 1.5, 14));
    }
    return { g, add, sub };
  },
  scene(stand) {
    const g = { s: 12, barY: 27, wb: 35 };
    const add = latin(g, 0, stand);
    for (const e of endList(g, stand)) add.push(roundRectD(...rectUV(e, -5, 0, -g.s - 1.6, g.s + 1.6), 1.2));
    return { g, add };
  },
  standing(stand) {
    const g = { s: 10.5, barY: 28, wb: 33 };
    const add = latin(g, 0, stand);
    for (const e of endList(g, stand)) add.push(roundRectD(...rectUV(e, -4.5, 0, -g.s - 1.5, g.s + 1.5), 1.2));
    return { g, add };
  },
};
function rectUV(e, u0, u1, v0, v1) { const A = at(e), a = A(u0, v0), b = A(u1, v1); return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; }
function ringPath(cx, cy, R1, R0) {
  const n = 48, o = [], i = [];
  for (let j = 0; j <= n; j++) { const a = TAU * j / n; o.push(`${f(cx + R1 * Math.cos(a))} ${f(cy + R1 * Math.sin(a))}`); i.push(`${f(cx + R0 * Math.cos(-a))} ${f(cy + R0 * Math.sin(-a))}`); }
  return 'L' + o.join('L') + 'Z' + `M${f(cx + R0)} ${f(cy)}L` + i.join('L') + 'Z';
}

// ---------------------------------------------------------------- text
const scriptOf = s => /[܀-ݏ]/.test(s) ? 'Syrc' : /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/.test(s) ? 'Arab' : 'Latn';
function fontFor(s, font) {
  const sc = scriptOf(s);
  if (FONTS[font] && FONTS[font].script === sc) return font;
  return sc === 'Syrc' ? 'syriac' : sc === 'Arab' ? 'amiri' : (FONTS[font] ? font : 'cinzel');
}
async function shapeText(ctx, s, font) {
  const r = await ctx.text(s, fontFor(s, font));
  return { d: r.d, b: r.bbox || bboxOf(r.d) };
}
// fit lines of text into a box (centred); rot90 turns it to read top to bottom
async function fitText(ctx, s, font, [x0, y0, x1, y1], { rot90 = false, gap = 0.28 } = {}) {
  const lines = String(s).split('\n').map(l => l.trim()).filter(Boolean);
  if (!lines.length) return [];
  const sh = await Promise.all(lines.map(l => shapeText(ctx, l, font)));
  const lh = Math.max(...sh.map(r => r.b.h)), tw = Math.max(...sh.map(r => r.b.w));
  let ds = [], y = 0;
  sh.forEach(r => { ds.push(...moveD(r.d, -r.b.x0 - r.b.w / 2, y - r.b.y0 + (lh - r.b.h) / 2)); y += lh * (1 + gap); });
  const th = y - lh * gap;
  if (rot90) ds = xform(ds, [0, 1, -1, 0, 0, 0]); // (x, y) -> (-y, x)
  const bw = rot90 ? th : tw, bh = rot90 ? tw : th;
  const k = Math.min((x1 - x0) / bw, (y1 - y0) / bh);
  const b = bboxOf(ds);
  return moveD(ds, (x0 + x1) / 2 - (b.x0 + b.w / 2) * k, (y0 + y1) / 2 - (b.y0 + b.h / 2) * k, k);
}
// letters stacked one under another (for Latin words down the stem)
async function stackText(ctx, s, font, [x0, y0, x1, y1]) {
  const chars = [...String(s).replace(/\s+/g, '')];
  if (!chars.length) return [];
  const sh = await Promise.all(chars.map(c => shapeText(ctx, c, font)));
  const mh = Math.max(...sh.map(r => r.b.h)), mw = Math.max(...sh.map(r => r.b.w)), n = chars.length;
  const k = Math.min((x1 - x0) / mw, (y1 - y0) / (n * mh + (n - 1) * 0.36 * mh));
  const step = mh * k * 1.36, top = (y0 + y1) / 2 - (n * mh * k + (n - 1) * 0.36 * mh * k) / 2;
  return sh.flatMap((r, i) => moveD(r.d, (x0 + x1) / 2 - (r.b.x0 + r.b.w / 2) * k, top + i * step + (mh - r.b.h) / 2 * k - r.b.y0 * k, k));
}

// letters set one by one in a row with a little air between them, so no wood between letters gets thin
async function rowText(ctx, s, font, [x0, y0, x1, y1]) {
  const chars = [...String(s).trim()];
  const sh = await Promise.all(chars.map(c => c === ' ' ? null : shapeText(ctx, c, font)));
  const mh = Math.max(...sh.filter(Boolean).map(r => r.b.h)), gap = mh * 0.12, sp = mh * 0.4;
  let x = 0; const ds = [];
  sh.forEach(r => { if (!r) { x += sp; return; } ds.push(...moveD(r.d, x - r.b.x0, 0)); x += r.b.w + gap; });
  const b = bboxOf(ds), k = Math.min((x1 - x0) / b.w, (y1 - y0) / b.h);
  return moveD(ds, (x0 + x1) / 2 - (b.x0 + b.w / 2) * k, (y0 + y1) / 2 - (b.y0 + b.h / 2) * k, k);
}

// thicken every thin neck (under 2 mm) that holds two larger areas of wood together
function strengthen(m, C) {
  const { W, H, res } = C;
  for (let round = 0; round < 5; round++) {
    const op = open(m, W, H, 1.02 * res), big = components(op, W, H), minA = 1.5 * res * res;
    const isBig = l => l && big.areas[l] > minA;
    let nBig = 0; for (let l = 1; l <= big.n; l++) if (big.areas[l] > minA) nBig++;
    if (nBig <= 1) break;
    const thin = andNot(m, op), tc = components(thin, W, H), touch = Array.from({ length: tc.n + 1 }, () => new Set());
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, l = tc.labels[i]; if (!l) continue;
      for (const j of [i - 1, i + 1, i - W, i + W]) { const bl = big.labels[j]; if (isBig(bl)) touch[l].add(bl); }
    }
    const weak = new Uint8Array(W * H); let any = false;
    for (let i = 0; i < W * H; i++) { const l = tc.labels[i]; if (l && touch[l].size > 1) { weak[i] = 1; any = true; } }
    if (!any) break;
    m = or(m, dilate(weak, W, H, (0.8 + 0.15 * round) * res));
  }
  return m;
}

// ---------------------------------------------------------------- placing a drawing in a box (mm)
function fitArt(art, [x0, y0, x1, y1], align = 'center', overlap = 0.6) {
  const b = bboxOf(art.add);
  const k = Math.min((x1 - x0) / b.w, (y1 - y0) / b.h);
  const dx = (x0 + x1) / 2 - (b.x0 + b.w / 2) * k;
  const dy = align === 'bottom' ? y1 + overlap - (b.y0 + b.h) * k : align === 'top' ? y0 - overlap - b.y0 * k : (y0 + y1) / 2 - (b.y0 + b.h / 2) * k;
  const mv = ds => moveD(ds || [], dx, dy, k);
  return { add: mv(art.add), sub: mv(art.sub), after: mv(art.after) };
}
const inset = ([x0, y0, x1, y1], d) => [x0 + d, y0 + d, x1 - d, y1 - d];
const scaleR = (r, k) => r.map(v => v * k);
// a ribbon banner centred at (cx, cy)
function banner(cx, cy, w, h) {
  const n = h * 0.42;
  return poly([[cx - w / 2, cy - h / 2], [cx + w / 2, cy - h / 2], [cx + w / 2 - n, cy], [cx + w / 2, cy + h / 2], [cx - w / 2, cy + h / 2], [cx - w / 2 + n, cy]]);
}
// trace layers but keep the original coordinates
function traced(layers, opts) { const c = compose(layers, opts); return c.d ? moveD([c.d], -c.dx, -c.dy)[0] : ''; }

// ---------------------------------------------------------------- the cross
export async function crossParts(opts = {}, ctx = {}) {
  const style = CROSS_STYLES[opts.style] ? opts.style : 'budded';
  const o = { how: style === 'standing' ? 'stand' : 'hang', H: 150, word1: 'FAITH', word2: 'HOPE', name: '', font: '', t: 3, kerf: 0.1, ...opts, style };
  const how = CROSS_HOW[o.how] ? o.how : 'hang';
  if (style === 'celticdove') return celticDoveCross({ ...o, how: opts.how ? how : 'stand' }, ctx);
  if (style === 'nativity') return nativityCross({ ...o, how }, ctx);
  const notes = [], steps = [];
  const t = +o.t || 3, kerf = +o.kerf >= 0 ? +o.kerf : 0.1;
  const minH = SCENE[style] ? 200 : style === 'standing' || style === 'word' || style === 'jesus' ? 110 : 80;
  let H = +o.H || 150;
  if (H < minH) { H = minH; notes.push(`Height raised to ${minH} mm so the ${SCENE[style] ? 'little figures' : 'details'} stay strong enough to cut.`); }
  if (H > 360) { H = 360; notes.push('Height limited to 360 mm so the cross fits the 400 × 400 mm bed with its loop or stand.'); }
  const k = H / 100, S = ds => moveD(ds, 0, 0, k);
  const stand = how === 'stand';
  const name = String(o.name || '').trim();
  const wantBanner = !!name && !stand;
  const font = o.font || (style === 'jesus' ? 'dancing' : 'cinzel');

  // the body in units, then in mm
  const kind = SCENE[style] ? 'scene' : style === 'word' || style === 'jesus' ? 'plain' : style === 'double' ? 'pattee' : style;
  const reserveU = { top: how === 'wall' ? 7 / k : 0, bot: (how === 'wall' ? 9 / k : 0) + (wantBanner ? 0 : 0) };
  const body = BODY[kind](stand, reserveU);
  const g = { s: body.g.s * k, barY: body.g.barY * k, wb: body.g.wb * k };
  const layers = [{ add: S(body.add) }];
  const subs = S(body.sub || []);
  const eng = [];
  const b = Math.max(2.6, Math.min(4.2, H * 0.02)); // frame width around windows
  const bandH = Math.max(9, Math.min(18, H * 0.075));
  let bandY = 0.74 * H;

  // ---- style details
  if (style === 'ornate') {
    // lyre-shaped scroll windows along each arm and four petals at the centre
    const w = Math.max(1.5, 0.11 * g.s), s = g.s;
    for (const [kk, e] of Object.entries(ENDS(body.g))) {
      if (stand && kk === 'bottom') continue;
      const len = (kk === 'top' ? body.g.barY : kk === 'bottom' ? 100 - body.g.barY : body.g.wb) * k;
      const A = at({ p: [e.p[0] * k, e.p[1] * k], d: e.d });
      const u0 = -len + s + 1.5, u1 = -15.5 * k, nSeg = Math.max(1, Math.round((u1 - u0) / (s * 2.6)));
      const Ls = (u1 - u0) / nSeg;
      if (Ls < 6) continue;
      for (let i = 0; i < nSeg; i++) {
        const ua = u0 + i * Ls;
        for (const sg of [1, -1]) {
          const arc = bez([ua + 0.1 * Ls, sg * 0.2 * s], [ua + 0.22 * Ls, sg * 0.95 * s], [ua + 0.78 * Ls, sg * 0.95 * s], [ua + 0.9 * Ls, sg * 0.2 * s], 20).map(([u, v]) => A(u, v));
          subs.push(...stroke(arc, w), disc(...arc[0], w * 0.95, 14), disc(...arc[arc.length - 1], w * 0.95, 14));
        }
        const m = ua + Ls / 2, da = Math.min(0.17 * Ls, s * 0.4), db = Math.max(w * 0.9, 0.2 * s);
        subs.push(poly([A(m - da, 0), A(m, db), A(m + da, 0), A(m, -db)]));
      }
    }
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) subs.push(leafAlong(bez([dx * 0.22 * s, g.barY + dy * 0.22 * s], [dx * 0.4 * s, g.barY + dy * 0.4 * s], [dx * 0.6 * s, g.barY + dy * 0.6 * s], [dx * 0.8 * s, g.barY + dy * 0.8 * s], 8), 0.36 * s, 0.6));
  } else if (style === 'double') {
    subs.push(rect(-1.4 * k * 0.9, g.barY - 4.4 * k, 1.4 * k * 0.9, g.barY + 4.4 * k), rect(-4.4 * k, g.barY - 1.26 * k, 4.4 * k, g.barY + 1.26 * k));
  } else if (style === 'word') {
    const s = g.s, pad = Math.max(3, s * 0.18);
    const topY = g.barY - s;
    const w1 = o.word1 || 'FAITH', box1 = [-g.wb + pad * 1.6, g.barY - s + pad, g.wb - pad * 1.6, g.barY + s - pad];
    subs.push(...(scriptOf(w1) === 'Latn' ? await rowText(ctx, w1, font, box1) : await fitText(ctx, w1, font, box1)));
    const yb = (wantBanner ? bandY - bandH / 2 - 3 : H - pad * 1.5 - (how === 'wall' ? 10 : 0));
    const w2 = o.word2 || 'HOPE', box2 = [-s + pad, g.barY + s + pad * 1.2, s - pad, yb];
    subs.push(...(scriptOf(w2) === 'Latn' ? await stackText(ctx, w2, font, box2) : await fitText(ctx, w2, font, box2, { rot90: true })));
    // a small cross cut in the top arm, with the hanging hole above it
    const cy = how === 'hang' ? topY * 0.62 : topY * 0.5, ch = Math.min(topY * (how === 'hang' ? 0.5 : 0.7), s * 1.3), cw = Math.max(1.6, ch * 0.16);
    subs.push(rect(-cw / 2, cy - ch / 2, cw / 2, cy + ch / 2), rect(-ch * 0.36, cy - ch * 0.2 - cw / 2, ch * 0.36, cy - ch * 0.2 + cw / 2));
    if (how === 'hang') subs.push(circleD(0, Math.max(5, topY * 0.18), 2.3));
  } else if (style === 'jesus') {
    const s = g.s, pad = Math.max(2.2, s * 0.14);
    subs.push(...await fitText(ctx, o.word1 && opts.word1 !== undefined ? o.word1 : 'Jesus', font, [-g.wb + pad * 1.4, g.barY - s + pad * 0.9, g.wb - pad * 1.4, g.barY + s - pad * 0.9]));
    const y0 = g.barY + s + 4, y1 = (wantBanner ? bandY - bandH / 2 - 4 : H - 6 - (how === 'wall' ? 9 : 0)), A = s * 0.36, lw = Math.max(1.4, H * 0.009);
    const wave = [];
    for (let i = 0; i <= 60; i++) { const tt = i / 60; wave.push([A * Math.sin(tt * TAU * 1.5) * (0.35 + 0.65 * Math.sin(Math.PI * tt)), y0 + (y1 - y0) * tt]); }
    subs.push(...stroke(wave, lw, lw * 0.7));
    const hy = y1 + 1.2, hs = s * 0.3;
    subs.push(`M0 ${f(hy + hs * 1.1)}C${f(-hs * 1.6)} ${f(hy)} ${f(-hs * 0.9)} ${f(hy - hs * 0.9)} 0 ${f(hy - hs * 0.2)}C${f(hs * 0.9)} ${f(hy - hs * 0.9)} ${f(hs * 1.6)} ${f(hy)} 0 ${f(hy + hs * 1.1)}Z`);
  } else if (style === 'standing') {
    const s = g.s;
    const top = [-s, reserveU.top * k, s, g.barY - s], left = [-g.wb, g.barY - s, -s, g.barY + s], right = [s, g.barY - s, g.wb, g.barY + s];
    const stemEnd = wantBanner ? bandY - bandH / 2 - 1 : H - (how === 'wall' ? 9 : 0);
    const ol = DRAW.olive();
    const panels = [
      { r: top, art: DRAW.doveDown(), align: 'center' },
      { r: left, art: ol, align: 'center' },
      { r: right, art: { add: flipX(ol.add), sub: flipX(ol.sub) }, align: 'center' },
      { r: [-s, g.barY - s, s, g.barY + s], art: DRAW.rays(), align: 'center' },
      { r: [-s, g.barY + s, s, stemEnd], art: DRAW.handsLight(), align: 'bottom' },
    ];
    layers.push(...panelLayers(panels, b, H));
  } else if (SCENE[style]) {
    const s = g.s;
    const top = [-s, reserveU.top * k, s, g.barY - s], left = [-g.wb, g.barY - s, -s, g.barY + s], right = [s, g.barY - s, g.wb, g.barY + s], mid = [-s, g.barY - s, s, g.barY + s];
    const stemEnd = wantBanner ? bandY - bandH / 2 - 1 : H - (how === 'wall' ? 9 : 0);
    if (wantBanner) bandY = H - bandH / 2 - (how === 'wall' ? 12 : 5);
    const stem0 = g.barY + s, stemE = wantBanner ? bandY - bandH / 2 - 0.5 : stemEnd;
    const rows = (ws) => { const tot = ws.reduce((a, c) => a + c, 0); let y = stem0; return ws.map(w => { const r = [-s, y, s, y + (stemE - stem0) * w / tot]; y = r[3]; return r; }); };
    let panels;
    if (style === 'communion') {
      const [r1, r2, r3, r4] = rows([0.9, 1.45, 0.85, 1.0]);
      panels = [
        { r: top, art: DRAW.doveDown(), align: 'center' },
        { r: left, art: DRAW.grapes(), align: 'center' },
        { r: mid, art: DRAW.chalice(), align: 'bottom' },
        { r: right, art: DRAW.wheat(), align: 'center' },
        { r: r1, art: DRAW.ihs(), align: 'center' },
        { r: [r2[0], r2[1], r2[0] + (r2[2] - r2[0]) * 0.68, r2[3]], art: DRAW.child(true), align: 'bottom', cut: [r2[0], r2[1], r2[2], r2[3]] },
        { r: [r2[0] + (r2[2] - r2[0]) * 0.66, r2[1] + (r2[3] - r2[1]) * 0.3, r2[2], r2[3]], art: DRAW.candle(), align: 'bottom', noWin: true },
        { r: r3, art: DRAW.bible(), align: 'center' },
        { r: r4, art: DRAW.church(), align: 'bottom' },
      ];
    } else if (style === 'bible') {
      const [r1, r2] = rows([1.15, 1]);
      panels = [
        { r: top, art: DRAW.rays(), align: 'center' },
        { r: [left[0], left[1], right[2], right[3]], art: DRAW.supper(), align: 'bottom' },
        { r: r1, art: DRAW.pray(), align: 'bottom' },
        { r: r2, art: DRAW.crosses3(), align: 'bottom' },
      ];
    } else {
      const [r0, r1, r2] = rows([0.55, 1, 0.8]);
      const tr = DRAW.tree();
      panels = [
        { r: top, art: { add: [bethStar(50, 50, 40)] }, align: 'center' },
        { r: left, art: { add: flipX(DRAW.holly().add), sub: flipX(DRAW.holly().sub) }, align: 'center' },
        { r: mid, art: DRAW.bow(), align: 'center' },
        { r: right, art: DRAW.holly(), align: 'center' },
        { r: r0, art: DRAW.scrolls(), align: 'center' },
        { r: r1, art: DRAW.stable(), align: 'bottom' },
        { r: r2, art: { add: [...tr.add, ...moveD(tr.add, 52, 14, 0.86), ...moveD(tr.add, -40, 14, 0.86)] }, align: 'bottom' },
      ];
    }
    layers.push(...panelLayers(panels, b, H));
  }
  if (subs.length) layers.push({ sub: subs });

  // ---- name banner (when not on a base)
  if (wantBanner) {
    const bw = Math.min(g.wb * 2 * 0.98, g.s * 2 + Math.max(24, H * 0.2));
    layers.push({ add: [banner(0, bandY, bw, bandH)] });
  }
  // ---- fixings
  let hangAt = null;
  if (how === 'hang' && style !== 'word') {
    const R = Math.max(4.6, H * 0.03), r = Math.max(2.2, R * 0.46), cy = -R * 0.55;
    const dep = kind === 'pattee' ? 3.6 * k + 1.5 : 3;
    layers.push({ add: [circleD(0, cy, R), rect(-R * 0.55, cy, R * 0.55, dep)] }, { sub: [circleD(0, cy, r)] });
    hangAt = [0, cy];
  } else if (how === 'hang') hangAt = [0, 0];
  if (how === 'wall') {
    const topY = (style === 'pattee' || style === 'double' ? 6 : SCENE[style] || style === 'standing' ? 3.5 + 3.6 : 7) ;
    const ys = [Math.max(topY, 6.5), H - 7.5];
    const yTop = kind === 'budded' || kind === 'trefoil' || kind === 'ornate' ? Math.max(ys[0], 9 * k) : ys[0];
    const pts = [[0, yTop], [0, ys[1]]];
    if (kind === 'budded' || kind === 'trefoil' || kind === 'ornate') pts[1][1] = H - 9 * k;
    layers.push({ add: pts.map(([x, y]) => circleD(x, y, 4.6)) }, { sub: pts.map(([x, y]) => circleD(x, y, 2.1)) });
    notes.push('Two 4.2 mm screw holes, one in the top arm and one low in the stem. Small round-head screws (3.5 mm) suit them.');
  }
  // ---- the stand: steps under the stem and a tab
  let tabW = 0;
  if (stand) {
    const sw = (kind === 'pattee' ? 13 * k : g.s) * 2;
    const w1 = sw + 8, w2 = sw + 18, sh = Math.max(4.5, H * 0.03);
    tabW = w2 - 10;
    layers.push({ add: [roundRectD(-w1 / 2, H - 1, w1 / 2, H + sh, 1), roundRectD(-w2 / 2, H + sh - 0.5, w2 / 2, H + 2 * sh, 1), rect(-tabW / 2, H + 2 * sh - 0.5, tabW / 2, H + 2 * sh + t)] });
  }

  // ---- compose the main piece
  const raw0 = compose(layers, { bridge: Math.max(2.4, Math.min(3, H * 0.014)) });
  const fix = compose([{ add: [raw0.d] }, { fn: (m, C) => strengthen(C.raster([raw0.d]), C) }], { smooth: 0.15, pad: 2 });
  const main = { ...fix, dx: raw0.dx + fix.dx, dy: raw0.dy + fix.dy };
  const parts = [];
  const mainPart = { name: 'cross', label: CROSS_STYLES[style].split(' (')[0], w: f(main.w), h: f(main.h), cut: [main.d], main: true };
  if (hangAt) mainPart.hang = [f(hangAt[0] + main.dx), f(hangAt[1] + main.dy)];
  if (style === 'double') {
    const gap = Math.max(2.4, H * 0.017), lw = Math.max(0.6, H * 0.004);
    const ring = compose([{ add: [main.d] }, { fn: (m, C) => andNot(erode(m, C.W, C.H, gap * C.res), erode(m, C.W, C.H, (gap + lw) * C.res)) }], { connect: false, minIsland: 0.3, pad: 1 });
    if (ring.d) eng.push(...moveD([ring.d], -ring.dx, -ring.dy));
  }
  if (wantBanner) {
    const bw = Math.min(g.wb * 2 * 0.98, g.s * 2 + Math.max(24, H * 0.2)), n = bandH * 0.42;
    const txt = await fitText(ctx, name, o.nameFont || font, [-bw / 2 + n + 1.5, bandY - bandH / 2 + 1.6, bw / 2 - n - 1.5, bandY + bandH / 2 - 1.6], { gap: 0.18 });
    eng.push(...moveD(txt, main.dx, main.dy));
  }
  if (eng.length) mainPart.eng = eng;
  parts.push(mainPart);

  if (stand) {
    const slotW = f(t + kerf), slotL = f(tabW + 0.3);
    const long = name.length > 14 || (name.includes('\n') && name.split('\n').some(l => l.length > 12));
    const oval = o.base === 'oval' || (o.base !== 'round' && long);
    const D = Math.max(64, slotL + 26, Math.min(150, H * 0.45));
    const rx = oval ? Math.max(D / 2 * 1.4, slotL / 2 + 14) : Math.max(D / 2, slotL / 2 + 12), ry = oval ? D / 2 * 0.9 : rx;
    const sy = -ry * 0.22;
    const c = compose([{ add: [ellipseD(0, 0, rx, ry)] }, { sub: [rect(-slotL / 2, sy - slotW / 2, slotL / 2, sy + slotW / 2)] }], { connect: false });
    const beng = [];
    const li = Math.max(2.4, rx * 0.06), lw = 0.7;
    const ringD = traced([{ add: [ellipseD(0, 0, rx - li, ry - li)] }, { sub: [ellipseD(0, 0, rx - li - lw, ry - li - lw)] }], { connect: false, minIsland: 0.2, pad: 1 });
    if (ringD) beng.push(ringD);
    if (name) {
      const yA = sy + slotW / 2 + 4, yB = ry - li - 3.5, half = Math.sqrt(Math.max(0, 1 - Math.pow((yA + yB) / 2 / ry, 2))) * rx * 0.86;
      beng.push(...await fitText(ctx, name, o.nameFont || font, [-half, yA, half, yB], { gap: 0.2 }));
    } else if (style === 'communion' || style === 'standing') {
      const yA = sy + slotW / 2 + 4, yB = ry - li - 4;
      const dv = fitArt(DRAW.dove2(), [-rx * 0.25, yA, rx * 0.25, yB]);
      beng.push(...dv.add);
    }
    parts.push({ name: 'base', label: oval ? 'Oval base' : 'Round base', w: f(c.w), h: f(c.h), cut: [c.d], eng: moveD(beng, c.dx, c.dy) });
    notes.push(`${oval ? 'Oval' : 'Round'} base ${Math.round(rx * 2)}${oval ? ' × ' + Math.round(ry * 2) : ''} mm with a ${slotW} × ${slotL} mm slot for the cross's tab (wood ${t} mm + kerf ${kerf} mm).`);
  }

  // ---- notes and steps
  notes.push(`Cut from ${t} mm plywood or MDF. Every wood link is at least 2 mm wide.`);
  if (SCENE[style] || style === 'standing' || style === 'ornate') notes.push('The pictures are wood inside cut-through windows: they read best against a light wall, a window or a coloured backing.');
  if (style === 'word') notes.push('The letters are cut through like a stencil; the middles of letters such as A, O and R hang on small bridges.');
  if (style === 'double') notes.push('Engrave first (the line inside the edge), then cut.');
  if (name && !stand) notes.push('The name is engraved on the ribbon across the stem.');
  if (name && stand) notes.push('The name is engraved on the front of the base.');
  steps.push(eng.length || (parts[1]?.eng?.length) ? 'Engrave first, then cut the outline and windows.' : 'Cut the cross' + (stand ? ' and the base.' : '.'), 'Sand off burn marks with fine paper; a soft brush clears the small windows.');
  if (stand) steps.push(`Push the tab under the steps into the slot in the base until the steps sit flat. A drop of wood glue makes it permanent.`);
  if (how === 'hang') steps.push(style === 'word' ? 'Thread a ribbon or cord through the hole at the top to hang it.' : 'Thread a ribbon or cord through the loop at the top to hang it.');
  if (how === 'wall') steps.push('Hold the cross level on the wall, mark both holes, and fix it with two small screws.');
  steps.push('Optional: stain, paint or oil before hanging; gold or white paint suits a first communion or Christmas.');
  return { parts, notes, steps, sizeText: `${Math.round(main.w)} × ${Math.round(main.h)} mm cross` };
}

// windows (each panel inside the frame) and the drawings in them, as composer layers
function panelLayers(panels, b, H) {
  const wins = [], add = [], sub = [], after = [];
  for (const p of panels) {
    const win = inset(p.cut || p.r, b / 2);
    if (!p.noWin) wins.push(roundRectD(...(p.cut ? inset(p.cut, b / 2) : win), Math.min(2.5, H * 0.012)));
    const box = inset(p.r, b + 0.8);
    if (box[2] - box[0] < 3 || box[3] - box[1] < 3) continue;
    const a = fitArt(p.art, p.align === 'bottom' ? [box[0], box[1], box[2], p.r[3] - b] : box, p.align, b * 0.25 + 0.6);
    add.push(...a.add); sub.push(...a.sub); after.push(...a.after);
  }
  return [
    { fn: (m, C) => andNot(m, and(C.raster(wins), erode(m, C.W, C.H, b * C.res))) },
    { add, grow: Math.max(0.25, Math.min(0.45, 0.25 + (240 - H) * 0.003)) },
    { sub, grow: -0.2 },
    { add: after },
  ];
}

// ---------------------------------------------------------------- shared bits for the two newer crosses
const slotFor = (t, kerf) => +(t + 0.2 - kerf).toFixed(2);
// a hanging loop above (0, 0): returns { add, sub, at }
function loopAt(H, dep = 3) {
  const R = Math.max(4.8, H * 0.028), r = Math.max(2.3, R * 0.46), cy = -R * 0.55;
  return { add: [circleD(0, cy, R), rect(-R * 0.55, cy, R * 0.55, dep)], sub: [circleD(0, cy, r)], at: [0, cy] };
}
// base plate with notched (concave) corners, a slot for the tab and an engraved line round it (and a name)
async function notchedBase(ctx, { tabW, t, kerf, H, name, font, minW = 0 }) {
  const slotW = slotFor(t, kerf), slotL = +(tabW + 0.2 - kerf).toFixed(2);
  const BW = Math.max(64, slotL + 34, minW, H * 0.42), BD = Math.max(45, H * 0.24), nr = Math.max(4.5, BD * 0.11);
  const outline = (x0, y0, x1, y1, r) => {
    const p = [], arc = (cx, cy, a0) => { for (let i = 0; i <= 8; i++) { const a = a0 - Math.PI / 2 * i / 8; p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
    arc(x0, y0, Math.PI / 2); arc(x1, y0, Math.PI); arc(x1, y1, -Math.PI / 2); arc(x0, y1, 0);
    return poly(p);
  };
  const slotCy = BD * 0.42;
  const c = compose([{ add: [outline(0, 0, BW, BD, nr)] }, { sub: [rect(BW / 2 - slotL / 2, slotCy - slotW / 2, BW / 2 + slotL / 2, slotCy + slotW / 2)] }], { connect: false, pad: 1 });
  const li = 3.2, lw = 0.7;
  const eng = [];
  const line = traced([{ add: [outline(li, li, BW - li, BD - li, nr)] }, { sub: [outline(li + lw, li + lw, BW - li - lw, BD - li - lw, nr)] }], { connect: false, minIsland: 0.2, pad: 1 });
  if (line) eng.push(line);
  if (name) eng.push(...await fitText(ctx, name, font, [li + 6, slotCy + slotW / 2 + 3.5, BW - li - 6, BD - li - 3], { gap: 0.2 }));
  return { part: { name: 'base', label: 'Base plate', w: f(c.w), h: f(c.h), cut: [c.d], eng: moveD(eng, c.dx, c.dy) }, slot: [f(BW / 2 + c.dx), f(slotCy + c.dy)], slotW, slotL, BW, BD };
}
// engraved line just inside a shape (paths in mm), skipping a round zone
function insetLine(ds, gap, lw, skip) {
  const c = compose([{ add: ds }, { fn: (m, C) => { let r = andNot(erode(m, C.W, C.H, gap * C.res), erode(m, C.W, C.H, (gap + lw) * C.res)); if (skip) r = andNot(r, C.raster(skip)); return r; } }], { connect: false, minIsland: 0.3, pad: 1, smooth: 0.12 });
  return c.d ? moveD([c.d], -c.dx, -c.dy)[0] : '';
}
function finishNotes(notes, steps, { t, kerf, how, stand, base, eng, label }) {
  notes.push(`Cut from ${t} mm plywood or MDF. Every wood link is at least 2 mm wide.`);
  if (stand) notes.push(`Base plate ${Math.round(base.BW)} × ${Math.round(base.BD)} mm with a ${base.slotW} × ${base.slotL} mm slot (wood ${t} mm + 0.2 mm, less the kerf ${kerf} mm).`);
  if (how === 'wall') notes.push('Two 4.2 mm screw holes, one in the top arm and one low in the stem.');
  steps.push(eng ? 'Engrave first, then cut the outline and the windows.' : `Cut the ${label}${stand ? ' and the base plate' : ''}.`, 'Sand off burn marks with fine paper; a soft brush clears the small windows.');
  if (stand) steps.push('Push the tab at the foot of the cross into the slot in the base plate. A drop of wood glue makes it permanent.');
  if (how === 'hang') steps.push('Thread a ribbon or cord through the loop at the top to hang it.');
  if (how === 'wall') steps.push('Hold the cross level on the wall, mark both holes, and fix it with two small screws.');
  steps.push('Optional: stain, oil or paint it; gold or white suits a gift.');
}

// ---------------------------------------------------------------- Celtic cross with a dove, on a stand
// A tall ring cross with slightly flared arms and a stem that widens to the foot, a fine engraved line inside each
// arm, a dove with an olive twig cut through at the crossing and a long flowing ribbon cut down the stem.
function doveUp() { // a dove rising, head up and turned a little, wings spread wide (100 x 100 box)
  const wing = 'M43 46C31 39 17 36 1 38C5 42 3 46 7 48C4 52 9 55 13 56C12 60 18 62 22 61C25 64 32 65 36 62C40 63 44 60 45 56Z';
  return [disc(50, 22, 10), poly([[56, 15], [66, 10], [59, 23]]), 'M50 26C60 28 63 42 61 58C59 72 55 82 50 88C45 82 41 72 39 58C37 42 40 28 50 26Z',
    'M44 82L56 82L66 100L50 95L34 100Z', wing, ...flipX([wing])];
}
async function celticDoveCross(o, ctx) {
  const notes = [], steps = [];
  const t = +o.t || 3, kerf = +o.kerf >= 0 ? +o.kerf : 0.1, how = o.how;
  let H = +o.H || 200;
  if (H < 150) { H = 150; notes.push('Height raised to 150 mm so the dove and the ribbon stay strong enough to cut.'); }
  if (H > 330) { H = 330; notes.push('Height limited to 330 mm so the cross fits the 400 × 400 mm bed.'); }
  const k = H / 100, U = ds => moveD(ds, 0, 0, k), Up = pts => pts.map(([x, y]) => [x * k, y * k]);
  const stand = how === 'stand', name = String(o.name || '').trim(), font = o.font || 'cinzel';
  const by = 32, R1 = 21, R0 = 17.4;
  const body = [poly([[-7.6, 0], [7.6, 0], [6.4, by], [-6.4, by]]), poly([[-33, by - 8], [0, by - 6.4], [0, by + 6.4], [-33, by + 8]]),
    poly([[33, by - 8], [0, by - 6.4], [0, by + 6.4], [33, by + 8]]), poly([[-6.6, by], [6.6, by], [9.6, 100], [-9.6, 100]])];
  const layers = [{ add: U(body) }, { add: [`M${f(R1 * k)} ${f(by * k)}` + ringPath(0, by * k, R1 * k, R0 * k)] }];
  // the dove, the olive twig above it and the ribbon below
  const dv = fitArt({ add: doveUp() }, [-12 * k, (by - 11.4) * k, 12 * k, (by + 12.5) * k]);
  const twigTop = how === 'wall' ? 9.5 : 5;
  const twig = bez([3.2, by - 9.5], [4.6, by - 17], [0, by - 22], [0.6, twigTop], 30);
  const sub = [...dv.add, ...stroke(Up(twig), 1.25 * k, 0.8 * k)];
  for (const [ti, sd] of [[0.25, -1], [0.45, 1], [0.62, -1], [0.8, 1], [0.96, -1]]) {
    const i = Math.round(ti * 30), p = twig[i], q = twig[Math.min(30, i + 1)], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy);
    const tip = [p[0] + dx / l * 2.4 + sd * -dy / l * 3.6, p[1] + dy / l * 2.4 + sd * dx / l * 3.6];
    sub.push(leafAlong(Up(bez(p, [p[0] + (tip[0] - p[0]) * 0.3 + sd * 0.4, p[1] + (tip[1] - p[1]) * 0.3], [p[0] + (tip[0] - p[0]) * 0.7, p[1] + (tip[1] - p[1]) * 0.7 - 0.3], tip, 10)), 2.4 * k, 0.42));
  }
  const ribEnd = name && !stand ? 80 : how === 'wall' ? 88 : 94;
  const rib = [...bez([-0.6, by + 11], [-5.4, by + 22], [4.6, by + 34], [1, by + 46], 40), ...bez([1, by + 46], [-1.6, by + 54], [-0.4, ribEnd - 4], [0.2, ribEnd], 20).slice(1)];
  sub.push(...stroke(Up(rib), 2.6 * k, 0.3 * k), leafAlong(Up(bez([-1.8, by + 30], [-3.4, by + 27.5], [-4.4, by + 25], [-4.8, by + 22], 10)), 2.4 * k, 0.5));
  layers.push({ sub });
  const eng = [];
  // fixings and the foot
  let hangAt = null, tabW = 0;
  if (how === 'hang') { const L = loopAt(H, 3); layers.push({ add: L.add }, { sub: L.sub }); hangAt = L.at; }
  if (how === 'wall') { const pts = [[0, 4.2 * k], [0, H - 5.5 * k]]; layers.push({ sub: pts.map(([x, y]) => circleD(x, y, 2.1)) }); }
  if (stand) { tabW = Math.max(12, 2 * 9.6 * k - 10); layers.push({ add: [rect(-tabW / 2, H - 0.5, tabW / 2, H + t)] }); }
  const raw0 = compose(layers, { bridge: 2.4 });
  const fix = compose([{ add: [raw0.d] }, { fn: (m, C) => strengthen(C.raster([raw0.d]), C) }], { smooth: 0.15, pad: 2 });
  const dx = raw0.dx + fix.dx, dy = raw0.dy + fix.dy;
  // engraved line inside each arm (not across the ring)
  const line = insetLine(U(body), Math.max(2.4, 1.6 * k), Math.max(0.6, 0.3 * k), [circleD(0, by * k, (R1 + 0.6) * k), ...(stand ? [] : [])]);
  if (line) eng.push(...moveD([line], dx, dy));
  if (name && !stand) eng.push(...moveD(await fitText(ctx, name, font, [-6.2 * k, 84 * k, 6.2 * k, 95.5 * k], { gap: 0.2 }), dx, dy));
  const cross = { name: 'cross', label: 'Celtic cross with a dove', w: f(fix.w), h: f(fix.h), cut: [fix.d], main: true, eng };
  if (hangAt) cross.hang = [f(hangAt[0] + dx), f(hangAt[1] + dy)];
  const parts = [cross];
  let base = null, view;
  if (stand) {
    base = await notchedBase(ctx, { tabW, t, kerf, H, name, font, minW: 2 * 33 * k * 0.55 });
    parts.push(base.part);
    view = { kind: 'stand', t, front: 'cross', base: 'base', tab: [f(dx), f(H + dy)], slot: base.slot };
    if (name) notes.push('The name is engraved on the front of the base plate.');
  } else if (name) notes.push('The name is engraved at the foot of the stem.');
  notes.push('The dove, the olive twig and the ribbon are cut through; the line inside each arm is engraved.');
  finishNotes(notes, steps, { t, kerf, how, stand, base, eng: true, label: 'cross' });
  return { parts, notes, steps, sizeText: `${Math.round(fix.w)} × ${Math.round(fix.h)} mm cross`, view };
}
// ---------------------------------------------------------------- Nativity fretwork cross
// A big cross with pointed, lobed (ogee) ends. Inside one frame, all joined as one piece: the star with long rays,
// the stable roof over Mary, the manger and Joseph, palms and little towns in the side arms, a cross cut through a
// solid block in the stem, the three wise men on camels, and curling scrolls at the foot. Reuses the app's
// nativity, camel, palm and town drawings.
function ogeeArm(e, len, hw0, hw1, tip, flat = false) {
  const side = sg => {
    const a = bez([-len, sg * hw0], [-len * 0.5, sg * hw0], [-tip - 3, sg * hw1 * 0.9], [-tip, sg * hw1], 16);
    if (flat) return [...a, [0, sg * hw1 * 1.02]];
    const b = bez([-tip, sg * hw1], [-tip * 0.8, sg * hw1 * 1.22], [-tip * 0.52, sg * hw1 * 1.0], [-tip * 0.42, sg * hw1 * 0.62], 14);
    const c = bez([-tip * 0.42, sg * hw1 * 0.62], [-tip * 0.3, sg * hw1 * 0.5], [-tip * 0.1, sg * hw1 * 0.1], [0, 0], 14);
    return [...a, ...b.slice(1), ...c.slice(1)];
  };
  return poly(ptsAt(e, [...side(1), ...side(-1).reverse()]));
}
async function nativityCross(o, ctx) {
  const notes = [], steps = [];
  const t = +o.t || 3, kerf = +o.kerf >= 0 ? +o.kerf : 0.1, how = o.how;
  let H = +o.H || 300;
  if (H < 250) { H = 250; notes.push('Height raised to 250 mm so the little figures stay strong enough to cut.'); }
  const maxH = o.how === 'hang' ? 366 : 380;
  if (H > maxH) { H = maxH; notes.push(`Height limited to ${maxH} mm so the cross fits the 400 × 400 mm bed.`); }
  const k = H / 100, U = ds => moveD(ds, 0, 0, k), Up = pts => pts.map(([x, y]) => [x * k, y * k]);
  const stand = how === 'stand', name = String(o.name || '').trim(), font = o.font || 'cinzel';
  const by = 31, g = { barY: by, wb: 37 };
  const E = ENDS(g);
  const outline = [ogeeArm(E.top, by, 12, 14.5, 11), ogeeArm(E.left, 37, 11, 14, 10.5), ogeeArm(E.right, 37, 11, 14, 10.5),
    ogeeArm(E.bottom, 100 - by, 13, 17.5, 11.5, stand), rect(-13, by - 11.5, 13, by + 11.5)];
  const b = Math.max(2.8, Math.min(6.5, H * 0.019)), bu = b / k; // frame width (mm, units)
  const gw = Math.max(0.5, 0.42 - (H - 250) * 0.0006); // grow for the small figures (mm)
  const art = [], artFine = [], sub = [], solid = [];
  const put = (ds, box, align = 'bottom') => fitArt({ add: ds }, box.map(v => v * k), align, 0.6 * k).add;
  // star and its long rays down to the roof
  const sy = how === 'wall' ? 11 : 9.5;
  art.push(U([bethStar(0, sy, 5.6)])[0]);
  for (const x of [-8, -5, -2.4, 0, 2.4, 5, 8]) art.push(...stroke(Up([[0, sy + 2], [x, by - 9.2 + Math.abs(x) * 0.45]]), Math.max(2.4, 0.75 * k), Math.max(2.2, 0.65 * k)));
  // the stable roof, posts and the ground line across the arms
  art.push(...stroke(Up([[-17, by - 1.2], [0, by - 9.8], [17, by - 1.2]]), 1.7 * k));
  art.push(...stroke(Up([[-12.5, by - 3], [-12.5, by + 9]]), 1.3 * k), ...stroke(Up([[12.5, by - 3], [12.5, by + 9]]), 1.3 * k));
  art.push(...stroke(Up([[-34, by + 8.4], [-24, by + 7.4], [-12, by + 9.4], [0, by + 9], [12, by + 9.4], [24, by + 7.4], [34, by + 8.4]]), 1.6 * k));
  // Mary kneeling, the child in the manger, Joseph with his staff
  artFine.push(...put(FIG.mary().add, [-11.2, by - 3.4, -2.6, by + 8.6]));
  artFine.push(...put(FIG.manger().add, [-3.6, by + 2.4, 4.2, by + 8.8]));
  artFine.push(...put(FIG.joseph().add, [2.4, by - 6.2, 11.6, by + 8.6]));
  // palms and towns in the side arms
  for (const sg of [-1, 1]) {
    const palm = FIG.palm().add, town = FIG.town();
    artFine.push(...put(sg < 0 ? palm : flipX(palm), sg < 0 ? [-33, by - 9.2, -24.5, by + 8] : [24.5, by - 9.2, 33, by + 8]));
    const tb = sg < 0 ? [-24.5, by - 3, -13.6, by + 8] : [13.6, by - 3, 24.5, by + 8];
    const tw = fitArt({ add: sg < 0 ? town.add : flipX(town.add), sub: sg < 0 ? town.sub : flipX(town.sub) }, tb.map(v => v * k), 'bottom', 0.6 * k);
    artFine.push(...tw.add); sub.push(...tw.sub);
  }
  // a solid block in the stem with a cross cut through it and two hills
  const blk0 = by + 11, blk1 = 60;
  solid.push(rect(-16 * k, blk0 * k, 16 * k, blk1 * k));
  sub.push(...U([rect(-1.7, 41.5, 1.7, 57), rect(-6, 45.2, 6, 48.6)]));
  sub.push(...stroke(Up(bez([-14, 58.2], [-10, 52.5], [-6.5, 53.5], [-3.6, 56.2], 16)), 1.1 * k, 0.5 * k), ...stroke(Up(bez([14, 58.2], [10, 52.5], [6.5, 53.5], [3.6, 56.2], 16)), 1.1 * k, 0.5 * k));
  // the three wise men on camels, on a ground line
  const camY = name ? 77.5 : 80;
  for (const [x0, x1, dy] of [[-14.4, -3.2, 0.5], [-5.6, 5.6, -0.6], [3.2, 14.4, 0.5]]) artFine.push(...put(FIG.camel().add, [x0, 61.6 + dy, x1, camY + dy]));
  art.push(...stroke(Up([[-14, camY + 0.8], [14, camY + 0.8]]), 1.5 * k));
  // a scroll banner for the name, and curling scrolls at the foot
  let band = null;
  if (name) {
    const mid = camY + (stand ? 7.2 : 8.4);
    band = [-12.6, mid - 3.5, 12.6, mid + 3.5];
    art.push(...stroke(Up([[-14.2, mid], [14.2, mid]]), 1.3 * k));
    solid.push(U([banner(0, mid, band[2] - band[0], band[3] - band[1])])[0]);
    if (stand) art.push(...put(DRAW.scrolls().add, [-10, mid + 6.4, 10, 97.6], 'center'));
  } else art.push(...put(DRAW.scrolls().add, stand ? [-14, 87.5, 14, 98] : [-12.5, 85.5, 12.5, 95], 'center'));
  // fixings
  let hangAt = null, tabW = 0;
  const fixAdd = [], fixSub = [];
  if (how === 'hang') { const L = loopAt(H, 3); fixAdd.push(...L.add); fixSub.push(...L.sub); hangAt = L.at; }
  if (how === 'wall') { const pts = [[0, 3.6 * k], [0, H - 4.4 * k]]; fixAdd.push(...pts.map(([x, y]) => circleD(x, y, 4.8))); fixSub.push(...pts.map(([x, y]) => circleD(x, y, 2.1))); }
  if (stand) { tabW = Math.max(16, 2 * 18 * k - 16); fixAdd.push(rect(-tabW / 2, H - 0.5, tabW / 2, H + t)); }
  const layers = [
    { add: U(outline) },
    { fn: (m, C) => andNot(m, erode(m, C.W, C.H, b * C.res)) },
    { add: solid },
    { add: art, grow: 0.15 },
    { add: artFine, grow: gw },
    { sub, grow: -0.1 },
    { add: fixAdd }, { sub: fixSub },
  ];
  const raw0 = compose(layers, { bridge: Math.max(2.4, Math.min(3, H * 0.009)) });
  const fix = compose([{ add: [raw0.d] }, { fn: (m, C) => strengthen(C.raster([raw0.d]), C) }], { smooth: 0.15, pad: 2 });
  const dx = raw0.dx + fix.dx, dy = raw0.dy + fix.dy;
  const eng = [];
  if (name && band) eng.push(...moveD(await fitText(ctx, name, font, [(band[0] + 3.8) * k, (band[1] + 1.3) * k, (band[2] - 3.8) * k, (band[3] - 1.3) * k], { gap: 0.18 }), dx, dy));
  const cross = { name: 'cross', label: 'Nativity cross', w: f(fix.w), h: f(fix.h), cut: [fix.d], main: true };
  if (eng.length) cross.eng = eng;
  if (hangAt) cross.hang = [f(hangAt[0] + dx), f(hangAt[1] + dy)];
  const parts = [cross];
  let base = null, view;
  if (stand) {
    base = await notchedBase(ctx, { tabW, t, kerf, H, name: '', font, minW: tabW + 50 });
    parts.push(base.part);
    view = { kind: 'stand', t, front: 'cross', base: 'base', tab: [f(dx), f(H + dy)], slot: base.slot };
  }
  if (name) notes.push('The name is engraved on the scroll banner low in the stem.');
  notes.push('The pictures are wood inside one big cut-through window: they read best against a light wall or a coloured backing.');
  finishNotes(notes, steps, { t, kerf, how, stand, base, eng: !!eng.length, label: 'cross' });
  return { parts, notes, steps, sizeText: `${Math.round(fix.w)} × ${Math.round(fix.h)} mm cross`, view };
}

