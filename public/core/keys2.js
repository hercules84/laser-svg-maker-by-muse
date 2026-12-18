// More keychains: a name on a raised outline with a round hole tab at the start of the name,
// a big letter A to Z with the name engraved along its longest stem, and a family photo keychain
// (the people's outline is the cut shape, the photo engraved inside).
// All shapes are drawn here from the typed text or the person's own picture (nothing traced from other designs).
// Each function returns raw project parts for finishProject() in core/projects.js.
import { moveD, parsePath, transformCmds, cmdsToD, flatten, rasterizePaths, circleD, roundRectD } from './geom.js';
import { bboxOf } from './text.js';
import { build, withDefaults } from './pipeline.js';
import { mergePicture } from './merge.js';
import * as M from './mask.js';

const f1 = v => Math.round(v * 10) / 10;
const RTL = /[֐-ࣿיִ-ﻼ]/; // Hebrew, Arabic, Syriac, Thaana, Arabic forms
export const isRTL = s => RTL.test(s || '');

export const KEY2_STYLES = {
  outline: 'Name on a raised outline, hole tab at the start',
  letter: 'Big letter A to Z with the name along it',
  photo: 'Family photo keychain (people cut to their outline)',
};

// The outline round some art, offset by off mm (the art itself is engraved): traced by the main engine,
// then put back so its middle sits on the middle of the art.
function offsetOutline(ds, off, weld = 0) {
  const b = bboxOf(ds); if (!b) return null;
  const o = withDefaults({ mode: 'engrave', border: 'outline', offsetMM: off, weldMM: weld, minSpeckMM2: 0.05, fillHolesMM2: 0, bridges: false, hole: { on: false }, pxPerMM: 12 });
  const r = build({ kind: 'vector', ds: moveD(ds, -b.x0, -b.y0), w: b.w, h: b.h }, o);
  const cut = r.sheets?.[0]?.preview?.cut; if (!cut) return null;
  const cb = bboxOf([cut]);
  return moveD([cut], b.x0 + b.w / 2 - (cb.x0 + cb.w / 2), b.y0 + b.h / 2 - (cb.y0 + cb.h / 2))[0];
}
// the art's own letters, welded into one piece (for the raised top layer)
function weldedLetters(ds, weld = 0.6) {
  const b = bboxOf(ds); if (!b) return null;
  const o = withDefaults({ mode: 'cutout', border: 'none', offsetMM: 0, weldMM: weld, minSpeckMM2: 0.05, fillHolesMM2: 0, bridges: true, hole: { on: false }, pxPerMM: 14 });
  const r = build({ kind: 'vector', ds: moveD(ds, -b.x0, -b.y0), w: b.w, h: b.h }, o);
  const cut = r.sheets?.[0]?.preview?.cut; if (!cut) return null;
  const cb = bboxOf([cut]);
  return moveD([cut], b.x0 + b.w / 2 - (cb.x0 + cb.w / 2), b.y0 + b.h / 2 - (cb.y0 + cb.h / 2))[0];
}
// middle height of the first (or, right to left, last) part of the art
function startY(ds, b, rtl) {
  let y0 = Infinity, y1 = -Infinity;
  const lim = b.w * 0.12;
  for (const d of ds) for (const ring of flatten(parsePath(d), 0.2)) for (const [x, y] of ring) {
    if (rtl ? x > b.x1 - lim : x < b.x0 + lim) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  return isFinite(y0) ? (y0 + y1) / 2 : b.y0 + b.h / 2;
}
async function nameArt(ctx, text, font) {
  const t = await ctx.text(text, font);
  return Array.isArray(t?.d) ? t.d.filter(Boolean) : t?.d ? [t.d] : [];
}

// 1. Name on a raised outline. how: 'two' = back with outline and tab + the name to glue on top;
//    'one' = one piece, name engraved, a thin line round the name like a raised edge.
export async function outlineKey({ name, font = 'lobster', W = 70, off = 3, how = 'two', holeD = 4.5 }, ctx) {
  let art = await nameArt(ctx, name, font);
  let b = bboxOf(art); if (!b) return null;
  const rtl = isRTL(name), tabR = holeD / 2 + 2.5;
  const k = Math.max(10, W - 2 * off - 2 * tabR + 2) / b.w;
  art = moveD(art, -b.x0 * k, -b.y0 * k, k); b = bboxOf(art);
  const outer = offsetOutline(art, off); if (!outer) return null;
  const y = startY(art, b, rtl);
  const tx = rtl ? b.x1 + off + tabR - 2 : b.x0 - off - tabR + 2;
  const bx0 = rtl ? b.x1 - Math.min(6, b.w * 0.1) : tx, bx1 = rtl ? tx : b.x0 + Math.min(6, b.w * 0.1);
  const tab = [circleD(tx, y, tabR), roundRectD(bx0, y - tabR * 0.7, bx1, y + tabR * 0.7, 1)];
  const hole = circleD(tx, y, holeD / 2);
  const w = b.w + 2 * off + 2 * tabR, h = b.h + 2 * off;
  const parts = [];
  if (how === 'one') {
    const ring = offsetOutline(art, Math.max(0.8, off * 0.45));
    parts.push({ name: `key-${slug(name)}`, label: name, w, h, cutUnion: [outer, ...tab], cut: [hole], eng: art, score: ring ? [ring] : [], res: 12, hang: [tx, y] });
  } else {
    const top = weldedLetters(art);
    parts.push({ name: `key-${slug(name)}-back`, label: `${name}, back with the hole`, w, h, cutUnion: [outer, ...tab], cut: [hole], eng: art, score: [], res: 12, hang: [tx, y] });
    if (top) parts.push({ name: `key-${slug(name)}-name`, label: `${name}, raised name to glue on`, w: b.w, h: b.h, cut: [top], eng: [], res: 14 });
  }
  return { parts, size: [w, h] };
}

// 2. Big letter with the name engraved along its longest straight part and a hole near the top.
export async function letterKey({ letter, name, letterFont = 'alfa', nameFont = 'alfa', H = 60, holeD = 4 }, ctx) {
  let g = await nameArt(ctx, letter, letterFont);
  let b = bboxOf(g); if (!b) return null;
  const k = H / b.h; g = moveD(g, -b.x0 * k, -b.y0 * k, k); b = bboxOf(g);
  const px = 4, pad = 2, GW = Math.ceil((b.w + 2 * pad) * px), GH = Math.ceil((b.h + 2 * pad) * px);
  const field = rasterizePaths(g, GW, GH, px, -pad, -pad, 2);
  const inside = new Uint8Array(GW * GH); for (let i = 0; i < inside.length; i++) inside[i] = field[i] >= 0.5 ? 1 : 0;
  const distOf = m => { const d = M.edt(M.not(m), GW, GH); for (let i = 0; i < d.length; i++) d[i] = Math.sqrt(d[i]) / px; return d; };
  const toMM = (i, j) => [i / px - pad + 0.5 / px, j / px - pad + 0.5 / px];
  // hole: the highest spot where the hole and a rim of wood fit
  let dist = distOf(inside), hx = null, hy = null, tab = null;
  const need = holeD / 2 + 2;
  outer: for (let j = 0; j < GH; j++) {
    let best = null;
    for (let i = 0; i < GW; i++) if (dist[j * GW + i] >= need && (best === null || Math.abs(i - GW / 2) < Math.abs(best - GW / 2))) best = i;
    if (best !== null) { [hx, hy] = toMM(best, j); break outer; }
  }
  if (hx === null) { // too thin: a round tab on top
    let ti = Math.round(GW / 2), tj = 0;
    for (let j = 0; j < GH && !tj; j++) for (let d = 0; d < GW / 2; d++) { const i1 = ti + d, i2 = ti - d; if (inside[j * GW + i1]) { ti = i1; tj = j; break; } if (i2 >= 0 && inside[j * GW + i2]) { ti = i2; tj = j; break; } }
    const [x, y] = toMM(ti, tj); hx = x; hy = y - (holeD / 2 + 1.5);
    tab = [circleD(hx, hy, holeD / 2 + 2.5), roundRectD(hx - 2.5, hy, hx + 2.5, y + 3, 1)];
  } else { // keep the name away from the hole
    M.drawDisc(inside, GW, GH, (hx + pad) * px, (hy + pad) * px, (holeD / 2 + 3) * px, 0);
    dist = distOf(inside);
  }
  const parts = [{ name: `letter-${slug(letter)}-${slug(name)}`, label: name ? `${letter}, ${name}` : letter, w: b.w, h: b.h, res: 12, hang: [hx, hy], cut: [circleD(hx, hy, holeD / 2)], eng: [] }];
  if (tab) parts[0].cutUnion = [...g, ...tab]; else parts[0].cut.unshift(...g);
  const notes = [];
  if (name) {
    let t = await nameArt(ctx, name, nameFont); const tb = bboxOf(t);
    if (tb) {
      const ratio = tb.w / tb.h, margin = 0.9;
      const st = stripFor(dist, GW, GH, px, pad, ratio, margin, H);
      if (st) {
        const s = st.h / tb.h, cx = tb.x0 + tb.w / 2, cy = tb.y0 + tb.h / 2;
        const c = Math.cos(st.a), sn = Math.sin(st.a);
        const m = [s * c, s * sn, -s * sn, s * c, 0, 0];
        m[4] = st.x - (m[0] * cx + m[2] * cy); m[5] = st.y - (m[1] * cx + m[3] * cy);
        parts[0].eng = t.map(d => cmdsToD(transformCmds(parsePath(d), m), 2));
        if (st.h < 4) notes.push(`The name "${name}" is only ${f1(st.h)} mm tall on the ${letter}. Make the letter bigger or the name shorter.`);
      } else notes.push(`The name "${name}" did not fit on the ${letter}, so only the letter is made. Try a wider letter or a bigger size.`);
    }
  }
  return { parts, notes };
}

// The longest straight band inside the letter for text of this width/height ratio: returns its middle,
// angle and the text height that fits. dist: distance to the edge (mm) on a grid of px per mm.
function stripFor(dist, GW, GH, px, pad, ratio, margin, H) {
  const at = (x, y) => { const i = Math.round((x + pad) * px - 0.5), j = Math.round((y + pad) * px - 0.5); return i < 0 || j < 0 || i >= GW || j >= GH ? 0 : dist[j * GW + i]; };
  const angles = [-90, 0]; for (let a = -82.5; a <= 82.5; a += 7.5) if (a !== 0) angles.push(a);
  const Wm = GW / px, Hm = GH / px, R = Math.hypot(Wm, Hm) / 2, cx0 = Wm / 2 - pad, cy0 = Hm / 2 - pad, st = 0.5;
  const lines = [];
  for (const deg of angles) {
    const a = deg * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a), nx = -dy, ny = dx;
    for (let u = -R; u <= R; u += st) {
      const vals = [];
      for (let v = -R; v <= R; v += st) { const x = cx0 + nx * u + dx * v, y = cy0 + ny * u + dy * v; vals.push(at(x, y)); }
      if (Math.max(...vals) > 1.5) lines.push({ a, u, vals, dx, dy, nx, ny });
    }
  }
  const fits = h => {
    const need = h / 2 + margin, len = h * ratio + 1.5;
    for (const L of lines) {
      let run = 0, start = 0;
      for (let i = 0; i < L.vals.length; i++) {
        if (L.vals[i] >= need) { if (!run) start = i; run++; if ((run - 1) * st >= len) { const mid = (start + i) / 2 * st - R; return { a: L.a, x: cx0 + L.nx * L.u + L.dx * mid, y: cy0 + L.ny * L.u + L.dy * mid, h }; } }
        else run = 0;
      }
    }
    return null;
  };
  let lo = 2, hi = Math.min(H * 0.24, 14), best = fits(lo);
  if (!best) return null;
  for (let it = 0; it < 9; it++) { const mid = (lo + hi) / 2, r = fits(mid); if (r) { best = r; lo = mid; } else hi = mid; }
  return best;
}

// 3. Family photo keychain: the people's outline (with a rim of wood) is cut, the photo engraved inside,
//    a hole at the top. pic: { gray, w, h } (a light, plain background works best).
export function photoKey(pic, { W = 50, style = 'lines', cellMM = 0.6, words = null } = {}) {
  const raw = { parts: [{ name: 'photo-keychain', label: 'Family photo keychain', w: W, h: W, cut: [], eng: [], hang: [W / 2, 0], main: true }], notes: [], warnings: [] };
  mergePicture(raw, pic, { mode: 'shape', style, cellMM, scale: 1, text: words, textPos: 'bottom' });
  const p = raw.parts[0];
  if (p.label === 'Family photo keychain') return { ...raw, failed: true };
  p.label = 'Family photo keychain'; p.name = 'photo-keychain';
  return raw;
}

const slug = s => (s || '').trim().replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 20) || 'key';
// "B Bailey" -> B, Bailey; "Bailey" -> B, Bailey
export function letterLine(line) {
  const s = line.trim(); if (!s) return null;
  const m = s.match(/^(\S)\s+(.+)$/u);
  if (m) return { letter: m[1].toUpperCase(), name: m[2].trim() };
  const ch = [...s][0];
  return { letter: ch.toUpperCase(), name: [...s].length > 1 ? s : '' };
}
