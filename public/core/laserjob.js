// More laser output for Laser SVG Maker: material presets, DXF, job order, time estimate,
// G-code with tabs, perforation, lead-in, Z steps, 9-point origin and M3/M4, a material test card,
// a focus test and a job preview with travel lines.
// Works on the job object from machine.js sheetJob(): { W, H, eng: [ring], engRule, score: [ring], cut: [ring], raster }
// where a ring is { pts: [[x, y], ...], closed } in mm with y down (as in the SVG).
// Pure JS, browser and Node. (c) Doctor Saleem Andraws.
import { fillLines } from './machine.js';

const f3 = v => +(+v).toFixed(3);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// ---------------- materials ----------------
// Starting points for the Atomstack X20 Pro (20 W diode, GRBL S0 to S1000). Speeds in mm/min, power in %.
// Every board burns differently: always test a small square on a scrap first.
export const MATERIALS = {
  birch3: { label: 'Birch plywood 3 mm', cut: { speed: 400, power: 100, passes: 1 }, engrave: { speed: 6000, power: 25, lpmm: 10 }, score: { speed: 3000, power: 12 }, note: 'Starting point, test first. Turn the air assist on for cutting.' },
  birch5: { label: 'Birch plywood 5 mm', cut: { speed: 250, power: 100, passes: 2 }, engrave: { speed: 6000, power: 25, lpmm: 10 }, score: { speed: 3000, power: 12 }, note: 'Starting point, test first. Two passes with air assist; glue lines in cheap plywood may need a third.' },
  mdf3: { label: 'MDF 3 mm', cut: { speed: 300, power: 100, passes: 1 }, engrave: { speed: 6000, power: 30, lpmm: 10 }, score: { speed: 3000, power: 15 }, note: 'Starting point, test first. MDF smokes a lot: keep the room aired.' },
  basswood3: { label: 'Basswood 3 mm', cut: { speed: 600, power: 100, passes: 1 }, engrave: { speed: 7000, power: 20, lpmm: 10 }, score: { speed: 3500, power: 10 }, note: 'Starting point, test first. Soft wood: it cuts and burns faster than plywood.' },
  card: { label: 'Cardstock (about 0.3 mm)', cut: { speed: 3000, power: 30, passes: 1 }, engrave: { speed: 10000, power: 8, lpmm: 8 }, score: { speed: 6000, power: 8 }, note: 'Starting point, test first. Watch it closely: paper catches fire easily.' },
  leather: { label: 'Leather (2 mm, vegetable tanned)', cut: { speed: 500, power: 100, passes: 2 }, engrave: { speed: 6000, power: 20, lpmm: 10 }, score: { speed: 3000, power: 12 }, note: 'Starting point, test first. Use real leather only: fake leather (PVC) gives off poison gas.' },
  acrylicBlack: { label: 'Black acrylic 3 mm', cut: { speed: 150, power: 100, passes: 3 }, engrave: { speed: 4000, power: 40, lpmm: 10 }, score: { speed: 2000, power: 20 }, note: 'Starting point, test first. Only dark acrylic works: a diode laser cannot cut or mark clear or light acrylic.' },
  cork: { label: 'Cork sheet 3 mm', cut: { speed: 800, power: 80, passes: 1 }, engrave: { speed: 8000, power: 15, lpmm: 8 }, score: { speed: 4000, power: 10 }, note: 'Starting point, test first. Cork flares up easily: keep watching.' },
  slate: { label: 'Slate (engrave only)', cut: null, engrave: { speed: 3000, power: 60, lpmm: 10 }, score: { speed: 1500, power: 50 }, note: 'Starting point, test first. Engrave only: slate cannot be cut. Wipe the dust off after.' },
  aluminium: { label: 'Anodised aluminium (engrave only)', cut: null, engrave: { speed: 2000, power: 80, lpmm: 12 }, score: { speed: 1000, power: 80 }, note: 'Starting point, test first. Engrave only: it marks the coloured layer, it does not cut metal.' },
};

// A machine object (as in machine.js MACHINES) with a material's speeds and powers put in.
export function withMaterial(m, key) {
  const mat = typeof key === 'string' ? MATERIALS[key] : key;
  if (!mat) return m;
  return { ...m, engrave: { ...m.engrave, ...mat.engrave }, score: { ...m.score, ...mat.score }, cut: mat.cut ? { ...m.cut, ...mat.cut } : { ...m.cut, passes: 0 } };
}

// ---------------- small geometry ----------------
function closedPts(r) {
  const p = r.pts;
  if (!r.closed || p.length < 3) return p;
  const a = p[0], b = p[p.length - 1];
  return a[0] === b[0] && a[1] === b[1] ? p : [...p, a];
}
function polyLen(p) { let s = 0; for (let i = 1; i < p.length; i++) s += dist(p[i - 1], p[i]); return s; }
function ringLen(r) { return polyLen(closedPts(r)); }
function pointIn(pt, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function bbox(p) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of p) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  return { x0, y0, x1, y1 };
}
const boxIn = (a, b) => a.x0 >= b.x0 - 1e-6 && a.y0 >= b.y0 - 1e-6 && a.x1 <= b.x1 + 1e-6 && a.y1 <= b.y1 + 1e-6;

// For each ring: which closed rings lie inside it, and how deep it is (0 = not inside any other).
function nesting(rings) {
  const n = rings.length, bb = rings.map(r => bbox(r.pts)), inside = Array.from({ length: n }, () => []), depth = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    if (!rings[i].closed || rings[i].pts.length < 3) continue;
    for (let j = 0; j < n; j++) {
      if (i === j || !boxIn(bb[j], bb[i])) continue;
      const pj = rings[j].pts, probe = pj[Math.floor(pj.length / 2)] || pj[0];
      if (pointIn(probe, rings[i].pts) || pointIn(pj[0], rings[i].pts)) { inside[i].push(j); depth[j]++; }
    }
  }
  return { inside, depth };
}

// Rotate a closed ring so it starts at the vertex nearest to `at`; open paths may be reversed.
function bestStart(r, at) {
  const p = r.closed ? closedPts(r).slice(0, -1) : r.pts;
  if (!r.closed) {
    const a = dist(p[0], at), b = dist(p[p.length - 1], at);
    return b < a ? { ring: { ...r, pts: p.slice().reverse() }, d: b } : { ring: r, d: a };
  }
  const step = Math.max(1, Math.floor(p.length / 400));
  let bi = 0, bd = Infinity;
  for (let i = 0; i < p.length; i += step) { const d = dist(p[i], at); if (d < bd) { bd = d; bi = i; } }
  return { ring: { ...r, pts: [...p.slice(bi), ...p.slice(0, bi)] }, d: bd };
}
const endOf = r => (r.closed ? r.pts[0] : r.pts[r.pts.length - 1]);

function orderRings(rings, at, { innerFirst = true, nearest = true } = {}) {
  if (!rings.length) return { rings: [], end: at };
  const { inside, depth } = innerFirst ? nesting(rings) : { inside: rings.map(() => []), depth: rings.map(() => 0) };
  const done = new Array(rings.length).fill(false), out = [];
  let cur = at;
  for (let k = 0; k < rings.length; k++) {
    let best = -1, bestR = null, bestD = Infinity;
    for (let i = 0; i < rings.length; i++) {
      if (done[i] || inside[i].some(j => !done[j])) continue;
      if (!nearest) { best = i; bestR = rings[i]; break; }
      const c = bestStart(rings[i], cur);
      if (c.d < bestD) { bestD = c.d; best = i; bestR = c.ring; }
    }
    if (best < 0) { best = done.indexOf(false); bestR = rings[best]; } // only on odd overlaps
    done[best] = true;
    out.push({ ...bestR, depth: depth[best] });
    cur = endOf(bestR);
  }
  return { rings: out, end: cur };
}

// ---------------- job order ----------------
// Holes and inner shapes are cut before the outline that holds them, and the head takes the
// shortest hop to the next shape. Each closed shape starts at the corner nearest to the head.
export function optimizeJob(job, opts = {}) {
  const start = [0, job.H];
  const sc = orderRings(job.score || [], start, { ...opts, innerFirst: false });
  const ct = orderRings(job.cut || [], sc.end, opts);
  return { ...job, score: sc.rings, cut: ct.rings, optimized: true };
}

// ---------------- DXF (R12) ----------------
// Layers CUT (red), ENGRAVE (white/black) and SCORE (blue), units mm, y flipped so it opens right side up.
export function toDXF(job) {
  const o = [], add = (...kv) => { for (const v of kv) o.push(String(v)); };
  const Y = y => f3(job.H - y);
  add(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$INSBASE', 10, 0, 20, 0, 30, 0,
    9, '$EXTMIN', 10, 0, 20, 0, 30, 0, 9, '$EXTMAX', 10, f3(job.W), 20, f3(job.H), 30, 0, 0, 'ENDSEC');
  const layers = [['CUT', 1], ['ENGRAVE', 7], ['SCORE', 5]];
  add(0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LTYPE', 70, 1, 0, 'LTYPE', 2, 'CONTINUOUS', 70, 0, 3, 'Solid line', 72, 65, 73, 0, 40, 0, 0, 'ENDTAB');
  add(0, 'TABLE', 2, 'LAYER', 70, layers.length);
  for (const [nm, col] of layers) add(0, 'LAYER', 2, nm, 70, 0, 62, col, 6, 'CONTINUOUS');
  add(0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');
  const put = (r, layer) => {
    let p = r.pts;
    if (r.closed && p.length > 2) { const a = p[0], b = p[p.length - 1]; if (a[0] === b[0] && a[1] === b[1]) p = p.slice(0, -1); }
    if (p.length < 2) return;
    if (p.length === 2 && !r.closed) {
      add(0, 'LINE', 8, layer, 10, f3(p[0][0]), 20, Y(p[0][1]), 30, 0, 11, f3(p[1][0]), 21, Y(p[1][1]), 31, 0);
      return;
    }
    add(0, 'POLYLINE', 8, layer, 66, 1, 10, 0, 20, 0, 30, 0, 70, r.closed ? 1 : 0);
    for (const [x, y] of p) add(0, 'VERTEX', 8, layer, 10, f3(x), 20, Y(y), 30, 0);
    add(0, 'SEQEND', 8, layer);
  };
  for (const r of job.eng || []) put(r, 'ENGRAVE');
  for (const r of job.score || []) put(r, 'SCORE');
  for (const r of job.cut || []) put(r, 'CUT');
  add(0, 'ENDSEC', 0, 'EOF');
  return o.join('\r\n') + '\r\n';
}

// ---------------- splitting a path into burn and gap parts ----------------
// gaps: sorted [[s0, s1], ...] in mm along the path. Returns [{ on, pts }] pieces in order.
function splitAlong(p, gaps) {
  if (!gaps.length) return [{ on: true, pts: p }];
  const out = []; let cur = { on: true, pts: [p[0]] }, s = 0, gi = 0;
  const flip = pt => { cur.pts.push(pt); if (cur.pts.length > 1) out.push(cur); cur = { on: !cur.on, pts: [pt] }; };
  // boundaries in order: gap starts and ends
  const marks = []; for (const [a, b] of gaps) marks.push([a, false], [b, true]);
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], L = dist(a, b);
    while (gi < marks.length && marks[gi][0] <= s + L + 1e-9) {
      const t = L > 0 ? Math.max(0, Math.min(1, (marks[gi][0] - s) / L)) : 0;
      const pt = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      if (cur.on === !marks[gi][1]) flip(pt);
      gi++;
    }
    cur.pts.push(b); s += L;
  }
  if (cur.pts.length > 1) out.push(cur);
  return out.filter(q => q.pts.length > 1 && polyLen(q.pts) > 1e-6);
}
function tabGaps(L, { count = 0, everyMM = 0, sizeMM = 0.6 } = {}) {
  let n = Math.max(count || 0, everyMM > 0 ? Math.floor(L / everyMM) : 0);
  if (!n || sizeMM <= 0 || L < 4 * sizeMM) return [];
  n = Math.min(n, Math.floor(L / (3 * sizeMM)));
  const gaps = [];
  for (let i = 0; i < n; i++) { const c = (i + 0.5) * L / n; gaps.push([c - sizeMM / 2, c + sizeMM / 2]); }
  return gaps;
}
function perfGaps(L, { cutMM = 0, skipMM = 0 } = {}) {
  if (!(cutMM > 0 && skipMM > 0)) return [];
  const gaps = [];
  for (let s = cutMM; s < L; s += cutMM + skipMM) gaps.push([s, Math.min(L, s + skipMM)]);
  return gaps;
}

// ---------------- G-code with more options ----------------
// opts: origin 'here' | 'home'; anchor 'bl'|'bc'|'br'|'ml'|'c'|'mr'|'tl'|'tc'|'tr' (where the head stands, with origin 'here');
// dynamic: true = M4 (power follows speed, best for engraving), false = M3 constant;
// tabs: { count, everyMM, sizeMM } small uncut bridges on the outer outlines that keep pieces in the sheet;
// perforate: { cutMM, skipMM, on: 'cut' | 'score' } dashed tear-off lines;
// leadInMM: start each closed cut this far away, on the waste side; zStepMM: lower Z by this after each cut pass;
// crossHatch: engrave a second time across; optimize: inner first and shortest hops (default true).
export function toGcodePlus(job, m, opts = {}) {
  const o = { origin: 'here', anchor: 'bl', dynamic: true, tabs: null, perforate: null, leadInMM: 0, zStepMM: 0, crossHatch: false, optimize: true, overscanMM: 1.5, name: 'Laser SVG Maker', ...opts };
  if (o.origin === 'home') o.anchor = 'bl';
  const jb = o.optimize ? optimizeJob(job) : job;
  const S = pct => Math.round(Math.max(0, Math.min(100, pct)) / 100 * (m.sMax || 1000));
  const ax = { l: 0, c: job.W / 2, r: job.W }, ay = { b: 0, m: job.H / 2, t: job.H };
  const anc = o.anchor === 'c' ? ['c', 'm'] : [o.anchor[1] === 'c' ? 'c' : o.anchor[1], o.anchor[0]];
  const dx = ax[anc[0]] ?? 0, dy = ay[anc[1]] ?? 0;
  const X = x => f3(x - dx), Y = y => f3(job.H - y - dy);
  const g = []; let cx = 0, cy = job.H, time = 0, on = false;
  const travel = (x, y) => { g.push(`G0 X${X(x)} Y${Y(y)} S0`); time += dist([cx, cy], [x, y]) / (m.maxSpeed || 6000) * 60; cx = x; cy = y; on = false; };
  const burn = (x, y, F, s) => { g.push(`G1 X${X(x)} Y${Y(y)}${on ? '' : ` F${F} S${s}`}`); time += dist([cx, cy], [x, y]) / F * 60; cx = x; cy = y; on = true; };
  const title = String(o.name).replace(/[^\x20-\x7e]/g, '').replace(/^[-_ ]+/, '') || 'design';
  const where = { bl: 'front-left corner', bc: 'front middle', br: 'front-right corner', ml: 'left middle', c: 'centre', mr: 'right middle', tl: 'back-left corner', tc: 'back middle', tr: 'back-right corner' }[o.anchor] || 'front-left corner';
  g.push(`; ${title}`, '; Made with Laser SVG Maker, (c) Doctor Saleem Andraws',
    `; Job ${f3(job.W)} x ${f3(job.H)} mm. Speeds and powers are starting points: test on a scrap first.`,
    o.origin === 'here' ? `; The laser head stands at the ${where} of the job when you start.` : '; The front-left corner of the job is the machine home corner (0,0).',
    'G21', 'G90', 'G94', 'M5');
  if (o.origin === 'here') g.push('G92 X0 Y0');
  g.push(`${o.dynamic ? 'M4' : 'M3'} S0`);

  const scan = (lines, s, vertical) => {
    const p = S(s.power), F = s.speed, over = o.overscanMM;
    let dir = 1;
    for (const { y, segs } of lines) {
      const list = dir > 0 ? segs : segs.map(([a, b]) => [b, a]).reverse();
      const P = (u, v) => vertical ? [v, u] : [u, v]; // vertical: scan line runs along y
      const ua = list[0][0] - over * dir;
      travel(...P(ua, y));
      g.push(`G1 ${vertical ? 'Y' : 'X'}${vertical ? Y(list[0][0]) : X(list[0][0])} F${F} S0`); time += over / F * 60;
      for (let i = 0; i < list.length; i++) {
        const [a, b] = list[i];
        if (i) g.push(`G1 ${vertical ? 'Y' + Y(a) : 'X' + X(a)} S0`);
        g.push(`G1 ${vertical ? 'Y' + Y(b) : 'X' + X(b)} S${p}`);
        time += (Math.abs(b - a) + (i ? Math.abs(a - list[i - 1][1]) : 0)) / F * 60;
      }
      const ue = list[list.length - 1][1] + over * dir;
      g.push(`G1 ${vertical ? 'Y' + Y(ue) : 'X' + X(ue)} S0`); time += over / F * 60;
      const end = P(ue, y); cx = end[0]; cy = end[1]; on = false;
      dir = -dir;
    }
  };
  const swapRings = rings => rings.map(r => ({ ...r, pts: r.pts.map(([x, y]) => [y, x]) }));
  if (jb.eng?.length) {
    g.push(`; engrave: ${m.engrave.speed} mm/min, ${m.engrave.power}% power`);
    const step = 1 / (m.engrave.lpmm || 10);
    scan(fillLines(jb.eng, jb.engRule || 'evenodd', step, job.H), m.engrave, false);
    if (o.crossHatch) { g.push('; engrave across (cross-hatch)'); scan(fillLines(swapRings(jb.eng), jb.engRule || 'evenodd', step, job.W), m.engrave, true); }
  }
  if (jb.raster) { g.push('; photo'); scan(rasterLines(jb.raster), m.engrave, false); }

  const trace = (rings, s, passes, label, kind) => {
    const p = S(s.power), F = s.speed;
    g.push(`; ${label}: ${F} mm/min, ${s.power}% power${passes > 1 ? `, ${passes} passes` : ''}`);
    for (const r of rings) {
      const pts = closedPts(r), L = polyLen(pts);
      const gaps = [];
      if (o.perforate && (o.perforate.on || 'cut') === kind) gaps.push(...perfGaps(L, o.perforate));
      else if (kind === 'cut' && o.tabs && r.closed && !(r.depth % 2)) gaps.push(...tabGaps(L, o.tabs));
      gaps.sort((a, b) => a[0] - b[0]);
      const pieces = splitAlong(pts, gaps);
      for (let k = 0; k < passes; k++) {
        if (k && o.zStepMM > 0) { g.push('G91', `G0 Z${f3(-o.zStepMM)}`, 'G90'); }
        let first = true;
        for (const pc of pieces) {
          if (!pc.on) { travel(...pc.pts[pc.pts.length - 1]); continue; }
          if (first && o.leadInMM > 0 && kind === 'cut' && r.closed && pts.length > 2) {
            const a = pc.pts[0], b = pc.pts[1], len = dist(a, b) || 1;
            const nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len; // one of the two normals
            let lp = [a[0] + nx * o.leadInMM, a[1] + ny * o.leadInMM];
            // decide the side from a point just off the middle of the first edge (a corner start sits on two edges)
            const k = Math.min(0.3, len / 4), probe = [(a[0] + b[0]) / 2 + nx * k, (a[1] + b[1]) / 2 + ny * k];
            const outside = !pointIn(probe, pts), wantOutside = !(r.depth % 2); // outline: waste is outside; hole: waste is inside
            if (outside !== wantOutside) lp = [a[0] - nx * o.leadInMM, a[1] - ny * o.leadInMM];
            travel(...lp); burn(a[0], a[1], F, p);
          } else if (dist([cx, cy], pc.pts[0]) > 1e-6) travel(...pc.pts[0]);
          for (let i = 1; i < pc.pts.length; i++) burn(pc.pts[i][0], pc.pts[i][1], F, p);
          g.push('G1 S0'); on = false; first = false;
        }
      }
      if (passes > 1 && o.zStepMM > 0) g.push('G91', `G0 Z${f3(o.zStepMM * (passes - 1))}`, 'G90');
    }
  };
  if (jb.score?.length) trace(jb.score, m.score, 1, 'score', 'score');
  if (jb.cut?.length && m.cut && (m.cut.passes ?? 1) > 0) trace(jb.cut, m.cut, Math.max(1, Math.round(m.cut.passes || 1)), 'cut', 'cut');
  g.push('M5 S0', 'G0 X0 Y0', ...(o.origin === 'here' ? ['G92.1'] : []), 'M2', '');
  return { text: g.join('\n'), seconds: Math.round(time), minutes: Math.ceil(time / 60), lines: g.length };
}

// Burn segments of a dithered photo (1 = burn); same as machine.js, which keeps its copy private.
function rasterLines(rs) {
  const { pixels, w, h, x, y, dw, dh } = rs, px = dw / w, py = dh / h, out = [];
  for (let j = 0; j < h; j++) {
    const segs = []; let i = 0;
    while (i < w) {
      while (i < w && pixels[j * w + i] !== 0) i++;
      const s = i; while (i < w && pixels[j * w + i] === 0) i++;
      if (i > s) segs.push([x + s * px, x + i * px]);
    }
    if (segs.length) out.push({ y: y + (j + 0.5) * py, segs });
  }
  return out;
}

// ---------------- job preview and estimate ----------------
// Operations in the order the laser does them, and the empty (travel) moves between them as one path.
export function previewPath(job, { optimize = true } = {}) {
  const jb = optimize ? optimizeJob(job) : job;
  const order = []; let cur = [0, job.H], travelMM = 0; const d = [];
  const hop = to => { if (dist(cur, to) > 0.05) { d.push(`M${f3(cur[0])} ${f3(cur[1])}L${f3(to[0])} ${f3(to[1])}`); travelMM += dist(cur, to); } };
  if (jb.eng?.length) {
    const lines = fillLines(jb.eng, jb.engRule || 'evenodd', 1 / 10, job.H);
    if (lines.length) {
      const a = [lines[0].segs[0][0], lines[0].y], last = lines[lines.length - 1];
      hop(a); order.push({ kind: 'engrave', start: a, end: [last.segs[last.segs.length - 1][1], last.y], rows: lines.length });
      cur = order[order.length - 1].end;
    }
  }
  for (const [kind, rings] of [['score', jb.score || []], ['cut', jb.cut || []]]) {
    rings.forEach((r, index) => {
      if (r.pts.length < 2) return;
      hop(r.pts[0]); const end = endOf(r);
      order.push({ kind, index, start: r.pts[0], end, lengthMM: ringLen(r), d: 'M' + closedPts(r).map(p => `${f3(p[0])} ${f3(p[1])}`).join('L') + (r.closed ? 'Z' : '') });
      cur = end;
    });
  }
  hop([0, job.H]);
  return { travel: d.join(''), order, travelMM };
}

// Lengths and an estimate of the time the job takes. m: machine with engrave/score/cut speeds (mm/min) and maxSpeed.
export function jobStats(job, m) {
  const cutRings = job.cut || [], passes = m.cut ? Math.max(0, Math.round(m.cut.passes ?? 1)) : 0;
  const cutMM = cutRings.reduce((s, r) => s + ringLen(r), 0);
  const scoreMM = (job.score || []).reduce((s, r) => s + ringLen(r), 0);
  let engraveMM = 0, engMoveMM = 0;
  if (job.eng?.length) {
    const lines = fillLines(job.eng, job.engRule || 'evenodd', 1 / (m.engrave?.lpmm || 10), job.H);
    for (const { segs } of lines) {
      for (const [a, b] of segs) engraveMM += b - a;
      engMoveMM += segs[segs.length - 1][1] - segs[0][0] + 3; // line width plus overscan both ends
    }
  }
  if (job.raster) for (const { segs } of rasterLines(job.raster)) { for (const [a, b] of segs) engraveMM += b - a; engMoveMM += segs[segs.length - 1][1] - segs[0][0] + 3; }
  const { travelMM } = previewPath(job);
  const v = (s, dflt) => Math.max(1, s?.speed || dflt);
  const seconds = Math.round(
    engMoveMM / v(m.engrave, 3000) * 60 + scoreMM / v(m.score, 2000) * 60 +
    cutMM * passes / v(m.cut, 300) * 60 + travelMM / Math.max(1, m.maxSpeed || 6000) * 60);
  const min = seconds / 60;
  const minutesText = seconds < 60 ? 'under a minute' : min < 90 ? `about ${Math.round(min)} min` : `about ${Math.floor(min / 60)} h ${Math.round(min % 60)} min`;
  const parts = { engrave: engMoveMM / v(m.engrave, 3000) * 60, score: scoreMM / v(m.score, 2000) * 60, cut: cutMM * passes / v(m.cut, 300) * 60, moves: travelMM / Math.max(1, m.maxSpeed || 6000) * 60 };
  return { cutMM: Math.round(cutMM), scoreMM: Math.round(scoreMM), engraveMM: Math.round(engraveMM), travelMM: Math.round(travelMM), seconds, minutesText, parts };
}

// ---------------- a tiny number font (7 segments as filled bars) ----------------
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g', '%': '', '.': '' };
function digitRects(ch, x, y, w, h) {
  const t = Math.max(0.35, w * 0.22), r = [], hh = h / 2;
  const seg = { a: [x, y, w, t], b: [x + w - t, y, t, hh], c: [x + w - t, y + hh, t, hh], d: [x, y + h - t, w, t], e: [x, y + hh, t, hh], f: [x, y, t, hh], g: [x, y + hh - t / 2, w, t] };
  if (ch === '.') return [[x + w / 2 - t / 2, y + h - t, t, t]];
  for (const s of SEG[ch] ?? '') r.push(seg[s]);
  return r;
}
const rectRing = ([x, y, w, h]) => ({ pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], closed: true });
// Filled number rings, left edge at x, top at y, each digit w × h with a gap of w/3.
export function numberRings(text, x, y, w = 1.6, h = 2.8) {
  const out = []; let cx = x;
  for (const ch of String(text)) { for (const rc of digitRects(ch, cx, y, w, h)) out.push(rectRing(rc)); cx += ch === '.' ? w * 0.6 : w * 1.35; }
  return out;
}
const numberWidth = (text, w = 1.6) => [...String(text)].reduce((s, ch) => s + (ch === '.' ? w * 0.6 : w * 1.35), 0) - w * 0.35;

const ringsToD = rings => rings.map(r => 'M' + r.pts.map(p => `${f3(p[0])} ${f3(p[1])}`).join('L') + (r.closed ? 'Z' : '')).join('');
function svgOf(W, H, { eng = [], score = [], cut = [] }, note) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${f3(W)}mm" height="${f3(H)}mm" viewBox="0 0 ${f3(W)} ${f3(H)}">\n<title>${note}</title>\n<desc>Made with Laser SVG Maker, (c) Doctor Saleem Andraws.</desc>\n` +
    (eng.length ? `<g id="engrave" fill="#000000" stroke="none"><path d="${ringsToD(eng)}"/></g>\n` : '') +
    (score.length ? `<g id="score" fill="none" stroke="#0000ff" stroke-width="0.1"><path d="${ringsToD(score)}"/></g>\n` : '') +
    (cut.length ? `<g id="cut" fill="none" stroke="#ff0000" stroke-width="0.1"><path d="${ringsToD(cut)}"/></g>\n` : '') + '</svg>\n';
}

// ---------------- material test card ----------------
// Squares with speed across (columns) and power down (rows). Each square burns at its own setting,
// so the G-code (not the SVG alone) carries the test; the SVG is for looking and for LightBurn users who set it by hand.
export function testGrid({ material = 'birch3', m = null, rows = 5, cols = 5, speedMin, speedMax, powerMin, powerMax, size = 10, mode = 'engrave', cutOut = true, origin = 'here' } = {}) {
  const mat = typeof material === 'string' ? MATERIALS[material] : material;
  const base = mat?.[mode === 'cut' ? 'cut' : 'engrave'] || { speed: 3000, power: 30 };
  const sMax = m?.sMax || 1000, maxSpeed = m?.maxSpeed || 12000;
  const smin = speedMin ?? Math.round(base.speed * 0.5), smax = speedMax ?? Math.round(base.speed * 1.5);
  const pmin = powerMin ?? Math.max(5, Math.round(base.power * 0.5)), pmax = powerMax ?? Math.min(100, Math.round(base.power * 1.5) || 100);
  rows = Math.max(1, Math.min(10, rows | 0)); cols = Math.max(1, Math.min(10, cols | 0));
  const lerp = (a, b, i, n) => n > 1 ? a + (b - a) * i / (n - 1) : a;
  const speeds = Array.from({ length: cols }, (_, i) => Math.round(lerp(smin, smax, i, cols) / 10) * 10);
  const powers = Array.from({ length: rows }, (_, i) => Math.round(lerp(pmin, pmax, i, rows)));
  const gap = 4, dw = 1.3, dh = 2.4, left = 3 + numberWidth('100', dw) + 3, top = 3 + dh + 3;
  const W = left + cols * (size + gap) - gap + 3, H = top + rows * (size + gap) - gap + 3;
  const eng = [], cut = [], cells = [];
  speeds.forEach((sp, c) => { const x = left + c * (size + gap); eng.push(...numberRings(sp, x + (size - numberWidth(sp, dw)) / 2, 3, dw, dh)); });
  powers.forEach((pw, r) => { const y = top + r * (size + gap); eng.push(...numberRings(pw, 3, y + (size - dh) / 2, dw, dh)); });
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = left + c * (size + gap), y = top + r * (size + gap);
    cells.push({ x, y, size, speed: speeds[c], power: powers[r] });
  }
  if (cutOut) cut.push({ pts: [[0, 0], [W, 0], [W, H], [0, H], [0, 0]], closed: true });
  const cellRings = cells.map(cl => rectRing([cl.x, cl.y, cl.size, cl.size]));
  const job = { W, H, eng: mode === 'cut' ? eng : [...eng, ...cellRings], engRule: 'nonzero', score: [], cut: mode === 'cut' ? [...cellRings, ...cut] : cut, raster: null };
  // G-code: labels at the material's own engrave setting, then each square at its own setting, then the card outline.
  const labelM = { sMax, maxSpeed, engrave: mat?.engrave || { speed: 6000, power: 25, lpmm: 10 }, score: { speed: 3000, power: 10 }, cut: { ...(mat?.cut || { speed: 400, power: 100 }), passes: mat?.cut?.passes || 1 } };
  const g = [`; Material test card: ${mat?.label || 'material'}, ${mode}. Speed (mm/min) across, power (%) down.`, '; Made with Laser SVG Maker, (c) Doctor Saleem Andraws'];
  const body = t => t.split('\n').filter(l => l && !/^(;|G21|G90|G94|G92|M2|M5|M4 S0|M3 S0|G0 X0 Y0$|G92\.1)/.test(l));
  g.push('G21', 'G90', 'G94', 'M5'); if (origin === 'here') g.push('G92 X0 Y0'); g.push('M4 S0');
  g.push('; labels', ...body(toGcodePlus({ W, H, eng, engRule: 'nonzero', score: [], cut: [] }, labelM, { origin: 'home', optimize: false }).text));
  for (const cl of cells) {
    const mm = { ...labelM, engrave: { speed: Math.min(cl.speed, maxSpeed), power: cl.power, lpmm: labelM.engrave.lpmm }, cut: { speed: cl.speed, power: cl.power, passes: 1 } };
    const one = { W, H, eng: mode === 'cut' ? [] : [rectRing([cl.x, cl.y, cl.size, cl.size])], engRule: 'nonzero', score: [], cut: mode === 'cut' ? [rectRing([cl.x, cl.y, cl.size, cl.size])] : [], raster: null };
    g.push(`; square ${cl.speed} mm/min, ${cl.power}%`, ...body(toGcodePlus(one, mm, { origin: 'home', optimize: false }).text));
  }
  if (cutOut && labelM.cut.speed) g.push('; cut the card out', ...body(toGcodePlus({ W, H, eng: [], score: [], cut, raster: null }, labelM, { origin: 'home', optimize: false }).text));
  g.push('M5 S0', 'G0 X0 Y0', ...(origin === 'here' ? ['G92.1'] : []), 'M2', '');
  const svg = svgOf(W, H, job, `Material test card ${mode}`);
  return { svg, job, gcode: g.join('\n'), cells, speeds, powers, W, H };
}

// ---------------- focus test ----------------
// The laser has no Z motor, so this is the ramp method: set one end of a scrap 10 mm higher than the other,
// burn the long line, and the thinnest point shows the best focus height (read it off the numbered ticks).
// With useZ (a machine with a Z axis) it burns short lines, lowering Z by stepMM each time.
export function focusTest({ length = 100, ticks = 10, speed = 3000, power = 30, useZ = false, count = 10, startZ = -5, stepMM = 1, m = null, origin = 'here' } = {}) {
  const sMax = m?.sMax || 1000, S = Math.round(power / 100 * sMax), eng = [], score = [];
  let W, H;
  if (!useZ) {
    W = length + 10; H = 16;
    score.push({ pts: [[5, 6], [5 + length, 6]], closed: false });
    for (let i = 0; i <= ticks; i++) {
      const x = 5 + i * length / ticks;
      score.push({ pts: [[x, 8], [x, 10]], closed: false });
      const label = String(i);
      eng.push(...numberRings(label, x - numberWidth(label, 1.2) / 2, 11.5, 1.2, 2.2));
    }
  } else {
    W = 40; H = count * 6 + 4;
    for (let i = 0; i < count; i++) {
      score.push({ pts: [[12, 4 + i * 6], [36, 4 + i * 6]], closed: false });
      eng.push(...numberRings(i + 1, 3, 2.8 + i * 6, 1.2, 2.2));
    }
  }
  const job = { W, H, eng, engRule: 'nonzero', score, cut: [], raster: null };
  const Y = y => f3(H - y), g = ['; Focus test. Made with Laser SVG Maker, (c) Doctor Saleem Andraws', 'G21', 'G90', 'G94', 'M5'];
  if (origin === 'here') g.push('G92 X0 Y0');
  g.push('M4 S0');
  const numbersM = { sMax, maxSpeed: m?.maxSpeed || 12000, engrave: { speed: 6000, power: Math.min(40, power), lpmm: 10 }, score: { speed, power }, cut: { speed: 400, power: 100, passes: 0 } };
  g.push(...toGcodePlus({ W, H, eng, engRule: 'nonzero', score: [], cut: [] }, numbersM, { origin: 'home', optimize: false }).text.split('\n').filter(l => l && !/^(;|G21|G90|G94|G92|M2|M5|M4 S0|G0 X0 Y0$)/.test(l)));
  score.forEach((r, i) => {
    if (useZ) g.push('G90', `G0 Z${f3(startZ + i * stepMM)}`);
    g.push(`G0 X${f3(r.pts[0][0])} Y${Y(r.pts[0][1])} S0`, `G1 X${f3(r.pts[1][0])} Y${Y(r.pts[1][1])} F${speed} S${S}`, 'G1 S0');
  });
  g.push('M5 S0', ...(useZ ? ['G0 Z0'] : []), 'G0 X0 Y0', ...(origin === 'here' ? ['G92.1'] : []), 'M2', '');
  return { svg: svgOf(W, H, job, 'Focus test'), job, gcode: g.join('\n') };
}

// ---------------- slot fit test ----------------
// A strip with slots a little narrower and wider than the wood, each with its width burnt under it, and a
// small tab of the same wood. Push the tab into each slot: the one it slides into snugly is the slot to use.
export function fitTest({ t = 3, step = 0.1, count = 9, depth = 10, m = null, gopts = {} } = {}) {
  t = Math.max(0.5, Math.min(20, +t || 3)); step = Math.max(0.02, Math.min(0.5, +step || 0.1));
  count = Math.max(3, Math.min(15, count | 0)); depth = Math.max(4, Math.min(30, depth));
  const widths = Array.from({ length: count }, (_, i) => Math.round((t + (i - (count - 1) / 2) * step) * 100) / 100);
  const dw = 1.3, dh = 2.4, label = w => w.toFixed(step < 0.1 ? 2 : 1);
  const space = Math.max(8, numberWidth(label(widths[widths.length - 1]), dw) + 3), margin = 5;
  const plateW = margin * 2 + widths.reduce((s, w) => s + w, 0) + space * (count - 1);
  const plateH = depth + dh + 10;
  const pts = [[0, 0]], eng = [], slots = [];
  let x = margin;
  for (const w of widths) {
    pts.push([x, 0], [x, depth], [x + w, depth], [x + w, 0]);
    slots.push({ x, w });
    const txt = label(w);
    eng.push(...numberRings(txt, x + w / 2 - numberWidth(txt, dw) / 2, depth + 3, dw, dh));
    x += w + space;
  }
  pts.push([plateW, 0], [plateW, plateH], [0, plateH], [0, 0]);
  const tabW = 30, tabH = 14, tx = plateW + 4;
  const cut = [{ pts, closed: true }, { pts: [[tx, 0], [tx + tabW, 0], [tx + tabW, tabH], [tx, tabH], [tx, 0]], closed: true }];
  const W = tx + tabW, H = plateH;
  const job = { W, H, eng, engRule: 'nonzero', score: [], cut, raster: null };
  const g = m ? toGcodePlus(job, m, { ...gopts, name: 'slot fit test' }) : null;
  return { svg: svgOf(W, H, job, `Slot fit test for ${t} mm wood`), gcode: g?.text || '', minutes: g?.minutes, job, widths, slots, W, H };
}

// Kerf test: a strip 100 mm long cut into ten 10 mm pieces (numbered). Push them tight together and measure:
// each piece loses one kerf, so kerf = (100 - measured) / 10.
export function kerfTest({ n = 10, w = 10, h = 22, m = null, gopts = {} } = {}) {
  const L = n * w, x0 = 2, y0 = 2, cut = [{ pts: [[x0, y0], [x0 + L, y0], [x0 + L, y0 + h], [x0, y0 + h], [x0, y0]], closed: true }], eng = [];
  for (let i = 1; i < n; i++) cut.push({ pts: [[x0 + i * w, y0], [x0 + i * w, y0 + h]], closed: false });
  for (let i = 0; i < n; i++) { const t = String(i + 1); eng.push(...numberRings(t, x0 + i * w + w / 2 - numberWidth(t, 1.3) / 2, y0 + h / 2 - 1.2, 1.3, 2.4)); }
  const W = L + 4, H = h + 4, job = { W, H, eng, engRule: 'nonzero', score: [], cut, raster: null };
  const g = m ? toGcodePlus(job, m, { ...gopts, name: 'kerf test' }) : null;
  return { svg: svgOf(W, H, job, 'Kerf test: cut, push the 10 pieces together, measure; kerf = (100 - measured) / 10'), gcode: g?.text || '', job, W, H };
}
