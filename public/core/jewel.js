// Jewelry and keepsake boxes: ring boxes, latch box, keepsake lids, filigree lid, money box,
// recipe box, baby keepsake box. All our own drawings, made from simple shapes in code.
// Same part format as boxes2.js: { name, label, w, h, cut, eng, score, artRect? }.
// One part carries artRect: the face where the words from the Words fields are engraved.
// A part may also carry artMore: a second face that gets the same words (the money box card).
import { roundRectD } from './geom.js';
import { boxGen } from './boxes2.js';
import { flexShape, flexBox, offsetPts, ptsToD } from './flex.js';
import { gridDividers, slotted } from './boxes3.js';
import { frameBand, wreath, suit, fill as fillA, hole as holeA, circ as circA } from './boxart.js';

const f = v => +v.toFixed(3);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const P = pts => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
const part = (name, label, w, h, cut, extra = {}) => ({ name, label, w: f(w), h: f(h), cut, eng: [], score: [], ...extra });
const rectCut = (w, h, k, r = 0) => roundRectD(-k / 2, -k / 2, w + k / 2, h + k / 2, r);
const slotRect = (x0, y0, x1, y1, k, r = 0) => roundRectD(x0 + k / 2, y0 + k / 2, x1 - k / 2, y1 - k / 2, r);
const area = p => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[i], s = p[(i + 1) % p.length]; a += q[0] * s[1] - s[0] * q[1]; } return a / 2; };
const ccw = p => (area(p) < 0 ? p.slice().reverse() : p);   // one winding for every filled shape
const cw = p => (area(p) > 0 ? p.slice().reverse() : p);    // holes go the other way
const circ = (cx, cy, r, n = 48) => Array.from({ length: n }, (_, i) => { const a = 2 * Math.PI * i / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
const ell = (cx, cy, rx, ry, rot = 0, n = 40) => Array.from({ length: n }, (_, i) => {
  const a = 2 * Math.PI * i / n, x = rx * Math.cos(a), y = ry * Math.sin(a), c = Math.cos(rot), s = Math.sin(rot);
  return [cx + x * c - y * s, cy + x * s + y * c];
});
const star = (n, cx, cy, R, r, rot = -Math.PI / 2) => Array.from({ length: 2 * n }, (_, i) => { const a = rot + Math.PI * i / n, q = i % 2 ? r : R; return [cx + q * Math.cos(a), cy + q * Math.sin(a)]; });
const bb = pts => { const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }; };
const shift = (pts, dx, dy) => pts.map(([x, y]) => [x + dx, y + dy]);

export const JEWEL_STYLES = {
  ring: 'Wedding ring box (ring slots, names on the lid)',
  ringheart: 'Heart ring box (one ring, stacked layers)',
  latch: 'Box with a latch and peg',
  keepsake: 'Keepsake box with a patterned lid',
  filigree: 'Box with a lace (filigree) lid',
  money: 'Wedding money box with a card',
  recipe: 'Recipe box (dividers, card stand in the lid)',
  baby: 'Baby keepsake box (bottle shape, stacked layers)',
  mirror: 'Jewellery box with a mirror in the lid',
  hishers: 'His and hers ring box (two ring slots)',
  bracelet: 'Round bracelet box (bendy wall, message under the lid)',
  organizer: 'Monogram organiser (big initial, many compartments)',
};
export const JEWEL_MIRRORS = { round: 'Round mirror', rect: 'Rectangular mirror' };
export const JEWEL_MIRROR_SIZES = { small: 'Small', medium: 'Medium', large: 'Large' };
export const JEWEL_LIDS = { star: 'Eight-point stars', sunmoon: 'Sun, moon and butterflies', tree: 'Tree of life' };
// Starting inside sizes for each style (L, W, H) so a new style opens at a sensible size.
export const JEWEL_SIZES = {
  ring: [38, 38, 24], ringheart: [70, 70, 30], latch: [120, 80, 55], keepsake: [140, 100, 60], filigree: [130, 90, 55],
  money: [140, 100, 90], recipe: [160, 110, 90], baby: [80, 80, 36],
  mirror: [150, 100, 50], hishers: [80, 50, 40], bracelet: [120, 120, 60], organizer: [180, 120, 50],
};

// ---------------- lid pictures (engraved, filled shapes in a rect) ----------------
function lidStars(r) {
  const w = r.x1 - r.x0, h = r.y1 - r.y0, out = [];
  const pitch = clamp(Math.min(w, h) / 5, 12, 22), R = pitch * 0.42;
  const nx = Math.max(1, Math.floor(w / pitch)), ny = Math.max(1, Math.floor(h / pitch));
  const ox = r.x0 + (w - (nx - 1) * pitch) / 2, oy = r.y0 + (h - (ny - 1) * pitch) / 2;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const cx = ox + i * pitch, cy = oy + j * pitch;
    out.push(P(ccw(star(8, cx, cy, R, R * 0.74, -Math.PI / 2 + Math.PI / 8))));
    out.push(P(cw(star(8, cx, cy, R * 0.55, R * 0.4, -Math.PI / 2))));        // open star inside, so it reads as a pattern
    if (i < nx - 1 && j < ny - 1) { const q = pitch * 0.16, x = cx + pitch / 2, y = cy + pitch / 2; out.push(P(ccw([[x, y - q], [x + q, y], [x, y + q], [x - q, y]]))); }
  }
  return out;
}
function crescent(cx, cy, R, d, R2, n = 40) {
  const x = (R * R - R2 * R2 + d * d) / (2 * d), y = Math.sqrt(Math.max(0, R * R - x * x));
  const a0 = Math.atan2(y, x), b0 = Math.atan2(y, x - d), pts = [];
  for (let i = 0; i <= n; i++) { const a = a0 + (2 * Math.PI - 2 * a0) * i / n; pts.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]); }
  for (let i = 0; i <= n; i++) { const a = (2 * Math.PI - b0) - (2 * Math.PI - 2 * b0) * i / n; pts.push([cx + d + R2 * Math.cos(a), cy + R2 * Math.sin(a)]); }
  return pts;
}
function butterfly(cx, cy, s, rot = 0) {
  const c = Math.cos(rot), sn = Math.sin(rot), T = pts => pts.map(([x, y]) => [cx + x * c - y * sn, cy + x * sn + y * c]);
  const out = [P(ccw(T(ell(0, 0, s * 0.08, s * 0.42))))];
  for (const sx of [-1, 1]) {
    out.push(P(ccw(T(ell(sx * s * 0.36, -s * 0.2, s * 0.28, s * 0.2, sx * -0.5)))));
    out.push(P(ccw(T(ell(sx * s * 0.3, s * 0.24, s * 0.2, s * 0.15, sx * 0.6)))));
  }
  return out;
}
function lidSunMoon(r) {
  const w = r.x1 - r.x0, h = r.y1 - r.y0, s = Math.min(w / 3.2, h), out = [];
  const sx = r.x0 + s * 0.55, sy = r.y0 + h * 0.5, sr = s * 0.26;
  out.push(P(ccw(circ(sx, sy, sr))));
  for (let i = 0; i < 12; i++) {
    const a = 2 * Math.PI * i / 12, a1 = a - 0.11, a2 = a + 0.11, r1 = sr + s * 0.06, r2 = sr + s * (i % 2 ? 0.16 : 0.24);
    out.push(P(ccw([[sx + r1 * Math.cos(a1), sy + r1 * Math.sin(a1)], [sx + r2 * Math.cos(a), sy + r2 * Math.sin(a)], [sx + r1 * Math.cos(a2), sy + r1 * Math.sin(a2)]])));
  }
  const mx = r.x1 - s * 0.55, my = sy;
  out.push(P(ccw(crescent(mx, my, s * 0.42, s * 0.2, s * 0.36))));
  out.push(P(ccw(star(5, mx + s * 0.18, my - s * 0.02, s * 0.1, s * 0.04))));
  const bx = (r.x0 + r.x1) / 2;
  out.push(...butterfly(bx, r.y0 + h * 0.3, s * 0.42, -0.25), ...butterfly(bx - s * 0.05, r.y0 + h * 0.78, s * 0.3, 0.3));
  for (const [x, y] of [[bx + s * 0.45, r.y0 + h * 0.62], [bx - s * 0.4, r.y0 + h * 0.15]]) out.push(P(ccw(star(4, x, y, s * 0.06, s * 0.02))));
  return out;
}
// tapered branch from (x0,y0) to (x1,y1), w0 -> w1 wide
function limb(x0, y0, x1, y1, w0, w1) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
  return P(ccw([[x0 + nx * w0 / 2, y0 + ny * w0 / 2], [x1 + nx * w1 / 2, y1 + ny * w1 / 2], [x1 - nx * w1 / 2, y1 - ny * w1 / 2], [x0 - nx * w0 / 2, y0 - ny * w0 / 2]]));
}
function lidTree(r) {
  const w = r.x1 - r.x0, h = r.y1 - r.y0, R = Math.min(w, h) / 2, cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2, out = [];
  // ring frame
  out.push(P(ccw(circ(cx, cy, R, 96))) + P(cw(circ(cx, cy, R - Math.max(1.6, R * 0.05), 96))));
  const Ri = R * 0.9, ground = cy + Ri * 0.62;
  // trunk and roots
  out.push(limb(cx, ground, cx, cy - Ri * 0.05, R * 0.16, R * 0.09));
  for (const s of [-1, 1]) { out.push(limb(cx, ground - 1, cx + s * Ri * 0.38, ground + Ri * 0.18, R * 0.06, R * 0.02)); out.push(limb(cx, ground - 2, cx + s * Ri * 0.18, ground + Ri * 0.25, R * 0.05, R * 0.02)); }
  out.push(P(ccw([[cx - Ri * 0.75, ground + R * 0.03], [cx + Ri * 0.75, ground + R * 0.03], [cx + Ri * 0.7, ground + R * 0.075], [cx - Ri * 0.7, ground + R * 0.075]])));
  // branches, two levels, leaves as small ovals at the tips
  const leaves = [];
  const grow = (x, y, ang, len, wd, lvl) => {
    const x1 = x + len * Math.cos(ang), y1 = y + len * Math.sin(ang);
    out.push(limb(x, y, x1, y1, wd, wd * 0.55));
    if (lvl === 0) { leaves.push([x1, y1, ang]); return; }
    for (const da of [-0.45, 0.45]) grow(x1, y1, ang + da, len * 0.62, wd * 0.6, lvl - 1);
    leaves.push([x1, y1, ang]);
  };
  const top = cy - Ri * 0.05;
  for (const a of [-Math.PI / 2 - 1.0, -Math.PI / 2 - 0.45, -Math.PI / 2, -Math.PI / 2 + 0.45, -Math.PI / 2 + 1.0]) grow(cx, top, a, Ri * 0.36, R * 0.07, 2);
  const lr = R * 0.07;
  for (const [x, y, a] of leaves) {
    if (Math.hypot(x - cx, y - cy) > Ri - lr * 1.2) continue;
    out.push(P(ccw(ell(x, y, lr, lr * 0.55, a))));
  }
  return out;
}
const LID_ART = { star: lidStars, sunmoon: lidSunMoon, tree: lidTree };

// ---------------- stacked-layer box from an outline ----------------
// pts: outline (mm, 0..), H: inside height. Base + rings + lid top + lid lip (+ optional insert).
function layered(pts, H, t, k, c, wall, tag, lab) {
  const n = Math.max(2, Math.round(H / t)), parts = [];
  const o = ccw(pts), inn = cw(offsetPts(o, -wall));
  const B = bb(o), w = B.x1 - B.x0, h = B.y1 - B.y0, mv = p => shift(p, -B.x0, -B.y0);
  const outD = ptsToD(mv(offsetPts(o, k / 2))), inD = ptsToD(mv(cw(offsetPts(o, -(wall + k / 2)))));
  parts.push(part(tag + 'base', lab + 'base', w, h, [outD]));
  const ring = part(tag + 'layer', lab + `wall layer (cut ${n})`, w, h, [outD + inD]);
  for (let i = 1; i <= n; i++) parts.push({ ...ring, name: `${tag}layer-${i}`, label: `${lab}wall layer ${i} of ${n}`, cut: [...ring.cut], eng: [], score: [] });
  const lid = part(tag + 'lid', lab + 'lid (engraved side up)', w, h, [outD]);
  const lip = ccw(offsetPts(o, -(wall + c)));
  const LB = bb(lip);
  parts.push(lid, part(tag + 'lid-lip', lab + 'lid lip (glue under the lid)', LB.x1 - LB.x0, LB.y1 - LB.y0, [ptsToD(shift(offsetPts(lip, k / 2), -LB.x0, -LB.y0))]));
  return { parts, n, w, h, inner: inn, B, lid, lip, LB };
}
// heart and baby bottle outlines
function chaikin(p, n = 3) {
  for (let k = 0; k < n; k++) {
    const q = [];
    for (let i = 0; i < p.length; i++) { const A = p[i], B = p[(i + 1) % p.length]; q.push([A[0] * .75 + B[0] * .25, A[1] * .75 + B[1] * .25], [A[0] * .25 + B[0] * .75, A[1] * .25 + B[1] * .75]); }
    p = q;
  }
  return p;
}
// baby bottle: teat, collar ring, sloping shoulder, round-cornered body; smoothed so the layers offset cleanly
function bottlePts(W) {
  const cx = W / 2, tw = W * 0.36, th = W * 0.3, nw = W * 0.7, nh = W * 0.2, sh = W * 0.14, bh = W * 1.0;
  const y1 = th, y2 = th + nh, y3 = y2 + sh, y4 = y3 + bh, pts = [];
  for (let i = 0; i <= 12; i++) { const a = Math.PI + Math.PI * i / 12; pts.push([cx + tw / 2 * Math.cos(a), th * 0.62 + th * 0.62 * Math.sin(a)]); }
  pts.push([cx + tw / 2, y1], [cx + nw / 2, y1], [cx + nw / 2, y2], [W * 0.92, y3 - sh * 0.3], [W, y3 + sh * 0.4], [W, y4 - W * 0.08], [W * 0.92, y4], [W * 0.08, y4], [0, y4 - W * 0.08], [0, y3 + sh * 0.4], [W * 0.08, y3 - sh * 0.3], [cx - nw / 2, y2], [cx - nw / 2, y1], [cx - tw / 2, y1]);
  const sm = chaikin(pts, 4), B = bb(sm);
  const out = sm.map(([x, y]) => [(x - B.x0) * W / (B.x1 - B.x0), y - B.y0]);
  return { pts: out, body: { x0: 0, y0: y3 - B.y0, x1: W, y1: y4 - B.y0 - 2 } };
}

// ---------------- the generator ----------------
export function jewelGen({ style = 'ring', L, W, H, t = 3, kerf = 0.1, clearance = 0.3, lidArt = 'star', rings = 2, mirror = 'round', mirrorSize = 'medium' } = {}) {
  if (!JEWEL_STYLES[style]) style = 'ring';
  const k = clamp(+kerf || 0, 0, 0.5), c = clamp(+clearance || 0, 0, 2);
  t = clamp(+t || 3, 1, 12);
  const d = JEWEL_SIZES[style];
  L = clamp(+L || d[0], 25, 280); W = clamp(+W || d[1], 25, 280); H = clamp(+H || d[2], 12, 200);
  const notes = [], steps = [];
  let parts = [], outer = [], view = null;

  if (style === 'ring') {
    const r = boxGen({ style: 'slip', L, W, H, t, kerf: k, clearance: c });
    parts = r.parts; outer = r.outer; steps.push(...r.steps); notes.push(...r.notes.filter(s => !/scrap/.test(s)));
    // insert: top plate with ring slots on two spacer strips
    const iw = L - 2 * c, il = W - 2 * c, ih = Math.max(6, Math.round(H * 0.45));
    const ns = clamp(Math.round(+rings || 2), 1, 3), sl = clamp(il * 0.55, 12, 40), sw = 3.4;
    const top = part('insert', 'Ring insert (ring bands go in the slots)', iw, il, [rectCut(iw, il, k, 2)]);
    for (let i = 0; i < ns; i++) {
      const x = iw * (i + 1) / (ns + 1);
      top.cut.push(slotRect(x - sw / 2, (il - sl) / 2, x + sw / 2, (il + sl) / 2, k, 1.2));
    }
    const sp = part('insert-spacer', `Spacer 1 (${f(ih)} mm tall, stand them on edge)`, il, ih, [rectCut(il, ih, k)]);
    parts.push(top, sp, { ...sp, name: 'insert-spacer-2', label: 'Spacer 2 (same as spacer 1)', cut: [...sp.cut], eng: [], score: [] });
    notes.push(`The insert sits ${f(ih)} mm up on two spacers. Each slot is ${sw} mm wide: push the ring band in. A strip of felt on top makes it softer.`);
    steps.push('Glue the two spacers on edge on the box bottom, near the left and right walls.', 'Glue the ring insert on top of the spacers. Line it with felt if you like, then cut the felt open over the slots.');
  } else if (style === 'latch' || style === 'recipe') {
    const r = boxGen({ style: 'hinge', L, W, H, t, kerf: k, clearance: c });
    parts = r.parts; outer = r.outer; steps.push(...r.steps); notes.push(...r.notes.filter(s => !/scrap/.test(s)));
    const X = L + 2 * t, Z = H + t, lid = parts.find(p => p.name === 'lid');
    if (style === 'latch') {
      const tw = 14, up = 12, th = Z - t + up, hs = t + 0.4;
      const tongue = part('latch-tongue', 'Latch tongue (glue inside the front wall)', tw, th,
        [rectCut(tw, th, k, 2), slotRect(tw / 2 - hs / 2, up - 3.4 - hs, tw / 2 + hs / 2, up - 3.4, k)]);
      // lid slot right above the tongue: the lid overhangs the front by 4 mm
      const y0 = 4 + t - 0.3, y1 = 4 + 2 * t + 1.5;
      lid.cut.push(slotRect(X / 2 - tw / 2 - 0.4, y0, X / 2 + tw / 2 + 0.4, y1, k, 0.5));
      lid.artRect = { ...lid.artRect, y0: Math.max(lid.artRect.y0, 0), y1: lid.artRect.y1 };
      // the art keeps clear of the slot at the front
      const fy = y1 + 5; if (lid.artRect.y0 < fy) { /* art sits from the back edge forward */ }
      const peg = part('latch-peg', 'Peg (push through the tongue)', 10, 24,
        [P(offsetRect([[0, 0], [10, 0], [10, 6], [5 + hs / 2 - 0.6, 6], [5 + hs / 2 - 0.6, 24], [5 - hs / 2 + 0.6, 24], [5 - hs / 2 + 0.6, 6], [0, 6]], k / 2))]);
      parts.push(tongue, peg);
      notes.push('The tongue comes up through the slot in the lid. Push the peg through the square hole to lock the box.');
      steps.push(`Glue the latch tongue in the middle of the inside of the front wall, standing on the bottom, so ${up} mm sticks up above the wall.`,
        'Close the lid over the tongue and push the peg through its hole to lock it.');
    } else {
      // recipe box: title on the front, card slit in the lid, dividers with tabs
      delete lid.artRect;
      const fr = parts.find(p => p.name === 'front');
      fr.artRect = { x0: f(2 * t + 6), y0: f(t + 6), x1: f(X - 2 * t - 6), y1: f(Z - 2 * t - 4) };
      const sw = 1.6, sl = X * 0.72, sy = (lid.h) * 0.42;
      lid.cut.push(slotRect((X - sl) / 2, sy, (X + sl) / 2, sy + sw, k, 0.6));
      const dw = L - 2 * c, dh = H - 24, tabW = clamp(dw / 4, 18, 40), tabH = 12;
      for (let i = 0; i < 3; i++) {
        const tx = 4 + i * (dw - tabW - 8) / 2;
        const pts = [[0, tabH], [tx, tabH], [tx + 3, 0], [tx + tabW - 3, 0], [tx + tabW, tabH], [dw, tabH], [dw, tabH + dh], [0, tabH + dh]];
        parts.push(part(`divider-${i + 1}`, `Divider ${i + 1} (tab for a word)`, dw, tabH + dh, [P(offsetRect(pts, k / 2))]));
      }
      notes.push('Stand a recipe card in the slit on the lid when you cook. Write or engrave a word on each divider tab (e.g. Soups, Sweets).');
      steps.push('Stand the dividers in the box between the cards.');
    }
  } else if (style === 'keepsake' || style === 'filigree' || style === 'money') {
    const r = boxGen({ style: 'slip', L, W, H, t, kerf: k, clearance: c });
    parts = r.parts; outer = r.outer; steps.push(...r.steps); notes.push(...r.notes.filter(s => !/scrap/.test(s)));
    const top = parts.find(p => p.name === 'lid-top'), a = top.artRect, aw = a.x1 - a.x0, ah = a.y1 - a.y0;
    if (style === 'keepsake') {
      const kind = LID_ART[lidArt] ? lidArt : 'star';
      const split = a.y0 + ah * 0.7;
      top.eng = LID_ART[kind]({ x0: a.x0, y0: a.y0, x1: a.x1, y1: split - 3 });
      top.artRect = { x0: a.x0, y0: f(split), x1: a.x1, y1: a.y1 };
      notes.push(`The lid shows ${JEWEL_LIDS[kind].toLowerCase()}, with your words under it.`);
    } else if (style === 'filigree') {
      const ow = top.w - 2 * t - 4, oh = top.h - 2 * t - 4;
      const ov = part('lid-lace', 'Lace overlay (glue on the lid top)', ow, oh, [rectCut(ow, oh, k, 4)]);
      const cx = ow / 2, cy = oh / 2, ex = ow * 0.3, ey = oh * 0.24;
      const pitch = clamp(Math.min(ow, oh) / 7, 10, 15), R = (pitch - 3) / 2;
      const nx = Math.floor((ow - 10) / pitch), ny = Math.floor((oh - 10) / pitch);
      const ox = (ow - (nx - 1) * pitch) / 2, oy = (oh - (ny - 1) * pitch) / 2;
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const x = ox + i * pitch, y = oy + j * pitch, q = ((x - cx) / (ex + R + 3)) ** 2 + ((y - cy) / (ey + R + 3)) ** 2;
        if (q < 1) continue;
        ov.cut.push(P(cw(offsetPts(star(8, x, y, R, R * 0.72, -Math.PI / 2 + Math.PI / 8), -k / 2))));
        if (i < nx - 1 && j < ny - 1) {
          const mx = x + pitch / 2, my = y + pitch / 2, s = pitch / 2 - R * 0.72 * 0.7 - 2;
          const q2 = ((mx - cx) / (ex + 4)) ** 2 + ((my - cy) / (ey + 4)) ** 2;
          if (s > 1 && q2 >= 1) ov.cut.push(P(cw([[mx, my - s], [mx + s, my], [mx, my + s], [mx - s, my]])));
        }
      }
      ov.score.push(P(ell(cx, cy, ex, ey, 0, 72)), P(ell(cx, cy, ex - 2, ey - 2, 0, 72)));
      ov.artRect = { x0: f(cx - ex * 0.72), y0: f(cy - ey * 0.62), x1: f(cx + ex * 0.72), y1: f(cy + ey * 0.62) };
      delete top.artRect;
      parts.push(ov);
      notes.push('The lace overlay is glued on the plain lid. For a strong look, stain or paint the lid before gluing the lace on.');
      steps.push('Glue the lace overlay centred on the lid top. Use little glue so it does not squeeze into the holes.');
    } else {
      const sl = clamp(aw * 0.7, 40, 90), sw = 4;
      const sy = a.y0 + 2;
      top.cut.push(slotRect(top.w / 2 - sl / 2, sy, top.w / 2 + sl / 2, sy + sw, k, 1.5));
      top.artRect = { x0: a.x0, y0: f(sy + sw + 5), x1: a.x1, y1: a.y1 };
      const cwd = clamp(sl * 1.5, 80, 160), chh = cwd * 0.68, tabW = sl - 10, tabH = 8;
      const cp = [[0, 0], [cwd, 0], [cwd, chh], [cwd / 2 + tabW / 2, chh], [cwd / 2 + tabW / 2, chh + tabH], [cwd / 2 - tabW / 2, chh + tabH], [cwd / 2 - tabW / 2, chh], [0, chh]];
      const card = part('card', 'Greeting card (its tab stands in the lid slot)', cwd, chh + tabH, [P(offsetRect(cp, k / 2))]);
      card.score.push(roundRectD(5, 5, cwd - 5, chh - 5, 3));
      // small heart window near the top
      const hs = Math.min(12, chh * 0.16), hx = cwd / 2, hy = 9 + hs * 0.6;
      const heart = []; for (let i = 0; i < 48; i++) { const u = 2 * Math.PI * i / 48; heart.push([hx + hs * 0.06 * 16 * Math.sin(u) ** 3, hy - hs * 0.06 * (13 * Math.cos(u) - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u))]); }
      card.cut.push(P(cw(heart)));
      card.artMore = { x0: 10, y0: f(hy + hs + 4), x1: f(cwd - 10), y1: f(chh - 10) };
      parts.push(card);
      notes.push(`The ${sw} × ${f(sl)} mm slot takes folded notes and cards. The wooden card stands in the slot as a sign.`);
      steps.push('Stand the wooden card in the lid slot so it shows the names.');
    }
  } else if (style === 'ringheart' || style === 'baby') {
    const wall = 6, Wd = clamp(L, 40, 200);
    let pts, body;
    if (style === 'ringheart') pts = flexShape('heart', Wd);
    else ({ pts, body } = bottlePts(Wd));
    const r = layered(pts, H, t, k, c, wall, '', style === 'baby' ? 'Bottle box ' : 'Heart box ');
    parts = r.parts; outer = [f(r.w), f(r.h), f(t * (r.n + 2))];
    const lid = r.lid;
    if (style === 'baby') {
      lid.artRect = { x0: f(body.x0 + 8 - r.B.x0), y0: f(body.y0 + 8 - r.B.y0), x1: f(body.x1 - 8 - r.B.x0), y1: f(body.y1 - 8 - r.B.y0) };
      // engraved measuring marks on the right of the body
      for (let i = 1; i <= 4; i++) { const y = body.y0 + (body.y1 - body.y0) * i / 5 - r.B.y0, x1 = body.x1 - 4 - r.B.x0; lid.eng.push(roundRectD(x1 - (i % 2 ? 7 : 4), y - 0.6, x1, y + 0.6, 0.3)); }
      lid.artRect.x1 = f(lid.artRect.x1 - 6);
      notes.push('Engrave the baby\'s name, birth date and weight on the lid (one line each in the Words fields).');
    } else {
      // single ring: a plug of stacked insert plates, the top two with a slot
      const ins = ccw(offsetPts(r.inner.slice().reverse(), -c)), IB = bb(ins), iw = IB.x1 - IB.x0, ih = IB.y1 - IB.y0;
      const m = Math.max(2, r.n - 3), insD = ptsToD(shift(offsetPts(ins, k / 2), -IB.x0, -IB.y0));
      const cxI = iw / 2, cyI = ih * 0.55, sl = clamp(ih * 0.4, 10, 24);
      for (let i = 1; i <= m; i++) {
        const p = part(`insert-${i}`, i > m - 2 ? `Insert layer ${i} (with ring slot)` : `Insert layer ${i}`, iw, ih, [insD]);
        if (i > m - 2) p.cut.push(slotRect(cxI - 1.7, cyI - sl / 2, cxI + 1.7, cyI + sl / 2, k, 1.2));
        parts.push(p);
      }
      const B = r.B, hb = bb(pts), ww = hb.x1 - hb.x0;
      lid.artRect = { x0: f(ww * 0.22), y0: f((hb.y1 - hb.y0) * 0.26), x1: f(ww * 0.78), y1: f((hb.y1 - hb.y0) * 0.62) };
      notes.push(`Stack the ${m} insert layers inside: the top two have the slot for the ring band.`);
      steps.push('Glue the insert layers into a stack, slotted layers on top, and drop it into the box.');
    }
    notes.push(`The box is ${r.n} wall layers of ${f(t)} mm stacked on the base (${f(r.n * t)} mm inside). Use the same wood for every layer.`);
    steps.unshift('Glue the wall layers one by one on the base, lining up the outside edges. Clamp or press under a book until dry.',
      'Sand the outside smooth so the layers look like one piece.', 'Glue the lip centred under the lid. The lip drops inside the top layer.');
  }
  else if (style === 'mirror' || style === 'hishers') {
    const r = boxGen({ style: 'hinge', L, W, H, t, kerf: k, clearance: c });
    parts = r.parts; outer = r.outer; steps.push(...r.steps); notes.push(...r.notes.filter(s => !/scrap/.test(s)));
    const X = L + 2 * t, Y = W + 2 * t, Z = H + t, lid = parts.find(p => p.name === 'lid'), ll = lid.h;
    lid.eng.push(frameBand(4, 4, lid.w - 4, ll - 4, 0.8, 2.5), frameBand(6, 6, lid.w - 6, ll - 6, 0.4, 1.5));
    if (style === 'mirror') {
      // under the lid: a spacer frame round the mirror, then a frame that holds it in; clear of the hinge ears at the back
      const v0 = t + 25, fw = L - 2 * c, fh = ll - t - c - v0;
      const sc = { small: 0.6, medium: 0.8, large: 1 }[mirrorSize] || 0.8, round = mirror !== 'rect';
      const mw = round ? Math.min(fw, fh) - 12 : (fw - 12), mh = round ? mw : (fh - 12);
      const w = Math.max(20, mw * sc), h = Math.max(20, mh * sc), cx = fw / 2, cy = fh / 2;
      const shape = (dw, dh, kk) => round ? ptsToD(offsetPts(ell(cx, cy, dw / 2, dh / 2, 0, 96), -kk / 2)) : slotRect(cx - dw / 2, cy - dh / 2, cx + dw / 2, cy + dh / 2, kk, 3);
      const sp = part('mirror-spacer', 'Mirror spacer frame (glue under the lid)', fw, fh, [rectCut(fw, fh, k, 2), shape(w + 0.6, h + 0.6, k)]);
      const fr = part('mirror-frame', 'Mirror frame (holds the mirror, glue under the spacer)', fw, fh, [rectCut(fw, fh, k, 2), shape(w - 6, h - 6, k)]);
      fr.eng.push(round ? fillA(ell(cx, cy, w / 2 + 1.5, h / 2 + 1.5, 0, 96)) + holeA(ell(cx, cy, w / 2 + 0.7, h / 2 + 0.7, 0, 96)) : frameBand(cx - w / 2 - 1.5, cy - h / 2 - 1.5, cx + w / 2 + 1.5, cy + h / 2 + 1.5, 0.8, 4));
      parts.push(sp, fr);
      notes.push(round ? `Mirror: a round craft mirror ${f(w)} mm across, up to ${f(t)} mm thick.` : `Mirror: a craft mirror ${f(w)} × ${f(h)} mm, up to ${f(t)} mm thick.`,
        'A diode laser cannot cut mirror or glass: buy the mirror at that size, or have it cut at a glass shop.');
      steps.push(`Glue the spacer frame under the lid, ${f(c + t)} mm in from the front and the sides, so it sits inside the walls when the lid is closed.`,
        'Drop the mirror into the spacer frame, then glue the mirror frame on top of the spacer to hold it in. Do not put glue on the mirror.');
      // scene: lid open, standing up at the back, mirror facing us
      const ly = t + 10, z1 = Z - 3, zTop = z1 + ll, md = round ? ptsToD(ell(cx, cy, w / 2, h / 2, 0, 96)) : roundRectD(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, 3);
      const zf = z1 + v0 + fh;
      const shine = `M${f(cx - w * 0.32)} ${f(cy + h * 0.2)}L${f(cx - w * 0.05)} ${f(cy - h * 0.38)}L${f(cx + w * 0.08)} ${f(cy - h * 0.38)}L${f(cx - w * 0.19)} ${f(cy + h * 0.2)}Z`;
      view = { kind: 'scene', floor: [[0, 0], [X, 0], [X, Y], [0, Y]], items: [
        { part: 'lid', plane: 'xz', at: [0, ly, zTop], box: [0, 0, X, ll], shade: 0.08 },
        { d: md, plane: 'xz', at: [t + c, ly + 1.2 * t, zf], fill: '#c4d0d6', stroke: '#8f9ba1', sw: 0.4 },
        { d: shine, plane: 'xz', at: [t + c, ly + 1.2 * t + 0.1, zf], fill: '#ffffff', op: 0.45 },
        { part: 'mirror-frame', plane: 'xz', at: [t + c, ly + 2 * t, zf], shade: 0 },
        { part: 'bottom', plane: 'xy', at: [0, 0, t], shade: -0.05, eng: false },
        { part: 'back', plane: 'xz', at: [t, t, t + parts.find(p => p.name === 'back').h], shade: 0.24, eng: false },
        { part: 'left', plane: 'yz', at: [t, Y, Z], shade: 0.32, eng: false },
        { part: 'front', plane: 'xz', at: [0, Y, Z], shade: 0.02 }, { part: 'right', plane: 'yz', at: [X, Y, Z], shade: 0.16 }] };
    } else {
      const iw = L - 2 * c, il = W - 2 * c, ih = Math.max(6, Math.round(H * 0.45)), sl = clamp(il * 0.55, 12, 40), sw = 3.4;
      const top = part('insert', 'Ring insert (two ring slots)', iw, il, [rectCut(iw, il, k, 2)]);
      const xs = [iw * 0.3, iw * 0.7];
      for (const x of xs) top.cut.push(slotRect(x - sw / 2, (il - sl) / 2, x + sw / 2, (il + sl) / 2, k, 1.2));
      top.eng.push(suit('heart', iw / 2, il / 2, Math.min(10, iw * 0.12)), frameBand(3, 3, iw - 3, il - 3, 0.6, 1.5));
      const spc = part('insert-spacer', `Spacer 1 (${f(ih)} mm tall, stand them on edge)`, il, ih, [rectCut(il, ih, k)]);
      parts.push(top, spc, { ...spc, name: 'insert-spacer-2', label: 'Spacer 2 (same as spacer 1)', cut: [...spc.cut], eng: [], score: [] });
      notes.push('Type a line such as Forever starts here and your date in the Words fields: they are engraved on the lid.', `Each ring slot is ${sw} mm wide: push the ring band in.`);
      steps.push('Glue the two spacers on edge on the box bottom, near the left and right walls.', 'Glue the ring insert on top of the spacers.');
    }
  } else if (style === 'bracelet') {
    const D = clamp(L, 70, 200), pts = flexShape('round', D);
    const r = flexBox({ pts, H, t, kerf: k, lid: true });
    parts = r.parts; outer = r.outer; notes.push(...r.notes); steps.push(...r.steps);
    const bot = parts.find(p => p.name === 'bottom'); delete bot.artRect;
    const lip = parts.find(p => p.name === 'lid-lip'), lid = parts.find(p => p.name === 'lid');
    const q = lip.w * 0.33; lip.msgRect = { x0: f(lip.w / 2 - q), y0: f(lip.h / 2 - q * 0.62), x1: f(lip.w / 2 + q), y1: f(lip.h / 2 + q * 0.62) };
    lid.eng.push(fillA(circA(lid.w / 2, lid.h / 2, lid.w / 2 - 4, 120)) + holeA(circA(lid.w / 2, lid.h / 2, lid.w / 2 - 4.8, 120)));
    lid.artRect = { x0: f(lid.w * 0.2), y0: f(lid.h * 0.27), x1: f(lid.w * 0.8), y1: f(lid.h * 0.73) };
    // bracelet holder: two crossed plates
    const hw = clamp(D * 0.4, 30, 70), hh = Math.max(15, H - t - 3);
    parts.push(part('holder-a', 'Holder plate A (slot at the top)', hw, hh, [slotted(hw, hh, [hw / 2], true, t, k)]),
      part('holder-b', 'Holder plate B (slot at the bottom)', hw, hh, [slotted(hw, hh, [hw / 2], false, t, k)]));
    notes.push('Type a message in the Message under the lid field. It is engraved mirrored on the lid lip, so it reads the right way once the lip is glued under the lid, engraved side down.');
    steps.push('Slide the two holder plates together, slot into slot, and glue the cross in the middle of the bottom. Bracelets go round it.',
      'Glue the lip under the lid with its engraved side facing down.');
    const R = D / 2 + t, ox = 2 * R + 16;
    view = { kind: 'scene', floor: [circA(R, R, R, 40), circA(ox + R, R, R, 40)], items: [
      { part: 'lid', plane: 'xy', at: [ox + R - lid.w / 2, R - lid.h / 2, 2 * t], shade: -0.06 },
      { d: ptsToD(circA(R, R, R - t, 96)), plane: 'xy', at: [0, 0, H + t], fill: '#2a1a0d' },
      { part: 'holder-b', plane: 'yz', at: [R + t / 2, R + hw / 2, t + hh], rect: true, shade: 0.2, eng: false },
      { part: 'holder-a', plane: 'xz', at: [R - hw / 2, R + t / 2, t + hh], rect: true, shade: 0.05, eng: false },
      { cyl: [R, R, R, 0, H + t], hinge: true },
      { d: ptsToD(circA(R, R, R, 96)) + ptsToD(circA(R, R, R - t, 96).reverse()), plane: 'xy', at: [0, 0, H + t], fill: '#d2a673', stroke: '#6b4423', sw: 0.4 }] };
  } else if (style === 'organizer') {
    const r = boxGen({ style: 'grid', L, W, H, t, kerf: k, clearance: c, grid: L >= 150 ? '2x3' : '2x2' });
    parts = r.parts; outer = r.outer; steps.push(...r.steps); notes.push(...r.notes.filter(s => !/scrap/.test(s))); view = r.view;
    const lid = parts.find(p => p.name === 'lid'), R = Math.min(lid.w, lid.h) / 2 - 9, cx = lid.w / 2, cy = lid.h / 2;
    lid.eng = [frameBand(5, 5, lid.w - 5, lid.h - 5, 0.9, 2.5), ...wreath(cx, cy, R)];
    const a = (R - 9) * 0.7;
    lid.artRect = { x0: f(cx - a), y0: f(cy - a), x1: f(cx + a), y1: f(cy + a) };
    notes.push('Type one letter (the initial) in the first Words line and the name in the second. The initial is engraved big inside the wreath.');
  }
  for (const p of parts) delete p.artBox;
  notes.push('Cut one joint on a scrap first to check the fit.');
  return { parts, outer: outer.map(f), notes, steps, view };
}
// grow a polygon by h (positive outward) with mitred corners, for straight-edged pieces
function offsetRect(pts, h) {
  const p = ccw(pts), n = p.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n], b = p[i], q = p[(i + 1) % n];
    const e1 = [b[0] - a[0], b[1] - a[1]], e2 = [q[0] - b[0], q[1] - b[1]];
    const l1 = Math.hypot(...e1) || 1, l2 = Math.hypot(...e2) || 1;
    // outward normal for a counter-clockwise (positive area) ring in y-down coords
    const n1 = [e1[1] / l1, -e1[0] / l1], n2 = [e2[1] / l2, -e2[0] / l2];
    const s = area(p) > 0 ? -1 : 1;
    let m = [n1[0] + n2[0], n1[1] + n2[1]]; const lm = Math.hypot(...m) || 1; m = [m[0] / lm, m[1] / lm];
    const cs = Math.max(0.3, m[0] * n1[0] + m[1] * n1[1]);
    out.push([b[0] + s * h * m[0] / cs, b[1] + s * h * m[1] / cs]);
  }
  return out;
}
