// Turns raw project parts (exact cut outlines + raw art paths) into laser sheets.
// Raw art (text glyphs, motifs) may overlap, so it is re-traced into clean outlines before it goes in the file.
import { build, marginMM, withDefaults } from './pipeline.js';
import { moveD, circleD } from './geom.js';
import { bboxOf } from './text.js';
import { packParts, placePaths, pathLength } from './templates.js';
// closed outlines only (open cut lines, like a puzzle's inside lines, are not a piece's area)
const closedOnly = d => (String(d || '').match(/M[^M]*/g) || []).filter(p => /[Zz]\s*$/.test(p)).join('');

const fmt = n => Math.round(n * 10) / 10;
const cache = new Map();

// Union of overlapping paths -> one clean path in the same coordinates.
// mode 'engrave' gives filled outlines, 'cutout' gives the outer edge and holes.
export function cleanPaths(ds, mode = 'engrave', pxPerMM = 16) {
  if (!ds?.length) return '';
  const key = mode + pxPerMM + ds.join('|');
  if (cache.has(key)) return cache.get(key);
  const b = bboxOf(ds); if (!b || b.w <= 0 || b.h <= 0) return '';
  const o = withDefaults({ mode, border: 'none', minSpeckMM2: 0.05, fillHolesMM2: 0, smoothMM: 0.05, tolMM: 0.02, bridges: false, minBridgeMM: 0, hole: { on: false } });
  const m = marginMM(o);
  const r = Math.min(20, pxPerMM, Math.sqrt(3e6 / ((b.w + 2 * m) * (b.h + 2 * m))));
  const res = build({ kind: 'vector', ds: moveD(ds, -b.x0, -b.y0), w: b.w, h: b.h }, { ...o, pxPerMM: r });
  const pv = res.sheets?.[0]?.preview || {};
  const raw = mode === 'cutout' ? pv.cut : pv.eng;
  // the traced result is cropped to its own box: put that box back where the input box was
  const ob = raw ? bboxOf([raw]) : null;
  const out = ob ? moveD([raw], b.x0 - ob.x0 + (ob.w - b.w) / 2, b.y0 - ob.y0 + (ob.h - b.h) / 2)[0] : '';
  if (cache.size > 300) cache.clear();
  cache.set(key, out);
  return out;
}

// raw: { parts: [{ name, label, w, h, cut: [exact], cutUnion: [to union], eng: [raw art], cutArt: [raw art cut through], score: [] }],
//        engExact: [already clean engraving, e.g. a picture's dots: kept as it is], notes: [], sizeText, title }
export function finishProject(raw, opts) {
  const o = withDefaults(opts);
  const warnings = [...(raw.warnings || [])];
  const parts = raw.parts.map(p => {
    const cut = [...(p.cut || [])];
    if (p.cutUnion?.length) cut.unshift(cleanPaths(p.cutUnion, 'cutout', p.res || 16));
    if (p.cutArt?.length) { const c = cleanPaths(p.cutArt, 'cutout', p.res || 16); if (c) cut.push(c); }
    const eng = p.eng?.length ? cleanPaths(p.eng, 'engrave', p.res || 16) : '';
    let w = p.w, h = p.h, dx = 0, dy = 0;
    // pieces with a hanging tab may stick out above y = 0: normalise to the real outline box
    const bb = bboxOf(cut.filter(Boolean));
    // (tracing can overshoot by a hair; only a real overshoot, like a hanging tab, moves the piece)
    if (bb && (bb.x0 < -0.5 || bb.y0 < -0.5 || bb.x1 > w + 0.5 || bb.y1 > h + 0.5)) { dx = -bb.x0; dy = -bb.y0; w = bb.w; h = bb.h; }
    const mv = ds => (dx || dy) ? moveD(ds.filter(Boolean), dx, dy) : ds.filter(Boolean);
    return { ...p, w, h, cutF: mv(cut), engF: mv([eng, ...(p.engExact || [])]), scoreF: mv(p.score || []), hangF: p.hang ? [p.hang[0] + dx, p.hang[1] + dy] : null };
  });
  const { sheets: packed, warnings: pw } = packParts(parts, o.bed.w, o.bed.h, 3, 3);
  warnings.push(...pw);
  let cutLen = 0;
  const sheets = packed.map((sh, i) => {
    const cut = [], eng = [], score = [];
    for (const it of sh.items) {
      cut.push(...placePaths(it.p.cutF, it)); eng.push(...placePaths(it.p.engF, it)); score.push(...placePaths(it.p.scoreF, it));
    }
    cutLen += pathLength(cut);
    const W = o.bed.w, H = o.bed.h;
    const pv = { Wmm: W, Hmm: H, cut: cut.join(''), eng: eng.join(''), score: score.join(''), piece: closedOnly(cut.join('')) || cut.join('') };
    const labels = sh.items.map(it => it.p.label || it.p.name);
    return { name: `sheet-${i + 1}`, label: `Sheet ${i + 1}`, parts: labels, svg: svgDoc(W, H, pv, labels), preview: pv };
  });
  const result = {
    kind: 'project', warnings, notes: raw.notes || [], steps: raw.steps || [], view: raw.view || null, sheets,
    pieces: parts.map(p => ({ name: p.name, label: p.label, w: p.w, h: p.h, cut: p.cutF, eng: p.engF.join(''), ...(p.scoreF?.length ? { score: p.scoreF.join('') } : {}), hang: p.hangF, ...(p.place ? { place: p.place } : {}) })),
    stats: { widthMM: fmt(o.bed.w), heightMM: fmt(o.bed.h), cutLengthMM: Math.round(cutLen), sizeText: raw.sizeText, parts: parts.length },
  };
  if (sheets.length > 1) {
    const gap = 10, W = o.bed.w;
    const body = sheets.map((s, i) => `<g transform="translate(${fmt(i * (W + gap))} 0)">${inner(s.preview)}</g>`).join('');
    result.combined = wrap(sheets.length * W + (sheets.length - 1) * gap, o.bed.h, body);
  }
  return result;
}

function inner({ eng, score, cut }) {
  let s = '';
  if (eng) s += `<g id="engrave" fill="#000000" stroke="none" fill-rule="evenodd"><path d="${eng}"/></g>`;
  if (score) s += `<g id="score" fill="none" stroke="#0000ff" stroke-width="0.1"><path d="${score}"/></g>`;
  if (cut) s += `<g id="cut" fill="none" stroke="#ff0000" stroke-width="0.1"><path d="${cut}"/></g>`;
  return s;
}
function wrap(W, H, body, comment = '') {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${fmt(W)}mm" height="${fmt(H)}mm" viewBox="0 0 ${fmt(W)} ${fmt(H)}">\n<title>Laser SVG Maker design</title>\n<desc>Made with Laser SVG Maker. Copyright (c) Doctor Saleem Andraws.</desc>\n<!-- Laser file: units mm. Red 0.1 mm stroke = cut, black fill = engrave, blue stroke = score. Engrave first, then cut.${comment} Made with Laser SVG Maker, (c) Doctor Saleem Andraws. -->\n${body}\n</svg>\n`;
}
function svgDoc(W, H, pv, labels) {
  const list = labels?.length ? ' Parts: ' + labels.join(', ').replace(/--/g, '-') + '.' : '';
  return wrap(W, H, inner(pv), list);
}
export { circleD };
