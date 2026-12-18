// "Finished look": a picture of the piece as it will look once cut and put together.
// Pure string building (no DOM), so it runs in the page, in a worker or in Node tests.
// Units inside the scene are mm; the outer <svg> is sized in px.

const C = 0.8660254, S = 0.5;
const f = v => +(+v).toFixed(3);
const WOOD = '#dcb27c', WOOD_EDGE = '#a9773f', BURN = '#4a2a12', ENG = '#3a210d';
export const COPYRIGHT = '© Doctor Saleem Andraws';

let uid = 0;
function defs(id) {
  return `<defs>
<linearGradient id="${id}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7f1e8"/><stop offset="1" stop-color="#e6d9c6"/></linearGradient>
<filter id="${id}grain" x="-2%" y="-2%" width="104%" height="104%" color-interpolation-filters="sRGB">
<feTurbulence type="fractalNoise" baseFrequency="0.012 0.28" numOctaves="2" seed="11" result="n"/>
<feColorMatrix in="n" type="matrix" values="0 0 0 0 0.45  0 0 0 0 0.27  0 0 0 0 0.10  1.1 0 0 0 -0.42" result="g"/>
<feComposite in="g" in2="SourceAlpha" operator="in" result="g2"/>
<feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="g2"/></feMerge></filter>
<filter id="${id}soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4"/></filter>

</defs>`;
}

// Only the closed outlines of a cut (a puzzle's inside lines are open: they are drawn as burnt lines, not filled).
export function closedOnly(d) {
  return (String(d || '').match(/M[^M]*/g) || []).filter(p => /[Zz]\s*$/.test(p)).join('');
}
// One wooden face: outline (evenodd, holes see-through), grain, engraving, burnt cut edge.
function face(id, cut, eng, shade = 0, extra = '') {
  const all = cut.join(' '), d = closedOnly(all) || all;
  let s = `<path d="${d}" fill="${WOOD}" fill-rule="evenodd" filter="url(#${id}grain)"/>`;
  if (shade > 0) s += `<path d="${d}" fill="#000" fill-opacity="${shade}" fill-rule="evenodd"/>`;
  if (shade < 0) s += `<path d="${d}" fill="#fff" fill-opacity="${-shade}" fill-rule="evenodd"/>`;
  s += extra;
  if (eng) s += `<path d="${eng}" fill="${ENG}" fill-opacity=".9" fill-rule="evenodd" stroke="${ENG}" stroke-opacity=".35" stroke-width="0.12"/>`;
  s += `<path d="${all}" fill="none" stroke="${BURN}" stroke-width="0.55" stroke-linejoin="round"/>`;
  return s;
}
// The board's thickness, drawn as a darker copy pushed back by (dx, dy).
function edge(cut, dx, dy, steps = 6) {
  const d = closedOnly(cut.join(' ')) || cut.join(' ');
  let s = '';
  for (let i = steps; i >= 1; i--) s += `<path d="${d}" transform="translate(${f(dx * i / steps)} ${f(dy * i / steps)})" fill="${WOOD_EDGE}" fill-rule="evenodd"${i === steps ? ` stroke="${BURN}" stroke-width="0.35"` : ` stroke="${WOOD_EDGE}" stroke-width="0.3"`}/>`;
  return s;
}
const mat = m => `matrix(${m.map(f).join(' ')})`;
const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

// Wrap a scene (with its bbox) into a finished picture.
function picture(id, body, bb, { pad = 0.12, px = 1000, note = '' } = {}) {
  const w = bb.x1 - bb.x0, h = bb.y1 - bb.y0, p = Math.max(w, h) * pad;
  const X0 = bb.x0 - p, Y0 = bb.y0 - p, W = w + 2 * p, H = h + 2 * p * 1.25;
  const k = px / Math.max(W, H);
  const fs = Math.max(W, H) * 0.022;
  const mark = `<text x="${f(X0 + W - p * 0.4)}" y="${f(Y0 + H - p * 0.35)}" text-anchor="end" font-family="system-ui, -apple-system, Segoe UI, Arial, sans-serif" font-size="${f(fs)}" fill="#6b5a48" fill-opacity=".75">${COPYRIGHT}${note ? ' · ' + note : ''}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${f(X0)} ${f(Y0)} ${f(W)} ${f(H)}" width="${Math.round(W * k)}" height="${Math.round(H * k)}">${defs(id)}<rect x="${f(X0)}" y="${f(Y0)}" width="${f(W)}" height="${f(H)}" fill="url(#${id}bg)"/>${body}${mark}</svg>`;
  return { svg, width: Math.round(W * k), height: Math.round(H * k) };
}

// ---------- boxes (isometric) ----------
// screen u = (x - y)·cos30, v = (x + y)·sin30 - z; we look from +x, +y, +z.
function boxLook(id, res) {
  const P = Object.fromEntries(res.pieces.map(p => [p.name, p]));
  const v = res.view, t = v.t || 3;
  const front = P.front, right = P.right;
  const X = front.w, Z = front.h, Y = right.w;
  const topP = P.lid || P.top;
  const mFront = [C, S, 0, 1, -C * Y, S * Y - Z];
  const mRight = [C, -S, 0, 1, C * (X - Y), S * (X + Y) - Z];
  const mTop = z => [C, S, -C, S, 0, -z];
  let s = '';
  // floor shadow
  const fl = [[0, 0], [X, 0], [X, Y], [0, Y]].map(([x, y]) => [C * (x - y) + 3, S * (x + y) + 3]);
  s += `<path d="M${fl.map(p => p.map(f).join(' ')).join('L')}Z" fill="#3b2a18" fill-opacity=".35" filter="url(#${id}soft)"/>`;
  // walls
  s += `<g transform="${mat(mFront)}">${face(id, front.cut, front.eng, 0.02)}</g>`;
  s += `<g transform="${mat(mRight)}">${face(id, right.cut, right.eng, 0.2)}</g>`;
  if (v.project === 'tissue' && topP) {
    // dark inside, then the top with its opening, then a tissue rising from it
    s += `<g transform="${mat(mTop(Z))}"><rect x="${f(t)}" y="${f(t)}" width="${f(X - 2 * t)}" height="${f(Y - 2 * t)}" fill="#2a1a0d"/>${face(id, topP.cut, topP.eng, -0.06)}</g>`;
    const [u0, v0] = [C * (X / 2 - Y / 2), S * (X / 2 + Y / 2) - Z];
    const w = Math.min(X, Y) * 0.5, h = Z * 0.55;
    const puff = `M${f(u0 - w / 2)} ${f(v0 + 2)} C${f(u0 - w * 0.5)} ${f(v0 - h * 0.5)} ${f(u0 - w * 0.3)} ${f(v0 - h * 0.62)} ${f(u0 - w * 0.16)} ${f(v0 - h * 0.72)} C${f(u0 - w * 0.06)} ${f(v0 - h * 1.05)} ${f(u0 + w * 0.22)} ${f(v0 - h * 1.02)} ${f(u0 + w * 0.17)} ${f(v0 - h * 0.62)} C${f(u0 + w * 0.36)} ${f(v0 - h * 0.78)} ${f(u0 + w * 0.52)} ${f(v0 - h * 0.4)} ${f(u0 + w * 0.46)} ${f(v0 + 2)} Z`;
    s += `<path d="${puff}" fill="#fbfbfa" stroke="#c9c4bc" stroke-width="0.5"/>`;
    s += `<path d="M${f(u0 - w * 0.12)} ${f(v0 - h * 0.66)} C${f(u0)} ${f(v0 - h * 0.4)} ${f(u0 + w * 0.05)} ${f(v0 - h * 0.2)} ${f(u0 + w * 0.02)} ${f(v0)}" fill="none" stroke="#d8d3cb" stroke-width="0.6"/>`;
  } else if (topP) {
    // a lid lying on the walls: its edge first, then its top, centred over the box
    const ox = (X - topP.w) / 2, oy = (Y - topP.h) / 2;
    const m1 = mTop(Z + t);
    const sh = m => [m[0], m[1], m[2], m[3], m[4] + C * (ox - oy), m[5] + S * (ox + oy)];
    for (let i = 0; i <= 3; i++) {
      const m = mTop(Z + t * i / 4);
      s += `<g transform="${mat(sh(m))}"><path d="${topP.cut.join(' ')}" fill="${WOOD_EDGE}" fill-rule="evenodd"/></g>`;
    }
    s += `<g transform="${mat(sh(m1))}">${face(id, topP.cut, topP.eng, -0.08)}</g>`;
  }
  const hTop = topP && v.project !== 'tissue' ? Z + t : Z + (v.project === 'tissue' ? Z * 0.55 : 0);
  const bb = { x0: -C * Y - 2, x1: C * X + 2, y0: -hTop - 2, y1: S * (X + Y) + 6 };
  return picture(id, s, bb);
}

// ---------- serving tray (isometric, open top): base, the two far walls from inside, then the near walls ----------
function trayLook(id, res) {
  const P = Object.fromEntries(res.pieces.map(p => [p.name, p]));
  const v = res.view, t = v.t || 3;
  const front = P.front, back = P.back || P.front, right = P.right, left = P.left || P.right, bot = P.bottom;
  if (!front || !right || !bot) return null;
  const X = front.w, Y = right.w, Z = front.h, Ze = right.h;
  let s = '';
  const fl = [[0, 0], [X, 0], [X, Y], [0, Y]].map(([x, y]) => [C * (x - y) + 3, S * (x + y) + 3]);
  s += `<path d="M${fl.map(p => p.map(f).join(' ')).join('L')}Z" fill="#3b2a18" fill-opacity=".35" filter="url(#${id}soft)"/>`;
  // the base: its top face at z = t
  s += `<g transform="${mat([C, S, -C, S, 0, -t])}">${face(id, bot.cut, bot.eng, -0.04)}</g>`;
  // far walls, seen from inside
  s += `<g transform="${mat([C, S, 0, 1, 0, -Z])}">${face(id, back.cut, '', 0.22)}</g>`;
  s += `<g transform="${mat([C, -S, 0, 1, -C * Y, S * Y - Ze])}">${face(id, left.cut, '', 0.3)}</g>`;
  // near walls
  s += `<g transform="${mat([C, S, 0, 1, -C * Y, S * Y - Z])}">${face(id, front.cut, front.eng, 0.02)}</g>`;
  s += `<g transform="${mat([C, -S, 0, 1, C * (X - Y), S * (X + Y) - Ze])}">${face(id, right.cut, right.eng, 0.16)}</g>`;
  const bb = { x0: -C * Y - 2, x1: C * X + 2, y0: -Math.max(Z, Ze) - 4, y1: S * (X + Y) + 6 };
  return picture(id, s, bb);
}

// ---------- 3D tree: two pieces crossed ----------
function treeLook(id, res) {
  const [A, B] = res.pieces; // A slots from the bottom, B from the top (B carries the words)
  const t = res.view?.t || 3;
  const m1 = p => [C, S, 0, 1, -C * p.w / 2, -S * p.w / 2 - p.h];   // along x, words read the right way
  const m2 = p => [-C, S, 0, 1, C * p.w / 2, -S * p.w / 2 - p.h];   // along y
  const half = (p, m, back, du, dv) => {
    const cid = `${id}c${uid++}`;
    const x = back ? -5 : p.w / 2, w = p.w / 2 + 5;
    return `<g transform="${mat(m(p))}"><clipPath id="${cid}" clipPathUnits="userSpaceOnUse"><rect x="${f(x)}" y="-5" width="${f(w)}" height="${f(p.h + 10)}"/></clipPath><g clip-path="url(#${cid})"><g transform="${mat(inverseLin(m(p), du, dv))}">${edge(p.cut, 0, 0, 1)}</g>${face(id, p.cut, p.eng, 0)}</g></g>`;
  };
  // thickness offsets in screen space, turned into piece space for each piece
  const e1 = [C * t, -S * t], e2 = [-C * t, -S * t];
  let s = '';
  const W = Math.max(A.w, B.w);
  s += `<ellipse cx="0" cy="6" rx="${f(W * 0.46)}" ry="${f(W * 0.2)}" fill="#3b2a18" fill-opacity=".22" filter="url(#${id}soft)"/>`;
  s += half(A, m2, true, ...e2) + half(B, m1, true, ...e1) + half(A, m2, false, ...e2) + half(B, m1, false, ...e1);
  const H = Math.max(A.h, B.h);
  const bb = { x0: -C * W / 2 - t - 2, x1: C * W / 2 + t + 2, y0: -H - 2, y1: S * W / 2 + 8 };
  return picture(id, s, bb);
}
// translation (du, dv) in screen space expressed in a piece's own space (linear part of m only)
function inverseLin(m, du, dv) {
  const det = m[0] * m[3] - m[1] * m[2];
  const x = (m[3] * du - m[2] * dv) / det, y = (-m[1] * du + m[0] * dv) / det;
  return [1, 0, 0, 1, x, y];
}

// ---------- flat pieces: ornaments, tags, single designs ----------
function flatLook(id, items, { t = 3, string = true } = {}) {
  // items: [{ cut:[d], eng, w, h, hang:[x,y]|null, x, y, rot }]
  let s = '', x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const dx = t * 0.55, dy = t * 0.75;
  for (const it of items) {
    const m = itemM(it);
    for (const [px, py] of [[0, 0], [it.w, 0], [0, it.h], [it.w, it.h]]) { const [a, b] = apply(m, px, py); x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, a); y1 = Math.max(y1, b); }
  }
  const top = y0;
  const strTop = top - (y1 - y0) * 0.28;
  for (const it of items) {
    const m = itemM(it);
    const cut = it.cut.length ? it.cut : [`M0 0H${f(it.w)}V${f(it.h)}H0Z`];
    s += `<g transform="translate(${f(dx * 2.2)} ${f(dy * 2.6)})" opacity=".32" filter="url(#${id}soft)"><g transform="${mat(m)}"><path d="${closedOnly(cut.join(' ')) || cut.join(' ')}" fill="#2a1a0c" fill-rule="evenodd"/></g></g>`;
    let str = '';
    if (string && it.hang) {
      const [hx, hy] = apply(m, it.hang[0], it.hang[1]);
      str = `<path d="M${f(hx - 0.6)} ${f(hy)} C${f(hx - 5)} ${f(hy - 8)} ${f(hx - 1.5)} ${f(strTop + 8)} ${f(hx)} ${f(strTop)} C${f(hx + 1.5)} ${f(strTop + 8)} ${f(hx + 5)} ${f(hy - 8)} ${f(hx + 0.6)} ${f(hy)}" fill="none" stroke="#a3192b" stroke-width="1.3" stroke-linecap="round"/>`;
    }
    s += `<g transform="${mat(m)}">${edge(cut, ...unrot(it.rot || 0, dx, dy))}${face(id, cut, it.eng, 0, it.extra || '')}</g>` + str;
  }
  if (items.some(i => i.hang) && string) y0 = strTop - 2;
  return { body: s, bb: { x0: x0 - 2, y0: y0 - 2, x1: x1 + dx * 3 + 2, y1: y1 + dy * 3 + 2 } };
}
// sy < 1 squashes a piece in height, as a flat base seen at a slant
function itemM(it) { const m = rotM(it.rot || 0, it.w / 2, it.h / 2, it.x || 0, it.y || 0); if (it.sy) { m[2] *= it.sy; m[3] *= it.sy; } return m; }
function rotM(deg, cx, cy, tx, ty) {
  const r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  return [c, s, -s, c, tx + cx - c * cx + s * cy, ty + cy - s * cx - c * cy];
}
function unrot(deg, dx, dy) { const r = -deg * Math.PI / 180; return [dx * Math.cos(r) - dy * Math.sin(r), dx * Math.sin(r) + dy * Math.cos(r)]; }

// ---------- layered designs: sheets stacked ----------
function layeredLook(id, sheets, t = 3) {
  let s = '';
  const n = sheets.length, dx = t * 0.55, dy = t * 0.75;
  const W = sheets[0].preview.Wmm, H = sheets[0].preview.Hmm;
  s += `<g transform="translate(${f(dx * (n + 2))} ${f(dy * (n + 2))})" opacity=".3" filter="url(#${id}soft)"><path d="${sheets[n - 1].preview.piece || `M0 0H${W}V${H}H0Z`}" fill="#2a1a0c" fill-rule="evenodd"/></g>`;
  for (let i = n - 1; i >= 0; i--) {
    const pv = sheets[i].preview, k = n - 1 - i; // k = height above the bottom
    const cut = [pv.piece || `M0 0H${W}V${H}H0Z`];
    const shade = 0.16 * (i / Math.max(1, n - 1));
    s += `<g transform="translate(${f(-dx * k)} ${f(-dy * k)})">${edge(cut, dx, dy, 2)}${face(id, cut, pv.eng, shade)}</g>`;
  }
  return picture(id, s, { x0: -dx * n - 2, y0: -dy * n - 2, x1: W + dx * 3 + 2, y1: H + dy * 3 + 2 });
}

// ---------- photo frame: three layers, with a sample photo in the window ----------
function frameLook(id, res) {
  const P = Object.fromEntries(res.pieces.map(p => [p.name, p]));
  const fr = P.front, v = res.view, t = v.t || 3, info = v.frame || {};
  const dx = t * 0.55, dy = t * 0.75, b = info.box || { x0: 0, y0: 0, x1: fr.w, y1: fr.h };
  const cid = `${id}win`, gid = `${id}sky`;
  let s = `<g transform="translate(${f(dx * 4)} ${f(dy * 4)})" opacity=".32" filter="url(#${id}soft)"><path d="${fr.cut[0]}" fill="#2a1a0c"/></g>`;
  if (P.back) s += `<g transform="translate(${f(dx * 2)} ${f(dy * 2)})">${edge(P.back.cut.slice(0, 1), dx, dy, 2)}${face(id, P.back.cut.slice(0, 1), '', 0.18)}</g>`;
  if (P.spacer) s += `<g transform="translate(${f(dx)} ${f(dy)})">${face(id, P.spacer.cut, '', 0.1)}</g>`;
  // a sample photo: sky, sun and hills, seen through the window
  const w = b.x1 - b.x0, h = b.y1 - b.y0;
  s += `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8cc3e8"/><stop offset=".65" stop-color="#d9ecf6"/><stop offset="1" stop-color="#f6e3c4"/></linearGradient>
<clipPath id="${cid}" clipPathUnits="userSpaceOnUse"><path d="${(info.win || []).join(' ')}" clip-rule="evenodd"/></clipPath></defs>`;
  s += `<g clip-path="url(#${cid})"><rect x="${f(b.x0)}" y="${f(b.y0)}" width="${f(w)}" height="${f(h)}" fill="url(#${gid})"/>`
    + `<circle cx="${f(b.x0 + w * 0.72)}" cy="${f(b.y0 + h * 0.3)}" r="${f(Math.min(w, h) * 0.1)}" fill="#ffe7a3"/>`
    + `<path d="M${f(b.x0)} ${f(b.y0 + h * 0.72)} C${f(b.x0 + w * 0.25)} ${f(b.y0 + h * 0.55)} ${f(b.x0 + w * 0.45)} ${f(b.y0 + h * 0.62)} ${f(b.x0 + w * 0.6)} ${f(b.y0 + h * 0.7)} S${f(b.x0 + w * 0.9)} ${f(b.y0 + h * 0.6)} ${f(b.x1)} ${f(b.y0 + h * 0.66)} V${f(b.y1)} H${f(b.x0)}Z" fill="#7aa66a"/>`
    + `<path d="M${f(b.x0)} ${f(b.y0 + h * 0.85)} C${f(b.x0 + w * 0.3)} ${f(b.y0 + h * 0.74)} ${f(b.x0 + w * 0.6)} ${f(b.y0 + h * 0.8)} ${f(b.x1)} ${f(b.y0 + h * 0.76)} V${f(b.y1)} H${f(b.x0)}Z" fill="#5c8c55"/>`
    + `<rect x="${f(b.x0)}" y="${f(b.y0)}" width="${f(w)}" height="${f(h)}" fill="#fff" fill-opacity=".08"/></g>`;
  // a picture engraved on the back shows through the window instead of the sample photo
  if (P.back?.eng) s += `<g clip-path="url(#${cid})">${face(id, P.back.cut.slice(0, 1), P.back.eng, 0.04)}</g>`;
  s += `${edge(fr.cut, dx, dy, 3)}${face(id, fr.cut, fr.eng, 0)}`;
  return picture(id, s, { x0: -2, y0: -2, x1: fr.w + dx * 5 + 2, y1: fr.h + dy * 5 + 2 });
}

// ---------- 3D illusion lamp: the acrylic plate glowing on its LED base ----------
function lampLook(id, res) {
  const p = res.pieces[0], info = res.view.lamp || {};
  const W = p.w, Hp = p.h, base = Math.max(W * 0.62, 90), bh = Math.max(24, W * 0.16), tabD = 10;
  const yb = Hp - tabD + 2; // where the plate meets the base
  const art = (info.art || []).join(' ') || p.eng;
  const gid = `${id}glow`, lid = `${id}lit`;
  let s = `<defs><filter id="${gid}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<radialGradient id="${lid}" cx=".5" cy="1" r=".9"><stop offset="0" stop-color="#9fd8ff" stop-opacity=".35"/><stop offset="1" stop-color="#9fd8ff" stop-opacity="0"/></radialGradient></defs>`;
  const x0 = Math.min(0, W / 2 - base / 2) - 18, x1 = Math.max(W, W / 2 + base / 2) + 18, y0 = -18, y1 = yb + bh + 18;
  s += `<rect x="${f(x0)}" y="${f(y0)}" width="${f(x1 - x0)}" height="${f(y1 - y0)}" rx="10" fill="#14181f"/>`;
  s += `<ellipse cx="${f(W / 2)}" cy="${f(yb)}" rx="${f(W * 0.7)}" ry="${f(Hp * 0.75)}" fill="url(#${lid})"/>`;
  s += `<path d="${p.cut.join(' ')}" fill="#bfe3ff" fill-opacity=".07" stroke="#cfeaff" stroke-opacity=".55" stroke-width="0.7" fill-rule="evenodd"/>`;
  s += `<path d="${art}" fill="#d8f0ff" filter="url(#${gid})"/>`;
  // the LED base, in front of the tab
  s += `<rect x="${f(W / 2 - base / 2)}" y="${f(yb)}" width="${f(base)}" height="${f(bh)}" rx="${f(bh * 0.18)}" fill="#3b2a1c"/>`
    + `<rect x="${f(W / 2 - base / 2)}" y="${f(yb)}" width="${f(base)}" height="${f(bh * 0.22)}" rx="2" fill="#5a4330"/>`
    + `<circle cx="${f(W / 2 + base * 0.38)}" cy="${f(yb + bh * 0.6)}" r="${f(bh * 0.09)}" fill="#9fd8ff"/>`;
  return picture(id, s, { x0, y0, x1, y1 }, { pad: 0.04 });
}

// ---------- a piece standing in a slotted base (heart tree stand): the base seen from a little above ----------
function standLook(id, res) {
  const v = res.view, A = res.pieces.find(p => p.name === v.front), B = res.pieces.find(p => p.name === v.base);
  if (!A || !B || !v.tab || !v.slot) return null;
  const t = v.t || 3, ks = 0.36, [tx, ty] = v.tab, [sx, sy] = v.slot;
  const bm = [1, 0, 0, ks, tx - sx, ty - sy * ks]; // the base's slot lands under the trunk
  const cid = `${id}c${uid++}`;
  if (v.cross) return crossLook(id, res, A, B);
  const B2 = v.base2 && res.pieces.find(p => p.name === v.base2), [sx2, sy2] = v.slot2 || [0, 0];
  const lo = B2 ? t : 0, BB = B2 || B, byy = B2 ? sy2 : sy; // the lowest plate casts the shadow
  let s = `<ellipse cx="${f(tx)}" cy="${f(ty + lo + (BB.h - byy) * ks + t + 2)}" rx="${f(BB.w * 0.55)}" ry="${f(BB.h * ks * 0.5)}" fill="#3b2a18" fill-opacity=".2" filter="url(#${id}soft)"/>`;
  if (B2) s += `<g transform="${mat([1, 0, 0, ks, tx - sx2, ty + t - sy2 * ks])}">${edge(B2.cut, 0, t / ks)}${face(id, B2.cut, B2.eng, 0.06)}</g>`;
  s += `<g transform="${mat(bm)}">${edge(B.cut, 0, t / ks)}${face(id, B.cut, B.eng, 0)}</g>`;
  s += `<clipPath id="${cid}" clipPathUnits="userSpaceOnUse"><rect x="-10" y="-10" width="${f(A.w + 20)}" height="${f(ty + 10.3)}"/></clipPath>`;
  s += `<g clip-path="url(#${cid})">${edge(A.cut, t * 0.7, -t * 0.45)}${face(id, A.cut, A.eng, 0)}</g>`;
  const bb = { x0: Math.min(0, tx - sx, B2 ? tx - sx2 : 0) - 2, y0: -t - 2, x1: Math.max(A.w, tx - sx + B.w, B2 ? tx - sx2 + B2.w : 0) + t + 2, y1: ty + lo + (BB.h - byy) * ks + t + 4 };
  return picture(id, s, bb);
}
// a piece standing on a half-moon foot that crosses it: the foot runs front to back, seen at an angle
function crossLook(id, res, A, B) {
  const v = res.view, t = v.t || 3, [tx, ty] = v.tab, [sx] = v.slot;
  const kx = 0.34, ky = 0.2; // the foot's length shows short and slanting (front half lower right)
  const fm = [kx, ky, 0, 1, tx - sx * kx, ty - B.h - sx * ky]; // foot x along the slant, its top at ty - B.h
  const cid = `${id}c${uid++}`, half = (front) => `<clipPath id="${cid}${front ? 'f' : 'b'}" clipPathUnits="userSpaceOnUse"><rect x="${f(front ? sx : -5)}" y="-5" width="${f(front ? B.w - sx + 5 : sx + 5)}" height="${f(B.h + 10)}"/></clipPath>`
    + `<g transform="${mat(fm)}"><g clip-path="url(#${cid}${front ? 'f' : 'b'})">${edge(B.cut, t * 1.4, 0, 3)}${face(id, B.cut, B.eng, front ? 0.04 : 0.18)}</g></g>`;
  let s = `<ellipse cx="${f(tx)}" cy="${f(ty + 2)}" rx="${f(Math.max(A.w * 0.4, B.w * kx))}" ry="${f(B.w * ky * 0.45 + 4)}" fill="#3b2a18" fill-opacity=".22" filter="url(#${id}soft)"/>`;
  s += half(false) + edge(A.cut, t * 0.7, -t * 0.45) + face(id, A.cut, A.eng, 0) + half(true);
  const bb = { x0: Math.min(0, tx - B.w * kx / 2) - 2, y0: -t - 2, x1: Math.max(A.w, tx + B.w * kx / 2) + t + 2, y1: Math.max(A.h, ty + B.w * ky / 2) + 4 };
  return picture(id, s, bb);
}

// ---------- a build put together in 3D: each piece placed on a plane (x right, y towards us, z up) ----------
// view: { kind: 'iso', az, el, floor: [[x, y], ...], faces: [...] } drawn in the given order (far ones first).
// A face: { name, o: [x, y, z] = where the piece's (0, 0) goes, u / v: 3D steps for one mm along the piece's x / y,
//   shade, noEng, tint (0..1: lit by the light inside), clip: [x0, y0, x1, y1] (only that part of the piece) }. { glow: name, o, u, v } fills that piece's outline with warm light (put it behind a piece
//   with cut-outs). { extrude: name, o, u, v, dir: [x, y, z], len } draws the piece's outline swept along dir (a bent side).
function isoLook(id, res) {
  const v = res.view, az = (v.az ?? 30) * Math.PI / 180, el = (v.el ?? 22) * Math.PI / 180;
  const ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el), cam = [sa * ce, ca * ce, se];
  const pr = ([x, y, z]) => [x * ca - y * sa, x * sa * se + y * ca * se - z * ce];
  const P = Object.fromEntries(res.pieces.map(p => [p.name, p])), t = v.t || 3;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = ([a, b]) => { x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, a); y1 = Math.max(y1, b); };
  const add = (a, b, k = 1) => a.map((q, i) => q + b[i] * k);
  let s = `<defs><radialGradient id="${id}glow" cx=".5" cy=".55" r=".65"><stop offset="0" stop-color="#fff6cf"/><stop offset=".55" stop-color="#ffd36e"/><stop offset="1" stop-color="#f29a2e"/></radialGradient></defs>`;
  if (v.floor?.length) {
    const fl = v.floor.map(([x, y]) => pr([x, y, 0]));
    s += `<path d="M${fl.map(p => p.map(f).join(' ')).join('L')}Z" fill="#3b2a18" fill-opacity=".3" filter="url(#${id}soft)"/>`;
  }
  for (const fc of v.faces || []) {
    const p = P[fc.name || fc.glow || fc.extrude];
    if (!p || !fc.o || !fc.u || !fc.v) continue;
    const [a, b] = pr(fc.u), [c, d] = pr(fc.v), [e, g] = pr(fc.o), m = [a, b, c, d, e, g];
    if (Math.abs(a * d - b * c) < 1e-6) continue; // seen edge-on
    const cb = fc.clip || [0, 0, p.w, p.h]; // clip: [x0, y0, x1, y1] in the piece's own mm, only that part is drawn
    for (const [px, py] of [[cb[0], cb[1]], [cb[2], cb[1]], [cb[0], cb[3]], [cb[2], cb[3]]]) grow(apply(m, px, py));
    const outer = (String(p.cut[0] || '').match(/M[^M]*/) || [''])[0];
    if (fc.glow) { s += `<g transform="${mat(m)}"><path d="${outer}" fill="url(#${id}glow)"/></g>`; continue; }
    if (fc.extrude) {
      const dir = fc.dir || [0, -1, 0], len = fc.len || 10, n = Math.max(2, Math.ceil(len / 0.8));
      const far = dir[0] * cam[0] + dir[1] * cam[1] + dir[2] * cam[2] < 0;
      let q = '';
      for (let i = 0; i <= n; i++) {
        const k = far ? len * (n - i) / n : len * i / n, [e2, g2] = pr(add(fc.o, dir, k));
        q += `<path d="${outer}" transform="${mat([a, b, c, d, e2, g2])}" fill="${WOOD_EDGE}" stroke="${i === 0 ? BURN : WOOD_EDGE}" stroke-width="${i === 0 ? 0.5 : 0.35}"/>`;
        for (const [px, py] of [[0, 0], [p.w, 0], [0, p.h], [p.w, p.h]]) grow(apply([a, b, c, d, e2, g2], px, py));
      }
      s += q; continue;
    }
    // the board's thickness goes away from us, behind the face we see
    const n3 = [fc.u[1] * fc.v[2] - fc.u[2] * fc.v[1], fc.u[2] * fc.v[0] - fc.u[0] * fc.v[2], fc.u[0] * fc.v[1] - fc.u[1] * fc.v[0]];
    const nl = Math.hypot(...n3) || 1, sg = (n3[0] * cam[0] + n3[1] * cam[1] + n3[2] * cam[2]) > 0 ? -1 : 1;
    const [du, dv] = pr(n3.map(q => q / nl * sg * (fc.thick ?? t)));
    const off = inverseLin(m, du, dv);
    const tint = fc.tint ? `<path d="${closedOnly(p.cut.join(' '))}" fill="url(#${id}glow)" fill-opacity="${fc.tint}" fill-rule="evenodd"/>` : '';
    let body = `${edge(p.cut, off[4], off[5], 3)}${face(id, p.cut, fc.noEng ? '' : p.eng, fc.shade || 0)}${tint}`;
    if (fc.clip) { const cid = `${id}k${uid++}`; body = `<clipPath id="${cid}" clipPathUnits="userSpaceOnUse"><rect x="${f(cb[0])}" y="${f(cb[1])}" width="${f(cb[2] - cb[0])}" height="${f(cb[3] - cb[1])}"/></clipPath><g clip-path="url(#${cid})">${body}</g>`; }
    s += `<g transform="${mat(m)}">${body}</g>`;
  }
  if (!isFinite(x0)) return null;
  return picture(id, s, { x0: x0 - 3, y0: y0 - 3, x1: x1 + 3, y1: y1 + 3 });
}

// ---------- word photo frame: the layers, grey sample photos (or your picture) in every window, on its stand ----------
function wordframeLook(id, res) {
  const v = res.view, P = Object.fromEntries(res.pieces.map(p => [p.name, p])), fr = P[v.front || 'front'];
  if (!fr) return null;
  const t = v.t || 3, dx = t * 0.55, dy = t * 0.75, wins = v.wins || [];
  let s = '';
  const base = v.base && P.base ? P.base : null, ks = 0.36;
  const PH = v.base ? v.base.tab[1] : fr.h;
  if (base) { // the base seen from a little above, its slot under the frame's tab
    const [tx, ty] = v.base.tab, [sx, sy] = v.base.slot, bm = [1, 0, 0, ks, tx - sx, ty - sy * ks];
    s += `<ellipse cx="${f(tx)}" cy="${f(ty + (base.h - sy) * ks + t + 2)}" rx="${f(base.w * 0.55)}" ry="${f(base.h * ks * 0.5)}" fill="#3b2a18" fill-opacity=".2" filter="url(#${id}soft)"/>`;
    s += `<g transform="${mat(bm)}">${edge(base.cut, 0, t / ks)}${face(id, base.cut, base.eng, 0)}</g>`;
  } else s += `<g transform="translate(${f(dx * 4)} ${f(dy * 4)})" opacity=".3" filter="url(#${id}soft)"><path d="${closedOnly(fr.cut[0]) || fr.cut[0]}" fill="#2a1a0c"/></g>`;
  const cid = `${id}fc`;
  s += `<defs><clipPath id="${cid}" clipPathUnits="userSpaceOnUse"><rect x="-20" y="-20" width="${f(fr.w + 40)}" height="${f(PH + 20.3)}"/></clipPath>`;
  wins.forEach((d, i) => { s += `<clipPath id="${id}w${i}" clipPathUnits="userSpaceOnUse"><path d="${d}"/></clipPath>`; });
  s += `<linearGradient id="${id}ph" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="#e3e6e8"/><stop offset="1" stop-color="#b9bfc4"/></linearGradient></defs>`;
  s += `<g clip-path="url(#${cid})">`;
  if (P.back) s += `<g transform="translate(${f(dx * 2)} ${f(dy * 2)})">${edge([P.back.cut[0]], dx, dy, 2)}${face(id, [P.back.cut[0]], '', 0.2)}</g>`;
  if (P.spacer) s += `<g transform="translate(${f(dx)} ${f(dy)})">${face(id, P.spacer.cut, '', 0.1)}</g>`;
  // a grey sample photo in each window: soft light, one or two people
  let big = -1, bigA = 0;
  wins.forEach((d, i) => {
    const c = bbCorners(d); if (!c.length) return;
    const [x0, y0] = c[0], [x1, y1] = c[3], w = x1 - x0, h = y1 - y0;
    if (w * h > bigA) { bigA = w * h; big = i; }
    const two = w > h * 1.1, people = two ? [0.36, 0.64] : [0.5], rr = Math.min(w / (two ? 6 : 4.6), h * 0.13);
    let g = `<rect x="${f(x0)}" y="${f(y0)}" width="${f(w)}" height="${f(h)}" fill="url(#${id}ph)"/>`;
    for (const [k, px] of people.entries()) {
      const cx = x0 + w * px, hy = y0 + h * (0.5 + k * 0.03);
      g += `<ellipse cx="${f(cx)}" cy="${f(hy + rr * 2.6)}" rx="${f(rr * 1.9)}" ry="${f(rr * 1.5)}" fill="#a3aaaf"/><circle cx="${f(cx)}" cy="${f(hy)}" r="${f(rr)}" fill="#a3aaaf"/>`;
    }
    s += `<g clip-path="url(#${id}w${i})">${g}</g>`;
  });
  // a picture engraved on the back (Put my picture in it) shows through the biggest window
  if (P.back?.eng && big >= 0) s += `<g clip-path="url(#${id}w${big})"><path d="${wins[big]}" fill="${WOOD}"/><path d="${P.back.eng}" fill="${ENG}" fill-opacity=".9" fill-rule="evenodd"/></g>`;
  s += `${edge(fr.cut, dx, dy, 3)}${face(id, fr.cut, fr.eng, 0)}</g>`;
  const bb = { x0: -2, y0: -2, x1: fr.w + dx * 5 + 2, y1: (base ? PH + (base.h - v.base.slot[1]) * ks + t + 4 : fr.h + dy * 5 + 2) };
  if (base) { bb.x0 = Math.min(bb.x0, v.base.tab[0] - v.base.slot[0] - 2); bb.x1 = Math.max(bb.x1, v.base.tab[0] - v.base.slot[0] + base.w + t + 2); }
  return picture(id, s, bb);
}

// Main entry. res = a build result; photo = data URL for photo engraving (optional).
// ---------- a small 3-D scene (isometric), drawn in the order given ----------
// view.items, each one of:
//   { part, plane: 'xz' | 'yz' | 'xy', at: [x, y, z], shade, eng = true, rect, thick = t }  a cut piece as a board
//      xz: x = at.x + u, y = at.y, z = at.z - v (faces +y);  yz: x = at.x, y = at.y - u, z = at.z - v (faces +x);
//      xy: x = at.x + u, y = at.y + v, z = at.z (faces up). u, v are the piece's own mm.
//   { d, plane, at, fill, stroke, sw, op }  any path in a plane (fabric, glass, a bottle...)
//   { poly: [[x, y, z], ...], fill, op }  a flat polygon in space
//   { cyl: [cx, cy, r, z0, z1], hinge }  the side of a round wall
//   { puff: [x, y, z, w, h] }  a tissue coming out
// view.floor: [[x, y], ...] for the soft shadow.
const PM = {
  xz: ([x, y, z]) => [C, S, 0, 1, C * (x - y), S * (x + y) - z],
  yz: ([x, y, z]) => [C, -S, 0, 1, C * (x - y), S * (x + y) - z],
  xy: ([x, y, z]) => [C, S, -C, S, C * (x - y), S * (x + y) - z],
};
const PT = { xz: [C, -S], yz: [-C, -S], xy: [0, 1] }; // screen step for 1 mm of board behind the face
const iso = (x, y, z) => [C * (x - y), S * (x + y) - z];
function sceneLook(id, res) {
  const v = res.view, P = Object.fromEntries(res.pieces.map(p => [p.name, p])), t0 = v.t || 3;
  let s = '', x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (a, b) => { x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, a); y1 = Math.max(y1, b); };
  if (v.floor) for (const flo of Array.isArray(v.floor[0][0]) ? v.floor : [v.floor]) {
    const fl = flo.map(([x, y]) => iso(x, y, 0)).map(([a, b]) => [a + 3, b + 3]);
    s += `<path d="M${fl.map(p => p.map(f).join(' ')).join('L')}Z" fill="#3b2a18" fill-opacity=".33" filter="url(#${id}soft)"/>`;
  }
  for (const it of v.items || []) {
    if (it.poly) {
      const q = it.poly.map(p => iso(...p)); q.forEach(p => grow(...p));
      s += `<path d="M${q.map(p => p.map(f).join(' ')).join('L')}Z" fill="${it.fill || '#2a1a0d'}" fill-opacity="${it.op ?? 1}"${it.stroke ? ` stroke="${it.stroke}" stroke-width="${it.sw || 0.4}" stroke-linejoin="round"` : ''}/>`;
      continue;
    }
    if (it.cyl) {
      const [cx, cy, r, z0, z1] = it.cyl, a = C * Math.SQRT2 * r, b = S * Math.SQRT2 * r, [u0, v0] = iso(cx, cy, z0), [, v1] = iso(cx, cy, z1);
      grow(u0 - a, v1 - b); grow(u0 + a, v0 + b);
      const d = `M${f(u0 - a)} ${f(v1)}L${f(u0 - a)} ${f(v0)}A${f(a)} ${f(b)} 0 0 0 ${f(u0 + a)} ${f(v0)}L${f(u0 + a)} ${f(v1)}A${f(a)} ${f(b)} 0 0 1 ${f(u0 - a)} ${f(v1)}Z`;
      const gid = `${id}cy${uid++}`;
      s += `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".04"/><stop offset=".4" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity=".34"/></linearGradient></defs>`;
      s += `<path d="${d}" fill="${WOOD}" filter="url(#${id}grain)"/><path d="${d}" fill="url(#${gid})"/>`;
      if (it.hinge) {
        const h = v0 - v1;
        for (let k = -11; k <= 11; k++) {
          const ang = k / 12 * Math.PI / 2, ux = u0 + a * Math.sin(ang), dv = b * Math.cos(ang);
          for (let j = 0; j < 5; j++) { const y = v1 + dv + h * (0.06 + (j + (k & 1 ? 0.5 : 0)) / 5.4); if (y + h / 7 < v0 + dv - 1) s += `<path d="M${f(ux)} ${f(y)}v${f(h / 7)}" stroke="${BURN}" stroke-opacity=".5" stroke-width="0.3"/>`; }
        }
      }
      s += `<path d="${d}" fill="none" stroke="${BURN}" stroke-width="0.5"/>`;
      continue;
    }
    if (it.puff) {
      const [x, y, z, w, h] = it.puff, [u0, v0] = iso(x, y, z);
      grow(u0 - w / 2, v0 - h * 1.05);
      s += `<path d="M${f(u0 - w / 2)} ${f(v0 + 2)} C${f(u0 - w * 0.5)} ${f(v0 - h * 0.5)} ${f(u0 - w * 0.3)} ${f(v0 - h * 0.62)} ${f(u0 - w * 0.16)} ${f(v0 - h * 0.72)} C${f(u0 - w * 0.06)} ${f(v0 - h * 1.05)} ${f(u0 + w * 0.22)} ${f(v0 - h * 1.02)} ${f(u0 + w * 0.17)} ${f(v0 - h * 0.62)} C${f(u0 + w * 0.36)} ${f(v0 - h * 0.78)} ${f(u0 + w * 0.52)} ${f(v0 - h * 0.4)} ${f(u0 + w * 0.46)} ${f(v0 + 2)} Z" fill="#fbfbfa" stroke="#c9c4bc" stroke-width="0.5"/>`;
      s += `<path d="M${f(u0 - w * 0.12)} ${f(v0 - h * 0.66)} C${f(u0)} ${f(v0 - h * 0.4)} ${f(u0 + w * 0.05)} ${f(v0 - h * 0.2)} ${f(u0 + w * 0.02)} ${f(v0)}" fill="none" stroke="#d8d3cb" stroke-width="0.6"/>`;
      continue;
    }
    const m = PM[it.plane](it.at);
    if (it.d) {
      for (const [a, b] of bbCorners(it.d)) grow(...apply(m, a, b));
      s += `<g transform="${mat(m)}"><path d="${it.d}" fill="${it.fill || '#fff'}" fill-opacity="${it.op ?? 1}" fill-rule="evenodd"${it.stroke ? ` stroke="${it.stroke}" stroke-width="${it.sw || 0.4}"` : ''}/></g>`;
      continue;
    }
    const p = P[it.part]; if (!p && !it.box) continue;
    const bx = it.box || [0, 0, p.w, p.h];
    const cut = it.box ? [`M${f(bx[0])} ${f(bx[1])}H${f(bx[2])}V${f(bx[3])}H${f(bx[0])}Z`] : it.rect ? [`M0 0H${f(p.w)}V${f(p.h)}H0Z`] : p.cut;
    for (const [a, b] of [[bx[0], bx[1]], [bx[2], bx[1]], [bx[0], bx[3]], [bx[2], bx[3]]]) grow(...apply(m, a, b));
    const th = it.thick ?? t0, [du, dv] = PT[it.plane], dd = closedOnly(cut.join(' ')) || cut.join(' ');
    const n = Math.max(1, Math.round(th * 1.5));
    for (let i = n; i >= 1; i--) s += `<g transform="translate(${f(du * th * i / n)} ${f(dv * th * i / n)})"><g transform="${mat(m)}"><path d="${dd}" fill="${WOOD_EDGE}" fill-rule="evenodd"${i === n ? ` stroke="${BURN}" stroke-width="0.35"` : ''}/></g></g>`;
    const sc = !it.box && p?.score ? `<path d="${p.score}" fill="none" stroke="${BURN}" stroke-opacity=".6" stroke-width="0.35"/>` : '';
    s += `<g transform="${mat(m)}">${face(id, cut, it.eng === false || it.box || !p ? '' : p.eng, it.shade || 0, sc)}</g>`;
  }
  if (!isFinite(x0)) return null;
  return picture(id, s, { x0: x0 - 3, y0: y0 - 3, x1: x1 + 3, y1: y1 + 5 });
}
function bbCorners(d) {
  const n = (String(d).match(/-?\d*\.?\d+(?:e-?\d+)?/g) || []).map(Number);
  let a = Infinity, b = Infinity, c = -Infinity, e = -Infinity;
  for (let i = 0; i + 1 < n.length; i += 2) { a = Math.min(a, n[i]); c = Math.max(c, n[i]); b = Math.min(b, n[i + 1]); e = Math.max(e, n[i + 1]); }
  return isFinite(a) ? [[a, b], [c, b], [a, e], [c, e]] : [];
}

export function finishedLook(res, { photoUrl = '', t = 3 } = {}) {
  const id = 'fl' + (uid++) + '_';
  if (res.kind === 'project' && res.view) {
    const v = res.view;
    if (v.kind === 'scene') { const r = sceneLook(id, res); if (r) return r; }
    if (v.kind === 'box') return boxLook(id, res);
    if (v.kind === 'tray') { const r = trayLook(id, res); if (r) return r; }
    if (v.kind === 'tree') return treeLook(id, res);
    if (v.kind === 'frame') return frameLook(id, res);
    if (v.kind === 'lamp') return lampLook(id, res);
    if (v.kind === 'stand') { const r = standLook(id, res); if (r) return r; }
    if (v.kind === 'wordframe') { const r = wordframeLook(id, res); if (r) return r; }
    if (v.kind === 'iso') { const r = isoLook(id, res); if (r) return r; }
    // a laid-out scene: named pieces drawn at given places, first ones at the back (a puzzle in its tray)
    if (Array.isArray(v.layout) && v.layout.length) {
      const items = v.layout.map(l => { const p = res.pieces.find(q => q.name === l.name); return p ? { ...p, hang: null, x: l.x || 0, y: l.y || 0, rot: l.rot || 0, sy: l.sy || 0 } : null; }).filter(Boolean);
      if (items.length) { const { body, bb } = flatLook(id, items, { t: v.t || t, string: false }); return picture(id, body, bb); }
    }
    // flat: ornaments show one piece on its ribbon; tags show up to three, fanned
    // raised pieces glued on the main piece (place = where they sit on it): show them stacked on top
    const onTop = res.pieces.filter(p => p.place);
    if (onTop.length) {
      const items = [{ ...res.pieces[0], x: 0, y: 0, rot: 0 }, ...onTop.map(p => ({ ...p, hang: null, x: p.place[0], y: p.place[1], rot: 0 }))];
      const { body, bb } = flatLook(id, items, { t: v.t || t, string: !!res.pieces[0].hang });
      return picture(id, body, bb);
    }
    const ps = res.pieces.slice(0, v.project === 'tags' ? 3 : 1);
    const rots = ps.length === 3 ? [-9, 2, 11] : ps.length === 2 ? [-6, 6] : [0];
    let x = 0;
    const items = ps.map((p, i) => { const it = { ...p, x, y: i % 2 ? p.h * 0.12 : 0, rot: rots[i] }; x += p.w * 1.04; return it; });
    const { body, bb } = flatLook(id, items, { t: v.t || t, string: true });
    return picture(id, body, bb);
  }
  const sheets = res.sheets || [];
  if (sheets.length > 1) return layeredLook(id, sheets, t);
  const pv = sheets[0].preview;
  const cut = pv.piece ? [pv.piece] : [`M0 0H${f(pv.Wmm)}V${f(pv.Hmm)}H0Z`];
  let extra = '';
  if (pv.imageSvg && photoUrl) extra = `<g style="mix-blend-mode:multiply" opacity=".9">${pv.imageSvg.replaceAll('__PHOTO__', photoUrl)}</g>`;
  if (pv.hatch && pv.score) extra += `<path d="${pv.score}" fill="none" stroke="${ENG}" stroke-opacity=".85" stroke-width="0.22" stroke-linecap="round"/>`;
  if (pv.puzzle) extra += `<path d="${pv.puzzle}" fill="none" stroke="${BURN}" stroke-width="0.4"/>`;
  const it = { cut, eng: pv.eng, w: pv.Wmm, h: pv.Hmm, hang: res.hang || null, extra };
  const { body, bb } = flatLook(id, [it], { t, string: !!res.hang });
  return picture(id, body, bb);
}

// Draw the picture on a canvas and return a PNG blob (browser only).
export function pictureToPNG(look, scale = 1.6) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = Math.round(look.width * scale); c.height = Math.round(look.height * scale);
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob(b => b ? resolve(b) : reject(new Error('png')), 'image/png');
    };
    img.onerror = () => reject(new Error('svg'));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(look.svg);
  });
}
