// More tissue box styles, all our own drawings: a square cube, a box with a slide-out bottom for refills,
// a little house with the tissue coming out of the roof, walls with cut-through patterns, a cover on legs,
// a wall-hanging dispenser, a slim car holder and an open napkin holder.
// Sizes are INSIDE sizes in mm (the tissue box or napkin pack that goes in). Every part is kerf-compensated:
// outlines grow by kerf/2 and holes shrink by kerf/2. Part format is the one finishProject() takes.
import { fingerCount } from './templates.js';
import { MOTIFS } from './motifs.js';
import { TISSUE_ANIMALS, animalFace, earHeight } from './tissueart.js';
export { TISSUE_ANIMALS };

const f = v => +v.toFixed(3);
const poly = pts => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';

export const TISSUE_STYLES = {
  cube: 'Square cube (round hole on top)',
  refill: 'Box with a slide-out bottom (easy refill)',
  roof: 'Little house (tissue comes out of the roof)',
  pattern: 'Pattern walls (cut-through design)',
  legs: 'Cover on legs (furniture look)',
  wallmount: 'Wall dispenser (hangs on the wall)',
  car: 'Car holder (slim, strap slots)',
  napkin: 'Napkin holder (open, curved sides)',
  mandala: 'Mandala cube (mandala cut in every side, lift-off lid)',
  desk: 'Desk organiser (tissues, pen cup and phone slot)',
  theme: 'Picture sides (ballerina, tooth, mosque, church, Alqosh or a name cut through)',
  long: 'Long low napkin box (slit on top)',
  hextower: 'Hexagon tower for round rolls',
  sleeve: 'Pocket tissue sleeve (wedding "happy tears")',
  clinic: 'Clinic box with a name plate and a drawer below',
  animal: 'Animal face (cat, tiger, bear, owl or bunny, ears above the top)',
  oval: 'Oval opening, pattern walls and a front medallion',
  openbottom: 'Open sleeve (slips over the carton, only three pieces)',
};
export const TISSUE_THEMES = { ballerina: 'Ballerina', tooth: 'Tooth', mosque: 'Mosque', church: 'Church', alqosh: 'Alqosh village', name: 'The name or words (cut through)' };
export const TISSUE_PATTERNS = {
  diamond: 'Diamonds', quatrefoil: 'Moroccan quatrefoil', hex: 'Honeycomb', wave: 'Waves', circles: 'Circles',
  snowflake: 'Snowflakes', scroll: 'Lace scrolls', stars: 'Stars', lattice: 'Eight-point stars (Islamic lattice)', ornament: 'Christmas baubles',
  floral: 'Flowers', botanical: 'Vines and leaves', swirl: 'Swirls', geometric: 'Triangles (geometric lattice)', celtic: 'Celtic knots', mandala: 'Mandala medallions',
};

// Inside sizes each style starts from when none are given.
const SIZES = {
  cube: [120, 120, 132], refill: [245, 125, 95], roof: [245, 125, 95], pattern: [245, 125, 95], legs: [245, 125, 95],
  wallmount: [245, 125, 95], car: [190, 85, 35], napkin: [180, 50, 110],
  mandala: [120, 120, 132], desk: [200, 110, 85], theme: [245, 125, 95], long: [255, 115, 60], hextower: [115, 115, 140],
  sleeve: [105, 53, 25], clinic: [245, 125, 95], animal: [135, 125, 134], oval: [245, 125, 95], openbottom: [245, 125, 95],
};

// ---------------- geometry helpers ----------------
function area(p) { let a = 0; for (let i = 0; i < p.length; i++) { const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % p.length]; a += x0 * y1 - x1 * y0; } return a / 2; }
// Grow a polygon by d (d < 0 shrinks), whichever way it winds. Mitred corners with a limit.
function offsetPoly(pts, d) {
  if (!d) return pts;
  const s = Math.sign(area(pts)) || 1, n = pts.length, N = [];
  for (let i = 0; i < n; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % n], L = Math.hypot(x1 - x0, y1 - y0) || 1;
    N.push([s * (y1 - y0) / L, -s * (x1 - x0) / L]);
  }
  return pts.map((p, i) => {
    const a = N[(i - 1 + n) % n], b = N[i], k = Math.max(0.3, 1 + a[0] * b[0] + a[1] * b[1]);
    return [p[0] + d * (a[0] + b[0]) / k, p[1] + d * (a[1] + b[1]) / k];
  });
}
function clean(pts) {
  const out = [];
  for (const p of pts) { const q = out[out.length - 1]; if (!q || Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-7) out.push(p); }
  while (out.length > 2 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < 1e-7) out.pop();
  const res = [];
  for (let i = 0; i < out.length; i++) {
    const a = out[(i - 1 + out.length) % out.length], b = out[i], c = out[(i + 1) % out.length];
    if (Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) > 1e-9) res.push(b);
  }
  return res;
}
const outline = (pts, kerf) => poly(offsetPoly(clean(pts), kerf / 2));
const hole = (pts, kerf) => poly(offsetPoly(clean(pts), -kerf / 2));
const rectPts = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const ellipsePts = (cx, cy, rx, ry, n = 48) => Array.from({ length: n }, (_, i) => { const a = 2 * Math.PI * i / n; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
function roundRectPts(x0, y0, x1, y1, r, n = 6) {
  r = Math.max(0, Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2));
  const c = [[x1 - r, y0 + r, -Math.PI / 2], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, Math.PI / 2], [x0 + r, y0 + r, Math.PI]], out = [];
  for (const [cx, cy, a0] of c) for (let i = 0; i <= n; i++) { const a = a0 + Math.PI / 2 * i / n; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return out;
}

// Finger-joint panel outline as raw points (no kerf), clockwise on screen. edges: [top, right, bottom, left],
// each 'flat', 'A' (ends stick out) or 'B' (ends recessed). Mates exactly with fingerPanel() in templates.js.
function fingerPts(W, H, edges, t) {
  const lens = [W, H, W, H];
  const segs = edges.map((e, k) => {
    if (e === 'flat') return [0];
    const n = fingerCount(lens[k], t);
    return Array.from({ length: n }, (_, i) => ((i % 2 === 0) === (e === 'A')) ? 0 : t);
  });
  const at = (k, end) => { const s = segs[k]; return end ? s[s.length - 1] : s[0]; };
  const sides = [[], [], [], []];
  const walk = (k, P) => { const s = segs[k], L = lens[k], n = s.length; for (let i = 1; i < n; i++) { const pos = L * i / n; sides[k].push(P(pos, s[i - 1]), P(pos, s[i])); } };
  walk(0, (p, d) => [p, d]); walk(1, (p, d) => [W - d, p]); walk(2, (p, d) => [W - p, H - d]); walk(3, (p, d) => [d, H - p]);
  // corners, with each side's points between them (a caller can swap a flat side for its own shape)
  const corners = [[at(3, true), at(0, false)], [W - at(1, false), at(0, true)], [W - at(1, true), H - at(2, false)], [at(3, false), H - at(2, true)]];
  return { corners, sides, build(replace = {}) {
    const out = [];
    for (let k = 0; k < 4; k++) { out.push(corners[k]); out.push(...(replace[k] || sides[k])); }
    return out;
  } };
}
const panel = (W, H, edges, t, kerf, replace) => outline(fingerPts(W, H, edges, t).build(replace), kerf);

// ---------------- cut-through patterns ----------------
// Shapes (point lists) that fill rect r, every bridge between shapes at least `bridge` mm, none outside r.
function patternShapes(kind, r, { bridge = 3, cell, keepOut = null } = {}) {
  const W = r.x1 - r.x0, H = r.y1 - r.y0, out = [];
  if (W < 10 || H < 10) return out;
  // big motifs don't fit round a kept-clear panel, so they fill the strips beside it at their own size
  if (keepOut && ['celtic', 'mandala', 'botanical'].includes(kind)) {
    const k = keepOut.ell ? { x0: keepOut.ell.cx - keepOut.ell.rx, x1: keepOut.ell.cx + keepOut.ell.rx } : keepOut;
    return [{ ...r, x1: Math.min(r.x1, k.x0 - bridge) }, { ...r, x0: Math.max(r.x0, k.x1 + bridge) }].flatMap(q => patternShapes(kind, q, { bridge, cell }));
  }
  const inside = pts => pts.every(([x, y]) => x >= r.x0 - 1e-6 && x <= r.x1 + 1e-6 && y >= r.y0 - 1e-6 && y <= r.y1 + 1e-6);
  const clear = pts => {
    if (!keepOut) return true;
    if (keepOut.ell) { const { cx, cy, rx, ry } = keepOut.ell; return pts.every(([x, y]) => ((x - cx) / (rx + bridge)) ** 2 + ((y - cy) / (ry + bridge)) ** 2 > 1); }
    const k = keepOut, xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    return Math.max(...xs) < k.x0 - bridge || Math.min(...xs) > k.x1 + bridge || Math.max(...ys) < k.y0 - bridge || Math.min(...ys) > k.y1 + bridge;
  };
  const add = pts => { if (inside(pts) && clear(pts)) out.push(pts); };
  // lay shapes on a lattice, centred so as many whole shapes as possible fit in r
  const grid = (sx, sy, rowShift, fn) => {
    const s0 = fn(0, 0), hx = Math.max(...s0.map(p => Math.abs(p[0]))), hy = Math.max(...s0.map(p => Math.abs(p[1])));
    if (W < 2 * hx || H < 2 * hy) return;
    const nx = Math.floor((W - 2 * hx) / sx + 1e-9) + 1, ny = Math.floor((H - 2 * hy) / sy + 1e-9) + 1;
    const ox = r.x0 + hx + (W - 2 * hx - (nx - 1) * sx) / 2, oy = r.y0 + hy + (H - 2 * hy - (ny - 1) * sy) / 2;
    for (let j = 0; j < ny; j++) for (let i = -1; i <= nx; i++) add(fn(ox + i * sx + (j & 1 ? rowShift : 0), oy + j * sy));
  };
  if (kind === 'diamond') {
    const c = cell || 18, a = (c - bridge * Math.SQRT2) / 2;
    grid(c, c / 2, c / 2, (x, y) => [[x, y - a], [x + a, y], [x, y + a], [x - a, y]]);
  } else if (kind === 'quatrefoil') {
    const c = cell || 22, R = (c - bridge) / 2;
    // four lobes: r(θ) between 0.68R (between lobes) and R (lobe tips at 0, 90, 180, 270 degrees)
    grid(c, c, 0, (x, y) => Array.from({ length: 64 }, (_, i) => { const th = 2 * Math.PI * i / 64, rr = R * (0.68 + 0.32 * Math.abs(Math.cos(2 * th)) ** 0.6); return [x + rr * Math.cos(th), y + rr * Math.sin(th)]; }));
  } else if (kind === 'hex') {
    const s = cell || 16, rin = (s - bridge) / 2, rc = rin / Math.cos(Math.PI / 6);
    grid(s, s * Math.sqrt(3) / 2, s / 2, (x, y) => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 2 + i * Math.PI / 3; return [x + rc * Math.cos(a), y + rc * Math.sin(a)]; }));
  } else if (kind === 'circles') {
    const c = cell || 14, R = (c - bridge) / 2;
    grid(c, c * Math.sqrt(3) / 2, c / 2, (x, y) => ellipsePts(x, y, R, R, 28));
  } else if (kind === 'snowflake') {
    // six arms with side branches, as one outline: r(θ) is high on the arms, lower on the branches
    const c = cell || 26, R = (c - bridge) / 2;
    const arm = (th, w) => Math.max(0, 1 - (Math.abs(th) / w) ** 2);
    const flake = (x, y, R) => Array.from({ length: 144 }, (_, i) => {
      const th = 2 * Math.PI * i / 144, a = ((th + Math.PI / 6) % (Math.PI / 3)) - Math.PI / 6; // angle from the nearest arm
      const rr = R * Math.max(0.36, arm(a, 0.16) , 0.7 * arm(Math.abs(a) - 0.42, 0.1));
      return [x + rr * Math.cos(th - Math.PI / 2), y + rr * Math.sin(th - Math.PI / 2)];
    });
    grid(c, c * 0.88, c / 2, (x, y) => flake(x, y, R));
  } else if (kind === 'stars') {
    const c = cell || 20, R = (c - bridge) / 2;
    const star = (x, y, R) => Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + Math.PI * i / 5, rr = i % 2 ? R * 0.45 : R; return [x + rr * Math.cos(a), y + 0.08 * R + rr * Math.sin(a)]; });
    grid(c, c * 0.9, c / 2, (x, y) => star(x, y, R));
  } else if (kind === 'lattice') {
    // eight-point stars on a square grid, a small square between each four stars
    const c = cell || 24, R = (c - bridge) / 2 - 0.4, ri = R * 0.66;
    const star8 = (x, y) => Array.from({ length: 16 }, (_, i) => { const a = Math.PI / 8 * i, rr = i % 2 ? ri : R; return [x + rr * Math.cos(a), y + rr * Math.sin(a)]; });
    grid(c, c, 0, star8);
    // the small squares sit in the gaps between four stars
    const big = out.length ? out.slice() : [];
    const xs = big.map(p => p.reduce((s, q) => s + q[0], 0) / p.length), ys = big.map(p => p.reduce((s, q) => s + q[1], 0) / p.length);
    const s = (c / Math.SQRT2 - R - bridge) * Math.SQRT2 * 0.92; // half diagonal: the square's sides face the star tips, a bridge away
    if (s > 1.6) for (let i = 0; i < big.length; i++) {
      const cx = xs[i] + c / 2, cy = ys[i] + c / 2;
      if (big.some((_, j) => Math.abs(xs[j] - xs[i] - c) < 0.1 && Math.abs(ys[j] - ys[i] - c) < 0.1)) add([[cx, cy - s], [cx + s, cy], [cx, cy + s], [cx - s, cy]]);
    }
  } else if (kind === 'scroll') {
    // paisley commas: a fat round head that thins into a curled tail, turned each way in turn
    const c = cell || 24, R = (c - bridge) / 2;
    const comma = (x, y, flip) => {
      const L = [], Rr = [], n = 26, rc = R * 0.52, a0 = Math.PI * 0.15, a1 = a0 + Math.PI * 1.25;
      for (let i = 0; i <= n; i++) {
        const u = i / n, a = a0 + (a1 - a0) * u, w = R * 0.46 * (1 - u) ** 0.8 + 0.25;
        const cx = rc * Math.cos(a), cy = rc * Math.sin(a), nx = Math.cos(a), ny = Math.sin(a);
        L.push([cx + nx * w, cy + ny * w]); Rr.push([cx - nx * w, cy - ny * w]);
      }
      // a round head at the start
      const head = Array.from({ length: 12 }, (_, i) => { const a = a0 + Math.PI + Math.PI * i / 11, w = R * 0.46 + 0.25; return [rc * Math.cos(a0) + w * Math.cos(a), rc * Math.sin(a0) + w * Math.sin(a)]; });
      const pts = [...L, ...Rr.reverse(), ...head.reverse().slice(1, -1)];
      // centre the comma on its box
      const bx = pts.map(p => p[0]), by = pts.map(p => p[1]), mx = (Math.min(...bx) + Math.max(...bx)) / 2, my = (Math.min(...by) + Math.max(...by)) / 2;
      return pts.map(([px, py]) => [x + (flip ? -(px - mx) : px - mx), y + py - my]);
    };
    let k = 0;
    grid(c, c, c / 2, (x, y) => comma(x, y, (k++ >> 0) % 2));
  } else if (kind === 'ornament') {
    // baubles with a little cap on top
    const c = cell || 22, R = (c - bridge) / 2 - 2;
    const bauble = (x, y) => {
      const cy = y + 1.6, cw = R * 0.32, ch = 3.2, pts = [];
      const aS = -Math.PI / 2 + Math.asin(cw / R);
      for (let i = 0; i <= 40; i++) { const a = aS + (2 * Math.PI - 2 * Math.asin(cw / R)) * i / 40; pts.push([x + R * Math.cos(a), cy + R * Math.sin(a)]); }
      const top = cy - Math.sqrt(R * R - cw * cw);
      pts.push([x - cw, top - ch], [x + cw, top - ch]);
      return pts;
    };
    grid(c, c, c / 2, bauble);
  } else if (kind === 'wave') {
    // wavy slots across the wall, broken into lengths so the wall stays strong
    const band = 4, rowStep = band + bridge + 3.2, amp = 2.4, period = 26, seg = 38, gap = Math.max(bridge + 1, 5);
    const rows = Math.floor((H - 2 * amp - band) / rowStep) + 1;
    const oy = r.y0 + amp + band / 2 + (H - 2 * amp - band - (rows - 1) * rowStep) / 2;
    for (let j = 0; j < rows; j++) {
      const yc = oy + j * rowStep, shift = (j & 1) ? (seg + gap) / 2 : 0;
      for (let x = r.x0 - shift; x < r.x1; x += seg + gap) {
        const a = Math.max(x, r.x0 + 1), b = Math.min(x + seg, r.x1 - 1); if (b - a < 12) continue;
        const n = Math.max(6, Math.ceil((b - a) / 1.5)), top = [], bot = [];
        for (let i = 0; i <= n; i++) { const X = a + (b - a) * i / n, Y = yc + amp * Math.sin(2 * Math.PI * (X - r.x0) / period); top.push([X, Y - band / 2]); bot.push([X, Y + band / 2]); }
        // round the slot ends a little
        add([...top, [b + 0.8, (top[n][1] + bot[n][1]) / 2], ...bot.reverse(), [a - 0.8, (top[0][1] + bot[n][1]) / 2]]);
      }
    }
  } else if (kind === 'floral') {
    // five-petal flowers, every other row turned
    const c = cell || 24, R = (c - bridge) / 2;
    const fl = (x, y, a0) => Array.from({ length: 80 }, (_, i) => { const th = 2 * Math.PI * i / 80, rr = R * (0.42 + 0.58 * Math.abs(Math.cos(2.5 * (th - a0))) ** 0.7); return [x + rr * Math.cos(th), y + rr * Math.sin(th)]; });
    let row = 0, lastY = null;
    grid(c, c * 0.88, c / 2, (x, y) => { if (y !== lastY) { row++; lastY = y; } return fl(x, y, row % 2 ? -Math.PI / 2 : Math.PI / 2); });
  } else if (kind === 'swirl') {
    // tapered spirals, turning one way then the other; the turns stay a bridge apart
    const c = cell || 28, wMax = 2.8, b = (wMax + bridge + 0.4) / (2 * Math.PI), turns = 1.55, th1 = 2 * Math.PI * turns;
    const r0 = 1.6, Rmax = r0 + b * th1 + wMax / 2;
    const k = Math.min(1, (c - bridge) / 2 / Rmax);
    const spiral = (x, y, dir, a0) => {
      const n = 70, L = [], Rr = [];
      for (let i = 0; i <= n; i++) {
        const th = th1 * i / n, rr = (r0 + b * th) * k, w = (1.1 + (wMax - 1.1) * i / n) / 2 * k, a = a0 + dir * th;
        const ux = Math.cos(a), uy = Math.sin(a);
        L.push([x + (rr + w) * ux, y + (rr + w) * uy]); Rr.push([x + (rr - w) * ux, y + (rr - w) * uy]);
      }
      return [...L, ...Rr.reverse()];
    };
    let j = 0;
    grid(c, c * 0.9, c / 2, (x, y) => spiral(x, y, (j++ % 2) ? 1 : -1, (j % 3) * 2.1));
  } else if (kind === 'geometric') {
    // rows of triangles, point up and point down in turn, each shrunk so the bridges are even
    const s = cell || 22, h = s * Math.sqrt(3) / 2, ins = bridge / 2, rin = s / (2 * Math.sqrt(3)) - ins, sc = rin / (s / (2 * Math.sqrt(3)));
    const ny = Math.floor(H / h), oy = r.y0 + (H - ny * h) / 2, nx0 = Math.floor((W - s / 2) / (s / 2)), nx = nx0 % 2 ? nx0 : nx0 - 1, ox = r.x0 + (W - (nx + 1) * s / 2) / 2;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const up = (i + j) % 2 === 0, x = ox + (i + 1) * s / 2, y0 = oy + j * h;
      const cy = up ? y0 + h * 2 / 3 : y0 + h / 3;
      const tri = up ? [[x, y0], [x + s / 2, y0 + h], [x - s / 2, y0 + h]] : [[x - s / 2, y0], [x + s / 2, y0], [x, y0 + h]];
      add(tri.map(([px, py]) => [x + (px - x) * sc, cy + (py - cy) * sc]));
    }
  } else if (kind === 'botanical') {
    // wavy vine slots across the wall with leaves along them
    const band = 2.6, amp = 4.5, period = 46, ll = 15, lw = 6.4, b0 = band / 2 + bridge + 0.4;
    const ext = amp + b0 + ll * 0.75 + lw / 2, rowStep = 2 * ext + bridge, seg = period * 1.5, gap = bridge + 3;
    const rows = Math.max(1, Math.floor((H - 2 * ext) / rowStep) + 1), oy = r.y0 + ext + (H - 2 * ext - (rows - 1) * rowStep) / 2;
    const leafAt = (bx, by, a) => {
      const pts = []; for (let i = 0; i <= 14; i++) { const u = i / 14; pts.push([ll * u, lw / 2 * Math.sin(Math.PI * u) ** 0.85]); }
      for (let i = 13; i > 0; i--) { const u = i / 14; pts.push([ll * u, -lw / 2 * Math.sin(Math.PI * u) ** 0.85]); }
      return pts.map(([u, v]) => [bx + u * Math.cos(a) - v * Math.sin(a), by + u * Math.sin(a) + v * Math.cos(a)]);
    };
    for (let j = 0; j < rows; j++) {
      const yc = oy + j * rowStep, ph = (j & 1) ? period / 2 : 0;
      const yAt = X => yc + amp * Math.sin(2 * Math.PI * (X - r.x0 + ph) / period);
      for (let x = r.x0 + 1; x < r.x1 - 12; x += seg + gap) {
        const a = x, e = Math.min(x + seg, r.x1 - 1); if (e - a < 14) continue;
        const n = Math.ceil((e - a) / 1.2), T = [], B = [];
        for (let i = 0; i <= n; i++) { const X = a + (e - a) * i / n, Y = yAt(X); T.push([X, Y - band / 2]); B.push([X, Y + band / 2]); }
        add([...T, [e + 0.6, yAt(e)], ...B.reverse(), [a - 0.6, yAt(a)]]);
        // a pair of leaves at every crest (pointing up) and trough (pointing down)
        const k0 = Math.ceil(((a - r.x0 + ph) / period - 0.25) * 2), k1 = Math.floor(((e - r.x0 + ph) / period - 0.25) * 2);
        for (let k = k0; k <= k1; k++) {
          const X = r.x0 - ph + (0.25 + k / 2) * period; if (X < a + 4 || X > e - 4) continue;
          const sg = Math.abs(k) % 2 === 0 ? 1 : -1, Y = yAt(X) + sg * b0, base = sg < 0 ? -Math.PI / 2 : Math.PI / 2;
          add(leafAt(X - 2.2, Y, base + sg * 0.7)); add(leafAt(X + 2.2, Y, base - sg * 0.7));
        }
      }
    }
  } else if (kind === 'celtic') {
    // a trefoil knot inside a ring: the strands are slots, broken where a strand passes under another
    const c = cell || Math.max(30, Math.min(72, H - 2, W - 2)), sw = c < 44 ? 2 : 2.4;
    const motif = (x, y) => {
      const s = (c - bridge) / 2 / 3.25, comps = [];
      comps.push(Array.from({ length: 240 }, (_, i) => { const u = 2 * Math.PI * i / 240; return [x + s * (Math.sin(u) + 2 * Math.sin(2 * u)), y + s * (Math.cos(u) - 2 * Math.cos(2 * u)) + s * 0.25]; }));
      comps.push(Array.from({ length: 200 }, (_, i) => { const u = 2 * Math.PI * i / 200; return [x + 2.15 * s * Math.cos(u), y + 0.25 * s + 2.15 * s * Math.sin(u)]; }));
      return knotSlots(comps, sw, bridge);
    };
    const s0 = motif(0, 0), xs = s0.flat().map(p => p[0]), ys = s0.flat().map(p => p[1]);
    const hx = Math.max(...xs.map(Math.abs)), hy = Math.max(...ys.map(Math.abs)), sx = 2 * hx + bridge + 1, sy = 2 * hy + bridge + 1;
    const nx = Math.max(0, Math.floor((W - 2 * hx) / sx) + 1), ny = Math.max(0, Math.floor((H - 2 * hy) / sy) + 1);
    const ox = r.x0 + hx + (W - 2 * hx - (nx - 1) * sx) / 2, oy = r.y0 + hy + (H - 2 * hy - (ny - 1) * sy) / 2;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const pcs = s0.filter(pc => pc.length).map(pc => pc.map(([px, py]) => [px + ox + i * sx, py + oy + j * sy]));
      if (pcs.every(pc => inside(pc) && clear(pc))) out.push(...pcs);
    }
  } else if (kind === 'mandala') {
    // a row (or a few rows) of mandala medallions
    const R = Math.max(14, Math.min(H, W, 120) / 2 - 0.5), step = 2 * R + bridge + 2;
    const nx = Math.max(1, Math.floor((W - 2 * R) / step) + 1), ny = Math.max(1, Math.floor((H - 2 * R) / step) + 1);
    const ox = r.x0 + R + (W - 2 * R - (nx - 1) * step) / 2, oy = r.y0 + R + (H - 2 * R - (ny - 1) * step) / 2;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const pcs = mandalaShapes(ox + i * step, oy + j * step, R, { br: Math.max(3.4, bridge + 0.4) });
      if (pcs.every(pc => inside(pc) && clear(pc))) out.push(...pcs);
    }
  }
  return out;
}
// Knot strands as slots: each closed strand is cut into pieces where it passes under another strand,
// so every bit of wood between the slots stays joined to the rest of the wall.
function knotSlots(comps, sw, bridge) {
  const arc = comps.map(c => { const s = [0]; for (let i = 1; i <= c.length; i++) s.push(s[i - 1] + Math.hypot(c[i % c.length][0] - c[i - 1][0], c[i % c.length][1] - c[i - 1][1])); return s; });
  const segs = [];
  comps.forEach((c, ci) => c.forEach((p, i) => segs.push({ ci, i, a: p, b: c[(i + 1) % c.length] })));
  const X = [];
  for (let m = 0; m < segs.length; m++) for (let n = m + 1; n < segs.length; n++) {
    const A = segs[m], B = segs[n];
    if (A.ci === B.ci) { const L = comps[A.ci].length, d = Math.abs(A.i - B.i); if (d < 3 || d > L - 3) continue; }
    const r = [A.b[0] - A.a[0], A.b[1] - A.a[1]], q = [B.b[0] - B.a[0], B.b[1] - B.a[1]], den = r[0] * q[1] - r[1] * q[0];
    if (Math.abs(den) < 1e-12) continue;
    const w = [B.a[0] - A.a[0], B.a[1] - A.a[1]], u = (w[0] * q[1] - w[1] * q[0]) / den, v = (w[0] * r[1] - w[1] * r[0]) / den;
    if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
    const sin = Math.abs(den) / (Math.hypot(...r) * Math.hypot(...q));
    const at = (S, i, f) => arc[S.ci][i] + f * (arc[S.ci][i + 1] - arc[S.ci][i]);
    X.push({ sin, ends: [{ ci: A.ci, s: at(A, A.i, u) }, { ci: B.ci, s: at(B, B.i, v) }], under: -1 });
  }
  // over, under, over, under along every strand
  for (let ci = 0; ci < comps.length; ci++) {
    const ev = [];
    for (const x of X) x.ends.forEach((e, k) => { if (e.ci === ci) ev.push({ x, k, s: e.s }); });
    ev.sort((a, b) => a.s - b.s);
    if (!ev.length) continue;
    const f = ev.findIndex(e => e.x.under >= 0);
    let under = f < 0 ? false : ((e => e.x.under === e.k)(ev[f]) !== (f % 2 === 1));
    ev.forEach(e => { if (e.x.under < 0) e.x.under = under ? e.k : 1 - e.k; under = !under; });
  }
  const pieces = [];
  comps.forEach((c, ci) => {
    const S = arc[ci], Ltot = S[c.length];
    const cuts = [];
    for (const x of X) x.ends.forEach((e, k) => {
      if (e.ci !== ci || x.under !== k) return;
      const cos = Math.sqrt(Math.max(0, 1 - x.sin ** 2));
      cuts.push({ s: e.s, half: (sw / 2 + bridge + sw / 2 * cos) / Math.max(0.35, x.sin) + 1.6 });
    });
    cuts.sort((a, b) => a.s - b.s);
    if (!cuts.length) return;
    const pointAt = sv => {
      sv = ((sv % Ltot) + Ltot) % Ltot;
      let i = 0; while (i < c.length - 1 && S[i + 1] < sv) i++;
      const f = (sv - S[i]) / ((S[i + 1] - S[i]) || 1), P0 = c[i], P1 = c[(i + 1) % c.length];
      return [P0[0] + (P1[0] - P0[0]) * f, P0[1] + (P1[1] - P0[1]) * f];
    };
    for (let i = 0; i < cuts.length; i++) {
      const nx = cuts[(i + 1) % cuts.length];
      const a = cuts[i].s + cuts[i].half, b = (i + 1 < cuts.length ? nx.s : nx.s + Ltot) - nx.half;
      if (b - a < 2.5) continue;
      const n = Math.max(4, Math.ceil((b - a) / 0.6)), pts = [];
      for (let j = 0; j <= n; j++) pts.push(pointAt(a + (b - a) * j / n));
      pieces.push(openSlot(pts, sw));
    }
  });
  return pieces;
}
function openSlot(pts, w) {
  const L = [], R = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
    L.push([pts[i][0] - dy / d * w / 2, pts[i][1] + dx / d * w / 2]); R.push([pts[i][0] + dy / d * w / 2, pts[i][1] - dx / d * w / 2]);
  }
  // round ends
  const cap = (P, Q, from) => { const out = []; const a0 = Math.atan2(from[1] - P[1], from[0] - P[0]); for (let k = 1; k < 6; k++) { const a = a0 - Math.PI * k / 6; out.push([P[0] + w / 2 * Math.cos(a), P[1] + w / 2 * Math.sin(a)]); } return out; };
  return [...L, ...cap(pts[n - 1], null, L[n - 1]), ...R.reverse(), ...cap(pts[0], null, R[R.length - 1])];
}

// ---------------- mandala, tabs and the ballerina (our own drawings) ----------------
// Mandala of cut-through holes in a disc of radius R round (cx, cy): petals, small petals and dots, every bridge >= 3 mm.
// With `plain` > 0 the middle stays solid wood (radius plain) for a picture; otherwise a little flower is cut there.
function mandalaShapes(cx, cy, R, { plain = 0, br = 3.4 } = {}) {
  const out = [];
  const petal = (N, ra, rb, wmax, phase) => {
    if (rb - ra < 6) return;
    for (let k = 0; k < N; k++) {
      const th = phase + 2 * Math.PI * k / N, n = 18, L = [], Rr = [];
      for (let i = 0; i <= n; i++) {
        const u = i / n, rho = ra + (rb - ra) * u;
        const w = Math.max(0, Math.min(wmax * Math.sin(Math.PI * u) ** 0.85, Math.PI / N - (br / 2 + 0.3) / rho));
        L.push([cx + rho * Math.cos(th - w), cy + rho * Math.sin(th - w)]);
        Rr.push([cx + rho * Math.cos(th + w), cy + rho * Math.sin(th + w)]);
      }
      out.push([...L, ...Rr.reverse().slice(1, -1)]);
    }
  };
  let r0;
  if (plain > 0) r0 = plain;
  else {
    const rc = Math.max(3, R * 0.12);
    out.push(ellipsePts(cx, cy, rc, rc, 40));
    r0 = rc;
  }
  const r1 = r0 + br, r2 = r0 + (R - r0) * 0.55;
  petal(8, r1, r2, 0.3, -Math.PI / 2);
  const r3 = r2 + br, r4 = r0 + (R - r0) * 0.86;
  petal(16, r3, r4, 0.16, -Math.PI / 2 + Math.PI / 16);
  // ring of dots
  const N3 = 24, rd = (R + r4 + br) / 2, dr = Math.min((R - r4 - br) / 2, (2 * Math.PI * rd / N3 - br) / 2);
  if (dr >= 1.2) for (let k = 0; k < N3; k++) { const a = -Math.PI / 2 + 2 * Math.PI * k / N3; out.push(ellipsePts(cx + rd * Math.cos(a), cy + rd * Math.sin(a), dr, dr, 20)); }
  return out;
}
// A plate with two tabs on its bottom edge (tabs t deep) and the matching slot centres along its width.
function tabPlate(w, h, t, tabW = 12) {
  const xs = [w * 0.25, w * 0.75], pts = [[0, 0], [w, 0], [w, h]];
  for (const c of [...xs].reverse()) pts.push([c + tabW / 2, h], [c + tabW / 2, h + t], [c - tabW / 2, h + t], [c - tabW / 2, h]);
  pts.push([0, h]);
  return { pts, xs, tabW };
}
const slotAt = (x0, y0, len, t, kerf) => hole(rectPts(x0 - 0.1, y0 - 0.05, x0 + len + 0.1, y0 + t + 0.05), kerf);
// box with an open top: bottom with B edges, walls with a flat top edge
function openTray(name, label, L, W, H, t, kerf) {
  return [
    { name: `${name}-bottom`, label: `${label}: bottom`, w: L, h: W, cut: [panel(L, W, ['B', 'B', 'B', 'B'], t, kerf)], eng: [], score: [] },
    { name: `${name}-front`, label: `${label}: front`, w: L, h: H, cut: [panel(L, H, ['flat', 'A', 'A', 'A'], t, kerf)], eng: [], score: [] },
    { name: `${name}-back`, label: `${label}: back`, w: L, h: H, cut: [panel(L, H, ['flat', 'A', 'A', 'A'], t, kerf)], eng: [], score: [] },
    { name: `${name}-left`, label: `${label}: left`, w: W, h: H, cut: [panel(W, H, ['flat', 'B', 'A', 'B'], t, kerf)], eng: [], score: [] },
    { name: `${name}-right`, label: `${label}: right`, w: W, h: H, cut: [panel(W, H, ['flat', 'B', 'A', 'B'], t, kerf)], eng: [], score: [] },
  ];
}
// Ballerina on pointe, arms up: overlapping simple shapes in a 100 box (the cutter joins them).
const capsule = (pts, r) => {
  const out = [];
  for (let i = 0; i < pts.length; i++) out.push(ellipsePts(pts[i][0], pts[i][1], r, r, 20));
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l * r, ny = dx / l * r;
    out.push([[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]]);
  }
  return out;
};
function ccw(p) { return area(p) < 0 ? [...p].reverse() : p; }
function ballerina() {
  const sh = [];
  sh.push(ellipsePts(50, 15, 6, 6.6, 36));                       // head
  sh.push(ellipsePts(53.5, 9.5, 3.2, 3, 20));                    // bun
  sh.push([[48.6, 20], [51.4, 20], [51.8, 25], [48.2, 25]]);     // neck
  sh.push([[43.5, 25], [56.5, 25], [54.6, 36], [53.2, 46], [46.8, 46], [45.4, 36]]); // bodice
  sh.push(...capsule([[45, 26.5], [37, 18], [33.5, 8], [38.5, 3.5]], 1.9));  // left arm up
  sh.push(...capsule([[55, 26.5], [63, 18], [66.5, 8], [61.5, 3.5]], 1.9));  // right arm up
  // tutu: a wide disc seen from the side, with a zigzag hem
  const tu = [[46, 43], [54, 43], [66, 46.5], [76, 51.5]];
  for (let i = 0; i <= 16; i++) { const x = 76 - 52 * i / 16; tu.push([x, i % 2 ? 57.5 : 54]); }
  tu.push([24, 51.5], [34, 46.5]);
  sh.push(tu);
  sh.push(...capsule([[48, 56], [47.4, 76], [48.2, 95]], 2.2));  // standing leg on pointe
  sh.push(...capsule([[52, 56], [62, 70], [74, 80]], 2.2));      // leg stretched out behind
  sh.push(ellipsePts(48.3, 96.5, 1.9, 2.2, 16));
  return sh.map(p => poly(ccw(p)));
}
export const TISSUE_MOTIFS = { ballerina: { label: 'Ballerina', group: 'celebrate', get d() { return this._d ??= ballerina(); } } };
for (const k of Object.keys(TISSUE_MOTIFS)) if (!MOTIFS[k]) MOTIFS[k] = TISSUE_MOTIFS[k];

// ---------------- styles ----------------
// standard cover walls (open bottom, finger-jointed top), optionally with a pattern on the walls
function coverParts({ X, Y, Z, t, kerf, pattern, front = 'art', topHole }) {
  const M = 8; // margin from edges and joints for pattern holes
  const wall = (name, label, w, edges, decorate) => {
    const cut = [panel(w, Z, edges, t, kerf)], part = { name, label, w, h: Z, cut, eng: [], score: [] };
    const r = { x0: t + M, y0: t + M, x1: w - t - M, y1: Z - M };
    if (decorate === 'art') part.artRect = { x0: 2 * t + 10, y0: t + 10, x1: w - 2 * t - 10, y1: Z - 10 };
    else if (decorate === 'plaque') {
      const pw = Math.min(w * 0.55, w - 2 * t - 2 * M - 30), ph = Math.min(Z * 0.42, Z - t - 2 * M - 20);
      const k = { x0: w / 2 - pw / 2, y0: (t + Z) / 2 - ph / 2, x1: w / 2 + pw / 2, y1: (t + Z) / 2 + ph / 2 };
      part.artRect = { x0: k.x0 + 3, y0: k.y0 + 3, x1: k.x1 - 3, y1: k.y1 - 3 };
      for (const s of patternShapes(pattern, r, { keepOut: k })) cut.push(hole(s, kerf));
    } else if (decorate === 'pattern') for (const s of patternShapes(pattern, r)) cut.push(hole(s, kerf));
    return part;
  };
  const dec = which => pattern ? (which === 'front' ? 'plaque' : 'pattern') : (which === 'front' && front === 'art' ? 'art' : null);
  const top = { name: 'top', label: 'Top', w: X, h: Y, cut: [panel(X, Y, ['B', 'B', 'B', 'B'], t, kerf), ...(topHole ? [topHole] : [])], eng: [], score: [] };
  return [top,
    wall('front', 'Front', X, ['A', 'A', 'flat', 'A'], dec('front')),
    wall('back', 'Back', X, ['A', 'A', 'flat', 'A'], dec('back')),
    wall('left', 'Left side', Y, ['A', 'B', 'flat', 'B'], dec('left')),
    wall('right', 'Right side', Y, ['A', 'B', 'flat', 'B'], dec('right'))];
}
function openingHole(kind, cx, cy, L, W, kerf) {
  if (kind === 'round') return hole(ellipsePts(cx, cy, L / 2, L / 2, 64), kerf);
  if (kind === 'slot') return hole(roundRectPts(cx - L / 2, cy - W / 2, cx + L / 2, cy + W / 2, W / 2, 8), kerf);
  return hole(ellipsePts(cx, cy, L / 2, W / 2, 64), kerf);
}

export function tissueBox2({ style = 'cube', L, Wd, H, t = 3, kerf = 0.1, pattern = 'diamond', opening = 'oval', theme = 'ballerina', animal = 'cat' } = {}) {
  const S = SIZES[style] || SIZES.pattern;
  L = Math.max(30, Math.min(280, L ?? S[0])); Wd = Math.max(25, Math.min(280, Wd ?? S[1])); H = Math.max(20, Math.min(280, H ?? S[2]));
  if (!TISSUE_PATTERNS[pattern]) pattern = 'diamond';
  const notes = [], steps = [];
  let parts = [], outer, view;
  const X = L + 2 * t, Y = Wd + 2 * t;

  if (style === 'cube' || style === 'pattern') {
    const Z = H + t, cube = style === 'cube';
    const oL = cube ? Math.min(Wd * 0.55, 70) : Math.min(L * 0.6, 150), oW = cube ? oL : Math.min(Wd * 0.36, 45);
    const topHole = openingHole(cube ? 'round' : (opening === 'slot' ? 'slot' : 'oval'), X / 2, Y / 2, oL, oW, kerf);
    parts = coverParts({ X, Y, Z, t, kerf, pattern: cube ? null : pattern, topHole });
    outer = [X, Y, Z];
    if (cube) notes.push('Made for the tall square tissue boxes. The round hole is in the middle of the top.');
    else notes.push(`The walls have a cut-through ${TISSUE_PATTERNS[pattern].toLowerCase()} pattern with a plain panel on the front for a name. Lift the pieces out of the holes gently.`);
    steps.push('Join the four walls at the finger joints and glue them.', 'Glue the top onto the walls.', 'Sand the edges, then slip the cover over the tissue box from above.');
  } else if (style === 'refill') {
    // floor plate rests on two rails 8 mm above the table and slides out through a slot in the right wall
    const railH = 8, clr = 0.6, Z = t + H + t + clr + railH;
    const topHole = openingHole(opening === 'slot' ? 'slot' : 'oval', X / 2, Y / 2, Math.min(L * 0.6, 150), Math.min(Wd * 0.36, 45), kerf);
    parts = coverParts({ X, Y, Z, t, kerf, pattern: null, topHole });
    const right = parts.find(p => p.name === 'right');
    const sy1 = Z - railH, sy0 = sy1 - t - clr; // slot just above the rails
    right.cut.push(hole(rectPts(t + 3, sy0, Y - t - 3, sy1), kerf)); // 3 mm of wood left beside the finger joints
    right.label = 'Right side (with the slot for the floor)';
    const fw = Wd - 8, fl = L + t + 6; // 1 mm narrower than the slot on each side // floor goes through the slot and sticks out 6 mm as a pull
    parts.push({ name: 'floor', label: 'Sliding floor', w: fl, h: fw, cut: [outline(roundRectPts(0, 0, fl, fw, 2), kerf), hole(roundRectPts(fl - 5, fw / 2 - 12, fl - 2, fw / 2 + 12, 1.4), kerf)], eng: [], score: [] });
    // each rail is two strips glued face to face (2 x t thick), so the floor rests 2 mm on each rail
    for (const i of [1, 2, 3, 4]) parts.push({ name: `rail-${i}`, label: `Rail strip ${i} (two strips glued together make one rail)`, w: L, h: railH, cut: [outline(rectPts(0, 0, L, railH), kerf)], eng: [], score: [] });
    outer = [X, Y, Z];
    notes.push('The floor slides out through the slot in the right wall, so you can drop in a new tissue pack without lifting the cover.');
    steps.push('Join the four walls and the top at the finger joints and glue them.', 'Glue the rail strips together in pairs. Glue one rail inside each long wall, flush with the bottom edge, so the top of the rails lines up with the bottom of the slot.', 'Slide the floor in through the slot on top of the rails. Pull it out by its end to refill.');
  } else if (style === 'roof') {
    // walls Hw tall, gable ends with a pitched top, two roof panels that leave a slot along the ridge
    const Hw = H + 2, rise = Y * 0.32, gap = 22, over = 6;
    const sideZ = Hw;
    const gableH = Hw + rise;
    // gable end: finger joints on the walled part of both sides, a triangle on top
    const g = fingerPts(Y, Hw, ['flat', 'B', 'flat', 'B'], t);
    const gablePts = g.build().map(([x, y]) => [x, y + rise]);
    // insert the apex between the top-left and top-right corners (first two corner points)
    const i1 = gablePts.findIndex(([x, y], i) => i > 0 && Math.abs(y - rise) < 1e-9 && x > Y / 2);
    gablePts.splice(i1, 0, [Y / 2, 0]);
    for (const nm of ['front', 'back']) parts.push({ name: `gable-${nm}`, label: `Gable end (${nm})`, w: Y, h: gableH, cut: [outline(gablePts, kerf)], eng: [], score: [], ...(nm === 'front' ? { artRect: { x0: 2 * t + 8, y0: rise + 6, x1: Y - 2 * t - 8, y1: gableH - 8 } } : {}) });
    for (const nm of ['left', 'right']) parts.push({ name: `wall-${nm}`, label: `Long wall (${nm})`, w: X, h: sideZ, cut: [panel(X, sideZ, ['flat', 'A', 'flat', 'A'], t, kerf)], eng: [], score: [] });
    const slope = Math.hypot(Y / 2, rise), pw = slope + over - gap / 2, pl = X + 2 * over;
    for (const nm of ['left', 'right']) {
      const p = { name: `roof-${nm}`, label: `Roof (${nm})`, w: pl, h: pw, cut: [outline(rectPts(0, 0, pl, pw), kerf)], eng: [], score: [] };
      // shingles: scored rows on the roof (blue lines, set them to a light engrave)
      for (let y = 9; y < pw - 3; y += 9) p.score.push(`M${f(3)} ${f(y)}L${f(pl - 3)} ${f(y)}`);
      parts.push(p);
    }
    outer = [pl, Y + 2 * over, gableH];
    notes.push('The tissue comes out of the slot along the ridge of the roof. The roof rows are score lines: give them a light power so they only mark the wood.');
    steps.push('Join the two gable ends and the two long walls at the finger joints and glue them.', 'Lay each roof panel on the sloping tops of the gables with its long edge over the wall, so it overhangs a little at the eaves and the ends, and glue it.', `Leave the ${gap} mm gap at the ridge open for the tissue.`, 'Slip the house over the tissue box from above.');
  } else if (style === 'legs') {
    // furniture look: an arch cut out of the bottom of every wall leaves a leg at each corner
    const legW = 18, archH = 12, Z = H + t + 6;
    const arch = (w, z) => { // bottom side from right to left, with the arch between the legs
      const a = w - legW, b = legW, n = 28, out = [[a, z]];
      for (let i = 1; i < n; i++) { const u = i / n, x = a + (b - a) * u, y = z - archH * Math.sin(Math.PI * u) ** 0.7; out.push([x, y]); }
      out.push([b, z]); return out;
    };
    const mk = (name, label, w, edges, art) => {
      const fp = fingerPts(w, Z, edges, t);
      return { name, label, w, h: Z, cut: [outline(fp.build({ 2: arch(w, Z) }), kerf)], eng: [], score: [], ...(art ? { artRect: { x0: 2 * t + 10, y0: t + 10, x1: w - 2 * t - 10, y1: Z - archH - 6 } } : {}) };
    };
    const topHole = openingHole(opening === 'slot' ? 'slot' : 'oval', X / 2, Y / 2, Math.min(L * 0.6, 150), Math.min(Wd * 0.36, 45), kerf);
    parts = [{ name: 'top', label: 'Top', w: X, h: Y, cut: [panel(X, Y, ['B', 'B', 'B', 'B'], t, kerf), topHole], eng: [], score: [] },
      mk('front', 'Front', X, ['A', 'A', 'flat', 'A'], true), mk('back', 'Back', X, ['A', 'A', 'flat', 'A']),
      mk('left', 'Left side', Y, ['A', 'B', 'flat', 'B']), mk('right', 'Right side', Y, ['A', 'B', 'flat', 'B'])];
    // a moulding strip round the top edge (optional trim)
    outer = [X, Y, Z];
    notes.push(`Each wall has an arch cut from its bottom edge, leaving a ${legW} mm leg at every corner, like a little chest of drawers.`);
    steps.push('Join the four walls at the finger joints and glue them.', 'Glue the top on.', 'Sand the arches smooth and slip the cover over the tissue box.');
  } else if (style === 'wallmount') {
    // closed box, opening in the floor, lift-off lid on top, a tall back plate with two keyholes
    const Z = H + t;
    const floorHole = openingHole(opening === 'slot' ? 'slot' : 'oval', X / 2, Y / 2, Math.min(L * 0.6, 150), Math.min(Wd * 0.36, 45), kerf);
    parts = [
      { name: 'floor', label: 'Floor (with the opening, tissues pull down)', w: X, h: Y, cut: [panel(X, Y, ['B', 'B', 'B', 'B'], t, kerf), floorHole], eng: [], score: [] },
      { name: 'front', label: 'Front', w: X, h: Z, cut: [panel(X, Z, ['flat', 'A', 'A', 'A'], t, kerf)], eng: [], score: [], artRect: { x0: 2 * t + 10, y0: 10, x1: X - 2 * t - 10, y1: Z - t - 10 } },
      { name: 'back', label: 'Back', w: X, h: Z, cut: [panel(X, Z, ['flat', 'A', 'A', 'A'], t, kerf)], eng: [], score: [] },
      { name: 'left', label: 'Left side', w: Y, h: Z, cut: [panel(Y, Z, ['flat', 'B', 'A', 'B'], t, kerf)], eng: [], score: [] },
      { name: 'right', label: 'Right side', w: Y, h: Z, cut: [panel(Y, Z, ['flat', 'B', 'A', 'B'], t, kerf)], eng: [], score: [] },
    ];
    const lip = [L - 0.6, Wd - 0.6];
    parts.push({ name: 'lid', label: 'Lid (lifts off to refill)', w: X, h: Y, cut: [outline(roundRectPts(0, 0, X, Y, 2), kerf)], eng: [], score: [] });
    parts.push({ name: 'lid-lip', label: 'Lid lip (glue under the lid)', w: lip[0], h: lip[1], cut: [outline(roundRectPts(0, 0, lip[0], lip[1], 1), kerf)], eng: [], score: [] });
    // hanging plate: as wide as the box, 45 mm taller, two keyholes in the part above the box
    const ph = Z + 45, plate = { name: 'hanging-plate', label: 'Hanging plate (glue to the back)', w: X, h: ph, cut: [outline(roundRectPts(0, 0, X, ph, 6), kerf)], eng: [], score: [] };
    for (const kx of [X * 0.25, X * 0.75]) {
      // keyhole: a round hole for the screw head (9 mm) with a 4 mm slot going up for the screw neck
      const R = 4.5, cy = 27, h = Math.sqrt(R * R - 4), top = 14, kp = [[kx + 2, cy - h], [kx + 2, top + 2]];
      for (let i = 1; i < 12; i++) { const a = -Math.PI * i / 12; kp.push([kx + 2 * Math.cos(a), top + 2 + 2 * Math.sin(a)]); }
      kp.push([kx - 2, top + 2], [kx - 2, cy - h]);
      const sA = Math.atan2(-h, -2), eA = Math.atan2(-h, 2) - 2 * Math.PI;
      for (let i = 1; i < 30; i++) { const a = sA + (eA - sA) * i / 30; kp.push([kx + R * Math.cos(a), cy + R * Math.sin(a)]); }
      plate.cut.push(hole(kp, kerf));
    }
    parts.push(plate);
    outer = [X, Y + t, ph];
    notes.push('Fix two screws in the wall the same distance apart as the keyholes, leave the heads out 3 mm, and hang the box on them. Put the tissue box in with its opening facing down.');
    steps.push('Join the four walls and the floor at the finger joints and glue them.', 'Glue the hanging plate to the back so its top part with the keyholes stands above the box.', 'Glue the lip centred under the lid. The lid lifts off to put a new tissue box in.');
  } else if (style === 'car') {
    // slim closed box, lift-off lid with a long slot, two strap slots in the floor for a sun visor strap
    const Z = H + t;
    parts = [
      { name: 'floor', label: 'Floor (strap slots)', w: X, h: Y, cut: [panel(X, Y, ['B', 'B', 'B', 'B'], t, kerf)], eng: [], score: [] },
      { name: 'front', label: 'Front', w: X, h: Z, cut: [panel(X, Z, ['flat', 'A', 'A', 'A'], t, kerf)], eng: [], score: [] },
      { name: 'back', label: 'Back', w: X, h: Z, cut: [panel(X, Z, ['flat', 'A', 'A', 'A'], t, kerf)], eng: [], score: [] },
      { name: 'left', label: 'Left end', w: Y, h: Z, cut: [panel(Y, Z, ['flat', 'B', 'A', 'B'], t, kerf)], eng: [], score: [] },
      { name: 'right', label: 'Right end', w: Y, h: Z, cut: [panel(Y, Z, ['flat', 'B', 'A', 'B'], t, kerf)], eng: [], score: [] },
    ];
    const floor = parts[0];
    for (const sx of [X * 0.22, X * 0.78]) floor.cut.push(hole(roundRectPts(sx - 2.5, Y / 2 - 14, sx + 2.5, Y / 2 + 14, 2), kerf));
    const lip = [L - 0.6, Wd - 0.6];
    parts.push({ name: 'lid', label: 'Lid (slot for the tissues)', w: X, h: Y, cut: [outline(roundRectPts(0, 0, X, Y, 8), kerf), openingHole('slot', X / 2, Y / 2, Math.min(L * 0.65, 130), Math.min(Wd * 0.18, 14), kerf)], eng: [], score: [], artRect: { x0: 10, y0: 6, x1: X - 10, y1: Y / 2 - Math.min(Wd * 0.18, 14) / 2 - 4 } });
    parts.push({ name: 'lid-lip', label: 'Lid lip (glue under the lid)', w: lip[0], h: lip[1], cut: [outline(roundRectPts(0, 0, lip[0], lip[1], 3), kerf), openingHole('slot', lip[0] / 2, lip[1] / 2, Math.min(L * 0.65, 130) + 6, Math.min(Wd * 0.18, 14) + 6, kerf)], eng: [], score: [] });
    outer = [X, Y, Z + t];
    notes.push('Thread a strap or a wide elastic band through the two slots in the floor and round the car sun visor. Made for slim car tissue packs.');
    steps.push('Join the four walls and the floor at the finger joints and glue them.', 'Glue the lip centred under the lid, with the two slots lined up.', 'Thread the strap through the floor slots, put the tissue pack in and press the lid on.');
  } else if (style === 'napkin') {
    // two tall sides with a curved top, standing in slots of a base plate; a bar at each end keeps the gap
    const len = L, gapW = Wd, sideH = H, tabW = 14, tabs = [len * 0.2, len * 0.8], ext = 8;
    const sidePts = () => {
      // bottom edge with two tabs going down by t, curved top (a soft double wave)
      const pts = [[0, sideH]];
      for (const c of tabs) pts.push([c - tabW / 2, sideH], [c - tabW / 2, sideH + t], [c + tabW / 2, sideH + t], [c + tabW / 2, sideH]);
      pts.push([len, sideH]);
      // curved top: high at both ends, dipping to 45% of the height in the middle for an easy grab
      const n = 60, low = sideH * 0.45;
      for (let i = 0; i <= n; i++) { const u = i / n; pts.push([len * (1 - u), 8 + (low - 8) * Math.sin(Math.PI * u) ** 1.5]); }
      return pts;
    };
    const sp = sidePts();
    const r = { x0: 10, y0: sideH * 0.45 + 8, x1: len - 10, y1: sideH - 10 };
    for (const nm of ['front', 'back']) {
      const part = { name: `side-${nm}`, label: `Side (${nm})`, w: len, h: sideH + t, cut: [outline(sp, kerf)], eng: [], score: [] };
      if (nm === 'front') part.artRect = { x0: r.x0 + 6, y0: r.y0, x1: r.x1 - 6, y1: r.y1 };
      else for (const s of patternShapes(pattern, r, { bridge: 3 })) part.cut.push(hole(s, kerf));
      parts.push(part);
    }
    const bw = len + 2 * ext, bh = gapW + 2 * t + 2 * ext;
    const base = { name: 'base', label: 'Base', w: bw, h: bh, cut: [outline(roundRectPts(0, 0, bw, bh, 8), kerf)], eng: [], score: [] };
    for (const yy of [ext, ext + t + gapW]) for (const c of tabs) base.cut.push(hole(rectPts(ext + c - tabW / 2 - 0.1, yy - 0.1, ext + c + tabW / 2 + 0.1, yy + t + 0.1), kerf));
    parts.push(base);
    for (const i of [1, 2]) parts.push({ name: `spacer-${i}`, label: `Spacer ${i} (glue between the sides at an end)`, w: gapW, h: 20, cut: [outline(rectPts(0, 0, gapW, 20), kerf)], eng: [], score: [] });
    outer = [bw, bh, sideH + t];
    notes.push(`The sides stand ${gapW} mm apart for the napkins. The back side has a cut-through ${TISSUE_PATTERNS[pattern].toLowerCase()} pattern; the front is plain for a name or picture.`);
    steps.push('Push the tabs of both sides into the slots of the base and glue them.', 'Glue a spacer between the sides at each end, low down, to keep them straight.', 'Stand the napkins between the sides.');
  } else if (style === 'mandala') {
    // square cover, walls joined at the corners, a lift-off lid with an oval slot, a mandala cut through every wall
    const Z = H, M = 8;
    const wall = (name, label, w, edges, front) => {
      const part = { name, label, w, h: Z, cut: [panel(w, Z, edges, t, kerf)], eng: [], score: [] };
      const r = { x0: t + M, y0: t + M, x1: w - t - M, y1: Z - M }, cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2;
      const R = Math.min(r.x1 - r.x0, r.y1 - r.y0) / 2, plain = front ? Math.max(15, R * 0.42) : 0;
      for (const sh of mandalaShapes(cx, cy, R, { plain })) part.cut.push(hole(sh, kerf));
      if (front) { const a = (plain - 3) / Math.SQRT2; part.artRect = { x0: cx - a, y0: cy - a, x1: cx + a, y1: cy + a }; }
      return part;
    };
    parts = [wall('front', 'Front (picture in the middle)', X, ['flat', 'A', 'flat', 'A'], true), wall('back', 'Back', X, ['flat', 'A', 'flat', 'A']),
      wall('left', 'Left side', Y, ['flat', 'B', 'flat', 'B']), wall('right', 'Right side', Y, ['flat', 'B', 'flat', 'B'])];
    const oL = Math.min(L * 0.55, 70), oW = Math.min(Wd * 0.3, 30), lip = [L - 0.6, Wd - 0.6];
    parts.unshift({ name: 'lid', label: 'Lid (lifts off)', w: X + 4, h: Y + 4, cut: [outline(roundRectPts(0, 0, X + 4, Y + 4, 5), kerf), openingHole(opening === 'slot' ? 'slot' : 'oval', (X + 4) / 2, (Y + 4) / 2, oL, oW, kerf)], eng: [], score: [] });
    parts.push({ name: 'lid-lip', label: 'Lid lip (glue under the lid)', w: lip[0], h: lip[1], cut: [outline(roundRectPts(0, 0, lip[0], lip[1], 2), kerf), openingHole(opening === 'slot' ? 'slot' : 'oval', lip[0] / 2, lip[1] / 2, oL + 6, oW + 6, kerf)], eng: [], score: [] });
    outer = [X + 4, Y + 4, Z + t];
    notes.push('Every wall has a mandala cut right through it. The middle of the front stays solid for the picture or name. Lift the small pieces out of the holes gently.');
    steps.push('Join the four walls at the finger joints and glue them, with the open side at the bottom.', 'Glue the lip centred under the lid, with the two openings lined up.', 'Slip the walls over the tissue box and set the lid on top. Lift the lid to change the box.');
  } else if (style === 'desk') {
    // tissue cover on a base plate, with a pen cup and a phone slot on the right
    L = Math.min(L, 208 - 2 * t);
    const X2 = L + 2 * t, Z = H + t, m = 6, cupS = 60, cupH = Math.min(100, Math.max(60, H)), right = 70;
    const topHole = openingHole(opening === 'slot' ? 'slot' : 'oval', X2 / 2, Y / 2, Math.min(L * 0.6, 130), Math.min(Wd * 0.36, 40), kerf);
    parts = coverParts({ X: X2, Y, Z, t, kerf, pattern: null, topHole });
    const bw = m + X2 + 8 + right + m, bh = Y + 2 * m, rx = m + X2 + 8;
    const base = { name: 'base', label: 'Base plate', w: bw, h: bh, cut: [outline(roundRectPts(0, 0, bw, bh, 8), kerf)], eng: [], score: [] };
    base.score.push(poly(rectPts(m - 0.5, m - 0.5, m + X2 + 0.5, m + Y + 0.5)));
    parts.push(base);
    // pen cup at the back right
    const cx0 = rx + (right - cupS) / 2;
    base.score.push(poly(rectPts(cx0, m, cx0 + cupS, m + cupS)));
    parts.push(...openTray('cup', 'Pen cup', cupS, cupS, cupH, t, kerf));
    // phone slot in front of the cup: a back rest and a front lip standing in slots, 12 mm apart
    const pw = right - 8, gapP = 12, backH = Math.max(40, Math.min(70, H - 10)), lipH = 16;
    const yb = m + cupS + 6, yl = Math.min(bh - m - t - 2, yb + t + gapP);
    const bp = tabPlate(pw, backH, t), lp = tabPlate(pw, lipH, t), px0 = rx + 4;
    parts.push({ name: 'phone-back', label: 'Phone rest (back)', w: pw, h: backH + t, cut: [outline(bp.pts, kerf)], eng: [], score: [] });
    parts.push({ name: 'phone-lip', label: 'Phone lip (front)', w: pw, h: lipH + t, cut: [outline(lp.pts, kerf)], eng: [], score: [] });
    for (const c of bp.xs) base.cut.push(slotAt(px0 + c - bp.tabW / 2, yb, bp.tabW, t, kerf), slotAt(px0 + c - bp.tabW / 2, yl, bp.tabW, t, kerf));
    outer = [bw, bh, Math.max(Z, cupH) + t];
    notes.push(`The cover fits a ${L} × ${Wd} mm tissue box. The pen cup is ${cupS} mm square and the phone slot is ${gapP} mm wide. The lines on the base show where the cover and the cup go.`);
    steps.push('Join the four walls and the top of the tissue cover at the finger joints and glue them.', 'Glue the pen cup together and glue it on the base where the lines show.', 'Push the tabs of the phone rest and the phone lip into the slots in the base and glue them.', 'Put the tissue box on the base and slip the cover over it.');
  } else if (style === 'theme') {
    const Z = H + t;
    const topHole = openingHole(opening === 'slot' ? 'slot' : 'oval', X / 2, Y / 2, Math.min(L * 0.6, 150), Math.min(Wd * 0.36, 45), kerf);
    parts = coverParts({ X, Y, Z, t, kerf, pattern: null, topHole });
    const th = TISSUE_THEMES[theme] ? theme : 'ballerina';
    for (const p of parts) if (['back', 'left', 'right'].includes(p.name)) { p.themeRect = { x0: 2 * t + 10, y0: t + 10, x1: p.w - 2 * t - 10, y1: p.h - 10 }; p.theme = th; }
    outer = [X, Y, Z];
    notes.push(th === 'name' ? 'The name is cut right through the back and both sides. The middles of letters like O and A fall out.' : `A ${TISSUE_THEMES[th].toLowerCase()} is cut right through the back and both sides, so the tissue box shows through. The front stays plain for a name or picture.`);
    steps.push('Join the four walls at the finger joints and glue them.', 'Glue the top onto the walls.', 'Slip the cover over the tissue box from above.');
  } else if (style === 'long') {
    const Z = H + t;
    const topHole = openingHole('slot', X / 2, Y / 2, Math.min(L * 0.7, 190), Math.min(12, Wd * 0.15), kerf);
    parts = coverParts({ X, Y, Z, t, kerf, pattern: null, topHole });
    outer = [X, Y, Z];
    notes.push('A long, low cover for long napkin or tissue packs. The napkins come out of the thin slit along the top.');
    steps.push('Join the four walls at the finger joints and glue them.', 'Glue the top onto the walls.', 'Slip the cover over the pack from above.');
  } else if (style === 'hextower') {
    // six panels stand in slots of a hexagon top and bottom; the roll goes inside, tissues come out of the top
    const D = L, a = D / 2 + 2, sIn = 2 * a / Math.sqrt(3), ap = a + t + 6, Rc = ap / Math.cos(Math.PI / 6), tabW = Math.min(14, sIn * 0.25);
    const pw = sIn, ph = H, M = 8;
    const pnl = (k, plain) => {
      const xs = [pw * 0.3, pw * 0.7], pts = [];
      pts.push([0, t]);
      for (const c of xs) pts.push([c - tabW / 2, t], [c - tabW / 2, 0], [c + tabW / 2, 0], [c + tabW / 2, t]);
      pts.push([pw, t], [pw, ph + t]);
      for (const c of [...xs].reverse()) pts.push([c + tabW / 2, ph + t], [c + tabW / 2, ph + 2 * t], [c - tabW / 2, ph + 2 * t], [c - tabW / 2, ph + t]);
      pts.push([0, ph + t]);
      const part = { name: `panel-${k}`, label: `Side panel ${k}`, w: pw, h: ph + 2 * t, cut: [outline(pts, kerf)], eng: [], score: [] };
      const r = { x0: t + M, y0: t + M + 2, x1: pw - t - M, y1: ph + t - M };
      if (plain) part.artRect = { x0: 6, y0: t + 10, x1: pw - 6, y1: ph + t - 10 };
      else for (const sh of patternShapes(pattern, r)) part.cut.push(hole(sh, kerf));
      return { part, xs };
    };
    let xs;
    for (let k = 1; k <= 6; k++) { const r = pnl(k, k === 1); parts.push(r.part); xs = r.xs; }
    const hexPts = Array.from({ length: 6 }, (_, i) => { const ang = i * Math.PI / 3; return [Rc + Rc * Math.cos(ang), ap + Rc * Math.sin(ang)]; });
    const plate = (name, label, withHole) => {
      const p = { name, label, w: 2 * Rc, h: 2 * ap, cut: [outline(hexPts, kerf)], eng: [], score: [], joints: true };
      for (let i = 0; i < 6; i++) {
        const nAng = Math.PI / 6 + i * Math.PI / 3, nx = Math.cos(nAng), ny = Math.sin(nAng), tx = -ny, ty = nx;
        for (const c of xs) {
          const along = c - pw / 2, cxs = Rc + nx * (a + t / 2) + tx * along, cys = ap + ny * (a + t / 2) + ty * along;
          const hl = tabW / 2 + 0.1, hw = t / 2 + 0.05;
          p.cut.push(hole([[cxs - tx * hl - nx * hw, cys - ty * hl - ny * hw], [cxs + tx * hl - nx * hw, cys + ty * hl - ny * hw], [cxs + tx * hl + nx * hw, cys + ty * hl + ny * hw], [cxs - tx * hl + nx * hw, cys - ty * hl + ny * hw]], kerf));
        }
      }
      if (withHole) p.cut.push(hole(ellipsePts(Rc, ap, D * 0.2, D * 0.2, 48), kerf));
      return p;
    };
    parts.unshift(plate('top', 'Top (round hole for the tissues)', true));
    parts.push(plate('bottom', 'Bottom', false));
    outer = [2 * Rc, 2 * ap, H + 2 * t];
    notes.push(`For a round roll up to ${D} mm across and ${H} mm tall. Pull the tissues from the middle of the roll up through the hole in the top. Panel 1 is plain for a name or picture; the others have a ${TISSUE_PATTERNS[pattern].toLowerCase()} pattern.`);
    steps.push('Push the bottom tabs of the six panels into the slots of the bottom hexagon and glue them; the panels touch at their inside edges.', 'Put the roll inside.', 'Press the top hexagon onto the top tabs. Leave it unglued if you want to change the roll.');
  } else if (style === 'sleeve') {
    // pocket tissue pack sleeve, open at both ends: face and back plates with B edges, two narrow sides with A edges
    const FY = Wd + 2 * t, SZ = H + 2 * t, slotW = 9, sy = t + 4 + slotW / 2;
    parts = [
      { name: 'face', label: 'Face (slot and names)', w: L, h: FY, cut: [panel(L, FY, ['B', 'flat', 'B', 'flat'], t, kerf), openingHole('slot', L / 2, sy, L * 0.6, slotW, kerf)], eng: [], score: [], artRect: { x0: 7, y0: sy + slotW / 2 + 4, x1: L - 7, y1: FY - t - 3 } },
      { name: 'back', label: 'Back', w: L, h: FY, cut: [panel(L, FY, ['B', 'flat', 'B', 'flat'], t, kerf)], eng: [], score: [] },
      { name: 'side-1', label: 'Narrow side', w: L, h: SZ, cut: [panel(L, SZ, ['A', 'flat', 'A', 'flat'], t, kerf)], eng: [], score: [] },
      { name: 'side-2', label: 'Narrow side', w: L, h: SZ, cut: [panel(L, SZ, ['A', 'flat', 'A', 'flat'], t, kerf)], eng: [], score: [] },
    ];
    outer = [L, FY, SZ];
    notes.push(`A sleeve for a pocket tissue pack (${L} × ${Wd} × ${H} mm), open at both ends. Type the couple's names and the date on the lines below, for wedding guests' "happy tears".`);
    steps.push('Glue the two narrow sides between the face and the back at the finger joints.', 'Slide a pocket tissue pack in from one end, with its opening under the slot.');
  } else if (style === 'clinic') {
    // tissue cover with a name plate on the front, sitting on a drawer case for spare packs
    const Z = H + t, hd = 40, Zc = hd + 2 * t;
    const topHole = openingHole(opening === 'slot' ? 'slot' : 'oval', X / 2, Y / 2, Math.min(L * 0.6, 150), Math.min(Wd * 0.36, 45), kerf);
    parts = coverParts({ X, Y, Z, t, kerf, pattern: null, topHole });
    const fr = parts.find(p => p.name === 'front');
    fr.label = 'Front (name plate)';
    fr.score.push(poly(roundRectPts(2 * t + 6, t + 6, X - 2 * t - 6, Z - 6, 5)));
    parts.push(
      { name: 'case-top', label: 'Drawer case: top (the tissue box stands on it)', w: X, h: Y, cut: [panel(X, Y, ['B', 'B', 'flat', 'B'], t, kerf)], eng: [], score: [] },
      { name: 'case-floor', label: 'Drawer case: floor', w: X, h: Y, cut: [panel(X, Y, ['B', 'B', 'flat', 'B'], t, kerf)], eng: [], score: [] },
      { name: 'case-back', label: 'Drawer case: back', w: X, h: Zc, cut: [panel(X, Zc, ['A', 'A', 'A', 'A'], t, kerf)], eng: [], score: [] },
      { name: 'case-left', label: 'Drawer case: left', w: Y, h: Zc, cut: [panel(Y, Zc, ['A', 'flat', 'A', 'B'], t, kerf)], eng: [], score: [] },
      { name: 'case-right', label: 'Drawer case: right', w: Y, h: Zc, cut: [panel(Y, Zc, ['A', 'B', 'A', 'flat'], t, kerf)], eng: [], score: [] });
    const dl = L - 1, dw = Wd - t - 2, dh = hd - 2;
    parts.push(...openTray('drawer', 'Drawer', dl, dw, dh, t, kerf));
    const faceH = Zc - 1;
    parts.push({ name: 'drawer-face', label: 'Drawer face (glue on the drawer front)', w: X, h: faceH, cut: [outline(roundRectPts(0, 0, X, faceH, 3), kerf), hole(roundRectPts(X / 2 - 22, 5, X / 2 + 22, 16, 5.5), kerf)], eng: [], score: [] });
    outer = [X, Y, Z + Zc];
    notes.push('The tissue cover stands on a drawer case. The drawer below holds spare tissue packs. Put your clinic name, logo or a tooth on the front plate.');
    steps.push('Join the four walls and the top of the tissue cover at the finger joints and glue them.', 'Glue the drawer case: back, two sides, top and floor. The front stays open.', 'Glue the drawer tray together, then glue the drawer face on its front, flush with the bottom.', 'Slide the drawer in, stand the tissue box on the case and slip the cover over it.');
  } else if (style === 'animal') {
    // a cube cover with a face plate glued on the front; the ears stand up above the top
    if (!TISSUE_ANIMALS[animal]) animal = 'cat';
    const Z = H + t, oD = Math.min(Wd * 0.5, L * 0.5, 66);
    const topHole = openingHole('round', X / 2, Y / 2, oD, oD, kerf);
    parts = coverParts({ X, Y, Z, t, kerf, pattern: null, front: 'none', topHole });
    const eH = earHeight(animal, X), top = eH + 1, face = animalFace(animal, X, Z, top);
    parts.push({ name: 'face', label: `Face plate: ${TISSUE_ANIMALS[animal].toLowerCase()} (glue on the front)`, w: X, h: top + Z, cut: [outline(face.outline, kerf)], eng: face.eng, score: [], artRect: face.nameRect });
    outer = [X, Y + t, Z + top];
    notes.push(`The face plate covers the front wall and its ears stand ${f(eH)} mm above the top. The tissue comes out of the round hole behind the ears. There is room under the face for a name.`);
    steps.push('Join the four walls at the finger joints and glue them.', 'Glue the top onto the walls.', 'Glue the face plate onto the front wall, its bottom edge flush with the bottom of the box, and clamp it while it dries.', 'Slip the cover over the tissue box from above.');
    const fl = [[0, 0], [X, 0], [X, Y + t], [0, Y + t]];
    view = { kind: 'scene', floor: fl, items: [
      { poly: [[t, t, Z - t - 1], [X - t, t, Z - t - 1], [X - t, Y - t, Z - t - 1], [t, Y - t, Z - t - 1]], fill: '#2a1a0d' },
      { part: 'top', plane: 'xy', at: [0, 0, Z], shade: -0.04 },
      { puff: [X / 2, Y / 2, Z, Math.min(oD * 1.1, 70), Math.min(oD * 0.9, 55)] },
      { part: 'right', plane: 'yz', at: [X, Y, Z], shade: 0.16 },
      { part: 'front', plane: 'xz', at: [0, Y, Z], shade: 0.04, eng: false },
      { part: 'face', plane: 'xz', at: [0, Y + t, Z + top], shade: 0 },
    ] };
  } else if (style === 'oval') {
    // pattern walls; the front keeps an oval medallion for a name; an oval opening on top with a scored ring round it
    const Z = H + t, oL = Math.min(L * 0.55, 140), oW = Math.min(Wd * 0.38, 46);
    const topHole = openingHole('oval', X / 2, Y / 2, oL, oW, kerf);
    parts = coverParts({ X, Y, Z, t, kerf, pattern, topHole });
    const tp = parts.find(p => p.name === 'top');
    tp.score.push(poly(ellipsePts(X / 2, Y / 2, oL / 2 + 6, oW / 2 + 6, 72)));
    const fr = parts.find(p => p.name === 'front'), M = 8;
    // the front again, with an oval kept clear of holes
    const r = { x0: t + M, y0: t + M, x1: X - t - M, y1: Z - M }, ecx = X / 2, ecy = (t + Z) / 2;
    const ery = Math.min((Z - t) / 2 - 12, 40), erx = Math.min(ery * 1.9, (X - 2 * t) / 2 - 26);
    fr.cut = [panel(X, Z, ['A', 'A', 'flat', 'A'], t, kerf)];
    for (const sh of patternShapes(pattern, r, { keepOut: { ell: { cx: ecx, cy: ecy, rx: erx + 3, ry: ery + 3 } } })) fr.cut.push(hole(sh, kerf));
    const band = (rx, ry, w) => poly(ellipsePts(ecx, ecy, rx, ry, 96)) + poly([...ellipsePts(ecx, ecy, rx - w, ry - w, 96)].reverse());
    fr.eng = [band(erx, ery, 1.6), band(erx - 3.2, ery - 3.2, 0.7)];
    fr.artRect = { x0: ecx - erx * 0.7, y0: ecy - ery * 0.58, x1: ecx + erx * 0.7, y1: ecy + ery * 0.58 };
    fr.label = 'Front (oval medallion for a name)';
    outer = [X, Y, Z];
    notes.push(`The walls have a cut-through ${TISSUE_PATTERNS[pattern].toLowerCase()} pattern. The front keeps a plain oval with an engraved ring for a name, and the oval opening on top has a scored ring round it.`);
    steps.push('Join the four walls at the finger joints and glue them.', 'Glue the top onto the walls.', 'Lift the pieces out of the pattern holes gently, sand the edges and slip the cover over the tissue box.');
  } else if (style === 'openbottom') {
    // only a top and two long walls: it sits on the carton itself, and the carton's ends show
    const Z = H + t, Xo = L, Yo = Y;
    const topHole = openingHole(opening === 'slot' ? 'slot' : 'oval', Xo / 2, Yo / 2, Math.min(L * 0.6, 150), Math.min(Wd * 0.36, 45), kerf);
    const top = { name: 'top', label: 'Top', w: Xo, h: Yo, cut: [panel(Xo, Yo, ['B', 'flat', 'B', 'flat'], t, kerf), topHole], eng: [], score: [] };
    const M = 8, wall = (name, label, deco) => {
      const part = { name, label, w: Xo, h: Z, cut: [panel(Xo, Z, ['A', 'flat', 'flat', 'flat'], t, kerf)], eng: [], score: [] };
      const r = { x0: t + M, y0: t + M, x1: Xo - t - M, y1: Z - M };
      if (deco === 'plaque') {
        const pw = Math.min(Xo * 0.55, Xo - 2 * M - 30), ph = Math.min(Z * 0.42, Z - t - 2 * M - 20);
        const k = { x0: Xo / 2 - pw / 2, y0: (t + Z) / 2 - ph / 2, x1: Xo / 2 + pw / 2, y1: (t + Z) / 2 + ph / 2 };
        part.artRect = { x0: k.x0 + 3, y0: k.y0 + 3, x1: k.x1 - 3, y1: k.y1 - 3 };
        part.score.push(poly(roundRectPts(k.x0, k.y0, k.x1, k.y1, 4)));
        for (const sh of patternShapes(pattern, r, { keepOut: k })) part.cut.push(hole(sh, kerf));
      } else for (const sh of patternShapes(pattern, r)) part.cut.push(hole(sh, kerf));
      return part;
    };
    parts = [top, wall('front', 'Front (plain panel for a name)', 'plaque'), wall('back', 'Back', 'pattern')];
    outer = [Xo, Yo, Z];
    notes.push('Only three pieces: the top and the two long walls. It sits on the tissue carton, so it needs no bottom and no ends; the ends of the carton show at both sides.');
    steps.push('Glue the two long walls to the top at the finger joints. Stand it upside down while the glue dries and check that the walls are square to the top.', 'Lower it over the tissue carton from above.');
    const ci = '#d9c7a3', cf = '#cdb790', cr = '#bfa77d';
    view = { kind: 'scene', floor: [[-2, t - 2], [Xo + 2, t - 2], [Xo + 2, Yo], [-2, Yo]], items: [
      { part: 'back', plane: 'xz', at: [0, t, Z], shade: 0.24, eng: false },
      { poly: [[Xo, t, H], [Xo, Yo - t, H], [Xo, Yo - t, 0], [Xo, t, 0]], fill: cr, stroke: '#00000030', sw: 0.3 },
      { poly: [[Xo - 0.5, t + 6, H - 6], [Xo - 0.5, Yo - t - 6, H - 6], [Xo - 0.5, Yo - t - 6, 8], [Xo - 0.5, t + 6, 8]], fill: ci, op: 0.55 },
      { poly: [[0, t, H + 0.5], [Xo, t, H + 0.5], [Xo, Yo - t, H + 0.5], [0, Yo - t, H + 0.5]], fill: '#d6c49e' },
      { part: 'top', plane: 'xy', at: [0, 0, Z], shade: -0.04 },
      { puff: [Xo / 2, Yo / 2, Z, Math.min(L * 0.3, 70), 52] },
      { part: 'front', plane: 'xz', at: [0, Yo, Z], shade: 0.02 },
    ] };
    void cf;
  } else return tissueBox2({ style: 'cube', L, Wd, H, t, kerf, pattern, opening, theme });

  if (Math.abs(t - 3) > 0.01) notes.push(`Joints are made for ${f(t)} mm material.`);
  notes.push('Cut one corner joint on a scrap first to check the fit.');
  return { parts, outer: outer.map(f), notes, steps, inside: [L, Wd, H], ...(view ? { view } : {}) };
}
