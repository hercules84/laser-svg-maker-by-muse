// Christmas ornaments, door signs and cards (xflat.js): every design, every style and every choice, the smallest
// and biggest sizes, thick wood, Arabic words. Each piece comes out in one piece with joins about 2 mm wide or more,
// fits the 400 x 400 bed and builds in under about 3 s; the money card has two note slots 3.2 mm wide less the kerf;
// standing hat letters have a tab that fits a slot t + 0.2 wide (less the kerf) in their base; pieces that hang have
// a hanging point. Preview pictures go to /tmp/xflat-preview/ to look at.
import fs from 'fs';
import { initText, bboxOf } from '../public/core/text.js';
import { pickFont } from '../public/core/tags2.js';
import { xflatParts, XFLAT_KINDS, XFLAT_DEFAULTS, XFLAT_STYLES, XFLAT_HOWS } from '../public/core/xflat.js';
import { finishProject } from '../public/core/projects.js';
import { parsePath, flatten } from '../public/core/geom.js';

const here = new URL('.', import.meta.url).pathname;
const out = '/tmp/xflat-preview/';
fs.mkdirSync(out, { recursive: true });
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
const ctx = { text: async (txt, key) => { const F = await T.font(pickFont(txt, key)); const r = T.shape(F, txt, 50); return { d: r.d, bbox: r.bbox }; } };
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
  const lab = new Int32Array(W * H).fill(-1), q = new Int32Array(W * H); let big = 0;
  for (let i = 0; i < W * H; i++) {
    if (!m[i] || lab[i] >= 0) continue;
    let h = 0, t = 0; q[t++] = i; lab[i] = 1;
    while (h < t) { const p = q[h++], x = p % W; for (const k of [p - 1, p + 1, p - W, p + W]) { if (k < 0 || k >= W * H || (k === p - 1 && x === 0) || (k === p + 1 && x === W - 1)) continue; if (m[k] && lab[k] < 0) { lab[k] = 1; q[t++] = k; } } }
    if (t >= minPx) big++;
  }
  return big;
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
// gaps inside a piece along the row y (between material runs, even-odd)
function rowGaps(ds, y) {
  const xs = [];
  for (const r of ds.flatMap(rings)) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; if ((p[1] <= y) !== (q[1] <= y)) xs.push(p[0] + (y - p[1]) * (q[0] - p[0]) / (q[1] - p[1])); }
  xs.sort((a, c) => a - c);
  const g = []; for (let k = 1; k + 1 < xs.length; k += 2) g.push(xs[k + 1] - xs[k]);
  return g;
}
// width of the material run around x = cx on the row y
function runAt(ds, y, cx) {
  const xs = [];
  for (const r of ds.flatMap(rings)) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; if ((p[1] <= y) !== (q[1] <= y)) xs.push(p[0] + (y - p[1]) * (q[0] - p[0]) / (q[1] - p[1])); }
  xs.sort((a, c) => a - c);
  for (let k = 0; k + 1 < xs.length; k += 2) if (xs[k] <= cx && cx <= xs[k + 1]) return xs[k + 1] - xs[k];
  return 0;
}
const view = (res, file) => {
  let x = 0, y = 0, rowH = 0; const g = [], maxW = 620;
  for (const p of res.pieces) {
    if (x > 0 && x + p.w > maxW) { x = 0; y += rowH + 8; rowH = 0; }
    g.push(`<g transform="translate(${x} ${y})"><path d="${p.cut.join('')}" fill="#d9b48a" fill-rule="evenodd" stroke="#7a4a1a" stroke-width="0.3"/><path d="${p.eng || ''}" fill="#3a2410"/></g>`);
    x += p.w + 8; rowH = Math.max(rowH, p.h);
  }
  png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${maxW + 8} ${y + rowH + 8}">${g.join('')}</svg>`, file);
};

const kerf = 0.1;
const HANGS = ['frameorn', 'initial', 'babyfirst', 'sports', 'songorn'];
async function check(tag, o, file) {
  const t = o.t || 3, d = XFLAT_DEFAULTS[o.kind];
  const t0 = Date.now();
  const raw = await xflatParts({ t, kerf, words: d.words, name: d.name, line: d.line, year: d.year || '', letter: d.letter || '', ...o }, ctx);
  const ms = Date.now() - t0;
  if (ms > 4000) fail(`${tag} took ${ms} ms to build`);
  if (!raw.parts.length || !raw.parts[0].main) fail(`${tag}: the main piece is not first`);
  if (!raw.sizeText || !raw.steps.length) fail(`${tag}: no size text or steps`);
  if (raw.warnings?.length && !o.allowWarn) fail(`${tag} warns: ${raw.warnings.join(' ')}`);
  const res = finishProject({ kind: 'project', ...raw }, { bed: { w: 400, h: 400 } });
  for (const p of res.pieces) {
    for (const c of p.cut) if (!/^M/.test(c) || /NaN|Infinity/.test(c)) fail(`${tag} ${p.name} bad path`);
    if (/NaN|Infinity/.test(p.eng || '')) fail(`${tag} ${p.name} bad engraving`);
    if (p.w > 396 || p.h > 396) fail(`${tag} ${p.name} is ${p.w.toFixed(0)} x ${p.h.toFixed(0)} mm, too big for the bed`);
    const pc = pieces(p.cut);
    if (pc.n !== 1) fail(`${tag} ${p.name} falls into ${pc.n} pieces`);
    else if (pc.thin !== 1) fail(`${tag} ${p.name} has a join thinner than about 1.9 mm (${pc.thin} parts after shaving)`);
  }
  if (HANGS.includes(o.kind) && !raw.parts.some(p => p.hang)) fail(`${tag} has no hanging point`);
  if (o.kind === 'hatletters' && o.how === 'hang' && !raw.parts.every(p => p.hang)) fail(`${tag}: a hanging letter has no hole`);
  if (!res.pieces.some(p => p.eng)) fail(`${tag} has nothing engraved`);
  // the money card's two note slots
  if (o.kind === 'moneycard' && (o.how || d.how) === 'slots') {
    const card = res.pieces[0], b = bboxOf(card.cut);
    const g = rowGaps(card.cut, b.y0 + b.h / 2).filter(v => Math.abs(v - (3.2 - kerf)) < 0.1);
    if (g.length !== 2) fail(`${tag}: expected 2 note slots ${(3.2 - kerf).toFixed(2)} mm wide, found ${g.length}`);
  }
  // standing letters: the tab under each letter fits the slot in its base
  if (o.kind === 'hatletters' && (o.how || d.how) === 'stand') {
    const letters = res.pieces.filter(p => p.name.startsWith('letter')), bases = res.pieces.filter(p => p.name.startsWith('base'));
    if (letters.length !== bases.length || !letters.length) fail(`${tag}: ${letters.length} letters but ${bases.length} bases`);
    for (const [i, L] of letters.entries()) {
      const B = bases[i]; if (!B) break;
      const lb = bboxOf(L.cut), tabW = runAt(L.cut, lb.y1 - t / 2, lb.x0 + lb.w / 2);
      const sb = bboxOf([B.cut[0].slice(B.cut[0].indexOf('M', 1))]);
      if (Math.abs(sb.h - (t + 0.2 - kerf)) > 0.03) fail(`${tag} base ${i + 1}: slot is ${sb.h.toFixed(2)} mm wide, expected ${(t + 0.2 - kerf).toFixed(2)}`);
      const extra = sb.w + kerf - tabW;
      if (!(extra > -0.05 && extra < 0.6)) fail(`${tag} letter ${i + 1}: tab ${tabW.toFixed(2)} mm does not fit the slot ${sb.w.toFixed(2)} mm`);
      if (runAt(L.cut, lb.y1 - t - 1, lb.x0 + lb.w / 2) < tabW + 4) fail(`${tag} letter ${i + 1}: no shoulders above the tab`);
    }
  }
  if (file) view(res, file);
  return raw;
}

for (const kind of Object.keys(XFLAT_KINDS)) {
  const d = XFLAT_DEFAULTS[kind];
  for (const style of Object.keys(XFLAT_STYLES[kind])) await check(`${kind}/${style}`, { kind, style }, `${kind}-${style}.png`);
  for (const how of Object.keys(XFLAT_HOWS[kind])) if (how !== d.how) await check(`${kind}/how ${how}`, { kind, how }, `${kind}-how-${how}.png`);
  await check(`${kind} smallest`, { kind, size: d.min, allowWarn: true }, null);
  await check(`${kind} biggest`, { kind, size: d.max, allowWarn: true }, `${kind}-big.png`);
}
await check('sports all hows on a tennis ball', { kind: 'sports', style: 'tennis', how: 'engrave' }, null);
await check('hat letters, thick wood', { kind: 'hatletters', t: 6, name: 'JOY' }, 'hat-thick.png');
await check('hat letters, elf, hanging', { kind: 'hatletters', style: 'elf', how: 'hang', name: 'Lara', font: 'lobster' }, null);
await check('arabic initial', { kind: 'initial', name: 'عائلة اندراوس', letter: 'ع', font: 'naskh', allowWarn: true }, 'arabic-initial.png');
await check('arabic door sign', { kind: 'doorhanger', words: 'أهلاً وسهلاً', line: 'عائلة اندراوس', font: 'naskh', font2: 'naskh', allowWarn: true }, 'arabic-door.png');
await check('initial from the name', { kind: 'initial', name: 'zoe', letter: '' }, null);
await check('empty words', { kind: 'moneycard', words: '', name: '', line: '', allowWarn: true }, null);
const odd = await xflatParts({ kind: 'nope', style: 'nope', how: 'nope', size: 9999 }, ctx);
if (!odd.parts.length) fail('an unknown kind gives nothing');
console.log(bad ? `${bad} problem(s)` : 'xflat OK');
process.exit(bad ? 1 : 0);
