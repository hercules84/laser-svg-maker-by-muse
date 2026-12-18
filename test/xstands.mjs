// Napkin holders, toppers and cake toppers: every style x use builds, is one piece, slots fit the material,
// and preview pictures go to /tmp/xstands-preview/ (with the new tissue box patterns) to look at.
import fs from 'fs';
import { initText } from '../public/core/text.js';
import { standParts, STAND_STYLES, STAND_USES, XSTAND_MOTIFS } from '../public/core/xstands.js';
import { finishProject } from '../public/core/projects.js';
import { tissueBox2, TISSUE_PATTERNS } from '../public/core/tissue2.js';
import { parsePath, flatten } from '../public/core/geom.js';
import { bboxOf } from '../public/core/text.js';

const here = new URL('.', import.meta.url).pathname;
const out = '/tmp/xstands-preview/';
fs.mkdirSync(out, { recursive: true });
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
const ctx = { text: async (txt, key) => { const F = await T.font(key); const r = T.shape(F, txt, 50); return { d: r.d, bbox: r.bbox }; } };
let Resvg = null;
try { ({ Resvg } = await import('/tmp/nm/node_modules/@resvg/resvg-js/index.js')); } catch { console.log('(no resvg: previews skipped)'); }
const png = (svg, file, w = 700) => { if (Resvg) fs.writeFileSync(out + file, new Resvg(svg, { fitTo: { mode: 'width', value: w }, background: 'white' }).render().asPng()); };

let bad = 0;
const fail = m => { console.log('FAIL', m); bad++; };
const rings = d => flatten(parsePath(d), 0.1).filter(r => r.length > 2);
const inside = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
// solid islands = rings at an even depth; one piece has exactly one
function islands(ds) {
  const rs = ds.flatMap(rings);
  return rs.filter((r, i) => rs.filter((o, j) => j !== i && inside(r[0], o)).length % 2 === 0).length;
}
const slotSizes = d => rings(d).map(r => { const b = bboxOf([`M${r.map(p => p.join(' ')).join('L')}Z`]); return [Math.min(b.w, b.h), Math.max(b.w, b.h)]; });

const words = { doves: 'Saleem & Maria', couple: 'Saleem & Maria 2027', hearts: 'Forever', trees: 'Merry Christmas', names: 'Saleem & Maria', church: 'Alqosh', ramadan: 'Ramadan Kareem' };
const fonts = { ramadan: 'lobster', church: 'cinzel' };
const t = 3, kerf = 0.1;
for (const style of Object.keys(STAND_STYLES)) for (const use of Object.keys(STAND_USES)) {
  const tag = `${style}/${use}`;
  const raw = await standParts({ style, use, words: words[style], font: fonts[style] || 'lobster', t, kerf }, ctx);
  if (!raw.parts.length || !raw.parts[0].main) fail(`${tag} decorated piece is not first`);
  const res = finishProject({ kind: 'project', ...raw }, { bed: { w: 400, h: 400 } });
  for (const p of res.pieces) {
    for (const d of p.cut) if (!/^M/.test(d) || /NaN|Infinity/.test(d)) fail(`${tag} ${p.name} bad path`);
    const n = islands(p.cut);
    if (n !== 1) fail(`${tag} ${p.name} falls into ${n} pieces`);
  }
  const eng = res.pieces[0].eng;
  if (words[style] && !eng) fail(`${tag} words not engraved`);
  const base = raw.parts.find(p => p.name === 'base');
  const want = use === 'napkin' ? 4 : use === 'topper' ? 2 : 0;
  if (want && !base) fail(`${tag} no base`);
  if (!want && base) fail(`${tag} cake topper should have no base`);
  if (base) {
    const slots = base.cut.slice(1).flatMap(slotSizes);
    if (slots.length !== want) fail(`${tag} base has ${slots.length} slots, wants ${want}`);
    for (const [w] of slots) if (Math.abs(w - t) > 0.02) fail(`${tag} slot drawn ${w.toFixed(3)} mm wide, wants ${t} (cuts to ${t + kerf})`);
  }
  if (use === 'napkin' && raw.parts.filter(p => p.name.startsWith('side')).length !== 2) fail(`${tag} wants two sides`);
  if (res.sheets.length > 1) console.log(`  (${tag}: ${res.sheets.length} sheets)`);
  // the pieces as wood with the engraving, side by side
  let x = 0; const g = [];
  for (const p of res.pieces) { g.push(`<g transform="translate(${x} 0)"><path d="${p.cut.join('')}" fill="#d9b48a" fill-rule="evenodd" stroke="#7a4a1a" stroke-width="0.25"/><path d="${p.eng || ''}" fill="#3a2410"/></g>`); x += p.w + 8; }
  const Hh = Math.max(...res.pieces.map(p => p.h));
  png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${x + 4} ${Hh + 8}">${g.join('')}</svg>`, `${style}-${use}.png`, use === 'cake' ? 600 : 1000);
  if (use === 'topper') png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${res.pieces[0].w + 8} ${res.pieces[0].h + 8}">${g[0]}</svg>`, `${style}-piece.png`, 900);
  console.log(`  ${tag}: ${raw.parts.map(p => p.name).join(', ')} · ${raw.sizeText}`);
}

// small sizes and no words still give one piece
for (const style of Object.keys(STAND_STYLES)) {
  const raw = await standParts({ style, use: 'topper', W: 110, H: 80, words: '' }, ctx);
  const res = finishProject({ kind: 'project', ...raw }, { bed: { w: 400, h: 400 } });
  const n = islands(res.pieces[0].cut);
  if (n !== 1) fail(`${style} small falls into ${n} pieces`);
}

// motifs: each a non-empty drawing in the 100 box
for (const [k, m] of Object.entries(XSTAND_MOTIFS)) {
  const b = bboxOf(m.d);
  if (!m.d.length || !b || b.x0 < -0.5 || b.y0 < -0.5 || b.x1 > 100.5 || b.y1 > 100.5) fail(`motif ${k} not in the 100 box`);
  if (m.group !== 'occasions2') fail(`motif ${k} group`);
}
if (Resvg) {
  const cells = Object.entries(XSTAND_MOTIFS).map(([k, m], i) => `<g transform="translate(${(i % 5) * 110} ${Math.floor(i / 5) * 110})"><path d="${m.d.join('')}" fill="#333" fill-rule="nonzero"/></g>`).join('');
  png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-5 -5 555 225" width="1110" height="450">${cells}</svg>`, 'motifs.png', 1100);
  // the new tissue box patterns, as the napkin holder back and the pattern box
  for (const pattern of ['snowflake', 'scroll', 'stars', 'lattice', 'ornament']) {
    if (!TISSUE_PATTERNS[pattern]) { fail(`tissue pattern ${pattern} missing`); continue; }
    const tb = tissueBox2({ style: 'pattern', L: 245, Wd: 125, H: 95, pattern });
    const back = tb.parts.find(p => p.name === 'back') || tb.parts[1];
    png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ${back.w + 4} ${back.h + 4}"><path d="${back.cut.join('')}" fill="#c8a27a" fill-rule="evenodd" stroke="#a00" stroke-width="0.3"/></svg>`, `tissue-${pattern}.png`, 700);
  }
}
console.log(bad ? `xstands: ${bad} problems` : 'xstands: all good');
process.exit(bad ? 1 : 0);
