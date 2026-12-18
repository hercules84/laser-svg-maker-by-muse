// "3D illusion" line art for acrylic lamps: the outline of a shape plus lines that follow it inwards.
// Lit from below, thin engraved lines glow and the eye reads them as a solid, rounded object.
// Own method: rasterise the shape, measure each inside point's distance to the edge, keep thin bands.
import { rasterizePaths } from './geom.js';
import { fieldToMask, edt, not, blur } from './mask.js';
import { traceField, ringsToPath } from './trace.js';
import { bboxOf } from './text.js';

// ds: path strings in mm. Returns one path string (mm) of thin filled bands to engrave.
// style: 'rings' (lines follow the edge inwards), 'glow' (rings that get closer towards the middle),
//        'outline' (one line on the edge only)
export function illusionArt(ds, { style = 'rings', lines = 4, gapMM = 2.4, widthMM = 0.6, pxPerMM = 10 } = {}) {
  const b = bboxOf(ds); if (!b || b.w <= 0 || b.h <= 0) return '';
  const pad = 2, r = Math.min(pxPerMM, Math.sqrt(3e6 / ((b.w + 2 * pad) * (b.h + 2 * pad))));
  const W = Math.ceil((b.w + 2 * pad) * r), H = Math.ceil((b.h + 2 * pad) * r);
  const ox = b.x0 - pad, oy = b.y0 - pad;
  const inside = fieldToMask(rasterizePaths(ds, W, H, r, ox, oy, 2), 0.5);
  const d2 = edt(not(inside), W, H);
  // band centres, measured inwards from the edge (mm)
  const n = style === 'outline' ? 1 : Math.max(1, Math.min(12, lines | 0));
  const centres = [];
  let c = widthMM / 2;
  for (let k = 0; k < n; k++) { centres.push(c); c += style === 'glow' ? Math.max(widthMM * 1.8, gapMM * Math.pow(0.78, k)) : gapMM; }
  const hw = widthMM / 2;
  let f = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    if (!inside[i]) continue;
    const dm = Math.sqrt(d2[i]) / r;
    let best = Infinity;
    for (const cc of centres) { const e = Math.abs(dm - cc); if (e < best) best = e; }
    f[i] = Math.max(0, Math.min(1, 0.5 + (hw - best) * r));
  }
  f = blur(f, W, H, 0.6);
  return ringsToPath(traceField(f, W, H, 0.5), r, ox, oy, { tol: 0.03, minArea: 0.05 });
}

export const ILLUSION_STYLES = { rings: 'Lines that follow the edge', glow: 'Lines closer towards the middle', outline: 'Outline only' };
