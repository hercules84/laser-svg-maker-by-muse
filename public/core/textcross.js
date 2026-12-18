// Prayer and text crosses: the words of a prayer or verse fill the shape.
//  block:       a Latin cross made only of the words. Lines of bold condensed capitals are stacked top to bottom, each
//               line stretched to the width of the cross at its height (narrow stem, wide crossbar); a few key words
//               (listed, or marked *like this* in the text) stand alone and big. Lines overlap a little, so the letters
//               hold each other and the whole cross is one piece.
//  round:       a round panel of words: line lengths follow the circle and the lines split left and right round a
//               cross-shaped opening in the middle. Serif capitals, one piece, with a thin rim round the cross if you like.
//  calligraphy: a budded (trefoil) cross plate with the words in a script font, centred and wrapped to the width of
//               the cross at each height, cut through as a stencil with small bridges or engraved, and a small flower
//               flourish in each rounded end.
// Taller than the bed: the cross is cut in parts across the stem (a solid joint bar for the block cross, a puzzle
// tab for the plate) with a splice plate glued across the back of each joint.
// Our own drawing, ideas only: nothing is traced from pictures; the words are set from typed text.
// textcrossParts() returns raw project parts for finishProject() in core/projects.js.
import { moveD, parsePath, transformCmds, cmdsToD } from './geom.js';
import { bboxOf, FONTS } from './text.js';
import { erode, dilate, close, open, and, or, andNot, not, edt, components, removeSmall, drawDisc, drawRect } from './mask.js';
import { compose } from './xtrees.js';

export const TEXTCROSS_STYLES = {
  block: 'Block letters: the words make the whole cross',
  round: 'Round panel of words with a cross-shaped opening',
  calligraphy: 'Budded cross plate with calligraphy words',
};
// fixed wording; "big" lists the words that stand alone and big in the block cross
export const TEXTCROSS_PRESETS = {
  lords: { label: 'Lord\'s Prayer (traditional)', big: 'Our, Heaven, Amen',
    text: 'Our Father, who art in heaven, hallowed be thy name; thy kingdom come; thy will be done on earth, as it is in heaven. Give us this day our daily bread. And forgive us our trespasses, as we forgive those who trespass against us. And lead us not into temptation; but deliver us from evil. For thine is the kingdom, the power, and the glory, for ever and ever. Amen.' },
  hail: { label: 'Hail Mary', big: 'Hail, Jesus, Amen',
    text: 'Hail Mary, full of grace, the Lord is with thee. Blessed art thou among women, and blessed is the fruit of thy womb, Jesus. Holy Mary, Mother of God, pray for us sinners, now and at the hour of our death. Amen.' },
  psalm23: { label: 'Psalm 23', big: 'Lord, Shepherd, Amen',
    text: 'The Lord is my shepherd; I shall not want. He maketh me to lie down in green pastures: he leadeth me beside the still waters. He restoreth my soul. Yea, though I walk through the valley of the shadow of death, I will fear no evil: for thou art with me. Amen.' },
  lordsAr: { label: 'Lord\'s Prayer in Arabic', big: 'أبانا, السماوات, آمين',
    text: 'أبانا الذي في السماوات، ليتقدّس اسمك، ليأتِ ملكوتك، لتكن مشيئتك، كما في السماء كذلك على الأرض. خبزنا كفافنا أعطنا اليوم، واغفر لنا ذنوبنا كما نغفر نحن أيضاً للمذنبين إلينا، ولا تدخلنا في تجربة، لكن نجّنا من الشرير. آمين.' },
  own: { label: 'My own words', big: '', text: '' },
};
export const TEXTCROSS_HOW = { cut: 'Words cut through (stencil with small bridges)', engrave: 'Words engraved' };
export const TEXTCROSS_EDGES = { cross: 'Thin rim round the cross opening', both: 'Rims round the cross and round the edge' };
// default fonts per style: [Latin, Arabic]
export const TEXTCROSS_FONTS = { block: ['anton', 'lalezar'], round: ['anton', 'lalezar'], calligraphy: ['dancing', 'ruqaa'] };
const STYLE_FONTS = TEXTCROSS_FONTS;

// ---------------------------------------------------------------- drawing helpers (mm, y down)
const TAU = Math.PI * 2;
const f = v => +v.toFixed(3);
const f1 = v => Math.round(v * 10) / 10;
const poly = pts => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
const rectD = (x0, y0, x1, y1) => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
const circPts = (cx, cy, r, n = 48) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(TAU * i / n), cy + r * Math.sin(TAU * i / n)]);
const disc = (cx, cy, r, n = 40) => poly(circPts(cx, cy, r, n));
const xform = (ds, m) => ds.map(d => cmdsToD(transformCmds(parsePath(d), m)));
function roundRectPts(x0, y0, x1, y1, r, n = 8) {
  r = Math.max(0.01, Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2));
  const c = [[x1 - r, y0 + r, -Math.PI / 2], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, Math.PI / 2], [x0 + r, y0 + r, Math.PI]], out = [];
  for (const [cx, cy, a0] of c) for (let i = 0; i <= n; i++) { const a = a0 + Math.PI / 2 * i / n; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return out;
}
const roundRect = (x0, y0, x1, y1, r) => poly(roundRectPts(x0, y0, x1, y1, r));
function bez(p0, p1, p2, p3, n = 20) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
  }
  return out;
}
// a closed leaf (or tapering stroke) along a curve: widest at `at`, pointed at both ends (or blunt at the start)
function leafAlong(pts, wMax, at = 0.4, start = 0.2) {
  const n = pts.length, L = [], R = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[Math.min(n - 1, i + 1)], o = pts[Math.max(0, i - 1)];
    const dx = q[0] - o[0], dy = q[1] - o[1], l = Math.hypot(dx, dy) || 1, t = i / (n - 1);
    const w = wMax * (t < at ? start + (1 - start) * Math.sin(Math.PI / 2 * t / at) : Math.pow(Math.max(0, (1 - t) / (1 - at)), 0.75)) / 2;
    L.push([p[0] - dy / l * w, p[1] + dx / l * w]); R.push([p[0] + dy / l * w, p[1] - dx / l * w]);
  }
  return poly([...L, ...R.reverse()]);
}
function spiralPts(cx, cy, r0, r1, a0, turns, dir = 1, n = 30) {
  const out = [];
  for (let i = 0; i <= n; i++) { const t = i / n, a = a0 + dir * t * turns * TAU, r = r0 + (r1 - r0) * t; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return out;
}
const traced = (layers, opts) => { const c = compose(layers, opts); return c.d ? moveD([c.d], -c.dx, -c.dy)[0] : ''; };
// where two lines of letters overlap, close the little gaps between letters (up to about 2.4 mm) in a thin band, so
// every letter is held to the next line by a firm fillet, not only by the width of one thin stroke
const seamFillet = (seams, r = 1.2) => (m, C) => {
  if (!seams.length) return m;
  const band = C.raster(seams.map(([a, b]) => rectD(-2000, a - 0.7, 2000, b + 0.7)));
  return or(m, and(close(m, C.W, C.H, r * C.res), band));
};

// ---------------------------------------------------------------- firm joins
// Wherever shaving `shave` mm off every edge splits the wood (a loose bit, or one hanging on by a neck too thin) add a
// bar `bar` mm wide from the bit's thickest point to the nearest other wood. The search for the nearest wood looks
// close by first, so a cross full of letters is still quick.
function joinFirm(m, W, H, res, bar = 3.2) {
  m = removeSmall(m, W, H, 3 * res * res);
  m = joinPass(m, W, H, res, 1.1 * res, 0.03 * res * res, bar);
  m = joinPass(m, W, H, res, 0.9 * res, 0.3 * res * res, bar);
  const r = Math.max(1, 0.35 * res), core = erode(m, W, H, r), c = components(core, W, H), mc = components(m, W, H);
  const top = new Int32Array(mc.n + 1);
  for (let i = 0; i < W * H; i++) { const k = c.labels[i]; if (k) { const p = mc.labels[i]; if (!top[p] || c.areas[k] > c.areas[top[p]]) top[p] = k; } }
  const keep = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) { const k = c.labels[i]; keep[i] = k && top[mc.labels[i]] === k ? 1 : 0; }
  return and(m, dilate(keep, W, H, r + 1));
}
function joinPass(m, W, H, res, r, minCore, bar) {
  const rb = bar / 2 * res;
  let core = erode(m, W, H, r);
  const inner = edt(not(m), W, H);
  for (let round = 0; round < 400; round++) {
    const c = components(core, W, H);
    const big = []; for (let i = 1; i <= c.n; i++) if (c.areas[i] >= minCore) big.push(i);
    if (big.length <= 1) return m;
    let main = big[0]; for (const i of big) if (c.areas[i] > c.areas[main]) main = i;
    let l = 0; for (const i of big) if (i !== main && (!l || c.areas[i] < c.areas[l])) l = i;
    const bb = c.bbox?.[l];
    let at = -1, cd = -1;
    const [lx0, ly0, lx1, ly1] = bb ? [bb.x0, bb.y0, bb.x1, bb.y1] : [0, 0, W - 1, H - 1];
    for (let y = ly0; y <= ly1; y++) for (let x = lx0; x <= lx1; x++) { const i = y * W + x; if (c.labels[i] === l && inner[i] > cd) { cd = inner[i]; at = i; } }
    if (at < 0) return m;
    const cx = at % W, cy = (at / W) | 0;
    let best = -1, bd = Infinity;
    for (const R of [12 * res, 40 * res, Math.max(W, H)]) {
      const x0 = Math.max(1, Math.floor(Math.min(lx0, cx) - R)), x1 = Math.min(W - 2, Math.ceil(Math.max(lx1, cx) + R));
      const y0 = Math.max(1, Math.floor(Math.min(ly0, cy) - R)), y1 = Math.min(H - 2, Math.ceil(Math.max(ly1, cy) + R));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const i = y * W + x, k = c.labels[i];
        if (!k || k === l || c.areas[k] < minCore || (core[i - 1] && core[i + 1] && core[i - W] && core[i + W])) continue;
        const d = (x - cx) ** 2 + (y - cy) ** 2; if (d < bd) { bd = d; best = i; }
      }
      if (best >= 0 && Math.sqrt(bd) <= R) break;
    }
    if (best < 0) return m;
    const bx = best % W, by = (best / W) | 0, L = Math.sqrt(bd) || 1, steps = Math.ceil(L / (rb * 0.4)) + 1;
    for (let k = 0; k <= steps + 1; k++) {
      const t = k / steps, x = cx + (bx - cx) * t, y = cy + (by - cy) * t;
      drawDisc(m, W, H, x, y, rb); drawDisc(core, W, H, x, y, rb - r + 0.5);
    }
  }
  return m;
}


// ---------------------------------------------------------------- stencil
// Words cut through a plate: inside the zone z (round the words) any strip of wood thinner than about 2 mm goes too,
// specks fall out, and every loose bit of wood (the middle of an o, a, e...) is held by a short straight bridge
// `bar` mm wide, up or down across the letter to the nearest wood, like a stencil.
export function stencilFix(m, W, H, res, z, bar = 2.4, minArea = 1.5) {
  m = or(andNot(m, z), and(open(m, W, H, 1.05 * res), z));
  m = removeSmall(m, W, H, minArea * res * res);
  const hb = bar / 2 * res, maxLen = 25 * res, r = 1.0 * res, minCore = 0.4 * res * res;
  for (let round = 0; round < 8; round++) {
    const c = components(erode(m, W, H, r), W, H);
    let main = 1; for (let i = 2; i <= c.n; i++) if (c.areas[i] > c.areas[main]) main = i;
    let n = 0;
    for (let l = 1; l <= c.n; l++) {
      if (l === main || c.areas[l] < minCore) continue;
      n++;
      const b = c.bbox[l], mid = (b.x0 + b.x1) >> 1;
      let best = null;
      for (let dx = 0; dx <= (b.x1 - b.x0) / 2 + 1 && !best; dx += Math.max(1, Math.round(res / 2))) for (const x of dx ? [mid - dx, mid + dx] : [mid]) {
        let y0 = -1, y1 = -1;
        for (let y = b.y0; y <= b.y1; y++) if (c.labels[y * W + x] === l) { if (y0 < 0) y0 = y; y1 = y; }
        if (y0 < 0) continue;
        for (const [ys, dir] of [[y0, -1], [y1, 1]]) {
          for (let k = 1; k < maxLen; k++) {
            const y = ys + dir * k; if (y < 0 || y >= H) break;
            const v = c.labels[y * W + x];
            if (v === l) break;
            if (v && c.areas[v] >= minCore) { if (!best || k < best.k) best = { x, ya: ys, yb: y, k }; break; }
          }
        }
        if (best) break;
      }
      if (best) drawRect(m, W, H, Math.round(best.x - hb), Math.min(best.ya, best.yb) - r - 1, Math.round(best.x + hb), Math.max(best.ya, best.yb) + r + 1);
    }
    if (!n) break;
  }
  // what still hangs on by less than about 2 mm falls out
  const core = erode(m, W, H, r), c = components(core, W, H);
  let main = 1; for (let i = 2; i <= c.n; i++) if (c.areas[i] > c.areas[main]) main = i;
  const keep = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) keep[i] = c.labels[i] === main ? 1 : 0;
  return and(m, dilate(keep, W, H, r + 0.6));
}

// ---------------------------------------------------------------- text
const scriptOf = s => /[܀-ݏ]/.test(s) ? 'Syrc' : /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/.test(s) ? 'Arab' : 'Latn';
const PUNCT = /[.,;:!?"“”()[\]{}«»\-–—،؛؟…]/g;
const TASHKEEL = /[ً-ْٰـ]/g;
const norm = s => s.replace(PUNCT, '').replace(TASHKEEL, '').replace(/[’']/g, '\'').toLowerCase();
function fontFor(s, font, style) {
  const sc = scriptOf(s);
  if (FONTS[font] && FONTS[font].script === sc) return font;
  if (sc === 'Syrc') return style === 'block' ? 'syrE' : 'syriac';
  return STYLE_FONTS[style][sc === 'Arab' ? 1 : 0];
}
// the words in order; `clean` drops punctuation, `upper` sets Latin words in capitals
function tokens(text, bigList, clean, upper) {
  const bigs = new Set(String(bigList || '').split(/[,،\n]+/).map(s => norm(s.trim())).filter(Boolean)), used = new Set();
  const out = [];
  for (let tok of String(text || '').split(/\s+/).filter(Boolean)) {
    let big = /\*/.test(tok);
    tok = tok.replace(/\*/g, '');
    let s = clean ? tok.replace(PUNCT, '') : tok;
    if (!s.trim()) continue;
    const key = norm(s);
    if (!big && bigs.has(key) && !used.has(key)) { big = true; used.add(key); }
    if (upper && scriptOf(s) === 'Latn') s = s.toUpperCase();
    out.push({ s, big, rtl: scriptOf(s) !== 'Latn' });
  }
  return out;
}
function makeShaper(ctx, notes) {
  const cache = new Map();
  return (s, font) => {
    const k = font + '\u0000' + s;
    if (!cache.has(k)) cache.set(k, (async () => {
      if (!ctx.text) return null;
      try { const r = await ctx.text(s, font); return r?.d?.length ? { d: r.d, b: r.bbox || bboxOf(r.d) } : null; } catch (e) { notes.push('The words could not be shaped: ' + e.message); return null; }
    })());
    return cache.get(k);
  };
}
// shape every word (at size 50). Latin words in the block and round styles are set letter by letter with the letter
// boxes just touching (tight, like carved lettering); the rest are set as whole words.
async function shapeWords(toks, font, style, shape, perChar) {
  const out = [];
  const H = await shape('H', fontFor('H', font, style)), cap = H ? -H.b.y0 : 35;
  for (const t of toks) {
    const fk = fontFor(t.s, font, style);
    const glyphs = []; let w = 0;
    if (perChar && !t.rtl) {
      let x = 0; const gap = (style === 'block' ? 0.035 : 0.03) * cap;
      for (const ch of [...t.s]) {
        const r = await shape(ch, fk); if (!r || r.b.w <= 0) continue;
        glyphs.push({ d: r.d, dx: x - r.b.x0, w: r.b.w, y0: r.b.y0, y1: r.b.y1 }); x += r.b.w + gap;
      }
      w = Math.max(0, x - gap);
    } else {
      const r = await shape(t.s, fk);
      if (r && r.b.w > 0) { glyphs.push({ d: r.d, dx: -r.b.x0, w: r.b.w, y0: r.b.y0, y1: r.b.y1 }); w = r.b.w; }
    }
    if (glyphs.length) out.push({ ...t, glyphs, w, y0: Math.min(...glyphs.map(g => g.y0)), y1: Math.max(...glyphs.map(g => g.y1)) });
  }
  return { words: out, cap };
}
// the box a line of these words fills: capitals for Latin, the usual height of the words for Arabic
function lineMetrics(words, cap, tight) {
  const rtl = words.filter(w => w.rtl);
  if (!rtl.length) return { yTop: -cap, yBot: 0 };
  const tops = words.map(w => w.y0).sort((a, b) => a - b), bots = words.map(w => w.y1).sort((a, b) => a - b);
  const q = (a, p) => a[Math.min(a.length - 1, Math.max(0, Math.round(p * (a.length - 1))))];
  return tight ? { yTop: q(tops, 0.5), yBot: q(bots, 0.5) } : { yTop: Math.min(-cap * 1.05, q(tops, 0.02)), yBot: Math.max(cap * 0.3, q(bots, 0.98)) };
}
const natWidth = (ws, gap) => ws.reduce((a, w) => a + w.w, 0) + gap * Math.max(0, ws.length - 1);
// place a line of words in the box [x0, x1] × [y0, y1]. mode: 'fill' stretches it to the width; 'just' keeps the
// letters about square and spreads the rest of the room between the words (or the letters of a lone word, up to
// `maxLetter` mm each), then centres what is left; 'center' keeps the letters square and centres the line.
function placeLine(ws, x0, x1, y0, y1, M, mode, { maxX = 1.15, maxLetter = Infinity } = {}) {
  const natW = natWidth(ws, M.gap), wBox = x1 - x0, sy = (y1 - y0) / (M.yBot - M.yTop);
  let sx = mode === 'fill' ? wBox / natW : Math.min(sy * (mode === 'center' ? 1 : maxX), wBox / natW);
  let wordX = 0, letterX = 0, off = 0;
  const room = wBox - natW * sx;
  if (mode === 'just' && room > 0.01) {
    if (ws.length > 1) wordX = room / (ws.length - 1);
    else if (ws[0].glyphs.length > 1) letterX = Math.min(maxLetter, room / (ws[0].glyphs.length - 1));
    off = (room - wordX * Math.max(0, ws.length - 1) - letterX * Math.max(0, ws[0].glyphs.length - 1) * (ws.length === 1 ? 1 : 0)) / 2;
  } else if (room > 0.01) off = room / 2;
  const rtl = ws.some(w => w.rtl), ds = [], oy = y0 - M.yTop * sy;
  let cur = rtl ? x1 - off : x0 + off;
  for (const w of ws) {
    const ww = w.w * sx + letterX * Math.max(0, w.glyphs.length - 1);
    const left = rtl ? cur - ww : cur;
    w.glyphs.forEach((g, k) => ds.push(...xform(g.d, [sx, 0, 0, sy, left + (g.dx + 0) * sx + letterX * k, oy])));
    cur = rtl ? cur - ww - M.gap * sx - wordX : cur + ww + M.gap * sx + wordX;
  }
  return { ds, sx, sy };
}

// ---------------------------------------------------------------- splitting a tall cross
const MAXP = 388;
// a puzzle knob hanging down from the cut at y = c (the part above carries it, the part below has the socket)
function knobOf(c, hr) {
  const nw = hr * 1.1, nh = hr * 0.5;
  return [rectD(-nw / 2, c - 0.8, nw / 2, c + nh + hr * 0.6), disc(0, c + nh + hr * 0.6, hr, 36)];
}
const knobDepth = hr => hr * 0.5 + hr * 1.6;
// a hanging loop on top of a piece made of words: it sits over the firm bit of wood nearest the middle of the top
// edge (yTop), so it never closes the top of a U. Returns { fn, hole, at() }: add fn before joinFirm, hole after.
function hangLoop(yTop, lr) {
  const loopY = yTop - lr * 0.95;
  let at = [0, loopY];
  const px = (C, x, y) => [(x - C.ox) * C.res, (y - C.oy) * C.res];
  return {
    room: disc(0, loopY - lr - 1, 0.05, 6),
    fn: (m, C) => {
      let best = null;
      for (const dy of [1.2, 2.2, 3.5]) {
        const yy = Math.round((yTop + dy - C.oy) * C.res);
        if (yy < 0 || yy >= C.H) continue;
        for (let x = 0; x < C.W;) {
          if (!m[yy * C.W + x]) { x++; continue; }
          let e = x; while (e < C.W && m[yy * C.W + e]) e++;
          const w = (e - x) / C.res, cx = C.ox + (x + e) / 2 / C.res;
          if (w >= 3 && (!best || Math.abs(cx) < Math.abs(best.cx))) best = { cx, w };
          x = e;
        }
        if (best) break;
      }
      const cx = best ? best.cx : 0, neck = Math.min(lr * 0.62, best ? best.w / 2 + 0.6 : lr * 0.6);
      at = [cx, loopY];
      const [X, Y] = px(C, cx, loopY);
      drawDisc(m, C.W, C.H, X, Y, lr * C.res);
      for (let y = loopY; y <= yTop + 2.5; y += 0.25) { const [x1, y1] = px(C, cx, y); drawDisc(m, C.W, C.H, x1, y1, neck * C.res); }
      return m;
    },
    hole: (m, C) => { const [X, Y] = px(C, at[0], at[1]); drawDisc(m, C.W, C.H, X, Y, Math.max(2.4, lr * 0.45) * C.res, 0); return m; },
    at: () => at,
  };
}

// ================================================================= 1. block letters
async function blockCross(o, ctx, out) {
  const { notes, warnings, steps } = out;
  const H = o.H, Wc = Math.min(H * 0.72, 385), sw = Math.max(36, Wc * 0.28), ya0 = H * 0.2, ya1 = H * 0.42;
  const shape = makeShaper(ctx, notes);
  const toks = tokens(o.text, o.big, true, true);
  const { words, cap } = await shapeWords(toks, o.font, 'block', shape, true);
  if (!words.length) { warnings.push('Type the words of the prayer or verse.'); return null; }
  const M = { ...lineMetrics(words, cap, true), gap: 0.3 * cap };
  M.gap = words.some(w => w.rtl) ? 0.22 * (M.yBot - M.yTop) : 0.28 * cap;
  const capR = M.yBot - M.yTop;
  // joints: a solid bar across the stem where a part ends (the cut goes through its middle)
  const jb = 7, cuts = [];
  const top0 = o.hang ? Math.max(5, Math.min(8, sw * 0.08)) * 2 + 1 : 0;
  for (let c = MAXP - top0; c < H - 20; c += MAXP - jb) cuts.push(Math.max(ya1 + 40, c - jb / 2));
  // regions top to bottom
  const regs = [{ y0: 0, y1: ya0, w: sw }, { y0: ya0, y1: ya1, w: Wc }];
  let y = ya1;
  for (const c of cuts) { regs.push({ y0: y, y1: c - jb / 2, w: sw }, { y0: c - jb / 2, y1: c + jb / 2, w: sw, joint: true }); y = c + jb / 2; }
  regs.push({ y0: y, y1: H, w: sw });
  const fillRegs = regs.filter(r => !r.joint);

  // one line from word i: as many words as make the line's height (stretched to width w) closest to s
  const nextLine = (i, w, s, rh) => {
    if (words[i].big) {
      const h0 = w * capR / words[i].w, hMax = Math.min(rh * 0.6, 3 * s);
      return { from: i, to: i + 1, h: Math.min(h0, Math.max(hMax, s)), big: true, capped: h0 > Math.max(hMax, s) };
    }
    let best = null;
    for (let j = i + 1; j <= words.length && !(j > i + 1 && words[j - 1].big); j++) {
      if (words[j - 1].big) break;
      const h = w * capR / natWidth(words.slice(i, j), M.gap), e = Math.abs(Math.log(h / s));
      if (!best || e < best.e) best = { from: i, to: j, h, e };
      if (h < s * 0.6) break;
    }
    const hMax = 1.45 * s;
    return { ...best, capped: best.h > hMax, h: Math.min(best.h, hMax) };
  };
  const ovOf = s => Math.max(1.2, Math.min(3, 0.1 * s));
  const allocate = s => {
    const ov = ovOf(s);
    let i = 0;
    const res = [];
    for (const r of regs) {
      if (r.joint) { res.push({ r, lines: [] }); continue; }
      const lines = []; let used = 0;
      const rh = r.y1 - r.y0;
      while (i < words.length) {
        const L = nextLine(i, r.w, s, rh), add = L.h - (lines.length ? ov : 0);
        if (used + add > rh) {
          const kIn = rh / (used + add), kOut = lines.length ? rh / used : Infinity;
          if (Math.abs(Math.log(kIn)) < Math.abs(Math.log(kOut)) && kIn > 0.72) { lines.push(L); used += add; i = L.to; }
          break;
        }
        lines.push(L); used += add; i = L.to;
      }
      res.push({ r, lines, used });
    }
    return { res, left: words.length - i, ov };
  };
  // the biggest normal line height that takes in all the words
  let lo = 2, hi = Math.max(20, sw * 1.2), best = null;
  for (let k = 0; k < 40; k++) {
    const s = (lo + hi) / 2, a = allocate(s);
    if (a.left === 0) { lo = s; best = { ...a, s }; } else hi = s;
  }
  if (!best) { best = { ...allocate(lo), s: lo }; warnings.push('There are too many words for this size: make the cross taller or use fewer words.'); }
  const s = best.s, ov = best.ov;
  if (s < 6) warnings.push(`The small lines come out only ${f1(s)} mm tall: make the cross taller or use fewer words, or the letters will be fragile.`);
  const empty = best.res.filter(x => !x.r.joint && !x.lines.length);
  if (empty.length) warnings.push('The words do not reach every part of the cross: type more words (or a longer prayer), or mark fewer big words.');

  // place the lines: each region's lines are stretched up or down a little to fill it exactly
  const lineDs = [], lineBoxes = [];
  for (const [ri, { r, lines }] of best.res.entries()) {
    const x0 = -r.w / 2, x1 = r.w / 2;
    if (!lines.length) { lineDs.push(rectD(x0, r.y0 - (ri ? ov / 2 : 0), x1, r.y1 + ov / 2)); continue; }
    const top = r.y0 - (ri ? ov / 2 : 0), bot = r.y1 + (ri < best.res.length - 1 ? ov / 2 : 0);
    const sum = lines.reduce((a, L) => a + L.h, 0), k = (bot - top + ov * (lines.length - 1)) / sum;
    let yy = top;
    for (const L of lines) {
      const h = L.h * k, ws = words.slice(L.from, L.to);
      const p = placeLine(ws, x0, x1, yy, yy + h, M, L.capped ? 'just' : 'fill', { maxX: 1.5, maxLetter: L.big ? 0.45 * h : 0.25 * h });
      lineDs.push(...p.ds); lineBoxes.push({ y0: yy, y1: yy + h, big: L.big });
      // an Arabic line sits on a thin rail along its baseline that ties its words together
      if (ws.some(w => w.rtl)) { const yb = yy - M.yTop * p.sy, rh = Math.max(2.2, Math.min(4, 0.07 * h)); lineDs.push(rectD(x0 + 0.5, yb - rh * 0.75, x1 - 0.5, yb + rh * 0.25)); }
      yy += h - ov;
    }
  }
  const seams = []; for (let k = 1; k < lineBoxes.length; k++) if (lineBoxes[k].y0 < lineBoxes[k - 1].y1 + 0.5) seams.push([lineBoxes[k].y0, lineBoxes[k - 1].y1]);
  const jointDs = best.res.filter(x => x.r.joint).map(x => rectD(-sw / 2, x.r.y0 - 0.2, sw / 2, x.r.y1 + 0.2));
  let hang = o.hang;
  if (hang && !cuts.length && H + top0 > 394) { hang = false; notes.push('There is no room on the bed for a hanging loop above a cross this tall: glue a small sawtooth hanger on the back.'); }
  const lr = Math.max(5, Math.min(8, sw * 0.08)), loop = hang ? hangLoop(0, lr) : null;

  // pieces: cut across the joint bars
  const bands = [], edges = [-50, ...cuts, H + 50];
  for (let i = 0; i + 1 < edges.length; i++) bands.push([edges[i], edges[i + 1]]);
  const parts = [], lay = [];
  for (const [i, [yA, yB]] of bands.entries()) {
    const mine = lineDs.filter(d => { const b = bboxOf([d]); return b && b.y1 > yA - 1 && b.y0 < yB + 1; });
    const layers = [
      { add: [...mine, ...jointDs.filter(d => { const b = bboxOf([d]); return b.y1 > yA && b.y0 < yB; }), ...(i === 0 && loop ? [loop.room] : [])], grow: 0.1 },
      { fn: seamFillet(seams) },
      { fn: (m, C) => and(m, C.raster([rectD(-1000, yA, 1000, yB)])) },
      ...(i === 0 && loop ? [{ fn: loop.fn }] : []),
      { fn: (m, C) => joinFirm(m, C.W, C.H, C.res, 3.0) },
      ...(i === 0 && loop ? [{ fn: loop.hole }] : []),
    ];
    const res = Math.min(7, Math.max(4.5, Math.sqrt(4.2e6 / ((Wc + 10) * (Math.min(yB, H + 10) - Math.max(yA, -10) + 10)))));
    const d = traced(layers, { pad: 3, res, bridge: 3.0, minIsland: 2, minHole: 0.5, smooth: 0.16 });
    const b = bboxOf([d]);
    const multi = bands.length > 1;
    parts.push({ name: multi ? 'cross-' + (i + 1) : 'cross', label: multi ? `Cross part ${i + 1} of ${bands.length}${i === 0 ? ' (top, with the arms)' : i === bands.length - 1 ? ' (bottom)' : ''}` : 'Word cross (one piece)',
      w: f(b.w), h: f(b.h), cut: moveD([d], -b.x0, -b.y0), eng: [], score: [], res: 10, ...(i === 0 ? { main: true } : {}), ...(i === 0 && loop ? { hang: [f(loop.at()[0] - b.x0), f(loop.at()[1] - b.y0)] } : {}) });
    lay.push({ name: parts[parts.length - 1].name, x: b.x0, y: b.y0 });
  }
  return { parts, lay, cuts, Wc, sw, s, nLines: lineBoxes.length, spliceW: sw - 8, joint: 'bar' };
}

// ================================================================= 2. round panel
async function roundPanel(o, ctx, out) {
  const { notes, warnings } = out;
  let D = o.H;
  const maxD = o.hang ? 374 : 390;
  if (D > maxD) { D = maxD; notes.push(`A round panel is kept to ${maxD} mm across so it fits the 400 mm bed in one piece${o.hang ? ' with its hanging loop' : ''}.`); }
  const R = D / 2;
  const shape = makeShaper(ctx, notes);
  const toks = tokens(o.text, '', true, true);
  const { words, cap } = await shapeWords(toks, o.font, 'round', shape, true);
  if (!words.length) { warnings.push('Type the words of the prayer or verse.'); return null; }
  const M = lineMetrics(words, cap, true);
  const capR = M.yBot - M.yTop;
  M.gap = words.some(w => w.rtl) ? 0.25 * capR : 0.3 * cap;
  const rtl = words.filter(w => w.rtl).length * 2 > words.length;
  const edge = TEXTCROSS_EDGES[o.edge] ? o.edge : 'cross';
  const rimC = edge === 'cross' || edge === 'both', rimO = edge === 'ring' || edge === 'both', rb = Math.max(2.6, D * 0.009);
  // the cross opening (centre at 0, 0)
  const cw = D * 0.12, sy0 = -D * 0.33, sy1 = D * 0.3, ay0 = -D * 0.18, ay1 = -D * 0.07, ah = D * 0.26;
  const openPts = [[-cw / 2, sy0], [cw / 2, sy0], [cw / 2, ay0], [ah, ay0], [ah, ay1], [cw / 2, ay1], [cw / 2, sy1], [-cw / 2, sy1], [-cw / 2, ay1], [-ah, ay1], [-ah, ay0], [-cw / 2, ay0]];
  const opening = poly(openPts);
  const wordQ = (() => { const a = words.map(w => w.w).sort((p, q) => p - q); return 0.8 * a[Math.floor(0.85 * (a.length - 1))]; })();
  const lay = s => {
    const ov = Math.max(1.2, 0.1 * s), gapH = rimC ? rb - ov : Math.max(2.5, 0.45 * s), gapV = rimC ? rb - ov : Math.max(2, 0.3 * s);
    const Rin = rimO ? R - rb + ov : R, rows = [];
    for (let y = -R + (rimO ? rb - ov : 0); y + s <= R - (rimO ? rb - ov : 0) + 0.01; y += s - ov) {
      const yy = Math.max(Math.abs(y), Math.abs(y + s));
      if (yy >= Rin) continue;
      const half = Math.sqrt(Rin * Rin - yy * yy) - (rimO ? 0 : 0.6);
      let segs = [[-half, half]];
      const cutOut = (a, b) => { segs = segs.flatMap(([u, v]) => b <= u || a >= v ? [[u, v]] : [[u, a], [b, v]].filter(([p, q]) => q - p > 0)); };
      if (y < sy1 + gapV && y + s > sy0 - gapV) cutOut(-cw / 2 - gapH, cw / 2 + gapH);
      if (y < ay1 + gapV && y + s > ay0 - gapV) cutOut(-ah - gapH, ah + gapH);
      segs = segs.filter(([u, v]) => v - u >= Math.max(1.6 * s, 10, wordQ * s / capR));
      if (rtl) segs.reverse();
      if (segs.length) rows.push({ y, segs });
    }
    // fill the segments in reading order
    const sy = s / capR, placed = [];
    let i = 0, skipped = 0, total = 0, empty = 0;
    for (const row of rows) for (const [u, v] of row.segs) {
      const w = v - u; total += w;
      if (i >= words.length) { empty += w; continue; }
      let j = i + 1;
      if (words[i].w * sy * (words[i].rtl ? 0.58 : 0.72) > w) { skipped++; empty += 1.5 * w; continue; } // a word this long does not fit here
      while (j < words.length && natWidth(words.slice(i, j + 1), M.gap) * sy * 0.9 <= w) j++;
      placed.push({ from: i, to: j, x0: u, x1: v, y0: row.y, y1: row.y + s }); i = j;
    }
    return { placed, left: words.length - i, rows, ov, skipped, gaps: total ? empty / total : 1 };
  };
  // the line size that takes all the words and leaves the fewest empty places in the rows (the biggest of the near-best)
  const tries = [];
  for (let s = D * 0.12; s >= 3; s *= 0.985) { const a = lay(s); if (a.left === 0) tries.push({ ...a, s }); }
  let best = null;
  if (tries.length) { const g = Math.min(...tries.map(a => a.gaps)); best = tries.find(a => a.gaps <= g + 0.02); }
  if (!best) { best = { ...lay(3), s: 3 }; warnings.push('There are too many words for this size: make the panel bigger or use fewer words.'); }
  const s = best.s;
  if (s < 6) warnings.push(`The lines come out only ${f1(s)} mm tall: make the panel bigger or use fewer words, or the letters will be fragile.`);
  const ds = [];
  // Arabic lines sit on a thin rail along their baseline (like a long kashida) that ties the words of a line together
  const rails = [], railH = Math.max(2.2, 0.08 * s);
  best.placed.forEach((p, k) => {
    const last = k === best.placed.length - 1, ws = words.slice(p.from, p.to);
    const r = placeLine(ws, p.x0, p.x1, p.y0, p.y1, M, last ? 'center' : 'just', { maxX: 1.3, maxLetter: 0.12 * s });
    ds.push(...r.ds);
    if (ws.some(w => w.rtl)) {
      const yb = p.y0 - M.yTop * r.sy, bb = bboxOf(r.ds);
      const a = Math.max(p.x0, Math.min(bb.x0, p.x0 + (rimC || rimO ? 0 : 0))), b = Math.min(p.x1, bb.x0 + bb.w);
      rails.push(rectD(last ? a + railH : p.x0, yb - railH * 0.75, last ? b - railH : p.x1, yb + railH * 0.25));
    }
  });
  ds.push(...rails);
  // rims, hanging loop
  const add = [...ds];
  const lr = Math.max(5, D * 0.02), hang = o.hang, loop = hang ? hangLoop(-R + (rimO ? 0 : best.placed.length ? Math.min(...best.placed.map(p => p.y0)) + R : 0), lr) : null;
  const outer = rimO ? [disc(0, 0, R, 180)] : [];
  const layers = [
    { add: [...add, ...(loop ? [loop.room] : [])], grow: 0.1 },
    { fn: seamFillet(best.rows.slice(1).map(r => [r.y, r.y + best.ov])) },
    ...(rimO ? [{ add: outer, fn: (m, C) => { const a = C.raster(outer), ring = andNot(a, erode(a, C.W, C.H, rb * C.res)); return m.map((v, i2) => v | ring[i2]); } }] : []),
    ...(rimC ? [{ fn: (m, C) => { const o2 = C.raster([opening]), g = dilate(o2, C.W, C.H, rb * C.res); const r2 = new Uint8Array(m.length); for (let i2 = 0; i2 < m.length; i2++) r2[i2] = (m[i2] | g[i2]) & (o2[i2] ^ 1); return r2; } }] : [{ sub: [opening] }]),
    ...(loop ? [{ fn: loop.fn }] : []),
    { fn: (m, C) => joinFirm(m, C.W, C.H, C.res, 3.0) },
    ...(loop ? [{ fn: loop.hole }] : []),
  ];
  const d = traced(layers, { pad: 3, res: Math.min(8, Math.max(5, Math.sqrt(4.2e6 / ((D + 20) * (D + 20))))), bridge: 3.0, minIsland: 2, minHole: 0.5, smooth: 0.16 });
  const b = bboxOf([d]);
  const parts = [{ name: 'panel', label: 'Round word panel (one piece)', w: f(b.w), h: f(b.h), cut: moveD([d], -b.x0, -b.y0), eng: [], score: [], res: 10, main: true, ...(loop ? { hang: [f(loop.at()[0] - b.x0), f(loop.at()[1] - b.y0)] } : {}) }];
  return { parts, lay: [{ name: 'panel', x: b.x0, y: b.y0 }], cuts: [], D, s, nLines: best.placed.length, edge };
}

// ================================================================= 3. calligraphy plate
// a small flower flourish of our own, pointing up, centred at (0, 0), u tall
function fleur(u) {
  const ds = [];
  ds.push(leafAlong(bez([0, 0.02 * u], [0, -0.15 * u], [0, -0.35 * u], [0, -0.5 * u], 18), 0.2 * u, 0.42, 0.55));
  for (const s of [-1, 1]) {
    ds.push(leafAlong(bez([s * 0.03 * u, -0.02 * u], [s * 0.12 * u, -0.32 * u], [s * 0.42 * u, -0.36 * u], [s * 0.4 * u, -0.1 * u], 22), 0.14 * u, 0.4, 0.6));
    ds.push(leafAlong(spiralPts(s * 0.31 * u, -0.08 * u, 0.09 * u, 0.02 * u, s > 0 ? 0 : Math.PI, 0.7, s, 16), 0.06 * u, 0.1, 1));
    ds.push(leafAlong(bez([s * 0.02 * u, 0.2 * u], [s * 0.1 * u, 0.32 * u], [s * 0.3 * u, 0.36 * u], [s * 0.36 * u, 0.24 * u], 16), 0.075 * u, 0.25, 0.9));
  }
  ds.push(roundRect(-0.15 * u, 0.06 * u, 0.15 * u, 0.13 * u, 0.03 * u));
  ds.push(leafAlong(bez([0, 0.13 * u], [0, 0.22 * u], [0, 0.32 * u], [0, 0.44 * u], 10), 0.09 * u, 0.15, 1));
  return ds;
}
// the plate: a stem and arms, each end a rounded trefoil (a big lobe and a smaller one each side)
function platePolys(W, H, sw, ya) {
  const hw = sw / 2, polys = [];
  const R0 = hw * 1.02, R1 = hw * 0.66;
  const ends = [[0, 0, 0, -1], [-W / 2, ya, -1, 0], [W / 2, ya, 1, 0], [0, H, 0, 1]];
  const cOf = ([tx, ty, dx, dy]) => [tx - dx * R0, ty - dy * R0];
  const [, ct] = cOf(ends[0]), [cl] = cOf(ends[1]), [cr] = cOf(ends[2]), [, cb] = cOf(ends[3]);
  polys.push([[-hw, ct], [hw, ct], [hw, cb], [-hw, cb]]);
  polys.push([[cl, ya - hw], [cr, ya - hw], [cr, ya + hw], [cl, ya + hw]]);
  for (const e of ends) {
    const [tx, ty, dx, dy] = e, [cx, cy] = cOf(e), px = -dy, py = dx;
    polys.push(circPts(cx, cy, R0, 56));
    for (const s of [-1, 1]) polys.push(circPts(tx - dx * hw * 1.72 + px * s * hw * 0.98, ty - dy * hw * 1.72 + py * s * hw * 0.98, R1, 40));
    // a waist between the lobes and the bar
    polys.push([[tx - dx * hw * 2.3 + px * hw, ty - dy * hw * 2.3 + py * hw], [tx - dx * hw * 1.6 + px * hw * 1.25, ty - dy * hw * 1.6 + py * hw * 1.25], [tx - dx * hw * 1.6 - px * hw * 1.25, ty - dy * hw * 1.6 - py * hw * 1.25], [tx - dx * hw * 2.3 - px * hw, ty - dy * hw * 2.3 - py * hw]]);
  }
  return polys;
}
// the run of wood across the row y that holds x = 0 (from the plate's outline polygons)
function runAt(polys, y) {
  const iv = [];
  for (const P of polys) {
    const xs = [];
    for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; if ((p[1] <= y) !== (q[1] <= y)) xs.push(p[0] + (y - p[1]) * (q[0] - p[0]) / (q[1] - p[1])); }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) iv.push([xs[k], xs[k + 1]]);
  }
  iv.sort((a, b) => a[0] - b[0]);
  let cur = null;
  for (const [a, b] of iv) {
    if (cur && a <= cur[1] + 0.01) cur[1] = Math.max(cur[1], b);
    else { if (cur && cur[0] <= 0 && cur[1] >= 0) return cur; cur = [a, b]; }
  }
  return cur && cur[0] <= 0 && cur[1] >= 0 ? cur : [0, 0];
}
async function calligraphyCross(o, ctx, out) {
  const { notes, warnings } = out;
  const H = o.H, W = Math.min(H * 0.74, 385), sw = W * 0.29, ya = H * 0.31, hw = sw / 2;
  const how = TEXTCROSS_HOW[o.how] ? o.how : 'cut', cut = how === 'cut';
  const shape = makeShaper(ctx, notes);
  const toks = tokens(o.text, '', false, false);
  const { words, cap } = await shapeWords(toks, o.font, 'calligraphy', shape, false);
  if (!words.length) { warnings.push('Type the words of the prayer or verse.'); return null; }
  const M = lineMetrics(words, cap, false);
  const capR = M.yBot - M.yTop;
  M.gap = 0.3 * cap;
  const polys = platePolys(W, H, sw, ya);
  // flourishes: one in each rounded end (pointing out), the top one under the hanging hole
  const u = Math.min(sw * 0.62, H * 0.085), R0 = hw * 1.02;
  const fl = [
    { x: 0, y: R0 * 1.12, rot: 0 },
    { x: -W / 2 + R0 * 1.02, y: ya, rot: -90 },
    { x: W / 2 - R0 * 1.02, y: ya, rot: 90 },
    { x: 0, y: H - R0 * 1.02, rot: 180 },
  ];
  const flDs = fl.flatMap(({ x, y, rot }) => { const a = rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return xform(fleur(u), [c, s, -s, c, x, y]); });
  const flBox = fl.map(({ x, y }) => ({ x0: x - u * 0.52, x1: x + u * 0.52, y0: y - u * 0.52, y1: y + u * 0.52 }));
  const m = Math.max(4, sw * 0.07);
  const yT0 = flBox[0].y1 + m * 0.8, yT1 = flBox[3].y0 - m * 0.8;
  // joints across the stem below the arms: a band with no words where the puzzle tab goes
  const hr = Math.max(5, Math.min(hw * 0.3, 11)), kh = knobDepth(hr), cuts = [];
  for (let c = MAXP - kh - 4; c < H - 30; c += MAXP - kh - 6) cuts.push(c);
  const noText = cuts.map(c => [c - 4, c + kh + 4]);
  const avail = (y, h) => {
    let xl = -Infinity, xr = Infinity;
    for (const yy of [y - m * 0.6, y, y + h / 2, y + h, y + h + m * 0.6]) { const [a, b] = runAt(polys, yy); xl = Math.max(xl, a); xr = Math.min(xr, b); }
    xl += m; xr -= m;
    for (const bx of flBox) if (y < bx.y1 + 1 && y + h > bx.y0 - 1) { if (bx.x1 < 0) xl = Math.max(xl, bx.x1 + m * 0.5); else if (bx.x0 > 0) xr = Math.min(xr, bx.x0 - m * 0.5); }
    return [xl, xr];
  };
  const lineGap0 = cut ? 2.2 : 0.6;
  const layout = (s, extra) => {
    const sc = s / capR, lines = [], gap = lineGap0 + extra;
    let y = yT0, i = 0;
    while (i < words.length) {
      if (y + s > yT1 + 0.01) return null;
      const band = noText.find(([a, b]) => y < b && y + s > a);
      if (band) { y = band[1]; continue; }
      const [xl, xr] = avail(y, s), w = xr - xl;
      if (w < s * 1.2) { y += s * 0.25; continue; }
      let j = i + 1;
      while (j < words.length && natWidth(words.slice(i, j + 1), M.gap) * sc <= w) j++;
      if (natWidth(words.slice(i, j), M.gap) * sc > w * 1.3) return null;
      lines.push({ from: i, to: j, x0: xl, x1: xr, y0: y, y1: y + s }); i = j; y += s + gap;
    }
    return { lines, end: y - gap };
  };
  let lo = 3, hi = sw * 0.5, s = 0, best = null;
  for (let k = 0; k < 36; k++) { const t = (lo + hi) / 2, a = layout(t, 0); if (a) { lo = t; s = t; best = a; } else hi = t; }
  if (!best) { s = lo; best = layout(lo, 0) || { lines: [], end: yT0 }; warnings.push('There are too many words for this size: make the cross taller or use fewer words.'); }
  // spread the lines to fill the height
  let lo2 = 0, hi2 = s * 0.6;
  for (let k = 0; k < 20; k++) { const t = (lo2 + hi2) / 2, a = layout(s, t); if (a) { lo2 = t; best = a; } else hi2 = t; }
  const capMM = s * cap / capR;
  if (capMM < (cut ? 6 : 4)) warnings.push(`The letters come out only ${f1(capMM)} mm tall: make the cross taller, use fewer words, or engrave them.`);
  const textDs = [];
  for (const L of best.lines) {
    const ws = words.slice(L.from, L.to), sc = s / capR, natW = natWidth(ws, M.gap) * sc;
    const p = placeLine(ws, L.x0, L.x1, L.y0, L.y1, M, natW > L.x1 - L.x0 ? 'fill' : 'center');
    textDs.push(...p.ds);
  }
  // plate and pieces
  const plateDs = polys.map(poly);
  const hang = o.hang, holeY = Math.max(6, R0 * 0.22), holeR = 2.6;
  const bands = [], edges = [-50, ...cuts, H + 50];
  for (let i = 0; i + 1 < edges.length; i++) bands.push([edges[i], edges[i + 1]]);
  const parts = [], lay = [];
  for (const [i, [yA, yB]] of bands.entries()) {
    const top = i ? yA : -1000, region = [rectD(-1000, top, 1000, yB), ...(i ? knobOf(yA, hr) : [])];
    const sock = i < cuts.length ? knobOf(yB, hr) : [];
    const inBand = ds => ds.filter(d => { const b = bboxOf([d]); return b && b.y1 > yA - 20 && b.y0 < yB + 20; });
    const subs = cut ? [...inBand(textDs), ...inBand(flDs)] : [];
    const layers = [
      { add: plateDs },
      { fn: (mm, C) => and(mm, C.raster(region)) },
      ...(sock.length ? [{ sub: sock }] : []),
      ...(subs.length ? [{ sub: subs }, { fn: (mm, C) => stencilFix(mm, C.W, C.H, C.res, dilate(C.raster(subs), C.W, C.H, 2.5 * C.res), 2.4) }] : []),
      ...(i === 0 && hang ? [{ sub: [disc(0, holeY, holeR, 32)] }] : []),
    ];
    const hgt = Math.min(yB, H) - Math.max(yA, 0);
    const res = Math.min(8, Math.max(5, Math.sqrt(4.5e6 / ((W + 10) * (hgt + 10)))));
    const d = traced(layers, { pad: 3, res, bridge: 2.2, minIsland: 0.8, minHole: 0.3, smooth: 0.14 });
    const b = bboxOf([d]);
    const eng = cut ? [] : [...inBand(textDs), ...inBand(flDs)].filter(dd => { const bb = bboxOf([dd]); return bb && (bb.y0 + bb.y1) / 2 >= yA && (bb.y0 + bb.y1) / 2 < yB; });
    const multi = bands.length > 1;
    parts.push({ name: multi ? 'cross-' + (i + 1) : 'cross', label: multi ? `Cross part ${i + 1} of ${bands.length}${i === 0 ? ' (top, with the arms)' : i === bands.length - 1 ? ' (bottom)' : ''}` : 'Calligraphy cross (one piece)',
      w: f(b.w), h: f(b.h), cut: moveD([d], -b.x0, -b.y0), eng: eng.length ? moveD(eng, -b.x0, -b.y0) : [], score: [], res: 12, ...(i === 0 ? { main: true } : {}), ...(i === 0 && hang ? { hang: [f(-b.x0), f(holeY - b.y0)] } : {}) });
    lay.push({ name: parts[parts.length - 1].name, x: b.x0, y: b.y0 });
  }
  return { parts, lay, cuts: cuts.map(c => c + kh / 2), Wc: W, sw, s: capMM, nLines: best.lines.length, spliceW: sw - 10, joint: 'tab', how };
}

// ================================================================= entry point
export async function textcrossParts(opts = {}, ctx = {}) {
  const notes = [], warnings = [], steps = [];
  const style = TEXTCROSS_STYLES[opts.style] ? opts.style : 'block';
  const preset = TEXTCROSS_PRESETS[opts.preset] ? opts.preset : 'lords';
  const typed = opts.text != null && String(opts.text).trim() ? String(opts.text) : '';
  const text = typed || TEXTCROSS_PRESETS[preset].text || TEXTCROSS_PRESETS.lords.text;
  const big = opts.big != null ? String(opts.big) : TEXTCROSS_PRESETS[preset].big;
  const H = Math.max(200, Math.min(600, +opts.H || (style === 'round' ? 300 : 400)));
  const font = opts.font || STYLE_FONTS[style][0];
  const o = { ...opts, style, text, big, H, font, hang: opts.hang !== false, how: opts.how, edge: opts.edge };
  const out = { notes, warnings, steps };
  const r = style === 'round' ? await roundPanel(o, ctx, out) : style === 'calligraphy' ? await calligraphyCross(o, ctx, out) : await blockCross(o, ctx, out);
  if (!r) return { parts: [], notes, warnings, steps, sizeText: '', title: 'Text cross' };
  const parts = r.parts, lay = [...r.lay];
  // splice plates across the back of each joint
  if (r.cuts.length) {
    const spW = Math.max(16, r.spliceW), spL = Math.min(140, Math.max(80, r.sw * 1.4));
    r.cuts.forEach((c, k) => {
      const d = poly(roundRectPts(0, 0, spW, spL, Math.min(5, spW / 4)));
      parts.push({ name: 'splice-' + (k + 1), label: `Splice plate ${k + 1} (glue across the back of joint ${k + 1})`, w: f(spW), h: f(spL), cut: [d], eng: [], score: [], res: 12 });
      lay.unshift({ name: 'splice-' + (k + 1), x: -spW / 2, y: c - spL / 2 });
    });
  }
  const lx = Math.min(...lay.map(l => l.x)), ly = Math.min(...lay.map(l => l.y));
  const view = { layout: lay.map(l => ({ name: l.name, x: f(l.x - lx), y: f(l.y - ly) })) };
  const main = parts[0], multi = r.cuts.length > 0, nParts = parts.filter(p => /^cross/.test(p.name)).length;
  const rtl = scriptOf(text) !== 'Latn';
  // ---- notes and steps
  if (style === 'round') {
    notes.push(`A round panel ${f1(r.D)} mm across in one piece: ${r.nLines} lines of words about ${f1(r.s)} mm tall round a cross-shaped opening.`);
    notes.push('The words hold each other where the lines touch, so it is all one piece. Lift it out of the sheet slowly.');
  } else if (style === 'block') {
    notes.push(`A cross ${f1(H)} mm tall and ${f1(r.Wc)} mm across made only of the words: ${r.nLines} lines, the small ones about ${f1(r.s)} mm tall.`);
    notes.push('Each line is stretched to the width of the cross and touches the lines above and below it, so the letters hold together in one piece. Words marked *like this* in the text, or listed as big words, stand alone and big.');
  } else {
    notes.push(`A budded cross plate ${f1(H)} mm tall and ${f1(r.Wc)} mm across, ${r.nLines} lines of words about ${f1(r.s)} mm tall, ${r.how === 'cut' ? 'cut through as a stencil' : 'engraved'}, with a flower flourish in each rounded end.`);
    if (r.how === 'cut') notes.push('The middles of letters like o, a and e are held by small wood bridges, like a stencil. Hold it up to a light or set a coloured board behind it.');
  }
  if (multi) notes.push(`It is taller than the 400 mm bed, so it is cut in ${nParts} parts across the stem${r.joint === 'bar' ? ' through a plain joint bar' : ' with a puzzle tab'}, and a splice plate glues across the back of each joint.`);
  if (rtl) notes.push('Check the spelling of the typed words before cutting.');
  steps.push('Cut it from 3 mm plywood or MDF (or acrylic). Lift it out slowly and push out any small bits left in the letters.',
    'Sand the burn marks off lightly and wipe the soot away.');
  if (multi) steps.push('Lay the parts face down in order and glue the joints. Glue each splice plate across the back of its joint and press it flat under weights until dry.');
  steps.push(style === 'calligraphy' && r.how === 'cut' ? 'Paint or stain it. A dark or gold board glued behind makes the cut words stand out.' : 'Paint or stain it: white, gold or black look good on a wall.');
  steps.push(o.hang ? 'Hang it on a small nail through the hole at the top.' : 'Fix it to the wall with picture hanging strips on the back, or stand it on a shelf.');
  const sizeText = style === 'round' ? `${f1(main.w)} × ${f1(main.h)} mm round word panel` : `${f1(H)} × ${f1(r.Wc)} mm ${style === 'block' ? 'word cross' : 'calligraphy cross'}${multi ? `, in ${nParts} parts` : ''}`;
  return { parts, notes, warnings, steps, sizeText, title: 'Text cross', view };
}
