// Ready-made shapes for faith and places, drawn for this app in a 100 x 100 box (y down).
// Each shape is a list of path strings. Every string is filled on its own and all are joined,
// so a hole must sit in the same string as the outline around it (D() makes sure it winds the other way).

const f = v => +v.toFixed(2);
const area = r => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
const orient = (r, sign) => (Math.sign(area(r)) === sign ? r : r.slice().reverse());
const ringD = r => 'M' + r.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
// one filled outline with see-through holes
export function D(outer, ...holes) { return ringD(orient(outer, 1)) + holes.map(h => ringD(orient(h, -1))).join(''); }
const circ = (cx, cy, r, n = 40) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(2 * Math.PI * i / n), cy + r * Math.sin(2 * Math.PI * i / n)]);
const ell = (cx, cy, rx, ry, n = 40, a = 0) => Array.from({ length: n }, (_, i) => { const t = 2 * Math.PI * i / n, x = rx * Math.cos(t), y = ry * Math.sin(t); return [cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a)]; });
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const rot = (pts, deg, cx = 50, cy = 50) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]); };
const qb = (p0, p1, p2, n = 12) => Array.from({ length: n }, (_, i) => { const t = (i + 1) / n, u = 1 - t; return [u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]]; });
// arch: a door or window shape, flat bottom, round top
const arch = (x0, x1, yb, yt, n = 14) => { const r = (x1 - x0) / 2, cx = (x0 + x1) / 2, ys = yt + r; return [[x0, yb], [x0, ys], ...Array.from({ length: n - 1 }, (_, i) => { const a = Math.PI + Math.PI * (i + 1) / n; return [cx + r * Math.cos(a), ys + r * Math.sin(a)]; }), [x1, ys], [x1, yb]]; };
// left half (from top centre down to bottom centre, x <= m) mirrored into a full outline
const sym = (half, m = 50) => [...half, ...half.slice().reverse().map(([x, y]) => [2 * m - x, y])];
// a line drawn as a band of width w: one string per segment plus round joints
const band = (pts, w) => {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L * w / 2, ny = (x1 - x0) / L * w / 2;
    out.push(D([[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]]));
  }
  pts.forEach(([x, y]) => out.push(D(circ(x, y, w / 2, 16))));
  return out;
};
const crossHole = (cx, cy, h, w, t) => [[cx - t / 2, cy - h / 2], [cx + t / 2, cy - h / 2], [cx + t / 2, cy - h / 2 + h * 0.3], [cx + w / 2, cy - h / 2 + h * 0.3], [cx + w / 2, cy - h / 2 + h * 0.3 + t], [cx + t / 2, cy - h / 2 + h * 0.3 + t], [cx + t / 2, cy + h / 2], [cx - t / 2, cy + h / 2], [cx - t / 2, cy - h / 2 + h * 0.3 + t], [cx - w / 2, cy - h / 2 + h * 0.3 + t], [cx - w / 2, cy - h / 2 + h * 0.3], [cx - t / 2, cy - h / 2 + h * 0.3]];
const solidCross = (cx, cy, h, w, t) => D(crossHole(cx, cy, h, w, t));

// ---------------- faith ----------------
const pattee = () => {
  const ring = [];
  for (let k = 0; k < 4; k++) ring.push(...rot([[43, 43], [32, 4], ...qb([32, 4], [50, 9], [68, 4], 8).slice(0, -1), [68, 4]], 90 * k));
  return [D(ring, circ(50, 50, 4.5, 24))];
};
const budded = () => {
  const s = [D(rect(44, 16, 56, 88)), D(rect(16, 32, 84, 44)), D(rect(36, 86, 64, 94))];
  for (const [x, y, dx, dy] of [[50, 14, 0, -1], [14, 38, -1, 0], [86, 38, 1, 0]]) {
    s.push(D(circ(x + dx * 3, y + dy * 3, 6.5, 24)));
    s.push(D(circ(x + dy * 7 - dx * 2, y + dx * 7 - dy * 2, 5, 20)), D(circ(x - dy * 7 - dx * 2, y - dx * 7 - dy * 2, 5, 20)));
  }
  return s;
};
const crossCircle = () => [D(circ(50, 50, 48, 64), circ(50, 50, 40, 64)), D(rect(44.5, 4, 55.5, 96)), D(rect(4, 44.5, 96, 55.5)), D(circ(50, 50, 10, 32), circ(50, 50, 4, 20))];
const maltese = () => [0, 90, 180, 270].map(a => D(rot([[46, 48], [27, 6], [50, 17], [73, 6], [54, 48]], a))).concat([D(circ(50, 50, 7, 24))]);
const dove = () => {
  const body = [[6, 44], [16, 40], ...qb([16, 40], [20, 30], [30, 35], 6), ...qb([30, 35], [37, 41], [44, 40], 5),
    ...qb([44, 40], [58, 16], [82, 6], 10), ...qb([82, 6], [78, 16], [72, 22], 5), ...qb([72, 22], [82, 19], [90, 20], 5),
    ...qb([90, 20], [82, 28], [72, 33], 5), ...qb([72, 33], [82, 33], [90, 36], 5), ...qb([90, 36], [78, 42], [66, 43], 5),
    ...qb([66, 43], [84, 50], [97, 62], 8), ...qb([97, 62], [80, 62], [66, 56], 6), ...qb([66, 56], [46, 68], [30, 62], 8),
    ...qb([30, 62], [19, 56], [16, 46], 6)];
  const branch = [[9, 46], [13, 56], [19, 66], [22, 74]];
  return [D(body, circ(22, 37.5, 1.8, 12)), ...band(branch, 1.6), ...[[11, 53, -40], [17, 60, 40], [15, 64, -50], [22, 70, 30], [19, 74, -60]].map(([x, y, a]) => D(ell(x, y, 5, 2, 18, a * Math.PI / 180)))];
};
const fish = () => {
  const body = [[6, 50], ...qb([6, 50], [42, 16], [76, 52], 16), [96, 34], [90, 50], [96, 66], ...qb([76, 48], [42, 84], [6, 50], 16).slice(0, -1)];
  return [D(body, circ(21, 46, 3.2, 16))];
};
const chalice = () => {
  const cup = [[18, 30], [82, 30], ...qb([82, 30], [80, 60], [55, 63], 10), [54, 76], ...qb([54, 76], [62, 84], [76, 92], 6), [76, 95], [24, 95], [24, 92], ...qb([24, 92], [38, 84], [46, 76], 6), [45, 63], ...qb([45, 63], [20, 60], [18, 30], 10).slice(0, -1)];
  return [D(cup), D(rect(15, 26, 85, 31)), D(ell(50, 70, 8, 3.5, 24)), D(circ(50, 13, 11, 36), crossHole(50, 13, 14, 10, 2.6))];
};
const book = () => {
  const left = [[49, 30], ...qb([49, 30], [30, 16], [6, 24], 10), [6, 80], ...qb([6, 80], [30, 74], [49, 86], 10)];
  const right = left.map(([x, y]) => [100 - x, y]);
  const lines = [36, 44, 52, 60, 68].map(y => rect(14, y, 42, y + 2.2));
  return [D(left, ...lines), D(right, crossHole(72, 53, 30, 18, 4.2)), D(rect(46, 30, 54, 36)), D(rect(46, 78, 54, 90))];
};
const mosque = () => {
  const dome = sym([[50, 26], [46, 30], [39, 35], [33, 42], [32, 50], [34, 56], [36, 60]]);
  const minaret = x => D([[x - 4, 92], [x - 4, 30], [x, 14], [x + 4, 30], [x + 4, 92]]);
  return [D(rect(18, 58, 82, 92), arch(44, 56, 88, 70), arch(26, 32, 80, 68), arch(68, 74, 80, 68)), D(dome), D(rect(49, 16, 51, 27)), D(circ(50, 15, 2.6, 16)),
    minaret(9), minaret(91), D(rect(4, 40, 14, 43)), D(rect(86, 40, 96, 43)), D(rect(4, 62, 14, 65)), D(rect(86, 62, 96, 65)), D(rect(16, 90, 84, 94))];
};
const davidStar = () => {
  const tri = (R, a) => [0, 1, 2].map(i => [50 + R * Math.cos(a + i * 2 * Math.PI / 3), 52 + R * Math.sin(a + i * 2 * Math.PI / 3)]);
  return [D(tri(50, -Math.PI / 2), tri(40, -Math.PI / 2)), D(tri(50, Math.PI / 2), tri(40, Math.PI / 2))];
};
const peacock = () => {
  const s = [];
  for (let i = 0; i < 9; i++) {
    const a = (-162 + i * 18) * Math.PI / 180, L = 40, cx = 50 + Math.cos(a) * (L * 0.62), cy = 74 + Math.sin(a) * (L * 0.62);
    const ex = 50 + Math.cos(a) * L * 0.82, ey = 74 + Math.sin(a) * L * 0.82;
    s.push(D(ell(cx, cy, L * 0.42, 5.6, 32, a), circ(ex, ey, 2.4, 14)));
  }
  s.push(D(ell(50, 76, 11, 15, 36)), D([[46, 66], [48, 40], [54, 40], [56, 66]]), D(circ(52, 36, 5.5, 24)), D([[56, 34], [63, 37], [56, 39]]));
  s.push(...band([[50, 31], [47, 22]], 1.2), ...band([[52, 31], [52, 21]], 1.2), ...band([[54, 31], [57, 22]], 1.2));
  s.push(D(circ(47, 21, 2, 12)), D(circ(52, 20, 2, 12)), D(circ(57, 21, 2, 12)), D(rect(45, 88, 48, 98)), D(rect(52, 88, 55, 98)), D(rect(40, 96, 60, 99)));
  return s;
};

// ---------------- places ----------------
const rabban = () => {
  const mtn = [[0, 96], [4, 78], [10, 72], [15, 60], [22, 55], [28, 44], [34, 40], [40, 28], [47, 20], [54, 26], [60, 22], [67, 33], [74, 37], [80, 48], [87, 54], [92, 66], [97, 72], [100, 96]];
  const church = [[40, 74], [40, 58], [50, 50], [60, 58], [60, 74]];
  return [D(mtn, church, crossHole(50, 42, 10, 7, 2), arch(23, 28, 72, 63), arch(30, 34, 68, 61), arch(68, 72, 70, 62), arch(75, 80, 76, 66), arch(16, 20, 84, 77), arch(82, 86, 86, 78),
    rect(46, 80, 54, 82), rect(42, 84, 58, 86), rect(38, 88, 62, 90))];
};
const alqosh = () => {
  const s = band([[0, 58], [10, 46], [20, 42], [30, 30], [42, 24], [54, 32], [64, 26], [76, 36], [88, 40], [100, 52]], 3);
  const houses = [[2, 70, 18], [16, 64, 30], [56, 66, 72], [70, 72, 84], [82, 62, 98]];
  for (const [x0, y0, x1] of houses) {
    const wins = [];
    for (let x = x0 + 3; x + 3 <= x1 - 2; x += 6) wins.push(rect(x, y0 + 4, x + 3, y0 + 8));
    s.push(D(rect(x0, y0, x1, 90), ...wins));
  }
  s.push(D([[30, 90], [30, 62], [40, 54], [50, 62], [50, 90]], arch(37, 43, 90, 76), arch(33, 36, 70, 64), arch(44, 47, 70, 64)));
  s.push(D([[44, 64], [44, 40], [48, 34], [52, 40], [52, 64]], arch(46.5, 49.5, 50, 43)), solidCross(48, 28, 11, 8, 2));
  s.push(D(rect(0, 88, 100, 94)));
  return s;
};
const lalish = () => {
  const cone = (cx, w, yb, yt, ribs) => {
    const holes = [];
    for (let i = 1; i < ribs; i++) {
      const t = i / ribs - 0.5, xb = cx + t * w * 0.86, xt = cx + t * w * 0.86 * 0.35, yt2 = yb - (yb - yt) * 0.62;
      holes.push([[xb - 0.8, yb - 2], [xt - 0.45, yt2], [xt + 0.45, yt2], [xb + 0.8, yb - 2]]);
    }
    return D([[cx - w / 2, yb], ...qb([cx - w / 2, yb], [cx - w * 0.3, yt + (yb - yt) * 0.25], [cx, yt], 10), ...qb([cx, yt], [cx + w * 0.3, yt + (yb - yt) * 0.25], [cx + w / 2, yb], 10)], ...holes);
  };
  return [cone(38, 30, 62, 4, 7), cone(70, 22, 62, 22, 5), D(rect(20, 58, 56, 63)), D(rect(58, 58, 82, 63)),
    D(rect(10, 62, 90, 92), arch(44, 56, 92, 70), arch(22, 28, 84, 72), arch(72, 78, 84, 72)), D(rect(6, 90, 94, 95)), D(circ(38, 4, 2.2, 14))];
};
const amedi = () => {
  const mesa = [[0, 96], [6, 82], [12, 72], [17, 62], [21, 58], [79, 58], [84, 63], [90, 74], [95, 84], [100, 96]];
  const s = [D(mesa, arch(46, 54, 80, 66), ...[[30, 70], [66, 72], [38, 84], [62, 86]].map(([x, y]) => [[x - 4, y], [x + 4, y], [x + 2, y + 2], [x - 2, y + 2]]))];
  const houses = [[22, 50, 32], [31, 46, 42], [52, 48, 62], [61, 52, 70], [69, 47, 78]];
  for (const [x0, y0, x1] of houses) s.push(D(rect(x0, y0, x1, 59), rect(x0 + 2.5, y0 + 3, x0 + 5, y0 + 6)));
  s.push(D([[43, 59], [43, 22], [45, 18], [47, 22], [47, 59]]), D(rect(41.5, 30, 48.5, 33)), D(circ(45, 15, 2, 12)));
  return s;
};
const erbil = () => {
  const mound = [[0, 96], ...qb([0, 96], [6, 70], [16, 64], 8), [84, 64], ...qb([84, 64], [94, 70], [100, 96], 8)];
  const wall = [[12, 66], [12, 42]];
  for (let x = 12; x < 88; x += 8) wall.push([x, 38], [x + 4, 38], [x + 4, 42], [x + 8, 42]);
  wall.push([88, 42], [88, 66]);
  return [D(mound), D(wall, ...[22, 30, 70, 78].map(x => arch(x, x + 3, 56, 48))),
    D([[38, 66], [38, 28], [42, 24], [46, 28], [50, 22], [54, 28], [58, 24], [62, 28], [62, 66]], arch(45, 55, 62, 42))];
};
const hadba = () => {
  const lean = (y) => 7 * (96 - y) / 76; // the tower leans to the right as it rises
  const shaft = [[42, 84], [41.5 + lean(26), 26], [56.5 + lean(26), 26], [58, 84]];
  const holes = [];
  for (const y of [74, 62, 50, 38]) for (const dx of [-4, 0, 4]) { const cx = 50 + lean(y) + dx, cy = y; holes.push([[cx, cy - 2.2], [cx + 1.6, cy], [cx, cy + 2.2], [cx - 1.6, cy]]); }
  const top = 50 + lean(20);
  return [D(rect(38, 82, 62, 96), arch(46, 54, 96, 86)), D(shaft, ...holes), D(rect(top - 10, 24, top + 10, 28)),
    D([[top - 6, 24], ...qb([top - 6, 24], [top - 6, 12], [top, 8], 8), ...qb([top, 8], [top + 6, 12], [top + 6, 24], 8)]), D(circ(top, 6, 1.8, 12)), D(rect(30, 94, 70, 98))];
};
const malwiya = () => {
  const s = [];
  const tiers = [[96, 46], [80, 38], [64, 30], [48, 22], [32, 15]];
  tiers.forEach(([yb, hw], i) => {
    const yt = yb - 16, hw2 = hw - 6;
    const ramp = [[50 - hw + 6, yb - 4], [50 + hw - 10, yt + 5], [50 + hw - 10, yt + 7], [50 - hw + 6, yb - 2]];
    s.push(D([[50 - hw, yb], [50 - hw2, yt], [50 + hw2, yt], [50 + hw, yb]], ramp));
  });
  s.push(D(rect(43, 6, 57, 18), arch(47.5, 52.5, 18, 9)), D(rect(41, 4, 59, 7)));
  return s;
};
const ziggurat = () => {
  const out = [[6, 96], [6, 78], [18, 78], [18, 60], [30, 60], [30, 44], [40, 44], [40, 30], [60, 30], [60, 44], [70, 44], [70, 60], [82, 60], [82, 78], [94, 78], [94, 96]];
  const steps = Array.from({ length: 11 }, (_, i) => { const y = 48 + i * 4, hw = 3 + (y - 44) / 52 * 3; return rect(50 - hw, y, 50 + hw, y + 1.4); });
  return [D(out, arch(46.5, 53.5, 42, 33), ...steps, rect(10, 84, 44, 85.4), rect(56, 84, 90, 85.4), rect(22, 68, 44, 69.4), rect(56, 68, 78, 69.4))];
};
const lamassu = () => {
  const body = [[22, 48], [84, 46], [92, 52], [94, 62], [90, 76], [88, 96], [80, 96], [79, 78], [73, 78], [72, 96], [64, 96], [63, 80], [40, 80], [39, 96], [31, 96], [30, 80], [27, 80], [26, 96], [18, 96], [17, 74], [16, 58]];
  const wing = [[30, 48], ...qb([30, 48], [52, 16], [92, 10], 12), [90, 16], [84, 18], [88, 22], [80, 25], [84, 29], [75, 32], [79, 36], [68, 40], [72, 44], [60, 48]];
  const feathers = [0, 1, 2, 3, 4].map(i => { const y = 22 + i * 5, x0 = 40 + i * 2; return rect(x0, y, x0 + 26 - i * 3, y + 1.2); });
  const head = [[10, 44], [10, 24], [14, 20], [28, 20], [30, 26], [30, 48], [22, 50], [20, 66], [8, 62], [10, 50]];
  const beard = [0, 1, 2].map(i => rect(11, 52 + i * 4, 19, 53.2 + i * 4));
  return [D(body, ...[0, 1, 2].map(i => rect(42 + i * 10, 58, 48 + i * 10, 59.2))), D(wing, ...feathers), D(head, circ(24, 30, 1.6, 12), ...beard),
    D(rect(10, 8, 28, 20), rect(12, 11, 26, 12.2), rect(12, 15, 26, 16.2)), D(rect(8, 6, 30, 9)), ...band([[92, 54], [97, 66], [95, 74]], 2.4)];
};
const ishtar = () => {
  const towers = [[4, 8], [74, 8]].map(([x0]) => {
    const p = [[x0, 96], [x0, 18]];
    for (let x = x0; x < x0 + 22; x += 5.5) p.push([x, 12], [x + 2.75, 12], [x + 2.75, 18], [x + 5.5, 18]);
    p.push([x0 + 22, 96]);
    return D(p, ...[0, 1, 2].map(i => circ(x0 + 11, 34 + i * 16, 3, 18)));
  });
  const mid = [[24, 96], [24, 30]];
  for (let x = 24; x < 76; x += 6.5) mid.push([x, 24], [x + 3.25, 24], [x + 3.25, 30], [x + 6.5, 30]);
  mid.push([76, 96], ...arch(36, 64, 96, 48).reverse());
  return [...towers, D(mid, ...[30, 38, 46, 54, 62, 70].map(x => circ(x, 40, 2, 14)))];
};

export const SHAPE_GROUPS = { faith: 'Faith', places: 'Places and landmarks' };
export const LIBRARY = {
  crosspattee: { label: 'Assyrian cross (flared arms)', group: 'faith', d: pattee() },
  crossbudded: { label: 'Budded cross', group: 'faith', d: budded() },
  crosscircle: { label: 'Cross in a circle', group: 'faith', d: crossCircle() },
  maltese: { label: 'Eight-point cross', group: 'faith', d: maltese() },
  dove: { label: 'Dove with olive branch', group: 'faith', d: dove() },
  fish: { label: 'Fish (Ichthys)', group: 'faith', d: fish() },
  chalice: { label: 'Chalice', group: 'faith', d: chalice() },
  bible: { label: 'Open Bible', group: 'faith', d: book() },
  mosque: { label: 'Mosque', group: 'faith', d: mosque() },
  davidstar: { label: 'Star of David', group: 'faith', d: davidStar() },
  peacock: { label: 'Peacock (Yazidi)', group: 'faith', d: peacock() },
  rabban: { label: 'Rabban Hormizd Monastery, Alqosh', group: 'places', d: rabban() },
  alqosh: { label: 'Alqosh village', group: 'places', d: alqosh() },
  lalish: { label: 'Lalish temple', group: 'places', d: lalish() },
  amedi: { label: 'Amedi on its mountain', group: 'places', d: amedi() },
  erbil: { label: 'Erbil Citadel', group: 'places', d: erbil() },
  hadba: { label: 'Al-Hadba minaret, Mosul', group: 'places', d: hadba() },
  malwiya: { label: 'Malwiya minaret, Samarra', group: 'places', d: malwiya() },
  ziggurat: { label: 'Ziggurat', group: 'places', d: ziggurat() },
  lamassu: { label: 'Lamassu (winged bull)', group: 'places', d: lamassu() },
  ishtar: { label: 'Ishtar Gate, Babylon', group: 'places', d: ishtar() },
};
