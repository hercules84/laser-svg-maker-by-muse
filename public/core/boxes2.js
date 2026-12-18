// Box generator: many box styles for 3 mm plywood or MDF, all our own drawings.
// Every part: { name, label, w, h, cut: [closed paths, kerf-compensated, part-local mm], eng: [], score: [] }.
// One part per box carries artRect, the face where words and pictures are engraved.
import { circleD, roundRectD } from './geom.js';
import { fingerPanel, fingerBox } from './templates.js';
import { BOX3_STYLES, box3Gen } from './boxes3.js';
export { BOX_SIZES, BOX_GRIDS, BOX_POCKETS } from './boxes3.js';

const f = v => +v.toFixed(3);
const poly = pts => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const BOX_STYLES = {
  open: 'Open tray', slip: 'Box with slip-on lid', slide: 'Slide-top lid', hinge: 'Hinged lid (pin)',
  drawer: 'Drawer box (pull-out, matchbox style)', duo: 'Two-drawer box', book: 'Book box (opens like a book)',
  tri: 'Triangle box', penta: 'Pentagon box', hex: 'Hexagon box', oct: 'Octagon box', ...BOX3_STYLES,
};
export const BOX_FRONTS = {
  plain: 'Plain', tree: 'Christmas tree', sweater: 'Sweater', mitten: 'Mitten', boot: 'Santa boot',
  gift: 'Gift with bow', house: 'Little house', heart: 'Heart',
};
const SIDES = { tri: 3, penta: 5, hex: 6, oct: 8 };

// ---------------- small geometry helpers ----------------
function area(pts) { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
function clean(pts) {
  const out = [];
  for (const p of pts) { const q = out[out.length - 1]; if (!q || Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-6) out.push(p); }
  while (out.length > 2 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < 1e-6) out.pop();
  return out;
}
// Offset a simple polygon outward by h (negative = inward), mitred corners.
function offsetPoly(pts, h) {
  pts = clean(pts);
  if (!h) return pts;
  const n = pts.length, s = Math.sign(area(pts)) || 1;
  const lines = pts.map((p, i) => {
    const q = pts[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1;
    const nx = s * dy / L, ny = -s * dx / L;
    return { p: [p[0] + nx * h, p[1] + ny * h], d: [dx / L, dy / L], n: [nx, ny] };
  });
  return pts.map((v, i) => {
    const A = lines[(i - 1 + n) % n], B = lines[i];
    const den = A.d[0] * B.d[1] - A.d[1] * B.d[0];
    if (Math.abs(den) < 1e-6) return [v[0] + B.n[0] * h, v[1] + B.n[1] * h];
    const tt = ((B.p[0] - A.p[0]) * B.d[1] - (B.p[1] - A.p[1]) * B.d[0]) / den;
    const x = A.p[0] + A.d[0] * tt, y = A.p[1] + A.d[1] * tt;
    // keep very sharp tips from spiking
    const m = Math.hypot(x - v[0], y - v[1]);
    if (m > 4 * Math.abs(h) + 1e-9) { const k = 4 * Math.abs(h) / m; return [v[0] + (x - v[0]) * k, v[1] + (y - v[1]) * k]; }
    return [x, y];
  });
}
// Polygon with each corner rounded by a small quadratic curve.
function roundPoly(pts, rad) {
  pts = clean(pts);
  const n = pts.length; let d = '';
  for (let i = 0; i < n; i++) {
    const a = pts[(i - 1 + n) % n], b = pts[i], c = pts[(i + 1) % n];
    const la = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, lc = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1;
    const ra = Math.min(rad, la / 3), rc = Math.min(rad, lc / 3);
    const p = [b[0] + (a[0] - b[0]) * ra / la, b[1] + (a[1] - b[1]) * ra / la], q = [b[0] + (c[0] - b[0]) * rc / lc, b[1] + (c[1] - b[1]) * rc / lc];
    d += (i ? 'L' : 'M') + `${f(p[0])} ${f(p[1])}Q${f(b[0])} ${f(b[1])} ${f(q[0])} ${f(q[1])}`;
  }
  return d + 'Z';
}
const rectCut = (w, h, k, r = 0) => roundRectD(-k / 2, -k / 2, w + k / 2, h + k / 2, r);
const holeD = (cx, cy, r, k) => circleD(cx, cy, Math.max(0.3, r - k / 2));
// A rectangular hole (slot): nominal size, made smaller by the kerf so it ends up true.
const slotRect = (x0, y0, x1, y1, k) => roundRectD(x0 + k / 2, y0 + k / 2, x1 - k / 2, y1 - k / 2, 0);
const part = (name, label, w, h, cut, extra = {}) => ({ name, label, w: f(w), h: f(h), cut, eng: [], score: [], ...extra });

// Finger-jointed open tray of outer size X x Y x Z.
function tray(prefix, lab, X, Y, Z, t, k) {
  const b = fingerBox({ X, Y, Z, t, kerf: k, bottom: true, top: false });
  return [
    part(prefix + 'front', lab + 'front', X, Z, [b.front.d]),
    part(prefix + 'back', lab + 'back', X, Z, [b.back.d]),
    part(prefix + 'left', lab + 'left side', Y, Z, [b.left.d]),
    part(prefix + 'right', lab + 'right side', Y, Z, [b.right.d]),
    part(prefix + 'bottom', lab + 'bottom', X, Y, [b.bottom.d]),
  ];
}
// Tray where the front and/or back wall is a plain lower panel standing on the bottom, between the sides.
// fh / bh: height of that inset wall (above the bottom plate), or null for a normal finger-jointed wall.
function insetTray(X, Y, Z, t, k, fh, bh) {
  const fe = fh == null ? 'B' : 'flat', be = bh == null ? 'B' : 'flat';
  const side = fingerPanel(Y, Z, ['flat', be, 'A', fe], t, k); // x = 0 is the front, x = Y the back
  const parts = [];
  parts.push(fh == null ? part('front', 'Front', X, Z, [fingerPanel(X, Z, ['flat', 'A', 'A', 'A'], t, k)])
    : part('front', 'Front (low wall)', X - 2 * t, fh, [rectCut(X - 2 * t, fh, k)]));
  parts.push(bh == null ? part('back', 'Back', X, Z, [fingerPanel(X, Z, ['flat', 'A', 'A', 'A'], t, k)])
    : part('back', 'Back (low wall)', X - 2 * t, bh, [rectCut(X - 2 * t, bh, k)]));
  parts.push(part('left', 'Left side', Y, Z, [side]), part('right', 'Right side', Y, Z, [side]));
  parts.push(part('bottom', 'Bottom', X, Y, [fingerPanel(X, Y, [be === 'B' ? 'B' : 'flat', 'B', fe === 'B' ? 'B' : 'flat', 'B'], t, k)]));
  return parts;
}
const inset = (w, h, m) => ({ x0: f(m), y0: f(m), x1: f(w - m), y1: f(h - m) });

// ---------------- decorative drawer fronts (our own outlines, in a 0..1 box) ----------------
function arcPts(cx, cy, rx, ry, a0, a1, n = 18) {
  const out = [];
  for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; out.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); }
  return out;
}
const FRONT_SHAPES = {
  tree: { asp: 0.8, safe: [0.3, 0.45, 0.7, 0.82], pts: () => [[0.5, 0], [0.7, 0.3], [0.6, 0.3], [0.82, 0.58], [0.7, 0.58], [1, 0.88], [0.6, 0.88], [0.6, 1], [0.4, 1], [0.4, 0.88], [0, 0.88], [0.3, 0.58], [0.18, 0.58], [0.4, 0.3], [0.3, 0.3]] },
  sweater: { asp: 1.25, safe: [0.27, 0.25, 0.73, 0.9], pts: () => [[0.25, 0.02], ...arcPts(0.5, 0, 0.12, 0.1, 180, 0, 12).slice(0), [0.75, 0.02], [1, 0.45], [0.9, 0.56], [0.8, 0.34], [0.8, 1], [0.2, 1], [0.2, 0.34], [0.1, 0.56], [0, 0.45]] },
  mitten: { asp: 0.72, safe: [0.36, 0.22, 0.8, 0.7], pts: () => [[0.12, 1], [0.12, 0.78], [0.26, 0.78], [0.26, 0.67], ...arcPts(0.2, 0.53, 0.14, 0.14, 60, 300, 20), [0.29, 0.38], ...arcPts(0.58, 0.36, 0.3, 0.36, 180, 360, 24), [0.88, 0.76], [0.9, 0.78], [0.9, 1]] },
  boot: { asp: 1, safe: [0.16, 0.3, 0.55, 0.88], pts: () => [[0.06, 0], [0.64, 0], [0.64, 0.22], [0.58, 0.24], [0.58, 0.52], [0.78, 0.58], ...arcPts(0.86, 0.8, 0.14, 0.2, 270, 450, 16), [0.18, 1], [0.12, 0.97], [0.12, 0.24], [0.06, 0.22]] },
  gift: { asp: 0.95, safe: [0.12, 0.45, 0.88, 0.92], pts: () => [[0, 0.22], ...arcPts(0.36, 0.12, 0.14, 0.1, 120, 420, 20), [0.5, 0.16], ...arcPts(0.64, 0.12, 0.14, 0.1, 120, 420, 20), [1, 0.22], [1, 0.36], [0.95, 0.36], [0.95, 1], [0.05, 1], [0.05, 0.36], [0, 0.36]] },
  house: { asp: 0.9, safe: [0.2, 0.48, 0.8, 0.9], pts: () => [[0.5, 0], [0.7, 0.168], [0.7, 0.05], [0.8, 0.05], [0.8, 0.252], [1, 0.42], [0.9, 0.42], [0.9, 1], [0.1, 1], [0.1, 0.42], [0, 0.42]] },
  heart: { asp: 1.1, safe: [0.25, 0.18, 0.75, 0.6], pts: () => {
    const raw = [];
    for (let i = 0; i < 120; i++) { const a = i / 120 * 2 * Math.PI; raw.push([16 * Math.sin(a) ** 3, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))]); }
    const xs = raw.map(p => p[0]), ys = raw.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    return raw.map(([x, y]) => [(x - x0) / (x1 - x0), (y - y0) / (y1 - y0)]);
  } },
};
// The shaped plate fits inside bw x bh, keeping its own proportions.
function shapedFront(kind, bw, bh, k) {
  const s = FRONT_SHAPES[kind];
  let w = Math.min(bw, bh * s.asp); w = Math.min(w, 290, 290 * s.asp); const h = w / s.asp;
  const pts = s.pts().map(([x, y]) => [x * w, y * h]);
  const d = roundPoly(offsetPoly(pts, k / 2), 2);
  const [a, b, c, e] = s.safe;
  return { w, h, d, art: { x0: f(a * w), y0: f(b * h), x1: f(c * w), y1: f(e * h) } };
}

// A drawer (finger-jointed tray) plus its front plate. plate: { w, h, ox, oy } = plate size and where the
// drawer front's top left corner sits on it. With hole, a finger hole goes through plate and drawer front.
function drawerSet(tag, lab, Xd, Yd, Zd, t, k, plate, hole = true) {
  const parts = tray(tag, lab, Xd, Yd, Zd, t, k);
  const r = clamp(Math.min(9, (Zd - t) / 2 - 3), 4, 9), hy = (Zd - t) / 2;
  const fr = parts.find(p => p.name === tag + 'front');
  // words go above the finger hole; on a low front there is no room, so the hole moves to the right and the words sit beside it
  const side = plate.oy + hy - r - 3 < 16;
  const hx = side ? Xd - 22 : Xd / 2;
  if (hole) fr.cut.push(holeD(hx, hy, r, k));
  const pc = [rectCut(plate.w, plate.h, k, 2)];
  if (hole) pc.push(holeD(plate.ox + hx, plate.oy + hy, r, k));
  const pl = part(tag + 'face', lab + 'front plate (glue on the drawer front)', plate.w, plate.h, pc);
  pl.artBox = !hole ? inset(plate.w, plate.h, 6)
    : side ? { x0: 6, y0: 4, x1: f(plate.ox + hx - r - 4), y1: f(plate.h - 4) }
    : { x0: 6, y0: 5, x1: f(plate.w - 6), y1: f(plate.oy + hy - r - 3) };
  parts.push(pl);
  return parts;
}

// ---------------- the generator ----------------
export function boxGen({ style = 'slip', L = 120, W = 80, H = 60, t = 3, kerf = 0.1, clearance = 0.3, front = 'plain', sides = 6, D = 120, ...more } = {}) {
  if (BOX3_STYLES[style]) return box3Gen({ style, L, W, H, t, kerf, clearance, ...more });
  const k = clamp(+kerf || 0, 0, 0.5), c = clamp(+clearance || 0, 0, 2);
  t = clamp(+t || 3, 1, 12);
  L = clamp(+L || 120, 30, 280); W = clamp(+W || 80, 30, 280); H = clamp(+H || 60, 15, 280);
  if (!BOX_STYLES[style]) style = 'slip';
  const notes = [], steps = [];
  let parts = [], outer = [];
  const X = L + 2 * t, Y = W + 2 * t, Z = H + t;

  if (style === 'open') {
    parts = tray('', '', X, Y, Z, t, k);
    parts[0].artRect = inset(X, Z, 2 * t + 4);
    outer = [X, Y, Z];
    steps.push('Glue the four walls into the finger joints of the bottom.', 'Press the corners square and let the glue dry.');
  } else if (style === 'slip') {
    parts = tray('', 'Box ', X, Y, Z, t, k);
    const LH = clamp(Math.round(H * 0.25), 12, 25);
    const X2 = X + 2 * c + 2 * t, Y2 = Y + 2 * c + 2 * t, Z2 = LH + t;
    const lid = tray('lid-', 'Lid ', X2, Y2, Z2, t, k);
    const top = lid.find(p => p.name === 'lid-bottom'); top.label = 'Lid top (engraved side out)'; top.name = 'lid-top';
    top.artRect = inset(X2, Y2, 2 * t + 6);
    parts.push(...lid);
    outer = [X2, Y2, Z + t];
    notes.push(`The lid slips over the box with ${c} mm room on each side.`);
    steps.push('Glue the box walls into its bottom.', 'Glue the lid walls into the lid top the same way. The lid is a shallow upside down tray.', 'When the glue is dry, slide the lid down over the box.');
  } else if (style === 'slide') {
    const fh = Z - 2 * t;
    parts = insetTray(X, Y, Z, t, k, fh, null);
    const rl = Y - t, rh = 6;
    parts.push(part('rail-left', 'Rail (glue inside the left side)', rl, rh, [rectCut(rl, rh, k)]), part('rail-right', 'Rail (glue inside the right side)', rl, rh, [rectCut(rl, rh, k)]));
    const lw = X - 2 * t - 2 * c, ll = Y - t - c;
    const lid = part('lid', 'Sliding lid', lw, ll, [rectCut(lw, ll, k, 1.5), roundRectD(lw / 2 - 14 + k / 2, ll - 20 + k / 2, lw / 2 + 14 - k / 2, ll - 10 - k / 2, 5 - k / 2)]);
    lid.artRect = { x0: 8, y0: 8, x1: f(lw - 8), y1: f(Math.max(20, ll - 26)) };
    parts.push(lid);
    outer = [X, Y, Z];
    notes.push('The front wall is lower, so the lid slides in over it from the front.');
    steps.push('Glue the back and the two sides into the bottom.', 'Glue the low front wall onto the bottom, between the sides, flush with the front.',
      `Glue a rail along the inside of each side, with its top edge ${f(t)} mm below the top of the side.`, 'When the glue is dry, slide the lid in from the front so it rests on the rails.');
  } else if (style === 'hinge') {
    const bh = Math.max(8, Z - t - 20);
    parts = insetTray(X, Y, Z, t, k, null, bh);
    const p = t + 8, py = 7, pr = 1.6; // pin: p from the outer back face, py below the top
    for (const s of parts.filter(q => q.name === 'left' || q.name === 'right')) s.cut.push(holeD(Y - p, py, pr, k));
    const lw = X, ll = Y + 4;
    const lid = part('lid', 'Lid (engraved side up)', lw, ll, [rectCut(lw, ll, k, 3)]);
    lid.artRect = { x0: 2 * t + 6, y0: 2 * t + 22, x1: f(lw - 2 * t - 6), y1: f(ll - 10) };
    parts.push(lid);
    const ew = 18, eh = 14;
    for (const sd of ['left', 'right']) parts.push(part('ear-' + sd, `Hinge ear ${sd} (glue under the lid)`, ew, eh, [roundRectD(-k / 2, -k / 2, ew + k / 2, eh + k / 2, 6), holeD(p - t - 1, py, pr, k)]));
    outer = [X, Y + 4, Z];
    if (H < 30) notes.push('This box is quite low for a hinged lid. A height of 40 mm or more opens more easily.');
    notes.push('The pins are two pieces of 3 mm dowel or a cut toothpick. The back wall is lower so the lid can open; it opens to about 90 degrees.');
    steps.push('Glue the front and the two sides into the bottom.', 'Glue the low back wall onto the bottom, between the sides, flush with the back.',
      `Glue the two ears under the lid at the back corners: each ear stands against the inside of a side, ${f(t + 1)} mm from the back edge of the lid.`,
      'Before the glue sets, put the lid on and push a pin through each side into its ear so the holes line up.', 'When dry, trim the pins flush. Open and close the lid a few times.');
  } else if (style === 'drawer' || style === 'duo') {
    const duo = style === 'duo';
    const Hd = duo ? Math.max(15, H / 2) : H;
    const Xd = X, Yd = Y, Zd = Hd + t;
    const inH = duo ? 2 * (Zd + 2 * c) + t : Zd + 2 * c;
    const Xs = Xd + 2 * c + 2 * t, Zs = inH + 2 * t, Ys = Yd + c + t;
    const sl = fingerBox({ X: Xs, Y: Zs, Z: Ys, t, kerf: k, bottom: true, top: false });
    parts.push(part('sleeve-top', 'Box top', Xs, Ys, [sl.front.d]), part('sleeve-bottom', 'Box bottom', Xs, Ys, [sl.back.d]),
      part('sleeve-left', 'Box left side', Zs, Ys, [sl.left.d]), part('sleeve-right', 'Box right side', Zs, Ys, [sl.right.d]),
      part('sleeve-back', 'Box back', Xs, Zs, [sl.bottom.d]));
    if (!duo) {
      const deco = FRONT_SHAPES[front] ? front : null;
      parts.push(...drawerSet('drawer-', 'Drawer ', Xd, Yd, Zd, t, k, { w: Xs, h: Zs, ox: t + c, oy: t + 2 * c }, !deco));
      const face = parts.find(p => p.name === 'drawer-face');
      if (deco) {
        const s = shapedFront(deco, Xs * 1.25, Zs * 1.25, k);
        parts.splice(parts.indexOf(face), 1);
        const sp = part('drawer-face', `${BOX_FRONTS[deco]} front (glue on the drawer front)`, s.w, s.h, [s.d]);
        sp.artRect = s.art; parts.push(sp);
        parts.push(part('knob-1', 'Knob, big disc', 18, 18, [holeD(9, 9, 9 + k, k)]), part('knob-2', 'Knob, small disc', 12, 12, [holeD(6, 6, 6 + k, k)]));
        notes.push('The shaped front is glued on the drawer and also stops it at the right depth.');
      } else { face.artRect = face.artBox; }
      outer = [Xs, Ys + t, Zs];
      steps.push('Glue the box back, top, bottom and sides together at the finger joints. The front stays open.',
        'Glue the drawer walls into the drawer bottom.',
        deco ? 'Glue the shaped front on the drawer front, centred, with its bottom level with the bottom of the drawer box. Glue the small disc on the big disc, then on the front as a knob.'
          : 'Glue the front plate on the drawer front so its finger hole lines up with the hole in the drawer front.',
        'When dry, slide the drawer into the box.');
    } else {
      // shelf with tabs through slots in the sides
      const Wi = Xs - 2 * t, Di = Ys - t, tl = clamp(Di / 5, 8, 20), y1 = Di * 0.25 - tl / 2, y2 = Di * 0.75 - tl / 2;
      const sh = [[t, 0], [t + Wi, 0], [t + Wi, y1], [Wi + 2 * t, y1], [Wi + 2 * t, y1 + tl], [t + Wi, y1 + tl], [t + Wi, y2], [Wi + 2 * t, y2], [Wi + 2 * t, y2 + tl], [t + Wi, y2 + tl],
        [t + Wi, Di], [t, Di], [t, y2 + tl], [0, y2 + tl], [0, y2], [t, y2], [t, y1 + tl], [0, y1 + tl], [0, y1], [t, y1]];
      parts.push(part('shelf', 'Middle shelf', Wi + 2 * t, Di, [poly(offsetPoly(sh, k / 2))]));
      const xc = Zs / 2, sw = t + 0.1;
      for (const s of parts.filter(q => q.name === 'sleeve-left' || q.name === 'sleeve-right'))
        for (const y of [y1, y2]) s.cut.push(slotRect(xc - sw / 2, y - 0.1, xc + sw / 2, y + tl + 0.1, k));
      const up = drawerSet('top-drawer-', 'Top drawer ', Xd, Yd, Zd, t, k, { w: Xs, h: Zs / 2 - 0.5, ox: t + c, oy: t + 2 * c });
      const lowOy = (Zs - t - Zd) - (Zs / 2 + 0.5);
      const lo = drawerSet('low-drawer-', 'Bottom drawer ', Xd, Yd, Zd, t, k, { w: Xs, h: Zs / 2 - 0.5, ox: t + c, oy: lowOy });
      parts.push(...up, ...lo);
      const face = up.find(p => p.name === 'top-drawer-face'); face.artRect = face.artBox;
      outer = [Xs, Ys + t, Zs];
      notes.push('Each drawer is ' + f(Hd) + ' mm deep inside.');
      steps.push('Push the shelf tabs into the slots of both sides, then glue the box back, top, bottom and sides together at the finger joints.',
        'Glue each drawer\'s walls into its bottom.', 'Glue the top front plate on the top drawer and the bottom front plate on the bottom drawer, lining up the finger holes.',
        'When dry, slide each drawer into its place.');
    }
    notes.push(`Each drawer has ${c} mm room on each side so it slides freely.`);
  } else if (style === 'book') {
    parts = tray('', 'Book box ', X, Y, Z, t, k);
    const ov = 3;
    // page lines (score) on the front, back and opening side
    const pages = (w, h) => { const s = []; for (let y = 2.5; y < h - t - 1.5; y += 1.5) s.push(`M${f(t + 1.5)} ${f(y)}L${f(w - t - 1.5)} ${f(y)}`); return s; };
    for (const n of ['front', 'back', 'right']) { const p = parts.find(q => q.name === n); p.score = pages(p.w, p.h); }
    const CW = X + t + ov, CD = Y + 2 * ov;
    const back = part('back-cover', 'Back cover (glue under the box)', CW, CD, [rectCut(CW, CD, k, 2)]);
    const SH = Z + 2 * t;
    const spine = part('spine', 'Spine (glue on the left side)', CD, SH, [rectCut(CD, SH, k, 1.5)]);
    spine.score = [12, 14, CD - 14, CD - 12].map(x => `M${f(x)} 2L${f(x)} ${f(SH - 2)}`);
    const lid = part('lid', 'Front cover (lid, engraved side up)', CW, CD, [rectCut(CW, CD, k, 2)]);
    lid.score = [roundRectD(5, 5, CW - 5, CD - 5, 2)];
    lid.artRect = inset(CW, CD, 10);
    const lw = X - 2 * t - 2 * c, lh = Y - 2 * t - 2 * c;
    parts.push(back, spine, lid, part('lid-lip', 'Lid lip (glue under the front cover)', lw, lh, [rectCut(lw, lh, k, 1)]));
    outer = [CW, CD, SH];
    notes.push('The blue lines are scored lightly, not cut. They look like the edges of the pages.');
    steps.push('Glue the walls into the box bottom.', 'Glue the back cover under the box, flush with the left side and sticking out ' + ov + ' mm on the other three sides.',
      'Glue the spine on the left side so it covers the edge of the back cover.',
      `Glue the lip under the front cover, ${f(2 * t + c)} mm in from the spine edge and ${f(ov + t + c)} mm in from the front and back edges, so it drops inside the box.`,
      'Put the front cover on like a lid. It lifts off from the open side.');
  } else {
    const n = SIDES[style] || clamp(Math.round(sides), 3, 12);
    const Dd = clamp(+D || 120, 40, 260), R = Dd / 2, a = R * Math.cos(Math.PI / n), s = 2 * R * Math.sin(Math.PI / n);
    const th0 = Math.PI / 2 - Math.PI / n;
    const ngon = (ap, cx = 0, cy = 0) => { const rr = ap / Math.cos(Math.PI / n); return Array.from({ length: n }, (_, i) => [cx + rr * Math.cos(th0 + 2 * Math.PI * i / n), cy + rr * Math.sin(th0 + 2 * Math.PI * i / n)]); };
    const placeAt0 = (pts) => { const x0 = Math.min(...pts.map(p => p[0])), y0 = Math.min(...pts.map(p => p[1])); return { dx: -x0, dy: -y0, w: Math.max(...pts.map(p => p[0])) - x0, h: Math.max(...pts.map(p => p[1])) - y0 }; };
    const tl = clamp(s / 5, 6, 18), tabs = [s / 2 - s / 4, s / 2 + s / 4];
    // base with slots
    const bp = ngon(a + t + 5 + k / 2), B = placeAt0(bp);
    const mv = pts => pts.map(([x, y]) => [x + B.dx, y + B.dy]);
    const base = [roundPoly(mv(bp), 4)];
    for (let j = 0; j < n; j++) {
      const phi = th0 + Math.PI / n + 2 * Math.PI * j / n, nx = Math.cos(phi), ny = Math.sin(phi), ex = -ny, ey = nx;
      const mc = a + t / 2;
      for (const tc of tabs) {
        const u = tc - s / 2, hl = (tl + 0.2) / 2 - k / 2, hw = (t + 0.1) / 2 - k / 2;
        const cx = nx * mc + ex * u, cy = ny * mc + ey * u;
        base.push(poly(mv([[cx - ex * hl - nx * hw, cy - ey * hl - ny * hw], [cx + ex * hl - nx * hw, cy + ey * hl - ny * hw], [cx + ex * hl + nx * hw, cy + ey * hl + ny * hw], [cx - ex * hl + nx * hw, cy - ey * hl + ny * hw]])));
      }
    }
    parts.push(part('base', 'Base', B.w, B.h, base));
    // walls with two tabs each
    const wl = [[0, 0], [s, 0], [s, H]];
    for (const tc of [...tabs].reverse()) wl.push([tc + tl / 2, H], [tc + tl / 2, H + t], [tc - tl / 2, H + t], [tc - tl / 2, H]);
    wl.push([0, H]);
    const wd = poly(offsetPoly(wl, k / 2));
    for (let j = 0; j < n; j++) parts.push(part(`wall-${j + 1}`, `Wall ${j + 1}`, s, H + t, [wd]));
    // lid + lip
    const lp = ngon(a + t + 3 + k / 2), LB = placeAt0(lp);
    const lid = part('lid', 'Lid (engraved side up)', LB.w, LB.h, [roundPoly(lp.map(([x, y]) => [x + LB.dx, y + LB.dy]), 4)]);
    const hw = a * 0.65; lid.artRect = { x0: f(LB.dx - hw), y0: f(LB.dy - hw * 0.8), x1: f(LB.dx + hw), y1: f(LB.dy + hw * 0.8) };
    const ip = ngon(Math.max(5, a - c) + k / 2), IB = placeAt0(ip);
    parts.push(lid, part('lid-lip', 'Lid lip (glue under the lid)', IB.w, IB.h, [roundPoly(ip.map(([x, y]) => [x + IB.dx, y + IB.dy]), 1)]));
    outer = [B.w, B.h, H + 2 * t];
    notes.push('The walls meet at the corners and are glued there. Test one wall in its slots on a scrap first.');
    steps.push('Push the tabs of each wall into the slots of the base, inner face towards the middle.', 'Glue the corners where the walls meet and press them together until dry.',
      'Glue the lip centred under the lid, with its corners matching the lid corners.', 'Put the lid on. The lip drops inside the walls.');
  }
  if (Math.abs(t - 3) > 0.01) notes.push(`The joints are made for ${f(t)} mm material.`);
  notes.push('Cut one joint on a scrap first to check the fit.');
  for (const p of parts) delete p.artBox;
  return { parts, outer: outer.map(f), notes, steps };
}
