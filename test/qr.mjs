// QR code and text: our encoder against a real decoder (jsQR). Every level, short and long text (ASCII, a link,
// Arabic, Sureth), forced masks, square and round modules, normal and inverted: each code is drawn as the
// laser path, rendered with resvg and read back. Also every piece kind is built and checked to fit the bed,
// and preview pictures go to /tmp/qr-preview/.
// Needs: npm i --prefix /tmp/nm jsqr @resvg/resvg-js (or set JSQR / RESVG).
import fs from 'fs';
import { encodeQR, qrPath, qrPieces, qrContent, capacity, blockTotal, QR_KINDS, QR_MAX_VERSION } from '../public/core/qrcode.js';
import { initText, bboxOf } from '../public/core/text.js';
import { finishProject } from '../public/core/projects.js';
import { finishedLook } from '../public/core/finished.js';

const { Resvg } = await import(process.env.RESVG || '/tmp/nm/node_modules/@resvg/resvg-js/index.js');
const jsQR = (await import(process.env.JSQR || '/tmp/nm/node_modules/jsqr/dist/jsQR.js')).default;
const out = '/tmp/qr-preview/'; fs.mkdirSync(out, { recursive: true });
let bad = 0, n = 0;
const fail = m => { console.log('FAIL', m); bad++; };

// the block tables add up to the grid's room for codewords (checked by the spare bits after placing them)
const RAW = v => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const k = Math.floor(v / 7) + 2; r -= (25 * k - 10) * k - 55; if (v >= 7) r -= 36; } return Math.floor(r / 8); };
for (let v = 1; v <= QR_MAX_VERSION; v++) for (const L of 'LMQH') {
  if (blockTotal(v, L) !== RAW(v)) fail(`version ${v} ${L}: blocks hold ${blockTotal(v, L)} codewords, grid has ${RAW(v)}`);
  const q = encodeQR('x', L, { minVersion: v });
  if (!q || q.version !== v || q.spare < 0 || q.spare > 7) fail(`version ${v} ${L}: spare bits ${q?.spare}`);
}

function read(svgBody, side, px = 6) {
  const W = Math.round(side * px);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${W}" viewBox="0 0 ${side} ${side}"><rect width="${side}" height="${side}" fill="#fff"/><path d="${svgBody}" fill="#000" fill-rule="evenodd"/></svg>`;
  const img = new Resvg(svg, { fitTo: { mode: 'width', value: W } }).render();
  const r = jsQR(new Uint8ClampedArray(img.pixels), img.width, img.height, { inversionAttempts: 'attemptBoth' });
  return { text: r ? r.data : null, png: () => img.asPng() };
}
const texts = [
  'Hello',
  'https://laser.doctorsaleem.com/',
  'https://wa.me/9647501234567?text=' + encodeURIComponent('مرحبا دكتور'),
  'عيادة الدكتور سليم أندراوس لطب الأسنان، دهوك',
  'ܥܐܕܘܟܘܢ ܒܪܝܟܐ Alqosh',
  'WIFI:T:WPA;S:Clinic\\;5G;P:pass\\:word;;',
  'x'.repeat(150),
];
for (const L of 'LMQH') for (const s of texts) for (const [look, invert] of [['square', false], ['square', true], ['rounded', false]]) {
  const q = encodeQR(s, L); n++;
  if (!q) { if (new TextEncoder().encode(s).length <= capacity(QR_MAX_VERSION, L)) fail(`no code for ${s.slice(0, 20)} ${L}`); continue; }
  const side = (q.size + 4) * 1;
  const { d } = qrPath(q, { side, quiet: 2, look, invert });
  const r = read(d, side, look === 'rounded' ? 8 : 5);
  if (r.text !== s) { fail(`${L} ${look}${invert ? ' inverted' : ''} v${q.version}: read ${JSON.stringify(r.text)?.slice(0, 40)} for ${s.slice(0, 30)}`); fs.writeFileSync(out + `bad-${n}.png`, r.png()); }
}
// every mask decodes
for (let m = 0; m < 8; m++) for (const L of 'LH') {
  const s = 'mask test ' + m, q = encodeQR(s, L, { mask: m, minVersion: 3 + m }); n++;
  const side = q.size + 4, r = read(qrPath(q, { side, quiet: 2 }).d, side);
  if (r.text !== s) fail(`mask ${m} ${L} v${q.version}: read ${r.text}`);
}
// a big code near the top version
{ const s = 'https://example.com/' + 'a'.repeat(560), q = encodeQR(s, 'L'); n++;
  if (!q || q.version < 15) fail('long text should need version 15 or more, got ' + q?.version);
  else { const side = q.size + 4, r = read(qrPath(q, { side, quiet: 2 }).d, side, 5); if (r.text !== s) fail(`long v${q.version}: not read`); } }
if (encodeQR('x'.repeat(2000), 'L')) fail('2000 letters should be too long');
// what the code holds
const cs = [['whatsapp', '+964 750 123 4567', 'Hi', 'https://wa.me/9647501234567?text=Hi'], ['phone', '00964 750 123', '', 'tel:+964750123'], ['wifi', 'Home', 'p;w', 'WIFI:T:WPA;S:Home;P:p\\;w;;'], ['wifi', 'Guest', '', 'WIFI:T:nopass;S:Guest;;'], ['email', 'a@b.c', 'Hello there', 'mailto:a@b.c?subject=Hello%20there'], ['sms', '+1 555', 'Yes', 'SMSTO:+1555:Yes']];
for (const [w, a, b, want] of cs) { const got = qrContent(w, a, b); if (got !== want) fail(`content ${w}: ${got} != ${want}`); }

// pieces
const here = new URL('.', import.meta.url).pathname;
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
const ctx = { text: async (txt, key) => { const F = await T.font(/[؀-ۿ]/.test(txt) ? 'naskh' : key); const r = T.shape(F, txt, 50); return { d: r.d, bbox: r.bbox }; } };
const bed = { w: 400, h: 400 };
for (const kind of Object.keys(QR_KINDS)) for (const [top, bottom] of [['Scan me', 'laser.doctorsaleem.com'], ['', ''], ['د. سليم', '']]) {
  const raw = await qrPieces({ content: 'https://laser.doctorsaleem.com/', level: 'M', kind, top, bottom, font: 'poppins', look: kind === 'coaster' ? 'rounded' : 'square', t: 3, kerf: 0.1 }, ctx);
  if (raw.message) { fail(kind + ': ' + raw.message); continue; }
  const res = finishProject(raw, { bed, gapMM: 3 });
  for (const p of res.pieces) if (p.w > 400 || p.h > 400) fail(`${kind}: piece ${p.name} ${p.w} x ${p.h} too big`);
  if (kind === 'sign' && res.pieces.length !== 2) fail('sign should have a sign and a base');
  // the code still reads in the laser file
  const sh = res.sheets[0], bb = bboxOf([sh.preview.cut || sh.preview.eng, sh.preview.eng].filter(Boolean)), px = 6;
  const X = bb.x0 - 5, Y = bb.y0 - 5, W = bb.w + 10, H = bb.h + 10;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * px}" height="${H * px}" viewBox="${X} ${Y} ${W} ${H}"><rect x="${X}" y="${Y}" width="${W}" height="${H}" fill="#fff"/><path d="${sh.preview.eng}" fill="#000" fill-rule="evenodd"/><path d="${sh.preview.cut}" fill="none" stroke="#f00" stroke-width="0.1"/></svg>`;
  const img = new Resvg(svg, { fitTo: { mode: 'width', value: Math.round(W * px) } }).render();
  const r = jsQR(new Uint8ClampedArray(img.pixels), img.width, img.height);
  if (!r || r.data !== 'https://laser.doctorsaleem.com/') fail(`${kind} ${top}: the code in the file did not read`);
  if (!top) fs.writeFileSync(out + `${kind}.png`, img.asPng());
  else if (top === 'Scan me') fs.writeFileSync(out + `${kind}-words.png`, img.asPng());
  try { const look = finishedLook(res, 'q' + kind); if (look?.svg && top === 'Scan me') fs.writeFileSync(out + `${kind}-look.png`, new Resvg(look.svg, { fitTo: { mode: 'width', value: 600 }, background: 'white' }).render().asPng()); } catch (e) { fail(`${kind}: finished look failed ${e.message}`); }
  n++;
}
const tooLong = await qrPieces({ content: 'y'.repeat(900), level: 'H', kind: 'plate' }, ctx);
if (!tooLong.message) fail('too long text should give a message');
const small = await qrPieces({ content: 'https://example.com/' + 'z'.repeat(300), level: 'H', kind: 'keychain', size: 30 }, ctx);
if (!small.warnings?.length) fail('tiny squares should warn');
console.log(bad ? `${bad} failed of ${n}` : `qr: all ${n} checks good`);
process.exit(bad ? 1 : 0);
