// Builds every faith cross style with every way of fixing it (hang, stand, wall, plain), plus a few with
// names and other words; checks each part is one piece, fits the 400 x 400 bed and has no wood link
// thinner than 2 mm, and renders previews into /tmp/crosses-preview/.
import fs from 'fs';
import { initText, bboxOf } from '../public/core/text.js';
import { crossParts, CROSS_STYLES, CROSS_HOW, CROSS_MOTIFS } from '../public/core/crosses.js';
import { finishProject } from '../public/core/projects.js';
import { rasterizePaths, moveD } from '../public/core/geom.js';
import { fieldToMask, components, open } from '../public/core/mask.js';
import { renderPNG } from './render.mjs';

const here = new URL('.', import.meta.url).pathname;
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
const ctx = { text: async (s, k) => { const r = T.shape(await T.font(k || 'cinzel'), s, 50); return { d: r.d, bbox: r.bbox }; } };
const out = process.env.OUT || '/tmp/crosses-preview/'; fs.mkdirSync(out, { recursive: true });
const only = process.argv[2] || '';
let bad = 0, n = 0;

function checkPart(p) {
  const msgs = [];
  const d = p.cut.join('');
  const b = bboxOf([d]);
  if (!b) return ['empty'];
  if (b.w > 390 || b.h > 390) msgs.push(`too big ${b.w.toFixed(0)}x${b.h.toFixed(0)}`);
  const res = Math.min(8, Math.sqrt(3e6 / ((b.w + 4) * (b.h + 4))));
  const W = Math.ceil((b.w + 4) * res), H = Math.ceil((b.h + 4) * res);
  const m = fieldToMask(rasterizePaths([d], W, H, res, b.x0 - 2, b.y0 - 2, 2), 0.5);
  const c = components(m, W, H).n;
  if (c !== 1) msgs.push(`${c} pieces`);
  // opening by a 1.9 mm disc must not split the wood into two or more big parts
  const n2 = components(open(m, W, H, 0.95 * res), W, H);
  const big = n2.areas.filter((a, i) => i && a > 4 * res * res).length;
  if (big > 1) {
    const at = n2.areas.map((a, i) => [a, i]).filter(([a, i]) => i && a > 4 * res * res).sort((x, y) => y[0] - x[0]).slice(1, 6).map(([, i]) => { const q = n2.bbox[i]; return `(${(q.x0 / res + b.x0 - 2).toFixed(0)},${(q.y0 / res + b.y0 - 2).toFixed(0)})`; });
    msgs.push(`thin link (<2 mm) splits it into ${big} at ${at.join(' ')}`);
  }
  return msgs;
}
async function run(tag, o) {
  if (only && !tag.includes(only)) return;
  n++;
  const t0 = Date.now();
  let raw;
  try { raw = await crossParts(o, ctx); } catch (e) { bad++; console.log('FAIL', tag, e.stack); return; }
  const ms = Date.now() - t0;
  const msgs = raw.parts.flatMap(p => checkPart(p).map(m => `${p.name}: ${m}`));
  if (!raw.parts[0]?.main) msgs.push('first part is not main');
  if (o.name && !raw.parts.some(p => p.eng?.length)) msgs.push('name not engraved');
  const res = finishProject(raw, { bed: { w: 400, h: 400 } });
  if (!res.sheets.length) msgs.push('no sheet');
  if (res.sheets.length > 1 && (o.H || 150) <= 300) msgs.push(`${res.sheets.length} sheets`);
  if (msgs.length) { bad++; console.log('FAIL', tag, msgs.join('; ')); }
  else console.log('ok  ', tag.padEnd(28), raw.sizeText.padEnd(22), `| ${raw.parts.map(p => `${p.name} ${Math.round(p.w)}x${Math.round(p.h)}`).join(', ')} | ${ms} ms`);
  res.sheets.forEach((s, i) => renderPNG(s.preview, `${out}${tag}${res.sheets.length > 1 ? "_" + (i + 1) : ""}.png`, +(process.env.SCALE || 2.5)));
}

for (const style of Object.keys(CROSS_STYLES)) for (const how of Object.keys(CROSS_HOW)) await run(`${style}-${how}`, { style, how });
// names, other words, other scripts and sizes
await run('communion-name-hang', { style: 'communion', how: 'hang', H: 220, name: 'Maria\nFirst Communion 2027' });
await run('communion-name-stand', { style: 'communion', how: 'stand', H: 220, name: 'Maria · 2027' });
await run('budded-name-wall', { style: 'budded', how: 'wall', name: 'Baptism 2027' });
await run('word-jesus-saves', { style: 'word', word1: 'JESUS', word2: 'SAVES', H: 200 });
await run('word-arabic', { style: 'word', word1: 'إيمان', word2: 'رجاء', H: 200 });
await run('word-sureth', { style: 'word', word1: 'ܗܝܡܢܘܬܐ', word2: 'ܣܒܪܐ', H: 200, how: 'stand' });
await run('jesus-name', { style: 'jesus', how: 'hang', H: 180, name: 'Elias' });
await run('celtic-small', { style: 'celtic', H: 90 });
await run('ornate-big', { style: 'ornate', H: 300 });
await run('xmas-tall-stand', { style: 'xmas', how: 'stand', H: 320, name: 'Merry Christmas 2026' });
await run('standing-name', { style: 'standing', H: 200, name: 'God bless our home' });
await run('celticdove-name-stand', { style: 'celticdove', how: 'stand', H: 200, name: 'Maria 2027' });
await run('celticdove-name-hang', { style: 'celticdove', how: 'hang', H: 160, name: 'Elias' });
await run('celticdove-big-wall', { style: 'celticdove', how: 'wall', H: 330 });
await run('nativity-name-stand', { style: 'nativity', how: 'stand', H: 300, name: 'Christmas 2026' });
await run('nativity-name-hang', { style: 'nativity', how: 'hang', H: 380, name: 'The Haddad family' });
await run('nativity-small', { style: 'nativity', how: 'plain', H: 150 });

// motifs: each must trace to something
if (!only || only === 'motifs') {
  const sheet = [];
  for (const [k, m] of Object.entries(CROSS_MOTIFS)) {
    const d = m.d; n++;
    if (!d?.length || !d[0] || m.group !== 'faith2') { bad++; console.log('FAIL motif', k); continue; }
    sheet.push([k, d[0]]);
  }
  const cols = 6, cell = 110, rows = Math.ceil(sheet.length / cols);
  const piece = sheet.map(([, d], i) => { const x = (i % cols) * cell + 5, y = Math.floor(i / cols) * cell + 5; return moveD([d], x, y)[0]; }).join('');
  renderPNG({ Wmm: cols * cell, Hmm: rows * cell, piece, cut: piece, eng: '', score: '' }, out + 'motifs.png', 1.5);
  console.log('motifs:', sheet.map(([k]) => k).join(', '));
}
console.log(bad ? `${bad} of ${n} FAILED` : `all ${n} ok`);
process.exit(bad ? 1 : 0);
