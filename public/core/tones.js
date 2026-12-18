// Photo styles drawn as vectors (smooth at any size, light files for LightBurn) and jigsaw puzzle cut lines.
// All sizes in mm. g = grey picture (0 black .. 255 white), w x h pixels, r pixels per mm.

const f = v => Math.round(v * 100) / 100;

export const VECTOR_STYLES = ['halftone', 'stipple', 'lines', 'waves', 'hatch'];

// Darkness 0..1 averaged over a small square, from a summed-area table.
function darkness(g, w, h, r) {
  const S = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) { row += 255 - g[y * w + x]; S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + row; }
  }
  return (xm, ym, rad) => {
    const x0 = Math.max(0, Math.floor((xm - rad) * r)), x1 = Math.min(w, Math.ceil((xm + rad) * r));
    const y0 = Math.max(0, Math.floor((ym - rad) * r)), y1 = Math.min(h, Math.ceil((ym + rad) * r));
    if (x1 <= x0 || y1 <= y0) return 0;
    const s = S[y1 * (w + 1) + x1] - S[y0 * (w + 1) + x1] - S[y1 * (w + 1) + x0] + S[y0 * (w + 1) + x0];
    return s / ((x1 - x0) * (y1 - y0) * 255);
  };
}
// a small fixed random sequence, so the same picture always gives the same file
function rng(seed = 7) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// style: halftone | stipple | lines | waves | hatch.  inside(x, y) limits the art (round or oval borders).
// Returns { eng, score }: eng = filled shapes (dots, lines that never overlap), score = thin lines.
export function toneArt(g, w, h, r, { style = 'halftone', cellMM = 1.4, inside = () => true, ox = 0, oy = 0 } = {}) {
  const Dw = w / r, Dh = h / r, s = Math.max(0.4, cellMM);
  const X = v => f(v + ox), Y = v => f(v + oy);
  const dot = (x, y, rad) => `M${X(x - rad)} ${Y(y)}a${f(rad)} ${f(rad)} 0 1 0 ${f(2 * rad)} 0a${f(rad)} ${f(rad)} 0 1 0 ${f(-2 * rad)} 0Z`;
  const dk = darkness(g, w, h, r);
  const out = [];
  if (style === 'halftone') {
    // dots on a honeycomb grid; the darker the picture, the bigger the dot (dots never touch)
    const dy = s * Math.sqrt(3) / 2;
    for (let j = 0, y = dy / 2; y < Dh; j++, y += dy) {
      for (let x = (j % 2 ? s : s / 2); x < Dw; x += s) {
        if (!inside(x, y)) continue;
        const d = dk(x, y, s / 2), rad = Math.min(0.47 * s, 0.53 * s * Math.sqrt(d));
        if (rad >= 0.07) out.push(dot(x, y, rad));
      }
    }
    return { eng: out.join(''), score: '' };
  }
  if (style === 'stipple') {
    // dots of one size, more of them where it is dark (shaken grid, so they never overlap)
    const q = s * 0.6, rad = 0.33 * q, rnd = rng(11);
    for (let y = q / 2; y < Dh; y += q) for (let x = q / 2; x < Dw; x += q) {
      const px = x + (rnd() - 0.5) * 0.3 * q, py = y + (rnd() - 0.5) * 0.3 * q;
      if (!inside(px, py)) continue;
      const d = dk(px, py, q / 2);
      if (rnd() < Math.pow(Math.min(1, d * 1.5), 1.3)) out.push(dot(px, py, rad));
    }
    return { eng: out.join(''), score: '' };
  }
  if (style === 'lines' || style === 'waves') {
    // one line per row; it gets thicker where the picture is dark (classic engraving look)
    const step = Math.max(0.25, s / 2.5), amp = style === 'waves' ? s * 0.9 : 0, lam = s * 14;
    for (let yc = s / 2; yc < Dh; yc += s) {
      let top = [], bot = [];
      const flush = () => { if (top.length > 1) out.push('M' + top.concat(bot.reverse()).map(([x, y]) => `${X(x)} ${Y(y)}`).join('L') + 'Z'); top = []; bot = []; };
      for (let x = 0; x <= Dw + 1e-6; x += step) {
        const y = yc + amp * Math.sin(2 * Math.PI * x / lam + yc / s * 0.35);
        if (y < 0 || y > Dh || !inside(x, y)) { flush(); continue; }
        const wd = Math.min(0.9 * s, s * 0.95 * dk(x, y, s / 2));
        if (wd < 0.06) { flush(); continue; }
        // normal of the wave, so thick parts stay even
        const sl = amp ? amp * 2 * Math.PI / lam * Math.cos(2 * Math.PI * x / lam + yc / s * 0.35) : 0, L = Math.hypot(1, sl);
        const nx = -sl / L * wd / 2, ny = 1 / L * wd / 2;
        top.push([x + nx, y - ny]); bot.push([x - nx, y + ny]);
      }
      flush();
    }
    return { eng: out.join(''), score: '' };
  }
  if (style === 'hatch') {
    // cross-hatching: each darker tone adds lines in one more direction. Thin lines (score), so crossings stay burnt.
    const sets = [[45, 0.16], [-45, 0.38], [0, 0.6], [90, 0.8]];
    const step = Math.max(0.25, s / 3);
    for (const [deg, level] of sets) {
      const a = deg * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux;
      const cs = [[0, 0], [Dw, 0], [0, Dh], [Dw, Dh]];
      const tn = cs.map(([x, y]) => x * nx + y * ny), tu = cs.map(([x, y]) => x * ux + y * uy);
      const t0 = Math.min(...tn), t1 = Math.max(...tn), q0 = Math.min(...tu), q1 = Math.max(...tu);
      const off = deg === 0 || deg === 90 ? s / 2 : 0;
      for (let t = t0 + off + s / 2; t < t1; t += s) {
        let run = null;
        const end = (x, y) => { if (run && Math.hypot(x - run[0], y - run[1]) > 0.3) out.push(`M${X(run[0])} ${Y(run[1])}L${X(x)} ${Y(y)}`); run = null; };
        let lx = 0, ly = 0;
        for (let q = q0; q <= q1 + 1e-6; q += step) {
          const x = t * nx + q * ux, y = t * ny + q * uy;
          const ok = x >= 0 && y >= 0 && x <= Dw && y <= Dh && inside(x, y) && dk(x, y, s / 2) > level;
          if (ok && !run) run = [x, y];
          if (!ok && run) end(lx, ly);
          lx = x; ly = y;
        }
        if (run) end(lx, ly);
      }
    }
    return { eng: '', score: out.join('') };
  }
  return { eng: '', score: '' };
}

// ---------------- jigsaw puzzle ----------------
// One edge from (ax, ay) to (bx, by) with a knob on side sgn (+1 or -1). Drawn as smooth curves.
function edge(ax, ay, bx, by, sgn, c, first) {
  const L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L, uy = (by - ay) / L, nx = -uy * sgn, ny = ux * sgn;
  const P = (u, v) => `${f(ax + ux * u * L + nx * v * L)} ${f(ay + uy * u * L + ny * v * L)}`;
  const k = c - 0.5; // knob centre moves a little along the edge
  return (first ? `M${P(0, 0)}` : '') +
    `L${P(0.36 + k, 0)}C${P(0.42 + k, 0)} ${P(0.44 + k, 0.035)} ${P(0.41 + k, 0.085)}` +
    `C${P(0.36 + k, 0.16)} ${P(0.40 + k, 0.25)} ${P(0.5 + k, 0.25)}` +
    `C${P(0.60 + k, 0.25)} ${P(0.64 + k, 0.16)} ${P(0.59 + k, 0.085)}` +
    `C${P(0.56 + k, 0.035)} ${P(0.58 + k, 0)} ${P(0.64 + k, 0)}L${P(1, 0)}`;
}
// The inside cut lines of a puzzle that fills the box x0,y0 - x1,y1 (the outside edge is cut separately).
export function puzzleLines(x0, y0, x1, y1, rows, cols, seed = 3) {
  const rnd = rng(seed), cw = (x1 - x0) / cols, ch = (y1 - y0) / rows, out = [];
  for (let i = 1; i < cols; i++) {
    const x = x0 + i * cw; let d = '';
    for (let j = 0; j < rows; j++) d += edge(x, y0 + j * ch, x, y0 + (j + 1) * ch, rnd() < 0.5 ? 1 : -1, 0.45 + rnd() * 0.1, j === 0);
    out.push(d);
  }
  for (let j = 1; j < rows; j++) {
    const y = y0 + j * ch; let d = '';
    for (let i = 0; i < cols; i++) d += edge(x0 + i * cw, y, x0 + (i + 1) * cw, y, rnd() < 0.5 ? 1 : -1, 0.45 + rnd() * 0.1, i === 0);
    out.push(d);
  }
  return { d: out.join(''), pieceW: cw, pieceH: ch, length: 0 };
}
