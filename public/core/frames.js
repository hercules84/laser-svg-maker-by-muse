// Photo frames and a few more outline shapes (plaque, oval, arch, cloud, scalloped), all in mm.
// A frame is cut as four pieces: the front with the window, a spacer that holds the photo,
// the back, and a stand fin that pushes into two slots in the back.
import { circleD, ellipseD, roundRectD, parsePath, flatten } from './geom.js';

const f = v => +v.toFixed(3);
const poly = pts => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
const HEART = 'M50 92C30 76 4 60 4 33C4 15 18 5 31 5C40 5 47 10 50 18C53 10 60 5 69 5C82 5 96 15 96 33C96 60 70 76 50 92Z';

// Every shape kind drawn to fill the box [x0,x1] x [y0,y1]. Returns path strings to be joined.
export const FRAME_SHAPES = { rect: 'Rectangle', rounded: 'Rounded corners', oval: 'Oval', circle: 'Circle', heart: 'Heart', arch: 'Arch (window)', scalloped: 'Scalloped edge', cloud: 'Cloud', hexagon: 'Hexagon' };
export function fitShape(kind, x0, y0, x1, y1) {
  const w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  switch (kind) {
    case 'rect': return [roundRectD(x0, y0, x1, y1, Math.min(1.5, w / 10))];
    case 'rounded': return [roundRectD(x0, y0, x1, y1, Math.min(w, h) * 0.14)];
    case 'oval': return [ellipseD(cx, cy, w / 2, h / 2)];
    case 'circle': { const r = Math.min(w, h) / 2; return [circleD(cx, cy, r)]; }
    case 'heart': { // keep the heart's own proportions
      const k = Math.min(w / 92, h / 87), ox = cx - 50 * k, oy = cy - 48.5 * k;
      return [scaleD(HEART, k, k, ox, oy)];
    }
    case 'arch': { const r = Math.min(w / 2, h * 0.6), ry = Math.min(r, h / 2), pts = [[x1, y1], [x0, y1], [x0, y0 + ry]];
      for (let i = 1; i < 40; i++) { const a = Math.PI + Math.PI * i / 40; pts.push([cx + w / 2 * Math.cos(a), y0 + ry + ry * Math.sin(a)]); }
      pts.push([x1, y0 + ry]); return [poly(pts)]; }
    case 'hexagon': { const c = Math.min(w * 0.25, h * 0.5); return [poly([[x0 + c, y0], [x1 - c, y0], [x1, cy], [x1 - c, y1], [x0 + c, y1], [x0, cy]])]; }
    case 'scalloped': { // a rounded box with a bump every so often along each edge
      const r = Math.min(w, h) * 0.07, inset = r * 0.8, out = [roundRectD(x0 + inset, y0 + inset, x1 - inset, y1 - inset, r)];
      const nx = Math.max(2, Math.round((w - 2 * inset) / (2.2 * r))), ny = Math.max(2, Math.round((h - 2 * inset) / (2.2 * r)));
      for (let i = 0; i <= nx; i++) { const x = x0 + inset + (w - 2 * inset) * i / nx; out.push(circleD(x, y0 + inset, r), circleD(x, y1 - inset, r)); }
      for (let i = 1; i < ny; i++) { const y = y0 + inset + (h - 2 * inset) * i / ny; out.push(circleD(x0 + inset, y, r), circleD(x1 - inset, y, r)); }
      return out;
    }
    case 'cloud': { // flat bottom, a row of puffs along the top and two down each side
      const rp = Math.min(w * 0.2, h * 0.3), n = Math.max(2, Math.round((w - 2 * rp) / (1.5 * rp)));
      const out = [roundRectD(x0 + rp * 0.25, y0 + rp, x1 - rp * 0.25, y1, rp * 0.6)];
      for (let i = 0; i <= n; i++) { const x = x0 + rp + (w - 2 * rp) * i / n; out.push(circleD(x, y0 + rp * (i % 2 ? 1.12 : 1), rp * (i % 2 ? 0.9 : 1))); }
      const ns = Math.max(0, Math.floor((h - 3 * rp) / (1.7 * rp)));
      for (let i = 1; i <= ns; i++) { const y = y0 + rp + (h - 2.4 * rp) * i / (ns + 0.6); out.push(circleD(x0 + rp * 0.75, y, rp * 0.75), circleD(x1 - rp * 0.75, y, rp * 0.75)); }
      return out.map(d => clipD(d, { y1 })).filter(Boolean);
    }
  }
  return fitShape('rect', x0, y0, x1, y1);
}
function scaleD(d, kx, ky, ox, oy) {
  return parsePath(d).map(c => c[0] === 'Z' ? 'Z' : c[0] + c.slice(1).map((v, i) => f(i % 2 ? oy + v * ky : ox + v * kx)).join(' ')).join('');
}
// Flatten paths, then keep only the part inside a box (any of x0, y0, x1, y1). Works on any simple outline.
export function clipD(d, box) {
  let out = '';
  for (let r of flatten(parsePath(d), 0.05)) {
    for (const [k, keep] of [['x0', (p, v) => p[0] >= v], ['x1', (p, v) => p[0] <= v], ['y0', (p, v) => p[1] >= v], ['y1', (p, v) => p[1] <= v]]) {
      if (box[k] === undefined) continue;
      const v = box[k], ax = k[0] === 'x' ? 0 : 1, res = [];
      for (let i = 0; i < r.length; i++) {
        const p = r[i], q = r[(i + 1) % r.length], ip = keep(p, v), iq = keep(q, v);
        if (ip) res.push(p);
        if (ip !== iq) { const t = (v - p[ax]) / (q[ax] - p[ax]); res.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
      }
      r = res; if (r.length < 3) break;
    }
    if (r.length >= 3) out += poly(r);
  }
  return out;
}
// Width of the joined outlines at height y: [left, right] or null.
export function chordAt(ds, y) {
  let l = Infinity, r = -Infinity;
  for (const d of ds) for (const ring of flatten(parsePath(d), 0.1)) for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length];
    if ((p[1] - y) * (q[1] - y) <= 0 && p[1] !== q[1]) { const x = p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]); l = Math.min(l, x); r = Math.max(r, x); }
  }
  return l < r ? [l, r] : null;
}
const lowest = ds => { let y = -Infinity; for (const d of ds) for (const r of flatten(parsePath(d), 0.1)) for (const p of r) y = Math.max(y, p[1]); return y; };

// Points spaced evenly along a closed outline (the first ring of d).
export function pointsAlong(d, n, start = -Math.PI / 2) {
  const r = flatten(parsePath(d), 0.1)[0]; if (!r) return [];
  const cum = [0]; for (let i = 1; i <= r.length; i++) cum.push(cum[i - 1] + Math.hypot(r[i % r.length][0] - r[i - 1][0], r[i % r.length][1] - r[i - 1][1]));
  const L = cum[cum.length - 1];
  // start at the point nearest the given direction from the centre
  let cx = 0, cy = 0; for (const p of r) { cx += p[0]; cy += p[1]; } cx /= r.length; cy /= r.length;
  let best = 0, bd = -Infinity;
  for (let i = 0; i < r.length; i++) { const v = (r[i][0] - cx) * Math.cos(start) + (r[i][1] - cy) * Math.sin(start); if (v > bd) { bd = v; best = i; } }
  const out = [];
  for (let k = 0; k < n; k++) {
    let s = (cum[best] + L * k / n) % L, i = 1; while (cum[i] < s) i++;
    const a = r[i - 1], b = r[i % r.length], t = (s - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1);
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}

export const PHOTO_SIZES = { '10x15': [100, 150], '9x13': [90, 130], '13x18': [130, 180], '15x20': [150, 200], '10x10': [100, 100], '20x25': [200, 250] };
const ROUND = new Set(['oval', 'circle', 'heart']);
const WINDOW_OF = { scalloped: 'rounded', cloud: 'oval' };

// Photo frame. Returns the pieces, plus where words and pictures can go on the front.
export function photoFrame({ shape = 'rect', photoW = 100, photoH = 150, border = 25, textLines = 0, t = 3, slot = 3.2, kerf = 0.1, stand = 'fin', hang = false }) {
  const ov = 5, B = Math.max(12, border), textH = textLines ? 9 + textLines * 9 : 0;
  const wk = WINDOW_OF[shape] || shape;
  // window box: inside the photo by ov on each side (circle and heart keep their own proportions)
  let ww = photoW - 2 * ov, wh = photoH - 2 * ov;
  if (wk === 'circle') ww = wh = Math.min(ww, wh);
  if (wk === 'heart') { const k = Math.min(ww / 92, wh / 87); ww = 92 * k; wh = 87 * k; }
  const top = shape === 'cloud' ? B * 1.6 : B;
  let W = ww + 2 * B, H = wh + top + B + textH;
  const wx0 = B, wy0 = top;
  let outer;
  if (shape === 'circle') { const D = Math.max(W, H); const dx = (D - W) / 2; W = D; outer = fitShape('circle', 0, 0, D, D); H = D; return finish(dx, (D - (wh + top + B + textH)) / 2); }
  if (shape === 'heart') { // heart outline around the window, a little taller, with room below for words
    const Hh = wh + top + B * 1.6 + textH, kx = W / 92, ky = Hh / 87;
    outer = [scaleD(HEART, kx, ky, -4 * kx, -5 * ky)]; H = lowest(outer);
  } else outer = fitShape(shape, 0, 0, W, H);
  return finish(0, 0);

  function finish(dx, dy) {
    const win = fitShape(wk, wx0 + dx, wy0 + dy, wx0 + dx + ww, wy0 + dy + wh);
    // round shapes rock on a table: cut a flat foot along the bottom
    if (ROUND.has(shape) && stand !== 'none') {
      const yb = lowest(outer); let y = yb - 1;
      while (y > H * 0.6) { const c = chordAt(outer, y); if (c && c[1] - c[0] >= W * 0.38) break; y -= 0.5; }
      outer = outer.map(d => clipD(d, { y1: y })); H = y;
    }
    const mid = { x: (wx0 + dx) + ww / 2, y: (wy0 + dy) + wh / 2 };
    const winBottom = wy0 + dy + wh;
    let textBox = null;
    if (textLines) {
      const y0 = winBottom + 4, y1 = Math.min(H - 4, winBottom + 4 + textH), c = chordAt(outer, (y0 + y1) / 2) || [0, W];
      const half = Math.min(ww / 2, ((c[1] - c[0]) / 2) * 0.82);
      textBox = { x0: mid.x - half, y0, x1: mid.x + half, y1 };
    }
    // spacer: photo + 1 mm. Straight-sided frames get a channel open at the top, so the photo slides in.
    const sp = { x0: mid.x - photoW / 2 - 0.5, y0: mid.y - photoH / 2 - 0.5, x1: mid.x + photoW / 2 + 0.5, y1: mid.y + photoH / 2 + 0.5 };
    const slide = !ROUND.has(shape) && shape !== 'cloud';
    let spacerUnion, spacerCut = [];
    if (slide) spacerUnion = outer.flatMap(d => [clipD(d, { x1: sp.x0 }), clipD(d, { x0: sp.x1 }), clipD(d, { y0: sp.y1 })]).filter(Boolean);
    else { spacerUnion = outer; const wk2 = wk === 'heart' ? 'heart' : wk; spacerCut = fitShape(wk2, wx0 + dx - 4, wy0 + dy - 4, wx0 + dx + ww + 4, wy0 + dy + wh + 4); }
    const parts = [
      outer.length === 1 ? { name: 'front', label: 'Front (with the window)', w: W, h: H, cut: [outer[0], ...win], art: true }
        : { name: 'front', label: 'Front (with the window)', w: W, h: H, cutUnion: outer, cut: [...win], art: true },
      { name: 'spacer', label: slide ? 'Spacer (photo slides in from the top)' : 'Spacer (trim the photo to its window)', w: W, h: H, cutUnion: spacerUnion, cutArt: spacerCut },
    ];
    const back = outer.length === 1 ? { name: 'back', label: 'Back', w: W, h: H, cut: [outer[0]] } : { name: 'back', label: 'Back', w: W, h: H, cutUnion: outer, cut: [] };
    let fin = null;
    if (stand === 'fin') {
      // a triangle fin, square to the back, with two tabs in two slots; the frame leans back about 15 degrees
      const hs = Math.min(150, H * 0.62), lean = 75 * Math.PI / 180, foot = hs * 0.5;
      const tw = Math.min(18, hs * 0.18), u1 = hs * 0.22, u2 = hs * 0.68, sx = mid.x;
      for (const u of [u1, u2]) back.cut.push(roundRectD(sx - slot / 2, H - u - (tw + 0.2) / 2, sx + slot / 2, H - u + (tw + 0.2) / 2, 0.2));
      // fin drawn with the back edge on x = 0 (tabs stick out to the left), bottom corner at (0, hs)
      const F = [foot * Math.sin(lean), hs - foot * Math.cos(lean)];
      const tab = (u) => { const yc = hs - u, h2 = tw / 2 - kerf / 2; return [[0, yc + h2], [-t, yc + h2], [-t, yc - h2], [0, yc - h2]]; };
      const pts = [[0, hs], ...tab(u1), ...tab(u2), [0, 0], [Math.min(14, foot * 0.4), 0], F];
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), mx = Math.min(...xs), my = Math.min(...ys);
      fin = { name: 'stand', label: 'Stand (tabs push into the back)', w: Math.max(...xs) - mx, h: Math.max(...ys) - my, cut: [poly(pts.map(([x, y]) => [x - mx, y - my]))] };
    }
    if (hang || stand === 'none') back.cut.push(...keyhole(mid.x, Math.max(10, (wy0 + dy) * 0.5)));
    parts.push(back); if (fin) parts.push(fin);
    // where pictures can sit: along the middle of the border
    const midline = fitShape(shape === 'cloud' ? 'rounded' : (shape === 'heart' ? 'heart' : wk), wx0 + dx - B / 2, wy0 + dy - B / 2, wx0 + dx + ww + B / 2, wy0 + dy + wh + B / 2)[0];
    return { parts, W, H, win, mid, textBox, midline, border: B, slide, photo: [photoW, photoH] };
  }
}
// A keyhole to hang the frame on a nail: a round hole with a narrow slot above it.
function keyhole(x, y) {
  const r = 4.5, a0 = Math.asin(2 / r), pts = [[x - 2, y - 8], [x + 2, y - 8]];
  // down the slot, then round the hole from its top right, clockwise, to its top left
  for (let i = 0; i <= 40; i++) { const a = -Math.PI / 2 + a0 + (2 * Math.PI - 2 * a0) * i / 40; pts.push([x + r * Math.cos(a), y + r * Math.sin(a)]); }
  return [poly(pts)];
}

// Ornament outlines that also suit plaques and name pieces, sized by width W.
export const MORE_ORNAMENTS = { plaque: 'Plaque (rounded rectangle)', oval: 'Oval', arch: 'Arch', cloud: 'Cloud', scalloped: 'Scalloped circle' };
export function moreOrnament(kind, W) {
  const box = (cx, cy, hw, hh) => ({ x0: cx - hw, y0: cy - hh, x1: cx + hw, y1: cy + hh });
  switch (kind) {
    case 'plaque': { const H = W * 0.7; return { ds: fitShape('rounded', 0, 0, W, H), w: W, h: H, safe: box(W / 2, H / 2, W * 0.42, H * 0.38), hole: [W / 2, 0], tab: true }; }
    case 'oval': { const H = W * 1.3; return { ds: fitShape('oval', 0, 0, W, H), w: W, h: H, safe: box(W / 2, H / 2, W * 0.34, H * 0.34), hole: [W / 2, 0], tab: true }; }
    case 'arch': { const H = W * 1.25; return { ds: fitShape('arch', 0, 0, W, H), w: W, h: H, safe: box(W / 2, H * 0.58, W * 0.4, H * 0.3), hole: [W / 2, 0], tab: true }; }
    case 'cloud': { const H = W * 0.68; return { ds: fitShape('cloud', 0, 0, W, H), w: W, h: H, safe: box(W / 2, H * 0.66, W * 0.38, H * 0.24), hole: [W * 0.42, 0], tab: true }; }
    case 'scalloped': { const r = W / 2, ds = [circleD(r, r, r * 0.86)];
      for (let k = 0; k < 18; k++) { const a = k * Math.PI / 9; ds.push(circleD(r + r * 0.84 * Math.cos(a), r + r * 0.84 * Math.sin(a), r * 0.16)); }
      return { ds, w: W, h: W, safe: box(r, r, r * 0.6, r * 0.5), hole: [r, 0], tab: true }; }
  }
  return null;
}

// A five-point star on top of a tree outline, joined by a short neck. right: the tree's right side
// from the apex (0,0) down; returns points to replace the apex, in the same clockwise order.
export function starTop(right, R, neck = 3) {
  const ri = R * 0.45, p1 = right[1], yn = p1[1] * neck / p1[0];
  const cy = -(ri + 2);
  const V = Array.from({ length: 10 }, (_, i) => { const a = (-90 + 36 * i) * Math.PI / 180, r = i % 2 ? ri : R; return [r * Math.cos(a), cy + r * Math.sin(a)]; });
  const cross = (a, b, x) => [x, a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])];
  const left = cross(V[5], V[6], -neck), rightP = cross(V[4], V[5], neck);
  return { start: [neck, yn], end: [-neck, yn], top: [left, V[6], V[7], V[8], V[9], V[0], V[1], V[2], V[3], V[4], rightP] };
}
