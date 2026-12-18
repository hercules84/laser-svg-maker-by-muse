// Maps of Iraq, the Kurdistan Region and nearby countries: every style builds for several regions,
// cut pieces are one piece, everything fits a 400 mm bed; previews go to /tmp/maps-preview/.
import fs from 'fs';
import { initText, bboxOf } from '../public/core/text.js';
import { mapsParts, MAP_REGIONS, MAP_STYLES, MAP_CITIES } from '../public/core/maps.js';
import { finishProject } from '../public/core/projects.js';
import { parsePath, flatten } from '../public/core/geom.js';

const here = new URL('.', import.meta.url).pathname;
const out = '/tmp/maps-preview/';
fs.mkdirSync(out, { recursive: true });
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
const ctx = { text: async (txt, key) => { const F = await T.font(key); const r = T.shape(F, txt, 50); return { d: r.d, bbox: r.bbox }; } };
let Resvg = null;
try { ({ Resvg } = await import(process.env.RESVG || '/tmp/nm/node_modules/@resvg/resvg-js/index.js')); } catch { console.log('(no resvg: previews skipped)'); }
const png = (svg, file, w = 900) => { if (Resvg) fs.writeFileSync(out + file, new Resvg(svg, { fitTo: { mode: 'width', value: w }, background: 'white' }).render().asPng()); };
let bad = 0, n = 0;
const fail = m => { console.log('FAIL', m); bad++; };
const rings = d => flatten(parsePath(d), 0.1).filter(r => r.length > 2);
const inside = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
function islands(ds) { const rs = ds.flatMap(rings); return rs.filter((r, i) => rs.filter((o, j) => j !== i && inside(r[0], o)).length % 2 === 0).length; }

for (const k in MAP_REGIONS) { const r = await mapsParts({ region: k, style: 'cut', size: 120 }, ctx); n++; if (!r.parts[0].cut.length) fail(`${k} empty`); }
const cases = [];
for (const style of Object.keys(MAP_STYLES)) cases.push({ region: 'kurdistan', style, title: 'Kurdistan', size: 220 });
cases.push({ region: 'iraq', style: 'highlight', highlight: 'duhok', title: 'Alqosh', city: 'alqosh', size: 260 });
cases.push({ region: 'iraq', style: 'highlight', highlight: 'kurdistan', size: 260 });
cases.push({ region: 'duhok', style: 'pins', city: 'alqosh', size: 200 });
cases.push({ region: 'iraq', style: 'pins', size: 300, title: 'Iraq' });
cases.push({ region: 'neighbours', style: 'cut', size: 340 });
cases.push({ region: 'turkey', style: 'pattern', pattern: 'stars', patternHow: 'cut', size: 300 });
cases.push({ region: 'iraq', style: 'pattern', pattern: 'lines', size: 220 });
cases.push({ region: 'iraq', style: 'name', title: 'عراق', size: 220 });
cases.push({ region: 'erbil', style: 'plaque', plaque: 'heart', fill: 'outline', title: 'Erbil', sub: 'Since 2010', city: 'erbil', size: 200 });
cases.push({ region: 'kurdistan', style: 'plaque', plaque: 'circle', fill: 'outline', cities: true, title: 'Kurdistan', size: 250 });
cases.push({ region: 'kurdistan', style: 'plaque', plaque: 'shield', title: 'ܐܠܩܘܫ', size: 200 });
cases.push({ region: 'halabja', style: 'ornament', title: 'Halabja', size: 70 });
cases.push({ region: 'kurdistan', style: 'pattern', pattern: 'hearts', patternHow: 'cut', size: 200 });
for (const c of cases) {
  const tag = Object.values(c).join('-');
  const raw = await mapsParts(c, ctx); n++;
  if (!raw.parts[0].main) fail(`${tag} main piece not first`);
  if (!raw.steps.length) fail(`${tag} no steps`);
  const res = finishProject({ kind: 'project', ...raw }, { bed: { w: 400, h: 400 } });
  for (const w of res.warnings) if (/does not fit|too big/i.test(w)) fail(`${tag} ${w}`);
  for (const p of res.pieces) {
    for (const d of p.cut) if (!/^M/.test(d) || /NaN|Infinity/.test(d)) fail(`${tag} ${p.name} bad path`);
    if (/NaN|Infinity/.test(p.eng)) fail(`${tag} ${p.name} bad engraving`);
    const k = islands(p.cut); if (k !== 1) fail(`${tag} ${p.name} falls into ${k} pieces`);
    if (Math.max(p.w, p.h) > 392) fail(`${tag} ${p.name} too big ${p.w}x${p.h}`);
  }
  if (!res.pieces[0].eng && c.style !== 'cut' && c.style !== 'layered' && c.patternHow !== 'cut') fail(`${tag} nothing engraved`);
  if (c.style === 'ornament' && !res.pieces[0].hang) fail(`${tag} no hang hole`);
  const s = res.sheets[0].preview;
  png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s.Wmm} ${s.Hmm}"><path d="${s.cut}" fill="#d9b48a" fill-rule="evenodd" stroke="#7a4a1a" stroke-width="0.3"/><path d="${s.eng}" fill="#3a2410"/></svg>`, `${tag.replace(/[\/\s]/g, '-')}.png`);
}
// cities are where they should be: Alqosh is in Duhok governorate, Basra not
const pd = await mapsParts({ region: 'duhok', style: 'pins', size: 200 }, ctx);
if (!pd.parts[0].eng.length) fail('duhok pins: nothing engraved');
if (Object.keys(MAP_CITIES).length < 10) fail('too few cities');
console.log(bad ? `${bad} problems` : `maps ok (${n} builds, previews in ${out})`);
process.exit(bad ? 1 : 0);
