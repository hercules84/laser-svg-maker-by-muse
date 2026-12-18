// Turns any SVG file into a shape for this app: outlines in a 100 x 100 box (y down),
// in the same form as the built-in shapes, so it can go on names, ornaments, tags and boxes.
// Filled parts stay filled. Lines with no fill (like red cut lines) become outlines with holes,
// or, if asked, thin lines of their own width. Text, pictures and hidden parts are skipped.

const f2 = v => +v.toFixed(2);

// ---------- path data, all commands, absolute or relative ----------
export function pathToRings(d, tol = 0.25) {
  const tok = String(d).match(/[MLHVCSQTAZmlhvcsqtaz]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) || [];
  const rings = []; let cur = null;
  let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, lcx = 0, lcy = 0, lq = null, prev = '';
  const num = () => parseFloat(tok[i++]);
  const isNum = () => i < tok.length && !/^[A-Za-z]$/.test(tok[i]);
  const flag = () => { // arc flags may be written together like "0 1" or "01"
    const t = tok[i];
    if (/^[01]$/.test(t)) { i++; return +t; }
    if (/^[01]/.test(t)) { tok[i] = t.slice(1); return +t[0]; }
    i++; return +t ? 1 : 0;
  };
  const start = (nx, ny) => { cur = { pts: [[nx, ny]], closed: false }; rings.push(cur); };
  const add = (nx, ny) => { if (!cur) start(x, y); cur.pts.push([nx, ny]); };
  const cubic = (x1, y1, x2, y2, x3, y3) => {
    const n = Math.max(2, Math.min(64, Math.ceil((Math.hypot(x1 - x, y1 - y) + Math.hypot(x2 - x1, y2 - y1) + Math.hypot(x3 - x2, y3 - y2)) / (tol * 6))));
    for (let k = 1; k <= n; k++) {
      const t = k / n, u = 1 - t;
      add(u * u * u * x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, u * u * u * y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3);
    }
  };
  const quad = (x1, y1, x2, y2) => cubic(x + 2 / 3 * (x1 - x), y + 2 / 3 * (y1 - y), x2 + 2 / 3 * (x1 - x2), y2 + 2 / 3 * (y1 - y2), x2, y2);
  const arc = (rx, ry, phi, large, sweep, x2, y2) => {
    rx = Math.abs(rx); ry = Math.abs(ry);
    if (!rx || !ry || (x === x2 && y === y2)) { add(x2, y2); return; }
    const cp = Math.cos(phi * Math.PI / 180), sp = Math.sin(phi * Math.PI / 180);
    const dx = (x - x2) / 2, dy = (y - y2) / 2, x1p = cp * dx + sp * dy, y1p = -sp * dx + cp * dy;
    const lam = x1p * x1p / (rx * rx) + y1p * y1p / (ry * ry);
    if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
    let co = Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p) / (rx * rx * y1p * y1p + ry * ry * x1p * x1p)));
    if (large === sweep) co = -co;
    const cxp = co * rx * y1p / ry, cyp = -co * ry * x1p / rx;
    const cx = cp * cxp - sp * cyp + (x + x2) / 2, cy = sp * cxp + cp * cyp + (y + y2) / 2;
    const ang = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    const t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
    let dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
    if (!sweep && dt > 0) dt -= 2 * Math.PI; else if (sweep && dt < 0) dt += 2 * Math.PI;
    const n = Math.max(4, Math.min(96, Math.ceil(Math.abs(dt) * Math.max(rx, ry) / (tol * 3))));
    for (let k = 1; k <= n; k++) {
      const t = t1 + dt * k / n;
      add(cx + rx * Math.cos(t) * cp - ry * Math.sin(t) * sp, cy + rx * Math.cos(t) * sp + ry * Math.sin(t) * cp);
    }
  };
  while (i < tok.length) {
    if (/^[A-Za-z]$/.test(tok[i])) { cmd = tok[i++]; if (/z/i.test(cmd)) { if (cur) { cur.closed = true; cur = null; } x = sx; y = sy; prev = 'Z'; continue; } }
    else if (!cmd) { i++; continue; }
    if (!isNum()) continue;
    const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
    const ox = rel ? x : 0, oy = rel ? y : 0;
    let nx, ny;
    switch (C) {
      case 'M': nx = num() + ox; ny = num() + oy; start(nx, ny); sx = nx; sy = ny; cmd = rel ? 'l' : 'L'; break;
      case 'L': nx = num() + ox; ny = num() + oy; add(nx, ny); break;
      case 'H': nx = num() + ox; ny = y; add(nx, ny); break;
      case 'V': nx = x; ny = num() + oy; add(nx, ny); break;
      case 'C': { const a = num() + ox, b = num() + oy, c = num() + ox, e = num() + oy; nx = num() + ox; ny = num() + oy; cubic(a, b, c, e, nx, ny); lcx = c; lcy = e; break; }
      case 'S': { const a = /[CS]/.test(prev) ? 2 * x - lcx : x, b = /[CS]/.test(prev) ? 2 * y - lcy : y; const c = num() + ox, e = num() + oy; nx = num() + ox; ny = num() + oy; cubic(a, b, c, e, nx, ny); lcx = c; lcy = e; break; }
      case 'Q': { const a = num() + ox, b = num() + oy; nx = num() + ox; ny = num() + oy; quad(a, b, nx, ny); lq = [a, b]; break; }
      case 'T': { const q = /[QT]/.test(prev) && lq ? [2 * x - lq[0], 2 * y - lq[1]] : [x, y]; nx = num() + ox; ny = num() + oy; quad(q[0], q[1], nx, ny); lq = q; break; }
      case 'A': { const rx = num(), ry = num(), ph = num(), la = flag(), sw = flag(); nx = num() + ox; ny = num() + oy; arc(rx, ry, ph, la, sw, nx, ny); break; }
      default: i++; continue;
    }
    x = nx; y = ny; prev = C;
  }
  return rings.filter(r => r.pts.length > 1);
}

// ---------- transforms ----------
const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
function parseTransform(s) {
  let m = [1, 0, 0, 1, 0, 0];
  if (!s) return m;
  for (const [, fn, args] of s.matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const a = (args.match(/[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) || []).map(Number);
    let t = null;
    if (fn === 'matrix' && a.length === 6) t = a;
    else if (fn === 'translate') t = [1, 0, 0, 1, a[0] || 0, a[1] || 0];
    else if (fn === 'scale') t = [a[0] ?? 1, 0, 0, a[1] ?? a[0] ?? 1, 0, 0];
    else if (fn === 'rotate') {
      const r = (a[0] || 0) * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r), cx = a[1] || 0, cy = a[2] || 0;
      t = mul(mul([1, 0, 0, 1, cx, cy], [c, sn, -sn, c, 0, 0]), [1, 0, 0, 1, -cx, -cy]);
    } else if (fn === 'skewX') t = [1, 0, Math.tan((a[0] || 0) * Math.PI / 180), 1, 0, 0];
    else if (fn === 'skewY') t = [1, Math.tan((a[0] || 0) * Math.PI / 180), 0, 1, 0, 0];
    if (t) m = mul(m, t);
  }
  return m;
}
const apply = (m, [x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

// ---------- styles ----------
function cssRules(doc) {
  const rules = [];
  for (const st of doc.getElementsByTagName('style')) {
    const txt = (st.textContent || '').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, sel, body] of txt.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
      for (const one of sel.split(',')) rules.push({ sel: one.trim(), props: parseDecl(body) });
    }
  }
  return rules;
}
function parseDecl(s) {
  const o = {};
  for (const part of String(s || '').split(';')) { const k = part.indexOf(':'); if (k > 0) o[part.slice(0, k).trim().toLowerCase()] = part.slice(k + 1).trim(); }
  return o;
}
function matches(el, sel) {
  if (sel.startsWith('.')) return (' ' + (el.getAttribute('class') || '') + ' ').includes(' ' + sel.slice(1) + ' ');
  if (sel.startsWith('#')) return el.getAttribute('id') === sel.slice(1);
  return el.localName === sel;
}
const PROPS = ['fill', 'stroke', 'stroke-width', 'fill-rule', 'display', 'visibility', 'opacity', 'fill-opacity', 'stroke-opacity'];
function styleOf(el, parent, rules) {
  const s = { ...parent };
  if (s.display === 'none') return s;
  for (const r of rules) if (matches(el, r.sel)) for (const k of PROPS) if (r.props[k] != null) s[k] = r.props[k];
  for (const k of PROPS) { const v = el.getAttribute(k); if (v != null) s[k] = v; }
  const inline = parseDecl(el.getAttribute('style'));
  for (const k of PROPS) if (inline[k] != null) s[k] = inline[k];
  if (el.getAttribute('display') === 'none' || inline.display === 'none') s.display = 'none';
  return s;
}
const isNone = v => v == null ? false : /^(none|transparent)$/i.test(v.trim());
const zero = v => v != null && parseFloat(v) === 0;

// ---------- shapes of each element ----------
const n = (el, a, d = 0) => { const v = parseFloat(el.getAttribute(a)); return Number.isFinite(v) ? v : d; };
function ellipseRing(cx, cy, rx, ry) { const k = Math.max(24, Math.min(120, Math.round(Math.max(rx, ry) * 2))); return { pts: Array.from({ length: k }, (_, i) => [cx + rx * Math.cos(i / k * 2 * Math.PI), cy + ry * Math.sin(i / k * 2 * Math.PI)]), closed: true }; }
function elementRings(el) {
  switch (el.localName) {
    case 'path': return pathToRings(el.getAttribute('d') || '');
    case 'rect': {
      const x = n(el, 'x'), y = n(el, 'y'), w = n(el, 'width'), h = n(el, 'height');
      if (w <= 0 || h <= 0) return [];
      let rx = el.hasAttribute('rx') ? n(el, 'rx') : n(el, 'ry'), ry = el.hasAttribute('ry') ? n(el, 'ry') : rx;
      rx = Math.min(rx, w / 2); ry = Math.min(ry, h / 2);
      if (rx > 0 && ry > 0) return pathToRings(`M${x + rx} ${y}H${x + w - rx}A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}V${y + h - ry}A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h}H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`);
      return [{ pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], closed: true }];
    }
    case 'circle': { const r = n(el, 'r'); return r > 0 ? [ellipseRing(n(el, 'cx'), n(el, 'cy'), r, r)] : []; }
    case 'ellipse': { const rx = n(el, 'rx'), ry = n(el, 'ry'); return rx > 0 && ry > 0 ? [ellipseRing(n(el, 'cx'), n(el, 'cy'), rx, ry)] : []; }
    case 'line': return [{ pts: [[n(el, 'x1'), n(el, 'y1')], [n(el, 'x2'), n(el, 'y2')]], closed: false }];
    case 'polygon': case 'polyline': {
      const v = (el.getAttribute('points') || '').match(/[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) || [];
      const pts = []; for (let k = 0; k + 1 < v.length; k += 2) pts.push([+v[k], +v[k + 1]]);
      return pts.length > 1 ? [{ pts, closed: el.localName === 'polygon' }] : [];
    }
  }
  return [];
}

// ---------- helpers for rings ----------
const area = r => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
const orient = (r, sign) => (Math.sign(area(r)) === sign ? r : r.slice().reverse());
function inside(pt, r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
// Sets each ring's direction so the normal fill shows an even-odd result (holes inside outlines, islands in holes).
function evenOdd(rings) {
  return rings.map((r, k) => {
    const p = r[0], depth = rings.reduce((s, o, j) => s + (j !== k && Math.abs(area(o)) > Math.abs(area(r)) && inside(p, o) ? 1 : 0), 0);
    return orient(r, depth % 2 ? -1 : 1);
  });
}
// Drops points that sit on a nearly straight line, to keep the stored file small.
function simplify(pts, tol) {
  if (pts.length < 4) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(); let best = 0, bi = -1;
    const [ax, ay] = pts[a], [bx, by] = pts[b], L = Math.hypot(bx - ax, by - ay);
    for (let i = a + 1; i < b; i++) { const d = L < 1e-6 ? Math.hypot(pts[i][0] - ax, pts[i][1] - ay) : Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / L; if (d > best) { best = d; bi = i; } }
    if (best > tol && bi > 0) { keep[bi] = 1; stack.push([a, bi], [bi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
// A line of width w along a list of points, as filled pieces with round joins (all wound the same way).
function band(pts, w, closed) {
  const out = [], h = w / 2, P = closed ? pts.concat([pts[0]]) : pts;
  for (let i = 0; i + 1 < P.length; i++) {
    const [x0, y0] = P[i], [x1, y1] = P[i + 1], L = Math.hypot(x1 - x0, y1 - y0); if (L < 1e-6) continue;
    const nx = -(y1 - y0) / L * h, ny = (x1 - x0) / L * h;
    out.push(orient([[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]], 1));
  }
  const N = pts.length, dir = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
  pts.forEach(([x, y], i) => { // round joins only where the line turns, round ends on open lines
    let need = !closed && (i === 0 || i === N - 1);
    if (!need && N > 2 && (closed || (i > 0 && i < N - 1))) {
      const a = pts[(i - 1 + N) % N], b = pts[(i + 1) % N];
      let t = Math.abs(dir(a, pts[i]) - dir(pts[i], b)); if (t > Math.PI) t = 2 * Math.PI - t; need = t > 0.3;
    }
    if (need) out.push(orient(Array.from({ length: 10 }, (_, k) => [x + h * Math.cos(k * Math.PI / 5), y + h * Math.sin(k * Math.PI / 5)]), 1));
  });
  return out;
}
const ringD = r => 'M' + r.map(([x, y]) => `${f2(x)} ${f2(y)}`).join('L') + 'Z';

// ---------- the main step ----------
// lines: 'shapes' (closed lines become outlines with holes) or 'thin' (every line stays a thin line).
export function importSVG(text, { lines = 'shapes', tol = 0.06 } = {}) {
  const doc = new DOMParser().parseFromString(String(text), 'image/svg+xml');
  const root = doc.documentElement;
  if (!root || root.localName !== 'svg' || doc.getElementsByTagName('parsererror').length) throw new Error('This does not look like an SVG file.');
  const rules = cssRules(doc);
  const filled = [], strokes = [], skipped = { text: 0, image: 0 };
  const SKIP = new Set(['defs', 'clipPath', 'mask', 'symbol', 'marker', 'pattern', 'linearGradient', 'radialGradient', 'filter', 'title', 'desc', 'metadata', 'style', 'script', 'foreignObject']);
  const walk = (el, st, m) => {
    for (const c of el.children) {
      const name = c.localName;
      if (SKIP.has(name)) continue;
      if (name === 'text') { skipped.text++; continue; }
      if (name === 'image') { skipped.image++; continue; }
      const s = styleOf(c, st, rules);
      if (s.display === 'none' || s.visibility === 'hidden' || zero(s.opacity)) continue;
      const cm = mul(m, parseTransform(c.getAttribute('transform')));
      if (name === 'g' || name === 'a' || name === 'svg' || name === 'switch') { walk(c, s, cm); continue; }
      const rings = elementRings(c);
      if (!rings.length) continue;
      const sc = Math.sqrt(Math.abs(cm[0] * cm[3] - cm[1] * cm[2])) || 1;
      const pts = rings.map(r => ({ pts: r.pts.map(p => apply(cm, p)), closed: r.closed }));
      const hasFill = !isNone(s.fill ?? 'black') && !zero(s['fill-opacity']) && !['line', 'polyline'].includes(name);
      const hasStroke = s.stroke != null && !isNone(s.stroke) && !zero(s['stroke-width']) && !zero(s['stroke-opacity']);
      if (hasFill) filled.push({ rings: pts.filter(r => r.pts.length > 2).map(r => r.pts), evenodd: /evenodd/i.test(s['fill-rule'] || '') });
      if (hasStroke) strokes.push(...pts.map(r => ({ ...r, w: (parseFloat(s['stroke-width']) || 1) * sc, wasFilled: hasFill })));
      else if (!hasFill && name !== 'line') strokes.push(...pts.map(r => ({ ...r, w: sc, wasFilled: false }))); // fill none and no stroke: still a drawn line in a cut file
    }
  };
  walk(root, styleOf(root, {}, rules), parseTransform(root.getAttribute('transform')));

  // size of the whole drawing, to fit it into the 100 box
  const all = [...filled.flatMap(g => g.rings), ...strokes.map(r => r.pts)];
  if (!all.length) throw new Error(skipped.image ? 'This SVG only holds a picture. Use it on the Picture tab instead.' : skipped.text ? 'This SVG only holds text. Turn the text into outlines (paths) in your drawing program first.' : 'No shapes were found in this SVG.');
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of all) for (const [x, y] of r) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  const span = Math.max(x1 - x0, y1 - y0) || 1, k = 96 / span;
  const ox = 50 - (x0 + x1) / 2 * k, oy = 50 - (y0 + y1) / 2 * k;
  const fit = r => {
    let p = r.map(([x, y]) => [x * k + ox, y * k + oy]);
    if (p.length > 2 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 1e-6) p = p.slice(0, -1);
    return simplify(p, tol);
  };

  const ds = [];
  for (const g of filled) {
    const rs = g.rings.map(fit).filter(r => r.length > 2 && Math.abs(area(r)) > 0.01);
    if (rs.length) ds.push((g.evenodd ? evenOdd(rs) : rs).map(ringD).join(''));
  }
  const closedLines = strokes.filter(r => r.closed && !r.wasFilled && lines === 'shapes').map(r => fit(r.pts)).filter(r => r.length > 2 && Math.abs(area(r)) > 0.01);
  if (closedLines.length) ds.push(evenOdd(closedLines).map(ringD).join(''));
  for (const r of strokes) {
    if (r.closed && !r.wasFilled && lines === 'shapes') continue;
    const w = Math.max(0.8, r.w * k), p = fit(r.pts);
    if (p.length > 1) ds.push(band(p, w, r.closed).map(ringD).join(''));
  }
  if (!ds.length) throw new Error('No shapes big enough were found in this SVG.');
  const notes = [];
  if (skipped.text) notes.push(`${skipped.text} text item${skipped.text > 1 ? 's were' : ' was'} skipped (turn text into outlines first)`);
  if (skipped.image) notes.push(`${skipped.image} picture${skipped.image > 1 ? 's were' : ' was'} skipped`);
  return { d: ds, notes, hasLines: strokes.length > 0 };
}

// A small picture of a shape, for lists and the gallery.
export function shapeThumb(ds, fill = 'currentColor') {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 104 104">${ds.map(d => `<path d="${d}" fill="${fill}"/>`).join('')}</svg>`;
}
