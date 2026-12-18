// Christmas ornament templates (public/core/xmas.js): every style x scenes x tops builds, each piece is one
// connected outline with bridges of at least 2 mm, holes of at least 1 mm, and fits the bed.
// Pictures go to /tmp/xmas-preview/ (or the folder given as the first argument).
import fs from 'fs';
import { initText } from '../public/core/text.js';
import { xornParts, XORN_STYLES, XORN_SCENES, XORN_TOPS, XMAS_MOTIFS } from '../public/core/xmas.js';
import { finishProject, cleanPaths } from '../public/core/projects.js';
import { rasterizePaths, parsePath, flatten } from '../public/core/geom.js';
import * as M from '../public/core/mask.js';
import { renderPNG } from './render.mjs';
import { bboxOf } from '../public/core/text.js';

const here = new URL('.', import.meta.url).pathname;
const out = (process.argv[2] || '/tmp/xmas-preview/').replace(/\/?$/, '/');
fs.mkdirSync(out, { recursive: true });
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
const ctx = { text: async (s, k) => { const F = await T.font(k); return T.shape(F, s, 50); } };
const quick = process.env.QUICK;
let bad = 0;
const fail = (...a) => { bad++; console.log('FAIL', ...a); };

// one piece: connected, bridges >= 2 mm (erode 1 mm, still one body), holes >= 1 mm
function checkPiece(p, tag) {
  const d = p.cut[0];
  if (!d || !/^M/.test(d) || /NaN|undefined/.test(d)) return fail(tag, p.name, 'bad path');
  const b = bboxOf([d]), r = 8, pad = 2;
  const W = Math.ceil((b.w + 2 * pad) * r), H = Math.ceil((b.h + 2 * pad) * r);
  const m = M.fieldToMask(rasterizePaths([d], W, H, r, b.x0 - pad, b.y0 - pad, 2), 0.5);
  const c = M.components(m, W, H);
  const big = l => c.areas[l] > 1.5 * r * r;
  const n = [...Array(c.n).keys()].map(i => i + 1).filter(big).length;
  if (n !== 1) fail(tag, p.name, `${n} pieces`);
  const e = M.erode(m, W, H, 0.95 * r), ce = M.components(e, W, H);
  const ne = [...Array(ce.n).keys()].map(i => i + 1).filter(l => ce.areas[l] > 3 * r * r).length;
  if (ne !== 1) { const ls = [...Array(ce.n).keys()].map(i => i + 1).filter(l => ce.areas[l] > 3 * r * r).sort((a, b) => ce.areas[b] - ce.areas[a]).slice(1);
    fail(tag, p.name, `thin bridge: ${ne} bodies after a 1 mm erosion, loose at`, ls.map(l => { const q = ce.bbox[l]; return `(${((q.x0 + q.x1) / 2 / r + b.x0 - pad).toFixed(0)},${((q.y0 + q.y1) / 2 / r + b.y0 - pad).toFixed(0)})`; }).join(' ')); }
  // holes: every background region inside the piece should be at least ~1 mm across
  const bg = M.backgroundComponents(m, W, H);
  let small = 0;
  for (let l = 1; l <= bg.n; l++) if (!bg.touchesBorder[l] && bg.areas[l] < 0.75 * r * r) small++;
  if (small) fail(tag, p.name, `${small} holes under 1 mm`);
  // the hanging hole sits in wood
  const [hx, hy] = p.hang, hi = Math.round((hy - b.y0 + pad) * r) * W + Math.round((hx - b.x0 + pad) * r);
  if (!m[hi]) fail(tag, p.name, 'hanging hole not in wood');
  return n === 1;
}

const runs = [];
const names = 'Emma\nNoah';
for (const style of Object.keys(XORN_STYLES)) {
  const scenes = style === 'scene' || style === 'layered' ? Object.keys(XORN_SCENES) : ['deer'];
  for (const scene of scenes) for (const how of ['cut', 'engrave']) {
    if (quick && how === 'engrave' && style !== 'nameband') continue;
    const tops = style === 'nameband' ? Object.keys(XORN_TOPS) : ['none'];
    for (const top of tops) {
      if (how === 'engrave' && top !== 'none' && style === 'nameband') continue;
      runs.push({ style, scene, how, top, name: style === 'nameband' && top === 'none' ? names : (style === 'script' ? 'Sophia' : 'Emma') });
    }
  }
}
runs.push({ style: 'nameband', name: 'جورج', nameFont: 'amiri', how: 'cut' }, { style: 'script', name: 'ܡܪܝܡ', nameFont: 'syrE', how: 'cut' },
  { style: 'scene', scene: 'deer', name: 'Jayden', how: 'cut', W: 100 }, { style: 'bauble', how: 'engrave' }, { style: 'family', how: 'engrave', line1: 'The Andraws', line2: '2026' },
  { style: 'family', photo: { ds: ['M0 0L60 0L60 40L0 40Z' + 'M10 10L10 30L50 30L50 10Z', 'M20 15L40 15L40 25L20 25Z'], w: 60, h: 40 } });

let n = 0;
for (const opts of runs) {
  const tag = `${opts.style}/${opts.scene || '-'}/${opts.how || 'cut'}/${opts.top || 'none'}${opts.nameFont ? '/' + opts.nameFont : ''}`;
  const t0 = Date.now();
  let res;
  try { res = await xornParts({ ...opts }, ctx); } catch (e) { fail(tag, e.stack); continue; }
  const ms = Date.now() - t0;
  if (!res.parts.length) { fail(tag, 'no parts'); continue; }
  if (!res.parts[0].main) fail(tag, 'first part not main');
  const expect = (opts.style === 'layered' ? 4 : 1) * ((opts.style === 'family' || opts.style === 'bauble') ? 1 : (opts.name || '').split('\n').length);
  if (res.parts.length !== expect) fail(tag, `${res.parts.length} parts, expected ${expect}`);
  for (const p of res.parts) { checkPiece(p, tag); if (p.w > 400 || p.h > 400) fail(tag, 'too big'); }
  const fp0 = finishProject(res, { bed: { w: 400, h: 400 } });
  if (fp0.sheets.length !== 1) fail(tag, `${fp0.sheets.length} sheets`);
  const pw = Math.max(...res.parts.map(p => p.w)), ph = Math.max(...res.parts.map(p => p.h)) + 0.45 * pw;
  const fp = finishProject(res, { bed: { w: Math.min(400, res.parts.length * (pw + 4) + 8), h: ph + 8 } });
  for (const s of fp.sheets) if (/NaN|undefined/.test(s.svg)) fail(tag, 'svg has NaN');
  const file = out + tag.replace(/[\/]/g, '_') + '.png';
  renderPNG(fp.sheets[0].preview, file, 5);
  n++;
  console.log(`${tag}: ${res.parts.length} parts, ${ms} ms${res.notes.length ? ' | ' + res.notes.join(' ') : ''}`);
}

// a sheet of all new motifs
{
  const keys = Object.keys(XMAS_MOTIFS), cols = 5, cell = 60, ds = [];
  keys.forEach((k, i) => { const x = (i % cols) * cell + 5, y = Math.floor(i / cols) * cell + 5; for (const d of XMAS_MOTIFS[k].d) ds.push(...[d].map(v => v)); });
  const { moveD } = await import('../public/core/geom.js');
  const all = keys.flatMap((k, i) => moveD(XMAS_MOTIFS[k].d, (i % cols) * cell + 5, Math.floor(i / cols) * cell + 5, 0.5));
  for (const k of keys) for (const d of XMAS_MOTIFS[k].d) if (!flatten(parsePath(d)).length) fail('motif', k, 'empty path');
  renderPNG({ Wmm: cols * cell, Hmm: Math.ceil(keys.length / cols) * cell, eng: cleanPaths(all, 'engrave', 8) }, out + 'motifs.png', 3);
}
console.log(bad ? `xmas: ${bad} problems in ${n} builds` : `xmas: all good (${n} builds)`);
process.exit(bad ? 1 : 0);
