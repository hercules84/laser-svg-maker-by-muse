// Star signs drawn as their real constellations: the main stars joined by lines, as seen in the sky.
// Positions are approximate (right ascension in hours, declination in degrees, magnitude), our own stick figures.
// constellationArt() turns one into closed paths in mm: stars as dots or little stars, lines as solid bars,
// all overlapping so the whole figure is one piece when it is cut out.

const f = v => +v.toFixed(3);
const poly = pts => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';

export const CONSTELLATIONS = {
  aries: { label: 'Aries', stars: [
    [2.83, 27.26, 3.6], [2.12, 23.46, 2.0], [1.91, 20.81, 2.6], [1.89, 19.29, 3.9]],
    lines: [[0, 1], [1, 2], [2, 3]] },
  taurus: { label: 'Taurus', stars: [
    [4.60, 16.51, 0.9], [5.44, 28.61, 1.65], [5.63, 21.14, 3.0], [4.48, 15.87, 3.4], [4.33, 15.63, 3.65],
    [4.38, 17.54, 3.8], [4.48, 19.18, 3.5], [4.01, 12.49, 3.4], [3.41, 9.03, 3.6]],
    lines: [[1, 6], [6, 5], [5, 4], [4, 3], [3, 0], [0, 2], [4, 7], [7, 8]] },
  gemini: { label: 'Gemini', stars: [
    [7.58, 31.89, 1.6], [7.76, 28.03, 1.15], [7.19, 30.25, 4.4], [6.73, 25.13, 3.0], [6.38, 22.51, 2.9],
    [6.25, 22.51, 3.3], [7.60, 26.90, 4.1], [7.34, 21.98, 3.5], [7.07, 20.57, 3.8], [6.63, 16.40, 1.9],
    [7.74, 24.40, 3.6], [7.30, 16.54, 3.6], [6.75, 12.90, 3.35]],
    lines: [[0, 1], [0, 2], [2, 3], [3, 4], [4, 5], [1, 6], [6, 7], [7, 8], [8, 9], [1, 10], [7, 11], [11, 12]] },
  cancer: { label: 'Cancer', stars: [
    [8.97, 11.86, 4.25], [8.28, 9.19, 3.5], [8.74, 18.15, 3.9], [8.72, 21.47, 4.65], [8.78, 28.76, 4.0]],
    lines: [[1, 2], [2, 0], [2, 3], [3, 4]] },
  leo: { label: 'Leo', stars: [
    [10.14, 11.97, 1.35], [10.12, 16.76, 3.5], [10.33, 19.84, 2.0], [10.28, 23.42, 3.4], [9.88, 26.01, 3.9],
    [9.76, 23.77, 3.0], [11.24, 20.52, 2.55], [11.24, 15.43, 3.3], [11.82, 14.57, 2.1]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [2, 6], [6, 8], [8, 7], [7, 0], [6, 7]] },
  virgo: { label: 'Virgo', stars: [
    [13.42, -11.16, 1.0], [12.69, -1.45, 2.75], [13.04, 10.96, 2.8], [12.33, -0.67, 3.9], [11.84, 1.76, 3.6],
    [12.93, 3.40, 3.4], [13.58, -0.60, 3.4], [13.16, -5.54, 4.4], [14.27, -6.00, 4.1], [14.72, -5.66, 3.9],
    [14.03, 1.54, 4.3], [14.77, 1.89, 3.7]],
    lines: [[4, 3], [3, 1], [1, 5], [5, 2], [1, 7], [7, 0], [5, 6], [6, 10], [10, 11], [0, 8], [8, 9]] },
  libra: { label: 'Libra', stars: [
    [14.85, -16.04, 2.75], [15.28, -9.38, 2.6], [15.59, -14.79, 3.9], [15.07, -25.28, 3.3], [15.62, -28.14, 3.6],
    [15.64, -29.78, 3.65]],
    lines: [[3, 0], [0, 1], [1, 2], [2, 0], [2, 4], [4, 5]] },
  scorpio: { label: 'Scorpio', stars: [
    [16.49, -26.43, 1.0], [16.09, -19.81, 2.6], [16.01, -22.62, 2.3], [15.98, -26.11, 2.9], [15.95, -29.21, 3.9],
    [16.35, -25.59, 2.9], [16.60, -28.22, 2.8], [16.84, -34.29, 2.3], [16.86, -38.05, 3.0], [16.91, -42.36, 3.6],
    [17.20, -43.24, 3.3], [17.62, -43.00, 1.85], [17.79, -40.13, 3.0], [17.71, -39.03, 2.4], [17.56, -37.10, 1.6],
    [17.51, -37.30, 2.7]],
    lines: [[1, 2], [2, 3], [3, 4], [2, 5], [5, 0], [0, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12],
      [12, 13], [13, 14], [14, 15]] },
  sagittarius: { label: 'Sagittarius', stars: [
    [18.10, -30.42, 2.95], [18.35, -29.83, 2.7], [18.40, -34.38, 1.8], [18.47, -25.42, 2.8], [18.76, -26.99, 3.2],
    [19.04, -29.88, 2.6], [18.92, -26.30, 2.05], [19.12, -27.67, 3.3], [18.23, -21.06, 3.85]],
    lines: [[0, 1], [1, 2], [2, 0], [1, 3], [3, 4], [4, 1], [4, 5], [5, 2], [4, 6], [6, 7], [7, 5], [3, 8]] },
  capricorn: { label: 'Capricorn', stars: [
    [20.30, -12.54, 3.6], [20.35, -14.78, 3.05], [20.77, -25.27, 4.15], [20.86, -26.92, 4.1], [21.44, -22.41, 3.75],
    [21.78, -16.13, 2.85], [21.67, -16.66, 3.7], [21.37, -16.83, 4.3], [21.10, -17.23, 4.1]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 0]] },
  aquarius: { label: 'Aquarius', stars: [
    [20.79, -9.50, 3.75], [21.53, -5.57, 2.9], [22.10, -0.32, 2.95], [22.36, -1.39, 3.85], [22.48, -0.02, 3.65],
    [22.59, -0.12, 4.0], [22.42, 1.38, 4.6], [22.28, -7.78, 4.15], [22.88, -7.58, 3.75], [23.24, -6.05, 4.2],
    [22.83, -13.59, 4.0], [22.91, -15.82, 3.25], [23.16, -21.17, 3.65]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [4, 6], [2, 7], [7, 8], [8, 9], [8, 10], [10, 11], [11, 12]] },
  pisces: { label: 'Pisces', stars: [
    [2.03, 2.76, 3.8], [1.76, 9.16, 4.25], [1.52, 15.35, 3.6], [1.69, 5.49, 4.4], [1.05, 7.89, 4.3],
    [0.81, 7.59, 4.4], [23.99, 6.86, 4.0], [23.67, 5.63, 4.1], [23.47, 6.38, 4.3], [23.29, 3.28, 3.7],
    [23.45, 1.26, 4.9], [23.70, 1.78, 4.5], [1.19, 21.03, 4.65], [1.23, 24.58, 4.65], [1.33, 27.26, 4.75],
    [1.19, 30.09, 4.5]],
    lines: [[9, 8], [8, 7], [7, 11], [11, 10], [10, 9], [7, 6], [6, 5], [5, 4], [4, 3], [3, 0], [0, 1], [1, 2],
      [2, 12], [12, 13], [13, 14], [14, 15]] },
};
export const CONSTELLATION_KEYS = Object.keys(CONSTELLATIONS);

// Sky positions -> flat x, y (degrees), east (bigger RA) on the left, north up.
function project(stars) {
  const ras = stars.map(s => s[0] * 15);
  // unwrap around the first star so Pisces (which crosses 0h) stays together
  const a0 = ras[0];
  const un = ras.map(a => { let d = a - a0; while (d > 180) d -= 360; while (d < -180) d += 360; return a0 + d; });
  const raC = un.reduce((s, a) => s + a, 0) / un.length;
  const decC = stars.reduce((s, st) => s + st[1], 0) / stars.length;
  const c = Math.cos(decC * Math.PI / 180);
  return stars.map((s, i) => [-(un[i] - raC) * c, -(s[1] - decC)]);
}

function circlePts(cx, cy, r, n = 20) {
  return Array.from({ length: n }, (_, i) => { const a = 2 * Math.PI * i / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
}
function starPts(cx, cy, R, pts = 5, inner = 0.45, rot = -Math.PI / 2) {
  const out = [];
  for (let i = 0; i < 2 * pts; i++) { const r = i % 2 ? R * inner : R, a = rot + Math.PI * i / pts; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return out;
}
// A bar with round ends from p to q, width w (a stadium), clockwise.
function barPts([x0, y0], [x1, y1], w) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1e-6, a = Math.atan2(dy, dx), r = w / 2, n = 8, out = [];
  for (let i = 0; i <= n; i++) { const t = a - Math.PI / 2 + Math.PI * i / n; out.push([x1 + r * Math.cos(t), y1 + r * Math.sin(t)]); }
  for (let i = 0; i <= n; i++) { const t = a + Math.PI / 2 + Math.PI * i / n; out.push([x0 + r * Math.cos(t), y0 + r * Math.sin(t)]); }
  return L > 0 ? out : circlePts(x0, y0, r);
}

// One constellation as closed paths in mm, fitted in w x h keeping its shape.
// style 'cut': thick bars (lineMM, default 2.4) so the cut-out holds together; 'engrave': thin lines (default 1).
// minStarMM / maxStarMM: faintest and brightest star sizes; by default they grow with the box (6 mm and up).
// starKind 'dot' (round) or 'star' (5 points; the bright ones get 5 points, the faint ones 4).
export function constellationArt(key, { w = 120, h = 90, style = 'cut', starKind = 'star', lineMM, minStarMM, maxStarMM } = {}) {
  const c = CONSTELLATIONS[key];
  // stars grow with the size so they still read as stars on a big piece
  maxStarMM = maxStarMM ?? Math.max(6, Math.min(14, Math.min(w, h) * 0.09));
  minStarMM = minStarMM ?? Math.max(2.5, maxStarMM * 0.55); if (!c) return { ds: [], aspect: 1, points: [] };
  const lw = lineMM ?? (style === 'cut' ? 2.4 : 1.0);
  const xy = project(c.stars);
  const mags = c.stars.map(s => s[2]), m0 = Math.min(...mags), m1 = Math.max(...mags);
  // star diameter in mm: brightest = maxStarMM, faintest = minStarMM (never thinner than the bars)
  const minD = Math.max(minStarMM, lw + 0.6);
  const dia = mags.map(m => m1 > m0 ? maxStarMM - (m - m0) / (m1 - m0) * (maxStarMM - minD) : maxStarMM);
  const xs = xy.map(p => p[0]), ys = xy.map(p => p[1]);
  const bx0 = Math.min(...xs), bx1 = Math.max(...xs), by0 = Math.min(...ys), by1 = Math.max(...ys);
  const sw = Math.max(1e-6, bx1 - bx0), sh = Math.max(1e-6, by1 - by0);
  const pad = maxStarMM * (starKind === 'star' ? 0.62 : 0.5) + 0.3;
  const k = Math.min((w - 2 * pad) / sw, (h - 2 * pad) / sh);
  const ox = (w - sw * k) / 2 - bx0 * k, oy = (h - sh * k) / 2 - by0 * k;
  const P = xy.map(([x, y]) => [ox + x * k, oy + y * k]);
  const ds = [];
  for (const [i, j] of c.lines) ds.push(poly(barPts(P[i], P[j], lw)));
  P.forEach(([x, y], i) => {
    const d = dia[i];
    if (starKind === 'star') {
      const bright = mags[i] <= (m0 + m1) / 2;
      // a star with points: its inner circle (R x inner) must still be at least the bar width so lines join solidly
      const R = d * 0.62, inner = Math.max(0.45, (lw * 0.6) / R);
      ds.push(poly(starPts(x, y, R, bright ? 5 : 4, Math.min(0.8, inner), -Math.PI / 2)));
      ds.push(poly(circlePts(x, y, Math.max(lw * 0.55, R * inner * 0.95), 16)));
    } else ds.push(poly(circlePts(x, y, d / 2)));
  });
  return { ds, aspect: sw / sh, points: P, label: c.label };
}
