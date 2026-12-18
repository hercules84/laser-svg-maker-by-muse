// Tiny preview renderer for tests: draws a sheet's preview (wood, engrave, thin areas, cut lines) to PNG.
import zlib from 'zlib';
import fs from 'fs';
import { parsePath, transformCmds, flatten, rasterize } from '../public/core/geom.js';

function ringsOf(d, s) { return d ? flatten(transformCmds(parsePath(d), [s, 0, 0, s, 0, 0]), 0.3) : []; }
export function renderPNG(pv, file, s = 4, photo = null) {
  const W = Math.ceil(pv.Wmm * s), H = Math.ceil(pv.Hmm * s);
  const img = new Uint8Array(W * H * 3).fill(255);
  const paint = (cov, [r, g, b], a = 1) => { for (let i = 0; i < W * H; i++) { const c = Math.min(1, cov[i]) * a; if (c > 0) { img[3*i] = img[3*i]*(1-c) + r*c; img[3*i+1] = img[3*i+1]*(1-c) + g*c; img[3*i+2] = img[3*i+2]*(1-c) + b*c; } } };
  if (pv.piece) paint(rasterize(ringsOf(pv.piece, s), W, H, 2), [231, 196, 150]);
  if (photo) { // nearest-neighbour photo
    const m = /x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/.exec(pv.imageSvg);
    const [x0, y0, w, h] = m.slice(1).map(Number);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = (x / s - x0) / w, v = (y / s - y0) / h; if (u < 0 || v < 0 || u >= 1 || v >= 1) continue;
      const p = photo.pixels[Math.floor(v * photo.h) * photo.w + Math.floor(u * photo.w)];
      const i = (y * W + x) * 3; img[i] = img[i + 1] = img[i + 2] = p ? 231 : 40;
    }
  }
  if (pv.eng) paint(rasterize(ringsOf(pv.eng, s), W, H, 2), [40, 25, 15]);
  if (pv.thin) paint(rasterize(ringsOf(pv.thin, s), W, H, 2), [255, 140, 0], 0.85);
  for (const [d, col] of [[pv.score, [0, 0, 255]], [pv.cut, [230, 0, 0]]]) {
    if (!d) continue;
    const quads = [];
    for (const r of ringsOf(d, s)) for (let i = 0; i < r.length; i++) {
      const [x0, y0] = r[i], [x1, y1] = r[(i + 1) % r.length];
      const L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L * 0.7, ny = (x1 - x0) / L * 0.7;
      quads.push([[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]].map(p => p));
    }
    const cov = new Float32Array(W * H);
    for (let i = 0; i < quads.length; i += 2000) rasterize(quads.slice(i, i + 2000).map(q => (area(q) < 0 ? q.reverse() : q)), W, H, 2, cov);
    paint(cov, col);
  }
  fs.writeFileSync(file, png(img, W, H));
}
function area(q) { let a = 0; for (let i = 0; i < q.length; i++) { const p = q[i], n = q[(i + 1) % q.length]; a += p[0] * n[1] - n[0] * p[1]; } return a; }
function png(rgb, W, H) {
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) { raw[y * (W * 3 + 1)] = 0; Buffer.from(rgb.buffer, y * W * 3, W * 3).copy(raw, y * (W * 3 + 1) + 1); }
  const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td) >>> 0); return Buffer.concat([len, td, crc]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
let T; function crc32(b) { if (!T) { T = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; } } let c = 0xffffffff; for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8); return c ^ 0xffffffff; }
