// 3D from flat sheets: two kinds of build, our own code (ideas from "generative design for makers" tools, nothing copied).
//  stack:  a shape cut into flat layers that are glued one on top of the other into a 3D piece
//          (dome, cone, steps, straight block, or hollow bowl and vase made of rings)
//  waffle: a 3D form made of crossing slotted sheets (a "sliceform"): dome, ball, egg, mountain, heart, wave, tooth
// stackParts() and waffleParts() return raw project parts for finishProject() in core/projects.js.
import { parsePath, transformCmds, cmdsToD, flatten, rasterize } from './geom.js';
import { erode, dilate, open as openM, close as closeM, fillHoles } from './mask.js';
import { traceField, ringsToPath } from './trace.js';
import { bboxOf } from './text.js';
import { HT_HELPERS } from './hearttree.js';
import { MOTIFS } from './motifs.js';

const { shapeText, fitInto } = HT_HELPERS;
const f1 = v => Math.round(v * 10) / 10;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const xf = (ds, m) => ds.map(d => cmdsToD(transformCmds(parsePath(d), m)));
const poly = pts => 'M' + pts.map(([x, y]) => `${f1(x * 10) / 10} ${f1(y * 10) / 10}`).join('L') + 'Z';
const circ = (cx, cy, r, n = 48) => poly(Array.from({ length: n }, (_, i) => [cx + r * Math.cos(i / n * 2 * Math.PI), cy + r * Math.sin(i / n * 2 * Math.PI)]));
const inPoly = (pts, x, y) => { let r = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) r = !r; } return r; };
const edgeDist = (pts, x, y) => { let d = Infinity; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [ax, ay] = pts[j], [bx, by] = pts[i], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)); d = Math.min(d, Math.hypot(x - ax - t * dx, y - ay - t * dy)); } return d; };

// ================================================================ layered stack
export const ST_SHAPES = {
  heart: 'Heart', star: 'Star', tooth: 'Tooth', flower: 'Flower', circle: 'Circle', hexagon: 'Hexagon',
  crescent: 'Crescent moon', bell: 'Bell', tree: 'Christmas tree', words: 'My words (thick 3D letters)',
};
export const ST_PROFILES = {
  dome: 'Dome (rounded top)', cone: 'Cone (each layer a little smaller)', steps: 'Steps (like a ziggurat)',
  straight: 'Straight (a thick block, all layers the same)', bowl: 'Hollow bowl (rings, solid floor)', vase: 'Hollow vase (rings, round belly)',
};
const SHAPE_D = {
  circle: [circ(50, 50, 48, 96)],
  hexagon: [poly(Array.from({ length: 6 }, (_, i) => [50 + 48 * Math.cos((i + 0.5) / 6 * 2 * Math.PI), 50 + 48 * Math.sin((i + 0.5) / 6 * 2 * Math.PI)]))],
};
// a crescent moon in one piece: the big circle minus a smaller one set off to the upper right
SHAPE_D.crescent = (() => {
  const A = [50, 50, 48], B = [66, 40, 39], n = 720, arc = (C, keep, rev) => {
    const pts = [];
    for (let i = 0; i < n; i++) { const a = (rev ? -1 : 1) * i / n * 2 * Math.PI; const p = [C[0] + C[2] * Math.cos(a), C[1] + C[2] * Math.sin(a)]; pts.push([p, keep(p)]); }
    const start = pts.findIndex(([, k], i) => k && !pts[(i - 1 + n) % n][1]);
    const out = []; for (let j = 0; j < n; j++) { const [p, k] = pts[(start + j) % n]; if (!k) break; out.push(p); }
    return out;
  };
  const outer = arc(A, p => Math.hypot(p[0] - B[0], p[1] - B[1]) > B[2], false), inner = arc(B, p => Math.hypot(p[0] - A[0], p[1] - A[1]) < A[2], true);
  return [poly([...outer, ...inner])];
})();
const shapeD = k => SHAPE_D[k] || MOTIFS[k]?.d || MOTIFS.heart.d;
// how big each layer is (1 = the full shape) at height h (0 = bottom, 1 = top)
function profileAt(p, k, N) {
  const h = N > 1 ? k / (N - 1) : 0;
  if (p === 'dome') return Math.max(0.16, Math.sqrt(Math.max(0, 1 - (k / N) ** 2)));
  if (p === 'cone') return Math.max(0.12, 1 - 0.88 * h);
  if (p === 'steps') { const n = Math.min(5, N), step = Math.floor(k / (N / n)); return Math.max(0.2, 1 - step / n); }
  if (p === 'bowl') return k === 0 ? 0.62 : 0.62 + 0.38 * Math.sin(h * Math.PI / 2);
  if (p === 'vase') return k === 0 ? 0.62 : 0.6 + 0.4 * Math.sin(Math.min(1, h * 1.25) * Math.PI) * (h < 0.8 ? 1 : 0.9) + (h >= 0.8 ? 0.06 : 0);
  return 1;
}

export async function stackParts(opts = {}, ctx = {}) {
  const shape = ST_SHAPES[opts.shape] ? opts.shape : 'heart', profile = ST_PROFILES[opts.profile] ? opts.profile : 'dome';
  const t = clamp(+opts.t || 3, 1.5, 8), size = clamp(+opts.size || 120, 40, 380);
  const notes = [], warnings = [];
  const hollow = profile === 'bowl' || profile === 'vase';
  const N = clamp(Math.round(+opts.layers || (hollow ? 14 : 10)), 2, 40);
  const wall = clamp(+opts.wall || 8, 4, 30), guides = opts.guides !== false, numbers = opts.numbers !== false, pins = opts.pins !== false && !hollow;
  // the base shape, size mm wide (words: the text itself)
  let base;
  if (shape === 'words') {
    const s = String(opts.words || '').trim() || 'LOVE';
    const r = await shapeText(ctx, s, opts.font || 'titan', notes);
    if (!r) return { parts: [], notes, warnings: ['Type some words first.'], steps: [], sizeText: '' };
    base = fitInto(r, 0, 0, size, size * 3).ds;
    if (profile !== 'straight') notes.push('Words work best as a straight block: the letters keep their shape on every layer.');
  } else {
    const d = shapeD(shape), b = bboxOf(d), k = size / b.w;
    base = xf(d, [k, 0, 0, k, -b.x0 * k, -b.y0 * k]);
  }
  const bb = bboxOf(base);
  // the point deepest inside the shape: every layer shrinks around it, the pin hole goes through it
  const rings = base.flatMap(d => flatten(parsePath(d), 0.3)).filter(r => r.length > 2);
  const outer = rings.reduce((a, r) => (Math.abs(area(r)) > Math.abs(area(a)) ? r : a), rings[0]);
  let c = { x: bb.x0 + bb.w / 2, y: bb.y0 + bb.h / 2, r: 0 };
  if (shape !== 'words') {
    const st = Math.max(0.8, bb.w / 70);
    for (let y = bb.y0 + st; y < bb.y1; y += st) for (let x = bb.x0 + st; x < bb.x1; x += st) {
      if (!inPoly(outer, x, y)) continue;
      const r = edgeDist(outer, x, y); if (r > c.r) c = { x, y, r };
    }
  }
  const layerD = (s) => xf(base, [s, 0, 0, s, c.x * (1 - s), c.y * (1 - s)]);
  const sc = Array.from({ length: N }, (_, k) => profileAt(profile, k, N));
  const parts = [], faces = [];
  const pinR = 1.6; // 3.2 mm hole: a 3 mm dowel or a cocktail stick
  for (let k = 0; k < N; k++) {
    const s = sc[k], d = layerD(s), lb = bboxOf(d), pad = 0;
    const name = `layer${k + 1}`, label = `Layer ${k + 1}`;
    const mv = ds => xf(ds, [1, 0, 0, 1, -lb.x0 + pad, -lb.y0 + pad]);
    const part = { name, label, w: f1(lb.w + 2 * pad), h: f1(lb.h + 2 * pad), cutUnion: mv(d), cut: [], eng: [], score: [], res: 14 };
    const ox = lb.x0 - pad, oy = lb.y0 - pad, cx = c.x - ox, cy = c.y - oy;
    // hollow: the inside of the ring (the floor, layer 1, stays solid)
    let innerS = 0;
    if (hollow && k > 0) {
      innerS = s - 2 * wall / size;
      const hole = offsetIn(d, wall);
      if (hole) part.cut.push(...mv([hole]));
      else { innerS = 0; warnings.push(`Layer ${k + 1} is too small for a ${wall} mm wall: it stays solid.`); }
    }
    // a guide line for the next layer (scored, hidden under that layer)
    if (guides && k < N - 1 && Math.abs(sc[k + 1] - s) > 0.004) part.score.push(...mv(layerD(sc[k + 1])));
    if (pins && k < N - 1 && c.r * s > 6) part.cut.push(circ(cx, cy, pinR, 24));
    // the layer number, under the next layer
    if (numbers && k < N - 1) {
      const nd = await shapeText(ctx, String(k + 1), 'poppins', notes);
      if (nd) {
        let box;
        if (hollow) {
          const lo = Math.max(innerS > 0.08 ? innerS : 0, sc[k + 1] - 2 * wall / size), hi = Math.min(s, sc[k + 1]), R = bb.y1 - c.y;
          const y = c.y + R * (lo + hi) / 2 - oy, band = (hi - lo) * R;
          box = band > 4.5 ? [cx - 5, y - Math.min(2.4, band * 0.3), cx + 5, y + Math.min(2.4, band * 0.3)] : null;
        }
        else { const r = Math.min(c.r * Math.min(s, sc[k + 1]), 14); box = r > 5 ? [cx - r * 0.5, cy + pinR + 1.2, cx + r * 0.5, cy + pinR + 1.2 + Math.min(5, r * 0.45)] : null; }
        if (box && box[3] - box[1] > 1.6) part.eng.push(...fitInto(nd, ...box).ds);
      }
    }
    parts.push(part);
    faces.push({ name, o: [ox, oy, (k + 1) * t], u: [1, 0, 0], v: [0, 1, 0], shade: 0.04 + 0.1 * (1 - k / N) });
  }
  if (opts.top && shape !== 'words') {
    // words engraved on the top layer
    const top = parts[N - 1], r = await shapeText(ctx, String(opts.top).trim(), opts.font || 'titan', notes);
    if (r) { const lb = bboxOf(layerD(sc[N - 1])), w = c.r * sc[N - 1] * 1.4; if (w > 10) top.eng.push(...fitInto(r, c.x - lb.x0 - w / 2, c.y - lb.y0 - w / 4, c.x - lb.x0 + w / 2, c.y - lb.y0 + w / 4).ds); }
  }
  const H = N * t;
  notes.push(`${N} layers of ${f1(t)} mm make it ${f1(H)} mm tall. Cut every layer from the same ${f1(t)} mm wood.`);
  if (pins) notes.push('A 3.2 mm hole goes through every layer but the top: push a 3 mm dowel or a cocktail stick through them while you glue, so the layers line up.');
  if (guides) notes.push('The blue line on each layer shows where the next layer sits: score it lightly (or engrave it at low power).');
  if (hollow) notes.push(`The rings have ${f1(wall)} mm walls; layer 1 is the solid floor. Seal the inside with varnish before you use it, and keep it for dry things.`);
  const steps = ['Cut all the layers (the numbers are engraved where the next layer will cover them).',
    pins ? 'Put a 3 mm dowel or a cocktail stick upright in layer 1, then slide on layer 2, 3 and so on over it.' : 'Lay layer 1 down, then put each next layer on top, on its blue guide line.',
    'Spread a thin coat of wood glue between the layers and press them together (clamps or a heavy book) until dry.',
    hollow ? 'Sand the outside smooth with coarse then fine sandpaper to round the steps, and the inside if you can reach it.' : 'Sand the steps a little to round them, or leave them sharp for the layered look.'];
  return { parts, notes, warnings, steps, title: ST_PROFILES[profile],
    sizeText: `${f1(bb.w)} × ${f1(bb.h)} mm, ${N} layers, ${f1(H)} mm tall`,
    view: { kind: 'iso', az: 32, el: 30, t, floor: [[bb.x0, bb.y0], [bb.x1, bb.y0], [bb.x1, bb.y1], [bb.x0, bb.y1]], faces } };
}
// the outline moved `mm` inwards (a true offset, so odd shapes keep an even wall); '' if nothing is left
export function offsetIn(ds, mm, px = 4) {
  const b = bboxOf(ds), W = Math.ceil(b.w * px) + 4, H = Math.ceil(b.h * px) + 4;
  const rings = ds.flatMap(d => flatten(parsePath(d), 0.1)).map(r => r.map(([x, y]) => [(x - b.x0) * px + 2, (y - b.y0) * px + 2]));
  const cov = rasterize(rings, W, H, 2), m = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) m[i] = cov[i] > 0.5 ? 1 : 0;
  const e = erode(m, W, H, mm * px), fld = new Float32Array(W * H);
  let n = 0; for (let i = 0; i < W * H; i++) { fld[i] = e[i]; n += e[i]; }
  if (n < px * px * 4) return '';
  return ringsToPath(traceField(fld, W, H, 0.5), px, b.x0 - 2 / px, b.y0 - 2 / px, { tol: 0.06, minArea: 2 });
}
// reshape an outline on a fine grid: close (fill gaps narrower than 2 x close mm, so every bridge left is wider),
// open (round off tips thinner than 2 x open mm), grow (mm outwards), solid (drop the holes)
export function morph(ds, { close = 0, open = 0, grow = 0, solid = false } = {}, px = 5) {
  const pad = Math.ceil((close + grow + 2) * px), b = bboxOf(ds), W = Math.ceil(b.w * px) + 2 * pad, H = Math.ceil(b.h * px) + 2 * pad;
  const rings = ds.flatMap(d => flatten(parsePath(d), 0.08)).map(r => r.map(([x, y]) => [(x - b.x0) * px + pad, (y - b.y0) * px + pad]));
  const cov = rasterize(rings, W, H, 2); let m = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) m[i] = cov[i] > 0.5 ? 1 : 0;
  if (grow) m = dilate(m, W, H, grow * px);
  if (close) m = closeM(m, W, H, close * px);
  if (open) m = openM(m, W, H, open * px);
  if (solid) m = fillHoles(m, W, H);
  const fld = new Float32Array(W * H); for (let i = 0; i < W * H; i++) fld[i] = m[i];
  return ringsToPath(traceField(fld, W, H, 0.5), px, b.x0 - pad / px, b.y0 - pad / px, { tol: 0.05, minArea: 1 });
}
function area(r) { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return a / 2; }

// ================================================================ waffle (slot-together grid)
export const WF_FORMS = {
  dome: 'Dome', ball: 'Ball on a flat bottom', egg: 'Egg', mountain: 'Mountain', heart: 'Heart',
  wave: 'Wave (a table centrepiece)', tooth: 'Tooth', pyramid: 'Pyramid',
};
// the height of the form over the square [-1, 1] x [-1, 1] (0 or less: outside). Returns [top, bottom] (0..1, -1..1)
function form(k, x, y) {
  const r2 = x * x + y * y;
  switch (k) {
    case 'dome': return r2 < 1 ? [Math.sqrt(1 - r2), 0] : null;
    case 'ball': { if (r2 >= 1) return null; const z = Math.sqrt(1 - r2); return [z, Math.max(-z, -0.62)]; }
    case 'egg': { const yy = y + 0.12, e = x * x / 0.62 + yy * yy / (yy < 0 ? 0.72 : 1); return e < 1 ? [Math.sqrt(1 - e) * 0.9, 0] : null; }
    case 'mountain': { const r = Math.sqrt(r2); if (r >= 1) return null; const z = Math.pow(1 - r, 1.3) * (0.85 + 0.15 * Math.cos(5 * Math.atan2(y, x)) * r); return [Math.max(z, 0.04), 0]; }
    case 'heart': { // heart outline (point down), domed
      const X = x * 1.15, Y = -y * 1.15 + 0.2, v = (X * X + Y * Y - 1) ** 3 - X * X * Y * Y * Y;
      return v < 0 ? [Math.min(1, Math.pow(-v, 0.28)) * 0.8, 0] : null; }
    case 'wave': { if (Math.abs(x) > 0.98 || Math.abs(y) > 0.7) return null; return [0.35 + 0.22 * Math.sin(x * 3.2 + 0.6) * Math.cos(y * 2.4) + 0.12 * Math.sin(x * 7), 0]; }
    case 'tooth': { // a molar crown: rounded square, four cusps on top
      const q = Math.pow(Math.abs(x), 4) + Math.pow(Math.abs(y * 1.08), 4); if (q >= 1) return null;
      const side = Math.pow(1 - q, 0.22), cusp = 0.11 * (Math.cos(x * Math.PI * 1.6) * Math.cos(y * Math.PI * 1.6) + 1) - 0.08;
      return [Math.max(0.05, 0.78 * side + cusp * side), 0]; }
    case 'pyramid': { const m = Math.max(Math.abs(x), Math.abs(y)); return m < 1 ? [1 - m, 0] : null; }
  }
  return null;
}
export async function waffleParts(opts = {}, ctx = {}) {
  const kind = WF_FORMS[opts.form] ? opts.form : 'dome';
  const t = clamp(+opts.t || 3, 1.5, 8), kerf = opts.kerf ?? 0.1, notes = [], warnings = [];
  const S = clamp(+opts.size || 200, 80, 380); // footprint width (mm)
  const Ht = clamp(+opts.height || (kind === 'wave' ? 90 : kind === 'pyramid' ? 150 : S / 2), 30, 380); // height of the top (mm)
  const nA = clamp(Math.round(+opts.count || 7), 3, 15), nB = clamp(Math.round(+opts.count2 || nA), 3, 15);
  const half = S / 2, minZ = 4, sw = t + 0.15 - kerf, step = 0.5;
  const pos = n => Array.from({ length: n }, (_, i) => -1 + (i + 0.5) * 2 / n);
  const ys = pos(nA), xs = pos(nB);
  const at = (x, y) => form(kind, x, y);
  // a crossing gets its pair of slots only if there is wood enough all round it (decided once, for both pieces)
  const hz = (X, Y) => { const z = at(X / half, Y / half); return z ? [Math.max(z[0] * Ht, z[1] * Ht + minZ), z[1] * Ht] : null; };
  const okCross = (X, Y) => {
    const c = hz(X, Y); if (!c || c[0] - c[1] <= 2 * minZ) return false;
    const mid = (c[0] + c[1]) / 2;
    return [[X - sw, Y], [X + sw, Y], [X, Y - sw], [X, Y + sw]].every(([x, y]) => { const z = hz(x, y); return z && z[0] - mid > 3 && mid - z[1] > 3; });
  };
  // a sheet: along u (mm, -half..half) at the fixed other coordinate w (-1..1); crossings at cs (-1..1); fromTop: slots from the top
  function sheet(along, w, cs, fromTop, label) {
    const get = u => along === 'x' ? at(u / half, w) : at(w, u / half);
    // the longest run where the form has height
    let runs = [], cur = null;
    for (let u = -half; u <= half + 1e-9; u += step) {
      const z = get(u); const ok = z && (z[0] - z[1]) * Ht > minZ * 0.5;
      if (ok) { if (!cur) cur = [u, u]; cur[1] = u; } else if (cur) { runs.push(cur); cur = null; }
    }
    if (cur) runs.push(cur);
    if (!runs.length) return null;
    const [u0, u1] = runs.reduce((a, r) => r[1] - r[0] > a[1] - a[0] ? r : a);
    if (u1 - u0 < 12) return null;
    const top = u => { const z = get(clamp(u, u0, u1)); return z ? Math.max(z[0] * Ht, z[1] * Ht + minZ) : minZ; };
    const bot = u => { const z = get(clamp(u, u0, u1)); return z ? z[1] * Ht : 0; };
    const slots = cs.map(cc => cc * half).filter(sc => sc - sw / 2 > u0 + 3 && sc + sw / 2 < u1 - 3).map(sc => ({ at: sc, mid: (top(sc) + bot(sc)) / 2, ok: along === 'x' ? okCross(sc, w * half) : okCross(w * half, sc) }));
    // outline: top from u0 to u1 with slots going down, then bottom back with slots going up (z up)
    const pts = [];
    const topPts = [], botPts = [];
    for (let u = u0; u <= u1 + 1e-9; u += step) topPts.push([u, top(u)]);
    for (let u = u1; u >= u0 - 1e-9; u -= step) botPts.push([u, bot(u)]);
    const withSlots = (line, dir) => {
      const out = [];
      for (const p of line) {
        const sl = slots.find(s => s.ok && Math.abs(p[0] - s.at) < sw / 2 + 1e-6);
        if (sl) continue;
        // entering a slot between this point and the previous one
        const prev = out[out.length - 1];
        if (prev) for (const s of slots) {
          if (!s.ok) continue;
          const a = s.at - sw / 2 * dir, b = s.at + sw / 2 * dir;
          if ((prev[0] - a) * dir < 0 && (p[0] - b) * dir > 0) {
            const za = dir > 0 ? top(a) : bot(a), zb = dir > 0 ? top(b) : bot(b);
            out.push([a, za], [a, s.mid], [b, s.mid], [b, zb]);
          }
        }
        out.push(p);
      }
      return out;
    };
    if (fromTop) pts.push(...withSlots(topPts, 1), ...botPts);
    else pts.push(...topPts, ...withSlots(botPts, -1));
    const zmax = Math.max(...pts.map(p => p[1])), zmin = Math.min(...pts.map(p => p[1]));
    const P = pts.map(([u, z]) => [u - u0, zmax - z]);
    const part = { name: label.toLowerCase(), label: `Piece ${label}`, w: f1(u1 - u0), h: f1(zmax - zmin), cut: [poly(P)], eng: [], score: [] };
    // the piece's name, engraved near the bottom between two slots
    const ss = slots.filter(s => s.ok).map(s => s.at).sort((a, b) => a - b), gaps = [u0, ...ss, u1];
    let best = [u0, u1], bw = 0;
    for (let i = 0; i + 1 < gaps.length; i++) { const a = gaps[i] + sw, b = gaps[i + 1] - sw; const z = Math.min(top((a + b) / 2), top(a), top(b)) - bot((a + b) / 2); if (b - a > bw && z > 9) { bw = b - a; best = [a, b]; } }
    return { part, u0, zmax, zmin, slots, best, bot };
  }
  const A = ys.map((y, i) => sheet('x', y, xs, true, 'A' + (i + 1))).map((s, i) => s && { ...s, w: ys[i] });
  const B = xs.map((x, i) => sheet('y', x, ys, false, 'B' + (i + 1))).map((s, i) => s && { ...s, w: xs[i] });
  const parts = [];
  for (const s of [...A, ...B]) {
    if (!s) continue;
    const [a, b] = s.best, mid = (a + b) / 2, zb = s.bot(mid);
    if (b - a > 6) { const r = await shapeText(ctx, s.part.label.replace('Piece ', ''), 'poppins', notes); if (r) s.part.eng.push(...fitInto(r, a - s.u0 + 1, s.zmax - zb - 7.5, b - s.u0 - 1, s.zmax - zb - 2.5).ds); }
    parts.push(s.part);
  }
  for (const p of parts) if (p.w > 400 || p.h > 400) warnings.push(`Piece ${p.label} is ${p.w} × ${p.h} mm, bigger than the bed: make the form smaller.`);
  // the finished look: every sheet standing in its place, cut into short lengths between the crossings and drawn far to near
  const az = 34, el = 24, sa = Math.sin(az * Math.PI / 180), ca = Math.cos(az * Math.PI / 180), segs = [];
  const bx = xs.map(x => x * half), by = ys.map(y => y * half);
  A.forEach(s => { if (!s) return; const Y = s.w * half, cuts = [s.u0, ...bx.filter(x => x > s.u0 && x < s.u0 + s.part.w), s.u0 + s.part.w];
    for (let i = 0; i + 1 < cuts.length; i++) segs.push({ d: ((cuts[i] + cuts[i + 1]) / 2) * sa + Y * ca, f: { name: s.part.name, o: [s.u0 + half, Y + half, s.zmax], u: [1, 0, 0], v: [0, 0, -1], shade: 0.04, clip: [cuts[i] - s.u0 - (i ? t / 2 : 1), -2, cuts[i + 1] - s.u0 + (i + 2 < cuts.length ? t / 2 : 1), s.part.h + 2] } }); });
  B.forEach(s => { if (!s) return; const X = s.w * half, cuts = [s.u0, ...by.filter(y => y > s.u0 && y < s.u0 + s.part.w), s.u0 + s.part.w];
    for (let i = 0; i + 1 < cuts.length; i++) segs.push({ d: X * sa + ((cuts[i] + cuts[i + 1]) / 2) * ca, f: { name: s.part.name, o: [X + half, s.u0 + half, s.zmax], u: [0, 1, 0], v: [0, 0, -1], shade: 0.2, clip: [cuts[i] - s.u0 - (i ? t / 2 : 1), -2, cuts[i + 1] - s.u0 + (i + 2 < cuts.length ? t / 2 : 1), s.part.h + 2] } }); });
  segs.sort((p, q) => p.d - q.d);
  const zBottom = Math.min(...[...A, ...B].filter(Boolean).map(s => s.zmax - s.part.h));
  if (zBottom < -0.5) for (const g of segs) g.f.o[2] -= zBottom; // the ball: lift it onto the floor
  const view = { kind: 'iso', az, el, t, floor: [[0, 0], [S, 0], [S, S], [0, S]], faces: segs.map(g => g.f) };
  notes.push(`${parts.length} pieces of ${f1(t)} mm wood: ${A.filter(Boolean).length} "A" pieces one way and ${B.filter(Boolean).length} "B" pieces across them. The slots are ${f1(sw + kerf)} mm wide after the laser's kerf, for ${f1(t)} mm wood: change the wood thickness first if yours differs.`);
  notes.push('Every piece has its name (A1, B3 ...) engraved low down, so you know where it goes.');
  const steps = ['Engrave, then cut all the pieces.', 'Lay the A pieces in a row, A1 at the back, slots facing up.',
    'Push the B pieces down onto them from above, slots facing down, B1 on the left: each slot slides into a slot.',
    'Press gently all along until every crossing is home. No glue needed; a drop in a few crossings makes it firm.'];
  return { parts, notes, warnings, steps, title: WF_FORMS[kind], view,
    sizeText: `${f1(S)} × ${f1(S)} mm, ${f1(Ht)} mm tall, ${parts.length} slotted pieces` };
}
