// Heart keepsakes: every design, name style, frame and pose, sizes, thick wood, Arabic. The main piece comes out in one
// piece with joins about 2 mm or more, the tab fits the base's slot, name hearts match the names, all fit the bed.
// Preview pictures go to /tmp/keepsakes-preview/ to look at.
import fs from 'fs';
import { initText, bboxOf } from '../public/core/text.js';
import { keepsakeParts, KS_DESIGNS, KS_WORDS, KS_NAMEHOW, KS_FRAMES, KS_POSES, KS_BASES } from "../public/core/keepsakes.js";
import { finishProject } from '../public/core/projects.js';
import { parsePath, flatten } from '../public/core/geom.js';

const here = new URL('.', import.meta.url).pathname;
const out = '/tmp/keepsakes-preview/';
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
// width of the material run around x = cx on the row y (the tab), from the outline's crossings
function runAt(ds, y, cx) {
  const xs = [];
  for (const r of ds.flatMap(rings)) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; if ((p[1] <= y) !== (q[1] <= y)) xs.push(p[0] + (y - p[1]) * (q[0] - p[0]) / (q[1] - p[1])); }
  xs.sort((a, c) => a - c);
  for (let k = 0; k + 1 < xs.length; k += 2) if (xs[k] <= cx && cx <= xs[k + 1]) return xs[k + 1] - xs[k];
  return 0;
}

async function check(tag, o, file) {
  const tt = o.t || t;
  const w = KS_WORDS[o.design];
  const raw = await keepsakeParts({ t, kerf, names: w.names, msg: w.msg, baseText: w.base, baseText2: w.base2, ...o }, ctx);
  if (!raw.parts[0].main) fail(`${tag}: the first part is not the main piece`);
  if (raw.warnings?.length && !o.allowWarn) fail(`${tag} warns: ${raw.warnings.join(' ')}`);
  const res = finishProject({ kind: 'project', ...raw }, { bed: { w: 400, h: 400 } });
  for (const p of res.pieces) {
    for (const d of p.cut) if (!/^M/.test(d) || /NaN|Infinity/.test(d)) fail(`${tag} ${p.name} bad path`);
    if (/NaN|Infinity/.test(p.eng || '')) fail(`${tag} ${p.name} bad engraving`);
    if (p.w > 396 || p.h > 396) fail(`${tag} ${p.name} is ${p.w.toFixed(0)} x ${p.h.toFixed(0)} mm, too big for the bed`);
  }
  const main = res.pieces.find(p => p.name === raw.view.front), base = res.pieces.find(p => p.name === 'base');
  if (!main || !base) { fail(`${tag}: no main piece or base`); return { raw, res }; }
  const tp = pieces(main.cut);
  if (tp.n !== 1) fail(`${tag} ${main.name} falls into ${tp.n} pieces`);
  else if (tp.thin !== 1) fail(`${tag} ${main.name} has a join thinner than about 1.9 mm (${tp.thin} parts after shaving)`);
  if (pieces([base.cut[0]]).n !== 1) fail(`${tag} base is not one piece`);
  const [tx, ty] = raw.view.tab, b = bboxOf(main.cut);
  if (Math.abs(b.y1 - (ty + tt)) > 0.5) fail(`${tag} tab is ${(b.y1 - ty).toFixed(2)} mm long, expected ${tt}`);
  const tabW = runAt(main.cut, ty + tt / 2, tx), sb = bboxOf([base.cut[1]]);
  const layers = o.design === 'familyheart' ? 2 : 1;
  if (Math.abs(sb.h - (layers * tt + 0.2 - kerf)) > 0.02) fail(`${tag} slot is ${sb.h.toFixed(2)} mm wide, expected ${(layers * tt + 0.2 - kerf).toFixed(2)}`);
  const extra = sb.w + kerf - tabW;
  if (!(extra > 0.05 && extra < 0.9)) fail(`${tag} tab ${tabW.toFixed(2)} mm does not fit the slot ${sb.w.toFixed(2)} mm (+ kerf ${kerf})`);
  const sh = runAt(main.cut, ty - 1, tx);
  if (sh < tabW + 4) fail(`${tag} wood above the tab is ${sh.toFixed(1)} mm, not wider than the tab (${tabW.toFixed(1)})`);
  if (o.design === 'familyheart') {
    const back = res.pieces.find(p => p.name === 'back');
    if (!back || pieces(back.cut).n !== 1) fail(`${tag} back heart missing or not one piece`);
    else if (Math.abs(back.w - main.w) > 1.5 || Math.abs(back.h - main.h) > 1.5) fail(`${tag} back ${back.w.toFixed(1)} x ${back.h.toFixed(1)} is not the front's size ${main.w.toFixed(1)} x ${main.h.toFixed(1)}`);
    if (!back.eng && o.msg !== '') fail(`${tag} no words on the back`);
  }
  const nh = res.pieces.find(p => p.name === 'names'), N = String(o.names ?? w.names).split('\n').filter(s => s.trim()).length;
  const wantNames = ['familyheart', 'roundtree'].includes(o.design) && (o.nameHow || 'raised') === 'raised' && N;
  if (!!nh !== !!wantNames) fail(`${tag}: name hearts ${nh ? 'there' : 'missing'}, expected ${wantNames ? 'them' : 'none'}`);
  if (nh && nh.cut.length !== Math.min(10, N)) fail(`${tag}: ${nh.cut.length} name hearts for ${N} names`);
  if (file) view(res, file);
  return { raw, res };
}
const D = Object.keys(KS_DESIGNS);
if (process.env.QUICK) { for (const d of D) await check(d, { design: d, allowWarn: true }, `${d}.png`); console.log('quick', bad); process.exit(0); }
for (const d of D) await check(d, { design: d }, `${d}.png`);
for (const how of Object.keys(KS_NAMEHOW)) await check(`roundtree ${how}`, { design: 'roundtree', nameHow: how }, `roundtree-${how}.png`);
await check('familyheart engraved', { design: 'familyheart', nameHow: 'engrave' }, 'familyheart-engrave.png');
for (const n of [1, 3, 5, 10]) for (const d of ['familyheart', 'roundtree']) await check(`${d} ${n} names`, { design: d, names: 'Adam\nLina\nSandy\nGeorge\nMaya\nElias\nNoor\nSara\nYousif\nRita'.split('\n').slice(0, n).join('\n'), allowWarn: true }, n === 10 ? `${d}-10.png` : null);
await check('roundtree no word', { design: 'roundtree', msg: '' }, 'roundtree-noword.png');
for (const f of Object.keys(KS_FRAMES)) for (const p of Object.keys(KS_POSES)) await check(`couplestand ${f} ${p}`, { design: 'couplestand', frame: f, pose: p }, p === 'kiss' || f === 'arch' ? `stand-${f}-${p}.png` : null);
for (const p of Object.keys(KS_POSES)) await check(`coupletree ${p}`, { design: 'coupletree', pose: p }, `coupletree-${p}.png`);
for (const p of ['embrace', 'kiss']) await check(`dovering ${p}`, { design: 'dovering', pose: p }, `dovering-${p}.png`);
await check('heartbeat initials', { design: 'heartbeat', msg: 'S & M' }, 'heartbeat-initials.png');
for (const b of Object.keys(KS_BASES)) await check(`base ${b}`, { design: 'heartbeat', base: b }, null);
for (const s of [150, 380]) for (const d of D) await check(`${d} size ${s}`, { design: d, size: s, allowWarn: true }, null);
await check('thick wood', { design: 'familyheart', t: 6 }, null);
await check('arabic', { design: 'familyheart', names: 'سليم\nماريا\nآدم\nلينا\nساندي', msg: 'قلوب جدتي الصغيرة', font: 'naskh', allowWarn: true }, 'arabic.png');
await check('arabic stand', { design: 'couplestand', frame: 'arch', names: 'سليم و ماريا', msg: '٩.٩.٢٠٢٦', font: 'naskh', font2: 'naskh' }, 'arabic-stand.png');
console.log(bad ? `keepsakes17: ${bad} problems` : 'keepsakes17: all good');
process.exit(bad ? 1 : 0);
