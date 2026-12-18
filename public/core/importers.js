// Opening other drawing files: DXF (from CAD, LightBurn, Silhouette Studio Business), PDF (vector drawings, "Print to PDF"),
// Silhouette Studio (.studio / .studio3, a closed format: see readStudio) and SVG.
// Every reader gives back plain SVG text in mm, so the rest of the app treats the result like an SVG file it opened.
// Our own code, written from the public DXF and PDF references.

const MM_PER_PT = 25.4 / 72;
const fmt = n => String(Math.round(n * 1000) / 1000);

export const STUDIO_MESSAGE = "This Silhouette Studio file can't be opened here, because Silhouette keeps the inside of its files closed. " +
  'In Silhouette Studio use File, Save As, Save to Hard Drive and pick SVG, PDF or DXF if your edition offers it (Business edition always does). ' +
  'With the free Basic edition, use File, Print and choose a PDF printer such as Microsoft Print to PDF, then open that PDF here. ' +
  'You can also take a screenshot of the design and trace it on the Picture tab.';

// ---------- shared: polylines -> svg ----------
// lines: [{ pts:[[x,y]...], closed }] in mm, y going DOWN.
function linesToSvg(lines, note = '') {
  lines = lines.filter(l => l.pts.length > 1);
  if (!lines.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const l of lines) for (const [x, y] of l.pts) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  const w = Math.max(0.01, x1 - x0), h = Math.max(0.01, y1 - y0);
  const ds = lines.map(l => 'M' + l.pts.map(([x, y]) => fmt(x - x0) + ' ' + fmt(y - y0)).join('L') + (l.closed ? 'Z' : ''));
  const closed = ds.filter((_, i) => lines[i].closed), open = ds.filter((_, i) => !lines[i].closed);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${fmt(w)}mm" height="${fmt(h)}mm" viewBox="0 0 ${fmt(w)} ${fmt(h)}">` +
    (note ? `<desc>${note}</desc>` : '') +
    (closed.length ? `<path fill="none" stroke="#ff0000" stroke-width="0.1" d="${closed.join('')}"/>` : '') +
    (open.length ? `<path fill="none" stroke="#ff0000" stroke-width="0.1" d="${open.join('')}"/>` : '') + '</svg>';
  return { svgText: svg, ds, w, h, closedCount: closed.length, openCount: open.length };
}

// Join open pieces whose ends meet (CAD files often draw one outline as many separate lines and arcs).
function joinOpen(lines, tol) {
  const closed = lines.filter(l => l.closed), open = lines.filter(l => !l.closed).map(l => ({ pts: l.pts.slice() }));
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const out = [];
  while (open.length) {
    const cur = open.pop();
    let grew = true;
    while (grew) {
      grew = false;
      const s = cur.pts[0], e = cur.pts[cur.pts.length - 1];
      if (cur.pts.length > 2 && d(s, e) <= tol) break;
      for (let i = 0; i < open.length; i++) {
        const p = open[i].pts, ps = p[0], pe = p[p.length - 1];
        if (d(e, ps) <= tol) cur.pts.push(...p.slice(1));
        else if (d(e, pe) <= tol) cur.pts.push(...p.slice(0, -1).reverse());
        else if (d(s, pe) <= tol) cur.pts.unshift(...p.slice(0, -1));
        else if (d(s, ps) <= tol) cur.pts.unshift(...p.slice(1).reverse());
        else continue;
        open.splice(i, 1); grew = true; break;
      }
    }
    const s = cur.pts[0], e = cur.pts[cur.pts.length - 1];
    if (cur.pts.length > 2 && d(s, e) <= tol) out.push({ pts: cur.pts.slice(0, -1), closed: true });
    else out.push({ pts: cur.pts, closed: false });
  }
  return [...closed, ...out];
}

function arcPts(cx, cy, r, a0, a1, ccw = true) {
  // angles in radians; y up (DXF)
  let sweep = a1 - a0;
  if (ccw) { while (sweep <= 0) sweep += 2 * Math.PI; } else { while (sweep >= 0) sweep -= 2 * Math.PI; }
  const n = Math.max(4, Math.ceil(Math.abs(sweep) / (2 * Math.acos(Math.max(-1, 1 - 0.02 / Math.max(r, 0.05))) || 0.1)));
  const k = Math.min(n, 720);
  return Array.from({ length: k + 1 }, (_, i) => { const a = a0 + sweep * i / k; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
}
// bulge between two points (DXF polylines): bulge = tan(sweep/4), positive = counter-clockwise
function bulgePts(p, q, b) {
  if (!b) return [q];
  const c = Math.hypot(q[0] - p[0], q[1] - p[1]);
  if (c < 1e-9) return [q];
  const s = c / 2, dist = s * (1 - b * b) / (2 * b), r = s * (1 + b * b) / (2 * Math.abs(b));
  const nx = -(q[1] - p[1]) / c, ny = (q[0] - p[0]) / c; // left of p->q (y up)
  const cx = (p[0] + q[0]) / 2 + nx * dist, cy = (p[1] + q[1]) / 2 + ny * dist;
  const a0 = Math.atan2(p[1] - cy, p[0] - cx), a1 = Math.atan2(q[1] - cy, q[0] - cx);
  const pts = arcPts(cx, cy, r, a0, a1, b > 0).slice(1);
  pts[pts.length - 1] = q;
  return pts;
}

// ---------- DXF ----------
const DXF_UNITS = { 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000, 8: 0.0254, 9: 0.0254, 10: 914.4 };

export function importDXF(text) {
  const raw = String(text).split(/\r?\n/);
  const pairs = [];
  for (let i = 0; i + 1 < raw.length; i += 2) pairs.push([parseInt(raw[i].trim(), 10), raw[i + 1].trim()]);
  if (!pairs.some(([c, v]) => c === 0 && v === 'SECTION')) throw new Error('This does not look like a DXF file (it may be a binary DXF; save it as ASCII DXF).');
  // units
  let scale = 1;
  for (let i = 0; i < pairs.length; i++) if (pairs[i][0] === 9 && pairs[i][1] === '$INSUNITS') { scale = DXF_UNITS[parseInt(pairs[i + 1]?.[1], 10)] || 1; break; }
  // split ENTITIES section into entities (also BLOCKS are skipped; INSERT is not expanded)
  let i = pairs.findIndex(([c, v], k) => c === 2 && v === 'ENTITIES' && pairs[k - 1]?.[1] === 'SECTION');
  if (i < 0) throw new Error('This DXF file has no drawing (no ENTITIES section).');
  const ents = [];
  for (i++; i < pairs.length; i++) {
    const [c, v] = pairs[i];
    if (c === 0) { if (v === 'ENDSEC') break; ents.push({ type: v, g: [] }); }
    else if (ents.length) ents[ents.length - 1].g.push([c, v]);
  }
  const lines = [], skipped = {};
  const num = (g, c, d = 0) => { const p = g.find(x => x[0] === c); return p ? parseFloat(p[1]) : d; };
  const all = (g, c) => g.filter(x => x[0] === c).map(x => parseFloat(x[1]));
  for (let k = 0; k < ents.length; k++) {
    const e = ents[k], g = e.g;
    if (e.type === 'LINE') lines.push({ pts: [[num(g, 10), num(g, 20)], [num(g, 11), num(g, 21)]], closed: false });
    else if (e.type === 'CIRCLE') { const r = num(g, 40); lines.push({ pts: arcPts(num(g, 10), num(g, 20), r, 0, 2 * Math.PI).slice(0, -1), closed: true }); }
    else if (e.type === 'ARC') lines.push({ pts: arcPts(num(g, 10), num(g, 20), num(g, 40), num(g, 50) * Math.PI / 180, num(g, 51) * Math.PI / 180), closed: false });
    else if (e.type === 'LWPOLYLINE') {
      const v = []; let cur = null;
      for (const [c, s] of g) {
        if (c === 10) { cur = { x: parseFloat(s), y: 0, b: 0 }; v.push(cur); }
        else if (c === 20 && cur) cur.y = parseFloat(s);
        else if (c === 42 && cur) cur.b = parseFloat(s);
      }
      const closed = (num(g, 70) & 1) === 1;
      lines.push(polyFromVerts(v, closed));
    } else if (e.type === 'POLYLINE') {
      const closed = (num(g, 70) & 1) === 1, v = [];
      while (ents[k + 1] && ents[k + 1].type === 'VERTEX') { const vg = ents[++k].g; if (num(vg, 70) & 16) continue; v.push({ x: num(vg, 10), y: num(vg, 20), b: num(vg, 42) }); }
      if (ents[k + 1]?.type === 'SEQEND') k++;
      lines.push(polyFromVerts(v, closed));
    } else if (e.type === 'ELLIPSE') {
      const cx = num(g, 10), cy = num(g, 20), mx = num(g, 11), my = num(g, 21), ratio = num(g, 40, 1);
      let t0 = num(g, 41, 0), t1 = num(g, 42, 2 * Math.PI);
      while (t1 <= t0) t1 += 2 * Math.PI;
      const a = Math.hypot(mx, my), rot = Math.atan2(my, mx), b = a * ratio, n = Math.max(24, Math.ceil((t1 - t0) / (2 * Math.PI) * Math.min(360, a * 3)));
      const pts = Array.from({ length: n + 1 }, (_, j) => { const t = t0 + (t1 - t0) * j / n, x = a * Math.cos(t), y = b * Math.sin(t); return [cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]; });
      const full = Math.abs(t1 - t0 - 2 * Math.PI) < 1e-6;
      lines.push({ pts: full ? pts.slice(0, -1) : pts, closed: full });
    } else if (e.type === 'SPLINE') {
      const deg = num(g, 71, 3), knots = all(g, 40), cx = all(g, 10), cy = all(g, 20), fx = all(g, 11), fy = all(g, 21);
      const closed = (num(g, 70) & 1) === 1;
      let pts;
      if (cx.length > deg && knots.length === cx.length + deg + 1) pts = deBoorSample(cx.map((x, j) => [x, cy[j]]), knots, deg);
      else if (fx.length > 1) pts = fx.map((x, j) => [x, fy[j]]);
      else if (cx.length > 1) pts = cx.map((x, j) => [x, cy[j]]);
      if (pts) lines.push({ pts, closed });
    } else if (e.type === 'POINT' || e.type === 'VERTEX' || e.type === 'SEQEND') { /* nothing to cut */ }
    else skipped[e.type] = (skipped[e.type] || 0) + 1;
  }
  const mm = lines.map(l => ({ pts: l.pts.map(([x, y]) => [x * scale, -y * scale]), closed: l.closed }));
  const joined = joinOpen(mm, 0.02);
  const r = linesToSvg(joined, 'Opened from a DXF file');
  if (!r) throw new Error('No lines or shapes were found in this DXF file.');
  const notes = Object.entries(skipped).map(([t, n]) => `${n} ${t} item${n > 1 ? 's were' : ' was'} skipped`);
  if (skipped.INSERT) notes.push('Blocks (INSERT) are not opened: explode them in your CAD program first');
  if (skipped.TEXT || skipped.MTEXT) notes.push('Text is not opened: turn it into outlines first');
  return { ...r, notes, kind: 'dxf' };
}
function polyFromVerts(v, closed) {
  if (!v.length) return { pts: [], closed };
  const pts = [[v[0].x, v[0].y]];
  for (let j = 0; j < v.length - 1; j++) pts.push(...bulgePts([v[j].x, v[j].y], [v[j + 1].x, v[j + 1].y], v[j].b));
  if (closed && v.length > 1) { const last = v[v.length - 1]; const tail = bulgePts([last.x, last.y], [v[0].x, v[0].y], last.b); pts.push(...tail.slice(0, -1)); }
  return { pts, closed };
}
function deBoorSample(P, U, p) {
  const n = P.length - 1, lo = U[p], hi = U[n + 1], out = [], N = Math.max(20, P.length * 12);
  for (let s = 0; s <= N; s++) {
    const t = lo + (hi - lo) * s / N;
    let k = p; while (k < n && t >= U[k + 1]) k++;
    const d = P.slice(k - p, k + 1).map(q => q.slice());
    for (let r = 1; r <= p; r++) for (let j = p; j >= r; j--) {
      const i = j + k - p, den = U[i + p - r + 1] - U[i], a = den ? (t - U[i]) / den : 0;
      d[j] = [(1 - a) * d[j - 1][0] + a * d[j][0], (1 - a) * d[j - 1][1] + a * d[j][1]];
    }
    out.push(d[p]);
  }
  return out;
}

// ---------- PDF (vector drawings) ----------
async function inflate(bytes) {
  if (typeof DecompressionStream !== 'undefined') {
    for (const kind of ['deflate', 'deflate-raw']) {
      try {
        const body = kind === 'deflate' ? bytes : bytes.subarray(2);
        const ds = new Blob([body]).stream().pipeThrough(new DecompressionStream(kind));
        return new Uint8Array(await new Response(ds).arrayBuffer());
      } catch { /* try next */ }
    }
  }
  try { const z = await import('node:zlib'); return new Uint8Array(z.inflateSync(Buffer.from(bytes), { finishFlush: z.constants.Z_SYNC_FLUSH })); } catch { /* fall through */ }
  throw new Error('This PDF uses compression this browser can not open.');
}
const latin1 = b => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return s; };

// tiny PDF value parser: numbers, names, strings, arrays, dicts, refs, bools
function parseVal(s, i = 0) {
  const ws = () => { while (i < s.length) { const c = s[i]; if (c === '%') { while (i < s.length && s[i] !== '\n' && s[i] !== '\r') i++; } else if (' \t\r\n\f\0'.includes(c)) i++; else break; } };
  const val = () => {
    ws();
    const c = s[i];
    if (c === '<' && s[i + 1] === '<') {
      i += 2; const o = {};
      for (;;) { ws(); if (s[i] === '>' && s[i + 1] === '>') { i += 2; return o; } if (s[i] !== '/') { i++; if (i >= s.length) return o; continue; } const k = name(); o[k] = val(); }
    }
    if (c === '[') { i++; const a = []; for (;;) { ws(); if (s[i] === ']' || i >= s.length) { i++; return a; } a.push(val()); } }
    if (c === '/') return { n: name() };
    if (c === '(') { let d = 1, out = ''; i++; while (i < s.length && d) { const ch = s[i++]; if (ch === '\\') { out += s[i++]; continue; } if (ch === '(') d++; if (ch === ')') d--; if (d) out += ch; } return { s: out }; }
    if (c === '<') { const j = s.indexOf('>', i); const h = s.slice(i + 1, j); i = j + 1; return { s: h }; }
    const m = /^[+-]?(\d+\.?\d*|\.\d+)/.exec(s.slice(i, i + 40));
    if (m) {
      const r = /^(\d+)\s+(\d+)\s+R\b/.exec(s.slice(i, i + 40));
      if (r) { i += r[0].length; return { ref: +r[1] }; }
      i += m[0].length; return parseFloat(m[0]);
    }
    const w = /^[A-Za-z]+/.exec(s.slice(i, i + 20));
    if (w) { i += w[0].length; return w[0] === 'true' ? true : w[0] === 'false' ? false : null; }
    i++; return null;
  };
  const name = () => { i++; let k = ''; while (i < s.length && !' \t\r\n\f/[]<>()%{}'.includes(s[i])) k += s[i++]; return k; };
  const v = val();
  return { v, end: i };
}

async function readPdfObjects(bytes) {
  const s = latin1(bytes);
  const objs = new Map();
  const re = /(\d+)\s+(\d+)\s+obj\b/g;
  let m;
  while ((m = re.exec(s))) {
    const num = +m[1];
    const { v, end } = parseVal(s, m.index + m[0].length);
    const o = { dict: v, stream: null };
    let j = end; while (' \t\r\n'.includes(s[j])) j++;
    if (s.startsWith('stream', j)) {
      let st = j + 6; if (s[st] === '\r') st++; if (s[st] === '\n') st++;
      let len = typeof v?.Length === 'number' ? v.Length : -1;
      let en = len >= 0 && s.startsWith('endstream', skipWs(s, st + len)) ? st + len : s.indexOf('endstream', st);
      let e2 = en; while (e2 > st && (s[e2 - 1] === '\n' || s[e2 - 1] === '\r') && len < 0) e2--;
      o.raw = bytes.subarray(st, e2);
      re.lastIndex = en + 9;
    }
    objs.set(num, o);
  }
  // objects packed in object streams (PDF 1.5 and newer)
  for (const [, o] of [...objs]) {
    if (o.dict?.Type?.n !== 'ObjStm' || !o.raw) continue;
    try {
      const data = latin1(await decode(o));
      const head = data.slice(0, o.dict.First).trim().split(/\s+/).map(Number);
      for (let k = 0; k + 1 < head.length; k += 2) {
        if (objs.has(head[k])) continue;
        objs.set(head[k], { dict: parseVal(data, o.dict.First + head[k + 1]).v, stream: null });
      }
    } catch { /* ignore a broken object stream */ }
  }
  return objs;
}
const skipWs = (s, i) => { while (' \t\r\n'.includes(s[i])) i++; return i; };
async function decode(o) {
  const f = o.dict?.Filter; const fl = Array.isArray(f) ? f.map(x => x.n) : f ? [f.n] : [];
  let b = o.raw;
  for (const name of fl) {
    if (name === 'FlateDecode' || name === 'Fl') b = await inflate(b);
    else throw new Error('unsupported filter ' + name);
  }
  return b;
}

const mulM = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
const apM = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

export async function importPDFVector(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (latin1(bytes.subarray(0, 8)).indexOf('%PDF') < 0) throw new Error('This does not look like a PDF file.');
  const objs = await readPdfObjects(bytes);
  const get = v => (v && typeof v === 'object' && 'ref' in v) ? objs.get(v.ref)?.dict : v;
  const getObj = v => (v && typeof v === 'object' && 'ref' in v) ? objs.get(v.ref) : null;
  // first page: walk from the catalog when we can, else take the first /Type /Page we see
  let page = null;
  const cat = [...objs.values()].find(o => o.dict?.Type?.n === 'Catalog');
  if (cat) { let node = get(cat.dict.Pages); for (let g = 0; node && node.Type?.n === 'Pages' && g < 20; g++) node = get(node.Kids?.[0]); if (node?.Type?.n === 'Page') page = node; }
  if (!page) page = [...objs.values()].find(o => o.dict?.Type?.n === 'Page')?.dict;
  if (!page) throw new Error('No page was found in this PDF.');
  const inherited = key => { let n = page; for (let g = 0; n && g < 20; g++) { if (n[key] != null) return get(n[key]); n = get(n.Parent); } return null; };
  const box = inherited('MediaBox') || [0, 0, 595, 842];
  const lines = [];
  let painted = 0, ops = 0;
  const run = async (data, res, m0, depth) => {
    if (depth > 6) return;
    const xo = get(res?.XObject) || {};
    const toks = tokenize(data);
    const stack = [];
    let ctm = m0, gs = [];
    let path = [], cur = null, start = null;
    const flush = keep => { if (keep) { lines.push(...path.filter(p => p.pts.length > 1)); painted++; } path = []; cur = null; };
    for (const t of toks) {
      if (t.op === undefined) { stack.push(t.v); continue; }
      const a = stack; ops++;
      const n = k => +a[a.length - k];
      switch (t.op) {
        case 'q': gs.push(ctm); break;
        case 'Q': ctm = gs.pop() || m0; break;
        case 'cm': ctm = mulM([n(6), n(5), n(4), n(3), n(2), n(1)], ctm); break;
        case 'm': cur = { pts: [apM(ctm, n(2), n(1))], closed: false }; start = cur.pts[0]; path.push(cur); break;
        case 'l': if (cur) cur.pts.push(apM(ctm, n(2), n(1))); break;
        case 'c': case 'v': case 'y': {
          if (!cur) break;
          const p0 = cur.pts[cur.pts.length - 1];
          let p1, p2, p3;
          if (t.op === 'c') { p1 = apM(ctm, n(6), n(5)); p2 = apM(ctm, n(4), n(3)); p3 = apM(ctm, n(2), n(1)); }
          else if (t.op === 'v') { p1 = p0; p2 = apM(ctm, n(4), n(3)); p3 = apM(ctm, n(2), n(1)); }
          else { p1 = apM(ctm, n(4), n(3)); p2 = p3 = apM(ctm, n(2), n(1)); }
          const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) + Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) + Math.hypot(p3[0] - p2[0], p3[1] - p2[1]);
          const k = Math.max(4, Math.min(64, Math.ceil(len * MM_PER_PT * 2)));
          for (let j = 1; j <= k; j++) { const s = j / k, r = 1 - s; cur.pts.push([r * r * r * p0[0] + 3 * r * r * s * p1[0] + 3 * r * s * s * p2[0] + s * s * s * p3[0], r * r * r * p0[1] + 3 * r * r * s * p1[1] + 3 * r * s * s * p2[1] + s * s * s * p3[1]]); }
          break;
        }
        case 'h': if (cur) { cur.closed = true; cur = { pts: [start], closed: false }; path.push(cur); } break;
        case 're': { const x = n(4), y = n(3), w = n(2), h = n(1); path.push({ pts: [apM(ctm, x, y), apM(ctm, x + w, y), apM(ctm, x + w, y + h), apM(ctm, x, y + h)], closed: true }); cur = null; break; }
        case 'S': case 'f': case 'F': case 'f*': case 'B': case 'B*': flush(true); break;
        case 's': case 'b': case 'b*': path.forEach(p => { if (p.pts.length > 2) p.closed = true; }); flush(true); break;
        case 'n': flush(false); break;
        case 'Do': {
          const nm = a[a.length - 1]?.n, o = getObj(xo[nm]);
          if (o?.dict?.Subtype?.n === 'Form' && o.raw) {
            const fm = o.dict.Matrix ? o.dict.Matrix.map(Number) : [1, 0, 0, 1, 0, 0];
            try { await run(latin1(await decode(o)), get(o.dict.Resources) || res, mulM(fm, ctm), depth + 1); } catch { /* skip that form */ }
          }
          break;
        }
        case 'BI': break;
      }
      stack.length = 0;
    }
  };
  const contents = page.Contents && Array.isArray(get(page.Contents)) ? get(page.Contents) : Array.isArray(page.Contents) ? page.Contents : [page.Contents];
  let data = '';
  for (const c of contents) { const o = getObj(c); if (o?.raw) { try { data += '\n' + latin1(await decode(o)); } catch (e) { throw new Error('This PDF page uses a kind of compression that can not be opened here.'); } } }
  if (!data) throw new Error('This PDF page has no drawing in it.');
  await run(data, inherited('Resources'), [1, 0, 0, 1, 0, 0], 0);
  // pt, y up -> mm, y down. Drop the page-sized frame rectangle some programs draw.
  const H = box[3];
  let mm = lines.map(l => ({ pts: l.pts.map(([x, y]) => [x * MM_PER_PT, (H - y) * MM_PER_PT]), closed: l.closed }));
  const pw = (box[2] - box[0]) * MM_PER_PT, ph = (box[3] - box[1]) * MM_PER_PT;
  mm = mm.filter(l => { if (!l.closed || l.pts.length !== 4) return true; const xs = l.pts.map(p => p[0]), ys = l.pts.map(p => p[1]); return !(Math.max(...xs) - Math.min(...xs) > pw * 0.98 && Math.max(...ys) - Math.min(...ys) > ph * 0.98); });
  mm = joinOpen(mm.map(l => ({ pts: dedupePts(l.pts), closed: l.closed })), 0.01);
  const r = linesToSvg(mm, 'Opened from a PDF file');
  if (!r) throw new Error('No drawn lines were found on page 1 of this PDF. It may only hold a picture: open the picture on the Picture tab to trace it.');
  return { ...r, notes: [], kind: 'pdf' };
}
const dedupePts = p => p.filter((q, i) => !i || Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) > 1e-4);

function tokenize(s) {
  const out = []; let i = 0;
  const n = s.length;
  while (i < n) {
    const c = s[i];
    if (' \t\r\n\f\0'.includes(c)) { i++; continue; }
    if (c === '%') { while (i < n && s[i] !== '\n' && s[i] !== '\r') i++; continue; }
    if (c === '/') { let j = i + 1; while (j < n && !' \t\r\n\f/[]<>()%{}'.includes(s[j])) j++; out.push({ v: { n: s.slice(i + 1, j) } }); i = j; continue; }
    if (c === '(') { let d = 1, j = i + 1; while (j < n && d) { if (s[j] === '\\') j++; else if (s[j] === '(') d++; else if (s[j] === ')') d--; j++; } out.push({ v: { s: '' } }); i = j; continue; }
    if (c === '<' && s[i + 1] === '<') { const r = parseVal(s, i); out.push({ v: r.v }); i = r.end; continue; }
    if (c === '<') { const j = s.indexOf('>', i); out.push({ v: { s: '' } }); i = j < 0 ? n : j + 1; continue; }
    if (c === '[' || c === ']' || c === '{' || c === '}') { i++; continue; }
    const m = /^[+-]?(\d+\.?\d*|\.\d+)/.exec(s.slice(i, i + 32));
    if (m) { out.push({ v: parseFloat(m[0]) }); i += m[0].length; continue; }
    let j = i; while (j < n && !' \t\r\n\f/[]<>()%{}'.includes(s[j])) j++;
    if (j === i) { i++; continue; }
    const op = s.slice(i, j); i = j;
    if (op === 'BI') { const e = s.indexOf('EI', i); i = e < 0 ? n : e + 2; out.push({ op: 'BI' }); continue; }
    if (op === 'true' || op === 'false' || op === 'null') { out.push({ v: op }); continue; }
    out.push({ op });
  }
  return out;
}

// ---------- Silhouette Studio ----------
// The .studio / .studio3 format is Silhouette's own and is not published. No open reader for it is known.
// What can be done reliably: spot the file, and pull out any ready drawing or preview picture stored in it as plain data.
export function readStudio(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const text = latin1(b.subarray(0, Math.min(b.length, 4 << 20)));
  // an SVG stored as plain text inside (some third-party files)
  const svgAt = text.indexOf('<svg');
  if (svgAt >= 0) { const end = text.indexOf('</svg>', svgAt); if (end > 0) return { ok: true, svgText: text.slice(svgAt, end + 6), kind: 'studio-svg', notes: ['The drawing stored inside the Silhouette file was opened.'] }; }
  // a PNG preview picture: can be traced on the Picture tab
  const png = findPng(b);
  return { ok: false, message: STUDIO_MESSAGE, previewPng: png, kind: 'studio' };
}
function findPng(b) {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i + 8 < b.length; i++) {
    if (b[i] !== 0x89 || b[i + 1] !== 0x50) continue;
    if (!sig.every((v, k) => b[i + k] === v)) continue;
    // walk chunks to IEND
    let p = i + 8;
    while (p + 12 <= b.length) {
      const len = (b[p] << 24 | b[p + 1] << 16 | b[p + 2] << 8 | b[p + 3]) >>> 0;
      const type = String.fromCharCode(b[p + 4], b[p + 5], b[p + 6], b[p + 7]);
      p += 12 + len;
      if (type === 'IEND') return b.slice(i, p);
      if (len > b.length) break;
    }
  }
  return null;
}

// ---------- one door for all ----------
// Returns { svgText, notes, kind } for drawings, or { ok:false, message, previewPng } for files that can't be opened.
export async function importAny(name, buf) {
  const ext = (/\.([a-z0-9]+)$/i.exec(name || '')?.[1] || '').toLowerCase();
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const head = latin1(bytes.subarray(0, 16));
  if (ext === 'svg' || /^\s*(<\?xml|<svg)/.test(head)) {
    const { importSVG } = await import('./svgimport.js');
    const svgText = new TextDecoder().decode(bytes);
    return { ok: true, kind: 'svg', svgText, ...importSVG(svgText) };
  }
  if (ext === 'pdf' || head.startsWith('%PDF')) return { ok: true, ...(await importPDFVector(bytes)) };
  if (ext === 'dxf') return { ok: true, ...importDXF(new TextDecoder('latin1').decode(bytes)) };
  if (ext === 'studio' || ext === 'studio3' || ext === 'gsp') return readStudio(bytes);
  throw new Error('This kind of file can not be opened here. Open an SVG, DXF or PDF drawing, or a picture.');
}
