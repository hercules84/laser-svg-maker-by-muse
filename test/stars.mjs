// Checks the 12 star sign constellations: inside the box, every star on a line, one connected piece when cut.
import fs from 'fs';
import { CONSTELLATIONS, constellationArt } from '../public/core/stars.js';
import { rasterizePaths } from '../public/core/geom.js';
import { bboxOf } from '../public/core/text.js';

const out = '/tmp/stars'; fs.mkdirSync(out, { recursive: true });
let bad = 0;
const fail = m => { console.log('FAIL', m); bad++; };
for (const key of Object.keys(CONSTELLATIONS)) {
  const c = CONSTELLATIONS[key];
  // graph: all stars used and connected
  const n = c.stars.length, adj = Array.from({ length: n }, () => []);
  for (const [i, j] of c.lines) { if (i >= n || j >= n) fail(`${key} line index`); adj[i].push(j); adj[j].push(i); }
  const seen = new Set([0]), st = [0];
  while (st.length) for (const v of adj[st.pop()]) if (!seen.has(v)) { seen.add(v); st.push(v); }
  if (seen.size !== n) fail(`${key}: only ${seen.size} of ${n} stars joined`);
  for (const style of ['cut', 'engrave']) for (const starKind of ['star', 'dot']) {
    const W = 120, H = 90, r = constellationArt(key, { w: W, h: H, style, starKind });
    const b = bboxOf(r.ds);
    if (!b || b.x0 < -0.01 || b.y0 < -0.01 || b.x1 > W + 0.01 || b.y1 > H + 0.01) fail(`${key} ${style} ${starKind} out of box ${JSON.stringify(b)}`);
    if (style === 'cut') {
      // raster union, count 8-connected pieces
      const px = 8, w = W * px, h = H * px, cov = rasterizePaths(r.ds, w, h, px, 0, 0, 1);
      const lab = new Int32Array(w * h); let comps = 0;
      for (let i = 0; i < w * h; i++) {
        if (cov[i] < 0.5 || lab[i]) continue;
        comps++; const q = [i]; lab[i] = comps;
        while (q.length) {
          const p = q.pop(), x = p % w, y = (p / w) | 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
            const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
            const qi = Y * w + X; if (!lab[qi] && cov[qi] >= 0.5) { lab[qi] = comps; q.push(qi); }
          }
        }
      }
      if (comps !== 1) fail(`${key} ${starKind}: ${comps} pieces when cut`);
      if (starKind === 'star') {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="none" stroke="#999" stroke-width="0.2"/>${r.ds.map(d => `<path d="${d}" fill="#f4d9b0" stroke="#e00" stroke-width="0.1"/>`).join('')}</svg>`;
        fs.writeFileSync(`${out}/${key}.svg`, svg);
      }
    }
  }
}
console.log(bad ? `stars: ${bad} problem(s)` : 'stars: all good');
process.exit(bad ? 1 : 0);
