// Gears and bendy panels. Our own code, built from the textbook maths (involute spur gears, staggered "living hinge"
// cuts); ideas only from public GitHub gear and hinge makers, nothing copied.
//  - gear:  one involute spur gear (teeth, module, 20° pressure angle), round or D-shaft bore, solid / spokes / round
//           holes, an engraved name on a solid face, and optionally a second gear that meshes with it plus a plate with
//           the two axle holes at the exact centre distance m (z1 + z2) / 2.
//  - hinge: a flat panel with a bendy band (or all of it) cut in one of 6 patterns, the frame left solid.
//  - decor: 3 to 5 meshing gears for a wall piece (or a clock: hour marks and an 8 mm hole in the big gear), on a back plate.
// Units mm, y down. Cut = closed outlines (hinge cuts may be single open lines, like the bendy boxes).
// mechParts() returns raw project parts for finishProject() in core/projects.js.
import { moveD, circleD } from './geom.js';
import { bboxOf } from './text.js';

export const MECH_KINDS = { gear: 'Gear (one or a meshing pair)', hinge: 'Bendy panel (living hinge)', decor: 'Gear wall decor or clock' };
export const MECH_HUBS = { solid: 'Solid', spokes: 'Spokes', holes: 'Round holes' };
export const MECH_BORES = { round: 'Round hole', d: 'D-shaft hole (flat side)', none: 'No hole' };
export const MECH_HINGES = { straight: 'Straight lines', wavy: 'Wavy lines', diamond: 'Diamonds', hex: 'Honeycomb', oval: 'Oval slots', cross: 'Crosses' };
export const MECH_ZONES = { band: 'A band in the middle', full: 'The whole panel' };
export const MECH_DECOR = { gears: 'Gears only', clock: 'Clock (hour marks, 8 mm hole for a clock movement)' };

const TAU = Math.PI * 2;
const f = v => +v.toFixed(3);
const f1 = v => Math.round(v * 10) / 10;
const poly = pts => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
const line = pts => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const inv = a => Math.tan(a) - a;
const arcPts = (cx, cy, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });

// ---------------------------------------------------------------- gear maths
export function gearDims(z, m, pa = 20) {
  const a = pa * Math.PI / 180, rp = m * z / 2;
  return { rp, rb: rp * Math.cos(a), ra: rp + m, rf: Math.max(rp - 1.25 * m, m * 0.5), pa: a };
}
// The outline of a spur gear centred at (cx, cy), a tooth centred at angle `phase` (radians). backlash in mm on the pitch circle.
export function gearOutline(z, m, { cx = 0, cy = 0, phase = 0, pa = 20, backlash = 0.1 } = {}) {
  const { rp, rb, ra, rf, pa: a } = gearDims(z, m, pa);
  const psi = Math.PI / (2 * z) - backlash / (2 * rp);           // half the tooth thickness on the pitch circle, as an angle
  const r0 = Math.max(rb, rf);
  const phi = r => { const al = Math.acos(clamp(rb / r, -1, 1)); return psi + inv(a) - inv(al); };   // half-angle of the tooth at radius r
  const N = 8, pts = [];
  const at = (r, ang) => [cx + r * Math.cos(ang), cy + r * Math.sin(ang)];
  for (let i = 0; i < z; i++) {
    const c = phase + TAU * i / z;
    // root, from the previous tooth's flank down to rf and along the root circle
    const prevEnd = c - TAU / z + phi(r0), start = c - phi(r0);
    if (rf < r0 - 1e-6) { pts.push(at(rf, prevEnd)); pts.push(...arcPts(cx, cy, rf, prevEnd, start, 3).slice(1)); }
    else pts.push(...arcPts(cx, cy, r0, prevEnd, start, 3).slice(1, -1));
    // leading flank up
    for (let k = 0; k <= N; k++) { const r = r0 + (ra - r0) * (k / N) ** 1.3; pts.push(at(r, c - phi(r))); }
    // tip
    const ht = phi(ra);
    if (ht > 0) for (let k = 1; k < 3; k++) pts.push(at(ra, c - ht + 2 * ht * k / 3));
    // trailing flank down
    for (let k = N; k >= 0; k--) { const r = r0 + (ra - r0) * (k / N) ** 1.3; pts.push(at(r, c + phi(r))); }
  }
  return poly(pts);
}
function boreD(cx, cy, d, kind) {
  if (kind === 'none' || d <= 0) return null;
  const r = d / 2;
  if (kind !== 'd') return circleD(cx, cy, r);
  // a D-shaft: a circle with one flat at 0.8 of the diameter
  const flat = r * 0.6, a = Math.acos(flat / r);
  return poly([...arcPts(cx, cy, r, -Math.PI / 2 + a, 1.5 * Math.PI - a, 24)]);
}
// lightening cut-outs between the hub and the rim
function hubCuts(cx, cy, rIn, rOut, hub) {
  const out = [];
  if (hub === 'solid' || rOut - rIn < 6) return out;
  if (hub === 'holes') {
    const rm = (rIn + rOut) / 2, rr = (rOut - rIn) / 2, n = clamp(Math.floor(TAU * rm / (2 * rr + 3)), 3, 8);
    for (let i = 0; i < n; i++) { const ang = -Math.PI / 2 + TAU * i / n; out.push(circleD(cx + rm * Math.cos(ang), cy + rm * Math.sin(ang), rr)); }
    return out;
  }
  const n = rOut > 45 ? 6 : rOut > 22 ? 5 : 4, sw = Math.max(3, rOut * 0.16);   // spoke width
  rIn = Math.max(rIn, sw * 1.4);
  if (rOut - rIn < 5) return out;
  for (let i = 0; i < n; i++) {
    const a0 = -Math.PI / 2 + TAU * i / n, a1 = a0 + TAU / n;
    const dIn = (sw / 2) / rIn, dOut = (sw / 2) / rOut;
    if (a1 - a0 - 2 * dIn < 0.15) return [];
    out.push(poly([...arcPts(cx, cy, rOut, a0 + dOut, a1 - dOut, 10), ...arcPts(cx, cy, rIn, a1 - dIn, a0 + dIn, 6)]));
  }
  return out;
}
async function fitText(ctx, text, font, x0, y0, x1, y1) {
  if (!text || !ctx?.text) return [];
  const r = await ctx.text(text, font);
  const ds = (r?.d || []).filter(Boolean);
  const bb = ds.length ? bboxOf(ds) : null;
  if (!bb || bb.w <= 0 || bb.h <= 0) return [];
  const k = Math.min((x1 - x0) / bb.w, (y1 - y0) / bb.h);
  return moveD(ds, (x0 + x1) / 2 - k * (bb.x0 + bb.w / 2), (y0 + y1) / 2 - k * (bb.y0 + bb.h / 2), k);
}
// one gear as a part
async function gearPart(name, z, m, o, ctx, extra = {}) {
  const { ra, rf } = gearDims(z, m);
  const c = ra, bore = o.bore || 0;
  const cut = [gearOutline(z, m, { cx: c, cy: c, phase: extra.phase || 0, backlash: o.backlash ?? 0.1 })];
  const b = boreD(c, c, bore, o.boreKind); if (b) cut.push(b);
  const rim = Math.max(2.5 * m, 3), rIn = Math.max(bore / 2 + Math.max(3, m * 1.5), bore / 2 + 3), rOut = rf - rim;
  const eng = [];
  let hub = o.hub;
  if (extra.text || extra.marks) hub = 'solid';
  cut.push(...hubCuts(c, c, rIn, rOut, hub));
  if (extra.marks) {               // 12 hour marks on the face
    const r1 = rf - rim - 1, r2 = r1 - Math.max(4, rf * 0.12), w = Math.max(1.6, rf * 0.025);
    for (let i = 0; i < 12; i++) {
      const ang = -Math.PI / 2 + TAU * i / 12, cs = Math.cos(ang), sn = Math.sin(ang), ww = i % 3 ? w / 2 : w;
      const L = i % 3 ? r1 - (r1 - r2) * 0.6 : r2;
      eng.push(poly([[c + cs * L - sn * ww, c + sn * L + cs * ww], [c + cs * r1 - sn * ww, c + sn * r1 + cs * ww], [c + cs * r1 + sn * ww, c + sn * r1 - cs * ww], [c + cs * L + sn * ww, c + sn * L - cs * ww]]));
    }
  }
  if (extra.text) {
    const inner = rf - rim - 2, top = c + bore / 2 + 3, bot = c + inner * 0.82, hw = Math.sqrt(Math.max(0, inner * inner - ((top + bot) / 2 - c) ** 2)) * 0.9;
    if (bot - top > 4 && hw > 6) eng.push(...await fitText(ctx, extra.text, o.font, c - hw, top, c + hw, Math.min(bot, top + inner * 0.38)));
  }
  return { name, label: extra.label || `Gear ${z} teeth, ${f1(2 * ra)} mm across`, w: f(2 * ra), h: f(2 * ra), cut, eng, score: [], res: 14, main: extra.main };
}

// ---------------------------------------------------------------- living hinge
// Cuts for a hinge zone x0..x1 (columns across x), y0..y1 (lines run along y). Returns { cuts, cols, open }.
export function hingeCuts(pattern, x0, x1, y0, y1, { L = 18, gap = 3, pitch = 2.5 } = {}) {
  const cuts = [], W = x1 - x0, H = y1 - y0;
  const P = L + gap;                                              // one cut plus its wood bridge, along a column
  // spans along a column: offset by half a period on odd columns, clipped at the ends (min 2 mm long)
  const spans = odd => { const out = []; for (let s = y0 - (odd ? P / 2 : 0); s < y1; s += P) { const a = Math.max(y0, s), b = Math.min(y1, s + L); if (b - a >= 2) out.push([a, b]); } return out; };
  const cols = (p, inset = 0) => { const n = Math.max(1, Math.floor((W - 2 * inset) / p) + 1), w = (n - 1) * p, xs = []; for (let i = 0; i < n; i++) xs.push(x0 + (W - w) / 2 + i * p); return xs; };
  if (pattern === 'straight' || pattern === 'wavy' || pattern === 'oval') {
    const amp = pattern === 'wavy' ? Math.max(0.5, (pitch - 2) / 2) : 0;
    const xs = cols(pitch, amp + (pattern === 'oval' ? 0.5 : 0));
    xs.forEach((x, i) => {
      for (const [a, b] of spans(i % 2)) {
        if (pattern === 'straight') cuts.push(line([[x, a], [x, b]]));
        else if (pattern === 'wavy') { const n = Math.max(4, Math.ceil((b - a) / 1.5)), wl = Math.max(6, L / 2); cuts.push(line(Array.from({ length: n + 1 }, (_, k) => { const y = a + (b - a) * k / n; return [x + amp * Math.sin(TAU * (y - y0) / wl), y]; }))); }
        else { const r = 0.5, pts = [...arcPts(x, a + r, r, Math.PI, TAU, 4), ...arcPts(x, b - r, r, 0, Math.PI, 4)]; if (b - a > 2 * r + 0.5) cuts.push(poly(pts)); }
      }
    });
    return { cuts, cols: xs.length, open: pattern !== 'oval' };
  }
  if (pattern === 'diamond') {
    const dw = Math.max(1.2, pitch - 2), xs = cols(pitch, dw / 2);
    xs.forEach((x, i) => { for (const [a, b] of spans(i % 2)) cuts.push(poly([[x, a], [x + dw / 2, (a + b) / 2], [x, b], [x - dw / 2, (a + b) / 2]])); });
    return { cuts, cols: xs.length, open: false };
  }
  if (pattern === 'hex') {
    // honeycomb of hexagon holes; wood walls `gap` wide, cell height L
    const R = clamp(L / 4, 2.5, 8), wall = Math.max(2, gap), dx = 1.5 * R + wall * Math.sqrt(3) / 2, dy = Math.sqrt(3) * R + wall;
    const hx = (cx, cy) => poly(Array.from({ length: 6 }, (_, k) => [cx + R * Math.cos(TAU * k / 6), cy + R * Math.sin(TAU * k / 6)]));
    const nx = Math.max(1, Math.floor((W - 2 * R) / dx) + 1), x00 = x0 + (W - (nx - 1) * dx) / 2;
    let n = 0;
    for (let i = 0; i < nx; i++) {
      const cx = x00 + i * dx, off = i % 2 ? dy / 2 : 0, hh = Math.sqrt(3) / 2 * R;
      for (let cy = y0 + hh + off; cy + hh <= y1 + 1e-6; cy += dy) { cuts.push(hx(cx, cy)); n++; }
    }
    return { cuts, cols: nx, open: false };
  }
  // cross: little plus shapes on a staggered grid, arms L/2 long
  const arm = clamp(L / 3, 2, 10), xs = cols(pitch + arm, arm);
  xs.forEach((x, i) => {
    for (let cy = y0 + arm + (i % 2 ? (2 * arm + gap) / 2 : 0); cy + arm <= y1 + 1e-6; cy += 2 * arm + gap) {
      cuts.push(line([[x - arm, cy], [x + arm, cy]]), line([[x, cy - arm], [x, cy + arm]]));
    }
  });
  return { cuts, cols: xs.length, open: true };
}

// ---------------------------------------------------------------- decor layout: a chain of meshing gears
export function decorLayout(zs, m, minGap = 3) {
  const g = [{ z: zs[0], x: 0, y: 0, phase: -Math.PI / 2 }];
  const dims = zs.map(z => gearDims(z, m));
  const tries = [-35, 25, -80, 70, 0, -120, 115, 160, -160, 45, -55, 95, -100].map(d => d * Math.PI / 180);
  let dir = 0;
  for (let i = 1; i < zs.length; i++) {
    const A = g[i - 1], a = m * (A.z + zs[i]) / 2;
    let placed = null;
    for (const t of tries) {
      const beta = dir + t, x = A.x + a * Math.cos(beta), y = A.y + a * Math.sin(beta);
      const ok = g.slice(0, -1).every((B, j) => Math.hypot(B.x - x, B.y - y) >= dims[j].ra + dims[i].ra + minGap);
      if (ok) { placed = { beta, x, y }; break; }
    }
    if (!placed) break;
    // mesh: rotating A by d turns B by -d zA/zB; with A's tooth at beta, B's gap must face back along beta + pi
    const phase = placed.beta + Math.PI + Math.PI / zs[i] - (A.phase - placed.beta) * A.z / zs[i];
    g.push({ z: zs[i], x: placed.x, y: placed.y, phase, beta: placed.beta });
    dir = placed.beta;
  }
  return g;
}

// ---------------------------------------------------------------- the project
export async function mechParts(o = {}, ctx = {}) {
  const kind = MECH_KINDS[o.kind] ? o.kind : 'gear';
  const t = o.t || 3, notes = [], warnings = [], steps = [], parts = [];
  if (kind === 'hinge') return hingeProject(o, t);
  const m = clamp(+o.module || 3, 1, 10), boreKind = MECH_BORES[o.boreKind] ? o.boreKind : 'round', hub = MECH_HUBS[o.hub] ? o.hub : 'spokes';
  const bore = boreKind === 'none' ? 0 : clamp(+o.bore || 5, 1, 60);
  const base = { bore, boreKind, hub, font: o.font || 'cinzel', backlash: 0.1 };
  if (kind === 'gear') {
    let z1 = Math.round(clamp(+o.teeth || 24, 8, 200)), z2 = Math.round(clamp(+o.teeth2 || 12, 8, 200));
    const pair = !!o.pair;
    const fitZ = z => Math.min(z, Math.floor((390 / m - 2)));
    if (fitZ(z1) < z1) { warnings.push(`A gear with ${z1} teeth of module ${m} is wider than the bed; it was made ${fitZ(z1)} teeth.`); z1 = fitZ(z1); }
    if (pair && fitZ(z2) < z2) z2 = fitZ(z2);
    const g1 = await gearPart('gear-1', z1, m, base, ctx, { text: (o.name || '').trim(), main: true });
    parts.push(g1);
    const d1 = gearDims(z1, m), dist = m * (z1 + z2) / 2;
    let view = null;
    if (pair) {
      const g2 = await gearPart('gear-2', z2, m, base, ctx, { phase: Math.PI + Math.PI / z2 });
      parts.push(g2);
      const d2 = gearDims(z2, m), pad = Math.max(bore, 6) / 2 + 6;
      const Wp = f(dist + 2 * pad), Hp = f(2 * pad), cy = Hp / 2;
      const plate = { name: 'plate', label: `Plate with the two axle holes ${f1(dist)} mm apart`, w: Wp, h: Hp,
        cut: [poly(roundPts(0, 0, Wp, Hp, pad - 0.01)), circleD(pad, cy, Math.max(bore, 3) / 2), circleD(pad + dist, cy, Math.max(bore, 3) / 2)], eng: [], score: [], res: 12 };
      parts.push(plate);
      notes.push(`The two gears mesh with their centres ${f1(dist)} mm apart (module ${m} × (${z1} + ${z2}) / 2). Gear ratio ${z1}:${z2} = ${f1(z1 / z2 * 100) / 100}.`);
      steps.push('Push an axle (a dowel, a bolt or a 3 mm rod) through each hole of the plate, put a gear on each and turn one: the other turns the opposite way.');
      // finished look: the plate behind, the gears in mesh on its holes
      view = { layout: [{ name: 'plate', x: f(d1.ra - pad), y: f(d1.ra - cy) }, { name: 'gear-1', x: 0, y: 0 }, { name: 'gear-2', x: f(d1.ra + dist - d2.ra), y: f(d1.ra - d2.ra) }] };
    }
    notes.push(`Gear ${z1} teeth: ${f1(2 * d1.ra)} mm across the tips, pitch circle ${f1(2 * d1.rp)} mm, module ${m}, 20° pressure angle, 0.1 mm play built in.`);
    if (m < 2) notes.push('Small teeth (module under 2) need thin, hard material such as 3 mm acrylic or MDF.');
    if (bore && boreKind === 'd') notes.push('The D-shaft hole has a flat at 0.8 of its width, like most small motor shafts.');
    if ((o.name || '').trim() && hub !== 'solid') notes.push('The gear with the name is left solid, so the name has room.');
    steps.push('Cut the gears. Rub a pencil or a little wax on the teeth so they turn smoothly.');
    const sizeText = pair ? `Pair of gears ${z1} and ${z2} teeth, module ${m}` : `${f1(2 * d1.ra)} mm gear, ${z1} teeth`;
    return { parts, notes, warnings, steps, sizeText, title: 'Gears', view, fit: { dist, z1, z2, m } };
  }
  // ---- decor / clock
  const style = MECH_DECOR[o.decor] ? o.decor : 'gears', count = Math.round(clamp(+o.count || 4, 3, 5));
  const size = clamp(+o.size || 300, 150, 390);
  const proto = [36, 20, 28, 16, 24].slice(0, count);
  // pick the module so the layout fits `size`
  let mm = 3, lay = null, bb = null;
  for (let mt = 6; mt >= 1.5; mt -= 0.25) {
    const l = decorLayout(proto, mt, 3);
    if (l.length < count) continue;
    const b = layoutBox(l, mt);
    if (b.w + 24 <= size && b.h + 24 <= size) { mm = mt; lay = l; bb = b; break; }
  }
  if (!lay) { mm = 1.5; lay = decorLayout(proto, mm, 3); bb = layoutBox(lay, mm); }
  // the back plate follows the gears: the convex hull of their circles grown by 12 mm
  const pad = 12, ring = [];
  for (const G of lay) { const r = gearDims(G.z, mm).ra + pad; for (let k = 0; k < 48; k++) ring.push([G.x + r * Math.cos(TAU * k / 48), G.y + r * Math.sin(TAU * k / 48)]); }
  const hull = convexHull(ring), hb = { x0: Math.min(...hull.map(p => p[0])), y0: Math.min(...hull.map(p => p[1])), x1: Math.max(...hull.map(p => p[0])), y1: Math.max(...hull.map(p => p[1])) };
  const ox = -hb.x0, oy = -hb.y0, Wp = f(hb.x1 - hb.x0), Hp = f(hb.y1 - hb.y0);
  const top = hull.reduce((a, b) => b[1] < a[1] ? b : a);
  const axle = Math.max(3, bore);
  const plateCut = [poly(hull.map(([x, y]) => [x + ox, y + oy])), circleD(top[0] + ox, top[1] + oy + 6, 2.5)];   // hanging hole at the top
  const layout = [{ name: 'back', x: 0, y: 0 }];
  for (let i = 0; i < lay.length; i++) {
    const G = lay[i], d = gearDims(G.z, mm), clock = style === 'clock' && i === 0;
    const holeD = clock ? 8 : axle;
    plateCut.push(circleD(G.x + ox, G.y + oy, holeD / 2));
    const p = await gearPart(`gear-${i + 1}`, G.z, mm, { ...base, bore: holeD, boreKind: 'round' }, ctx, { phase: G.phase, marks: clock, text: i === 0 && !clock ? (o.name || '').trim() : '', main: i === 0, label: `Gear ${i + 1}: ${G.z} teeth${clock ? ' (clock face)' : ''}` });
    parts.push(p);
    layout.push({ name: p.name, x: f(G.x + ox - d.ra), y: f(G.y + oy - d.ra) });
  }
  parts.unshift({ name: 'back', label: `Back plate ${f1(Wp)} × ${f1(Hp)} mm with the axle holes`, w: Wp, h: Hp, cut: plateCut, eng: [], score: [], res: 12 });
  notes.push(`${lay.length} gears of module ${f1(mm)} in a chain; every pair meshes at the right centre distance. Back plate ${f1(Wp)} × ${f1(Hp)} mm.`);
  if (style === 'clock') notes.push('The big gear has 12 hour marks and an 8 mm hole for a standard quartz clock movement (its shaft goes through the back plate too).');
  steps.push('Glue a short dowel or put a small bolt in each axle hole of the back plate' + (style === 'clock' ? ', except the 8 mm clock hole' : '') + '.',
    'Put the gears on their axles in order. They should turn together: if one sticks, sand its teeth lightly.');
  if (style === 'clock') steps.push('Push the clock movement through the back plate and the big gear from behind, tighten its nut, then press on the hands.');
  steps.push('Hang it from the small hole at the top.');
  return { parts, notes, warnings, steps, sizeText: `${lay.length} gears on a ${f1(Wp)} × ${f1(Hp)} mm plate`, title: style === 'clock' ? 'Gear clock' : 'Gear wall decor', view: { layout }, fit: { layout: lay, m: mm, ox, oy } };
}
function convexHull(pts) {
  const P = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (const p of P.reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
function layoutBox(l, m) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const G of l) { const r = gearDims(G.z, m).ra; x0 = Math.min(x0, G.x - r); y0 = Math.min(y0, G.y - r); x1 = Math.max(x1, G.x + r); y1 = Math.max(y1, G.y + r); }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}
function roundPts(x0, y0, x1, y1, r, n = 8) {
  r = Math.max(0, Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2));
  const c = [[x1 - r, y0 + r, -Math.PI / 2], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, Math.PI / 2], [x0 + r, y0 + r, Math.PI]], out = [];
  for (const [cx, cy, a0] of c) for (let i = 0; i <= n; i++) { const a = a0 + Math.PI / 2 * i / n; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return out;
}

function hingeProject(o, t) {
  const pattern = MECH_HINGES[o.pattern] ? o.pattern : 'straight', zone = MECH_ZONES[o.zone] ? o.zone : 'band';
  const W = clamp(+o.W || 200, 40, 390), H = clamp(+o.H || 120, 30, 390);
  const L = clamp(+o.L || 18, 4, 80), gap = clamp(+o.gap || 3, 2, 20);
  const minPitch = { straight: 2, wavy: 4, diamond: 3.2, hex: 2, oval: 3, cross: 2 }[pattern];
  const pitch = clamp(+o.pitch || 2.5, minPitch, 12);
  const notes = [], warnings = [];
  if ((+o.pitch || 2.5) < minPitch) notes.push(`Line spacing was raised to ${minPitch} mm, so at least 2 mm of wood stays between the cuts.`);
  const edge = 4;                                                  // solid wood kept at the top and bottom
  const bw = zone === 'full' ? W - 2 * edge : clamp(+o.band || 60, 10, W - 2 * edge);
  const x0 = (W - bw) / 2, x1 = x0 + bw;
  const h = hingeCuts(pattern, x0, x1, edge, H - edge, { L, gap, pitch });
  const r = clamp(+o.corner || 4, 0, 20);
  const cut = [poly(roundPts(0, 0, W, H, r)), ...h.cuts];
  notes.push(`${MECH_HINGES[pattern]} hinge, ${h.cols} rows across a ${f1(bw)} mm wide band; cuts ${f1(L)} mm long with ${f1(gap)} mm of wood between them.`,
    'Bend it with the cut lines running along the wood grain. Thin plywood (3 mm) and MDF bend best; acrylic cracks.');
  const steps = ['Cut a small test piece first and bend it gently. If it cracks, make the cuts longer or the spacing bigger.',
    'Warm the hinge with a hair dryer for a tighter bend, then glue it to its frame or box.'];
  const part = { name: 'panel', label: `Bendy panel ${f1(W)} × ${f1(H)} mm`, w: f(W), h: f(H), cut, eng: [], score: [], res: 12, main: true };
  return { parts: [part], notes, warnings, steps, sizeText: `${f1(W)} × ${f1(H)} mm bendy panel`, title: 'Bendy panel', fit: { x0, x1, y0: edge, y1: H - edge, cols: h.cols, open: h.open } };
}
