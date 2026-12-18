// Node test: builds SVGs for sample images and Sureth/English text in every mode, renders PNG previews.
import fs from 'fs';
import { execFileSync } from 'child_process';
import { build, chooseRes } from '../public/core/pipeline.js';
import { resampleGray } from '../public/core/mask.js';
import { initText, moveD, bboxOf } from '../public/core/text.js';
import { MOTIFS } from '../public/core/motifs.js';
import { renderPNG } from './render.mjs';

const here = new URL('.', import.meta.url).pathname;
const out = here + 'out/'; fs.mkdirSync(out, { recursive: true });
const loadGray = (f) => { const meta = JSON.parse(execFileSync('python3', ['-I', here + 'grey.py', f, '/tmp/g.raw']).toString()); return { ...meta, data: new Uint8Array(fs.readFileSync('/tmp/g.raw')) }; };

function imageInput(img, widthMM, o) {
  const Dw = widthMM, Dh = widthMM * img.h / img.w;
  const r = o.mode === 'photo' ? (o.lpmm || 10) : chooseRes(Dw, Dh, o);
  const wpx = Math.round(Dw * r), hpx = Math.round(Dh * r);
  return { kind: 'raster', gray: resampleGray(img.data, img.w, img.h, wpx, hpx), wpx, hpx, w: Dw, h: Dh, pxPerMM: r };
}
function save(name, res) {
  const t = Date.now();
  res.warnings.forEach(w => console.log('   !', w));
  if (res.empty) return;
  res.sheets.forEach((s, i) => {
    const fn = `${out}${name}${res.sheets.length > 1 ? '_' + s.name : ''}`;
    let svg = s.svg;
    if (res.photo) svg = svg.replaceAll('__PHOTO__', 'data:image/png;base64,');
    fs.writeFileSync(fn + '.svg', svg);
    renderPNG(s.preview, fn + '.png', 3, res.photo);
  });
  console.log(`   ${res.stats.widthMM} x ${res.stats.heightMM} mm, ${res.stats.pxPerMM} px/mm, cut ${res.stats.cutLengthMM ?? '-'} mm, ${res.sheets.length} sheet(s), svg ${(res.sheets[0].svg.length / 1024).toFixed(0)} KB`);
}
function run(name, input, o) { const t = Date.now(); console.log(name); const res = build(input, o); console.log(`   ${Date.now() - t} ms`); save(name, res); return res; }

const logo = loadGray(here + 'samples/logo.png');
const dove = loadGray(here + 'samples/dove_design.png');
const photo = loadGray(here + 'samples/photo.png');
const line = loadGray(here + 'samples/lineart.png');

for (const [o, nm] of [
  [{ mode: 'engrave', border: 'outline', offsetMM: 3, hole: { on: true } }, 'logo_engrave_outline_hole'],
  [{ mode: 'engrave', border: 'circle', gapMM: 3 }, 'logo_engrave_circle'],
  [{ mode: 'cutout', silhouette: false }, 'logo_cutout'],
  [{ mode: 'stencil', border: 'rounded', gapMM: 8 }, 'logo_stencil'],
]) run(nm, imageInput(logo, 120, o), o);
run('dove_cutout_weld', imageInput(dove, 140, { mode: 'cutout' }), { mode: 'cutout', weldMM: 1, hole: { on: true } });
run('line_score_rect', imageInput(line, 150, { mode: 'score' }), { mode: 'score', border: 'rounded', blurMM: 0.2 });
run('photo_layered', imageInput(photo, 100, { mode: 'layered', border: 'rounded' }), { mode: 'layered', layers: 4, border: 'rounded', gapMM: 4 });
run('photo_dither_oval', imageInput(photo, 80, { mode: 'photo', lpmm: 10 }), { mode: 'photo', border: 'oval', gapMM: 3, photo: { dither: 'fs', contrast: 1.2 } });

// ---- text ----
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async (p) => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
async function textArt(lines, gap = 4, motif = null) {
  const shaped = [];
  for (const l of lines) { const f = await T.font(l.font); shaped.push(T.shape(f, l.text, l.size, l.tracking || 0)); }
  const W = Math.max(...shaped.map(s => s.bbox.w));
  let y = 0; const ds = [];
  for (const s of shaped) { ds.push(...moveD(s.d, (W - s.bbox.w) / 2 - s.bbox.x0, y - s.bbox.y0)); y += s.bbox.h + gap; }
  if (motif) { const k = motif.size / 100; ds.push(...moveD(MOTIFS[motif.key].d, W + 4, (y - gap) / 2 - motif.size / 2, k)); }
  const b = bboxOf(ds);
  return { kind: 'vector', ds: moveD(ds, -b.x0, -b.y0), w: b.w, h: b.h };
}
const alqosh = await textArt([{ text: 'ܐܠܩܘܫ', font: 'syriac', size: 60 }, { text: 'Alqosh', font: 'lobster', size: 28 }]);
run('text_alqosh_engrave_outline', alqosh, { mode: 'engrave', border: 'outline', offsetMM: 4, hole: { on: true } });
run('text_alqosh_cutout_weld', alqosh, { mode: 'cutout', weldMM: 1.2, hole: { on: true } });
run('text_alqosh_layered', alqosh, { mode: 'layered', border: 'rounded', gapMM: 5, weldMM: 0.6 });
const mar = await textArt([{ text: 'ܡܪܝ ܐܝܬܐܠܗܐ', font: 'syriac', size: 40 }, { text: 'مار ايثا لاها', font: 'amiri', size: 22 }, { text: 'ئەلقۆش', font: 'naskh', size: 22 }], 3, { key: 'eastcross', size: 40 });
run('text_mar_eth_alaha_rounded', mar, { mode: 'engrave', border: 'rounded', gapMM: 5, hole: { on: true } });
run('text_stencil_english', await textArt([{ text: 'DUHOK', font: 'alfa', size: 40 }]), { mode: 'stencil', border: 'rect', gapMM: 8 });
run('motif_tooth_cutout', await textArt([{ text: 'Dr. Saleem', font: 'lobster', size: 18 }], 3, { key: 'tooth', size: 40 }), { mode: 'cutout', weldMM: 1.5 });
