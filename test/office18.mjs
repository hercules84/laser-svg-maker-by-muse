// Office stands: every design, picture, size, angle, thick wood and Arabic. Each piece is one piece with joins
// about 2 mm or more, holes stay inside, bar tabs fit the side holes, all fit the bed, the finished look draws.
// Preview pictures go to /tmp/office-preview/.
import fs from 'fs';
import { initText, bboxOf } from '../public/core/text.js';
import { officeParts, OF_DESIGNS, OF_WORDS, OF_DECO } from '../public/core/office.js';
import { finishedLook } from '../public/core/finished.js';
import { finishProject } from '../public/core/projects.js';
import { parsePath, flatten } from '../public/core/geom.js';

const here = new URL('.', import.meta.url).pathname;
const out = '/tmp/office-preview/';
fs.mkdirSync(out, { recursive: true });
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
const ctx = { text: async (txt, key) => { const F = await T.font(key); const r = T.shape(F, txt, 50); return { d: r.d, bbox: r.bbox }; } };
let Resvg = null;
try { ({ Resvg } = await import(process.env.RESVG || '/tmp/nm/node_modules/@resvg/resvg-js/index.js')); } catch { console.log('(no resvg: previews skipped)'); }
const png = (svg, file, w = 900) => { if (Resvg) fs.writeFileSync(out + file, new Resvg(svg, { fitTo: { mode: 'width', value: w }, background: 'white' }).render().asPng()); };
let bad = 0;
const fail = m => { console.log('FAIL', m); bad++; };
const rings = d => flatten(parsePath(d), 0.1).filter(r => r.length > 2);
function raster(ds, px) {
  const rs = ds.flatMap(rings), b = bboxOf(ds), W = Math.ceil(b.w * px) + 4, H = Math.ceil(b.h * px) + 4;
  const edges = [];
  for (const r of rs) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; edges.push([(p[0] - b.x0) * px + 2, (p[1] - b.y0) * px + 2, (q[0] - b.x0) * px + 2, (q[1] - b.y0) * px + 2]); }
  const m = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const sy = y + 0.5, xs = [];
    for (const [x0, y0, x1, y1] of edges) if ((y0 <= sy) !== (y1 <= sy)) xs.push(x0 + (sy - y0) * (x1 - x0) / (y1 - y0));
    xs.sort((a, c) => a - c);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.max(0, Math.ceil(xs[k] - 0.5)); x <= Math.min(W - 1, Math.ceil(xs[k + 1] - 0.5) - 1); x++) m[y * W + x] = 1;
  }
  return { m, W, H };
}
function components(m, W, H, minPx = 1) {
  const lab = new Int32Array(W * H).fill(-1), q = new Int32Array(W * H); let n = 0, big = 0;
  for (let i = 0; i < W * H; i++) {
    if (!m[i] || lab[i] >= 0) continue;
    let h = 0, t = 0; q[t++] = i; lab[i] = n;
    while (h < t) { const p = q[h++], x = p % W; for (const k of [p - 1, p + 1, p - W, p + W]) { if (k < 0 || k >= W * H || (k === p - 1 && x === 0) || (k === p + 1 && x === W - 1)) continue; if (m[k] && lab[k] < 0) { lab[k] = n; q[t++] = k; } } }
    n++; if (t >= minPx) big++;
  }
  return minPx > 1 ? big : n;
}
// pieces, and pieces left after shaving rMM off every edge (a join thinner than 2 rMM splits)
function pieces(ds, rMM = 0.95, px = 4) {
  const { m, W, H } = raster(ds, px);
  const n = components(m, W, H, 5);
  const dist = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) dist[i] = m[i] ? 1e9 : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (!dist[i]) continue; let d = dist[i]; if (x) d = Math.min(d, dist[i - 1] + 1); if (y) d = Math.min(d, dist[i - W] + 1); if (x && y) d = Math.min(d, dist[i - W - 1] + 1.414); if (y && x < W - 1) d = Math.min(d, dist[i - W + 1] + 1.414); dist[i] = d; }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; if (!dist[i]) continue; let d = dist[i]; if (x < W - 1) d = Math.min(d, dist[i + 1] + 1); if (y < H - 1) d = Math.min(d, dist[i + W] + 1); if (x < W - 1 && y < H - 1) d = Math.min(d, dist[i + W + 1] + 1.414); if (y < H - 1 && x) d = Math.min(d, dist[i + W - 1] + 1.414); dist[i] = d; }
  const e = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) e[i] = dist[i] > rMM * px ? 1 : 0;
  return { n, thin: components(e, W, H, px * px) };
}
const t = 3, kerf = 0.1;
const view = (res, file) => {
  let x = 0, y = 0, rowH = 0; const g = [], maxW = 820;
  for (const p of res.pieces) {
    if (x > 0 && x + p.w > maxW) { x = 0; y += rowH + 8; rowH = 0; }
    g.push(`<g transform="translate(${x} ${y})"><path d="${p.cut.join('')}" fill="#d9b48a" fill-rule="evenodd" stroke="#7a4a1a" stroke-width="0.3"/><path d="${p.eng || ''}" fill="#3a2410"/></g>`);
    x += p.w + 8; rowH = Math.max(rowH, p.h);
  }
  png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${maxW + 8} ${y + rowH + 8}">${g.join('')}</svg>`, file);
};

async function check(tag, o, file) {
  const w = OF_WORDS[o.design];
  const raw = await officeParts({ t, kerf, ...w, ...o }, ctx);
  if (raw.warnings?.length && !o.allowWarn) fail(`${tag} warns: ${raw.warnings.join(' ')}`);
  const res = finishProject({ kind: 'project', ...raw }, { bed: { w: 400, h: 400 } });
  for (const p of res.pieces) {
    for (const d of p.cut) if (!/^M/.test(d) || /NaN|Infinity/.test(d)) fail(`${tag} ${p.name} bad path`);
    if (/NaN|Infinity/.test(p.eng || '')) fail(`${tag} ${p.name} bad engraving`);
    if (p.w > 396 || p.h > 396) fail(`${tag} ${p.name} is ${p.w.toFixed(0)} x ${p.h.toFixed(0)} mm, too big for the bed`);
    const tp = pieces(p.cut);
    if (tp.n !== 1) fail(`${tag} ${p.name} falls into ${tp.n} pieces`);
    else if (tp.thin !== 1) fail(`${tag} ${p.name} has a join thinner than about 1.9 mm (${tp.thin} parts after shaving)`);
    // every hole stays inside the outline
    const ob = bboxOf([p.cut[0]]);
    for (const d of p.cut.slice(1)) { const hb = bboxOf([d]); if (hb && (hb.x0 < ob.x0 - 0.01 || hb.x1 > ob.x1 + 0.01 || hb.y0 < ob.y0 - 0.01 || hb.y1 > ob.y1 + 0.01)) fail(`${tag} ${p.name} has a hole outside the piece`); }
  }
  if (!res.pieces.some(p => p.eng) && (o.line1 ?? w.line1)) fail(`${tag}: no words engraved`);
  // the bars' end tabs fit the side holes
  if (['phone', 'tablet', 'laptop'].includes(o.design)) {
    const side = res.pieces.find(p => p.name === 'left'), tt = o.t || t;
    const holes = side.cut.slice(1).map(d => bboxOf([d])).filter(b => b.w < tt + 1);
    if (holes.length !== 2) fail(`${tag}: ${holes.length} bar holes in the side`);
    for (const nm of ['frontbar', 'backbar']) {
      const bar = res.pieces.find(p => p.name === nm), tabH = bar.h - 8;
      if (!holes.some(h => Math.abs(h.h + kerf - tabH - 0.2) < 0.05)) fail(`${tag} ${nm} tab ${tabH.toFixed(1)} fits no hole (${holes.map(h => h.h.toFixed(1)).join(', ')})`);
      for (const h of holes) if (Math.abs(h.w - (tt + 0.15 - kerf)) > 0.05) fail(`${tag} hole is ${h.w.toFixed(2)} wide`);
    }
  }
  const look = finishedLook(res, { t: o.t || t });
  if (!look?.svg || /NaN/.test(look.svg)) fail(`${tag}: no finished look`);
  else if (file) png(look.svg, 'look-' + file, 600);
  if (file) view(res, file);
  return { raw, res };
}
const D = Object.keys(OF_DESIGNS);
for (const d of D) await check(d, { design: d }, `${d}.png`);
for (const d of D) for (const deco of Object.keys(OF_DECO)) await check(`${d} ${deco}`, { design: d, deco, allowWarn: true }, null);
for (const d of D) for (const s of [[80, 120, 180, 80, 140, 70, 200, 110], [160, 240, 330, 160, 360, 160, 330, 220]]) await check(`${d} size ${s[D.indexOf(d)]}`, { design: d, size: s[D.indexOf(d)] }, null);
for (const a of [55, 75]) await check(`phone ${a}°`, { design: 'phone', angle: a }, a === 75 ? 'phone-75.png' : null);
await check('tablet thick case', { design: 'tablet', slot: 25 }, null);
await check('thick wood', { design: 'phone', t: 6 }, null);
await check('pencup thick', { design: 'pencup', t: 5 }, null);
await check('no words', { design: 'nameplate', line1: '', line2: '' , allowWarn: true}, null).catch(e => fail('no words: ' + e.message));
await check('arabic plate', { design: 'nameplate', line1: 'د. سليم اندراوس', line2: 'طبيب أسنان', font: 'naskh', font2: 'naskh' }, 'arabic-plate.png');
await check('arabic phone', { design: 'phone', line1: 'سليم', font: 'naskh' }, null);
console.log(bad ? `office18: ${bad} problems` : 'office18: all good');
process.exit(bad ? 1 : 0);
