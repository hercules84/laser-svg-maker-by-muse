// More box styles for 3 mm plywood or MDF: grid box, chest of drawers, tea box, wine box, card box,
// farmhouse crate, watch box and wall organiser. All our own drawings and code.
// Same part format as boxes2.js: { name, label, w, h, cut: [kerf-compensated closed paths], eng, score, artRect? }.
// Sizes L, W, H are inside sizes. Each style also returns `view`: a small 3-D scene for the finished look.
import { circleD, roundRectD } from './geom.js';
import { fingerCount, fingerPanel, fingerBox } from './templates.js';
import { frameBand, leafFrame, grapesArt, suit, fill, circ, flower } from './boxart.js';

const f = v => +v.toFixed(3);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const poly = pts => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
const part = (name, label, w, h, cut, extra = {}) => ({ name, label, w: f(w), h: f(h), cut, eng: [], score: [], ...extra });
const rectCut = (w, h, k, r = 0) => roundRectD(-k / 2, -k / 2, w + k / 2, h + k / 2, r);
const holeD = (cx, cy, r, k) => circleD(cx, cy, Math.max(0.3, r - k / 2));
const slotRect = (x0, y0, x1, y1, k, r = 0) => roundRectD(x0 + k / 2, y0 + k / 2, x1 - k / 2, y1 - k / 2, Math.max(0, r - k / 2));
const inset = (w, h, m) => ({ x0: f(m), y0: f(m), x1: f(w - m), y1: f(h - m) });

export const BOX3_STYLES = {
  grid: 'Box with a grid of dividers (lift-off lid)',
  chest: 'Chest of drawers (3 to 6 drawers)',
  tea: 'Tea box (compartments, window lid)',
  wine: 'Wine bottle box (sliding front, grapes)',
  cards: 'Playing card box (one or two decks)',
  crate: 'Farmhouse crate (hand holes, label)',
  watch: 'Watch box (pillow slots, window lid)',
  wallorg: 'Wall organiser (pockets, keyhole slots)',
};
// Starting inside sizes (L, W, H) for each style.
export const BOX_SIZES = {
  grid: [150, 150, 50], chest: [140, 110, 150], tea: [180, 120, 70], wine: [95, 95, 330], cards: [66, 92, 20],
  crate: [240, 160, 120], watch: [220, 100, 60], wallorg: [180, 70, 60],
};
export const BOX_GRIDS = { '2x2': '2 × 2', '2x3': '2 × 3', '3x3': '3 × 3', '3x4': '3 × 4', '4x4': '4 × 4' };
export const BOX_POCKETS = { '2x2': '2 rows × 2 pockets', '2x3': '2 rows × 3 pockets', '3x2': '3 rows × 2 pockets', '3x3': '3 rows × 3 pockets', '4x2': '4 rows × 2 pockets', '4x3': '4 rows × 3 pockets' };

// ---------------- geometry ----------------
function area(pts) { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
function clean(pts) {
  const out = [];
  for (const p of pts) { const q = out[out.length - 1]; if (!q || Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-6) out.push(p); }
  while (out.length > 2 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < 1e-6) out.pop();
  // drop points in the middle of a straight run
  return out.filter((p, i) => { const a = out[(i - 1 + out.length) % out.length], b = out[(i + 1) % out.length]; return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) > 1e-7; });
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
    return [A.p[0] + A.d[0] * tt, A.p[1] + A.d[1] * tt];
  });
}
const outline = (pts, k) => poly(offsetPoly(pts, k / 2));
// Panel outline with finger joints, like fingerPanel, but an edge may also be { tabs: [[centre, length], ...] }:
// set back by t except at the tabs, which go through slots in another board.
// edges: [top, right, bottom, left]; positions run left->right, top->bottom, right->left, bottom->top.
function edgeSegs(e, L, t) {
  if (e === 'A' || e === 'B') { const n = fingerCount(L, t); return Array.from({ length: n }, (_, i) => [L * i / n, L * (i + 1) / n, ((i % 2 === 0) === (e === 'A')) ? 0 : t]); }
  if (e && e.tabs) {
    const out = []; let p = 0;
    for (const [c, len] of [...e.tabs].sort((a, b) => a[0] - b[0])) { const a = c - len / 2, b = c + len / 2; if (a > p) out.push([p, a, t]); out.push([a, b, 0]); p = b; }
    if (p < L) out.push([p, L, t]);
    return out;
  }
  return [[0, L, 0]];
}
function panelPts(W, H, edges, t) {
  const lens = [W, H, W, H], segs = edges.map((e, k) => edgeSegs(e, lens[k], t));
  const d0 = k => segs[k][0][2], d1 = k => segs[k][segs[k].length - 1][2];
  const map = [(p, d) => [p, d], (p, d) => [W - d, p], (p, d) => [W - p, H - d], (p, d) => [d, H - p]];
  const corner = [() => [d1(3), d0(0)], () => [W - d0(1), d1(0)], () => [W - d1(1), H - d0(2)], () => [d0(3), H - d1(2)]];
  const pts = [];
  for (let k = 0; k < 4; k++) {
    pts.push(corner[k]());
    const s = segs[k];
    for (let i = 1; i < s.length; i++) { pts.push(map[k](s[i][0], s[i - 1][2])); pts.push(map[k](s[i][0], s[i][2])); }
  }
  return clean(pts);
}
// Open finger-jointed tray, outside X x Y x Z: front, back, left, right, bottom.
function tray(pre, lab, X, Y, Z, t, k) {
  const b = fingerBox({ X, Y, Z, t, kerf: k, bottom: true, top: false }), L = w => lab ? lab + w : w[0].toUpperCase() + w.slice(1);
  return [part(pre + 'front', L('front'), X, Z, [b.front.d]), part(pre + 'back', L('back'), X, Z, [b.back.d]),
    part(pre + 'left', L('left side'), Y, Z, [b.left.d]), part(pre + 'right', L('right side'), Y, Z, [b.right.d]),
    part(pre + 'bottom', L('bottom'), X, Y, [b.bottom.d])];
}
// A lift-off lid with a lip under it. win: border width for a window lid (the plastic sits between lid and lip).
function liftLid(X, Y, t, k, c, win = 0) {
  const lw = X - 2 * t - 2 * c, lh = Y - 2 * t - 2 * c;
  const lid = part('lid', win ? 'Lid frame (engraved side up)' : 'Lid (engraved side up)', X, Y, [rectCut(X, Y, k, 2.5)]);
  const lip = part('lid-lip', win ? 'Lid lip frame (glue under the lid and the window)' : 'Lid lip (glue under the lid)', lw, lh, [rectCut(lw, lh, k, 1)]);
  if (win) {
    lid.cut.push(slotRect(win, win, X - win, Y - win, k, 3));
    const r = win - t - c;
    lip.cut.push(slotRect(r, r, lw - r, lh - r, k, 3));
  }
  return { lid, lip, lw, lh };
}
const windowNote = (X, Y, b, t, c) => {
  const g = Math.floor((b - t - c) / 2);
  return `Window: cut thin clear plastic (about 1 mm, for example from a photo frame) to ${f(X - 2 * b + 2 * g)} × ${f(Y - 2 * b + 2 * g)} mm with a craft knife. A diode laser cannot cut clear plastic.`;
};
// a long divider slotted from the top (fromTop) or from the bottom at the given positions
function slotted(len, h, at, fromTop, t, k) {
  const sw = t + 0.2, hh = h / 2 + 0.2, pts = [];
  if (fromTop) {
    pts.push([0, 0]);
    for (const x of at) pts.push([x - sw / 2, 0], [x - sw / 2, hh], [x + sw / 2, hh], [x + sw / 2, 0]);
    pts.push([len, 0], [len, h], [0, h]);
  } else {
    pts.push([0, 0], [len, 0], [len, h]);
    for (const x of [...at].reverse()) pts.push([x + sw / 2, h], [x + sw / 2, h - hh], [x - sw / 2, h - hh], [x - sw / 2, h]);
    pts.push([0, h]);
  }
  return outline(pts, k);
}

// ---------------- scene helpers (see sceneLook in finished.js) ----------------
const S = {
  board: (part, plane, at, shade = 0, more = {}) => ({ part, plane, at, shade, ...more }),
  block(x0, y0, z0, x1, y1, z1, col) { // a coloured block (tea bags, card decks)
    const [top, fr, rt] = col;
    return [{ poly: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], fill: top, stroke: '#00000030', sw: 0.3 },
      { poly: [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], fill: fr, stroke: '#00000030', sw: 0.3 },
      { poly: [[x1, y1, z1], [x1, y0, z1], [x1, y0, z0], [x1, y1, z0]], fill: rt, stroke: '#00000030', sw: 0.3 }];
  },
};
// An open tray seen from above the front right corner: bottom, far walls from inside, contents, near walls.
function shell(X, Y, Z, t, inner = [], pre = '') {
  return [S.board(pre + 'bottom', 'xy', [0, 0, t], -0.05, { eng: false }), S.board(pre + 'back', 'xz', [0, t, Z], 0.24, { eng: false }),
    S.board(pre + 'left', 'yz', [t, Y, Z], 0.32, { eng: false }), ...inner,
    S.board(pre + 'front', 'xz', [0, Y, Z], 0.02), S.board(pre + 'right', 'yz', [X, Y, Z], 0.16)];
}
const rectFloor = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
// a grid of crossing dividers, drawn back to front; cell(i, j) may add items for each cell
function gridItems(L, W, t, hd, nx, ny, cell = () => []) {
  const items = [];
  for (let j = 0; j < ny; j++) {
    const ylo = t + W * j / ny + (j ? t / 2 : 0), yhi = t + W * (j + 1) / ny - (j < ny - 1 ? t / 2 : 0);
    for (let i = 0; i < nx; i++) {
      const xlo = t + L * i / nx + (i ? t / 2 : 0), xhi = t + L * (i + 1) / nx - (i < nx - 1 ? t / 2 : 0);
      items.push(...cell(xlo, ylo, xhi, yhi, i, j));
      if (i < nx - 1) items.push({ part: 'div-short-' + (i + 1), plane: 'yz', at: [xhi + t, yhi, t + hd], box: [0, 0, yhi - ylo, hd], shade: 0.12 });
    }
    if (j < ny - 1) items.push({ part: 'div-long-' + (j + 1), plane: 'xz', at: [t + 0.2, yhi + t, t + hd], rect: true, eng: false, shade: 0.05 });
  }
  return items;
}
function gridDividers(L, W, hd, nx, ny, t, k) {
  const parts = [], Ld = L - 0.4, Ls = W - 0.4;
  const xs = Array.from({ length: nx - 1 }, (_, i) => L * (i + 1) / nx - 0.2), ys = Array.from({ length: ny - 1 }, (_, j) => W * (j + 1) / ny - 0.2);
  for (let j = 1; j < ny; j++) parts.push(part('div-long-' + j, `Long divider ${j} (slots at the top)`, Ld, hd, [slotted(Ld, hd, xs, true, t, k)]));
  for (let i = 1; i < nx; i++) parts.push(part('div-short-' + i, `Short divider ${i} (slots at the bottom)`, Ls, hd, [slotted(Ls, hd, ys, false, t, k)]));
  return parts;
}

// ---------------- the styles ----------------
export function box3Gen({ style = 'grid', L, W, H, t = 3, kerf = 0.1, clearance = 0.3, grid = '3x3', cells = 6, drawers = 4, pull = 'knob', decks = 1, slots = 4, pockets = '3x3' } = {}) {
  if (!BOX3_STYLES[style]) style = 'grid';
  const k = clamp(+kerf || 0, 0, 0.5), c = clamp(+clearance || 0, 0, 2);
  t = clamp(+t || 3, 1, 12);
  const d = BOX_SIZES[style];
  L = clamp(+L || d[0], 30, 280); W = clamp(+W || d[1], 30, 280); H = clamp(+H || d[2], 15, 360);
  const notes = [], steps = [];
  let parts = [], outer = [], view = null;
  const X = L + 2 * t, Y = W + 2 * t, Z = H + t;

  if (style === 'grid' || style === 'tea') {
    let nx, ny;
    if (style === 'tea') { nx = 3; ny = +cells === 9 ? 3 : 2; }
    else {
      [ny, nx] = String(grid).split('x').map(n => clamp(Math.round(+n || 3), 1, 6));
      if ((L >= W) !== (nx >= ny)) [nx, ny] = [ny, nx];
    }
    const win = style === 'tea' ? clamp(Math.min(X, Y) * 0.15, t + c + 9, 26) : 0;
    const hd = Math.max(10, H - t - (win ? 2 : 1));
    parts = tray('', '', X, Y, Z, t, k);
    parts.push(...gridDividers(L, W, hd, nx, ny, t, k));
    const { lid, lip } = liftLid(X, Y, t, k, c, win);
    parts.push(lid, lip);
    if (win) {
      lid.eng.push(...leafFrame(2.5, 2.5, X - 2.5, Y - 2.5, win - 4));
      const fr = parts.find(p => p.name === 'front'); fr.artRect = inset(X, Z, 2 * t + 5);
      notes.push(`${nx * ny} compartments, each about ${f((L - (nx - 1) * t) / nx)} × ${f((W - (ny - 1) * t) / ny)} mm.`, windowNote(X, Y, win, t, c));
    } else {
      lid.eng.push(frameBand(5, 5, X - 5, Y - 5, 0.9, 2.5));
      lid.artRect = inset(X, Y, 12);
      notes.push(`${nx * ny} compartments, each about ${f((L - (nx - 1) * t) / nx)} × ${f((W - (ny - 1) * t) / ny)} mm.`);
    }
    notes.push(`The dividers are ${f(hd)} mm tall, so the lid lip fits above them.`);
    steps.push('Glue the four walls into the finger joints of the bottom.', 'Slide the short dividers down onto the long dividers, slot into slot, then drop the grid into the box.');
    if (win) steps.push('Glue the clear window under the lid frame with a thin line of clear glue, then glue the lip frame under it.');
    else steps.push('Glue the lip centred under the lid. It drops inside the walls and holds the lid in place.');
    outer = [X, Y, Z + t];
    const tea = ['#efe0b6', '#cfe0c4', '#ecc9bd', '#d9d3ea', '#f3e6cf', '#cde0e8'];
    const cell = style === 'tea' ? (x0, y0, x1, y1, i, j) => {
      const q = tea[(i + j * nx) % tea.length], dk = q + 'cc';
      return S.block(x0 + 3, y0 + 4, t, x1 - 3, y1 - 6, t + hd * 0.72, [q, dk, '#c9b79a']);
    } : () => [];
    const items = shell(X, Y, Z, t, gridItems(L, W, t, hd, nx, ny, cell));
    if (win) {
      items.push({ d: roundRectD(win, win, X - win, Y - win, 0), plane: 'xy', at: [0, 0, Z + 1], fill: '#dceef2', op: 0.22 });
      items.push({ d: `M${f(win + 6)} ${f(Y - win)}L${f(win + 26)} ${f(win)}L${f(win + 40)} ${f(win)}L${f(win + 20)} ${f(Y - win)}Z`, plane: 'xy', at: [0, 0, Z + 1.1], fill: '#ffffff', op: 0.16 });
      items.push(S.board('lid', 'xy', [0, 0, Z + t], -0.06));
      view = { kind: 'scene', items, floor: rectFloor(0, 0, X, Y) };
    } else {
      const ox = X + 18;
      view = { kind: 'scene', items: [S.board('lid-lip', 'xy', [ox + t + c, t + c, t], 0.12, { eng: false }), S.board('lid', 'xy', [ox, 0, 2 * t], -0.06), ...items],
        floor: [rectFloor(0, 0, X, Y), rectFloor(ox, 0, ox + X, Y)] };
    }
  } else if (style === 'chest') {
    let N = clamp(Math.round(+drawers || 4), 3, 6);
    const zd = n => (H - (n - 1) * t) / n - 2 * c;
    while (N > 2 && zd(N) - t < 14) N--;
    if (N < Math.round(+drawers || 4)) notes.push(`The chest is too low for more drawers, so it has ${N}. Make it taller for more.`);
    const Zd = zd(N), Xd = X, Yd = Y;
    const Xs = Xd + 2 * c + 2 * t, Zs = H + 2 * t, Ys = Yd + c + t;
    const top = part('top', 'Top (engraved side up)', Xs, Ys, [outline(panelPts(Xs, Ys, ['A', 'A', 'flat', 'A'], t), k)]);
    top.artRect = { x0: f(t + 7), y0: f(t + 7), x1: f(Xs - t - 7), y1: f(Ys - 8) };
    const base = part('base', 'Base', Xs, Ys, [outline(panelPts(Xs, Ys, ['A', 'A', 'flat', 'A'], t), k)]);
    const sideD = outline(panelPts(Ys, Zs, ['B', 'A', 'B', 'flat'], t), k);
    const right = part('right', 'Right side', Ys, Zs, [sideD]), left = part('left', 'Left side', Ys, Zs, [sideD]);
    const back = part('back', 'Back', Xs, Zs, [outline(panelPts(Xs, Zs, ['B', 'B', 'B', 'B'], t), k)]);
    parts.push(top, base, left, right, back);
    // shelves with two tabs into each side
    const Wi = Xs - 2 * t, Di = Ys - t, tl = clamp(Di / 5, 8, 20), y1 = Di * 0.25 - tl / 2, y2 = Di * 0.75 - tl / 2;
    const sh = [[t, 0], [t + Wi, 0], [t + Wi, y1], [Wi + 2 * t, y1], [Wi + 2 * t, y1 + tl], [t + Wi, y1 + tl], [t + Wi, y2], [Wi + 2 * t, y2], [Wi + 2 * t, y2 + tl], [t + Wi, y2 + tl],
      [t + Wi, Di], [t, Di], [t, y2 + tl], [0, y2 + tl], [0, y2], [t, y2], [t, y1 + tl], [0, y1 + tl], [0, y1], [t, y1]];
    for (let j = 1; j < N; j++) {
      parts.push(part('shelf-' + j, `Shelf ${j}`, Wi + 2 * t, Di, [outline(sh, k)]));
      const v = t + j * (Zd + 2 * c + t) - t / 2, sw = t + 0.2;
      for (const s of [left, right]) for (const y of [y1, y2]) s.cut.push(slotRect(y - 0.1, v - sw / 2, y + tl + 0.1, v + sw / 2, k));
    }
    const ph = (Zs - (N - 1)) / N, items = [], pr = clamp(ph / 2 - 6, 5, 9);
    const knobs = [];
    for (let j = 0; j < N; j++) {
      const tg = `d${j + 1}-`, lab = `Drawer ${j + 1} `;
      parts.push(...tray(tg, lab, Xd, Yd, Zd, t, k));
      const yj = j * (ph + 1), oy = t + j * (Zd + 2 * c + t) + 2 * c - yj, ox = t + c;
      const hx = Xs / 2, hy = clamp(ph / 2, oy + pr + 2, oy + Zd - t - pr - 1);
      const r = pull === 'finger' ? pr : 1.6;
      const fr = parts.find(p => p.name === tg + 'front'); fr.cut.push(holeD(hx - ox, hy - oy, r, k));
      const pl = part(tg + 'face', lab + 'front plate (glue on the drawer front)', Xs, ph, [rectCut(Xs, ph, k, 1.5), holeD(hx, hy, r, k)]);
      pl.eng.push(frameBand(4, 4, Xs - 4, ph - 4, 0.7, 1.5));
      parts.push(pl);
      if (pull !== 'finger') {
        parts.push(part(`knob-${j + 1}a`, `Knob ${j + 1}, big disc`, 22, 22, [holeD(11, 11, 11 + k, k), holeD(11, 11, 1.6, k)]),
          part(`knob-${j + 1}b`, `Knob ${j + 1}, small disc`, 14, 14, [holeD(7, 7, 7 + k, k), holeD(7, 7, 1.6, k)]));
      }
      knobs.push({ j, yj, hx, hy, oy });
    }
    outer = [Xs, Ys + t, Zs];
    notes.push(`${N} drawers, each ${f(L)} × ${f(W)} × ${f(Zd - t)} mm inside, with ${c} mm room on each side.`);
    if (pull !== 'finger') notes.push('Each knob is two discs on a 3 mm dowel (or a cut toothpick) through the front plate and the drawer front.');
    steps.push('Push the shelf tabs into the slots of both sides. Glue the top, base, sides and back together at the finger joints. The front stays open.',
      'Glue the walls of each drawer into its bottom.', 'Glue each front plate on its drawer, lining up the holes. The plates cover the front edges of the chest.',
      pull !== 'finger' ? 'Push a dowel through each plate and drawer front, glue the big then the small disc on it, and trim it flush.' : 'Sand the finger holes smooth.',
      'When dry, slide each drawer into its place, top drawer at the top.');
    // scene: chest with the top drawer pulled out
    const out = Yd * 0.45;
    items.push(S.board('right', 'yz', [Xs, Ys, Zs], 0.16), S.board('top', 'xy', [0, 0, Zs], -0.06));
    const plate = (kn, dy) => {
      const pre = `d${kn.j + 1}-`, z = Zs - kn.yj, y = Ys + t + dy, its = [];
      its.push({ d: roundRectD(0, 0, Xs, ph, 0), plane: 'xz', at: [0, y - 0.6, z], fill: '#24170c' });
      its.push(S.board(pre + 'face', 'xz', [0, y, z], 0.03));
      if (pull !== 'finger') its.push(S.board(`knob-${kn.j + 1}a`, 'xz', [kn.hx - 11, y + t, z - kn.hy + 11], 0), S.board(`knob-${kn.j + 1}b`, 'xz', [kn.hx - 7, y + 2 * t, z - kn.hy + 7], -0.04));
      return its;
    };
    for (const kn of knobs.slice(1)) items.push(...plate(kn, 0));
    const k0 = knobs[0], zt = Zs - (t + 2 * c), x0 = t + c, x1 = t + c + Xd;
    items.push({ poly: [[x0 + t, Ys, zt], [x1 - t, Ys, zt], [x1 - t, Ys + out, zt], [x0 + t, Ys + out, zt]], fill: '#2a1a0d' });
    items.push({ part: 'd1-right', plane: 'yz', at: [x1, Ys + out, zt], box: [0, 0, out, Zd], shade: 0.18 });
    items.push(...plate(k0, out));
    view = { kind: 'scene', items, floor: rectFloor(0, 0, Xs, Ys + t + out) };
  } else if (style === 'wine') {
    const Zw = H + 2 * t, sW = 5, gap = 0.4;
    const bottom = part('bottom', 'Bottom', X, Y, [outline(panelPts(X, Y, ['B', 'B', 'flat', 'B'], t), k)]);
    const back = part('back', 'Back', X, Zw, [outline(panelPts(X, Zw, ['flat', 'A', 'A', 'A'], t), k)]);
    const sideD = outline(panelPts(Y, Zw, ['flat', 'B', 'A', 'flat'], t), k);
    const left = part('left', 'Left side', Y, Zw, [sideD]), right = part('right', 'Right side', Y, Zw, [sideD]);
    parts.push(bottom, back, left, right);
    // neck rest: a shelf with a U slot, tabs into the sides
    const zn = clamp(H * 0.72, 60, H - 40), Dn = W - 2 * t - gap, cx = t + L / 2, nr = 17, ys = Dn * 0.42;
    const tl = clamp(Dn / 5, 8, 16), ty = [Dn * 0.25, Dn * 0.75];
    const np = [[t, 0], [t + L, 0]];
    for (const y of ty) np.push([t + L, y - tl / 2], [L + 2 * t, y - tl / 2], [L + 2 * t, y + tl / 2], [t + L, y + tl / 2]);
    np.push([t + L, Dn], [cx + nr, Dn], [cx + nr, ys]);
    for (let i = 1; i < 16; i++) { const a = -Math.PI * i / 16; np.push([cx + nr * Math.cos(a), ys + nr * Math.sin(a)]); }
    np.push([cx - nr, ys], [cx - nr, Dn], [t, Dn]);
    for (const y of [...ty].reverse()) np.push([t, y + tl / 2], [0, y + tl / 2], [0, y - tl / 2], [t, y - tl / 2]);
    parts.push(part('neck-rest', 'Neck rest (the bottle neck sits in the slot)', L + 2 * t, Dn, [outline(np, k)]));
    const v = Zw - t - zn - t / 2, sw = t + 0.2;
    for (const s of [left, right]) for (const y of ty) { const u = Y - (t + y); s.cut.push(slotRect(u - tl / 2 - 0.1, v - sw / 2, u + tl / 2 + 0.1, v + sw / 2, k)); }
    const topD = W - t - gap;
    parts.push(part('top', 'Top (glue in between the walls, flush with the top)', L - 0.2, topD, [rectCut(L - 0.2, topD, k, 0)]));
    for (const s of ['left', 'right']) {
      parts.push(part('strip-' + s, `Back strip ${s} (behind the sliding front)`, sW, H, [rectCut(sW, H, k)]));
      parts.push(part('lip-' + s, `Front strip ${s} (in front of the sliding front)`, sW, H + t, [rectCut(sW, H + t, k)]));
    }
    const pw = L - 0.6, ph = H + t;
    const panel = part('panel', 'Sliding front (engraved side out)', pw, ph, [rectCut(pw, ph, k, 1), holeD(pw / 2, 18, 10, k)]);
    panel.eng.push(frameBand(sW + 2, 32, pw - sW - 2, ph - 6, 0.9, 2), ...grapesArt({ x0: sW + 8, y0: 44, x1: pw - sW - 8, y1: ph * 0.6 }));
    panel.artRect = { x0: f(sW + 9), y0: f(ph * 0.63), x1: f(pw - sW - 9), y1: f(ph - 14) };
    parts.push(panel);
    outer = [X, Y, Zw];
    notes.push(`The front slides up between two pairs of strips. The opening is ${f(L - 2 * sW)} mm wide: most wine bottles are 76 to 82 mm round.`);
    steps.push('Glue the back and the two sides into the bottom. The front stays open.',
      'Push the neck rest tabs into the side slots and glue them.',
      `Glue a back strip inside each side, ${f(t + gap)} mm behind the front edge, standing on the bottom.`,
      'Glue the top in between the walls, resting on the back strips, flush with the top.',
      'Put the sliding front in, then glue a front strip inside each side, flush with the front edge, so the front is held but slides freely.');
    // scene: front slid half way up, a bottle inside
    const rise = ph * 0.42, bd = Math.min(78, L - 8), bh = Math.min(H - 12, 300), bx = t + (L - bd) / 2;
    const bottle = bottlePath(bd, bh);
    const items = [S.board('bottom', 'xy', [0, 0, t], -0.05, { eng: false }), S.board('back', 'xz', [0, t, Zw], 0.26, { eng: false }),
      S.board('left', 'yz', [t, Y, Zw], 0.34, { eng: false }),
      { d: bottle.body, plane: 'xz', at: [bx, Y * 0.55, t + bh], fill: '#22402a', stroke: '#11200f', sw: 0.5 },
      { d: bottle.label, plane: 'xz', at: [bx, Y * 0.55 + 0.5, t + bh], fill: '#efe6cf', stroke: '#b6a684', sw: 0.4 },
      { d: bottle.shine, plane: 'xz', at: [bx, Y * 0.55 + 0.6, t + bh], fill: '#ffffff', op: 0.18 },
      S.board('top', 'xy', [t + 0.1, t, Zw], -0.04, { eng: false }),
      S.board('panel', 'xz', [t + 0.3, Y - t, Zw + rise], 0.02),
      S.board('lip-left', 'xz', [t, Y, Zw - t], 0.05), S.board('lip-right', 'xz', [X - t - sW, Y, Zw - t], 0.05),
      S.board('right', 'yz', [X, Y, Zw], 0.16)];
    view = { kind: 'scene', items, floor: rectFloor(0, 0, X, Y) };
  } else if (style === 'cards') {
    const nd = clamp(Math.round(+decks || 1), 1, 2), Li = nd * L + (nd - 1) * t;
    const Xc = Li + 2 * t, Zc = H + 2 * t, fh = H;
    const side = outline(panelPts(Y, Zc, ['flat', 'B', 'A', 'flat'], t), k);
    const fp = [[0, 0]], nr = clamp(fh * 0.45, 6, 12);
    for (let i = 0; i < nd; i++) {
      const xc = t * 0 + L / 2 + i * (L + t) - 0 + 0, x = xc + (i ? 0 : 0);
      fp.push([x - nr, 0]); for (let s = 1; s < 12; s++) { const a = Math.PI - Math.PI * s / 12; fp.push([x + nr * Math.cos(a), nr * Math.sin(a)]); } fp.push([x + nr, 0]);
    }
    fp.push([Li, 0], [Li, fh], [0, fh]);
    parts.push(part('front', 'Front (low wall, thumb notch)', Li, fh, [outline(fp, k)]),
      part('back', 'Back', Xc, Zc, [outline(panelPts(Xc, Zc, ['flat', 'A', 'A', 'A'], t), k)]),
      part('left', 'Left side', Y, Zc, [side]), part('right', 'Right side', Y, Zc, [side]),
      part('bottom', 'Bottom', Xc, Y, [outline(panelPts(Xc, Y, ['B', 'B', 'flat', 'B'], t), k)]));
    const rl = Y - t, rh = 5;
    parts.push(part('rail-left', 'Rail (glue inside the left side)', rl, rh, [rectCut(rl, rh, k)]), part('rail-right', 'Rail (glue inside the right side)', rl, rh, [rectCut(rl, rh, k)]));
    if (nd > 1) parts.push(part('divider', 'Divider (between the decks)', W, H - 0.3, [rectCut(W, H - 0.3, k)]));
    const lw = Xc - 2 * t - 2 * c, ll = Y - t - c;
    const lid = part('lid', 'Sliding lid (engraved side up)', lw, ll, [rectCut(lw, ll, k, 1.5), slotRect(lw / 2 - 13, ll - 17, lw / 2 + 13, ll - 8, k, 4.5)]);
    const s = clamp(Math.min(lw / nd, ll) * 0.13, 7, 13), m = 4;
    lid.eng.push(frameBand(m, m, lw - m, ll - m, 0.8, 2), frameBand(m + 2.2, m + 2.2, lw - m - 2.2, ll - m - 2.2, 0.4, 1.5));
    const cs = [['spade', m + 4 + s / 2, m + 4 + s / 2], ['heart', lw - m - 4 - s / 2, m + 4 + s / 2], ['diamond', m + 4 + s / 2, ll - m - 4 - s / 2], ['club', lw - m - 4 - s / 2, ll - m - 4 - s / 2]];
    for (const [kd, x, y] of cs) lid.eng.push(suit(kd, x, y, s));
    lid.artRect = { x0: f(m + 6), y0: f(m + s + 8), x1: f(lw - m - 6), y1: f(ll - 21) };
    parts.push(lid);
    outer = [Xc, Y, Zc];
    notes.push(nd > 1 ? `Two compartments, each ${f(L)} × ${f(W)} × ${f(H)} mm inside: one deck each.` : `Inside ${f(L)} × ${f(W)} × ${f(H)} mm: one deck of cards.`,
      'A standard deck is about 63 × 88 × 18 mm. Bridge cards are narrower.');
    steps.push('Glue the back and the two sides into the bottom.', 'Glue the low front wall onto the bottom, between the sides, flush with the front.',
      `Glue a rail along the inside of each side, with its top edge ${f(t)} mm below the top of the side.`);
    if (nd > 1) steps.push('Glue the divider in the middle, between the back and the front.');
    steps.push('When the glue is dry, slide the lid in from the front so it rests on the rails.');
    // scene: lid slid forward, decks inside
    const out = ll * 0.42, inner = [];
    const backs = [['#f7f5ef', '#e4dfd3', '#d3ccbd'], ['#f7f5ef', '#e4dfd3', '#d3ccbd']], cols = ['#a8302c', '#2d4c86'];
    for (let i = 0; i < nd; i++) {
      const x0 = t + i * (L + t) + 1.5, x1 = x0 + L - 3, y0 = t + 2, y1 = Y - t - 2, zt = t + H * 0.85;
      inner.push(...S.block(x0, y0, t, x1, y1, zt, backs[i]));
      inner.push({ d: roundRectD(3, 3, L - 6, W - 7, 3), plane: 'xy', at: [x0, y0, zt + 0.05], fill: cols[i], op: 0.9 });
      inner.push({ d: roundRectD(6, 6, L - 9, W - 10, 2), plane: 'xy', at: [x0, y0, zt + 0.1], fill: 'none', stroke: '#f7f5ef', sw: 0.6 });
      if (i < nd - 1) inner.push(S.board('divider', 'yz', [x1 + 1.5 + t, Y - t, t + H - 0.3], 0.1, { eng: false }));
    }
    const items = [S.board('bottom', 'xy', [0, 0, t], -0.05, { eng: false }), S.board('back', 'xz', [0, t, Zc], 0.24, { eng: false }),
      S.board('left', 'yz', [t, Y, Zc], 0.32, { eng: false }), ...inner,
      S.board('front', 'xz', [t, Y, t + fh], 0.02), S.board('right', 'yz', [Xc, Y, Zc], 0.16),
      S.board('lid', 'xy', [t + c, t + c + out, Zc], -0.06)];
    view = { kind: 'scene', items, floor: rectFloor(0, 0, Xc, Y) };
  } else if (style === 'crate') {
    parts = tray('', '', X, Y, Z, t, k);
    const fr = parts.find(p => p.name === 'front');
    const lw = clamp(X * 0.56, 60, 170), lh = clamp(Z * 0.42, 30, 64), lx = (X - lw) / 2, ly = (Z - lh) / 2 + t * 0.3;
    fr.eng.push(frameBand(lx, ly, lx + lw, ly + lh, 1.3, 4), frameBand(lx + 3, ly + 3, lx + lw - 3, ly + lh - 3, 0.5, 2.5));
    for (const [x, y] of [[lx + 6.5, ly + 6.5], [lx + lw - 6.5, ly + 6.5], [lx + 6.5, ly + lh - 6.5], [lx + lw - 6.5, ly + lh - 6.5]]) fr.eng.push(fill(circ(x, y, 1.3, 16)));
    fr.artRect = { x0: f(lx + 9), y0: f(ly + 6), x1: f(lx + lw - 9), y1: f(ly + lh - 6) };
    const hw = clamp(Y * 0.45, 46, 90), hr = 12, hy = Math.min(14 + hr, Z * 0.3);
    for (const n of ['left', 'right']) { const p = parts.find(q => q.name === n); p.cut.push(slotRect(Y / 2 - hw / 2, hy - hr, Y / 2 + hw / 2, hy + hr, k, hr)); }
    // plank lines (scored) with gaps for the label and the hand holes
    const lines = (w, zs, skip) => { const out = []; for (const z of zs) { let segs = [[t + 2, w - t - 2]]; if (skip && z > skip.y0 - 1 && z < skip.y1 + 1) segs = [[t + 2, skip.x0 - 2], [skip.x1 + 2, w - t - 2]]; for (const [a, b] of segs) if (b - a > 4) out.push(`M${f(a)} ${f(z)}L${f(b)} ${f(z)}`); } return out; };
    const zs = [Z * 0.34, Z * 0.66];
    for (const p of parts.filter(q => ['front', 'back', 'left', 'right'].includes(q.name))) {
      const skip = p.name === 'front' ? { x0: lx, x1: lx + lw, y0: ly, y1: ly + lh } : p.name === 'left' || p.name === 'right' ? { x0: Y / 2 - hw / 2, x1: Y / 2 + hw / 2, y0: hy - hr, y1: hy + hr } : null;
      p.score = lines(p.w, zs, skip);
    }
    outer = [X, Y, Z];
    notes.push('The blue lines are scored lightly, not cut. They look like the gaps between planks.', `The hand holes are ${f(hw)} mm wide.`);
    steps.push('Glue the four walls into the finger joints of the bottom.', 'Press the corners square and let the glue dry.', 'A coat of wax or a light stain gives it the farmhouse look.');
    view = { kind: 'scene', items: shell(X, Y, Z, t), floor: rectFloor(0, 0, X, Y) };
  } else if (style === 'watch') {
    const N = clamp(Math.round(+slots || 4), 3, 6), win = clamp(Math.min(X, Y) * 0.16, t + c + 9, 24);
    const hd = Math.max(10, H - t - 2), wc = (L - (N - 1) * t) / N;
    parts = tray('', '', X, Y, Z, t, k);
    for (let i = 1; i < N; i++) parts.push(part('divider-' + i, `Divider ${i}`, W, hd, [rectCut(W, hd, k)]));
    const { lid, lip } = liftLid(X, Y, t, k, c, win);
    lid.eng.push(frameBand(3.5, 3.5, X - 3.5, Y - 3.5, 0.9, 2), frameBand(win - 3.5, win - 3.5, X - win + 3.5, Y - win + 3.5, 0.9, 4));
    for (const [x, y] of [[win / 2, win / 2], [X - win / 2, win / 2], [X - win / 2, Y - win / 2], [win / 2, Y - win / 2]]) lid.eng.push(...flower(x, y, Math.min(7, win * 0.3), 4, -Math.PI / 4));
    parts.push(lid, lip);
    const fr = parts.find(p => p.name === 'front'); fr.artRect = inset(X, Z, 2 * t + 5);
    outer = [X, Y, Z + t];
    notes.push(`${N} slots, each ${f(wc)} mm wide.`, `Pillows: roll a strip of foam about ${f(wc - 2)} mm long into a soft roll about 50 mm round, and cover it with fabric or felt.`, windowNote(X, Y, win, t, c));
    steps.push('Glue the four walls into the finger joints of the bottom.', 'Glue the dividers in, evenly spaced, from the back wall to the front wall.',
      'Glue the clear window under the lid frame with a thin line of clear glue, then glue the lip frame under it.', 'Put a pillow in each slot and wrap a watch around it.');
    const inner = [], pd = Math.min(W * 0.5, 55), py = t + (W - pd) / 2, zp = t + hd - 3;
    const dials = ['#d9dde0', '#d8b56a', '#d9dde0', '#2c2c2c', '#d8b56a', '#d9dde0'];
    for (let i = 0; i < N; i++) {
      const x0 = t + i * (wc + t) + 1.5, w = wc - 3, cxp = w / 2, cyp = pd / 2, dr = Math.min(12, w * 0.26, pd * 0.3);
      // the pillow: its front, then its top with a watch strap and dial
      inner.push({ d: roundRectD(0, 0, w, zp - t, Math.min(10, w / 4)), plane: 'xz', at: [x0, py + pd, zp], fill: '#d9ccb6', stroke: '#a8987e', sw: 0.5 });
      inner.push({ d: roundRectD(0, 0, w, pd, Math.min(pd / 2, w / 3)), plane: 'xy', at: [x0, py, zp], fill: '#ece3d3', stroke: '#a8987e', sw: 0.5 });
      inner.push({ d: roundRectD(cxp - dr * 0.7, -1, cxp + dr * 0.7, pd + 1, 1.5), plane: 'xy', at: [x0, py, zp + 0.1], fill: i % 2 ? '#5a3a24' : '#2b2b2b' });
      inner.push({ d: circleD(cxp, cyp, dr), plane: 'xy', at: [x0, py, zp + 0.2], fill: dials[i % dials.length], stroke: '#6d6252', sw: 0.5 });
      inner.push({ d: circleD(cxp, cyp, dr * 0.8), plane: 'xy', at: [x0, py, zp + 0.3], fill: i % 3 === 2 ? '#1b2a44' : '#f7f4ec' });
      inner.push({ d: `M${f(cxp - 0.4)} ${f(cyp)}L${f(cxp)} ${f(cyp - dr * 0.62)}L${f(cxp + 0.4)} ${f(cyp)}ZM${f(cxp)} ${f(cyp - 0.4)}L${f(cxp + dr * 0.5)} ${f(cyp + dr * 0.2)}L${f(cxp)} ${f(cyp + 0.4)}Z`, plane: 'xy', at: [x0, py, zp + 0.4], fill: i % 3 === 2 ? '#e8e2d2' : '#333' });
      if (i < N - 1) inner.push(S.board('divider-' + (i + 1), 'yz', [x0 + w + 1.5 + t, Y - t, t + hd], 0.12, { eng: false }));
    }
    const items = shell(X, Y, Z, t, inner);
    items.push({ d: roundRectD(win, win, X - win, Y - win, 0), plane: 'xy', at: [0, 0, Z + 1], fill: '#dceef2', op: 0.2 });
    items.push({ d: `M${f(win + 8)} ${f(Y - win)}L${f(win + 28)} ${f(win)}L${f(win + 42)} ${f(win)}L${f(win + 22)} ${f(Y - win)}Z`, plane: 'xy', at: [0, 0, Z + 1.1], fill: '#ffffff', op: 0.16 });
    items.push(S.board('lid', 'xy', [0, 0, Z + t], -0.06));
    view = { kind: 'scene', items, floor: rectFloor(0, 0, X, Y) };
  } else if (style === 'wallorg') {
    const [R0, P0] = String(pockets).split('x').map(n => clamp(Math.round(+n || 3), 1, 4));
    const R = R0, Pk = P0, m = 8, topH = 40, gapZ = clamp(H * 0.5, 22, 40), Zr = H + t;
    const BW = X + 2 * m, BH = topH + R * Zr + (R - 1) * gapZ + 10;
    if (BH > 395) notes.push('The back is taller than 395 mm. Make the pockets lower or use fewer rows to fit the bed.');
    const back = part('back', 'Back board (hangs on the wall)', BW, BH, [rectCut(BW, BH, k, 4)]);
    for (const x of [18, BW - 18]) back.cut.push(keyhole(x, 22, k));
    back.eng.push(frameBand(4, 4, BW - 4, BH - 4, 0.9, 3));
    back.artRect = { x0: 32, y0: 8, x1: f(BW - 32), y1: f(topH - 5) };
    parts.push(back);
    const Yw = W + 2 * t, tl = clamp(Zr * 0.4, 10, 20), bl = clamp(X / 6, 12, 26);
    const wp = (L - (Pk - 1) * t) / Pk, sd = clamp(Zr * 0.3, 8, 22), sw = wp * 0.66;
    const items = [S.board('back', 'xz', [0, 0, BH], 0.04)];
    const rows = [];
    for (let r = 0; r < R; r++) {
      const pre = `r${r + 1}-`, lab = `Row ${r + 1} `, vr = topH + r * (Zr + gapZ);
      // front with a scoop over each pocket
      const fp = panelPts(X, Zr, ['flat', 'A', 'A', 'A'], t), sc = [];
      for (let p = 0; p < Pk; p++) { const xc = t + p * (wp + t) + wp / 2; for (let i = 0; i <= 16; i++) { const s = i / 16; sc.push([xc - sw / 2 + sw * s, sd * (1 - Math.cos(2 * Math.PI * s)) / 2]); } }
      fp.splice(1, 0, ...sc);
      const side = outline(panelPts(Yw, Zr, ['flat', { tabs: [[Zr / 2 + t / 2, tl]] }, 'A', 'B'], t), k);
      parts.push(part(pre + 'front', lab + 'front', X, Zr, [outline(fp, k)]), part(pre + 'left', lab + 'left side', Yw, Zr, [side]), part(pre + 'right', lab + 'right side', Yw, Zr, [side]),
        part(pre + 'bottom', lab + 'bottom', X, Yw, [outline(panelPts(X, Yw, [{ tabs: [[X * 0.25, bl], [X * 0.75, bl]] }, 'B', 'B', 'B'], t), k)]));
      for (let p = 1; p < Pk; p++) parts.push(part(`${pre}div-${p}`, lab + `divider ${p}`, W, Zr - t, [rectCut(W, Zr - t, k)]));
      // slots in the back board
      const ss = t + 0.2;
      for (const x of [m + t / 2, m + X - t / 2]) back.cut.push(slotRect(x - ss / 2, vr + Zr / 2 + t / 2 - tl / 2 - 0.1, x + ss / 2, vr + Zr / 2 + t / 2 + tl / 2 + 0.1, k));
      for (const x of [m + X * 0.25, m + X * 0.75]) back.cut.push(slotRect(x - bl / 2 - 0.1, vr + Zr - t / 2 - ss / 2, x + bl / 2 + 0.1, vr + Zr - t / 2 + ss / 2, k));
      rows.push({ pre, vr });
    }
    for (const { pre, vr } of [...rows].reverse()) {
      const zt = BH - vr, zb = zt - Zr;
      items.push({ part: pre + 'bottom', plane: 'xy', at: [m, -t, zb + t], box: [0, t, X, Yw], shade: -0.03 });
      items.push({ part: pre + 'left', plane: 'yz', at: [m + t, W + t, zt], box: [0, 0, W + t, Zr], shade: 0.3 });
      for (let p = 1; p < Pk; p++) items.push(S.board(`${pre}div-${p}`, 'yz', [m + t + p * (wp + t), W, zb + Zr], 0.12, { eng: false }));
      items.push(S.board(pre + 'front', 'xz', [m, W + t, zt], 0.02), { part: pre + 'right', plane: 'yz', at: [m + X, W + t, zt], box: [0, 0, W + t, Zr], shade: 0.16 });
    }
    outer = [BW, Yw - t + t, BH];
    notes.push(`${R} rows of ${Pk} pockets, each pocket about ${f(wp)} × ${f(W)} mm.`, 'Hang it on two screws through the keyhole slots at the top. Use wall plugs in brick or plaster.');
    steps.push('For each row, glue the front, the two sides and the bottom together at the finger joints.',
      'Push the tabs of each row into the slots of the back board and glue them. Keep the board flat while it dries.',
      'Glue the dividers in each row, between the front and the back board.', 'Put two screws in the wall, level, as far apart as the keyhole slots, and hang it.');
    view = { kind: 'scene', items };
  }
  if (Math.abs(t - 3) > 0.01) notes.push(`The joints are made for ${f(t)} mm material.`);
  notes.push('Cut one joint on a scrap first to check the fit.');
  return { parts, outer: outer.map(f), notes, steps, view };
}

// keyhole slot: a round hole for the screw head with a narrow slot above it
function keyhole(cx, cy, k) {
  const R = 4.6 - k / 2, a = 2 - k / 2, top = cy - 9, pts = [];
  const th = Math.acos(a / R), t0 = -th, t1 = -Math.PI + th + 2 * Math.PI;
  for (let i = 0; i <= 28; i++) { const q = t0 + (t1 - t0) * i / 28; pts.push([cx + R * Math.cos(q), cy + R * Math.sin(q)]); }
  for (let i = 0; i <= 10; i++) { const q = Math.PI + Math.PI * i / 10; pts.push([cx + a * Math.cos(q), top + a * Math.sin(q)]); }
  return poly(pts);
}
// a wine bottle seen from the front, bd wide, bh tall (local mm, y down from the top)
function bottlePath(bd, bh) {
  const cx = bd / 2, nw = bd * 0.34, cap = bh * 0.11, sh0 = bh * 0.3, sh1 = bh * 0.44, r = bd * 0.08;
  const body = `M${f(cx - nw / 2)} 0L${f(cx + nw / 2)} 0L${f(cx + nw / 2)} ${f(sh0)}C${f(cx + nw / 2)} ${f(sh0 + (sh1 - sh0) * 0.45)} ${f(bd)} ${f(sh0 + (sh1 - sh0) * 0.35)} ${f(bd)} ${f(sh1)}L${f(bd)} ${f(bh - r)}Q${f(bd)} ${f(bh)} ${f(bd - r)} ${f(bh)}L${f(r)} ${f(bh)}Q0 ${f(bh)} 0 ${f(bh - r)}L0 ${f(sh1)}C0 ${f(sh0 + (sh1 - sh0) * 0.35)} ${f(cx - nw / 2)} ${f(sh0 + (sh1 - sh0) * 0.45)} ${f(cx - nw / 2)} ${f(sh0)}Z`
    + roundRectD(cx - nw / 2 - 0.6, 0, cx + nw / 2 + 0.6, cap, 0);
  const label = roundRectD(bd * 0.08, bh * 0.56, bd * 0.92, bh * 0.82, 0);
  const shine = roundRectD(bd * 0.16, sh1 + 4, bd * 0.24, bh * 0.54, 0) + roundRectD(bd * 0.16, bh * 0.84, bd * 0.24, bh - 6, 0);
  return { body, label, shine };
}
export { shell, gridItems, gridDividers, liftLid, S as scene, rectFloor, tray, slotted };
