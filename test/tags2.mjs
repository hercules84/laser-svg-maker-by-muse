// Place cards, favor tags, drink markers, bookmarks, badges, sleeves, desk plates, staff badges and door signs:
// every kind builds for a list of names (Arabic too), every piece is one piece, holes and slots are sane,
// everything packs on a 400 mm bed; previews go to /tmp/tags2-preview/ to look at.
import fs from 'fs';
import { initText, bboxOf } from '../public/core/text.js';
import { tags2Parts, TAGS2_KINDS, TAGS2_FRAMES, TAGS2_HOW, TAGS2_PATTERNS, TAGS2_ANIMALS, TAGS2_MOTIFS, pickFont } from '../public/core/tags2.js';
import { finishProject } from '../public/core/projects.js';
import { parsePath, flatten } from '../public/core/geom.js';

const here = new URL('.', import.meta.url).pathname;
const out = '/tmp/tags2-preview/';
fs.mkdirSync(out, { recursive: true });
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
const used = new Set();
const ctx = { text: async (txt, key) => { used.add(key); const F = await T.font(key); const r = T.shape(F, txt, 50); return { d: r.d, bbox: r.bbox }; } };
let Resvg = null;
try { ({ Resvg } = await import('/tmp/nm/node_modules/@resvg/resvg-js/index.js')); } catch { console.log('(no resvg: previews skipped)'); }
const png = (svg, file, w = 900) => { if (Resvg) fs.writeFileSync(out + file, new Resvg(svg, { fitTo: { mode: 'width', value: w }, background: 'white' }).render().asPng()); };

let bad = 0, n = 0;
const fail = m => { console.log('FAIL', m); bad++; };
const rings = d => flatten(parsePath(d), 0.1).filter(r => r.length > 2);
const inside = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
function islands(ds) { const rs = ds.flatMap(rings); return rs.filter((r, i) => rs.filter((o, j) => j !== i && inside(r[0], o)).length % 2 === 0).length; }
const ringBox = r => bboxOf([`M${r.map(p => p.join(' ')).join('L')}Z`]);
// smallest gap between two holes, and between a hole and the outline (sampled)
function minGap(outer, holes) {
  let g = Infinity;
  const dist = (a, b) => { let m = Infinity; for (const p of a) for (const q of b) m = Math.min(m, Math.hypot(p[0] - q[0], p[1] - q[1])); return m; };
  for (let i = 0; i < holes.length; i++) { g = Math.min(g, dist(holes[i], outer)); for (let j = i + 1; j < holes.length; j++) { const A = ringBox(holes[i]), B = ringBox(holes[j]); if (A.x1 + 3 < B.x0 || B.x1 + 3 < A.x0 || A.y1 + 3 < B.y0 || B.y1 + 3 < A.y0) continue; g = Math.min(g, dist(holes[i], holes[j])); } }
  return g;
}

const NAMES = 'Saleem\nMaria\nسليم\nYousif';
const cases = [];
for (const frame of Object.keys(TAGS2_FRAMES)) for (const how of Object.keys(TAGS2_HOW)) cases.push({ kind: 'place', frame, how });
cases.push({ kind: 'luggage', names: 'Saleem & Maria\nسليم و ماريا', line: '14.12.2026' });
cases.push({ kind: 'drink', shape: 'circle' }, { kind: 'drink', shape: 'heart' });
for (const pattern of Object.keys(TAGS2_PATTERNS)) cases.push({ kind: 'bookmark', pattern });
cases.push({ kind: 'badge', line: 'Class of 2027' }, { kind: 'sleeve', names: 'Maria', line: 'Happy birthday' }, { kind: 'sleeve', names: 'سليم', line: 'عيد ميلاد سعيد' });
cases.push({ kind: 'plate', names: 'Dr. Saleem Andraws\nد. سليم', line: 'Dentist' }, { kind: 'staff', names: 'Maria\nسليم', line: 'Dental nurse' });
for (const animal of Object.keys(TAGS2_ANIMALS)) cases.push({ kind: 'door', names: 'Yousif\nيوسف', animal });

const t = 3, kerf = 0.1;
for (const c of cases) {
  const tag = Object.values(c).filter(v => typeof v === 'string' && !v.includes('\n')).join('/');
  const raw = await tags2Parts({ names: NAMES, t, kerf, ...c }, ctx); n++;
  if (!raw.parts.length || !raw.parts[0].main) fail(`${tag} main piece is not first`);
  if (!raw.steps?.length) fail(`${tag} no steps`);
  const res = finishProject({ kind: 'project', ...raw }, { bed: { w: 400, h: 400 } });
  for (const w of res.warnings) if (/does not fit|too big/i.test(w)) fail(`${tag} ${w}`);
  for (const p of res.pieces) {
    for (const d of p.cut) if (!/^M/.test(d) || /NaN|Infinity/.test(d)) fail(`${tag} ${p.name} bad path`);
    if (/NaN|Infinity/.test(p.eng)) fail(`${tag} ${p.name} bad engraving`);
    const k = islands(p.cut); if (k !== 1) fail(`${tag} ${p.name} falls into ${k} pieces`);
    const rs = p.cut.flatMap(rings), outer = rs.reduce((a, b) => (ringBox(b).w * ringBox(b).h > ringBox(a).w * ringBox(a).h ? b : a));
    const holes = rs.filter(r => r !== outer);
    if (holes.length) { const g = minGap(outer, holes); if (g < 1.95) fail(`${tag} ${p.name} has only ${g.toFixed(2)} mm of wood between holes`); }
  }
  const named = raw.parts.filter(p => /place|favor|marker|bookmark|badge|sleeve|plate-front|staff|door/.test(p.name));
  for (const p of named) if (!p.eng?.length) fail(`${tag} ${p.name} has nothing engraved`);
  if (c.kind === 'place' && c.how === 'base') {
    const base = raw.parts.find(p => p.name.startsWith('base'));
    const sl = rings(base.cut[1])[0], b = ringBox(sl);
    if (Math.abs(Math.min(b.w, b.h) - t) > 0.02) fail(`${tag} base slot is ${Math.min(b.w, b.h)} wide`);
    const card = raw.parts[0], tab = Math.max(b.w, b.h) - 0.4;
    if (tab < 10) fail(`${tag} tab too narrow`);
    void card;
  }
  if (c.kind === 'plate') {
    const caps = raw.parts.filter(p => p.name.startsWith('end'));
    if (caps.length !== 2 * raw.parts.filter(p => p.main || p.name.startsWith('plate-front')).length) fail('plate wants two ends per name');
    for (const cp of caps) { const sl = cp.cut.slice(1).flatMap(rings); if (sl.length !== 3) fail(`plate end has ${sl.length} slots`); }
  }
  if (c.kind === 'luggage' || c.kind === 'bookmark') for (const p of res.pieces) if (!p.hang) fail(`${tag} no string hole`);
  if (c.kind === 'sleeve' && raw.parts[0].cut.filter(d => !/Z/i.test(d)).length < 20) fail('sleeve has too few bendy lines');
  // preview: the first sheet as wood with engraving
  const s = res.sheets[0].preview;
  png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s.Wmm} ${s.Hmm}"><path d="${s.cut}" fill="#d9b48a" fill-rule="evenodd" stroke="#7a4a1a" stroke-width="0.3"/><path d="${s.eng}" fill="#3a2410"/></svg>`, `${tag.replace(/\//g, '-')}.png`);
  if (res.sheets.length > 1) console.log(`  (${tag}: ${res.sheets.length} sheets)`);
}
// fonts follow the language
if (pickFont('سليم', 'lobster') !== 'naskh') fail('Arabic name not in an Arabic font');
if (pickFont('ܫܠܡܐ', 'lobster') !== 'syriac') fail('Sureth name not in a Syriac font');
if (pickFont('Gülşen', 'lobster') !== 'poppins') fail('Turkish name in a font without ğ ş');
if (!used.has('naskh')) fail('Arabic names never used an Arabic font');
for (const k in TAGS2_MOTIFS) { const d = TAGS2_MOTIFS[k].d; if (!d.length || d.some(x => /NaN/.test(x))) fail(`motif ${k} broken`); }
// a big batch packs onto a few sheets
const many = await tags2Parts({ kind: 'drink', names: Array.from({ length: 40 }, (_, i) => `Guest ${i + 1}`).join('\n') }, ctx);
const rm = finishProject({ kind: 'project', ...many }, { bed: { w: 400, h: 400 } });
if (rm.pieces.length !== 40 || rm.sheets.length !== 1) fail(`40 drink markers: ${rm.pieces.length} pieces on ${rm.sheets.length} sheets`);
console.log(bad ? `${bad} problems` : `tags2 ok (${n} builds, previews in ${out})`);
process.exit(bad ? 1 : 0);
