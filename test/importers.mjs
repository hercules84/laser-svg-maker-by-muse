// DXF, PDF and Silhouette Studio readers, on small files made here.
import zlib from 'zlib';
import { importDXF, importPDFVector, readStudio, importAny, STUDIO_MESSAGE } from '../public/core/importers.js';
let bad = 0; const ok = (c, m) => { if (!c) { console.log('FAIL', m); bad++; } };
const bboxOf = ds => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const d of ds) for (const m of d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)) { const x = +m[1], y = +m[2]; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return { w: x1 - x0, h: y1 - y0, x0, y0 }; };

// DXF: a 40x20 rectangle from 4 LINEs (should join into one closed shape), a circle r 5, an LWPOLYLINE slot with bulges, an ARC, a SPLINE, inches header
const dxf = (ents, units = 4) => ['0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', String(units), '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES', ...ents.flat(), '0', 'ENDSEC', '0', 'EOF'].join('\r\n');
const L = (a, b, c, d) => ['0', 'LINE', '8', '0', '10', a, '20', b, '11', c, '21', d];
const ents = [L(0, 0, 40, 0), L(40, 0, 40, 20), L(40, 20, 0, 20), L(0, 20, 0, 0),
  ['0', 'CIRCLE', '10', 20, '20', 10, '40', 5],
  ['0', 'LWPOLYLINE', '90', 4, '70', 1, '10', 50, '20', 0, '10', 70, '20', 0, '42', 1, '10', 70, '20', 10, '10', 50, '20', 10, '42', 1],
  ['0', 'ARC', '10', 100, '20', 0, '40', 10, '50', 0, '51', 180],
  ['0', 'SPLINE', '70', 8, '71', 3, '72', 8, '73', 4, '40', 0, '40', 0, '40', 0, '40', 0, '40', 1, '40', 1, '40', 1, '40', 1, '10', 0, '20', 30, '10', 10, '20', 40, '10', 20, '20', 40, '10', 30, '20', 30],
  ['0', 'TEXT', '1', 'hello']];
const r = importDXF(dxf(ents.map(e => e.map(String))));
ok(r.closedCount === 3, 'dxf closed count ' + r.closedCount); // rectangle (joined), circle, slot
ok(r.openCount === 2, 'dxf open count ' + r.openCount); // arc, spline
const b = bboxOf(r.ds);
ok(Math.abs(b.w - 110) < 0.2 && Math.abs(b.h - 37.5) < 0.3, `dxf size ${b.w} x ${b.h}`); // x 0..110 (slot bulges reach 45 and 75, arc to 110), y 0..37.5 (spline top)
ok(r.notes.some(n => /TEXT/.test(n)), 'dxf text note');
ok(/<svg[^>]+viewBox/.test(r.svgText) && /stroke="#ff0000"/.test(r.svgText), 'dxf svg');
// slot: bulge 1 on 20 mm wide, 10 tall -> half circles reach x 75 and 45
const slot = r.ds.find(d => d.includes('Z') && bboxOf([d]).w > 25 && bboxOf([d]).w < 35);
ok(slot && Math.abs(bboxOf([slot]).w - 30) < 0.2, 'dxf bulge slot width ' + (slot && bboxOf([slot]).w));
const rin = importDXF(dxf([L(0, 0, 1, 0).map(String)], 1));
ok(Math.abs(rin.w - 25.4) < 0.01, 'dxf inches ' + rin.w);
let threw = false; try { importDXF('hello'); } catch { threw = true; } ok(threw, 'dxf rejects junk');

// PDF: page 200x100 pt, a rectangle via re + f, a curve (c) stroked, inside a q/cm scale 2, compressed, plus a form xobject with a triangle
const content = 'q 2 0 0 2 0 0 cm 10 10 20 10 re f Q\n10 80 m 30 95 50 95 70 80 c S\n/Fx Do\n';
const form = '100 10 m 140 10 l 120 40 l h f\n';
const objs = [
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 100] /Contents 4 0 R /Resources << /XObject << /Fx 5 0 R >> >> >>',
];
const parts = ['%PDF-1.4\n'];
objs.forEach((o, i) => parts.push(`${i + 1} 0 obj\n${o}\nendobj\n`));
const z = zlib.deflateSync(Buffer.from(content));
parts.push(Buffer.concat([Buffer.from(`4 0 obj\n<< /Length ${z.length} /Filter /FlateDecode >>\nstream\n`), z, Buffer.from('\nendstream\nendobj\n')]));
parts.push(`5 0 obj\n<< /Type /XObject /Subtype /Form /BBox [0 0 200 100] /Length ${form.length} >>\nstream\n${form}endstream\nendobj\ntrailer << /Root 1 0 R >>\n%%EOF\n`);
const pdf = Buffer.concat(parts.map(p => Buffer.isBuffer(p) ? p : Buffer.from(p, 'latin1')));
const p = await importPDFVector(pdf);
ok(p.closedCount === 2 && p.openCount === 1, `pdf counts ${p.closedCount}/${p.openCount}`);
const k = 25.4 / 72;
ok(Math.abs(p.w - 130 * k) < 0.05, 'pdf width ' + p.w + ' want ' + 130 * k); // x 10..140 pt
const rect = p.ds.find(d => d.includes('Z') && Math.abs(bboxOf([d]).w - 40 * k) < 0.05);
ok(rect, 'pdf cm scaled rectangle 40 pt wide');
const pa = await importAny('x.pdf', pdf); ok(pa.ok && pa.svgText, 'importAny pdf');
let t2 = false; try { await importPDFVector(Buffer.from('%PDF-1.4\n1 0 obj << /Type /Page /MediaBox [0 0 10 10] >> endobj')); } catch (e) { t2 = /drawing|lines/.test(e.message); } ok(t2, 'pdf without drawing gives a clear message');

// Silhouette: unknown binary -> clear message; preview PNG pulled out if present
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); return Buffer.concat([l, Buffer.from(t), d, Buffer.alloc(4)]); };
const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', Buffer.alloc(13)), chunk('IDAT', zlib.deflateSync(Buffer.alloc(5))), chunk('IEND', Buffer.alloc(0))]);
const studio = Buffer.concat([Buffer.from('SILHOUETTE STUDIO binary...'), Buffer.alloc(300, 7), png, Buffer.alloc(50, 1)]);
const s = await importAny('card.studio3', studio);
ok(!s.ok && s.message === STUDIO_MESSAGE, 'studio message');
ok(s.previewPng && s.previewPng.length === png.length, 'studio preview png');
const s2 = readStudio(Buffer.alloc(100, 3)); ok(!s2.ok && !s2.previewPng, 'studio no preview');
const s3 = readStudio(Buffer.from('xx<svg viewBox="0 0 10 10"><path d="M0 0L1 1"/></svg>yy')); ok(s3.ok && s3.svgText.startsWith('<svg'), 'studio embedded svg');
console.log(bad ? `importers: ${bad} problems` : 'importers: all good'); process.exit(bad ? 1 : 0);
