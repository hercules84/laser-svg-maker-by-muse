// Maps of Iraq, the Kurdistan Region, its governorates and nearby countries, to cut and engrave.
// The outlines come from open data (geoBoundaries and Natural Earth, see README "Map data") and are
// baked in mapdata.js. Everything else (plaques, pins, patterns, the name fill) is drawn here in code.
import { parsePath, transformCmds, cmdsToD, flatten, circleD, roundRectD, rasterizePaths } from './geom.js';
import { and, andNot, or, erode, dilate, not, edt, fieldToMask, components } from './mask.js';
import { bboxOf } from './text.js';
import { compose } from './xtrees.js';
import { pickFont } from './tags2.js';
import { MAP_D, GOV_LABELS } from './mapdata.js';

const KRG = ['duhok', 'erbil', 'sulaymaniyah', 'halabja'];
const IRAQ_GOVS = ['duhok', 'erbil', 'sulaymaniyah', 'halabja', 'ninawa', 'kirkuk', 'salahaddin', 'diyala', 'anbar', 'baghdad', 'babil', 'karbala', 'wasit', 'najaf', 'qadisiyah', 'muthanna', 'dhiqar', 'maysan', 'basra'];
const COUNTRIES = { turkey: 'Turkey', syria: 'Syria', iran: 'Iran', jordan: 'Jordan', kuwait: 'Kuwait', saudi: 'Saudi Arabia', lebanon: 'Lebanon' };

// region: { label, group, shape: [data keys united], lines: [data keys drawn as inner lines] }
export const MAP_REGIONS = {
  kurdistan: { label: 'Kurdistan Region (Duhok, Erbil, Sulaymaniyah, Halabja)', group: 'Kurdistan Region', shape: ['kurdistan'], lines: KRG },
  ...Object.fromEntries(KRG.map(k => [k, { label: GOV_LABELS[k] + ' governorate', group: 'Kurdistan Region', shape: [k], lines: [] }])),
  iraq: { label: 'Iraq', group: 'Iraq', shape: ['iraq'], lines: IRAQ_GOVS },
  neighbours: { label: 'Iraq and nearby countries', group: 'Iraq', shape: ['iraqne', ...Object.keys(COUNTRIES)], lines: ['iraqne', ...Object.keys(COUNTRIES)] },
  ...Object.fromEntries(IRAQ_GOVS.filter(k => !KRG.includes(k)).map(k => [k, { label: GOV_LABELS[k] + ' governorate', group: 'Iraq governorates', shape: [k], lines: [] }])),
  ...Object.fromEntries(Object.entries(COUNTRIES).map(([k, v]) => [k, { label: v, group: 'Nearby countries', shape: [k], lines: [] }])),
};
export const MAP_STYLES = {
  cut: 'Cut out the map (lines inside engraved)',
  plaque: 'Map engraved on a plaque',
  pins: 'Map with city pins and names',
  highlight: 'Map with one place engraved (like Duhok in Iraq)',
  pattern: 'Map filled with a pattern',
  name: 'Map filled with a name',
  layered: 'Two layers: map glued on a plaque',
  ornament: 'Ornament or keychain (hang hole)',
};
export const MAP_PLAQUES = { rounded: 'Rounded rectangle', rect: 'Rectangle', circle: 'Circle', heart: 'Heart', shield: 'Shield' };
export const MAP_PATTERNS = { lines: 'Lines', dots: 'Dots', hearts: 'Hearts', stars: 'Stars' };
export const MAP_HIGHLIGHTS = { kurdistan: 'Kurdistan Region', ...Object.fromEntries(IRAQ_GOVS.map(k => [k, GOV_LABELS[k]])), iraqne: 'Iraq' };
// real places [lat, lon]
export const MAP_CITIES = {
  duhok: ['Duhok', 36.8667, 42.95], erbil: ['Erbil', 36.1911, 44.0092], sulaymaniyah: ['Sulaymaniyah', 35.565, 45.4329], halabja: ['Halabja', 35.1778, 45.9861],
  alqosh: ['Alqosh', 36.7333, 43.0961], zakho: ['Zakho', 37.1436, 42.6819], amedi: ['Amedi', 37.0925, 43.4878], akre: ['Akre', 36.7414, 43.8931],
  mosul: ['Mosul', 36.34, 43.13], kirkuk: ['Kirkuk', 35.4681, 44.3922], baghdad: ['Baghdad', 33.3152, 44.3661], basra: ['Basra', 30.5085, 47.7804],
  najaf: ['Najaf', 32.0, 44.33], karbala: ['Karbala', 32.616, 44.0249],
  ankara: ['Ankara', 39.9334, 32.8597], damascus: ['Damascus', 33.5138, 36.2765], tehran: ['Tehran', 35.6892, 51.389], amman: ['Amman', 31.9539, 35.9106],
  kuwait: ['Kuwait City', 29.3759, 47.9774], riyadh: ['Riyadh', 24.7136, 46.6753], beirut: ['Beirut', 33.8938, 35.5018],
};
export const MAP_CITY_KEYS = Object.fromEntries(Object.entries(MAP_CITIES).map(([k, v]) => [k, v[0]]));

const TAU = Math.PI * 2, f2 = v => +v.toFixed(2);
const poly = pts => 'M' + pts.map(([x, y]) => `${f2(x)} ${f2(y)}`).join('L') + 'Z';
const xf = (ds, M) => ds.map(d => cmdsToD(transformCmds(parsePath(d), M), 2));
const rectD = (x0, y0, x1, y1) => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
function heartPts(cx, top, W, n = 90) {
  const pts = [];
  for (let i = 0; i < n; i++) { const t = TAU * i / n, x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t); pts.push([x, -y]); }
  const ys = pts.map(p => p[1]), k = W / 32, y0 = Math.min(...ys);
  return pts.map(([x, y]) => [cx + x * k, top + (y - y0) * k]);
}
const heartD = (cx, top, W) => poly(heartPts(cx, top, W));
function starD(cx, cy, R, r = R * 0.45, n = 5) {
  const p = []; for (let i = 0; i < 2 * n; i++) { const a = -Math.PI / 2 + Math.PI * i / n, q = i % 2 ? r : R; p.push([cx + q * Math.cos(a), cy + q * Math.sin(a)]); }
  return poly(p);
}
function shieldD(x0, y0, W, H) {
  const p = [[x0, y0], [x0 + W, y0]], n = 24;
  for (let i = 0; i <= n; i++) { const t = i / n; p.push([x0 + W - W / 2 * Math.sin(t * Math.PI / 2), y0 + H * 0.45 + (H * 0.55) * Math.sin(t * Math.PI / 2) ** 1.2]); }
  for (let i = n; i >= 0; i--) { const t = i / n; p.push([x0 + W / 2 * Math.sin(t * Math.PI / 2), y0 + H * 0.45 + (H * 0.55) * Math.sin(t * Math.PI / 2) ** 1.2]); }
  return poly(p);
}
function pinD(x, y, s) { // a map pin, tip at (x, y), height s
  const r = s * 0.36, cy = y - s + r, p = [];
  const a0 = Math.asin(Math.min(0.95, r / (s - r)));
  for (let i = 0; i <= 30; i++) { const a = Math.PI / 2 + a0 + (TAU - 2 * a0) * i / 30; p.push([x + r * Math.cos(a), cy + r * Math.sin(a)]); }
  p.push([x, y]);
  return poly(p);
}
// a ring with a hole, one path (outer clockwise, inner the other way)
function ringD(cx, cy, R, r) {
  const o = [], i = [];
  for (let k = 0; k < 40; k++) { const a = TAU * k / 40; o.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]); i.push([cx + r * Math.cos(-a), cy + r * Math.sin(-a)]); }
  return poly(o) + poly(i);
}

// raw data keys -> path strings in mm, plus the projection to place cities
function project(region, maxW, maxH) {
  const R = MAP_REGIONS[region] || MAP_REGIONS.iraq;
  const raw = R.shape.map(k => MAP_D[k]).filter(Boolean);
  const b = bboxOf(raw);
  const lat0 = -(b.y0 + b.y1) / 2 / 100, cx = Math.cos(lat0 * Math.PI / 180);
  const w = b.w * cx, h = b.h, k = Math.min(maxW / w, maxH / h);
  const M = [k * cx, 0, 0, k, -b.x0 * k * cx, -b.y0 * k];
  const at = (lat, lon) => [M[0] * lon * 100 + M[4], M[3] * -lat * 100 + M[5]];
  return { R, shape: xf(raw, M), lines: R.lines.map(key => xf([MAP_D[key]], M)[0]), M, at, w: w * k, h: h * k, mmPerDeg: k * 100 };
}

// a coarse mask of the map to find inside points and the roomiest spot
function probe(shapeDs, W, H, minus = []) {
  const res = Math.min(3, Math.sqrt(4e5 / (W * H)));
  const w = Math.ceil(W * res) + 2, h = Math.ceil(H * res) + 2;
  let m = fieldToMask(rasterizePaths(shapeDs, w, h, res, 0, 0, 1), 0.5);
  if (minus.length) m = andNot(m, fieldToMask(rasterizePaths(minus, w, h, res, 0, 0, 1), 0.5));
  const dist = edt(not(m), w, h);
  const inside = (x, y) => { const i = Math.round(x * res), j = Math.round(y * res); return i >= 0 && j >= 0 && i < w && j < h && !!m[j * w + i]; };
  const room = (x, y) => { const i = Math.round(x * res), j = Math.round(y * res); return i >= 0 && j >= 0 && i < w && j < h ? Math.sqrt(dist[j * w + i]) / res : 0; };
  let best = 0, bx = W / 2, by = H / 2;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const d = dist[j * w + i]; if (d > best) { best = d; bx = i / res; by = j / res; } }
  return { inside, room, pole: [bx, by, Math.sqrt(best) / res] };
}

// text fitted in a box centred on (cx, cy)
async function textAt(ctx, s, font, cx, cy, maxW, maxH) {
  if (!s || !s.trim()) return [];
  const r = await ctx.text(s.trim(), pickFont(s, font));
  const b = r.bbox || bboxOf(r.d); if (!b || !r.d?.length || b.w <= 0) return [];
  const k = Math.min(maxW / b.w, maxH / b.h);
  return xf(r.d, [k, 0, 0, k, cx - (b.x0 + b.w / 2) * k, cy - (b.y0 + b.h / 2) * k]);
}
// text with its left (or right) edge at x, centred on y, of height hgt
async function label(ctx, s, font, x, y, hgt, side = 1) {
  const r = await ctx.text(s, pickFont(s, font)); const b = r.bbox || bboxOf(r.d); if (!b) return { d: [], w: 0 };
  const k = hgt / Math.max(1, b.h), w = b.w * k;
  const x0 = side > 0 ? x : x - w;
  return { d: xf(r.d, [k, 0, 0, k, x0 - b.x0 * k, y - (b.y0 + b.h / 2) * k]), w };
}

// remove crumbs (small islands far from the main land) so a cut piece stays one piece
function keepBig(m, W, H, frac = 0.012) {
  const c = components(m, W, H); if (c.n <= 1) return m;
  const big = Math.max(...c.areas.slice(1));
  const o = new Uint8Array(m.length);
  for (let i = 0; i < m.length; i++) { const l = c.labels[i]; if (l && c.areas[l] >= big * frac) o[i] = 1; }
  return o;
}
const back = r => r.d ? xf([r.d], [1, 0, 0, 1, -r.dx, -r.dy]) : [];
// one cut outline (with holes) of the land, plus optional extra wood (hang tab) and holes (pattern)
function cutOf(shapeDs, { add = [], holes = null, holesIn = 3, bridge = 2.4 } = {}) {
  const r = compose([{ add: [...shapeDs, ...add] }, { fn: (m, C) => {
    let land = keepBig(C.raster(shapeDs), C.W, C.H);
    if (add.length) land = or(land, C.raster(add));
    if (holes?.length) land = andNot(land, and(C.raster(holes), erode(C.raster(shapeDs), C.W, C.H, holesIn * C.res)));
    return land;
  } }], { connect: true, bridge, minIsland: 2, minHole: 0.6, smooth: 0.18 });
  return back(r);
}
// engraving clipped to the land (inset by gap mm)
function clipTo(shapeDs, art, gap = 1.2, res = 0) {
  if (!art.length) return [];
  const r = compose([{ add: shapeDs }, { fn: (m, C) => and(C.raster(art), erode(C.raster(shapeDs), C.W, C.H, gap * C.res)) }],
    { connect: false, minIsland: 0.03, minHole: 0.03, smooth: 0.08, res });
  return back(r);
}
// thin engraved lines along the borders of the parts (inside the land only)
function borderLines(shapeDs, lineDs, lw, gap, avoidDs = []) {
  if (!lineDs.length) return [];
  const r = compose([{ add: shapeDs }, { fn: (m, C) => {
    let band = new Uint8Array(C.W * C.H);
    const g = Math.max(1, lw / 2 * C.res);
    for (const d of lineDs) { const one = C.raster([d]); band = or(band, andNot(dilate(one, C.W, C.H, g), erode(one, C.W, C.H, g))); }
    band = and(band, erode(C.raster(shapeDs), C.W, C.H, gap * C.res));
    return avoidDs.length ? andNot(band, C.raster(avoidDs)) : band;
  } }], { connect: false, minIsland: 0.05, minHole: 0.02, smooth: 0.08, res: Math.max(6, Math.min(10, 2.5 / lw * 2)) });
  return back(r);
}
// an outline of the land drawn as a band (for engraving on a plaque)
function outlineBand(shapeDs, lw, avoidDs = []) {
  const r = compose([{ add: shapeDs }, { fn: (m, C) => { const one = keepBig(C.raster(shapeDs), C.W, C.H, 0.004), g = Math.max(1, lw / 2 * C.res); const b = andNot(dilate(one, C.W, C.H, g), erode(one, C.W, C.H, g)); return avoidDs.length ? andNot(b, C.raster(avoidDs)) : b; } }],
    { connect: false, minIsland: 0.05, minHole: 0.02, smooth: 0.08 });
  return back(r);
}
function patternOver(kind, x0, y0, x1, y1, step) {
  const out = [];
  if (kind === 'lines') {
    const wid = step * 0.32, H = y1 - y0;
    for (let x = x0 - H; x < x1 + step; x += step) out.push(poly([[x, y1], [x + wid, y1], [x + wid + H, y0], [x + H, y0]]));
    return out;
  }
  let row = 0;
  for (let y = y0 + step / 2; y < y1 + step; y += step * 0.87, row++) for (let x = x0 + (row % 2 ? step / 2 : 0); x < x1 + step; x += step) {
    if (kind === 'dots') out.push(circleD(x, y, step * 0.22));
    else if (kind === 'hearts') out.push(heartD(x, y - step * 0.26, step * 0.56));
    else out.push(starD(x, y, step * 0.34));
  }
  return out;
}
async function nameFill(ctx, s, font, x0, y0, x1, y1, rowH) {
  const r = await ctx.text(s.trim() + '  ', pickFont(s, font)); const b = r.bbox || bboxOf(r.d); if (!b || !r.d?.length) return [];
  const k = rowH / Math.max(1, b.h), w = (b.w + rowH * 0.6) * k, out = [];
  let row = 0;
  for (let y = y0; y < y1 + rowH; y += rowH * 1.22, row++) for (let x = x0 - (row % 2 ? w / 2 : 0); x < x1; x += w)
    out.push(...xf(r.d, [k, 0, 0, k, x - b.x0 * k, y - b.y0 * k]));
  return out;
}

// opts: region, style, size (mm), plaque, fill ('solid'|'outline'), pattern, patternHow ('engrave'|'cut'), title, sub, font, city, cities (bool), lines (bool), highlight
export async function mapsParts(opts = {}, ctx = {}) {
  const o = { region: 'kurdistan', style: 'cut', size: 200, plaque: 'rounded', fill: 'solid', pattern: 'hearts', patternHow: 'engrave', title: '', sub: '', font: 'cinzel', city: '', cities: false, lines: true, highlight: 'duhok', ...opts };
  if (!MAP_REGIONS[o.region]) o.region = 'kurdistan';
  if (!MAP_STYLES[o.style]) o.style = 'cut';
  const notes = [], steps = [];
  const size = Math.max(30, Math.min(390, +o.size || 200));
  if (+o.size && +o.size !== size) notes.push('The size is kept between 30 and 390 mm.');
  const st = o.style, small = st === 'ornament';
  const lw = Math.max(0.5, Math.min(1.2, size / 260));
  const parts = [];
  const onPlaque = st === 'plaque' || st === 'layered';
  // room for the map
  let mapW = size, mapH = size;
  const titleH = onPlaque && (o.title || o.sub) ? size * 0.16 : 0;
  if (onPlaque) { const round = o.plaque === 'circle' || o.plaque === 'heart'; mapW = size * (round ? 0.66 : o.plaque === 'shield' ? 0.68 : 0.8); mapH = size * (round ? 0.58 : o.plaque === 'shield' ? 0.56 : 0.74) - titleH; }
  const P = project(o.region, mapW, mapH);
  const R = P.R;
  // the map at 0,0 (cut and pin styles), or placed on its plaque
  let ox = 0, oy = 0, plaqueD = null, PW = P.w, PH = P.h;
  if (onPlaque) {
    if (o.plaque === 'circle') { PW = PH = size; plaqueD = circleD(size / 2, size / 2, size / 2); }
    else if (o.plaque === 'heart') { PW = size; plaqueD = heartD(size / 2, 0, size); PH = Math.max(...heartPts(size / 2, 0, size).map(p => p[1])); }
    else if (o.plaque === 'shield') { PW = size * 0.86; PH = size; plaqueD = shieldD(0, 0, PW, PH); }
    else { PW = Math.max(P.w, size * 0.62) + size * 0.14; PH = P.h + titleH + size * 0.14; const s = Math.max(PW, PH) / size; PW /= s; PH /= s; plaqueD = o.plaque === 'rect' ? rectD(0, 0, PW, PH) : roundRectD(0, 0, PW, PH, Math.min(PW, PH) * 0.08); }
    const topRoom = o.plaque === 'heart' ? PH * 0.2 : o.plaque === 'shield' ? PH * 0.08 : (PH - P.h - titleH) / 2;
    ox = (PW - P.w) / 2; oy = o.plaque === 'circle' ? (PH - P.h - titleH) / 2 : topRoom;
  }
  const mv = ds => ox || oy ? xf(ds, [1, 0, 0, 1, ox, oy]) : ds;
  const land = mv(P.shape), lines = mv(P.lines), at = (lat, lon) => { const [x, y] = P.at(lat, lon); return [x + ox, y + oy]; };
  const pr = probe(land, onPlaque ? PW : P.w, onPlaque ? PH : P.h);
  const title = (o.title || '').trim(), sub = (o.sub || '').trim();
  const cityList = Object.entries(MAP_CITIES).filter(([, [, la, lo]]) => pr.inside(...at(la, lo)));
  const eng = [];
  let cut = [], hang = null;
  const placeName = R.label.replace(/ \(.*\)| governorate/g, '');

  // pins and names of the places on the map
  const ORDER = ['baghdad', 'erbil', 'duhok', 'sulaymaniyah', 'halabja', 'mosul', 'kirkuk', 'basra', 'najaf', 'karbala', 'ankara', 'damascus', 'tehran', 'amman', 'riyadh', 'kuwait', 'beirut', 'alqosh', 'zakho', 'amedi', 'akre'];
  const placed = [];
  const hits = (b, m) => placed.some(q => b[0] < q[2] + m && b[2] > q[0] - m && b[1] < q[3] + m && b[3] > q[1] - m);
  const landOnly = !onPlaque;
  const prP = onPlaque ? probe([plaqueD], PW, PH) : null;
  const inLand = b => [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]].every(([x, y]) => landOnly ? pr.inside(x, y) : prP.room(x, y) >= 3);
  async function pins(all) {
    const hgt = Math.max(3.2, Math.min(9, size / 30)), pin = hgt * 1.6, out = [];
    let list = all ? cityList.slice() : [];
    if (o.city && MAP_CITIES[o.city] && !list.some(([k]) => k === o.city)) list.push([o.city, MAP_CITIES[o.city]]);
    list.sort((a, b) => (b[0] === o.city) - (a[0] === o.city) || ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]));
    for (const [k, [nm, la, lo]] of list) {
      const [x, y] = at(la, lo), big = k === o.city;
      if (!pr.inside(x, y)) { if (big) notes.push(`${nm} is outside this map, so it has no pin.`); continue; }
      const h0 = big ? hgt * 1.35 : hgt, pb = [x - pin * 0.45, y - pin, x + pin * 0.45, y];
      if (!big && hits(pb, hgt * 0.2)) continue;
      const first = pr.room(x + h0 * 3, y - pin / 2) >= pr.room(x - h0 * 3, y - pin / 2) ? 1 : -1;
      let got = null;
      for (const [side, hk] of [[first, 1], [-first, 1], [0, 1], [2, 1], [first, 0.72], [-first, 0.72], [0, 0.72], [2, 0.72]]) {
        const h = h0 * hk;
        let L, x0, cy;
        if (side === 1 || side === -1) { L = await label(ctx, nm, o.font, x + side * pin * 0.6, y - pin * 0.55, h, side); x0 = side > 0 ? x + pin * 0.6 : x - pin * 0.6 - L.w; cy = y - pin * 0.55; }
        else { cy = side === 0 ? y - pin - h * 0.75 : y + h * 0.8; const L0 = await label(ctx, nm, o.font, 0, cy, h, 1); x0 = x - L0.w / 2; L = { d: xf(L0.d, [1, 0, 0, 1, x0, 0]), w: L0.w }; }
        const lb = [x0, cy - h / 2, x0 + L.w, cy + h / 2];
        if (!hits(lb, hgt * 0.25) && inLand(lb)) { got = { L, lb }; break; }
      }
      if (!got && !big) continue;
      out.push(big ? heartD(x, y - pin * 0.95, pin * 1.05) : pinD(x, y, pin));
      placed.push(pb);
      if (got) { out.push(...got.L.d); placed.push(got.lb); }
    }
    return out;
  }
  // a title in the roomiest spot of the map (cut, ornament, highlight, pins), away from pins already placed
  const titleDs = [];
  async function putTitle() {
    if (!title || !['cut', 'ornament', 'highlight', 'pins'].includes(st)) return;
    const q = placed.length ? probe(land, P.w, P.h, placed.map(([x0, y0, x1, y1]) => rectD(x0 - 1, y0 - 1, x1 + 1, y1 + 1))) : pr;
    const [px, py, room] = q.pole, tk = st === 'pins' ? 0.8 : 1;
    if (room > 6) {
      titleDs.push(...await textAt(ctx, title, o.font, px, py, room * 1.75 * tk, room * (sub ? 0.5 : 0.7) * tk));
      if (sub) titleDs.push(...await textAt(ctx, sub, o.font, px, py + room * 0.45 * tk, room * 1.4 * tk, room * 0.3 * tk));
      const tb = bboxOf(titleDs); if (tb) placed.push([tb.x0, tb.y0, tb.x1, tb.y1]);
    } else notes.push('The map has no room for the words at this size. Make it bigger or use "Map engraved on a plaque".');
  }
  const avoid = () => placed.map(([x0, y0, x1, y1]) => rectD(x0 - 1.2, y0 - 1.2, x1 + 1.2, y1 + 1.2));

  if (st === 'cut' || st === 'pins' || st === 'highlight' || st === 'pattern' || st === 'name' || st === 'ornament') {
    let add = [], holes = null;
    if (st === 'ornament') {
      // hang tab above the highest point of the land
      const [px, , pr0] = pr.pole; let tx = px, ty = Infinity;
      for (const r of land.flatMap(d => flatten(parsePath(d), 0.5))) for (const [x, y] of r) if (y < ty || (Math.abs(y - ty) < 0.5 && Math.abs(x - px) < Math.abs(tx - px))) { ty = y; tx = x; }
      const R0 = Math.max(4.5, size * 0.06);
      add = [circleD(tx, ty - R0 * 0.55, R0)];
      hang = [tx, ty - R0 * 0.55];
      void pr0;
    }
    if (st === 'pattern' && o.patternHow === 'cut' && o.pattern !== 'lines') holes = patternOver(o.pattern, 0, 0, P.w, P.h, Math.max(5, size / 22));
    cut = cutOf(land, { add, holes, holesIn: Math.max(2.5, size / 80) });
    if (hang) cut.push(circleD(hang[0], hang[1], Math.max(1.8, size * 0.022)));
    // inner lines
    const wantLines = o.lines && lines.length > 1 && st !== 'name' && !(st === 'pattern');
    if (st === 'highlight') {
      const hk = o.highlight === 'kurdistan' ? 'kurdistan' : o.highlight;
      const hd = MAP_D[hk] ? mv(xf([MAP_D[hk]], P.M)) : [];
      const ok = hd.length && (R.lines.includes(hk) || (hk === 'kurdistan' && ['iraq', 'neighbours'].includes(o.region)) || (hk === 'iraqne' && o.region === 'neighbours'));
      if (!ok) notes.push(`${MAP_HIGHLIGHTS[o.highlight] || o.highlight} is not on this map, so nothing is filled. Pick Iraq or the Kurdistan Region.`);
      else eng.push(...clipTo(land, hd, lw * 1.2));
    }
    if (st === 'pattern' && !(o.patternHow === 'cut' && o.pattern !== 'lines')) {
      eng.push(...clipTo(land, patternOver(o.pattern, 0, 0, P.w, P.h, Math.max(4, size / 26)), Math.max(1.2, size / 110)));
      eng.push(...outlineIn(land, lw, Math.max(0.6, size / 220)));
    }
    if (st === 'name') {
      const word = title || placeName;
      eng.push(...clipTo(land, await nameFill(ctx, word, o.font, 0, 0, P.w, P.h, Math.max(4, size / 18)), Math.max(1, size / 140), 8));
    }
    let pinDs = [];
    if (st === 'pins') { pinDs = await pins(true); await putTitle(); } else { await putTitle(); if (o.city) pinDs = await pins(false); }
    eng.push(...titleDs, ...pinDs);
    if (wantLines) eng.push(...borderLines(land, lines, lw, lw, avoid()));
    if (st === 'pattern' && o.patternHow === 'cut' && o.pattern !== 'lines') notes.push(`The ${MAP_PATTERNS[o.pattern].toLowerCase()} are cut through, keeping a solid rim of wood around the edge.`);
    if (st === 'pattern' && o.patternHow === 'cut' && o.pattern === 'lines') notes.push('Lines would cut the map into strips, so they are engraved.');
    const bb = bboxOf(cut) || { x0: 0, y0: 0, w: P.w, h: P.h };
    parts.push(shift({ name: st === 'ornament' ? 'map-ornament' : 'map', label: `${placeName} map`, w: bb.w, h: bb.h, cut, eng, hang, main: true, res: 12 }, bb));
  } else {
    // map on a plaque: engraved (plaque) or cut and glued on (layered)
    cut = [plaqueD];
    if (st === 'plaque') {
      if (o.fill === 'outline') {
        const pd = (o.city || o.cities) ? await pins(o.cities) : [];
        eng.push(...outlineBand(land, lw * 1.1, avoid()), ...pd);
        if (o.lines && lines.length > 1) eng.push(...borderLines(land, lines, lw * 0.8, lw, avoid()));
      }
      else { eng.push(...land); if (o.lines && lines.length > 1) notes.push('On a filled map the inner lines would not show; pick "outline" to see them.'); }
    } else eng.push(...outlineBand(land, 0.5));
        if (st === 'plaque' && o.fill !== 'outline' && (o.city || o.cities)) notes.push('City pins show on an outline map. Pick "outline" to add them.');
    // title and second line under the map
    const ty = oy + P.h + titleH * 0.5, tw = (o.plaque === 'circle' || o.plaque === 'heart') ? PW * 0.55 : o.plaque === 'shield' ? PW * 0.5 : PW * 0.8;
    if (title) eng.push(...await textAt(ctx, title, o.font, PW / 2, ty + (sub ? -titleH * 0.08 : titleH * 0.05), tw, titleH * (sub ? 0.5 : 0.7)));
    if (sub) eng.push(...await textAt(ctx, sub, o.font, PW / 2, ty + titleH * 0.42, tw * 0.8, titleH * 0.26));
    const holeR = Math.max(1.8, size * 0.012);
    if (o.plaque !== 'heart' && o.plaque !== 'circle') { cut.push(circleD(PW * 0.1, PH * 0.07 + holeR, holeR), circleD(PW * 0.9, PH * 0.07 + holeR, holeR)); }
    else { hang = [PW / 2, o.plaque === 'heart' ? PH * 0.31 : holeR * 3]; cut.push(circleD(hang[0], hang[1], holeR)); }
    parts.push({ name: 'plaque', label: `${placeName} map plaque`, w: PW, h: PH, cut, eng, hang, main: st === 'plaque', res: 12 });
    if (st === 'layered') {
      const piece = cutOf(P.shape);
      const pe = o.lines && P.lines.length > 1 ? borderLines(P.shape, P.lines, lw, lw) : [];
      const bb = bboxOf(piece);
      parts.unshift(shift({ name: 'map-layer', label: `${placeName} map (top layer)`, w: bb.w, h: bb.h, cut: piece, eng: pe, main: true, res: 12 }, bb));
    }
  }
  // pieces bigger than the bed
  const biggest = Math.max(...parts.map(p => Math.max(p.w, p.h)));
  if (biggest > 300) notes.push(`The biggest piece is ${Math.round(biggest)} mm. Your X20 Pro's bed is 400 mm; check your board is big enough.`);
  notes.push('Map outlines come from open data (geoBoundaries and Natural Earth) and are simplified. They are good for decoration, not for exact borders.');
  if (o.region === 'kurdistan' || o.region === 'halabja' || o.highlight === 'halabja') notes.push('Halabja is drawn from the Halabja district of the open data, as the governorate is not in it yet.');
  steps.push(...({
    cut: ['Engrave first, then cut. Sand the edges lightly.', 'Glue it on a wall plaque or hang it with a small nail behind.'],
    pins: ['Engrave the pins and names, then cut the map.', 'Paint the pins red with a fine brush for a nice look.'],
    highlight: ['Engrave first, then cut.', 'Paint or stain the engraved place a different colour to make it stand out.'],
    pattern: ['Engrave first, then cut.'],
    name: ['Engrave the name fill (it takes a while on a big map), then cut.'],
    plaque: ['Engrave the map and words, then cut the plaque.', 'Hang it with the holes, or stand it on a small easel.'],
    layered: ['Cut the plaque and the map from two colours of wood (or paint one).', 'Glue the map onto the plaque inside the engraved guide line.'],
    ornament: ['Engrave, then cut.', 'Tie a ribbon through the hole, or add a keyring.'],
  })[st]);
  const pz = parts[0];
  return { parts, notes, steps, sizeText: `${MAP_STYLES[st].replace(/ \(.*\)/, '')}: <b>${placeName}</b>, ${Math.round(pz.w)} × ${Math.round(pz.h)} mm` };
}
// an engraved rim just inside the edge
function outlineIn(shapeDs, lw, gap) {
  const r = compose([{ add: shapeDs }, { fn: (m, C) => { const one = keepBig(C.raster(shapeDs), C.W, C.H); const a = erode(one, C.W, C.H, gap * C.res); return andNot(a, erode(a, C.W, C.H, Math.max(1, lw * C.res))); } }],
    { connect: false, minIsland: 0.05, minHole: 0.02, smooth: 0.08 });
  return back(r);
}
// move a part so its cut box starts at 0,0
function shift(p, bb) {
  if (!bb || (Math.abs(bb.x0) < 0.01 && Math.abs(bb.y0) < 0.01)) return p;
  const M = [1, 0, 0, 1, -bb.x0, -bb.y0];
  return { ...p, cut: xf(p.cut, M), eng: xf(p.eng.filter(Boolean), M), hang: p.hang ? [p.hang[0] - bb.x0, p.hang[1] - bb.y0] : null };
}

export const MAP_GROUP = { maps: 'Maps' };
