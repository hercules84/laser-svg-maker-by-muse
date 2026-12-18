// Builds every Christmas tree style with every stand, and every figure; checks each part is one piece,
// fits the bed, has no wood link thinner than 2 mm, and renders previews into /tmp/xtrees-preview/.
import fs from 'fs';
import { initText } from '../public/core/text.js';
import { tree2Parts, figureParts, TREE2_STYLES, TREE2_STANDS, TREE2_DEFAULTS, FIGURES, XTREE_MOTIFS } from '../public/core/xtrees.js';
import { finishProject } from '../public/core/projects.js';
import { rasterizePaths, parsePath } from '../public/core/geom.js';
import { fieldToMask, components, open } from '../public/core/mask.js';
import { bboxOf } from '../public/core/text.js';
import { renderPNG } from './render.mjs';

const here = new URL('.', import.meta.url).pathname;
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
const ctx = { text: async (s, k) => { const r = T.shape(await T.font(k || 'lobster'), s, 50); return { d: r.d, bbox: r.bbox }; } };
const out = process.env.OUT || '/tmp/xtrees-preview/'; fs.mkdirSync(out, { recursive: true });
const only = process.argv[2] || '';
let bad = 0;

function checkPart(tag, p) {
  const msgs = [];
  const d = p.cut.join('');
  const b = bboxOf([d]);
  if (!b) { msgs.push('empty'); return msgs; }
  if (b.w > 390 || b.h > 390) msgs.push(`too big ${b.w.toFixed(0)}x${b.h.toFixed(0)}`);
  const res = Math.min(8, Math.sqrt(3e6 / ((b.w + 4) * (b.h + 4))));
  const W = Math.ceil((b.w + 4) * res), H = Math.ceil((b.h + 4) * res);
  const m = fieldToMask(rasterizePaths([d], W, H, res, b.x0 - 2, b.y0 - 2, 2), 0.5);
  const n = components(m, W, H).n;
  if (n !== 1) msgs.push(`${n} pieces`);
  const n2 = components(open(m, W, H, 0.95 * res), W, H);
  const big = n2.areas.filter((a, i) => i && a > 4 * res * res).length;
  if (big > 1) {
    const at = n2.areas.map((a, i) => [a, i]).filter(([a, i]) => i && a > 4 * res * res).sort((x, y) => y[0] - x[0]).slice(1).map(([a, i]) => { const q = n2.bbox[i]; return `(${(q.x0 / res + b.x0 - 2).toFixed(0)},${(q.y0 / res + b.y0 - 2).toFixed(0)})`; });
    msgs.push(`thin link (<2 mm) splits it into ${big} at ${at.join(' ')}`);
  }
  if ((d.match(/M/g) || []).length > 2000) msgs.push('very many paths');
  return msgs;
}
function render(name, res) {
  res.sheets.forEach((s, i) => renderPNG(s.preview, `${out}${name}${res.sheets.length > 1 ? '_' + (i + 1) : ''}.png`, 2.5));
}
function report(tag, raw, ms) {
  const msgs = raw.parts.flatMap(p => checkPart(tag, p).map(m => `${p.name}: ${m}`));
  if (msgs.length) { bad++; console.log('FAIL', tag, msgs.join('; ')); }
  else console.log('ok  ', tag.padEnd(26), raw.sizeText, `| parts: ${raw.parts.map(p => `${p.name} ${Math.round(p.w)}x${Math.round(p.h)}`).join(', ')} | ${ms} ms`);
}

for (const style of Object.keys(TREE2_STYLES)) for (const stand of Object.keys(TREE2_STANDS)) {
  const tag = `tree-${style}-${stand}`; if (only && !tag.includes(only)) continue;
  const t0 = Date.now();
  const df = TREE2_DEFAULTS[style] || {};
  const raw = await tree2Parts({ style, stand, font: df.font, words: df.words, H: df.H }, ctx);
  const ms = Date.now() - t0;
  report(tag, raw, ms);
  if (stand !== 'none' && !raw.view) { bad++; console.log('FAIL no finished-look view', tag); }
  const res = finishProject(raw, { bed: { w: 400, h: 400 } });
  if (!res.sheets.length) { bad++; console.log('FAIL no sheet', tag); }
  render(tag, res);
}
// a short tree, a tall one and odd words
for (const [tag, o] of [['tree-words-small', { style: 'words', H: 120, words: 'Noel\nHope\nMerry Christmas' }], ['tree-swirlyear-tall', { style: 'swirlyear', H: 360, year: '2026', stand: 'feet' }], ['tree-scenes-small', { style: 'scenes', H: 150, stand: 'none' }],
  ['tree-wordsblock-arabic', { style: 'wordsblock', H: 220, words: 'سليم و ماريا\nMerry\nChristmas', font: 'alfa', stand: 'plate' }],
  ['tree-wordsblock-tall', { style: 'wordsblock', H: 380, font: 'alfa', stand: 'plate2' }],
  ['tree-ribbonwords-3', { style: 'ribbonwords', H: 300, words: 'Joy\nPeace\nLove', font: 'bungee', stand: 'round' }],
  ['tree-yearblock-tall', { style: 'yearblock', H: 300, year: '2026', stand: 'plate' }],
  ['tree-nativitytri-small', { style: 'nativitytri', H: 120, stand: 'plate' }],
  ['tree-deerforest-tall', { style: 'deerforest', H: 380, stand: 'cross' }]]) {
  if (only && !tag.includes(only)) continue;
  const t0 = Date.now(); const raw = await tree2Parts(o, ctx); report(tag, raw, Date.now() - t0);
  render(tag, finishProject(raw, { bed: { w: 400, h: 400 } }));
}
for (const kind of Object.keys(FIGURES)) for (const name of ['', 'Saleem']) {
  const tag = `fig-${kind}${name ? '-name' : ''}`; if (only && !tag.includes(only)) continue;
  const t0 = Date.now();
  const raw = await figureParts({ kind, name }, ctx);
  report(tag, raw, Date.now() - t0);
  const res = finishProject(raw, { bed: { w: 400, h: 400 } });
  render(tag, res);
  if (name && !raw.parts.some(p => p.eng?.length)) { bad++; console.log('FAIL name not engraved', tag); }
}
if (!only || only === 'motifs') {
  const pv = { Wmm: 4 * 110, Hmm: Math.ceil(Object.keys(XTREE_MOTIFS).length / 4) * 110, piece: '', cut: '' };
  Object.values(XTREE_MOTIFS).forEach((m, i) => {
    const d = m.d.join('');
    if (!d) { bad++; console.log('FAIL empty motif', i); }
    const x = (i % 4) * 110 + 5, y = Math.floor(i / 4) * 110 + 5;
    const moved = parsePath(d).map(c => c.map((v, j) => j === 0 ? v : (j % 2 ? v + x : v + y)));
    const s = moved.map(c => c[0] + c.slice(1).map(v => +v.toFixed(2)).join(' ')).join('');
    pv.piece += s; pv.cut += s;
  });
  renderPNG(pv, out + 'motifs.png', 2);
  console.log('motifs:', Object.keys(XTREE_MOTIFS).join(', '));
}
console.log(bad ? `xtrees: ${bad} problems` : 'xtrees: all good');
process.exit(bad ? 1 : 0);
