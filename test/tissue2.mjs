// Checks every new tissue box style: parts inside their boxes, fit the bed, pattern holes keep their margins and bridges.
import fs from 'fs';
import { TISSUE_STYLES, TISSUE_PATTERNS, TISSUE_THEMES, TISSUE_ANIMALS, tissueBox2 } from '../public/core/tissue2.js';
import { bboxOf } from '../public/core/text.js';
import { parsePath, flatten } from '../public/core/geom.js';

const out = '/tmp/tissue2'; fs.mkdirSync(out, { recursive: true });
let bad = 0;
const fail = m => { console.log('FAIL', m); bad++; };
const rings = d => flatten(parsePath(d), 0.05);
function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1e-12;
  const u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
  return Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy);
}
function ringDist(A, B) {
  let m = Infinity;
  for (const p of A) for (let i = 0; i < B.length; i++) { const d = segDist(p, B[i], B[(i + 1) % B.length]); if (d < m) m = d; }
  for (const p of B) for (let i = 0; i < A.length; i++) { const d = segDist(p, A[i], A[(i + 1) % A.length]); if (d < m) m = d; }
  return m;
}

const runs = [];
for (const style of Object.keys(TISSUE_STYLES)) runs.push({ style });
for (const pattern of Object.keys(TISSUE_PATTERNS)) runs.push({ style: 'pattern', pattern }, { style: 'napkin', pattern });
for (const pattern of ['diamond', 'stars', 'snowflake']) runs.push({ style: 'hextower', pattern, L: 125 });
for (const theme of Object.keys(TISSUE_THEMES)) runs.push({ style: 'theme', theme, L: 230 });
runs.push({ style: 'mandala', t: 4 }, { style: 'desk', L: 230, H: 100 }, { style: 'clinic', t: 4 }, { style: 'sleeve', t: 2 });
for (const animal of Object.keys(TISSUE_ANIMALS)) runs.push({ style: 'animal', animal }, { style: 'animal', animal, L: 160, Wd: 130, H: 140, t: 4 });
for (const pattern of ['floral', 'celtic', 'mandala', 'botanical', 'geometric', 'swirl']) runs.push({ style: 'oval', pattern }, { style: 'openbottom', pattern });
runs.push({ style: 'oval', pattern: 'lattice', L: 120, Wd: 120, H: 132 }, { style: 'openbottom', L: 200, Wd: 110, H: 70, pattern: 'hex' });
runs.push({ style: 'cube', t: 4 }, { style: 'pattern', L: 200, Wd: 110, H: 80, pattern: 'hex' });

for (const opt of runs) {
  const r = tissueBox2(opt), tag = JSON.stringify(opt);
  if (!r.parts.length) fail(`${tag} no parts`);
  if (r.parts.filter(p => p.artRect).length !== 1) fail(`${tag} needs exactly one artRect`);
  for (const p of r.parts) {
    if (!(p.w > 0 && p.h > 0)) fail(`${tag} ${p.name} size`);
    if (p.w > 300 || p.h > 300) fail(`${tag} ${p.name} ${p.w} x ${p.h} too big for 300 x 300`);
    const b = bboxOf(p.cut);
    if (!b || b.x0 < -0.2 || b.y0 < -0.2 || b.x1 > p.w + 0.2 || b.y1 > p.h + 0.2) fail(`${tag} ${p.name} cut outside its box ${JSON.stringify(b)}`);
    if (p.themeRect) { const a = p.themeRect; if (!(TISSUE_THEMES[p.theme] && a.x1 > a.x0 + 20 && a.y1 > a.y0 + 20 && a.x0 >= 0 && a.y0 >= 0 && a.x1 <= p.w && a.y1 <= p.h)) fail(`${tag} ${p.name} bad themeRect`); }
    if (p.artRect) { const a = p.artRect; if (!(a.x1 > a.x0 + 10 && a.y1 > a.y0 + 10 && a.x0 >= 0 && a.y0 >= 0 && a.x1 <= p.w && a.y1 <= p.h)) fail(`${tag} ${p.name} bad artRect ${JSON.stringify(a)}`); }
    for (const d of [...p.cut, ...(p.score || [])]) if (!/^M/.test(d) || /NaN|Infinity/.test(d)) fail(`${tag} ${p.name} bad path`);
    // pattern holes: margin from the edges and bridges between holes
    const holes = p.cut.slice(1).map(rings).map(rs => rs[0]).filter(Boolean);
    const isPattern = holes.length > 4 && !p.joints;
    if (isPattern) {
      const t = opt.t || 3, M = 8 - 0.1;
      for (const h of holes) {
        const hb = bboxOf([`M${h.map(q => q.join(' ')).join('L')}Z`]);
        const topM = p.name.startsWith('side') ? 0 : t;
        if (hb.x0 < t + M - 0.2 && !p.name.startsWith('side')) fail(`${tag} ${p.name} hole too near the left edge (${hb.x0.toFixed(2)})`);
        if (hb.x1 > p.w - t - M + 0.2 && !p.name.startsWith('side')) fail(`${tag} ${p.name} hole too near the right edge`);
        if (hb.y0 < topM + M - 0.2) fail(`${tag} ${p.name} hole too near the top (${hb.y0.toFixed(2)})`);
        if (hb.y1 > p.h - M + 0.2 - (p.name.startsWith('side') ? 3 : 0)) fail(`${tag} ${p.name} hole too near the bottom`);
      }
      // bridges (only neighbours need checking)
      const bbs = holes.map(h => bboxOf([`M${h.map(q => q.join(' ')).join('L')}Z`]));
      let minB = Infinity;
      for (let i = 0; i < holes.length; i++) for (let j = i + 1; j < holes.length; j++) {
        const a = bbs[i], c = bbs[j];
        if (a.x0 > c.x1 + 6 || c.x0 > a.x1 + 6 || a.y0 > c.y1 + 6 || c.y0 > a.y1 + 6) continue;
        minB = Math.min(minB, ringDist(holes[i], holes[j]));
      }
      if (minB < 2.5) fail(`${tag} ${p.name} bridge only ${minB.toFixed(2)} mm`);
      if (opt.pattern && p.name === 'back') console.log(`  ${opt.style} ${opt.pattern}: ${holes.length} holes on the back, thinnest bridge ${minB.toFixed(2)} mm`);
    }
  }
  // preview: parts in a row
  if (!opt.t && !opt.L) {
    let x = 0; const gap = 8, H = Math.max(...r.parts.map(p => p.h));
    const g = r.parts.map(p => { const s = `<g transform="translate(${x} 0)">${p.cut.map(d => `<path d="${d}" fill="none" stroke="#e00" stroke-width="0.2"/>`).join('')}${(p.score || []).map(d => `<path d="${d}" fill="none" stroke="#00f" stroke-width="0.2"/>`).join('')}</g>`; x += p.w + gap; return s; }).join('');
    fs.writeFileSync(`${out}/${opt.style}${opt.pattern ? '-' + opt.pattern : ''}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="${x}mm" height="${H}mm" viewBox="0 0 ${x} ${H}">${g}</svg>`);
  }
}
console.log(bad ? `tissue2: ${bad} problem(s)` : 'tissue2: all good');
process.exit(bad ? 1 : 0);
