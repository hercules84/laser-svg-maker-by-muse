// Ready projects: exact vector parts for ornaments, a 3D Christmas tree, finger-jointed boxes and name tags,
// packed onto sheets that fit the laser bed. All sizes in mm. Cut = red, engrave = black fill, score = blue.
import { circleD, ellipseD, roundRectD, moveD, parsePath, flatten, transformCmds, cmdsToD } from './geom.js';
import { bboxOf } from './text.js';
import { MORE_ORNAMENTS, moreOrnament, starTop } from './frames.js';

const f = v => +v.toFixed(3);
const poly = pts => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';

// ---------------- finger joints ----------------
// Number of fingers on an edge: odd, about 3 x thickness wide, at least 3.
export function fingerCount(L, t) {
  let n = Math.max(3, Math.round(L / (3 * t)));
  if (n % 2 === 0) n += (L / n > 3 * t ? 1 : -1);
  return Math.max(3, n);
}
// edges: [top, right, bottom, left]; each 'flat', 'A' (ends stick out) or 'B' (ends recessed).
// Returns the clockwise outline (screen coordinates) of a W x H panel, kerf-compensated.
export function fingerPanel(W, H, edges, t, kerf = 0) {
  const lens = [W, H, W, H];
  const segs = edges.map((e, k) => {
    if (e === 'flat') return [0];
    const n = fingerCount(lens[k], t);
    return Array.from({ length: n }, (_, i) => ((i % 2 === 0) === (e === 'A')) ? 0 : t);
  });
  const depthAt = (k, end) => { const s = segs[k]; return end ? s[s.length - 1] : s[0]; };
  const pts = [];
  // walk: top (left->right), right (top->bottom), bottom (right->left), left (bottom->top)
  const walk = (k, P) => {
    const s = segs[k], L = lens[k], n = s.length;
    for (let i = 1; i < n; i++) {
      const pos = L * i / n;
      pts.push(P(pos, s[i - 1])); pts.push(P(pos, s[i]));
    }
  };
  pts.push([depthAt(3, true), depthAt(0, false)]);
  walk(0, (p, d) => [p, d]);
  pts.push([W - depthAt(1, false), depthAt(0, true)]);
  walk(1, (p, d) => [W - d, p]);
  pts.push([W - depthAt(1, true), H - depthAt(2, false)]);
  walk(2, (p, d) => [W - p, H - d]);
  pts.push([depthAt(3, false), H - depthAt(2, true)]);
  walk(3, (p, d) => [d, H - p]);
  return poly(offsetOrtho(dedupe(pts), kerf / 2));
}
function dedupe(pts) {
  const out = [];
  for (const p of pts) { const q = out[out.length - 1]; if (!q || Math.abs(q[0] - p[0]) > 1e-9 || Math.abs(q[1] - p[1]) > 1e-9) out.push(p); }
  if (out.length > 1) { const a = out[0], b = out[out.length - 1]; if (Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9) out.pop(); }
  // drop collinear points
  const res = [];
  for (let i = 0; i < out.length; i++) {
    const a = out[(i - 1 + out.length) % out.length], b = out[i], c = out[(i + 1) % out.length];
    const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cr) > 1e-9) res.push(b);
  }
  return res;
}
// Offset an axis-aligned clockwise polygon outward by h (negative h = inward).
function offsetOrtho(pts, h) {
  if (!h) return pts;
  const n = pts.length, N = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const dx = Math.sign(b[0] - a[0]), dy = Math.sign(b[1] - a[1]);
    N.push([dy, -dx]); // outward normal for clockwise on screen
  }
  return pts.map((p, i) => { const n1 = N[(i - 1 + n) % n], n2 = N[i]; return [p[0] + h * (n1[0] + n2[0]), p[1] + h * (n1[1] + n2[1])]; });
}

// A box from outer sizes X (width) x Y (depth) x Z (height). bottom/top: true = finger-jointed panel.
export function fingerBox({ X, Y, Z, t = 3, kerf = 0.1, bottom = true, top = false }) {
  const tb = top ? 'A' : 'flat', bb = bottom ? 'A' : 'flat';
  return {
    front: { w: X, h: Z, d: fingerPanel(X, Z, [tb, 'A', bb, 'A'], t, kerf) },
    back: { w: X, h: Z, d: fingerPanel(X, Z, [tb, 'A', bb, 'A'], t, kerf) },
    left: { w: Y, h: Z, d: fingerPanel(Y, Z, [tb, 'B', bb, 'B'], t, kerf) },
    right: { w: Y, h: Z, d: fingerPanel(Y, Z, [tb, 'B', bb, 'B'], t, kerf) },
    bottom: bottom ? { w: X, h: Y, d: fingerPanel(X, Y, ['B', 'B', 'B', 'B'], t, kerf) } : null,
    top: top ? { w: X, h: Y, d: fingerPanel(X, Y, ['B', 'B', 'B', 'B'], t, kerf) } : null,
  };
}

// ---------------- shapes ----------------
export const ORNAMENT_SHAPES = {
  circle: 'Circle', bauble: 'Bauble', star: 'Star', heart: 'Heart', bell: 'Bell', tree: 'Christmas tree',
  egg: 'Egg', hexagon: 'Hexagon', snowflake: 'Snowflake round', ...MORE_ORNAMENTS,
};
// Returns { ds: [outline paths, unioned later], w, h, safe: {x0,y0,x1,y1} area for art, hole: [cx,cy] }
export function ornamentShape(kind, W) {
  const r = W / 2;
  if (MORE_ORNAMENTS[kind]) return moreOrnament(kind, W);
  switch (kind) {
    case 'circle': return { ds: [circleD(r, r, r)], w: W, h: W, safe: box(r, r, r * 0.72, r * 0.6), hole: [r, 0], tab: true };
    case 'egg': { const H = W * 1.3; return { ds: [eggD(r, H)], w: W, h: H, safe: box(r, H * 0.55, r * 0.68, H * 0.3), hole: [r, 0], tab: true }; }
    case 'hexagon': { const H = W * 2 / Math.sqrt(3); const pts = Array.from({ length: 6 }, (_, k) => [r + H / 2 * Math.cos(-Math.PI / 2 + k * Math.PI / 3), H / 2 + H / 2 * Math.sin(-Math.PI / 2 + k * Math.PI / 3)]);
      return { ds: [poly(pts)], w: W, h: H, safe: box(r, H / 2, r * 0.75, H * 0.28), hole: [r, 0], tab: true }; }
    case 'bauble': { const R = r, capW = W * 0.24, capH = W * 0.12, top = capH * 1.6;
      const ds = [circleD(r, top + R, R), roundRectD(r - capW / 2, top - capH * 0.3, r + capW / 2, top + capH, 1.2)];
      return { ds, w: W, h: top + 2 * R, safe: box(r, top + R, R * 0.72, R * 0.6), hole: [r, top - capH * 0.3], tab: true }; }
    case 'star': { const pts = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + Math.PI * i / 5, rr = i % 2 ? r * 0.5 : r; pts.push([r + rr * Math.cos(a), r * 1.05 + rr * Math.sin(a)]); }
      return { ds: [roundPoly(pts, W * 0.035)], w: W, h: r * 1.05 + r * Math.cos(Math.PI / 5), safe: box(r, r * 1.08, r * 0.42, r * 0.3), hole: [r, r * 0.05], tab: true }; }
    case 'heart': { const H = W * 0.92, k = W / 100;
      const d = moveD(['M50 92C30 76 4 60 4 33C4 15 18 5 31 5C40 5 47 10 50 18C53 10 60 5 69 5C82 5 96 15 96 33C96 60 70 76 50 92Z'], -4 * k, -5 * k, k)[0];
      return { ds: [d], w: W * 0.92, h: H * 0.95, safe: box(W * 0.46, H * 0.4, W * 0.32, H * 0.2), hole: [W * 0.46, 7 * k], tab: true }; }
    case 'bell': { const k = W / 84;
      const d = moveD(['M50 8C56 8 60 12 60 17C74 22 78 36 78 54C78 66 82 72 92 78L92 84L8 84L8 78C18 72 22 66 22 54C22 36 26 22 40 17C40 12 44 8 50 8Z', circleD(50, 88, 9)], -8 * k, -8 * k, k);
      return { ds: d, w: W, h: 89 * k, safe: box(42 * k, 52 * k, 24 * k, 18 * k), hole: [42 * k, 0], tab: true }; }
    case 'tree': { const H = W * 1.15, pts = treeOutline(H, W, 3, W * 0.16, H * 0.1);
      return { ds: [poly(pts.map(([x, y]) => [x + W / 2, y]))], w: W, h: H, safe: box(W / 2, H * 0.6, W * 0.22, H * 0.14), hole: [W / 2, 0], tab: true }; }
    case 'snowflake': { const ds = [circleD(r, r, r * 0.8)];
      for (let k = 0; k < 6; k++) { const a = -Math.PI / 2 + k * Math.PI / 3; ds.push(circleD(r + r * 0.82 * Math.cos(a), r + r * 0.82 * Math.sin(a), r * 0.18)); }
      return { ds, w: W, h: W, safe: box(r, r, r * 0.58, r * 0.45), hole: [r, 0], tab: true }; }
  }
  return ornamentShape('circle', W);
}
const box = (cx, cy, hw, hh) => ({ x0: cx - hw, y0: cy - hh, x1: cx + hw, y1: cy + hh });
function eggD(r, H) {
  const pts = [], cy = H * 0.56;
  for (let i = 0; i < 120; i++) { const a = i / 120 * Math.PI * 2, sn = Math.sin(a);
    pts.push([r + r * Math.cos(a) * (1 + 0.1 * sn) / 1.1, cy + (sn < 0 ? cy : H - cy) * sn]); }
  return poly(pts);
}
// Polygon with each corner rounded by a small quadratic curve.
function roundPoly(pts, rad) {
  const n = pts.length; let d = '';
  for (let i = 0; i < n; i++) {
    const a = pts[(i - 1 + n) % n], b = pts[i], c = pts[(i + 1) % n];
    const la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const ra = Math.min(rad, la / 3), rc = Math.min(rad, lc / 3);
    const p = [b[0] + (a[0] - b[0]) * ra / la, b[1] + (a[1] - b[1]) * ra / la], q = [b[0] + (c[0] - b[0]) * rc / lc, b[1] + (c[1] - b[1]) * rc / lc];
    d += (i ? 'L' : 'M') + `${f(p[0])} ${f(p[1])}Q${f(b[0])} ${f(b[1])} ${f(q[0])} ${f(q[1])}`;
  }
  return d + 'Z';
}

// Tiered tree, centred on x = 0, top at y = 0. right: apex down to the trunk foot; left: the mirror, foot up to the apex.
export function treeSides(H, W, tiers, trunkW, trunkH) {
  const Hc = H - trunkH, right = [[0, 0]];
  for (let i = 0; i < tiers; i++) {
    const yb = Hc * (i + 1) / tiers;
    const wb = W / 2 * (0.5 + 0.5 * (i + 1) / tiers);
    right.push([wb, yb]);
    if (i < tiers - 1) right.push([Math.max(trunkW / 2 + 3, wb * 0.52), yb]);
  }
  right.push([trunkW / 2, Hc], [trunkW / 2, H]);
  const left = right.slice(1).reverse().map(([x, y]) => [-x, y]);
  return { right, left };
}
export function treeOutline(H, W, tiers, trunkW, trunkH) { const { right, left } = treeSides(H, W, tiers, trunkW, trunkH); return [...right, ...left]; }

// Two interlocking halves that slide together into a standing 3D tree.
export function tree3D({ H = 200, W = 140, tiers = 4, trunkW = 24, slot = 3.2, holes = false, star = false }) {
  const trunkH = H * 0.1, { right, left } = treeSides(H, W, tiers, trunkW, trunkH);
  const s = slot / 2, mid = H / 2, bw = 2; // bw: wood kept beside the slot at the top of piece B
  // piece A: slot from the bottom up to the middle
  let A = [...right, [s, H], [s, mid], [-s, mid], [-s, H], ...left];
  if (star) { const st = starTop(right, Math.max(10, W * 0.12)); A = [st.start, ...A.slice(1), st.end, ...st.top]; }
  // piece B: slot from the top down to the middle; the tip narrower than slot + wood is left off
  let k = 0; while (k < right.length - 1 && right[k + 1][0] < s + bw) k++;
  const p0 = right[k], p1 = right[k + 1];
  const yC = p0[1] + (p1[1] - p0[1]) * (s + bw - p0[0]) / (p1[0] - p0[0]);
  const rightB = [[s + bw, yC], ...right.slice(k + 1)];
  const leftB = rightB.slice().reverse().map(([x, y]) => [-x, y]);
  const B = [[-s, yC], [-s, mid], [s, mid], [s, yC], ...rightB, ...leftB];
  const hole = [];
  if (holes) for (let i = 0; i < tiers; i++) {
    const yb = (H - trunkH) * (i + 1) / tiers, wb = W / 2 * (0.5 + 0.5 * (i + 1) / tiers);
    hole.push(circleD(wb - 8, yb - 4.5, 2), circleD(-wb + 8, yb - 4.5, 2));
  }
  const mv = d => moveD([d], W / 2, 0)[0];
  return [
    { name: 'tree-A', label: 'Tree piece A (slot from the bottom)', w: W, h: H, cut: [mv(poly(A)), ...hole.map(mv)], art: true },
    { name: 'tree-B', label: 'Tree piece B (slot from the top)', w: W, h: H, cut: [mv(poly(B)), ...hole.map(mv)] },
  ];
}

// Tissue box cover: four walls + top with an opening; open at the bottom.
export function tissueBox({ L = 245, Wd = 125, H = 95, t = 3, kerf = 0.1, opening = 'oval', openL = 140, openW = 45 }) {
  const X = L + 2 * t, Y = Wd + 2 * t, Z = H + t;
  const b = fingerBox({ X, Y, Z, t, kerf, bottom: false, top: true });
  const ox = X / 2, oy = Y / 2, h = kerf / 2;
  const hole = opening === 'oval' ? ellipseD(ox, oy, openL / 2 - h, openW / 2 - h) : roundRectD(ox - openL / 2 + h, oy - openW / 2 + h, ox + openL / 2 - h, oy + openW / 2 - h, openW / 2 - h);
  return {
    parts: [
      { name: 'top', label: 'Top', w: X, h: Y, cut: [b.top.d, hole] },
      { name: 'front', label: 'Front', w: X, h: Z, cut: [b.front.d], art: true },
      { name: 'back', label: 'Back', w: X, h: Z, cut: [b.back.d] },
      { name: 'left', label: 'Left side', w: Y, h: Z, cut: [b.left.d] },
      { name: 'right', label: 'Right side', w: Y, h: Z, cut: [b.right.d] },
    ],
    outer: [X, Y, Z],
  };
}

// Jewelry box: finger-jointed tray + lift-off lid (plate with a lip glued under it) + optional dividers.
export function jewelryBox({ L = 140, Wd = 90, H = 50, t = 3, kerf = 0.1, dividers = 0, clearance = 0.3 }) {
  const X = L + 2 * t, Y = Wd + 2 * t, Z = H + t;
  const b = fingerBox({ X, Y, Z, t, kerf, bottom: true, top: false });
  const lip = [X - 2 * t - 2 * clearance, Y - 2 * t - 2 * clearance];
  const parts = [
    { name: 'lid', label: 'Lid (engraved side up)', w: X, h: Y, cut: [roundRectD(-kerf / 2, -kerf / 2, X + kerf / 2, Y + kerf / 2, 2)], art: true },
    { name: 'lid-lip', label: 'Lid lip (glue under the lid)', w: lip[0], h: lip[1], cut: [roundRectD(-kerf / 2, -kerf / 2, lip[0] + kerf / 2, lip[1] + kerf / 2, 1)] },
    { name: 'front', label: 'Front', w: X, h: Z, cut: [b.front.d] },
    { name: 'back', label: 'Back', w: X, h: Z, cut: [b.back.d] },
    { name: 'left', label: 'Left side', w: Y, h: Z, cut: [b.left.d] },
    { name: 'right', label: 'Right side', w: Y, h: Z, cut: [b.right.d] },
    { name: 'bottom', label: 'Bottom', w: X, h: Y, cut: [b.bottom.d] },
  ];
  const dl = Y - 2 * t - 0.2, dh = H - 3;
  for (let i = 0; i < dividers; i++) parts.push({ name: `divider-${i + 1}`, label: `Divider ${i + 1} (push-fit, across the depth)`, w: dl, h: dh, cut: [roundRectD(0, 0, dl, dh, 0.5)] });
  return { parts, outer: [X, Y, Z] };
}

// Name tag outlines (w x h) with optional hanging hole on the left or top.
export const TAG_SHAPES = { rounded: 'Rounded rectangle', oval: 'Oval', tag: 'Luggage tag (cut corners)', bauble: 'Bauble', heart: 'Heart', star: 'Star', circle: 'Circle' };
export function tagShape(kind, w, h, holeAt = 'left', holeD = 4, rim = 3) {
  const hs = holeAt === 'none' ? 0 : holeD + 2 * rim;
  let ds, safe, hole = null;
  if (kind === 'oval') { ds = [ellipseD(w / 2, h / 2, w / 2, h / 2)]; safe = { x0: w * 0.14 + (holeAt === 'left' ? hs * 0.6 : 0), y0: h * 0.2 + (holeAt === 'top' ? hs * 0.5 : 0), x1: w * 0.86, y1: h * 0.8 };
    hole = holeAt === 'left' ? [w * 0.06 + rim + holeD / 2, h / 2] : holeAt === 'top' ? [w / 2, rim + holeD / 2 + h * 0.02] : null; }
  else if (kind === 'tag') { const c = Math.min(h * 0.3, w * 0.15);
    ds = [poly([[c, 0], [w, 0], [w, h], [c, h], [0, h - c], [0, c]])]; safe = { x0: hs + 3, y0: h * 0.14, x1: w - 3, y1: h * 0.86 };
    hole = holeAt === 'left' ? [rim + holeD / 2 + 1.5, h / 2] : holeAt === 'top' ? [w / 2, rim + holeD / 2] : null;
    if (holeAt === 'top') safe = { x0: c * 0.6 + 2, y0: hs, x1: w - 3, y1: h - 3 }; else if (holeAt === 'none') safe.x0 = c * 0.6 + 2; }
  else if (kind === 'circle') { const r = Math.min(w, h) / 2; ds = [circleD(r, r, r)]; w = h = 2 * r; safe = box(r, r + (holeAt !== 'none' ? hs * 0.3 : 0), r * 0.7, r * 0.42); hole = holeAt === 'none' ? null : [r, rim + holeD / 2]; }
  else if (['bauble', 'heart', 'star'].includes(kind)) { const o = ornamentShape(kind, w); ds = o.ds; h = o.h; safe = o.safe; hole = holeAt === 'none' ? null : o.hole;
    return { ds, w, h, safe, hole, tab: holeAt !== 'none' }; }
  else { ds = [roundRectD(0, 0, w, h, Math.min(h * 0.25, 6))]; safe = { x0: (holeAt === 'left' ? hs + 1 : 3), y0: (holeAt === 'top' ? hs : h * 0.14), x1: w - 3, y1: h - (holeAt === 'top' ? 2 : h * 0.14) };
    hole = holeAt === 'left' ? [rim + holeD / 2 + 1, h / 2] : holeAt === 'top' ? [w / 2, rim + holeD / 2] : null; }
  return { ds, w, h, safe, hole };
}

// ---------------- art placement ----------------
// Scale and centre art (paths with a bbox) into a rectangle, keeping its shape.
export function fitArt(ds, rect, align = 'center') {
  const b = bboxOf(ds); if (!b || !b.w || !b.h) return [];
  const k = Math.min((rect.x1 - rect.x0) / b.w, (rect.y1 - rect.y0) / b.h);
  const w = b.w * k, h = b.h * k;
  const x = (rect.x0 + rect.x1) / 2 - w / 2, y = align === 'top' ? rect.y0 : (rect.y0 + rect.y1) / 2 - h / 2;
  return moveD(ds, x - b.x0 * k, y - b.y0 * k, k);
}

// ---------------- packing onto sheets ----------------
// Shelf packing, biggest first. Rotates a part 90 degrees when it only fits that way.
export function packParts(parts, bedW, bedH, gap = 3, margin = 3) {
  const items = parts.map((p, i) => ({ p, i, w: p.w, h: p.h, rot: false }));
  const warnings = [];
  for (const it of items) {
    if (it.w + 2 * margin > bedW || it.h + 2 * margin > bedH) {
      if (it.h + 2 * margin <= bedW && it.w + 2 * margin <= bedH) { it.rot = true; [it.w, it.h] = [it.h, it.w]; }
      else warnings.push(`${it.p.label || it.p.name} is ${Math.round(it.p.w)} x ${Math.round(it.p.h)} mm, bigger than your ${bedW} x ${bedH} mm bed.`);
    }
  }
  items.sort((a, b) => b.h - a.h || b.w - a.w);
  const sheets = [];
  for (const it of items) {
    let placed = false;
    for (const sh of sheets) { if (place(sh, it)) { placed = true; break; } }
    if (!placed) { const sh = { shelves: [], items: [], usedH: margin }; sheets.push(sh); place(sh, it, true); }
  }
  function place(sh, it, force = false) {
    for (const s of sh.shelves) if (s.x + it.w + margin <= bedW && it.h <= s.h) { put(sh, it, s.x, s.y); s.x += it.w + gap; return true; }
    if (sh.usedH + it.h + margin <= bedH || (force && !sh.shelves.length)) {
      const s = { y: sh.usedH, h: it.h, x: margin }; sh.shelves.push(s); sh.usedH += it.h + gap;
      put(sh, it, s.x, s.y); s.x += it.w + gap; return true;
    }
    return false;
  }
  function put(sh, it, x, y) { sh.items.push({ ...it, x, y }); }
  return { sheets, warnings };
}

// Move a part's paths onto a sheet position (with optional 90 degree turn).
export function placePaths(ds, it) {
  if (!ds?.length) return [];
  if (!it.rot) return moveD(ds, it.x, it.y);
  // rotate 90 degrees clockwise: (x, y) -> (h - y, x), with h the original height
  return ds.map(d => rotD(d, it.p.h)).map(d => moveD([d], it.x, it.y)[0]);
}
function rotD(d, h) { return cmdsToD(transformCmds(parsePath(d), [0, 1, -1, 0, h, 0])); } // (x,y) -> (h - y, x)
export function pathLength(ds) {
  let L = 0;
  for (const d of ds) for (const r of flatten(parsePath(d), 0.05)) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; L += Math.hypot(q[0] - p[0], q[1] - p[1]); }
  return L;
}
