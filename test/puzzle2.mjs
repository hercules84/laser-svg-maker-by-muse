// Photo puzzle in a frame tray and photo standees, made from a generated test picture (no real photos).
// Checks the pieces, the open puzzle lines, the engraved photo, the standee outline with its tab, the base slot,
// the backdrop with its feet, the sample drawings without a photo, and writes previews to /tmp/puzzle2-preview/.
import fs from 'fs';
import { initText } from '../public/core/text.js';
import { photo2Parts, subjectMask } from '../public/core/photo2.js';
import { finishProject } from '../public/core/projects.js';
import { finishedLook, closedOnly } from '../public/core/finished.js';
import { bboxOf } from '../public/core/text.js';

const here = new URL('.', import.meta.url).pathname;
const out = '/tmp/puzzle2-preview/';
fs.mkdirSync(out, { recursive: true });
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
const ctx = { text: async (s, k) => T.shape(await T.font(k || 'alfa'), s, 50) };
let Resvg = null;
try { ({ Resvg } = await import(process.env.RESVG || '/tmp/nm/node_modules/@resvg/resvg-js/index.js')); } catch { console.log('(no resvg: previews skipped)'); }
const png = (svg, file, w = 700) => { if (Resvg) fs.writeFileSync(out + file, new Resvg(svg, { fitTo: { mode: 'width', value: w }, background: 'white' }).render().asPng()); };
let bad = 0;
const ok = (c, m) => { if (!c) { console.log('FAIL', m); bad++; } };

// test picture: a pale blue background, a dark figure (head, body, two legs) standing on the bottom edge, a light face
function testPic(w = 240, h = 320) {
  const rgba = new Uint8ClampedArray(w * h * 4), gray = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let c = [200, 220, 245];
    const u = x - w / 2, v = y;
    const head = Math.hypot(u, v - 70) < 34, body = v > 100 && v < 230 && Math.abs(u) < 55 - (v - 100) * 0.05;
    const legs = v >= 230 && v < h - 4 && Math.abs(u) < 45 && Math.abs(u) > 6;
    if (head) c = Math.hypot(u, v - 70) < 22 ? [230, 190, 160] : [60, 40, 30];
    if (body) c = [90, 30, 40];
    if (legs) c = [40, 40, 70];
    const k = y * w + x;
    rgba.set([c[0], c[1], c[2], 255], 4 * k);
    gray[k] = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  }
  return { gray, rgba, w, h };
}
const pic = testPic();
const opts = (o = {}) => ({ bed: { w: 400, h: 400 }, ...o });
const nOpen = d => (String(d).match(/M[^M]*/g) || []).filter(p => !/[Zz]\s*$/.test(p)).length;

// 1. puzzle with the photo
{
  const t0 = Date.now();
  const raw = await photo2Parts({ kind: 'puzzle', W: 200, rows: 4, cols: 5, names: 'Saleem & Maria', words: 'Our family', date: '14.12.2026', border: 'hearts', font: 'greatvibes', font2: 'cinzel' }, ctx, pic);
  const names = raw.parts.map(p => p.name);
  ok(['tray-front', 'tray-back', 'puzzle', 'easel-front', 'easel-leg'].every(n => names.includes(n)), 'puzzle parts: ' + names);
  const pz = raw.parts.find(p => p.name === 'puzzle'), fr = raw.parts.find(p => p.name === 'tray-front');
  ok(Math.abs(pz.h / pz.w - pic.h / pic.w) < 0.02, 'puzzle keeps the photo shape ' + pz.w + 'x' + pz.h);
  ok(nOpen(pz.cut[1]) === 3 + 4, 'puzzle has 3 + 4 inside lines, open: ' + nOpen(pz.cut[1]));
  ok(pz.engExact?.[0]?.length > 2000, 'photo engraved on the puzzle');
  ok(fr.eng.length >= 10, 'tray has names, words, date and a border: ' + fr.eng.length);
  ok(fr.w > pz.w + 30 && fr.h > pz.h + 40, 'tray is bigger than the puzzle');
  const res = finishProject({ kind: 'project', ...raw }, opts());
  ok(res.pieces.length === 5, 'five pieces after finishing');
  const P = res.pieces.find(p => p.name === 'puzzle');
  const win = bboxOf([res.pieces.find(p => p.name === 'tray-front').cut[1]]);
  ok(win.w > P.w && win.w - P.w < 1.5 && win.h > P.h && win.h - P.h < 1.5, `puzzle fits the window ${win.w.toFixed(1)} vs ${P.w}`);
  for (const sh of res.sheets) ok(nOpen(sh.preview.piece) === 0, 'sheet preview piece has only closed outlines');
  ok(nOpen(closedOnly(pz.cut.join(''))) === 0 && closedOnly(pz.cut.join('')).length > 10, 'closedOnly keeps the outline only');
  ok(/stroke="#ff0000"/.test(res.sheets[0].svg) && /id="engrave"/.test(res.sheets[0].svg), 'laser SVG has cut and engrave');
  const look = finishedLook(res, {});
  ok(look.svg.includes('<svg') && look.svg.length > 20000, 'finished look of the puzzle in its tray');
  png(look.svg, 'puzzle-look.png'); res.sheets.forEach((s, i) => png(s.svg, `puzzle-sheet${i + 1}.png`));
  console.log('puzzle', Date.now() - t0, 'ms,', res.sheets.length, 'sheets');
}
// 2. puzzle without a photo, stars, no easel
{
  const raw = await photo2Parts({ kind: 'puzzle', border: 'stars', easel: false, rows: 3, cols: 3, names: 'Lucy' }, ctx, null);
  ok(raw.parts.length === 3, 'no easel: three parts');
  ok(raw.notes.some(n => /Picture tab/.test(n)), 'friendly note without a photo');
  ok(raw.parts.find(p => p.name === 'puzzle').engExact[0].length > 500, 'sample drawing engraved');
  const tiny = await photo2Parts({ kind: 'puzzle', rows: 12, cols: 14, W: 150 }, ctx, pic);
  ok(tiny.warnings.some(w => /small/.test(w)), 'warns about small pieces');
}
// 3. standee with a backdrop
{
  const t0 = Date.now();
  const m = subjectMask(pic, 40);
  const cnt = m.reduce((a, b) => a + b, 0);
  ok(cnt > 0.15 * pic.w * pic.h && cnt < 0.6 * pic.w * pic.h, 'subject found in the test picture: ' + cnt);
  const raw = await photo2Parts({ kind: 'standee', H: 150, name: 'Lucy', scene: 'castle', font: 'lobster', t: 3 }, ctx, pic);
  ok(!raw.message, 'standee built: ' + raw.message);
  const names = raw.parts.map(p => p.name);
  ok(['standee', 'standee-base', 'backdrop', 'backdrop-foot-1', 'backdrop-foot-2'].every(n => names.includes(n)), 'standee parts: ' + names);
  const res = finishProject({ kind: 'project', ...raw }, opts());
  const st = res.pieces.find(p => p.name === 'standee'), base = res.pieces.find(p => p.name === 'standee-base');
  const sb = bboxOf(st.cut);
  ok(st.cut.length >= 1 && st.cut[0].length > 200, 'standee outline cut');
  ok(sb.h > 148 && sb.h < 160, 'standee height about 150 + tab: ' + sb.h.toFixed(1));
  ok(st.eng.length > 1000, 'photo engraved on the standee');
  ok(base.cut.length === 2 && base.eng.length > 100, 'base has a slot and a name');
  const slot = bboxOf([base.cut[1]]);
  ok(Math.abs(slot.h - 3.2) < 0.05, 'base slot fits the material: ' + slot.h);
  // the tab: the narrow strip at the very bottom of the standee is as wide as the base slot
  const raw2 = raw.parts.find(p => p.name === 'standee'), tab = bboxOf([raw2.cutUnion[1]]);
  ok(Math.abs(tab.w + 0.2 - slot.w) < 0.05, `tab ${tab.w.toFixed(1)} fits slot ${slot.w.toFixed(1)}`);
  const bd = res.pieces.find(p => p.name === 'backdrop');
  ok(bd.eng.length > 200 && bboxOf(bd.cut).h > 150, 'backdrop with a castle');
  const look = finishedLook(res, {});
  ok(look.svg.length > 20000, 'finished look of the standee and backdrop');
  png(look.svg, 'standee-look.png'); res.sheets.forEach((s, i) => png(s.svg, `standee-sheet${i + 1}.png`));
  for (const sc of ['house', 'trees']) {
    const r = await photo2Parts({ kind: 'standee', scene: sc, style: 'trace' }, ctx, pic);
    ok(r.parts.find(p => p.name === 'backdrop').eng.length >= 2, sc + ' backdrop');
    png(finishedLook(finishProject({ kind: 'project', ...r }, opts()), {}).svg, `standee-${sc}.png`, 500);
  }
  console.log('standee', Date.now() - t0, 'ms');
}
// 4. standee without a photo, and a photo with nothing in it
{
  const raw = await photo2Parts({ kind: 'standee', scene: 'none', name: 'Max' }, ctx, null);
  ok(!raw.message && raw.parts.length === 2, 'sample standee and base');
  ok(raw.notes.some(n => /Picture tab/.test(n)), 'friendly note for the standee');
  const plain = { gray: new Float32Array(100 * 100).fill(200), rgba: new Uint8ClampedArray(100 * 100 * 4).fill(200), w: 100, h: 100 };
  const r2 = await photo2Parts({ kind: 'standee' }, ctx, plain);
  ok(r2.message && /No person/.test(r2.message), 'empty photo gives a message');
}
console.log(bad ? `puzzle2: ${bad} failed` : 'puzzle2: all good');
process.exit(bad ? 1 : 0);
