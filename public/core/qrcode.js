// QR code and text: our own QR encoder (byte mode, UTF-8, error levels L/M/Q/H, versions 1 to 20, mask picked by
// the usual penalty score) and laser pieces round it: the code alone to engrave on anything, a square plate,
// a hanging tag, a keychain, a table sign in a slot stand, a business card and a round coaster.
// The idea comes from the QR tools in LightBurn and xTool; the code here is written from the QR standard.
// qrPieces() returns raw project parts for finishProject() in core/projects.js.
import { moveD, circleD, roundRectD } from './geom.js';
import { bboxOf } from './text.js';

// ------------------------------------------------------------------ the encoder
const ECL = { L: 0, M: 1, Q: 2, H: 3 };
const ECL_BITS = { L: 1, M: 0, Q: 3, H: 2 };
// per version, per level: [ec codewords per block, blocks in group 1, data codewords each, blocks in group 2, data each]
const BLOCKS = [null,
  [[7, 1, 19], [10, 1, 16], [13, 1, 13], [17, 1, 9]],
  [[10, 1, 34], [16, 1, 28], [22, 1, 22], [28, 1, 16]],
  [[15, 1, 55], [26, 1, 44], [18, 2, 17], [22, 2, 13]],
  [[20, 1, 80], [18, 2, 32], [26, 2, 24], [16, 4, 9]],
  [[26, 1, 108], [24, 2, 43], [18, 2, 15, 2, 16], [22, 2, 11, 2, 12]],
  [[18, 2, 68], [16, 4, 27], [24, 4, 19], [28, 4, 15]],
  [[20, 2, 78], [18, 4, 31], [18, 2, 14, 4, 15], [26, 4, 13, 1, 14]],
  [[24, 2, 97], [22, 2, 38, 2, 39], [22, 4, 18, 2, 19], [26, 4, 14, 2, 15]],
  [[30, 2, 116], [22, 3, 36, 2, 37], [20, 4, 16, 4, 17], [24, 4, 12, 4, 13]],
  [[18, 2, 68, 2, 69], [26, 4, 43, 1, 44], [24, 6, 19, 2, 20], [28, 6, 15, 2, 16]],
  [[20, 4, 81], [30, 1, 50, 4, 51], [28, 4, 22, 4, 23], [24, 3, 12, 8, 13]],
  [[24, 2, 92, 2, 93], [22, 6, 36, 2, 37], [26, 4, 20, 6, 21], [28, 7, 14, 4, 15]],
  [[26, 4, 107], [22, 8, 37, 1, 38], [24, 8, 20, 4, 21], [22, 12, 11, 4, 12]],
  [[30, 3, 115, 1, 116], [24, 4, 40, 5, 41], [20, 11, 16, 5, 17], [24, 11, 12, 5, 13]],
  [[22, 5, 87, 1, 88], [24, 5, 41, 5, 42], [30, 5, 24, 7, 25], [24, 11, 12, 7, 13]],
  [[24, 5, 98, 1, 99], [28, 7, 45, 3, 46], [24, 15, 19, 2, 20], [30, 3, 15, 13, 16]],
  [[28, 1, 107, 5, 108], [28, 10, 46, 1, 47], [28, 1, 22, 15, 23], [28, 2, 14, 17, 15]],
  [[30, 5, 120, 1, 121], [26, 9, 43, 4, 44], [28, 17, 22, 1, 23], [28, 2, 14, 19, 15]],
  [[28, 3, 113, 4, 114], [26, 3, 44, 11, 45], [26, 17, 21, 4, 22], [26, 9, 13, 16, 14]],
  [[28, 3, 107, 5, 108], [26, 3, 41, 13, 42], [30, 15, 24, 5, 25], [28, 15, 15, 10, 16]],
];
export const QR_MAX_VERSION = 20;
const blockSpec = (v, lvl) => { const [ec, n1, d1, n2 = 0, d2 = 0] = BLOCKS[v][ECL[lvl]]; return { ec, n1, d1, n2, d2, data: n1 * d1 + n2 * d2, total: n1 * (d1 + ec) + n2 * (d2 + ec) }; };
export const capacity = (v, lvl) => { const bits = blockSpec(v, lvl).data * 8 - 4 - (v < 10 ? 8 : 16); return Math.floor(bits / 8); };
export const blockTotal = (v, lvl) => blockSpec(v, lvl).total;

// GF(256) with x^8 + x^4 + x^3 + x^2 + 1
const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
{ let x = 1; for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; } for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]; }
const gmul = (a, b) => a && b ? EXP[LOG[a] + LOG[b]] : 0;
const genCache = {};
function generator(n) { // coefficients of (x - a^0)(x - a^1)...(x - a^(n-1)), highest power first, without the leading 1
  if (genCache[n]) return genCache[n];
  let g = [1];
  for (let i = 0; i < n; i++) { const next = new Array(g.length + 1).fill(0); for (let j = 0; j < g.length; j++) { next[j] ^= g[j]; next[j + 1] ^= gmul(g[j], EXP[i]); } g = next; }
  return (genCache[n] = g.slice(1));
}
function ecBytes(data, n) {
  const g = generator(n), r = new Array(n).fill(0);
  for (const b of data) { const f = b ^ r[0]; r.shift(); r.push(0); if (f) for (let i = 0; i < n; i++) r[i] ^= gmul(g[i], f); }
  return r;
}
function alignPositions(v) {
  if (v === 1) return [];
  const size = 17 + 4 * v, k = Math.floor(v / 7) + 2, step = Math.ceil((size - 13) / (k - 1) / 2) * 2, out = [6];
  for (let i = k - 2; i >= 0; i--) out.push(size - 7 - i * step);
  return out;
}
function bch(value, poly, polyBits) { // remainder of value * x^(polyBits-1) divided by poly
  let v = value << (polyBits - 1);
  for (let i = 31; i >= polyBits - 1; i--) if ((v >>> i) & 1) v ^= poly << (i - (polyBits - 1));
  return v;
}
const formatBits = (lvl, mask) => { const d = (ECL_BITS[lvl] << 3) | mask; return ((d << 10) | bch(d, 0x537, 11)) ^ 0x5412; };
const versionBits = v => (v << 12) | bch(v, 0x1f25, 13);
const MASKS = [
  (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x, y) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0, (x, y) => (x * y) % 2 + (x * y) % 3 === 0,
  (x, y) => ((x * y) % 2 + (x * y) % 3) % 2 === 0, (x, y) => ((x + y) % 2 + (x * y) % 3) % 2 === 0,
];

export const utf8 = s => Array.from(new TextEncoder().encode(String(s)));

// Encodes text as a QR code. Returns { size, version, level, mask, get(x, y) -> true for dark } or null if too long.
// level: 'L' | 'M' | 'Q' | 'H'. minVersion lets a short text use a bigger grid.
export function encodeQR(text, level = 'M', { minVersion = 1, mask: forceMask = -1 } = {}) {
  const bytes = utf8(text);
  let v = Math.max(1, minVersion);
  while (v <= QR_MAX_VERSION && capacity(v, level) < bytes.length) v++;
  if (v > QR_MAX_VERSION) return null;
  const spec = blockSpec(v, level), size = 17 + 4 * v;
  // the data bits
  const bits = [];
  const put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  put(4, 4); put(bytes.length, v < 10 ? 8 : 16);
  for (const b of bytes) put(b, 8);
  const cap = spec.data * 8;
  put(0, Math.min(4, cap - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) { let b = 0; for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j]; data.push(b); }
  for (let p = 0; data.length < spec.data; p++) data.push(p % 2 ? 0x11 : 0xec);
  // blocks, error correction and interleaving
  const blocks = [];
  let at = 0;
  for (let i = 0; i < spec.n1 + spec.n2; i++) { const n = i < spec.n1 ? spec.d1 : spec.d2; const d = data.slice(at, at + n); at += n; blocks.push({ d, e: ecBytes(d, spec.ec) }); }
  const words = [];
  for (let i = 0; i < Math.max(spec.d1, spec.d2); i++) for (const b of blocks) if (i < b.d.length) words.push(b.d[i]);
  for (let i = 0; i < spec.ec; i++) for (const b of blocks) words.push(b.e[i]);
  // the grid: patterns first
  const dark = new Uint8Array(size * size), fixed = new Uint8Array(size * size);
  const set = (x, y, on) => { dark[y * size + x] = on ? 1 : 0; fixed[y * size + x] = 1; };
  const finder = (cx, cy) => {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= size || y >= size) continue;
      const d = Math.max(Math.abs(dx), Math.abs(dy)); set(x, y, d !== 2 && d !== 4);
    }
  };
  finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
  for (let i = 8; i < size - 8; i++) { set(i, 6, i % 2 === 0); set(6, i, i % 2 === 0); }
  const al = alignPositions(v);
  for (const ay of al) for (const ax of al) {
    if ((ax === 6 && ay === 6) || (ax === 6 && ay === size - 7) || (ax === size - 7 && ay === 6)) continue;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  const drawFormat = mask => {
    const f = formatBits(level, mask), bit = i => ((f >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, true);
  };
  drawFormat(0); // reserves the places
  if (v >= 7) {
    const vb = versionBits(v);
    for (let i = 0; i < 18; i++) { const on = ((vb >>> i) & 1) === 1, a = size - 11 + (i % 3), b = Math.floor(i / 3); set(a, b, on); set(b, a, on); }
  }
  // the codewords, two columns at a time, up and down from the right
  let i = 0;
  const nBits = words.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
      const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
      if (fixed[y * size + x]) continue;
      dark[y * size + x] = i < nBits ? (words[i >>> 3] >>> (7 - (i & 7))) & 1 : 0;
      i++;
    }
  }
  const spare = i - nBits; // remainder bits (0 to 7 for a correct grid)
  // the mask with the lowest penalty
  const apply = m => { const fn = MASKS[m]; for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fixed[y * size + x] && fn(x, y)) dark[y * size + x] ^= 1; };
  let best = forceMask, bestScore = Infinity;
  if (best < 0) for (let m = 0; m < 8; m++) {
    apply(m); drawFormat(m);
    const s = penalty(dark, size);
    if (s < bestScore) { bestScore = s; best = m; }
    apply(m); // undo (xor)
  }
  apply(best); drawFormat(best);
  return { size, version: v, level, mask: best, bytes: bytes.length, spare, modules: dark, get: (x, y) => x >= 0 && y >= 0 && x < size && y < size && dark[y * size + x] === 1 };
}

function penalty(m, n) {
  let s = 0;
  const at = (x, y) => m[y * n + x];
  for (let pass = 0; pass < 2; pass++) for (let a = 0; a < n; a++) {
    let run = 1;
    for (let b = 1; b <= n; b++) {
      const same = b < n && (pass ? at(a, b) === at(a, b - 1) : at(b, a) === at(b - 1, a));
      if (same) run++; else { if (run >= 5) s += 3 + run - 5; run = 1; }
    }
    // finder-like 1:1:3:1:1 with four light on one side
    for (let b = 0; b + 10 < n; b++) {
      const g = k => pass ? at(a, b + k) : at(b + k, a);
      const core = g(0) && !g(1) && g(2) && g(3) && g(4) && !g(5) && g(6);
      if (core && !g(7) && !g(8) && !g(9) && !g(10)) s += 40;
      const core2 = g(4) && !g(5) && g(6) && g(7) && g(8) && !g(9) && g(10);
      if (core2 && !g(0) && !g(1) && !g(2) && !g(3)) s += 40;
    }
  }
  for (let y = 0; y + 1 < n; y++) for (let x = 0; x + 1 < n; x++) { const c = at(x, y); if (c === at(x + 1, y) && c === at(x, y + 1) && c === at(x + 1, y + 1)) s += 3; }
  let d = 0; for (let i = 0; i < n * n; i++) d += m[i];
  s += 10 * Math.floor(Math.abs(d * 100 / (n * n) - 50) / 5);
  return s;
}

// ------------------------------------------------------------------ what the code holds
export const QR_WHAT = {
  text: 'A link or any text',
  whatsapp: 'WhatsApp chat (phone number)',
  phone: 'Phone call',
  wifi: 'Wi-Fi network (name and password)',
  email: 'Email address',
  sms: 'Text message (SMS)',
};
const wifiEsc = s => String(s || '').replace(/([\\;,:"])/g, '\\$1');
const digits = s => String(s || '').replace(/[^\d]/g, '');
export function qrContent(what, main, extra, security = 'WPA') {
  main = String(main || '').trim(); extra = String(extra || '').trim();
  switch (what) {
    case 'whatsapp': return digits(main) ? 'https://wa.me/' + digits(main) + (extra ? '?text=' + encodeURIComponent(extra) : '') : '';
    case 'phone': return digits(main) ? 'tel:' + (main.startsWith('+') || main.startsWith('00') ? '+' : '') + digits(main).replace(/^00/, '') : '';
    case 'wifi': return main ? `WIFI:T:${extra ? security : 'nopass'};S:${wifiEsc(main)};${extra ? 'P:' + wifiEsc(extra) + ';' : ''};` : '';
    case 'email': return main ? 'mailto:' + main + (extra ? '?subject=' + encodeURIComponent(extra) : '') : '';
    case 'sms': return digits(main) ? `SMSTO:${main.startsWith('+') ? '+' : ''}${digits(main)}:${extra}` : '';
    default: return main;
  }
}

// ------------------------------------------------------------------ the code as paths
const f = v => +v.toFixed(3);
// The dark modules as clean outlines: every edge between a dark and a light module, joined into loops
// (dark on the left of each loop's travel; corners where two dark modules touch only diagonally are kept apart).
function moduleLoops(qr, isDark) {
  const n = qr.size, D = (x, y) => x >= 0 && y >= 0 && x < n && y < n && isDark(x, y);
  const out = new Map(); // "x,y" -> list of [toX, toY, dir]
  const add = (x0, y0, x1, y1, dir) => { const k = x0 + ',' + y0; if (!out.has(k)) out.set(k, []); out.get(k).push([x1, y1, dir]); };
  // directions: 0 right, 1 down, 2 left, 3 up (y down). Dark stays on the right of travel (clockwise outer loops).
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!D(x, y)) continue;
    if (!D(x, y - 1)) add(x, y, x + 1, y, 0);
    if (!D(x + 1, y)) add(x + 1, y, x + 1, y + 1, 1);
    if (!D(x, y + 1)) add(x + 1, y + 1, x, y + 1, 2);
    if (!D(x - 1, y)) add(x, y + 1, x, y, 3);
  }
  const loops = [];
  for (const [k0, list0] of out) {
    while (list0.length) {
      const [sx, sy] = k0.split(',').map(Number);
      let [nx, ny, dir] = list0.pop();
      const pts = [[sx, sy]];
      let guard = 0;
      while (!(nx === sx && ny === sy) && guard++ < 1e6) {
        pts.push([nx, ny]);
        const l = out.get(nx + ',' + ny);
        if (!l || !l.length) break;
        // at a pinch point take the right turn first, so diagonal neighbours stay separate loops
        let pick = 0;
        if (l.length > 1) { const want = (dir + 1) % 4; const i = l.findIndex(e => e[2] === want); pick = i >= 0 ? i : 0; }
        [nx, ny, dir] = l.splice(pick, 1)[0];
      }
      // drop points in the middle of straight runs
      const clean = pts.filter((p, i) => { const a = pts[(i - 1 + pts.length) % pts.length], b = pts[(i + 1) % pts.length]; return !((a[0] === p[0] && p[0] === b[0]) || (a[1] === p[1] && p[1] === b[1])); });
      if (clean.length >= 4) loops.push(clean);
    }
  }
  return loops;
}
const alignCentres = qr => { const a = alignPositions(qr.version), n = qr.size, out = [];
  for (const y of a) for (const x of a) if (!((x === 6 && y === 6) || (x === 6 && y === n - 7) || (x === n - 7 && y === 6))) out.push([x, y]); return out; };
const inFinder = (n, x, y) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);

// QR as path data at (x0, y0), side = the whole code with its quiet zone, in mm.
// look: 'square' | 'rounded' (round dots, round-cornered finder squares). invert: engrave the light modules
// and the quiet zone instead (for dark materials that turn light when engraved).
export function qrPath(qr, { x0 = 0, y0 = 0, side = 40, quiet = 2, look = 'square', invert = false } = {}) {
  const n = qr.size, m = side / (n + 2 * quiet), ox = x0 + quiet * m, oy = y0 + quiet * m;
  const P = (x, y) => `${f(ox + x * m)} ${f(oy + y * m)}`;
  const parts = [];
  if (invert) parts.push(`M${f(x0)} ${f(y0)}H${f(x0 + side)}V${f(y0 + side)}H${f(x0)}Z`);
  if (look === 'rounded') {
    const rr = (a, b, c, d, r) => roundRectD(ox + a * m, oy + b * m, ox + c * m, oy + d * m, r * m);
    for (const [fx, fy] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
      parts.push(rr(fx, fy, fx + 7, fy + 7, 2), rr(fx + 1, fy + 1, fx + 6, fy + 6, 1.4), rr(fx + 2, fy + 2, fx + 5, fy + 5, 0.9));
    }
    // alignment squares stay as rounded rings too, so a phone finds them easily
    const al = new Set();
    for (const [ax, ay] of alignCentres(qr)) {
      parts.push(rr(ax - 2, ay - 2, ax + 3, ay + 3, 1.2), rr(ax - 1, ay - 1, ax + 2, ay + 2, 0.6), rr(ax, ay, ax + 1, ay + 1, 0.3));
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) al.add((ay + dy) * n + ax + dx);
    }
    const r = 0.48 * m; // nearly touching (no overlaps: the file is filled even-odd)
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!inFinder(n, x, y) && !al.has(y * n + x) && qr.get(x, y)) parts.push(circleD(ox + (x + 0.5) * m, oy + (y + 0.5) * m, r));
  } else {
    for (const L of moduleLoops(qr, (x, y) => qr.get(x, y))) parts.push('M' + L.map(([x, y]) => P(x, y)).join('L') + 'Z');
  }
  return { d: parts.join(''), module: m };
}

// ------------------------------------------------------------------ the pieces
export const QR_KINDS = {
  engrave: 'Just the code, to engrave on your own piece',
  plate: 'Square plate',
  tag: 'Hanging tag with a hole',
  keychain: 'Keychain',
  sign: 'Table sign in a stand',
  card: 'Business card',
  coaster: 'Round coaster',
};
export const QR_LEVELS = { L: 'Low (smallest code)', M: 'Medium (good for most)', Q: 'High (survives scratches)', H: 'Highest (survives the most)' };
export const QR_LOOKS = { square: 'Square modules', rounded: 'Round dots' };
export const QR_DEFAULT_SIZE = { engrave: 40, plate: 70, tag: 60, keychain: 35, sign: 100, card: 85.6, coaster: 95 };

async function textDs(ctx, s, font) {
  if (!s || !String(s).trim()) return [];
  const t = await ctx.text(String(s).trim(), font);
  return Array.isArray(t?.d) ? t.d.filter(Boolean) : t?.d ? [t.d] : [];
}
// fit art into a box keeping its shape, centred (or right/left aligned)
function fitBox(ds, x0, y0, x1, y1, align = 'center') {
  const b = bboxOf(ds); if (!b || x1 - x0 <= 0 || y1 - y0 <= 0) return { ds: [], h: 0, w: 0 };
  const k = Math.min((x1 - x0) / b.w, (y1 - y0) / b.h);
  const w = b.w * k, h = b.h * k;
  const ax = align === 'left' ? x0 : align === 'right' ? x1 - w : x0 + (x1 - x0 - w) / 2;
  return { ds: moveD(ds, ax - b.x0 * k, y0 + (y1 - y0 - h) / 2 - b.y0 * k, k), w, h };
}
const r1 = v => Math.round(v * 10) / 10;

// opts: { content, level, kind, size (mm: the piece's main size), quiet, look, invert, top, bottom, font, t, kerf, holeD }
// ctx.text(s, fontKey) -> { d } shapes words (Arabic, Kurdish, Sureth and Latin as the other projects).
export async function qrPieces(o = {}, ctx) {
  const kind = QR_KINDS[o.kind] ? o.kind : 'plate', level = ECL[o.level] !== undefined ? o.level : 'M';
  const notes = [], warnings = [], steps = [];
  const content = String(o.content || '');
  if (!content.trim()) return { message: 'Type what the code should hold, like a link, a phone number or a Wi-Fi name.' };
  const qr = encodeQR(content, level);
  if (!qr) return { message: `That is too long for a code a laser can engrave well (at most ${capacity(QR_MAX_VERSION, level)} letters at this level). Use a shorter link or a lower level.` };
  const quiet = Math.max(1, Math.min(4, Math.round(o.quiet ?? 2)));
  const invert = !!o.invert, look = o.look === 'rounded' && !invert ? 'rounded' : 'square';
  if (invert && o.look === 'rounded') notes.push('An inverted code is drawn with square modules: phones read light dots on a dark ground badly.');
  const t = Math.max(1, o.t || 3), kerf = Math.max(0, o.kerf ?? 0.1), holeD = o.holeD || 5;
  const font = o.font || 'poppins', top = String(o.top || '').trim(), bottom = String(o.bottom || '').trim();
  const [topDs, botDs] = [await textDs(ctx, top, font), await textDs(ctx, bottom, font)];
  const S = Math.max(15, Math.min(380, +o.size || QR_DEFAULT_SIZE[kind]));
  const parts = [];
  let qrSide = 0, piece = null, view = null;
  const code = (x0, y0, side) => { qrSide = side; return qrPath(qr, { x0, y0, side, quiet, look, invert }); };
  // words above and below the code inside a box of the piece
  const words = (x0, x1, yTop0, yTop1, yBot0, yBot1) => {
    const out = [];
    if (topDs.length && yTop1 - yTop0 > 2) out.push(...fitBox(topDs, x0, yTop0, x1, yTop1).ds);
    if (botDs.length && yBot1 - yBot0 > 2) out.push(...fitBox(botDs, x0, yBot0, x1, yBot1).ds);
    return out;
  };
  const lineH = s => Math.max(5, Math.min(16, s * 0.13));
  if (kind === 'engrave' || kind === 'plate') {
    const m = kind === 'plate' ? Math.max(3, S * 0.06) : 0, lh = lineH(S);
    const side = S - 2 * m, hTop = topDs.length ? lh + 2 : 0, hBot = botDs.length ? lh + 2 : 0;
    const H = S + hTop + hBot, c = code(m, m + hTop, side);
    const yb = m + hTop + side + 1, eng = words(m + 1, S - m - 1, m, m + lh, yb, yb + lh);
    piece = { name: kind === 'plate' ? 'qr-plate' : 'qr-code', label: kind === 'plate' ? `Square plate ${r1(S)} × ${r1(H)} mm` : `QR code ${r1(side)} mm`, w: S, h: H, cut: kind === 'plate' ? [roundRectD(0, 0, S, H, Math.min(6, S * 0.08))] : [], eng, engExact: [c.d], res: 14 };
    if (kind === 'engrave') steps.push('Engrave the code on your piece. Put the piece flat, focus the laser and frame the job first so the code lands where you want it.');
  } else if (kind === 'tag' || kind === 'keychain') {
    const W = S, m = Math.max(2.5, W * 0.07), lh = lineH(W), side = W - 2 * m;
    const tabR = holeD / 2 + (kind === 'keychain' ? 2.5 : 3);
    const yHole = kind === 'tag' ? m + holeD / 2 + 1 : -tabR + 2 + holeD / 2;
    const yStart = kind === 'tag' ? yHole + holeD / 2 + 2.5 : m;
    const hTop = topDs.length ? lh + 2 : 0, hBot = botDs.length ? lh + 2 : 0;
    const H = yStart + hTop + side + hBot + m * 0.8;
    const c = code(m, yStart + hTop, side);
    const eng = words(m, W - m, yStart, yStart + lh, yStart + hTop + side + 2, yStart + hTop + side + 2 + lh);
    const outline = roundRectD(0, 0, W, H, Math.min(8, W * 0.15));
    piece = { name: kind, label: `${kind === 'tag' ? 'Tag' : 'Keychain'} ${r1(W)} × ${r1(H)} mm`, w: W, h: H, eng, engExact: [c.d], res: 14, hang: [W / 2, yHole] };
    if (kind === 'keychain') { piece.cutUnion = [outline, circleD(W / 2, yHole, tabR), roundRectD(W / 2 - tabR, yHole, W / 2 + tabR, 4, 0.5)]; piece.cut = [circleD(W / 2, yHole, holeD / 2)]; }
    else piece.cut = [outline, circleD(W / 2, yHole, holeD / 2)];
    steps.push(kind === 'keychain' ? 'Open a split key ring with a thumbnail and turn it through the hole until it closes.' : 'Thread a ribbon or string through the hole.');
  } else if (kind === 'card') {
    const W = 85.6, H = 54, m = 4, side = 40, xq = W - m - side;
    const c = code(xq, (H - side) / 2, side);
    const tx1 = xq - 3, eng = [];
    if (topDs.length) eng.push(...fitBox(topDs, m, H * 0.24, tx1, H * 0.24 + 11, 'left').ds);
    if (botDs.length) eng.push(...fitBox(botDs, m, H * 0.58, tx1, H * 0.58 + 7, 'left').ds);
    piece = { name: 'qr-card', label: 'Business card 85.6 × 54 mm', w: W, h: H, cut: [roundRectD(0, 0, W, H, 3)], eng, engExact: [c.d], res: 16 };
    if (S !== 85.6) notes.push('A business card is always 85.6 × 54 mm, so the size box is not used for it.');
  } else if (kind === 'coaster') {
    const D = S, R = D / 2, side = D * 0.52, x0 = R - side / 2, y0 = R - side / 2;
    const c = code(x0, y0, side), lh = Math.min(12, D * 0.09);
    const chord = y => 2 * Math.sqrt(Math.max(0, R * R - (y - R) * (y - R))) - 8;
    const eng = [];
    if (topDs.length) { const yb = y0 - 3, ya = yb - lh, w = chord(ya); eng.push(...fitBox(topDs, R - w / 2, ya, R + w / 2, yb).ds); }
    if (botDs.length) { const ya = y0 + side + 3, yb = ya + lh, w = chord(yb); eng.push(...fitBox(botDs, R - w / 2, ya, R + w / 2, yb).ds); }
    piece = { name: 'qr-coaster', label: `Round coaster ${r1(D)} mm`, w: D, h: D, cut: [circleD(R, R, R)], eng, engExact: [c.d], res: 12 };
  } else if (kind === 'sign') {
    // an upright plate with a tab under it, standing in a slot in a base
    const W = S, m = Math.max(4, W * 0.06), lh = lineH(W) * 1.2, side = W - 2 * m;
    const hTop = topDs.length ? lh + 3 : 0, hBot = botDs.length ? lh + 3 : 0, H = m + hTop + side + hBot + m;
    const c = code(m, m + hTop, side);
    const eng = words(m, W - m, m, m + lh, m + hTop + side + 2, m + hTop + side + 2 + lh);
    const tabW = Math.round(W * 0.6), tx0 = (W - tabW) / 2, rr = Math.min(10, W * 0.12);
    // rounded top corners, square bottom, tab below
    const k = 0.5523 * rr;
    const plate = `M${f(0)} ${f(H)}L0 ${f(rr)}C0 ${f(rr - k)} ${f(rr - k)} 0 ${f(rr)} 0L${f(W - rr)} 0C${f(W - rr + k)} 0 ${f(W)} ${f(rr - k)} ${f(W)} ${f(rr)}L${f(W)} ${f(H)}L${f(tx0 + tabW)} ${f(H)}L${f(tx0 + tabW)} ${f(H + t)}L${f(tx0)} ${f(H + t)}L${f(tx0)} ${f(H)}Z`;
    piece = { name: 'sign', label: `Sign ${r1(W)} × ${r1(H)} mm with a tab`, w: W, h: H + t, cut: [plate], eng, engExact: [c.d], res: 12 };
    const s = f(t + 0.2 - kerf), sl = f(tabW + 0.2 - kerf), Lb = Math.round(W + 24), Db = Math.round(Math.max(40, Math.min(70, W * 0.45))), ys = Db * 0.45;
    const base = { name: 'base', label: `Base ${Lb} × ${Db} mm with the slot`, w: Lb, h: Db, cut: [roundRectD(0, 0, Lb, Db, 5), `M${f(Lb / 2 - sl / 2)} ${f(ys - s / 2)}H${f(Lb / 2 + sl / 2)}V${f(ys + s / 2)}H${f(Lb / 2 - sl / 2)}Z`], eng: [], res: 12 };
    parts.push(piece, base); piece = null;
    notes.push(`The slot is drawn ${s} mm wide for ${r1(t)} mm wood; the laser's kerf opens it to about ${r1(t + 0.2)} mm. If it is loose, lower the kerf; if tight, raise it.`);
    steps.push('Push the tab under the sign into the slot in the base, with the code facing front, until the sign sits flat on the base.', 'A drop of wood glue in the slot makes it permanent.');
    const sy = 0.42;
    view = { layout: [{ name: 'base', x: 0, y: 0, sy }, { name: 'sign', x: f(Lb / 2 - W / 2), y: f(ys * sy - H) }] };
  }
  if (piece) parts.push(piece);
  const mod = qrSide / (qr.size + 2 * quiet);
  notes.push(`The code is version ${qr.version} (${qr.size} × ${qr.size} squares), error level ${level}, each square ${r1(mod)} mm.`);
  if (mod < 0.6) warnings.push(`Each square of the code is only ${r1(mod)} mm, too small for a clean engraving. Make the piece bigger, use a shorter link or a lower error level.`);
  else if (mod < 0.9) notes.push('The squares are small: engrave slowly with a well focused laser, and test that the code scans before you make many.');
  if (invert) notes.push('Inverted: the light squares and the border are engraved, for dark acrylic, slate or painted wood that turns light when engraved.');
  else notes.push('The dark squares are engraved. On light wood they come out dark, which phones read best.');
  steps.unshift('Engrave first, then cut. Scan the code with your phone before you remove the piece from the bed, so you can engrave it again if it is too light.');
  const label = QR_KINDS[kind];
  return { parts, notes, warnings, steps, view, sizeText: `${label}, code <b>${r1(qrSide)} mm</b>`, title: 'QR code', qr: { version: qr.version, size: qr.size, level, module: mod } };
}
