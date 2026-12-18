// Machine output for Laser SVG Maker: laser profiles, a LightBurn project with the layers set,
// and GRBL G-code (LaserGRBL, the machine's memory card, or straight over a USB cable).
// Pure JS, works in the browser and in Node. (c) Doctor Saleem Andraws.
import { pathToRings } from './svgimport.js';

// Starting points for 3 mm plywood. Every wood burns differently: test on a scrap first.
export const MACHINES = {
  x20pro: {
    label: 'Atomstack X20 Pro (20 W, 400 × 400 mm)', bedW: 400, bedH: 400, sMax: 1000, maxSpeed: 12000,
    engrave: { speed: 6000, power: 25, lpmm: 10 }, score: { speed: 3000, power: 12 }, cut: { speed: 400, power: 100, passes: 1 },
  },
  other: {
    label: 'Another laser (300 × 300 mm)', bedW: 300, bedH: 300, sMax: 1000, maxSpeed: 6000,
    engrave: { speed: 3000, power: 30, lpmm: 10 }, score: { speed: 2000, power: 15 }, cut: { speed: 300, power: 100, passes: 2 },
  },
};

const f3 = v => +(+v).toFixed(3);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

// Everything a sheet will burn, in mm with y down (as in the SVG).
// res is the app's result; sheet one of res.sheets.
export function sheetJob(res, sheet) {
  const pv = sheet.preview || {};
  const rings = (d, tol) => (d ? pathToRings(d, tol) : []).filter(r => r.pts.length > 1);
  const job = {
    W: pv.Wmm, H: pv.Hmm,
    eng: rings(pv.eng, 0.03).filter(r => r.closed && r.pts.length > 2), engRule: pv.engRule || 'evenodd',
    score: rings(pv.score, 0.05), cut: rings(pv.cut, 0.03), raster: null,
  };
  if (res.photo && pv.imageSvg) {
    const a = k => +((pv.imageSvg.match(new RegExp(`\\b${k}="([-\\d.]+)"`)) || [])[1] || 0);
    job.raster = { ...res.photo, x: a('x'), y: a('y'), dw: a('width'), dh: a('height') };
  }
  return job;
}

const area = pts => { let s = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) s += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]); return s / 2; };
const bboxArea = pts => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return (x1 - x0) * (y1 - y0); };

// ---------------- LightBurn project (.lbrn2) ----------------
// Layers use LightBurn's own colours: 00 black = engrave (fill), 01 blue = score (line), 02 red = cut (line).
export function toLightBurn(job, m, { name = 'Laser SVG Maker' } = {}) {
  const L = [];
  const setting = (type, index, nm, s, priority, extra = '') =>
    `    <CutSetting type="${type}">\n        <index Value="${index}"/>\n        <name Value="${esc(nm)}"/>\n        <minPower Value="${type === 'Scan' ? 0 : Math.min(s.power, 10)}"/>\n        <maxPower Value="${s.power}"/>\n        <minPower2 Value="${type === 'Scan' ? 0 : Math.min(s.power, 10)}"/>\n        <maxPower2 Value="${s.power}"/>\n        <speed Value="${f3(s.speed / 60)}"/>\n        <priority Value="${priority}"/>\n        <numPasses Value="${s.passes || 1}"/>${extra}\n    </CutSetting>`;
  const used = { eng: job.eng.length > 0, score: job.score.length > 0, cut: job.cut.length > 0 };
  if (used.eng) L.push(setting('Scan', 0, 'Engrave', m.engrave, 0, `\n        <interval Value="${f3(1 / (m.engrave.lpmm || 10))}"/>`));
  if (used.score) L.push(setting('Cut', 1, 'Score', m.score, 1));
  if (used.cut) L.push(setting('Cut', 2, 'Cut', m.cut, 2));
  const shape = (r, index) => {
    const pts = r.pts.slice(); if (r.closed && pts.length > 2) { const a = pts[0], b = pts[pts.length - 1]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) pts.pop(); }
    if (pts.length < 2) return '';
    const v = pts.map(([x, y]) => `V${f3(x)} ${f3(job.H - y)}c0x1c1x1`).join('');
    const n = pts.length, prims = [];
    for (let i = 0; i < n - 1; i++) prims.push(`L${i} ${i + 1}`);
    if (r.closed) prims.push(`L${n - 1} 0`);
    return `    <Shape Type="Path" CutIndex="${index}">\n        <XForm>1 0 0 1 0 0</XForm>\n        <VertList>${v}</VertList>\n        <PrimList>${prims.join('')}</PrimList>\n    </Shape>`;
  };
  for (const r of job.eng) L.push(shape(r, 0));
  for (const r of job.score) L.push(shape(r, 1));
  for (const r of job.cut) L.push(shape(r, 2));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<LightBurnProject AppVersion="1.7.00" FormatVersion="1" MaterialHeight="0" MirrorX="False" MirrorY="False">\n${L.filter(Boolean).join('\n')}\n    <Notes ShowOnLoad="0" Notes="${esc(name + '. Made with Laser SVG Maker, (c) Doctor Saleem Andraws. Speeds and powers are starting points for 3 mm plywood: test on a scrap first.')}"/>\n</LightBurnProject>\n`;
}

// ---------------- fill lines for engraving ----------------
// Burn segments per scan line: [{ y, segs: [[x0, x1], ...] }], y in mm (y down).
export function fillLines(rings, rule, step, H) {
  const edges = [];
  for (const r of rings) {
    const p = r.pts, n = p.length;
    for (let i = 0; i < n; i++) {
      const a = p[i], b = p[(i + 1) % n];
      if (a[1] === b[1]) continue;
      const up = a[1] < b[1];
      const [lo, hi] = up ? [a, b] : [b, a];
      edges.push({ y0: lo[1], y1: hi[1], x0: lo[0], k: (hi[0] - lo[0]) / (hi[1] - lo[1]), w: up ? 1 : -1 });
    }
  }
  const rows = Math.ceil(H / step), buckets = Array.from({ length: rows }, () => []);
  for (const e of edges) {
    const r0 = Math.max(0, Math.ceil(e.y0 / step - 0.5)), r1 = Math.min(rows - 1, Math.ceil(e.y1 / step - 0.5) - 1);
    for (let ri = r0; ri <= r1; ri++) buckets[ri].push(e);
  }
  const out = [];
  for (let ri = 0; ri < rows; ri++) {
    const y = (ri + 0.5) * step, xs = [];
    for (const e of buckets[ri]) if (y >= e.y0 && y < e.y1) xs.push([e.x0 + (y - e.y0) * e.k, e.w]);
    if (xs.length < 2) continue;
    xs.sort((a, b) => a[0] - b[0]);
    const segs = [];
    let wind = 0, start = 0;
    for (const [x, w] of xs) {
      const before = rule === 'nonzero' ? wind !== 0 : (wind & 1) === 1;
      wind += rule === 'nonzero' ? w : 1;
      const after = rule === 'nonzero' ? wind !== 0 : (wind & 1) === 1;
      if (!before && after) start = x; else if (before && !after && x - start > 0.02) {
        const last = segs[segs.length - 1];
        if (last && start - last[1] < 0.05) last[1] = x; else segs.push([start, x]);
      }
    }
    if (segs.length) out.push({ y, segs });
  }
  return out;
}

// Burn segments of a dithered photo (1 = burn).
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

// ---------------- GRBL G-code ----------------
// origin 'home': the job's front-left corner is the machine's 0,0 (after homing).
// origin 'here': the job's front-left corner is wherever the laser head stands when you start.
export function toGcode(job, m, { origin = 'home', name = 'Laser SVG Maker' } = {}) {
  const S = pct => Math.round(Math.max(0, Math.min(100, pct)) / 100 * (m.sMax || 1000));
  const X = x => f3(x), Y = y => f3(job.H - y);
  const g = [], st = { cut: 0, travel: 0 };
  let cx = 0, cy = job.H, time = 0;
  const go = (x, y, fast, F) => { const d = Math.hypot(x - cx, y - cy); time += d / (fast ? (m.maxSpeed || 6000) : F) * 60; cx = x; cy = y; };
  const title = String(name).replace(/[^\x20-\x7e]/g, '').replace(/^[-_ ]+/, '') || 'design';
  g.push(`; ${title}`, '; Made with Laser SVG Maker, (c) Doctor Saleem Andraws',
    `; Job ${f3(job.W)} x ${f3(job.H)} mm. Starting points for 3 mm plywood: test on a scrap first.`,
    origin === 'here' ? '; The front-left corner of the job is where the laser head stands now.' : '; The front-left corner of the job is the machine home corner (0,0).',
    'G21', 'G90', 'M5');
  if (origin === 'here') g.push('G92 X0 Y0');
  g.push('M4 S0');
  const scan = (lines, s) => {
    const p = S(s.power), F = s.speed, over = 1.5;
    let dir = 1;
    g.push(`; engrave: ${F} mm/min, ${s.power}% power`);
    for (const { y, segs } of lines) {
      const list = dir > 0 ? segs : segs.map(([a, b]) => [b, a]).reverse();
      const xa = Math.max(0, list[0][0] - over * dir);
      g.push(`G0 X${X(xa)} Y${Y(y)} S0`); go(xa, y, true);
      g.push(`G1 X${X(list[0][0])} F${F} S0`); go(list[0][0], y, false, F);
      for (let i = 0; i < list.length; i++) {
        const [a, b] = list[i];
        if (i) { g.push(`G1 X${X(a)} S0`); go(a, y, false, F); }
        g.push(`G1 X${X(b)} S${p}`); go(b, y, false, F);
      }
      const xe = Math.max(0, list[list.length - 1][1] + over * dir);
      g.push(`G1 X${X(xe)} S0`); go(xe, y, false, F);
      dir = -dir;
    }
  };
  const trace = (rings, s, passes, label) => {
    const p = S(s.power), F = s.speed;
    g.push(`; ${label}: ${F} mm/min, ${s.power}% power${passes > 1 ? `, ${passes} passes` : ''}`);
    for (const r of rings) for (let k = 0; k < passes; k++) {
      const pts = r.closed && (r.pts[0][0] !== r.pts[r.pts.length - 1][0] || r.pts[0][1] !== r.pts[r.pts.length - 1][1]) ? [...r.pts, r.pts[0]] : r.pts;
      g.push(`G0 X${X(pts[0][0])} Y${Y(pts[0][1])} S0`); go(pts[0][0], pts[0][1], true);
      g.push(`G1 F${F} S${p}`);
      for (let i = 1; i < pts.length; i++) { g.push(`G1 X${X(pts[i][0])} Y${Y(pts[i][1])}`); go(pts[i][0], pts[i][1], false, F); }
      g.push('G1 S0');
    }
  };
  if (job.eng.length) scan(fillLines(job.eng, job.engRule, 1 / (m.engrave.lpmm || 10), job.H), m.engrave);
  if (job.raster) scan(rasterLines(job.raster), m.engrave);
  if (job.score.length) trace(job.score, m.score, 1, 'score');
  if (job.cut.length) {
    // inner cuts first, so a piece never drops out before its holes are cut
    const order = job.cut.slice().sort((a, b) => bboxArea(a.pts) - bboxArea(b.pts));
    trace(order, m.cut, Math.max(1, Math.round(m.cut.passes || 1)), 'cut');
  }
  g.push('M5 S0', origin === 'here' ? 'G0 X0 Y0' : 'G0 X0 Y0', ...(origin === 'here' ? ['G92.1'] : []), 'M2', '');
  return { text: g.join('\n'), minutes: Math.ceil(time / 60), lines: g.length };
}

// Frame: move around the job with the laser off, so you see where it will burn.
export function frameGcode(job, { origin = 'home' } = {}) {
  const W = f3(job.W), H = f3(job.H);
  return [...(origin === 'here' ? ['G92 X0 Y0'] : []), 'G21', 'G90', 'M5', 'G0 X0 Y0 F3000', `G0 X${W} Y0`, `G0 X${W} Y${H}`, `G0 X0 Y${H}`, 'G0 X0 Y0', ...(origin === 'here' ? ['G92.1'] : [])];
}

export { area as ringArea };
