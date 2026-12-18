// node test/jewel.mjs : checks every jewelry/keepsake box style and writes previews to /tmp/jewel/<style>.svg
// (and .png when RESVG points at @resvg/resvg-js)
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { jewelGen, JEWEL_STYLES, JEWEL_LIDS } from '../public/core/jewel.js';
import { bboxOf } from '../public/core/text.js';

mkdirSync('/tmp/jewel', { recursive: true });
let Resvg = null;
try { if (process.env.RESVG) Resvg = createRequire(import.meta.url)(process.env.RESVG).Resvg; } catch { }
let bad = 0;
const runs = [...Object.keys(JEWEL_STYLES).filter(s => s !== 'keepsake').map(s => [s, {}]), ...Object.keys(JEWEL_LIDS).map(l => ['keepsake-' + l, { style: 'keepsake', lidArt: l }]),
  ['ring-big', { style: 'ring', L: 60, W: 50, H: 30, rings: 3 }], ['money-small', { style: 'money', L: 80, W: 60, H: 50 }], ['baby-big', { style: 'baby', L: 140, H: 60 }],
  ['mirror-rect-small', { style: 'mirror', mirror: 'rect', mirrorSize: 'small' }], ['mirror-large', { style: 'mirror', mirrorSize: 'large', L: 100, W: 80 }], ['bracelet-big', { style: 'bracelet', L: 180, H: 80 }], ['organizer-small', { style: 'organizer', L: 120, W: 90 }]];
const ok = a => a && a.x0 >= -0.01 && a.x1 - a.x0 > 10 && a.y1 - a.y0 > 8;
for (const [name, extra] of runs) {
  const r = jewelGen({ style: extra.style || name, ...extra });
  let x = 5, y = 5, rowH = 0, out = '', W = 0, arts = 0;
  for (const p of r.parts) {
    const fail = m => { bad++; console.log(`FAIL ${name} ${p.name}: ${m}`); };
    if (!(p.w > 0 && p.h > 0)) fail('size');
    if (p.w > 390 || p.h > 390) fail(`bigger than the 400 bed: ${p.w} x ${p.h}`);
    if (!p.cut?.length || p.cut.some((d, i) => !d || (!/Z$/.test(d) && !(p.name.startsWith('wall-') && i > 0)))) fail('cut path');
    if (p.cut.some(d => /NaN/.test(d)) || p.eng.some(d => /NaN/.test(d))) fail('NaN in a path');
    const b = bboxOf(p.cut);
    if (!b || b.x0 < -0.5 || b.y0 < -0.5 || b.x1 > p.w + 0.5 || b.y1 > p.h + 0.5) fail(`outside its box ${JSON.stringify(b && [b.x0, b.y0, b.x1, b.y1].map(v => +v.toFixed(2)))} vs ${p.w} x ${p.h}`);
    if (p.eng.length) { const e = bboxOf(p.eng); if (!e || e.x0 < 0 || e.y0 < 0 || e.x1 > p.w || e.y1 > p.h) fail('engraving outside the part'); }
    for (const key of ['artRect', 'artMore']) if (p[key]) { if (key === 'artRect') arts++; const a = p[key]; if (!(ok(a) && a.y0 >= 0 && a.x1 <= p.w && a.y1 <= p.h)) fail(key + ' ' + JSON.stringify(a)); }
    if (x + p.w > 420) { x = 5; y += rowH + 10; rowH = 0; }
    out += `<g transform="translate(${x} ${y})"><rect width="${p.w}" height="${p.h}" fill="none" stroke="#ccc" stroke-width="0.2"/>` +
      `<path d="${p.cut.join('')}" fill="#f3e2c4" fill-rule="evenodd" stroke="red" stroke-width="0.3"/>` +
      (p.eng?.length ? `<path d="${p.eng.join('')}" fill="#6b3d17" fill-rule="nonzero"/>` : '') +
      (p.score?.length ? `<path d="${p.score.join('')}" fill="none" stroke="blue" stroke-width="0.25"/>` : '') +
      ['artRect', 'artMore'].map(k => p[k] ? `<rect x="${p[k].x0}" y="${p[k].y0}" width="${p[k].x1 - p[k].x0}" height="${p[k].y1 - p[k].y0}" fill="none" stroke="green" stroke-width="0.4" stroke-dasharray="2"/>` : '').join('') +
      `<text y="${p.h + 5}" font-size="4">${p.name}</text></g>`;
    x += p.w + 8; rowH = Math.max(rowH, p.h); W = Math.max(W, x);
  }
  if (arts !== 1) { bad++; console.log(`FAIL ${name}: ${arts} parts with artRect`); }
  const H = y + rowH + 10, svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 3}" height="${H * 3}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="white"/>${out}</svg>`;
  writeFileSync(`/tmp/jewel/${name}.svg`, svg);
  if (Resvg) writeFileSync(`/tmp/jewel/${name}.png`, new Resvg(svg, { fitTo: { mode: 'width', value: 1400 } }).render().asPng());
  console.log(`${name}: ${r.parts.length} parts, outer ${r.outer.join(' x ')}`);
}
console.log(bad ? `${bad} problems` : 'all jewelry box styles OK');
process.exit(bad ? 1 : 0);
