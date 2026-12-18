// HD tracing: the same picture traced in normal and HD quality. HD must match the true shape at least as well, with clean curves.
import fs from 'fs';
import { build, chooseRes } from '../public/core/pipeline.js';
import { initText, moveD, bboxOf } from '../public/core/text.js';
import { rasterizePaths } from '../public/core/geom.js';
import { renderPNG } from './render.mjs';
const here = new URL('.', import.meta.url).pathname;
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
// truth: a word and a cross with sharp corners, as vector paths
const f = await T.font('alfa'), s = T.shape(f, 'Rak', 40);
const cross = 'M60 0L72 0L72 20L92 20L92 32L72 32L72 70L60 70L60 32L40 32L40 20L60 20Z';
const truth = [...moveD(s.d, -s.bbox.x0, -s.bbox.y0), ...moveD([cross], s.bbox.w + 6, 0)];
const tb = bboxOf(truth), W = tb.w, H = tb.h;
// a "silhouette picture" of the truth, drawn as a grey image at the resolution each quality traces at
const picture = px => { const wpx = Math.ceil(W * px), hpx = Math.ceil(H * px), cov = rasterizePaths(truth, wpx, hpx, px, tb.x0, tb.y0); const g = new Uint8Array(wpx * hpx); for (let i = 0; i < g.length; i++) g[i] = 255 - Math.round(255 * Math.min(1, cov[i])); return { g, wpx, hpx }; };
let bad = 0;
const score = (eng) => {
  const eb = bboxOf([eng]); const k = 20, w2 = Math.ceil(W * k) + 2, h2 = Math.ceil(H * k) + 2;
  const a = rasterizePaths(truth, w2, h2, k, tb.x0, tb.y0), b = rasterizePaths([eng], w2, h2, k, eb.x0, eb.y0);
  let I = 0, U = 0; for (let i = 0; i < a.length; i++) { const x = a[i] > 0.5, y = b[i] > 0.5; if (x && y) I++; if (x || y) U++; }
  return I / U;
};
const res = {};
for (const quality of ['normal', 'hd']) {
  const o = { mode: 'engrave', border: 'none', quality, detail: 6 };
  const r = chooseRes(W, H, o), pic = picture(r);
  const t0 = Date.now();
  const out = build({ kind: 'raster', gray: pic.g, wpx: pic.wpx, hpx: pic.hpx, w: W, h: H, pxPerMM: r }, o);
  const eng = out.sheets[0].preview.eng;
  res[quality] = { iou: score(eng), cmds: (eng.match(/[MLCZ]/g) || []).length, kb: (eng.length / 1024).toFixed(1), ms: Date.now() - t0, px: +r.toFixed(1) };
  renderPNG(out.sheets[0].preview, `/tmp/hd_${quality}.png`, 4);
  fs.writeFileSync(`/tmp/hd_${quality}.svg`, out.sheets[0].svg);
  if (!/^M[\d.]/.test(eng)) { console.log('bad path', quality); bad++; }
}
console.log(res);
if (res.hd.iou < res.normal.iou - 0.002) { console.log('HD is less accurate than normal'); bad++; }
if (res.hd.iou < 0.97) { console.log('HD accuracy too low'); bad++; }
console.log(bad ? `hd: ${bad} problems` : 'hd: all good'); process.exit(bad ? 1 : 0);
