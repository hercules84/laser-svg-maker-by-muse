// Logos, split / ornate / heart monograms: every kind, shape, symbol and style builds, cut-out pieces come out as
// one piece, and everything fits the bed; previews go to /tmp/logos-preview/ to look at.
import fs from 'fs';
import { initText, bboxOf } from '../public/core/text.js';
import { logosParts, LOGO_SHAPES, LOGO_SYMBOLS, LOGO_MOTIFS, BADGE_SHAPES, BADGE_HOW, BADGE_BALLS, BADGE_STRIPES } from '../public/core/logos.js';
import { finishProject } from '../public/core/projects.js';
import { parsePath, flatten } from '../public/core/geom.js';

const here = new URL('.', import.meta.url).pathname;
const out = '/tmp/logos-preview/';
fs.mkdirSync(out, { recursive: true });
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
const ctx = { text: async (txt, key) => { const F = await T.font(key); const r = T.shape(F, txt, 50); return { d: r.d, bbox: r.bbox }; } };
let Resvg = null;
try { ({ Resvg } = await import(process.env.RESVG || '/tmp/nm/node_modules/@resvg/resvg-js/index.js')); } catch { console.log('(no resvg: previews skipped)'); }
const png = (svg, file) => { if (Resvg) fs.writeFileSync(out + file, new Resvg(svg, { fitTo: { mode: 'width', value: 700 }, background: 'white' }).render().asPng()); };
let bad = 0, n = 0;
const fail = m => { console.log('FAIL', m); bad++; };
const rings = d => flatten(parsePath(d), 0.1).filter(r => r.length > 2);
const inside = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
const pieces = ds => { const rs = ds.flatMap(rings); return rs.filter((r, i) => rs.filter((o, j) => j !== i && inside(r[0], o)).length % 2 === 0).length; };

const cases = [];
for (const shape of Object.keys(LOGO_SHAPES)) for (const how of ['engrave', 'cutout'])
  cases.push({ kind: 'logo', shape, how, symbol: 'tooth', text: 'SA', line: 'DR. SALEEM ANDRAWS', line2: 'DENTAL CLINIC', hole: shape === 'circle' });
for (const symbol of Object.keys(LOGO_SYMBOLS)) cases.push({ kind: 'logo', shape: 'square', how: 'cutout', symbol, text: 'Studio', line: 'Duhok' });
cases.push({ kind: 'logo', shape: 'ring', how: 'engrave', symbol: 'cross', text: 'A', line: 'سليم', line2: 'ALQOSH' });
cases.push({ kind: 'logo', shape: 'shield', how: 'cutout', symbol: 'crown', text: 'سليم', line: 'Dental clinic', font: 'naskh' });
for (const how of ['engrave', 'cutout']) for (const letter of ['S', 'A', 'M', 'W']) cases.push({ kind: 'split', how, letter, text: 'Saleem' });
cases.push({ kind: 'split', how: 'cutout', letter: 'K', text: 'سليم' });
for (const how of ['engrave', 'cutout']) for (const letter of ['S', 'R']) cases.push({ kind: 'ornate', how, letter, hole: letter === 'R' });
for (const how of ['engrave', 'cutout']) for (const letter of ['A', 'M', 'س']) cases.push({ kind: 'heart', how, letter, line: letter === 'M' ? '2026' : '', font: letter === 'س' ? 'naskh' : 'alfa' });

for (const c of cases) {
  const tag = [c.kind, c.shape, c.how, c.symbol, c.letter].filter(Boolean).join('-');
  const raw = await logosParts({ t: 3, kerf: 0.1, ...c }, ctx); n++;
  if (raw.message) { fail(tag + ' ' + raw.message); continue; }
  if (raw.parts.length !== 1 || !raw.parts[0].main) fail(tag + ' should be one main piece');
  if (!raw.steps?.length) fail(tag + ' no steps');
  const res = finishProject({ kind: 'project', ...raw }, { bed: { w: 400, h: 400 } });
  const p = res.pieces[0];
  if (res.sheets.length !== 1) fail(tag + ' more than one sheet');
  const np = pieces(p.cut);
  if (np !== 1) fail(`${tag} comes out in ${np} pieces`);
  if (c.how === 'engrave' && !p.eng) fail(tag + ' nothing engraved');
  if ((c.hole || c.kind === 'heart') && !p.hang) fail(tag + ' no hanging point');
  if (p.w > 390 || p.h > 390) fail(tag + ' too big ' + p.w + 'x' + p.h);
  png(res.sheets[0].svg, tag + '.png');
  console.log('ok', tag, raw.sizeText.replace(/<\/?b>/g, ''), np === 1 ? '' : np + ' pieces');
}
// sports club badges: every shape, way of making, stripes and ball; layered gives a back and a front, the stand adds a foot
for (const shape of Object.keys(BADGE_SHAPES)) for (const badgeHow of Object.keys(BADGE_HOW)) {
  const ball = Object.keys(BADGE_BALLS)[(n) % 4], stripes = Object.keys(BADGE_STRIPES)[n % 3], stand = badgeHow !== 'cutout' || shape === 'shield';
  for (const line of ['MOUNTAIN LIONS FC', 'نادي القوش']) {
    const c = { kind: 'badge', badgeShape: shape, badgeHow, ball, stripes, stars: n % 6, stand, text: 'MLF', line, line2: '1995', size: 120, font2: line.startsWith('M') ? 'poppins' : 'naskh' };
    const tag = ['badge', shape, badgeHow, ball, stripes, line.startsWith('M') ? 'en' : 'ar'].join('-');
    const raw = await logosParts({ t: 3, kerf: 0.1, ...c }, ctx); n++;
    if (raw.message) { fail(tag + ' ' + raw.message); continue; }
    const want = (badgeHow === 'layered' ? 2 : 1) + (stand ? 1 : 0);
    if (raw.parts.length !== want) fail(`${tag} has ${raw.parts.length} parts, not ${want}`);
    if (!raw.parts[0].main) fail(tag + ' first part is not the main one');
    if (stand && !raw.parts.some(p => p.name === 'foot' && p.slots)) fail(tag + ' no stand foot');
    const res = finishProject({ kind: 'project', ...raw }, { bed: { w: 400, h: 400 } });
    if (res.sheets.length !== 1) fail(tag + ' more than one sheet');
    for (const p of res.pieces) {
      if (p.name === 'foot') continue;
      const np = pieces(p.cut); if (np !== 1) fail(`${tag} ${p.name} comes out in ${np} pieces`);
      if (p.w > 390 || p.h > 390) fail(tag + ' too big');
    }
    if (badgeHow === 'engrave' && !res.pieces[0].eng) fail(tag + ' nothing engraved');
    if (!raw.notes.some(x => /real club/.test(x))) fail(tag + ' no note about real clubs');
    png(res.sheets[0].svg, tag + '.png');
    console.log('ok', tag, raw.sizeText.replace(/<\/?b>/g, ''));
  }
}
for (const [k, m] of Object.entries(LOGO_MOTIFS)) { const b = bboxOf(m.d); if (!b || b.w < 40) fail('motif ' + k); }
console.log(bad ? `${bad} problems in ${n} builds` : `logos: all ${n} builds good`);
process.exit(bad ? 1 : 0);
