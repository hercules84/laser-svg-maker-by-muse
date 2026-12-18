// Builds every gift (guitar box, basket, handbag, purse, ring calendar, desk calendar) and the calendars in all six
// languages; checks each part fits the bed, is one piece (the nested ring set: its pieces), has no wood link under
// 2 mm, that slots are t + kerf wide, and renders previews into /tmp/gifts-preview/.
import fs from 'fs';
import { initText, bboxOf } from '../public/core/text.js';
import { giftParts, GIFT_KINDS, GIFT_MOTIFS, CAL_LANGS } from '../public/core/gifts.js';
import { finishProject } from '../public/core/projects.js';
import { rasterizePaths, parsePath } from '../public/core/geom.js';
import { fieldToMask, components, open } from '../public/core/mask.js';
import { renderPNG } from './render.mjs';

const here = new URL('.', import.meta.url).pathname;
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
const ctx = { text: async (s, k) => { const r = T.shape(await T.font(k || 'lobster'), s, 50); return { d: r.d, bbox: r.bbox }; } };
const out = process.env.OUT || '/tmp/gifts-preview/'; fs.mkdirSync(out, { recursive: true });
const only = process.argv[2] || '';
let bad = 0;

function mask(d, b) {
  const res = Math.min(8, Math.sqrt(3e6 / ((b.w + 4) * (b.h + 4))));
  const W = Math.ceil((b.w + 4) * res), H = Math.ceil((b.h + 4) * res);
  return { m: fieldToMask(rasterizePaths([d], W, H, res, b.x0 - 2, b.y0 - 2, 2), 0.5), W, H, res };
}
function checkPart(p, t, kerf) {
  const msgs = [];
  const closed = p.cut.filter(d => /Z\s*$/i.test(d.trim()) || (d.match(/M/g) || []).length > 1);
  const d = closed.join('');
  const b = bboxOf([d]);
  if (!b) return ['empty'];
  if (b.w > 390 || b.h > 390) msgs.push(`too big ${b.w.toFixed(0)}x${b.h.toFixed(0)}`);
  const { m, W, H, res } = mask(d, b);
  const c = components(m, W, H), big = c.areas.filter((a, i) => i && a > 6 * res * res).length;
  if (p.nested ? big !== p.nested : c.n !== 1) msgs.push(`${p.nested ? big : c.n} pieces${p.nested ? ` (want ${p.nested})` : ''}`);
  if (!p.nested) {
    const n2 = components(open(m, W, H, 0.95 * res), W, H);
    const nb = n2.areas.filter((a, i) => i && a > 4 * res * res).length;
    if (nb > 1) msgs.push(`thin link (<2 mm) splits it into ${nb}`);
  }
  // rectangular holes about t wide are slots: they must be exactly t + kerf
  for (const s of p.cut.slice(1)) {
    const cmds = parsePath(s);
    if (cmds.length !== 5 || cmds.some((q, i) => i && i < 4 && q[0] !== 'L')) continue;
    const pts = cmds.slice(0, 4).map(q => [q[1], q[2]]);
    const sides = [0, 1].map(i => Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]));
    const w = Math.min(...sides);
    if (Math.abs(w - t) < 0.6 && Math.abs(w - (t + kerf)) > 0.02) msgs.push(`slot ${w.toFixed(2)} mm wide, want ${t + kerf}`);
  }
  return msgs;
}
// the test renderer drops two-point paths: draw open lines (hinges, strings) as thin there-and-back paths
const showLines = d => (d || '').replace(/M(-?[\d.]+)[ ,](-?[\d.]+)L(-?[\d.]+)[ ,](-?[\d.]+)(?=M|$)/g, 'M$1 $2L$3 $4L$1 $2');
function run(tag, raw, ms, o) {
  const msgs = raw.parts.flatMap(p => checkPart(p, o.t || 3, o.kerf ?? 0.1).map(m => `${p.name}: ${m}`));
  if (!raw.parts[0].main) msgs.push('first part not main');
  if (!raw.sizeText || !raw.steps?.length || !raw.notes?.length) msgs.push('missing text');
  const res = finishProject(raw, { bed: { w: 400, h: 400 } });
  if (!res.sheets.length) msgs.push('no sheet');
  if (res.warnings?.length) msgs.push('warnings: ' + res.warnings.join(' / '));
  if (msgs.length) { bad++; console.log('FAIL', tag, msgs.join('; ')); }
  else console.log('ok  ', tag.padEnd(22), raw.sizeText, `| ${raw.parts.length} parts on ${res.sheets.length} sheet(s) | ${ms} ms`);
  res.sheets.forEach((s, i) => renderPNG({ ...s.preview, cut: showLines(s.preview.cut), score: showLines(s.preview.score) }, `${out}${tag}${res.sheets.length > 1 ? '_' + (i + 1) : ''}.png`, 2.2));
  return res;
}
const cases = [];
for (const kind of Object.keys(GIFT_KINDS)) cases.push([kind, { kind }]);
cases.push(['guitar-named', { kind: 'guitar', name: 'Saleem', words: 'Saleem', size: 380 }], ['guitar-small', { kind: 'guitar', size: 200, t: 4 }]);
cases.push(['basket-named', { kind: 'basket', name: 'Mariam', size: 280 }], ['basket-small', { kind: 'basket', size: 130 }]);
cases.push(['handbag-named', { kind: 'handbag', name: 'Sara', size: 300 }], ['purse-named', { kind: 'purse', name: 'Lina', size: 260 }]);
for (const lang of Object.keys(CAL_LANGS)) {
  cases.push([`ringcal-${lang}`, { kind: 'ringcal', lang, words: lang === 'ar' ? 'عائلتي' : lang === 'syr' ? 'ܫܠܡܐ' : 'Family' }]);
  cases.push([`deskcal-${lang}`, { kind: 'deskcal', lang, year: 2027, words: lang === 'fr' ? 'Bonne année' : lang === 'ar' ? 'سنة سعيدة' : lang === 'tr' ? 'Mutlu Yıllar' : 'Happy 2027', name: 'Saleem' }]);
}
cases.push(['ringcal-ku-own', { kind: 'ringcal', lang: 'ku', months: '1\n2\n3\n4\n5\n6\n7\n8\n9\n10\n11\n12', size: 300 }]);
for (const [tag, o] of cases) {
  if (only && !tag.includes(only)) continue;
  const t0 = Date.now();
  let raw;
  try { raw = await giftParts(o, ctx); } catch (e) { bad++; console.log('FAIL', tag, e.stack); continue; }
  run(tag, raw, Date.now() - t0, o);
  if (/cal/.test(tag) && !raw.parts.some(p => p.eng?.length)) { bad++; console.log('FAIL no engraving', tag); }
}
if (!only || only === 'motifs') {
  const keys = Object.keys(GIFT_MOTIFS), pv = { Wmm: 4 * 110, Hmm: Math.ceil(keys.length / 4) * 130, piece: '', cut: '' };
  keys.forEach((k, i) => {
    const m = GIFT_MOTIFS[k], d = m.d.join('');
    if (!d || m.group !== 'gifts') { bad++; console.log('FAIL motif', k); }
    const x = (i % 4) * 110 + 5, y = Math.floor(i / 4) * 130 + 5;
    const pc = parsePath(d), xs = [], ys = [];
    pc.forEach(c => c.slice(1).forEach((v, j) => (j % 2 ? ys : xs).push(v)));
    const x0 = Math.min(...xs), y0 = Math.min(...ys), sc = Math.min(100 / (Math.max(...xs) - x0), 120 / (Math.max(...ys) - y0));
    const moved = pc.map(c => c.map((v, j) => j === 0 ? v : (j % 2 ? (v - x0) * sc + x : (v - y0) * sc + y)));
    const s = moved.map(c => c[0] + c.slice(1).map(v => +v.toFixed(2)).join(' ')).join('');
    pv.piece += s; pv.cut += s;
  });
  renderPNG(pv, out + 'motifs.png', 2);
  console.log('motifs:', keys.join(', '));
}
console.log(bad ? `gifts: ${bad} problems` : 'gifts: all good');
process.exit(bad ? 1 : 0);
