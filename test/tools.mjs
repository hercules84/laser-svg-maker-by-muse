// Bed tools: copies on the bed and splitting a big design into pieces; job time parts.
// Copies: sizes and counts add up, 1 x 1 changes nothing. Split: every piece fits, engraving and wood area are kept
// (piece numbers aside), the keys or plates sheet is there, cut lines join into closed loops on each piece.
// Preview pictures go to /tmp/tools-preview/.
import fs from 'fs';
import { copiesResult, splitResult, fitCount } from '../public/core/bedtools.js';
import { pathToRings } from '../public/core/svgimport.js';
import { jobStats } from '../public/core/laserjob.js';
import { sheetJob, MACHINES } from '../public/core/machine.js';
import { circleD } from '../public/core/geom.js';

const out = '/tmp/tools-preview/';
fs.mkdirSync(out, { recursive: true });
let Resvg = null;
try { ({ Resvg } = await import(process.env.RESVG || '/tmp/nm/node_modules/@resvg/resvg-js/index.js')); } catch { console.log('(no resvg: previews skipped)'); }
const png = (svg, file, w = 900) => { if (Resvg) fs.writeFileSync(out + file, new Resvg(svg, { fitTo: { mode: 'width', value: w }, background: 'white' }).render().asPng()); };
let bad = 0;
const fail = m => { console.log('FAIL', m); bad++; };
const near = (a, b, tol, m) => { if (Math.abs(a - b) > tol) fail(`${m}: ${a} vs ${b}`); };
const area = pts => { let s = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) s += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]); return Math.abs(s / 2); };
const sArea = pts => { let s = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) s += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]); return s / 2; };
// wood of a piece: rings wound like its biggest ring add, rings wound the other way (knob holes) take away
const woodArea = d => { const rs = pathToRings(d || '', 0.03).filter(r => r.closed); if (!rs.length) return 0; const big = rs.reduce((m, r) => Math.abs(sArea(r.pts)) > Math.abs(sArea(m.pts)) ? r : m), sg = Math.sign(sArea(big.pts)); return rs.reduce((s, r) => s + sArea(r.pts) * sg, 0); };
const fillArea = d => pathToRings(d || '', 0.03).filter(r => r.closed).reduce((s, r) => s + area(r.pts), 0);
const lineLen = d => pathToRings(d || '', 0.03).reduce((s, r) => { let L = 0; const p = r.pts; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return s + L; }, 0);
const wrap = (W, H, body) => `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}">\n<title>t</title>\n${body}\n</svg>\n`;
function design(W, H, { round = false } = {}) {
  const cut = round ? circleD(W / 2, H / 2, Math.min(W, H) / 2 - 1) : `M1 1L${W - 1} 1L${W - 1} ${H - 1}L1 ${H - 1}Z`;
  const eng = circleD(W / 2, H / 2, Math.min(W, H) / 4) + circleD(W / 2, H / 2, Math.min(W, H) / 6) + `M${W * 0.1} ${H * 0.45}L${W * 0.9} ${H * 0.45}L${W * 0.9} ${H * 0.55}L${W * 0.1} ${H * 0.55}Z`;
  const pv = { Wmm: W, Hmm: H, cut, eng, score: `M5 ${H / 3}L${W - 5} ${H / 3}`, piece: cut };
  const svg = wrap(W, H, `<g id="engrave" fill="#000" fill-rule="evenodd"><path d="${eng}"/></g><g id="score" fill="none" stroke="#00f"><path d="${pv.score}"/></g><g id="cut" fill="none" stroke="#f00"><path d="${cut}"/></g>`);
  return { warnings: ['The piece is 700 x 500 mm, bigger than your 400 x 400 mm bed. Make it smaller.'], sheets: [{ name: 'design', svg, preview: pv }], stats: {} };
}
// closed loops: every end of an open cut line meets another end
function loose(d) {
  const ends = [];
  for (const r of pathToRings(d, 0.03)) { if (r.closed) continue; const p = r.pts; const a = p[0], b = p[p.length - 1]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01) continue; ends.push(a, b); }
  let open = 0;
  for (let i = 0; i < ends.length; i++) if (!ends.some((e, j) => j !== i && Math.hypot(e[0] - ends[i][0], e[1] - ends[i][1]) < 0.02)) open++;
  return open;
}

// ---- copies ----
{
  const r = design(80, 50);
  if (copiesResult(r, { rows: 1, cols: 1 }) !== r) fail('1 x 1 copies should give the same result back');
  const c = copiesResult(r, { rows: 3, cols: 4, gap: 3, bedW: 400, bedH: 400 });
  const pv = c.sheets[0].preview;
  near(pv.Wmm, 1 + 4 * 78 + 3 * 3 + 1, 0.01, 'copies width'); near(pv.Hmm, 1 + 3 * 48 + 2 * 3 + 1, 0.01, 'copies height');
  near(fillArea(pv.eng), 12 * fillArea(r.sheets[0].preview.eng), 1, 'copies engrave area');
  near(lineLen(pv.cut), 12 * lineLen(r.sheets[0].preview.cut), 0.5, 'copies cut length');
  if ((c.sheets[0].svg.match(/<g transform/g) || []).length !== 12) fail('copies svg should have 12 groups');
  if (c.warnings.some(w => /copies take/.test(w))) fail('12 copies fit, no warning expected');
  const big = copiesResult(r, { rows: 9, cols: 9, gap: 3, bedW: 400, bedH: 400 });
  if (!big.warnings.some(w => /copies take/.test(w))) fail('81 copies should warn about the bed');
  const f = fitCount(r.sheets[0].preview, 400, 400, 3); if (f.cols !== 4 || f.rows !== 7) fail('fitCount ' + JSON.stringify(f));
  png(c.sheets[0].svg, 'copies.png');
  const st = jobStats(sheetJob(c, c.sheets[0]), MACHINES.x20pro);
  const sum = Object.values(st.parts).reduce((a, b) => a + b, 0);
  near(sum, st.seconds, 1, 'job time parts add up');
  if (!(st.parts.cut > 0 && st.parts.engrave > 0)) fail('job time parts missing');
  console.log('copies:', st.minutesText, Object.fromEntries(Object.entries(st.parts).map(([k, v]) => [k, Math.round(v)])));
}

// ---- split ----
for (const [joint, round] of [['keys', false], ['plates', false], ['keys', true], ['plates', true], ['puzzle', false], ['puzzle', true]]) {
  const r = round ? design(700, 700, { round: true }) : design(700, 500);
  const s = splitResult(r, { maxW: 400, maxH: 400, joint, numbers: true, kerf: 0.1 });
  const pieces = s.sheets.filter(x => x.name.startsWith('piece-'));
  const extra = s.sheets.find(x => x.name === (joint === 'keys' ? 'keys' : 'plates'));
  const tag = `${joint}${round ? ' round' : ''}`;
  if (pieces.length !== 4) fail(`${tag}: expected 4 pieces, got ${pieces.length}`);
  if (!extra && joint !== 'puzzle') fail(`${tag}: no ${joint} sheet`);
  for (const p of s.sheets) if (p.preview.Wmm > 400.01 || p.preview.Hmm > 400.01) fail(`${tag}: ${p.name} is ${p.preview.Wmm} x ${p.preview.Hmm}`);
  if (s.warnings.some(w => /bigger than your/.test(w))) fail(`${tag}: bed warning should go`);
  const woodIn = fillArea(r.sheets[0].preview.piece), woodOut = pieces.reduce((a, p) => a + woodArea(p.preview.piece), 0);
  near(woodOut, woodIn, woodIn * 0.002, `${tag}: wood area`);
  const engIn = fillArea(r.sheets[0].preview.eng), engOut = pieces.reduce((a, p) => a + fillArea(p.preview.eng), 0);
  if (engOut < engIn - 1 || engOut > engIn + 4 * 40) fail(`${tag}: engrave area ${engOut} vs ${engIn}`);
  for (const p of pieces) { const n = loose(p.preview.cut); if (n) fail(`${tag}: ${p.name} has ${n} loose cut ends`); }
  for (const p of s.sheets) if (!/^<\?xml[\s\S]*<svg[\s\S]*<\/svg>\s*$/.test(p.svg)) fail(`${tag}: ${p.name} svg`);
  if (!s.combined) fail(`${tag}: no combined file`);
  png(s.combined, `split-${joint}${round ? '-round' : ''}.png`, 1400);
  console.log(`${tag}: ${s.sheets.length} sheets;`, s.notes.join(' '));
}
// a design that fits is left alone
{
  const r = design(300, 200), s = splitResult(r, { maxW: 400, maxH: 400 });
  if (s.sheets.length !== 1 || s.sheets[0] !== r.sheets[0]) fail('fitting design should not split');
}
console.log(bad ? `${bad} problems` : 'tools OK');
process.exit(bad ? 1 : 0);
