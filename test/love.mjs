// Love and weddings: every kind x use builds (English, Arabic, Sureth), the decorated piece comes out in
// one piece with joins about 2 mm wide or more, slots fit the material, everything fits the 400 x 400 bed, and
// preview pictures go to /tmp/love-preview/ to look at.
import fs from 'fs';
import { initText, bboxOf } from '../public/core/text.js';
import { loveParts, LOVE_KINDS, LOVE_TYPE_USES, LOVE_ACCENTS, LOVE_MOTIFS } from '../public/core/love.js';
import { finishProject } from '../public/core/projects.js';
import { parsePath, flatten } from '../public/core/geom.js';

const here = new URL('.', import.meta.url).pathname;
const out = '/tmp/love-preview/';
fs.mkdirSync(out, { recursive: true });
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
const ctx = { text: async (txt, key) => { const F = await T.font(key); const r = T.shape(F, txt, 50); return { d: r.d, bbox: r.bbox }; } };
let Resvg = null;
try { ({ Resvg } = await import('/tmp/nm/node_modules/@resvg/resvg-js/index.js')); } catch { console.log('(no resvg: previews skipped)'); }
const png = (svg, file, w = 700) => { if (Resvg) fs.writeFileSync(out + file, new Resvg(svg, { fitTo: { mode: 'width', value: w }, background: 'white' }).render().asPng()); };

let bad = 0;
const fail = m => { console.log('FAIL', m); bad++; };
const rings = d => flatten(parsePath(d), 0.1).filter(r => r.length > 2);
const slotSizes = d => rings(d).map(r => { if (r.length <= 5) { const e = r.map((p, i) => Math.hypot(r[(i + 1) % r.length][0] - p[0], r[(i + 1) % r.length][1] - p[1])).filter(v => v > 1e-6).sort((a, c) => a - c); return [e[0], e[e.length - 1]]; } const b = bboxOf([`M${r.map(p => p.join(' ')).join('L')}Z`]); return [Math.min(b.w, b.h), Math.max(b.w, b.h)]; });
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
function pieces(ds, rMM = 0.95, px = 5) {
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
const view = (res, file, w) => {
  let x = 0, y = 0, rowH = 0; const g = [], maxW = 600;
  for (const p of res.pieces) {
    if (x > 0 && x + p.w > maxW) { x = 0; y += rowH + 8; rowH = 0; }
    g.push(`<g transform="translate(${x} ${y})"><path d="${p.cut.join('')}" fill="#d9b48a" fill-rule="evenodd" stroke="#7a4a1a" stroke-width="0.3"/><path d="${p.eng || ''}" fill="#3a2410"/></g>`);
    x += p.w + 8; rowH = Math.max(rowH, p.h);
  }
  const Wt = Math.max(...res.pieces.map(p => p.w), Math.min(maxW, res.pieces.reduce((s, p) => s + p.w + 8, 0)));
  png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${Wt + 8} ${y + rowH + 8}">${g.join('')}</svg>`, file, w);
};
const PLATES = new Set(['calplate', 'photoheart', 'tags']); // plates: one piece by construction
async function check(tag, o, file, rMM = 0.95) {
  const raw = await loveParts({ t, kerf, ...o }, ctx);
  if (!raw.parts.length || !raw.parts[0].main) fail(`${tag} main piece is not first`);
  const res = finishProject({ kind: 'project', ...raw }, { bed: { w: 400, h: 400 } });
  const maxSheets = o.kind === 'clockplaque' && (o.W || 0) > 300 ? 2 : 1; // a big plaque cuts its raised pieces from a second sheet
  if (res.sheets.length > maxSheets) fail(`${tag} needs ${res.sheets.length} sheets`);
  for (const p of res.pieces) {
    for (const d of p.cut) if (!/^M/.test(d) || /NaN|Infinity/.test(d)) fail(`${tag} ${p.name} bad path`);
    if (/NaN|Infinity/.test(p.eng || '')) fail(`${tag} ${p.name} bad engraving`);
    if (p.w > 394 || p.h > 394) fail(`${tag} ${p.name} is ${p.w.toFixed(0)} x ${p.h.toFixed(0)} mm, too big for the bed`);
  }
  const K = LOVE_KINDS[o.kind];
  if (!PLATES.has(K.type)) {
    const { n, thin } = pieces(res.pieces[0].cut, rMM);
    if (n !== 1) fail(`${tag} ${res.pieces[0].name} falls into ${n} pieces`);
    else if (thin !== 1) fail(`${tag} ${res.pieces[0].name} has a join thinner than about ${2 * rMM} mm (${thin} parts after shaving)`);
  } else if (!res.pieces[0].eng) fail(`${tag} has no engraving`);
  const base = raw.parts.find(p => p.slots);
  if (base) {
    const sl = base.cut.flatMap(slotSizes).filter(([a, b]) => Math.abs(a - t) < 0.03 && Math.abs(b - base.slots.len) < 0.06);
    if (sl.length !== base.slots.count) fail(`${tag} ${base.name}: ${sl.length} slots of ${t} x ${base.slots.len}, expected ${base.slots.count}`);
  }
  if (K.type === 'clockplaque') {
    const names = raw.parts.map(p => p.name);
    for (const need of ['base', 'clock', 'name', 'date']) if (!names.includes(need)) fail(`${tag} has no ${need} piece`);
    // the big letter only comes when it is ticked
    if (!!o.bigLetter !== names.includes('letter')) fail(`${tag} big letter ${o.bigLetter ? 'is missing' : 'should not be there'}`);
    if (!raw.parts.some(p => /^(heart|star)-/.test(p.name))) fail(`${tag} has no small hearts or stars`);
    if ((o.use === 'stand') !== names.includes('foot')) fail(`${tag} stand foot ${names.includes('foot') ? 'should not be there' : 'is missing'}`);
    for (const p of raw.parts.slice(1)) if (p.name !== 'foot' && !p.place) fail(`${tag} ${p.name} has no place on the base`);
    for (const p of res.pieces.slice(1)) {
      const { n } = pieces(p.cut, 0.7);
      if (n !== 1) fail(`${tag} raised ${p.name} falls into ${n} pieces`);
    }
    if (!/glue/i.test(raw.steps.join(' '))) fail(`${tag} has no glue step`);
  }
  if (file) view(res, file);
  return raw;
}

for (const [kind, K] of Object.entries(LOVE_KINDS)) {
  for (const use of LOVE_TYPE_USES[K.type]) await check(`${kind}/${use}`, { kind, use }, use === LOVE_TYPE_USES[K.type][0] ? `${kind}.png` : `${kind}-${use}.png`, K.type === 'necklace' ? 0.7 : 0.95);
}
for (const accent of Object.keys(LOVE_ACCENTS)) await check(`necklace/${accent}`, { kind: 'necklace', accent, name1: 'Sandy' }, `necklace-${accent}.png`, 0.7);
await check('necklace arabic', { kind: 'necklace', name1: 'مريم', accent: 'crown' }, 'necklace-ar.png', 0.7);
await check('necklace sureth', { kind: 'necklace', name1: 'ܡܪܝܡ', accent: 'heart' }, 'necklace-syr.png', 0.7);
await check('heart arabic', { kind: 'heartnames', name1: 'سليم', name2: 'ماريا', joiner: 'و', date: '14.02.2027' }, 'heartnames-ar.png');
await check('infinity arabic', { kind: 'infinity', name1: 'سليم', name2: 'ماريا' }, 'infinity-ar.png');
await check('calplate arabic', { kind: 'calplate', lang: 'ar', name1: 'سليم', name2: 'ماريا', joiner: 'و', line: 'العروس و العريس', date: '2027-05-16' }, 'calplate-ar.png');
await check('calplate own', { kind: 'calplate', lang: 'own', monthTitle: 'May 2027', date: '16.05.2027', weekStart: 1 }, 'calplate-own.png');
await check('calplate big', { kind: 'calplate', W: 300 }, null);
await check('clock plaque arabic', { kind: 'clockplaque', lang: 'ar', name1: 'ماريا', name2: 'سليم و ماريا', initial: 'س', bigLetter: true, date: '2027-05-16' }, 'clockplaque-ar.png');
await check('clock plaque own words', { kind: 'clockplaque', use: 'stand', W: 200, name1: 'Lina', name2: 'Adam & Lina', initial: 'A', bigLetter: true, date: '23.06.2026', time: '7:05 pm', dateText: 'June 23 2026', line: 'Forever' }, 'clockplaque-own.png');
await check('clock plaque big', { kind: 'clockplaque', W: 380 }, null);
await check('tags list', { kind: 'valtags', list: 'Maria\nSaleem\nحب' }, 'tags-list.png');

const keys = Object.keys(LOVE_MOTIFS);
for (const k of keys) if (!LOVE_MOTIFS[k].d?.length) fail(`motif ${k} is empty`);
console.log(bad ? `${bad} problem(s)` : 'love OK');
process.exit(bad ? 1 : 0);
