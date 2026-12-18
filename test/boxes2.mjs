// node test/boxes2.mjs : checks every box style and writes previews to /tmp/boxes2/<style>.svg
import { mkdirSync, writeFileSync } from 'node:fs';
import { boxGen, BOX_STYLES, BOX_FRONTS } from '../public/core/boxes2.js';
import { bboxOf } from '../public/core/text.js';

mkdirSync('/tmp/boxes2', { recursive: true });
let bad = 0;
const runs = [...Object.keys(BOX_STYLES).map(s => [s, {}]), ...Object.keys(BOX_FRONTS).map(fr => ['drawer-' + fr, { style: 'drawer', front: fr }]),
  ['grid-2x2', { style: 'grid', grid: '2x2' }], ['grid-4x4', { style: 'grid', grid: '4x4', L: 200, W: 120 }], ['tea-9', { style: 'tea', cells: 9, W: 180 }],
  ['chest-6', { style: 'chest', drawers: 6, pull: 'finger', H: 200 }], ['chest-low', { style: 'chest', drawers: 6, H: 60 }], ['cards-2', { style: 'cards', decks: 2 }],
  ['watch-6', { style: 'watch', slots: 6, L: 280 }], ['wallorg-4x2', { style: 'wallorg', pockets: '4x2', H: 50 }], ['wine-thin', { style: 'wine', t: 4, L: 85, W: 85, H: 300 }]];
for (const [name, extra] of runs) {
  const r = boxGen({ style: extra.style || name, ...extra });
  let x = 5, out = '', H = 0, arts = 0;
  for (const p of r.parts) {
    const fail = m => { bad++; console.log(`FAIL ${name} ${p.name}: ${m}`); };
    if (!(p.w > 0 && p.h > 0)) fail('size');
    const lim = /^wine|^wallorg/.test(name) ? 395 : 300;
    if (p.w > lim || p.h > lim) fail(`bigger than ${lim}: ${p.w} x ${p.h}`);
    if (!p.cut?.length || p.cut.some(d => !d || !/Z$/.test(d))) fail('cut path');
    const b = bboxOf(p.cut);
    if (!b || b.x0 < -0.5 || b.y0 < -0.5 || b.x1 > p.w + 0.5 || b.y1 > p.h + 0.5) fail(`outside its box ${JSON.stringify(b && [b.x0, b.y0, b.x1, b.y1].map(v => +v.toFixed(2)))} vs ${p.w} x ${p.h}`);
    if (p.artRect) { arts++; const a = p.artRect; if (!(a.x0 >= 0 && a.y0 >= 0 && a.x1 <= p.w && a.y1 <= p.h && a.x1 - a.x0 > 10 && a.y1 - a.y0 > 8)) fail('artRect ' + JSON.stringify(a)); }
    out += `<g transform="translate(${x} 5)"><rect width="${p.w}" height="${p.h}" fill="none" stroke="#ccc" stroke-width="0.2"/>` +
      `<path d="${p.cut.join('')}" fill="#f3e2c4" fill-rule="evenodd" stroke="red" stroke-width="0.3"/>` +
      (p.eng?.length ? `<path d="${p.eng.join('')}" fill="black" fill-rule="nonzero"/>` : '') +
      (p.score?.length ? `<path d="${p.score.join('')}" fill="none" stroke="blue" stroke-width="0.2"/>` : '') +
      (p.artRect ? `<rect x="${p.artRect.x0}" y="${p.artRect.y0}" width="${p.artRect.x1 - p.artRect.x0}" height="${p.artRect.y1 - p.artRect.y0}" fill="none" stroke="green" stroke-width="0.4" stroke-dasharray="2"/>` : '') +
      `<text y="${p.h + 6}" font-size="4">${p.name}</text></g>`;
    x += p.w + 8; H = Math.max(H, p.h);
  }
  if (arts !== 1) { bad++; console.log(`FAIL ${name}: ${arts} parts with artRect`); }
  writeFileSync(`/tmp/boxes2/${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="${x * 3}" height="${(H + 20) * 3}" viewBox="0 0 ${x} ${H + 20}"><rect width="100%" height="100%" fill="white"/>${out}</svg>`);
  console.log(`${name}: ${r.parts.length} parts, outer ${r.outer.join(' x ')}`);
}
console.log(bad ? `${bad} problems` : 'all box styles OK');
process.exit(bad ? 1 : 0);
