// Christmas 3D builds, part 4: a hexagon lantern with a door that turns on hinge pins (a pointed roof with
// snowflake cut-outs, a ring handle, a tea light holder, a knob and a turn button latch), two gingerbread
// houses that slot together (tall gables with windows and a heart, or icing edges with an arched door), and a
// little gingerbread village of three houses on one base. Every drawing here is our own, made in code.
// Units mm, y points down in a piece. Joints are exact polygons (kerf-compensated); scenes and decorative
// cut-outs are drawn as masks and traced, so each piece holds together with joins of at least about 2 mm.
import { circleD, ellipseD, roundRectD, moveD } from './geom.js';
import { bboxOf } from './text.js';
import { fitArt } from './templates.js';
import { stroke } from './xmas2.js';
import { pine, deerSil, church, cottage, stable, moon, hills, openings, pane } from './xmas3.js';

export const XMAS4_KINDS = {
  doorlantern: 'Lantern with a door (hexagon, pointed roof, ring handle)',
  ginger1: 'Gingerbread house (tall gables, windows and a heart)',
  ginger2: 'Gingerbread house with icing edges (scalloped trim, arched door)',
  gingervillage: 'Gingerbread village (3 houses on one base)',
};
// what the main size means, its default and limits; houses also have a wall height
export const XMAS4_DEFAULTS = {
  doorlantern: { size: 220, min: 150, max: 300, sizeLabel: 'Lantern height (without the ring)', nameHint: 'Name (on the door)' },
  ginger1: { size: 110, min: 70, max: 200, sizeLabel: 'House width', height: 120, hmin: 60, hmax: 220, nameHint: 'Name (over the door)' },
  ginger2: { size: 120, min: 70, max: 200, sizeLabel: 'House width', height: 80, hmin: 50, hmax: 180, nameHint: 'Name (over the door)' },
  gingervillage: { size: 160, min: 120, max: 230, sizeLabel: 'Tallest house', nameHint: 'Names over the doors, one per line' },
};
export const XMAS4_SCENES = { mix: 'Six different scenes', deer: 'Deer in the forest', pines: 'Pine forest and moon', village: 'Snowy village', nativity: 'Nativity stable', flakes: 'Snowflakes' };
export const XMAS4_ROOFS = { tiles: 'Icing tiles', snow: 'Snow and icicles', plain: 'Plain' };
export const XMAS4_SIDES = { snowflake: 'A big snowflake', windows: 'Windows', candy: 'Candy canes' };

// ---------------- small drawing helpers ----------------
const f2 = v => +(+v).toFixed(2);
const P = pts => 'M' + pts.map(([x, y]) => `${f2(x)} ${f2(y)}`).join('L') + 'Z';
const Prev = pts => P(pts.slice().reverse());
const R = (x0, y0, x1, y1) => P([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
const C = (cx, cy, r) => circleD(cx, cy, r);
const E = (cx, cy, rx, ry) => ellipseD(cx, cy, rx, ry);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DEG = Math.PI / 180, SQ3 = Math.sqrt(3);
const arcPts = (cx, cy, rx, ry, a0, a1, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
const starPts = (n, ro, ri, cx, cy, a0 = -Math.PI / 2) => Array.from({ length: 2 * n }, (_, i) => { const a = a0 + Math.PI * i / n, r = i % 2 ? ri : ro; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
const star = (cx, cy, r, n = 5, k = 0.45, a0) => P(starPts(n, r, r * k, cx, cy, a0));
const ring = (cx, cy, r, w) => C(cx, cy, r) + Prev(arcPts(cx, cy, r - w, r - w, 0, 2 * Math.PI, 48).slice(0, -1));
function polyArea(p) { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[i], s = p[(i + 1) % p.length]; a += q[0] * s[1] - s[0] * q[1]; } return a / 2; }
// mitred offset of a simple polygon, h > 0 outward
function offsetPoly(pts, h) {
  if (!h) return pts;
  const n = pts.length, sg = polyArea(pts) > 0 ? 1 : -1, N = [];
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; N.push([sg * (b[1] - a[1]) / L, -sg * (b[0] - a[0]) / L]); }
  return pts.map((p, i) => { const n1 = N[(i - 1 + n) % n], n2 = N[i], dt = 1 + n1[0] * n2[0] + n1[1] * n2[1], k = h / Math.max(0.2, dt); return [p[0] + k * (n1[0] + n2[0]), p[1] + k * (n1[1] + n2[1])]; });
}
// drop repeated points (a polygon walk often visits a corner twice)
function dedupe(pts) {
  const out = [];
  for (const p of pts) { const q = out[out.length - 1]; if (!q || Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-6) out.push(p); }
  while (out.length > 2 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < 1e-6) out.pop();
  return out;
}
// a slot that is (wid + 0.2) x (len + 0.2) once cut, centred at (cx, cy), its length along angle a: drawn smaller by the kerf
const slotAt = (cx, cy, len, wid, a, k) => { const c = Math.cos(a), s = Math.sin(a), hl = (len + 0.2 - k) / 2, hw = (wid + 0.2 - k) / 2; return P([[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]].map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c])); };
const part = (name, label, w, h, extra) => ({ name, label, w: f2(w), h: f2(h), cut: [], eng: [], score: [], ...extra });
const lines = s => String(s ?? '').split(/\r?\n/).map(v => v.trim()).filter(Boolean);
async function txt(ctx, s, font) {
  if (!s || !String(s).trim() || !ctx?.text) return null;
  const t = await ctx.text(String(s), font);
  const d = (t?.d || []).filter(Boolean); if (!d.length) return null;
  return bboxOf(d) ? d : null;
}
async function words(ctx, s, font, box) { const d = await txt(ctx, s, font); return d ? fitArt(d, box) : []; }
const cache = new Map();
const cached = (key, fn) => { if (cache.has(key)) return cache.get(key); const v = fn(); if (cache.size > 120) cache.clear(); cache.set(key, v); return v; };
// heart, w wide, centred at (cx, cy), y down
function heartPts(cx, cy, w, n = 40) {
  const k = w / 33;
  return Array.from({ length: n }, (_, i) => { const a = 2 * Math.PI * i / n, s = Math.sin(a); return [cx + 16 * s * s * s * k, cy - (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a) + 2.5) * k]; });
}
// an arch (round top) from the bottom line yb, w wide and h tall, as points (y down); off grows it all round
function archPts(cx, yb, w, h, off = 0, n = 16) {
  const r = w / 2 + off, ys = yb - h + w / 2;
  return [[cx - r, yb], ...arcPts(cx, ys, r, r, Math.PI, 2 * Math.PI, n), [cx + r, yb]];
}
// a band following an arch, from off0 to off1 outside it (engraved frame)
const archBand = (cx, yb, w, h, off0, off1) => P(archPts(cx, yb, w, h, off1)) + Prev(archPts(cx, yb, w, h, off0));
// a 4-pane window with a round top: holes (y down), top at yt
function archPanes(cx, yt, w, h) {
  const r = w / 2, ys = yt + r, bar = Math.max(2.4, w * 0.14), yh = ys + (h - r) * 0.18, xl = cx - r, xr = cx + r, yb = yt + h;
  if (r - bar / 2 < 2.2 || h - r < 6) return [P(archPts(cx, yb, w, h))];
  const out = [R(xl, yh + bar / 2, cx - bar / 2, yb), R(cx + bar / 2, yh + bar / 2, xr, yb)];
  const pb = Math.acos(-bar / (2 * r)), up = [];
  for (let i = 0; i <= 10; i++) { const a = Math.PI - (Math.PI - pb) * i / 10; up.push([cx + r * Math.cos(a), ys - r * Math.sin(a)]); }
  out.push(P([[cx - bar / 2, yh - bar / 2], [xl, yh - bar / 2], [xl, ys], ...up]));
  out.push(P([[cx + bar / 2, yh - bar / 2], [xr, yh - bar / 2], [xr, ys], ...up.map(([x, y]) => [2 * cx - x, y])]));
  return out;
}
// a row of scallops along y = y0 from x0 to x1 bulging by d (d > 0: down), as an engraved line
function scallopLine(x0, x1, y0, d, sw = 0.7, n0) {
  const n = n0 || Math.max(2, Math.round((x1 - x0) / (Math.abs(d) * 2.4))), w = (x1 - x0) / n, out = [];
  for (let i = 0; i < n; i++) out.push(...stroke(arcPts(x0 + w * (i + 0.5), y0, w / 2, d, Math.PI, 0, 8).map(([x, y]) => [x, 2 * y0 - y]), sw));
  return out;
}

// a snowflake of wood standing in a round window of radius r (its arms reach the rim, so it holds): wood paths
function flakeWood(cx, cy, r, a0 = -Math.PI / 2) {
  const aw = Math.max(2.3, r * 0.095), bw = Math.max(2.1, r * 0.075), out = [C(cx, cy, Math.max(r * 0.17, aw * 1.3))];
  for (let i = 0; i < 6; i++) {
    const a = a0 + i * Math.PI / 3, ux = Math.cos(a), uy = Math.sin(a), at = d => [cx + ux * d, cy + uy * d];
    out.push(...stroke([at(0), at(r + 1.5)], aw));
    for (const [d, L] of r < 13 ? [[0.52, 0.3]] : [[0.4, 0.3], [0.68, 0.21]]) for (const sg of [-1, 1]) {
      const b = a + sg * Math.PI / 3, p0 = at(r * d);
      out.push(...stroke([p0, [p0[0] + Math.cos(b) * r * L, p0[1] + Math.sin(b) * r * L]], bw));
    }
  }
  return out;
}
// a round window with a wooden snowflake in it: the traced cut (cached)
const flakeWindow = (cx, cy, r) => cached(`fw|${f2(cx)}|${f2(cy)}|${f2(r)}`, () => openings([C(cx, cy, r)], flakeWood(cx, cy, r), [], { res: 12 }));

// ================= DOOR LANTERN =================
// a pointed (lancet) arch window: points, x0..x1, from the top y0 to the bottom y1 (piece coordinates)
function lancet(x0, x1, y0, y1) {
  const w = x1 - x0, rA = 0.72 * w, pa = Math.acos(1 - w / (2 * rA)), ys = y0 + rA * Math.sin(pa), L = [], Rr = [];
  for (let i = 0; i <= 14; i++) { const a = pa * i / 14; L.push([x0 + rA - rA * Math.cos(a), ys - rA * Math.sin(a)]); }
  for (let i = 14; i >= 0; i--) { const a = pa * i / 14; Rr.push([x1 - rA + rA * Math.cos(a), ys - rA * Math.sin(a)]); }
  return [[x0, y1], ...L, ...Rr.slice(1), [x1, y1]];
}
// a scene in a window (bbox b): wood silhouettes standing on snow, a snow cloud hanging from the top of the arch
function lanternScene(kind, b) {
  const w = b.x1 - b.x0, h = b.y1 - b.y0, cx = (b.x0 + b.x1) / 2, gy = b.y1, wood = [], holes = [];
  if (kind === 'flakes') {
    wood.push(R(b.x0 - 5, b.y0 - 5, b.x1 + 5, b.y1 + 5));
    const keep = [], rr = [0.4, 0.34, 0.3].map(v => v * w), top = b.y0 + w * 0.3, room = b.y1 - 3 - top - 2 * rr.reduce((a2, c) => a2 + c, 0), gp = Math.max(2.5, room / 2);
    let y = top;
    for (const [i, r] of rr.entries()) { y += r; holes.push(C(cx, y, r)); keep.push(...flakeWood(cx, y, r, -Math.PI / 2 + i * 0.26)); y += r + gp; if (i < 2 && gp > 7) for (const sg of [-1, 1]) holes.push(star(cx + sg * w * 0.33, y - gp / 2, Math.min(gp * 0.3, w * 0.07), 4, 0.42)); }
    return { wood, holes, keep };
  }
  // the cloud: wood from the top of the arch down to yc, with a scalloped lower edge and a moon or stars cut in it
  const yc = b.y0 + Math.min(h * 0.27, w * 0.62), nS = Math.max(3, Math.round(w / 10)), sw = w / nS, ry = sw * 0.42;
  const cl = [[b.x0 - 6, b.y0 - 6], [b.x1 + 6, b.y0 - 6], [b.x1 + 6, yc - ry]];
  for (let i = nS - 1; i >= 0; i--) cl.push(...arcPts(b.x0 + sw * (i + 0.5), yc - ry, sw / 2, ry, 0, Math.PI, 8));
  cl.push([b.x0 - 6, yc - ry]);
  wood.push(P(cl));
  const my = (b.y0 + yc - ry) / 2 + w * 0.04;
  if (kind === 'nativity') holes.push(P(starPts(8, w * 0.15, w * 0.055, cx, my + w * 0.01)));
  else if (kind === 'village') { holes.push(star(cx, my + w * 0.02, w * 0.11)); for (const s of [-1, 1]) holes.push(star(cx + s * w * 0.27, yc - ry - w * 0.1, w * 0.06, 4, 0.42)); }
  else { holes.push(moon(cx + w * 0.06, my + w * 0.03, w * 0.12)); for (const s of [-1, 1]) holes.push(star(cx + s * w * 0.3, yc - ry - w * 0.1, w * 0.055, 5, 0.45, s * 0.2)); }
  // the snowy ground
  const hy = gy - h * 0.09;
  wood.push(hills(b.x0 - 5, b.x1 + 5, hy, h * 0.012, 1.1, kind.length, gy + 6));
  const base = hy + h * 0.02;
  if (kind === 'deer' || kind === 'doe') {
    const dh = Math.min(h * 0.36, w * 0.86);
    wood.push(...pine(b.x0 + w * 0.12, base + 2, h * 0.62, w * 0.44, 6), ...pine(b.x1 - w * 0.08, base + 2, h * 0.4, w * 0.3, 5));
    wood.push(...deerSil(cx + w * 0.1, base + 0.5, dh, kind === 'doe' ? -1 : 1, kind === 'doe' ? 'doe' : 'stag'));
  } else if (kind === 'pines') {
    for (const [x, hh, ww] of [[0.12, 0.6, 0.42], [0.88, 0.52, 0.38], [0.36, 0.44, 0.36], [0.64, 0.68, 0.46], [0.5, 0.3, 0.26]]) wood.push(...pine(b.x0 + w * x, base + 2, h * hh, w * ww, 5));
  } else if (kind === 'village') {
    const c = church(b.x0 + w * 0.36, base + 1, w * 0.62, Math.min(h * 0.62, w * 1.45)), c2 = cottage(b.x0 + w * 0.0, base + 1, w * 0.42, Math.min(h * 0.3, w * 0.62), 1);
    wood.push(...c.wood, ...c2.wood, ...pine(b.x1 - w * 0.04, base + 2, h * 0.3, w * 0.2, 4)); holes.push(...c.holes, ...c2.holes);
  } else if (kind === 'nativity') {
    const s = stable(cx - w * 0.4, base + 1, w * 0.8, Math.min(h * 0.46, w * 1.05));
    wood.push(...s.wood, ...pine(b.x0 + w * 0.02, base + 2, h * 0.38, w * 0.24, 5), ...pine(b.x1 - w * 0.02, base + 2, h * 0.32, w * 0.22, 4)); holes.push(...s.holes);
  }
  return { wood, holes };
}
// a zigzag of wood between two rails (the light shows through the triangles)
function zigzag(x0, y0, x1, y1) {
  const hh = y1 - y0, n = Math.max(3, Math.round((x1 - x0) / (hh * 0.95))), pts = [];
  for (let i = 0; i <= 2 * n; i++) pts.push([x0 + (x1 - x0) * i / (2 * n), i % 2 ? y0 : y1]);
  return stroke(pts, 2.6);
}
const LANTERN_MIX = ['deer', 'village', 'pines', 'nativity', 'flakes', 'doe'];
async function doorlantern(o, ctx) {
  const { t, kerf: k } = o, S = clamp(o.size, 150, 300), parts = [], notes = [], steps = [], warnings = [];
  const a = Math.round(S * 0.3), Ao = a * SQ3 / 2, ain = f2(a - 2 * t / SQ3);
  const th = 56 * DEG, ct = Math.cos(th), st = Math.sin(th), tn = Math.tan(th);
  const Rr = clamp(a * 0.2, 10, 22), wr = clamp(Rr * 0.3, 5, 8), ws = Math.round(clamp(Rr * 0.5, 7, 12));
  const Ai0 = Ao + Math.max(3, a * 0.05), At = Math.max(Ai0 * 0.22, ws / 2 + 4), Sr = (Ai0 - At) / ct;
  const capZ = Sr * st + t * ct, h = Math.round(S - 4 * t - capZ), Zb = 2 * t, Ztp = Zb + h + t;
  const m = clamp(ain * 0.15, 8, 14), tw = clamp(ain * 0.2, 7, 16), tabX = [ain * 0.27, ain * 0.73];
  const rail = Math.max(3.5, m * 0.45), zbH = clamp(h * 0.11, 8, 20), rail2 = Math.max(3.5, m * 0.4);
  const yB1 = t + h - rail, yB0 = yB1 - zbH, yW1 = yB0 - rail2; // the zigzag band and the window bottom (piece y)
  // the door: a gap at the hinge end lets it turn; square pins on its top and bottom turn in round holes
  const g1 = 1, g2 = 0.4, wd = f2(ain - g1 - g2), wp = Math.max(t, 4), ep = wp / 2 + 1.2, rp = (Math.hypot(wp, t) + 0.4) / 2;
  const name = lines(o.name)[0] || '';
  const scenes = o.scene === 'mix' ? LANTERN_MIX : Array(6).fill(o.scene);
  const side = j => { const phi = (90 + 60 * j) * DEG; return { n: [Math.cos(phi), Math.sin(phi)], u: [Math.sin(phi), -Math.cos(phi)], ang: Math.atan2(-Math.cos(phi), Math.sin(phi)) }; };
  const dressPanel = (p, W, sc, withBand) => {
    const win = lancet(m, W - m, t + m, yW1);
    const op = cached(`dl|${sc}|${W}|${h}|${m}|${t}`, () => { const b = bboxOf([P(win)]); const s = lanternScene(sc, b); return openings([P(win)], s.wood, s.holes, { res: 10, keep: s.keep || [] }); });
    if (op) p.cut.push(op);
    p.eng.push(P(offsetPoly(win, 2.6)) + Prev(offsetPoly(win, 1.8)));
    if (withBand) { const zz = cached(`dlz|${W}|${h}|${t}`, () => openings([R(m, yB0, W - m, yB1)], zigzag(m - 1, yB0, W - m + 1, yB1), [])); if (zz) p.cut.push(zz); }
    p.res = 10;
  };
  const sideNames = ['door'];
  // five fixed sides
  for (let j = 1; j < 6; j++) {
    const p = part(`side-${j}`, `Side ${j}`, ain, h + 2 * t);
    const pts = [[0, t]];
    for (const x of tabX) pts.push([x - tw / 2, t], [x - tw / 2, 0], [x + tw / 2, 0], [x + tw / 2, t]);
    pts.push([ain, t], [ain, t + h]);
    for (const x of tabX.slice().reverse()) pts.push([x + tw / 2, t + h], [x + tw / 2, h + 2 * t], [x - tw / 2, h + 2 * t], [x - tw / 2, t + h]);
    pts.push([0, t + h]);
    p.cut.push(P(offsetPoly(pts, k / 2)));
    dressPanel(p, ain, scenes[j], true);
    sideNames.push(p.name);
    parts.push(p);
  }
  // the latch: a turn button on side 5, next to the door's free edge
  const xPeg = m / 2, yMid = t + h / 2;
  parts[4].cut.push(R(xPeg - (t + 0.2 - k) / 2, yMid - (t + 0.2 - k) / 2, xPeg + (t + 0.2 - k) / 2, yMid + (t + 0.2 - k) / 2));
  // the door
  const door = part('door', 'Door (turns on its pins)', wd, h + 2 * t, { main: true });
  {
    const y0 = t + 0.5, y1 = t + h - 0.5, px0 = ep - wp / 2, px1 = ep + wp / 2;
    const pts = [[0, y0], [px0, y0], [px0, 0], [px1, 0], [px1, y0], [wd, y0], [wd, y1], [px1, y1], [px1, h + 2 * t], [px0, h + 2 * t], [px0, y1], [0, y1]];
    door.cut.push(P(offsetPoly(pts, k / 2)));
    dressPanel(door, wd, scenes[0], !name);
    if (name) {
      door.eng.push(R(m, yB0 - 0.4, wd - m, yB0 + 0.3), R(m, yB1 - 0.3, wd - m, yB1 + 0.4));
      door.eng.push(...await words(ctx, name, o.font, { x0: m + 1.5, y0: yB0 + 1.6, x1: wd - m - 1.5, y1: yB1 - 1.6 }));
    }
  }
  parts.unshift(door);
  // plates: world x right, y to the front (the door side), centre (0, 0); a piece is the world moved by (Rc, Ap)
  const hex = Ap => { const Rc = Ap * 2 / SQ3; return { Rc, pts: Array.from({ length: 6 }, (_, j) => [Rc + Rc * Math.cos(j * Math.PI / 3), Ap + Rc * Math.sin(j * Math.PI / 3)]) }; };
  const wallSlots = (Rc, Ap) => {
    const out = [];
    for (let j = 1; j < 6; j++) { const s = side(j); for (const x of tabX) { const tau = x - ain / 2; out.push(slotAt(Rc + s.n[0] * (Ao - t / 2) + s.u[0] * tau, Ap + s.n[1] * (Ao - t / 2) + s.u[1] * tau, tw, t, s.ang, k)); } }
    const s0 = side(0), tau = -ain / 2 + g1 + ep;
    out.push(C(Rc + s0.n[0] * (Ao - t / 2) + s0.u[0] * tau, Ap + s0.n[1] * (Ao - t / 2) + s0.u[1] * tau, rp - k / 2));
    return out;
  };
  const roofSlotW = t / st + t / tn, trw = clamp(Ai0 / SQ3 * 0.55, 8, 20);
  const Apt = Ai0 + roofSlotW + 0.1 + Math.max(3.5, a * 0.05), Apb = Ao + Math.max(5, a * 0.08), Apl = Apb + 4;
  { // top plate
    const { Rc, pts } = hex(Apt), p = part('top', 'Top plate (slots for the sides and the roof)', 2 * Rc, 2 * Apt);
    p.cut.push(P(offsetPoly(pts, k / 2)), ...wallSlots(Rc, Apt));
    for (let j = 0; j < 6; j++) { const s = side(j), rc = Ai0 + roofSlotW / 2; p.cut.push(slotAt(Rc + s.n[0] * rc, Apt + s.n[1] * rc, trw, roofSlotW, s.ang, k)); }
    p.cut.push(slotAt(Rc, Apt, ws, t, 0, k));
    const vr = clamp(a * 0.05, 2.5, 4.5);
    for (let j = 0; j < 6; j++) { const ang = (30 + 60 * j) * DEG; p.cut.push(C(Rc + Math.cos(ang) * Ao * 0.46, Apt + Math.sin(ang) * Ao * 0.46, vr)); }
    parts.push(p);
  }
  { // bottom plate, with marks for the tea light ring and the door stop
    const { Rc, pts } = hex(Apb), p = part('bottom', 'Bottom plate', 2 * Rc, 2 * Apb);
    p.cut.push(P(offsetPoly(pts, k / 2)), ...wallSlots(Rc, Apb));
    p.eng.push(ring(Rc, Apb, 25.6, 0.6));
    const s0 = side(0), tau1 = ain / 2 - g2 - 2, tau0 = tau1 - 10, r1 = Ao - t - 0.6, r0 = r1 - 6;
    const q = [[tau0, r0], [tau1, r0], [tau1, r1], [tau0, r1]].map(([u, r]) => [Rc + s0.n[0] * r + s0.u[0] * u, Apb + s0.n[1] * r + s0.u[1] * u]);
    p.eng.push(P(offsetPoly(q, 0.6)) + Prev(q));
    parts.push(p);
  }
  { // plinth under the bottom plate: the door's lower pin stands on it
    const { Rc, pts } = hex(Apl), p = part('plinth', 'Plinth (glue under the bottom plate)', 2 * Rc, 2 * Apl);
    p.cut.push(P(offsetPoly(pts, k / 2)));
    p.eng.push(P(offsetPoly(pts, -1.6)) + Prev(offsetPoly(pts, -2.3)));
    parts.push(p);
  }
  // roof: six panels as the inside face of a hexagon pyramid (they meet along their inner edges), a tab each
  const hw0 = Ai0 / SQ3, hwT = At / SQ3, tabL = t / st - 0.2;
  const roofOut = [[hw0 - hwT, 0], [hw0 + hwT, 0], [2 * hw0, Sr], [0, Sr]];
  const roofCut = cached(`dlr|${S}|${t}|${k}`, () => {
    const pts = [[hw0 - hwT, 0], [hw0 + hwT, 0], [2 * hw0, Sr], [hw0 + trw / 2, Sr], [hw0 + trw / 2, Sr + tabL], [hw0 - trw / 2, Sr + tabL], [hw0 - trw / 2, Sr], [0, Sr]];
    const fy = Sr * 0.56, fr = Math.min(Sr * 0.24, (hwT + (hw0 - hwT) * fy / Sr) * 0.72), holes = [];
    const sr = Math.max(2.6, fr * 0.17);
    for (const [x, y] of [[-0.6, 0.88], [0.6, 0.88], [-0.36, 0.24], [0.36, 0.24]]) { const yy = y * Sr, xx = hw0 + x * (hwT + (hw0 - hwT) * (yy / Sr)); holes.push(star(xx, yy, sr, 4, 0.4)); }
    return [P(offsetPoly(pts, k / 2)), flakeWindow(hw0, fy, fr), ...holes];
  });
  for (let j = 0; j < 6; j++) parts.push(part(`roof-${j + 1}`, `Roof panel ${j + 1}`, 2 * hw0, Sr + tabL, { cut: roofCut.slice(), res: 10, eng: [P(offsetPoly(roofOut, -1.4)) + Prev(offsetPoly(roofOut, -2)), ring(hw0, Sr * 0.56, Math.min(Sr * 0.24, (hwT + (hw0 - hwT) * 0.56) * 0.72) + 2.4, 0.6)] }));
  // cap and ring handle
  const Acap = At + t * st + 3;
  { const { Rc, pts } = hex(Acap), p = part('cap', 'Roof cap', 2 * Rc, 2 * Acap); p.cut.push(P(offsetPoly(pts, k / 2)), slotAt(Rc, Acap, ws, t, 0, k)); p.eng.push(ring(Rc, Acap, Acap * 0.82, 0.6)); parts.push(p); }
  const stemL = f2(capZ + 2 * t - 0.3), sw = ws / 2 + 3.5, ringH = 2 * Rr, ysh = ringH + 2.5;
  {
    const a1 = Math.asin(sw / Rr), arc = [];
    for (let i = 0; i <= 40; i++) { const ang = Math.PI / 2 - a1 - (2 * Math.PI - 2 * a1) * i / 40; arc.push([Rr + Rr * Math.cos(ang), Rr + Rr * Math.sin(ang)]); }
    const pts = [...arc, [Rr - sw, ysh], [Rr - ws / 2, ysh], [Rr - ws / 2, ysh + stemL], [Rr + ws / 2, ysh + stemL], [Rr + ws / 2, ysh], [Rr + sw, ysh]];
    const p = part('ring', 'Ring handle (its stem goes through the cap into the top plate)', 2 * Rr, ysh + stemL);
    p.cut.push(P(offsetPoly(pts, k / 2)), C(Rr, Rr, Rr - wr - k / 2));
    p.eng.push(ring(Rr, Rr, Rr - wr / 2 + 0.3, 0.6));
    parts.push(p);
  }
  parts.push(part('tealight-ring', 'Tea light ring (glue on the bottom plate)', 50, 50, { cut: [C(25, 25, 25 + k / 2), C(25, 25, 19.75 - k / 2)] }));
  // small pieces: knob, turn button, its peg, the door stop
  const kd = clamp(m - 1.6, 6, 11);
  parts.push(part('knob', 'Door knob (glue on the door)', kd, kd, { cut: [C(kd / 2, kd / 2, kd / 2 + k / 2)], eng: [ring(kd / 2, kd / 2, kd * 0.36, 0.6)] }));
  const rb = (Math.SQRT2 * t + 0.4) / 2, bw = Math.max(7, 2 * rb + 4.4), bc = bw / 2 + 0.6, bOver = 6, bL = bc + xPeg + 0.577 * t + g2 + bOver;
  parts.push(part('latch', 'Turn button latch (turns on the peg, holds the door shut)', bL, bw, { cut: [roundRectD(-k / 2, -k / 2, bL + k / 2, bw + k / 2, bw / 2), C(bc, bw / 2, rb - k / 2)] }));
  { const hd = 2.4 * t, sl = 2 * t + 0.4, pts = [[0, 0], [hd, 0], [hd, t], [(hd + t) / 2, t], [(hd + t) / 2, t + sl], [(hd - t) / 2, t + sl], [(hd - t) / 2, t], [0, t]];
    parts.push(part('latch-peg', 'Peg for the latch (glue into side 5)', hd, t + sl, { cut: [P(offsetPoly(pts, k / 2))] })); }
  parts.push(part('door-stop', 'Door stop (glue on the mark inside)', 10, 6, { cut: [R(-k / 2, -k / 2, 10 + k / 2, 6 + k / 2)] }));

  // ---------- finished look ----------
  const az = 26, el = 17, cam = [Math.sin(az * DEG), Math.cos(az * DEG)];
  const W3 = (s, tau, r, z) => [s.n[0] * r + s.u[0] * tau, s.n[1] * r + s.u[1] * tau, z];
  const view = { kind: 'iso', az, el, t, faces: [] }, F = view.faces;
  { const R0 = Apl * 2 / SQ3; view.floor = Array.from({ length: 6 }, (_, j) => [R0 * Math.cos(j * Math.PI / 3), R0 * Math.sin(j * Math.PI / 3)]); }
  const plate = (name, Ap, z, shade = 0) => { const Rc = Ap * 2 / SQ3; F.push({ name, o: [-Rc, -Ap, z], u: [1, 0, 0], v: [0, 1, 0], shade }); };
  plate('plinth', Apl, t, 0.06); plate('bottom', Apb, 2 * t, -0.02);
  const dot = s => s.n[0] * cam[0] + s.n[1] * cam[1];
  const order = [0, 1, 2, 3, 4, 5].sort((i, j) => dot(side(i)) - dot(side(j)));
  for (const j of order) if (dot(side(j)) < 0) { const s = side(j); F.push({ name: sideNames[j], o: W3(s, -ain / 2, Ao - t, Ztp), u: [s.u[0], s.u[1], 0], v: [0, 0, -1], shade: 0.32, noEng: true, tint: 0.3 }); }
  F.push({ glow: 'tealight-ring', o: [-25, -25, Zb + 1.2], u: [1, 0, 0], v: [0, 1, 0] }, { name: 'tealight-ring', o: [-25, -25, Zb + t], u: [1, 0, 0], v: [0, 1, 0], shade: 0.05 });
  // the door stands open (it turns outwards about its pins)
  const psi = 48 * DEG, s0 = side(0), ax = W3(s0, -ain / 2 + g1 + ep, Ao - t / 2, 0);
  const rotv = ([x, y, z]) => [x * Math.cos(psi) - y * Math.sin(psi), x * Math.sin(psi) + y * Math.cos(psi), z];
  const rotp = p => { const q = rotv([p[0] - ax[0], p[1] - ax[1], 0]); return [ax[0] + q[0], ax[1] + q[1], p[2]]; };
  for (const j of order) if (j && dot(side(j)) >= 0) {
    const s = side(j);
    F.push({ glow: sideNames[j], o: W3(s, -ain / 2, Ao - 2.5, Ztp), u: [s.u[0], s.u[1], 0], v: [0, 0, -1] });
    F.push({ name: sideNames[j], o: W3(s, -ain / 2, Ao, Ztp), u: [s.u[0], s.u[1], 0], v: [0, 0, -1], shade: j === 1 ? 0.18 : 0.08 });
    if (j === 5) F.push({ name: 'latch', o: W3(s, -ain / 2 + xPeg + bw / 2, Ao + t, Zb + h / 2 - bc), u: [0, 0, 1], v: [-s.u[0], -s.u[1], 0], shade: -0.04 });
  }
  const du = rotv([s0.u[0], s0.u[1], 0]), dn = rotv([s0.n[0], s0.n[1], 0]), dO = rotp(W3(s0, -ain / 2 + g1, Ao, Ztp));
  F.push({ name: 'door', o: dO, u: du, v: [0, 0, -1], shade: 0.04 });
  const kc = [dO[0] + du[0] * (wd - m / 2) + dn[0] * t, dO[1] + du[1] * (wd - m / 2) + dn[1] * t, Zb + h / 2];
  F.push({ name: 'knob', o: [kc[0] - du[0] * kd / 2, kc[1] - du[1] * kd / 2, kc[2] + kd / 2], u: du, v: [0, 0, -1], shade: -0.06 });
  plate('top', Apt, Ztp, -0.03);
  const roofFace = (j, back) => { const s = side(j), N = [s.n[0] * st, s.n[1] * st, ct], ri = Ai0 - Sr * ct;
    return { name: `roof-${j + 1}`, o: [s.n[0] * ri - s.u[0] * hw0 + N[0] * t, s.n[1] * ri - s.u[1] * hw0 + N[1] * t, Ztp + Sr * st + N[2] * t], u: [s.u[0], s.u[1], 0], v: [s.n[0] * ct, s.n[1] * ct, -st], ...(back ? { shade: 0.35, noEng: true } : { shade: dot(s) > 0.5 ? 0 : 0.12 }) }; };
  for (const j of order) if (dot(side(j)) < 0) F.push(roofFace(j, true));
  for (const j of order) if (dot(side(j)) >= 0) F.push(roofFace(j, false));
  plate('cap', Acap, Ztp + capZ + t, -0.05);
  F.push({ name: 'ring', o: [-Rr, 0, Ztp + capZ + t + ysh], u: [1, 0, 0], v: [0, 0, -1], clip: [-1, -1, 2 * Rr + 1, ysh] });

  const H = Ztp + capZ + t;
  notes.push(`Lantern ${Math.round(H)} mm high (${Math.round(H + ringH + 2.5)} mm with the ring), ${Math.round(2 * Apt)} mm across the roof. Tabs and slots fit ${t} mm wood (kerf ${k} mm).`);
  notes.push('The door turns on two square pins in round holes in the top and bottom plates; the turn button on the next side keeps it shut.');
  notes.push('Use a battery tea light. Tracing paper or baking paper glued behind the windows gives a soft glow.');
  steps.push('Engrave, then cut all pieces.',
    'Glue the plinth under the bottom plate (centred), then glue the tea light ring and the door stop on the marks.',
    'Push the bottom tabs of sides 1 to 5 into the slots of the bottom plate. Stand the door in its place with its lower pin in the round hole.',
    'Put the top plate on: the top tabs go into its slots and the door\'s upper pin into its round hole. Glue the sides (not the door); the door must turn freely.',
    'Push the tab of each roof panel into the slanted slots round the top plate edge; the panels lean in and meet. Glue them along their edges.',
    'Push the ring\'s stem through the cap, lay the cap on the roof top and push the stem on into the slot in the top plate. Glue the cap.',
    'Glue the knob on the door. Glue the peg into the square hole in side 5 with the turn button on it, so the button turns over the door edge.');
  return { parts, notes, steps, warnings, view, sizeText: `Door lantern <b>${Math.round(2 * Apt)} × ${Math.round(H)} mm</b>, ${t} mm wood` };
}

// ================= GINGERBREAD HOUSES =================
// a corner joint between a gable and a side wall, from z = 0 up to zsh: [z0, z1, gable owns it]; the gable owns the
// bottom piece and (above zsh) the top, the side wall the piece just under zsh
function cornerSegs(zsh, t) {
  let n = Math.max(2, Math.round(zsh / (2.6 * t))); if (n % 2) n++;
  return Array.from({ length: n }, (_, i) => [zsh * i / n, zsh * (i + 1) / n, i % 2 === 0]);
}
// candy canes: two canes making a heart in a round window (wood), stripes engraved
function candyHeart(cx, cy, r) {
  const w = Math.max(3, r * 0.13), wood = [], eng = [];
  for (const s of [-1, 1]) {
    const tip = [cx, cy + r * 0.66], top = [cx + s * r * 0.5, cy - r * 0.12], hc = [cx + s * r * 0.25, cy - r * 0.12], hr = r * 0.25;
    const hook = arcPts(hc[0], hc[1], hr, hr, s > 0 ? 0 : Math.PI, s > 0 ? -Math.PI : 2 * Math.PI, 12);
    const path = [[cx, cy + r + 2], tip, top, ...hook.slice(1)];
    wood.push(...stroke(path, w));
    // stripes along the cane
    let acc = 0;
    for (let i = 0; i + 1 < path.length; i++) {
      const [x0, y0] = path[i], [x1, y1] = path[i + 1], L = Math.hypot(x1 - x0, y1 - y0); if (i === 0) { acc += L; continue; }
      const ux = (x1 - x0) / L, uy = (y1 - y0) / L;
      for (let d = (3.6 - acc % 3.6) % 3.6; d < L; d += 3.6) {
        const px = x0 + ux * d, py = y0 + uy * d, nx = -uy, ny = ux, a = w * 0.42;
        eng.push(P([[px + nx * a - ux * 0.5, py + ny * a - uy * 0.5], [px + nx * a + ux * 0.9, py + ny * a + uy * 0.9], [px - nx * a + ux * 0.1, py - ny * a + uy * 0.1], [px - nx * a - ux * 1.3, py - ny * a - uy * 1.3]]));
      }
      acc += L;
    }
  }
  wood.push(...stroke([[cx, cy - r - 2], [cx, cy - r * 0.14]], w * 0.8));
  return { wood, eng };
}
// a round window with icing brackets on both sides (y down): { holes, eng }
function roundWins(cx, cy, d, n = 2) {
  const gap = Math.max(2.6, d * 0.22), W = n * d + (n - 1) * gap, holes = [], eng = [];
  for (let i = 0; i < n; i++) { const x = cx - W / 2 + d / 2 + i * (d + gap); holes.push(C(x, cy, d / 2)); eng.push(ring(x, cy, d / 2 + 1.6, 0.6)); }
  for (const s of [-1, 1]) {
    const x = cx + s * (W / 2 + 3.4), hh = d * 0.62;
    eng.push(R(x - 0.5, cy - hh, x + 0.5, cy + hh));
    for (let j = 0; j < 4; j++) eng.push(C(x + s * 1.1, cy - hh + hh * 2 * (j + 0.5) / 4, 0.95));
  }
  return { holes, eng, w: W + 2 * 4.6 };
}
// one house: walls, roof, chimney (and its base plate unless a shared one is made). sp: W, Hw, D, al (pitch),
// style 1 | 2, roof, side, base, light, name, pre / lab (names for a village), x0 (where it stands on a shared base)
async function house(o, ctx, sp) {
  const { t, kerf: k } = o, { W, Hw, D, al, style } = sp, ta = Math.tan(al), ca = Math.cos(al), sa = Math.sin(al);
  const pre = sp.pre || '', lab = sp.lab || '', parts = [];
  const S = (W / 2) / ca, G = (W / 2) * ta, ztop = Hw + G;
  const e = clamp(W * 0.04, 2.5, 6), sh = e * ta + 3.5, zsh = Hw - sh;
  const ovS = Math.max(clamp(W * 0.08, 5, 14), e / ca + 3), ovD = clamp(W * 0.07, 4, 12), ext = t / Math.sin(2 * al);
  const tl = clamp(0.13 * S, 6, 16), sAt = [0.3 * S, 0.72 * S];
  const tbw = clamp(W * 0.16, 6, 18), sbw = clamp(D * 0.16, 6, 18);
  const X = x => x + e, Y = z => ztop - z;
  const segs = cornerSegs(zsh, t);
  // gable outline (world x, z), bottom: { tabs: [xc], notches: [[xc, w, h]] }
  const gablePts = (tabs, notches) => {
    const L = [];
    for (const [z0, z1, g] of segs) { const x = g ? 0 : t; L.push([x, z0], [x, z1]); }
    L.push([-e, zsh], [-e, Hw - e * ta]);
    const at = s => [s * ca, Hw + s * sa], nr = [-sa, ca];
    for (const s of sAt) { const p0 = at(s - tl / 2), p1 = at(s + tl / 2); L.push(p0, [p0[0] + nr[0] * t, p0[1] + nr[1] * t], [p1[0] + nr[0] * t, p1[1] + nr[1] * t], p1); }
    L.push([W / 2, Hw + G]);
    const Rt = L.slice(0, -1).reverse().map(([x, z]) => [W - x, z]);
    const B = [], items = [...tabs.map(xc => ({ x0: xc - tbw / 2, x1: xc + tbw / 2, tab: true })), ...notches.map(([xc, w, hh]) => ({ x0: xc - w / 2, x1: xc + w / 2, hh }))].sort((p, q) => q.x0 - p.x0);
    for (const it of items) {
      if (it.tab) B.push([it.x1, 0], [it.x1, -t], [it.x0, -t], [it.x0, 0]);
      else { const r = (it.x1 - it.x0) / 2, xc = (it.x0 + it.x1) / 2; B.push([it.x1, 0], ...arcPts(xc, it.hh - r, r, r, 0, Math.PI, 16), [it.x0, 0]); }
    }
    return dedupe([...L, ...Rt, ...B]).map(([x, z]) => [X(x), Y(z)]);
  };
  const tabsFor = (notchW) => { const xc = Math.max(t + 2.5 + tbw / 2, W * 0.22); if (!sp.base) return []; if (notchW && xc + tbw / 2 > W / 2 - notchW / 2 - 2.5) return []; return [xc, W - xc]; };
  const gw = W + 2 * e, gh = ztop + (sp.base ? t : 0);
  // icing along the roof edge on a gable: a dotted (1) or scalloped (2) line a little under the slope
  const icing = () => {
    const out = [], off = 3.2, n = Math.max(4, Math.round(S / 4.2));
    for (const s of [-1, 1]) {
      const p = u => { const x = u * (W / 2 + e * 0.6) - e * 0.6, z = Hw + (x) * ta - off / ca; return s < 0 ? [X(x), Y(z)] : [X(W - x), Y(z)]; };
      if (style === 2) { const pts = []; for (let i = 0; i <= n * 6; i++) { const u = 0.06 + 0.88 * i / (n * 6), [x, y] = p(u); pts.push([x, y + 1.3 * Math.abs(Math.sin(Math.PI * i / 6))]); } out.push(...stroke(pts, 0.7)); }
      else for (let i = 0; i <= n; i++) { const [x, y] = p(0.06 + 0.88 * i / n); out.push(C(x, y, 0.75)); }
    }
    return out;
  };
  // ---- front ----
  const name = sp.name || '';
  const front = part(`${pre}front`, `${lab}Front wall`, gw, gh, { main: !pre || sp.main });
  const nW = 42, nH = 32, light = sp.light && W >= nW + 2 * t + 10 && Hw > nH + 14;
  const back = part(`${pre}back`, `${lab}Back wall${light ? ' (tea light opening)' : ''}`, gw, gh);
  const plaque = async (p, cx, z0, pw, ph) => {
    const y0 = Y(z0 + ph), x0 = cx - pw / 2;
    p.eng.push(roundRectD(X(x0), y0, X(x0 + pw), y0 + ph, Math.min(3, ph / 3)) + Prev(offsetPoly([[X(x0) + 1, y0 + 1], [X(x0 + pw) - 1, y0 + 1], [X(x0 + pw) - 1, y0 + ph - 1], [X(x0) + 1, y0 + ph - 1]], 0)));
    if (style === 2) p.eng.push(...scallopLine(X(x0) + 1.5, X(x0 + pw) - 1.5, y0 + ph + 0.4, 1.4, 0.6));
    p.eng.push(...await words(ctx, name, o.font, { x0: X(x0) + 2.4, y0: y0 + 1.9, x1: X(x0 + pw) - 2.4, y1: y0 + ph - 1.9 }));
  };
  const inGable = (x0, x1, zt, mg = 4) => zt <= Hw + Math.min(x0, W - x1) * ta - mg / ca; // a window top stays clear of the slopes
  if (style === 1) {
    const dw = clamp(W * 0.22, 14, 36), dh = clamp(Hw * 0.38, 22, 64);
    front.cut.push(P(offsetPoly(gablePts(tabsFor(0), [[W / 2, dw, dh]]), k / 2)));
    front.eng.push(archBand(X(W / 2), Y(0) + 0.01, dw, dh, 1.4, 2.6));
    for (const s of [-1, 1]) front.eng.push(R(X(W / 2 + s * (dw / 2 + 1.4)) - 2.2, Y(0) - 1.2, X(W / 2 + s * (dw / 2 + 1.4)) + 2.2, Y(0)));
    let z = dh + 3.5;
    const hs = clamp(W * 0.13, 8, 20);
    if (name) { const ph = clamp(W * 0.1, 8, 16); await plaque(front, W / 2, z, Math.min(W * 0.62, W - 2 * t - 10), ph); z += ph + 4; }
    else { front.cut.push(P(heartPts(X(W / 2), Y(z + hs * 0.48), hs))); z += hs + 4; }
    // windows in two columns, arched and square in turn, up into the gable while they fit
    const ws = clamp(W * 0.19, 10, 30), wh = ws * 1.2, gap = Math.max(5, ws * 0.3), atticZ = Hw + G * 0.34, aw = ws * 0.4, ah = ws * 0.66;
    let row = 0;
    for (; ; row++) {
      const z0 = z + row * (wh + gap), z1 = z0 + wh, x0 = W * 0.27 - ws / 2, x1 = W * 0.27 + ws / 2;
      if (z1 > atticZ - ah / 2 - 4 || !inGable(x0, x1, z1)) break;
      for (const xc of [W * 0.27, W * 0.73]) {
        const arched = (row + (xc < W / 2 ? 0 : 1)) % 2 === 0;
        front.cut.push(...(arched ? archPanes(X(xc), Y(z1), ws, wh) : pane(X(xc), Y((z0 + z1) / 2), ws, wh)));
        front.eng.push(...scallopLine(X(xc - ws / 2 - 1.5), X(xc + ws / 2 + 1.5), Y(z0) + 2.2, 1.2, 0.6));
      }
    }
    if (!row && W > 3 * dw) for (const xc of [W * 0.2, W * 0.8]) front.cut.push(...pane(X(xc), Y(dh * 0.6), Math.min(ws, W * 0.16), Math.min(wh, dh * 0.6)));
    if (name && row >= 1 && W * 0.46 - ws > hs + 4) front.cut.push(P(heartPts(X(W / 2), Y(z + wh / 2), Math.min(hs, W * 0.46 - ws - 4))));
    for (const s of [-1, 1]) front.cut.push(P(archPts(X(W / 2 + s * (aw / 2 + 1.5)), Y(atticZ - ah / 2), aw, ah)));
    front.eng.push(...icing());
  } else {
    const dw = clamp(W * 0.24, 16, 36), dh = clamp(Hw * 0.6, 24, 64);
    front.cut.push(P(offsetPoly(gablePts(tabsFor(0), []), k / 2)));
    // the door: engraved planks and knob, an icing frame, candy pillars
    const door = archPts(X(W / 2), Y(0), dw, dh);
    front.eng.push(P(door) + Prev(offsetPoly(door, -1.1)));
    for (let i = 1; i < 4; i++) { const x = X(W / 2 - dw / 2 + dw * i / 4); front.eng.push(R(x - 0.3, Y(dh) + dw * 0.3, x + 0.3, Y(0) - 1.5)); }
    front.eng.push(C(X(W / 2 + dw * 0.3), Y(dh * 0.42), Math.max(0.9, dw * 0.04)));
    const fr = archPts(X(W / 2), Y(0), dw, dh, 2.6);
    for (let i = 1; i < fr.length - 1; i++) front.eng.push(C(fr[i][0], fr[i][1], 0.7));
    for (const s of [-1, 1]) {
      const x = X(W / 2 + s * (dw / 2 + 5.5)), y0 = Y(dh * 0.86), y1 = Y(0) - 0.5, pw = 2.4;
      front.eng.push(R(x - pw, y0, x + pw, y0 + 0.6), R(x - pw, y1 - 0.6, x + pw, y1), R(x - pw, y0, x - pw + 0.6, y1), R(x + pw - 0.6, y0, x + pw, y1));
      for (let y = y0 + 2; y < y1 - 2; y += 3) front.eng.push(P([[x - pw + 0.6, y + 1.6], [x + pw - 0.6, y], [x + pw - 0.6, y + 1], [x - pw + 0.6, y + 2.6]]));
      front.eng.push(C(x, y0 - 1.6, 1.2));
    }
    let z = dh + 3.5;
    if (name) { const ph = clamp(W * 0.1, 8, 15); await plaque(front, W / 2, z, Math.min(W * 0.6, W - 2 * t - 10), ph); z += ph + 3; }
    else front.eng.push(...scallopLine(X(W / 2 - dw / 2 - 8), X(W / 2 + dw / 2 + 8), Y(z), 1.6, 0.7));
    const d = clamp(W * 0.1, 7, 14);
    if (W / 2 - dw / 2 - 9 > d + 9) for (const s of [-1, 1]) { const r = roundWins(X(W / 2 + s * (W / 4 + dw / 8 + 2.5)), Y(Hw * 0.52), d * 0.95, 1); front.cut.push(...r.holes); front.eng.push(...r.eng); }
    const gz = Math.max(z + d / 2 + 4, Hw + G * 0.26);
    if (inGable(W / 2 - d - 7, W / 2 + d + 7, gz + d / 2)) { const r = roundWins(X(W / 2), Y(gz), d, 2); front.cut.push(...r.holes); front.eng.push(...r.eng); }
    const hz = Hw + G * 0.62, hs = clamp(W * 0.09, 6, 14);
    if (hz - hs / 2 > gz + d / 2 + 4) front.cut.push(P(heartPts(X(W / 2), Y(hz), hs)));
    front.eng.push(...icing());
  }
  // ---- back: the tea light opening (or windows) ----
  {
    back.cut.push(P(offsetPoly(gablePts(tabsFor(light ? nW : 0), light ? [[W / 2, nW, nH]] : []), k / 2)));
    if (light) back.eng.push(archBand(X(W / 2), Y(0) + 0.01, nW, nH, 1.4, 2.4));
    const z0 = light ? nH + 6 : Hw * 0.3, ws = clamp(W * 0.17, 10, 26);
    if (style === 1) {
      const wh = ws * 1.15;
      if (z0 + wh < Hw + 4) for (const xc of [W * 0.27, W * 0.73]) back.cut.push(...pane(X(xc), Y(z0 + wh / 2), ws, wh));
      if (!light && z0 + wh * 2 + 6 < Hw) for (const xc of [W * 0.27, W * 0.73]) back.cut.push(...pane(X(xc), Y(z0 + wh * 1.5 + 6), ws, wh));
      back.cut.push(P(heartPts(X(W / 2), Y(Hw + G * 0.36), clamp(W * 0.13, 8, 20))));
    } else {
      const d = clamp(W * 0.1, 7, 14), zz = Math.max(z0 + d / 2, Hw * 0.55);
      if (zz + d / 2 < Hw + 2) for (const s of [-1, 1]) { const r = roundWins(X(W / 2 + s * W * 0.27), Y(zz), d * 0.95, 1); back.cut.push(...r.holes); back.eng.push(...r.eng); }
      const r = roundWins(X(W / 2), Y(Hw + G * 0.3), d, 2); back.cut.push(...r.holes); back.eng.push(...r.eng);
    }
    back.eng.push(...icing());
  }
  parts.push(front, back);
  // ---- side walls ----
  const sidePts = () => {
    const pts = [[t, 0]], endX = (g, left) => (g ? t : 0) * (left ? 1 : -1) + (left ? 0 : D);
    pts.length = 0;
    // left end, top to bottom (piece y = Hw - z); above zsh the gable owns the corner
    pts.push([t, 0], [t, Hw - zsh]);
    for (const [z0, z1, g] of segs.slice().reverse()) { const x = endX(g, true); pts.push([x, Hw - z1], [x, Hw - z0]); }
    if (sp.base) for (const xc of [D * 0.27, D * 0.73]) pts.push([xc - sbw / 2, Hw], [xc - sbw / 2, Hw + t], [xc + sbw / 2, Hw + t], [xc + sbw / 2, Hw]);
    for (const [z0, z1, g] of segs) { const x = endX(g, false); pts.push([x, Hw - z0], [x, Hw - z1]); }
    pts.push([D - t, Hw - zsh], [D - t, 0]);
    return dedupe(pts);
  };
  for (const sd of ['left', 'right']) {
    const p = part(`${pre}side-${sd}`, `${lab}Side wall (${sd})`, D, Hw + (sp.base ? t : 0), { res: 10 });
    p.cut.push(P(offsetPoly(sidePts(), k / 2)));
    const x0 = t + 3.5, x1 = D - t - 3.5, y0 = 4, y1 = Hw - 4, cx = D / 2, cy = Hw * 0.5;
    if (sp.side === 'snowflake') {
      const r = Math.min(x1 - x0, y1 - y0) * 0.42;
      p.cut.push(flakeWindow(cx, cy, r));
      p.eng.push(ring(cx, cy, r + 2.4, 1.2));
      for (let i = 0; i < 12; i++) { const a2 = i * Math.PI / 6; p.eng.push(C(cx + Math.cos(a2) * (r + 5), cy + Math.sin(a2) * (r + 5), 0.8)); }
    } else if (sp.side === 'candy') {
      const r = Math.min(x1 - x0, y1 - y0) * 0.4, c = candyHeart(cx, cy, r);
      p.cut.push(cached(`gc|${D}|${Hw}|${t}`, () => openings([C(cx, cy, r)], c.wood, [], { res: 12 })));
      p.eng.push(...c.eng, ring(cx, cy, r + 2.4, 1.2));
      for (let i = 0; i < 8; i++) { const a2 = i * Math.PI / 4 + Math.PI / 8; p.eng.push(C(cx + Math.cos(a2) * (r + 5), cy + Math.sin(a2) * (r + 5), 0.9)); }
    } else if (style === 1) {
      const ws = clamp(Math.min(D * 0.24, Hw * 0.34), 9, 28), wh = ws * 1.15;
      for (const xc of [D * 0.3, D * 0.7]) {
        p.cut.push(...pane(xc, cy, ws, wh));
        p.eng.push(R(xc - ws / 2 - 1.6, cy - wh / 2 - 1.6, xc + ws / 2 + 1.6, cy + wh / 2 + 1.6) + Prev([[xc - ws / 2 - 0.9, cy - wh / 2 - 0.9], [xc + ws / 2 + 0.9, cy - wh / 2 - 0.9], [xc + ws / 2 + 0.9, cy + wh / 2 + 0.9], [xc - ws / 2 - 0.9, cy + wh / 2 + 0.9]]));
        for (const s of [-1, 1]) { const sx = xc + s * (ws / 2 + 2.2 + ws * 0.17); p.eng.push(R(sx - ws * 0.17, cy - wh / 2, sx + ws * 0.17, cy + wh / 2) + Prev([[sx - ws * 0.17 + 0.6, cy - wh / 2 + 0.6], [sx + ws * 0.17 - 0.6, cy - wh / 2 + 0.6], [sx + ws * 0.17 - 0.6, cy + wh / 2 - 0.6], [sx - ws * 0.17 + 0.6, cy + wh / 2 - 0.6]]), R(sx - ws * 0.12, cy - 0.3, sx + ws * 0.12, cy + 0.3)); }
        p.eng.push(...scallopLine(xc - ws / 2 - 2, xc + ws / 2 + 2, cy + wh / 2 + 2.4, 1.3, 0.6));
      }
    } else {
      const d = clamp(Math.min(D * 0.14, Hw * 0.22), 7, 16), r = roundWins(cx, cy, d, 2);
      p.cut.push(...r.holes); p.eng.push(...r.eng, ...scallopLine(cx - r.w / 2, cx + r.w / 2, cy + d / 2 + 4, 1.4, 0.6));
    }
    p.eng.push(...scallopLine(t + 1, D - t - 1, 1.6, 1.5, 0.7));
    parts.push(p);
  }
  // ---- roof panels: lie on the slopes, the gable tabs go through their slots ----
  const RL = D + 2 * ovD;
  for (const i of [1, 2]) {
    const ex = i === 1 ? ext : 0, RW = ex + S + ovS;
    const p = part(`${pre}roof-${i}`, `${lab}${i === 1 ? 'Roof 1 (reaches over the ridge)' : 'Roof 2'}`, RL, RW, { res: 10 });
    // eave edge: straight, scalloped icing or icicles
    const eave = [];
    if (sp.roof === 'snow') { const n = Math.max(5, Math.round(RL / 6)), w = RL / n; for (let j = 0; j < n; j++) { const l = 2.6 + 3.4 * (((j * 7) % 5) / 4); eave.push([RL - w * j, RW], [RL - w * (j + 0.5) + w * 0.12, RW + l], [RL - w * (j + 0.5) - w * 0.12, RW + l], [RL - w * (j + 1), RW]); } }
    else if (style === 2) { const n = Math.max(4, Math.round(RL / 9)), w = RL / n; for (let j = n - 1; j >= 0; j--) eave.push(...arcPts(w * (j + 0.5), RW, w / 2, w * 0.34, 0, Math.PI, 10)); }
    const pts = dedupe([[0, 0], [RL, 0], [RL, RW], ...eave, [0, RW]]);
    p.h = f2(RW + (sp.roof === 'snow' ? 6.2 : style === 2 ? RL / Math.max(4, Math.round(RL / 9)) * 0.34 : 0));
    p.cut.push(P(offsetPoly(pts, k / 2)));
    const slotX = [ovD + t / 2, ovD + D - t / 2], slotY = sAt.map(s => ex + S - s);
    for (const x of slotX) for (const y of slotY) p.cut.push(slotAt(x, y, tl, t, Math.PI / 2, k));
    const nearSlot = (x, y, mg) => slotX.some(sx => Math.abs(x - sx) < t / 2 + mg) && slotY.some(sy => Math.abs(y - sy) < tl / 2 + mg);
    if (sp.roof === 'tiles') {
      const rh = clamp(RW / 7, 5, 11), aw = rh * 1.25;
      for (let y = ex + rh * 0.9, row = 0; y < RW - 1.5; y += rh, row++) {
        for (let x = (row % 2 ? aw / 2 : 0); x < RL; x += aw) {
          const x0 = Math.max(1.2, x), x1 = Math.min(RL - 1.2, x + aw); if (x1 - x0 < aw * 0.4) continue;
          if (nearSlot((x0 + x1) / 2, y - rh * 0.3, aw / 2 + 1.5)) continue;
          p.eng.push(...stroke(arcPts((x + x + aw) / 2, y - rh * 0.55, aw / 2, rh * 0.55, Math.PI, 0, 10).filter(([px]) => px >= x0 && px <= x1), 0.6));
        }
      }
    } else if (sp.roof === 'snow') {
      const pts2 = []; for (let j = 0; j <= 80; j++) { const x = 1.5 + (RL - 3) * j / 80; pts2.push([x, RW - 6.5 - 1.6 * Math.abs(Math.sin(j / 80 * Math.PI * Math.round(RL / 9))) - 0.6 * Math.sin(j / 80 * Math.PI * 23 + i)]); }
      p.eng.push(...stroke(pts2, 0.7));
      for (let j = 0; j < 22; j++) { const x = 5 + ((j * 37) % 97) / 97 * (RL - 10), y = ex + 4 + ((j * 53) % 89) / 89 * (RW - ex - 16), r = 1.3 + (j % 3) * 0.5; if (nearSlot(x, y, r + 2)) continue; for (let q = 0; q < 3; q++) { const a2 = q * Math.PI / 3 + j; p.eng.push(...stroke([[x - Math.cos(a2) * r, y - Math.sin(a2) * r], [x + Math.cos(a2) * r, y + Math.sin(a2) * r]], 0.4)); } }
    } else p.eng.push(R(2, RW - 2.6, RL - 2, RW - 2), R(2, ex + 2, RL - 2, ex + 2.6));
    parts.push(p);
  }
  // ---- chimney: four little pieces glued on roof 2 ----
  const cw = clamp(W * 0.16, 10, 26), cd = clamp(D * 0.18, 10, 24), cx0 = W / 2 + W * 0.15, cy0 = D * 0.32;
  const zt = x => Hw + (W - x) * ta + t / ca, zct = zt(W / 2) + clamp(W * 0.05, 3, 9);
  const bricks = (p, w, hh) => { for (let y = 3, r = 0; y < hh - 1; y += 3.2, r++) { p.eng.push(R(0.8, y - 0.25, w - 0.8, y + 0.25)); for (let x = (r % 2 ? 2.2 : 4.4); x < w - 1.5; x += 4.4) p.eng.push(R(x - 0.25, y - 2.9, x + 0.25, y - 0.3)); } p.eng.push(R(0, 0, w, 1.6)); };
  for (const which of ['front', 'back']) {
    const hl = zct - zt(cx0), hr = zct - zt(cx0 + cw), p = part(`${pre}chimney-${which}`, `${lab}Chimney ${which}`, cw, hr);
    p.cut.push(P(offsetPoly([[0, 0], [cw, 0], [cw, hr], [0, hl]], k / 2)));
    if (which === 'front') bricks(p, cw, hl);
    parts.push(p);
  }
  for (const [which, x] of [['left', cx0], ['right', cx0 + cw - t]]) {
    const hh = zct - zt(x), w = cd - 2 * t, p = part(`${pre}chimney-${which}`, `${lab}Chimney ${which} side`, w, hh);
    p.cut.push(R(-k / 2, -k / 2, w + k / 2, hh + k / 2));
    if (which === 'right') bricks(p, w, hh);
    parts.push(p);
  }
  // ---- what the base needs: slots (world x, y) and a mark for the tea light ----
  const baseSlots = [];
  if (sp.base) {
    for (const xc of tabsFor(0)) baseSlots.push([xc, D - t / 2, tbw, 0]);
    for (const xc of tabsFor(light ? nW : 0)) baseSlots.push([xc, t / 2, tbw, 0]);
    for (const yc of [D * 0.27, D * 0.73]) baseSlots.push([t / 2, yc, sbw, Math.PI / 2], [W - t / 2, yc, sbw, Math.PI / 2]);
  }
  // ---- finished look (house at x0 on the floor z = 0), far pieces first ----
  const x0 = sp.x0 || 0, nm = s => pre + s;
  const faces = [
    { name: nm('back'), o: [x0 + W + e, t, ztop], u: [-1, 0, 0], v: [0, 0, -1], shade: 0.3, noEng: true, tint: 0.35 },
    { name: nm('side-left'), o: [x0 + t, 0, Hw], u: [0, 1, 0], v: [0, 0, -1], shade: 0.36, noEng: true, tint: 0.3 },
    { name: nm('roof-1'), o: [x0 + W / 2 + ext * ca - t * sa, -ovD, ztop + ext * sa + t * ca], u: [0, 1, 0], v: [-ca, 0, -sa], shade: 0.4, noEng: true },
    { glow: nm('front'), o: [x0 - e, D - 2.5, ztop], u: [1, 0, 0], v: [0, 0, -1] },
    { glow: nm('side-right'), o: [x0 + W - 2.5, D, Hw], u: [0, -1, 0], v: [0, 0, -1] },
    { name: nm('side-right'), o: [x0 + W, D, Hw], u: [0, -1, 0], v: [0, 0, -1], shade: 0.16 },
    { name: nm('front'), o: [x0 - e, D, ztop], u: [1, 0, 0], v: [0, 0, -1] },
    { name: nm('roof-2'), o: [x0 + W / 2 + t * sa, D + ovD, ztop + t * ca], u: [0, -1, 0], v: [ca, 0, -sa], shade: 0.05 },
    { name: nm('chimney-right'), o: [x0 + cx0 + cw, cy0 + cd / 2 - t, zct], u: [0, -1, 0], v: [0, 0, -1], shade: 0.2 },
    { name: nm('chimney-front'), o: [x0 + cx0, cy0 + cd / 2, zct], u: [1, 0, 0], v: [0, 0, -1], shade: 0.02 },
  ];
  return { parts, baseSlots, faces, W, D, Hw, H: ztop, e, ovD, light };
}
// the base plate under one house or a row of them: houses [{ hs, x0 }], margins
function basePlate(o, houses, name, label, style) {
  const { t, kerf: k } = o, W = Math.max(...houses.map(q => q.x0 + q.hs.W)), D = Math.max(...houses.map(q => q.hs.D));
  const bm = clamp(houses[0].hs.W * 0.12, 8, 16), bf = bm + clamp(D * 0.12, 4, 12);
  const BW = W + 2 * bm, BH = D + bm + bf, p = part(name, label, BW, BH);
  if (style === 2) {
    const n = Math.max(6, Math.round(BW / 10)), m2 = Math.max(4, Math.round(BH / 10)), w = BW / n, h2 = BH / m2, sd = 1.8, pts = [];
    for (let i = 0; i < n; i++) pts.push(...arcPts(w * (i + 0.5), sd, w / 2, sd, Math.PI, 2 * Math.PI, 6));
    for (let i = 0; i < m2; i++) pts.push(...arcPts(BW - sd, h2 * (i + 0.5), sd, h2 / 2, -Math.PI / 2, Math.PI / 2, 6));
    for (let i = n - 1; i >= 0; i--) pts.push(...arcPts(w * (i + 0.5), BH - sd, w / 2, sd, 0, Math.PI, 6));
    for (let i = m2 - 1; i >= 0; i--) pts.push(...arcPts(sd, h2 * (i + 0.5), sd, h2 / 2, Math.PI / 2, 1.5 * Math.PI, 6));
    p.cut.push(P(offsetPoly(dedupe(pts), k / 2)));
    p.eng.push(roundRectD(4, 4, BW - 4, BH - 4, 5) + Prev(offsetPoly([[4.6, 4.6], [BW - 4.6, 4.6], [BW - 4.6, BH - 4.6], [4.6, BH - 4.6]], 0)));
  } else {
    p.cut.push(roundRectD(-k / 2, -k / 2, BW + k / 2, BH + k / 2, 6));
    for (let x = 6; x < BW - 4; x += 5.5) for (const y of [3.6, BH - 3.6]) p.eng.push(C(x, y, 0.8));
    for (let y = 9; y < BH - 7; y += 5.5) for (const x of [3.6, BW - 3.6]) p.eng.push(C(x, y, 0.8));
  }
  for (const { hs, x0 } of houses) {
    for (const [x, y, len, a] of hs.baseSlots) p.cut.push(slotAt(bm + x0 + x, bm + y, len, t, a, k));
    if (hs.light) p.eng.push(ring(bm + x0 + hs.W / 2, bm + hs.D / 2, 20, 0.6));
    // stepping stones from the door
    const sx = bm + x0 + hs.W / 2, y0 = bm + hs.D + 2.5, n = Math.max(1, Math.floor((bf - 4) / 5.5));
    for (let i = 0; i < n; i++) { const yy = y0 + 2 + i * 5.5; if (yy + 2 < BH - 5) p.eng.push(E(sx + (i % 2 ? 2 : -2), yy, Math.min(4.2, hs.W * 0.05), 1.8) + Prev(arcPts(sx + (i % 2 ? 2 : -2), yy, Math.min(4.2, hs.W * 0.05) - 0.6, 1.2, 0, 2 * Math.PI, 20).slice(0, -1))); }
  }
  return { p, bm, BW, BH };
}
const GINGER = {
  ginger1: { al: 55, style: 1 },
  ginger2: { al: 50, style: 2 },
};
async function ginger(o, ctx) {
  const g = GINGER[o.kind], W = Math.round(clamp(o.size, 70, 200)), Hw = Math.round(clamp(o.height, 50, 220)), D = Math.round(W * 0.8);
  const hs = await house(o, ctx, { W, Hw, D, al: g.al * DEG, style: g.style, roof: o.roof, side: o.side, base: o.base, light: o.light, name: lines(o.name)[0] || '' });
  const parts = hs.parts, notes = [], steps = [], warnings = [];
  const view = { kind: 'iso', az: 30, el: 22, t: o.t, faces: [] };
  let bp = null;
  if (o.base) {
    bp = basePlate(o, [{ hs, x0: 0 }], 'base', 'Base plate (slots for the walls)', g.style);
    parts.push(bp.p);
    view.faces.push({ name: 'base', o: [-bp.bm, -bp.bm, 0], u: [1, 0, 0], v: [0, 1, 0], shade: -0.02 });
    view.floor = [[-bp.bm, -bp.bm], [W + bp.bm, -bp.bm], [W + bp.bm, bp.BH - bp.bm], [-bp.bm, bp.BH - bp.bm]];
  } else view.floor = [[-4, -4], [W + 4, -4], [W + 4, D + 4], [-4, D + 4]];
  view.faces.push(...hs.faces);
  const H = Math.round(hs.H + (o.base ? o.t : 0));
  notes.push(`House ${W} × ${D} mm, walls ${Hw} mm high, ${H} mm to the ridge${o.base ? ' on its base' : ''}. Finger joints and slots fit ${o.t} mm wood (kerf ${o.kerf} mm).`);
  notes.push(hs.light && o.base ? 'Put a battery tea light inside through the opening at the back: the windows glow.' : 'Stand the house over a battery tea light: the windows glow.');
  steps.push('Engrave, then cut all pieces.',
    'Join the front and back walls to the two side walls: the fingers lock the corners.' + (o.base ? ' Push the tabs at the bottom into the slots of the base plate.' : ''),
    'Lay each roof panel on the slopes so the tabs on the front and back walls pass through its slots. Roof 1 reaches over the ridge. Glue along the ridge.',
    'Glue the chimney\'s four pieces together and stand it on roof 2.', 'Paint white icing on the engraved lines if you like.');
  return { parts, notes, steps, warnings, view, sizeText: `Gingerbread house <b>${W} × ${D} × ${H} mm</b>, ${o.t} mm wood` };
}
async function gingervillage(o, ctx) {
  const Ht = clamp(o.size, 120, 230), names = lines(o.name), notes = [], steps = [], warnings = [];
  const specs = [
    { Wk: 0.46, al: 50, style: 2, f: 0.68, roof: 'tiles', side: 'windows' },
    { Wk: 0.5, al: 55, style: 1, f: 1, roof: o.roof, side: o.side },
    { Wk: 0.44, al: 52, style: 2, f: 0.8, roof: 'snow', side: 'candy' },
  ];
  const houses = [], parts = [], gap = 6;
  let x = 0;
  for (const [i, s] of specs.entries()) {
    const W = Math.round(Ht * s.Wk), G = W / 2 * Math.tan(s.al * DEG), Hw = Math.round(Math.max(40, Ht * s.f - G)), D = Math.round(Ht * 0.34);
    const hs = await house(o, ctx, { W, Hw, D, al: s.al * DEG, style: s.style, roof: s.roof, side: s.side, base: true, light: o.light, name: names[i] || '', pre: `h${i + 1}-`, lab: `House ${i + 1}: `, x0: x, main: i === 1 });
    houses.push({ hs, x0: x }); parts.push(...hs.parts); x += W + gap + 2 * hs.e;
  }
  const bp = basePlate(o, houses, 'base', 'Base strip (slots for the three houses)', 1);
  parts.push(bp.p);
  const view = { kind: 'iso', az: 24, el: 20, t: o.t, faces: [{ name: 'base', o: [-bp.bm, -bp.bm, 0], u: [1, 0, 0], v: [0, 1, 0], shade: -0.02 }] };
  view.floor = [[-bp.bm, -bp.bm], [bp.BW - bp.bm, -bp.bm], [bp.BW - bp.bm, bp.BH - bp.bm], [-bp.bm, bp.BH - bp.bm]];
  for (const q of houses) view.faces.push(...q.hs.faces);
  const mi = parts.findIndex(p => p.main); if (mi > 0) parts.unshift(...parts.splice(mi, 1));
  for (const p of parts) if (p.main && p !== parts[0]) delete p.main;
  notes.push(`Three houses up to ${Math.round(Math.max(...houses.map(q => q.hs.H)))} mm high on a base strip ${Math.round(bp.BW)} × ${Math.round(bp.BH)} mm. Finger joints and slots fit ${o.t} mm wood (kerf ${o.kerf} mm).`);
  notes.push('The piece names start with the house number (h1, h2, h3), so the pieces of each house stay together.');
  steps.push('Engrave, then cut all pieces.', 'Build each house: join its front and back walls to its side walls (the fingers lock the corners) and push its bottom tabs into the base strip.',
    'Lay the roof panels on each house so the wall tabs pass through their slots. Glue along the ridges.', 'Glue the chimneys together and stand them on the roofs.', 'Put battery tea lights in through the openings at the back.');
  return { parts, notes, steps, warnings, view, sizeText: `Gingerbread village <b>${Math.round(bp.BW)} × ${Math.round(bp.BH)} mm</b> base` };
}

// ---------------- main entry ----------------
const BUILD = { doorlantern, ginger1: ginger, ginger2: ginger, gingervillage };
const yes = v => !(v === false || v === 'false' || v === 0 || v === '0' || v === 'no');
export async function xmas4Parts(opts = {}, ctx = {}) {
  const kind = XMAS4_KINDS[opts.kind] ? opts.kind : 'doorlantern', def = XMAS4_DEFAULTS[kind];
  const o = { name: '', font: 'lobster', t: 3, kerf: 0.1, ...opts, kind };
  o.size = clamp(+o.size || def.size, def.min, def.max);
  if (def.height) o.height = clamp(+o.height || def.height, def.hmin, def.hmax);
  o.t = clamp(+o.t || 3, 1.5, 6); o.kerf = clamp(+o.kerf || 0, 0, 0.5);
  if (!XMAS4_SCENES[o.scene]) o.scene = 'mix';
  if (!XMAS4_ROOFS[o.roof]) o.roof = 'tiles';
  if (!XMAS4_SIDES[o.side]) o.side = 'snowflake';
  o.base = yes(o.base ?? true); o.light = yes(o.light ?? true);
  const res = await BUILD[kind](o, ctx);
  for (const p of res.parts) { p.cut = p.cut.filter(Boolean); p.eng = (p.eng || []).filter(Boolean); }
  if (!res.parts.some(p => p.main)) res.parts[0].main = true;
  const mi = res.parts.findIndex(p => p.main); if (mi > 0) res.parts.unshift(...res.parts.splice(mi, 1));
  res.warnings = res.warnings || [];
  for (const p of res.parts) if (p.w > 396 || p.h > 396) res.warnings.push(`${p.label} is ${Math.round(p.w)} × ${Math.round(p.h)} mm: too big for the bed. Make the design smaller.`);
  res.title = XMAS4_KINDS[kind].split(' (')[0];
  return res;
}
