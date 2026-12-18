// "Put my picture in it": a made-up test picture goes into a photo frame (window engraved on the back, or cut in),
// an ornament, a heart tag and a picture-outline shape. Checks each builds, keeps one piece, carries the picture
// into the SVG, and writes previews to /tmp/merge-preview/.
import fs from 'fs';
import { initText } from '../public/core/text.js';
import { mergePicture } from '../public/core/merge.js';
import { finishProject } from '../public/core/projects.js';
import { finishedLook } from '../public/core/finished.js';
import { photoFrame, fitShape } from '../public/core/frames.js';
import { circleD } from '../public/core/geom.js';

const here = new URL('.', import.meta.url).pathname;
const out = '/tmp/merge-preview/';
fs.mkdirSync(out, { recursive: true });
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
const words = async s => { const F = await T.font('alfa'); return { ds: T.shape(F, s, 50).d }; };
let Resvg = null;
try { ({ Resvg } = await import(process.env.RESVG || '/tmp/nm/node_modules/@resvg/resvg-js/index.js')); } catch { console.log('(no resvg: previews skipped)'); }
const png = (svg, file, w = 600) => { if (Resvg) fs.writeFileSync(out + file, new Resvg(svg, { fitTo: { mode: 'width', value: w }, background: 'white' }).render().asPng()); };

// test picture: a light background, a dark round face with two light eyes and a smile, and a soft shadow ramp
function testPic(w = 300, h = 240) {
  const g = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = 235 - 40 * (y / h);
    const dx = x - w / 2, dy = y - h / 2, r = Math.hypot(dx, dy);
    if (r < 90) v = 60 + 60 * (r / 90);
    if (Math.hypot(dx + 30, dy + 25) < 12 || Math.hypot(dx - 30, dy + 25) < 12) v = 240;
    if (r > 40 && r < 52 && dy > 10) v = 245;
    g[y * w + x] = v;
  }
  return { gray: g, w, h };
}
const pic = testPic();
let bad = 0;
const fail = m => { console.log('FAIL', m); bad++; };

function frameRaw() {
  const fr = photoFrame({ shape: 'rounded', photoW: 100, photoH: 150, border: 25, t: 3, slot: 3.2, kerf: 0.1 });
  const front = fr.parts.find(p => p.name === 'front'); front.eng = [];
  return { kind: 'project', parts: fr.parts, notes: [], warnings: [], sizeText: 'Frame', view: { kind: 'frame', project: 'frame', t: 3, frame: { win: front.cut.slice(front.cutUnion ? 0 : 1), box: { x0: 25, y0: 25, x1: 125, y1: 175 } } } };
}
const ornRaw = () => ({ kind: 'project', parts: [{ name: 'ornament', label: 'Ornament', w: 90, h: 90, cutUnion: [circleD(45, 45, 45), circleD(45, 0, 5)], cut: [circleD(45, 0, 2)], eng: [], hang: [45, 0] }], notes: [], warnings: [], view: { kind: 'flat', project: 'ornament', t: 3 } });
const heartRaw = () => ({ kind: 'project', parts: [{ name: 'tag', label: 'Heart tag', w: 100, h: 95, cut: fitShape('heart', 0, 0, 100, 95), eng: [], main: true }], notes: [], warnings: [], view: { kind: 'flat', project: 'tags', t: 3 } });

const cases = [
  ['frame-engrave', frameRaw, { mode: 'engrave', style: 'halftone' }],
  ['frame-lines', frameRaw, { mode: 'engrave', style: 'lines', text: await words('Our Family') }],
  ['frame-cut', frameRaw, { mode: 'cut' }],
  ['ornament-engrave', ornRaw, { mode: 'engrave', style: 'stipple', text: await words('Alqosh 2026') }],
  ['ornament-trace', ornRaw, { mode: 'engrave', style: 'trace', rot: 20, scale: 1.2, dx: 3 }],
  ['ornament-cut', ornRaw, { mode: 'cut', text: await words('Noel') }],
  ['heart-engrave', heartRaw, { mode: 'engrave', style: 'hatch' }],
  ['shape-ornament', ornRaw, { mode: 'shape', style: 'halftone', text: await words('Saleem') }],
  ['shape-heart', heartRaw, { mode: 'shape', style: 'trace' }],
];
for (const [name, mk, o] of cases) {
  const raw = mk();
  const before = JSON.stringify(raw.parts.map(p => p.cut)).length;
  mergePicture(raw, pic, o);
  let res;
  try { res = finishProject(raw, { bed: { w: 400, h: 400 } }); } catch (e) { fail(`${name}: ${e.message}`); continue; }
  const svg = res.sheets[0].svg;
  const pv = res.sheets.map(s => s.preview);
  const eng = pv.map(p => p.eng).join(''), score = pv.map(p => p.score).join(''), cut = pv.map(p => p.cut).join('');
  if (o.mode === 'cut') { if (JSON.stringify(raw.parts.map(p => p.cut)).length <= before) fail(`${name}: no cut lines added`); }
  else if ((eng + score).length < 200) fail(`${name}: no picture engraved`);
  if (o.mode === 'shape' && !raw.parts[0].label.includes('picture')) fail(`${name}: shape not made`);
  if (!cut) fail(`${name}: no cut`);
  fs.writeFileSync(out + name + '.svg', svg);
  png(svg, name + '.png');
  try { png(finishedLook(res).svg, name + '-look.png'); } catch (e) { fail(`${name} look: ${e.message}`); }
  console.log(name.padEnd(18), `eng ${eng.length} score ${score.length} cut ${cut.length}`, raw.warnings.join(' | '));
}
// shape mode is for flat pieces: a frame keeps its parts and gets a warning
{ const r = frameRaw(); const n = r.parts.length; mergePicture(r, pic, { mode: 'shape' }); if (r.parts.length !== n || !r.warnings.length) fail('shape on a frame should only warn'); }
// nothing to do without a picture
const r0 = ornRaw(); mergePicture(r0, null, {}); if (r0.parts[0].engExact) fail('merged without a picture');
console.log(bad ? `merge: ${bad} problem(s)` : 'merge: all good');
process.exit(bad ? 1 : 0);
