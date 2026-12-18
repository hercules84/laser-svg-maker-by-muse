// Christmas 3D builds and ornaments (public/core/xmas2.js): every kind and pattern builds, each piece is one
// connected outline with bridges of at least about 2 mm, slots are drawn t wide (they cut to t + kerf),
// pieces fit a 400 mm bed, and the main piece comes first. Pictures go to /tmp/xmas2-preview/.
import fs from 'fs';
import { initText, bboxOf } from '../public/core/text.js';
import { xmas2Parts, XMAS2_KINDS, XMAS2_PATTERNS, XMAS2_DEFAULTS, XMAS2_MOTIFS } from '../public/core/xmas2.js';
import { finishProject } from '../public/core/projects.js';
import { rasterizePaths, parsePath, flatten } from '../public/core/geom.js';
import * as M from '../public/core/mask.js';

const here = new URL('.', import.meta.url).pathname;
const out = (process.argv[2] || '/tmp/xmas2-preview/').replace(/\/?$/, '/');
fs.mkdirSync(out, { recursive: true });
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
const ctx = { text: async (s, k) => { const F = await T.font(k); return T.shape(F, s, 50); } };
let Resvg = null;
try { ({ Resvg } = await import('/tmp/nm/node_modules/@resvg/resvg-js/index.js')); } catch { console.log('(no resvg: previews skipped)'); }
const png = (svg, file, w = 1400) => { if (Resvg) fs.writeFileSync(out + file, new Resvg(svg, { fitTo: { mode: 'width', value: w }, background: 'white' }).render().asPng()); };
let bad = 0;
const fail = (...a) => { bad++; console.log('FAIL', ...a); };

// one piece: connected, bridges >= ~2 mm (a 0.95 mm erosion leaves one body), holes >= ~1 mm
function checkPiece(p, tag) {
  const ds = p.cut;
  if (!ds.length || ds.some(d => !/^M/.test(d) || /NaN|undefined|Infinity/.test(d))) return fail(tag, p.name, 'bad path');
  const b = bboxOf(ds), r = Math.min(8, Math.sqrt(2.5e6 / (b.w * b.h))), pad = 2;
  const W = Math.ceil((b.w + 2 * pad) * r), H = Math.ceil((b.h + 2 * pad) * r);
  // even-odd over all cut rings: holes are holes
  const rings = ds.flatMap(d => flatten(parsePath(d), 0.05)).map(q => q.map(([x, y]) => [(x - b.x0 + pad) * r, (y - b.y0 + pad) * r]));
  const m = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const sy = y + 0.5, xs = [];
    for (const q of rings) for (let i = 0; i < q.length; i++) { const [x0, y0] = q[i], [x1, y1] = q[(i + 1) % q.length]; if ((y0 > sy) !== (y1 > sy)) xs.push(x0 + (sy - y0) * (x1 - x0) / (y1 - y0)); }
    xs.sort((a, c) => a - c);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.max(0, Math.ceil(xs[k] - 0.5)); x < Math.min(W, Math.ceil(xs[k + 1] - 0.5)); x++) m[y * W + x] = 1;
  }
  const c = M.components(m, W, H);
  const n = [...Array(c.n).keys()].map(i => i + 1).filter(l => c.areas[l] > 1.5 * r * r).length;
  if (n !== 1) fail(tag, p.name, `${n} pieces`);
  const e = M.erode(m, W, H, 0.95 * r), ce = M.components(e, W, H);
  const big = [...Array(ce.n).keys()].map(i => i + 1).filter(l => ce.areas[l] > 3 * r * r).sort((a, c2) => ce.areas[c2] - ce.areas[a]);
  if (big.length !== 1) fail(tag, p.name, `thin bridge: ${big.length} bodies after a 1 mm erosion, loose at`, big.slice(1, 6).map(l => { const q = ce.bbox[l]; return `(${((q.x0 + q.x1) / 2 / r + b.x0 - pad).toFixed(0)},${((q.y0 + q.y1) / 2 / r + b.y0 - pad).toFixed(0)})`; }).join(' '));
  if (p.hang) { const [hx, hy] = p.hang, i = Math.round((hy - b.y0 + pad) * r) * W + Math.round((hx - b.x0 + pad) * r); const ring = [[2.6, 0], [-2.6, 0], [0, 2.6], [0, -2.6]].some(([dx, dy]) => m[Math.round((hy + dy - b.y0 + pad) * r) * W + Math.round((hx + dx - b.x0 + pad) * r)]); if (m[i] || !ring) fail(tag, p.name, 'hanging hole not open in wood'); }
}
// rectangular 4-corner holes are slots: their short side is t (cut t + kerf)
function slotWidths(p) {
  const rs = p.cut.slice(1).flatMap(d => flatten(parsePath(d), 0.05)).filter(q => q.length === 4);
  return rs.map(q => { const a = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), c = Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1]); return [Math.min(a, c), Math.max(a, c)]; });
}

const t = 3, kerf = 0.1, timing = [];
const runs = [];
for (const kind of Object.keys(XMAS2_KINDS)) for (const pattern of Object.keys(XMAS2_PATTERNS[kind])) runs.push({ kind, pattern });
runs.push({ kind: 'cabin', size: 70 }, { kind: 'cabin', size: 240, name: 'The Andraws' }, { kind: 'lantern', size: 100 }, { kind: 'treestand', size: 120, name: 'Emma' },
  { kind: 'heartbox', size: 80, name: 'Maria' }, { kind: 'heartbox', name: '', words: '' }, { kind: 'nameflake', name: 'Saleem' }, { kind: 'nameflake', name: 'Jo', size: 60 },
  { kind: 'layerflake', name: 'Justin\nMillie' }, { kind: 'familytree', name: 'Saleem\nMaria\nGeorge\nSara\nDavid\nLina\nMark', words: 'The Andraws 2026' },
  { kind: 'familytree', name: 'Anna', size: 70 }, { kind: 'reindeer', name: 'Kaylee' }, { kind: 'reindeer', name: '', size: 60 }, { kind: 'wreath', name: 'Noah' }, { kind: 'wreath', size: 60 },
  { kind: 'nameflake', name: 'جورج', font: 'amiri' }, { kind: 'treestand', name: 'ܡܪܝܡ', font: 'syrE' });

for (const opts of runs) {
  const tag = `${opts.kind}/${opts.pattern || '-'}/${opts.size || 'def'}${opts.name ? '/' + opts.name.split('\n')[0] : ''}`;
  const t0 = Date.now();
  let raw;
  try { raw = await xmas2Parts({ words: 'Merry Christmas', name: opts.kind === 'familytree' ? '' : 'Emma', t, kerf, ...opts }, ctx); } catch (e) { fail(tag, e.stack); continue; }
  const ms = Date.now() - t0;
  if (!raw.parts.length) { fail(tag, 'no parts'); continue; }
  if (!raw.parts[0].main) fail(tag, 'first part not main');
  if (raw.parts.filter(p => p.main).length !== 1) fail(tag, 'more than one main part');
  if (!raw.sizeText || !raw.steps?.length) fail(tag, 'no size text or steps');
  const names = new Set(raw.parts.map(p => p.name)); if (names.size !== raw.parts.length) fail(tag, 'duplicate part names');
  const res = finishProject({ kind: 'project', ...raw }, { bed: { w: 400, h: 400 } });
  if (res.warnings.length) fail(tag, 'warnings: ' + res.warnings.join(' | '));
  for (const p of res.pieces) {
    checkPiece(p, tag);
    if (Math.max(p.w, p.h) > 390) fail(tag, p.name, `too big ${p.w} x ${p.h}`);
  }
  // slots
  for (const p of raw.parts) {
    const want = /^roof-/.test(p.name) ? 4 : opts.kind === 'lantern' && /^(top|bottom)$/.test(p.name) ? 12 : /^base-/.test(p.name) ? 1 : 0;
    if (!want) continue;
    const sw = slotWidths(p);
    if (sw.length !== want) fail(tag, p.name, `${sw.length} slots, wants ${want}`);
    for (const [w] of sw) if (Math.abs(w - t) > 0.03) fail(tag, p.name, `slot drawn ${w.toFixed(3)} mm, wants ${t} (cuts to ${t + kerf})`);
  }
  // structure counts
  const count = pre => raw.parts.filter(p => p.name.startsWith(pre)).length;
  if (opts.kind === 'cabin' && (count('roof-') !== 2 || count('side-') !== 2 || !names.has('front') || !names.has('floor') || !names.has('sign'))) fail(tag, 'cabin parts missing');
  if (opts.kind === 'lantern' && (count('frame-') !== 6 || count('panel-') !== 6 || !names.has('tealight-ring'))) fail(tag, 'lantern parts missing');
  if (opts.kind === 'lantern') for (const p of raw.parts.filter(q => q.name.startsWith('panel-'))) if (p.cut.length < 2) fail(tag, p.name, 'no pattern cut');
  if (opts.kind === 'heartbox') { if (!names.has('lid') || !names.has('wall-1') || raw.parts[0].name !== 'lid') fail(tag, 'heart box parts'); if (raw.parts[0].cut.length < 2) fail(tag, 'lid has no pattern'); }
  if (opts.kind === 'treestand' && (!names.has('gift') || count('base-') !== 2)) fail(tag, 'tree stand parts');
  if (['nameflake', 'familytree', 'reindeer', 'wreath'].includes(opts.kind) && !raw.parts[0].hang) fail(tag, 'no hanging point');
  if (opts.name && ['reindeer', 'wreath', 'familytree', 'layerflake', 'heartbox'].includes(opts.kind) && !res.pieces.some(p => p.eng)) fail(tag, 'name not engraved');
  timing.push(ms);
  console.log(`  ${tag}: ${raw.parts.length} parts on ${res.sheets.length} sheet(s), ${ms} ms · ${raw.sizeText.replace(/<\/?b>/g, '')}`);
  // previews: the pieces as wood with engraving, and the first sheet
  const file = tag.replace(/[^\w-]+/g, '_');
  let x = 0, row = 0, y = 0, xm = 0; const g = []; const maxW = 900;
  for (const p of res.pieces) {
    if (x && x + p.w > maxW) { x = 0; y += row + 8; row = 0; }
    xm = Math.max(xm, x + p.w);
    g.push(`<g transform="translate(${x} ${y})"><path d="${p.cut.join('')}" fill="#d9b48a" fill-rule="evenodd" stroke="#7a4a1a" stroke-width="0.3"/><path d="${p.eng || ''}" fill="#3a2410"/></g>`);
    x += p.w + 8; row = Math.max(row, p.h);
  }
  png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${xm + 8} ${y + row + 8}">${g.join('')}</svg>`, `${file}.png`, 1400);
  if (!opts.size && !opts.name && opts.pattern === XMAS2_DEFAULTS[opts.kind].pattern) fs.writeFileSync(out + `${file}-sheet1.svg`, res.sheets[0].svg);
}

// motifs: drawings in the 100 box, group christmas3
for (const [k, m] of Object.entries(XMAS2_MOTIFS)) {
  const b = bboxOf(m.d);
  if (!m.d.length || !b || b.x0 < -1 || b.y0 < -1 || b.x1 > 101 || b.y1 > 121) fail(`motif ${k} not in the 100 box`, JSON.stringify(b));
  if (m.group !== 'christmas3' || !m.label) fail(`motif ${k} group/label`);
}
if (Resvg) {
  const ks = Object.keys(XMAS2_MOTIFS);
  png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ks.length * 110} 130">${ks.map((k, i) => `<path transform="translate(${i * 110 + 5} 5)" d="${XMAS2_MOTIFS[k].d.join('')}" fill="#222"/>`).join('')}</svg>`, 'motifs.png', 1600);
}
console.log(bad ? `xmas2: ${bad} problem(s)` : `xmas2: all ${runs.length} builds ok (slowest ${Math.max(...timing)} ms)`);
process.exit(bad ? 1 : 0);
