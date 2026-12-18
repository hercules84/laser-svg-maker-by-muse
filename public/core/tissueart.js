// Animal faces for the front of a tissue box: the outline of the face plate (with its ears above the top)
// and the engraved features. All drawn here in code from ellipses, curves and strokes. Units mm, y points down.
import { fill, hole, circ, ell, stroke, smooth, rot } from './boxart.js';

export const TISSUE_ANIMALS = { cat: 'Cat', tiger: 'Tiger', bear: 'Bear', owl: 'Owl', bunny: 'Bunny' };
// how far the ears stand above the top of the box, as a share of the face width
const EAR = { cat: 0.25, tiger: 0.17, bear: 0.2, owl: 0.2, bunny: 0.52 };
export const earHeight = (kind, W) => Math.round(W * (EAR[kind] ?? EAR.cat));

// The part of a closed shape that stands above the line y = top, from left to right (with the two crossing points).
function above(shape, top) {
  const n = shape.length, cross = [];
  for (let i = 0; i < n; i++) {
    const a = shape[i], b = shape[(i + 1) % n];
    if ((a[1] >= top) !== (b[1] >= top)) { const u = (top - a[1]) / (b[1] - a[1]); cross.push({ i, p: [a[0] + (b[0] - a[0]) * u, top], up: b[1] < top }); }
  }
  const s = cross.find(c => c.up), e = cross.find(c => !c.up);
  if (!s || !e) return [];
  const run = [s.p];
  for (let k = (s.i + 1) % n; ; k = (k + 1) % n) { run.push(shape[k]); if (k === e.i) break; }
  run.push(e.p);
  return run[0][0] > run[run.length - 1][0] ? run.reverse() : run;
}
const pointed = (bx0, bx1, tip, top, bulge = 0.18) => { // a rounded-off triangle ear from the base to the tip
  const [tx, ty] = tip, mid = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  const L = [bx0, top + 8], R = [bx1, top + 8], pL = mid(L, tip, 0.55), pR = mid(R, tip, 0.55);
  const out = (p, s) => [p[0] + s * (ty - top) * bulge * 0.3, p[1] - Math.abs(ty - top) * bulge * 0.25];
  return smooth([L, out(pL, -1), [tx - 2, ty + 3], [tx, ty], [tx + 2, ty + 3], out(pR, 1), R], 8);
};

// W wide, body B tall below the ears (earH). Returns { outline, eng, ears }.
export function animalFace(kind, W, B, earH) {
  if (!TISSUE_ANIMALS[kind]) kind = 'cat';
  const top = earH, u = Math.min(W, B) / 100, cx = W / 2, cy = top + B * 0.46, eng = [];
  const ears = [], inner = [];
  const sym = (fn) => { for (const s of [-1, 1]) fn(s); };
  if (kind === 'cat') {
    sym(s => { const bx = cx + s * 30 * u; ears.push(pointed(bx - 17 * u, bx + 17 * u, [bx + s * 5 * u, top - earH + 1], top)); inner.push(pointed(bx - 9 * u, bx + 9 * u, [bx + s * 4 * u, top - earH * 0.7], top + 6 * u)); });
  } else if (kind === 'tiger') {
    sym(s => { const ex = cx + s * 34 * u; ears.push(ell(ex, top - earH * 0.35, 15 * u, earH * 0.64, s * 0.25, 60)); inner.push(ell(ex, top - earH * 0.2, 8 * u, earH * 0.4, s * 0.25, 40)); });
  } else if (kind === 'bear') {
    sym(s => { const ex = cx + s * 33 * u, r = earH * 0.78; ears.push(circ(ex, top - earH + r, r, 64)); inner.push(circ(ex, top - earH + r + 2 * u, r * 0.55, 40)); });
  } else if (kind === 'owl') {
    sym(s => { const bx = cx + s * 33 * u; ears.push(pointed(bx - 14 * u, bx + 14 * u, [bx + s * 13 * u, top - earH + 1], top, 0.1)); });
  } else if (kind === 'bunny') {
    sym(s => { const ex = cx + s * 20 * u, ry = (earH + 12 * u) / 2; ears.push(ell(ex, top - ry + 12 * u, 13 * u, ry, s * 0.1, 80)); inner.push(ell(ex + s * 0.8 * u, top - ry + 15 * u, 6.5 * u, ry * 0.72, s * 0.1, 60)); });
  }
  // the plate: rounded top corners, the ears along the top edge
  const r = 7, outline = [[0, top + r]];
  for (let i = 1; i < 6; i++) { const a = Math.PI + Math.PI / 2 * i / 6; outline.push([r + r * Math.cos(a), top + r + r * Math.sin(a)]); }
  outline.push([r, top]);
  for (const e of ears.map(e => above(e, top)).filter(e => e.length).sort((a, b) => a[0][0] - b[0][0])) outline.push(...e);
  outline.push([W - r, top]);
  for (let i = 1; i < 6; i++) { const a = -Math.PI / 2 + Math.PI / 2 * i / 6; outline.push([W - r + r * Math.cos(a), top + r + r * Math.sin(a)]); }
  outline.push([W, top + r], [W, top + B], [0, top + B]);
  for (const p of inner) eng.push(fill(p));

  const eye = (ex, ey, rx, ry, pupil) => { // ring, dark pupil, light spark
    const o = ell(ex, ey, rx, ry, 0, 48), i = ell(ex, ey, rx - 1.5 * u, ry - 1.5 * u, 0, 48);
    eng.push(fill(o) + hole(i));
    eng.push(fill(pupil) + hole(circ(ex + rx * 0.22, ey - ry * 0.3, Math.min(rx, ry) * 0.18, 16)));
  };
  const nose = (nx, ny, w, h) => eng.push(fill(smooth([[nx - w / 2, ny], [nx, ny - 0.6], [nx + w / 2, ny], [nx + w * 0.12, ny + h], [nx - w * 0.12, ny + h], [nx - w / 2, ny]], 6)));
  const mouth = (mx, my, w, drop) => {
    eng.push(stroke([[mx, my], [mx, my + drop]], 1.5 * u));
    for (const s of [-1, 1]) eng.push(stroke(smooth([[mx, my + drop], [mx + s * w * 0.35, my + drop + 3.5 * u], [mx + s * w * 0.75, my + drop + 1.5 * u], [mx + s * w, my + drop - 1.5 * u]], 6), 1.5 * u, 1.1 * u));
  };
  const whiskers = (wy, len, n = 3) => sym(s => {
    for (let k = 0; k < n; k++) { const y0 = wy + (k - (n - 1) / 2) * 4.5 * u, x0 = cx + s * 14 * u; eng.push(stroke(smooth([[x0, y0], [x0 + s * len * 0.5, y0 - 1 * u + (k - 1) * 2 * u], [x0 + s * len, y0 + (k - 1) * 5 * u]], 6), 1.2 * u, 0.5 * u)); }
  });

  if (kind === 'cat') {
    sym(s => eye(cx + s * 19 * u, cy - 6 * u, 9.5 * u, 7 * u, ell(cx + s * 19 * u, cy - 6 * u, 2.4 * u, 5.6 * u, 0, 30)));
    nose(cx, cy + 7 * u, 9 * u, 5.5 * u); mouth(cx, cy + 12.5 * u, 9 * u, 3 * u); whiskers(cy + 11 * u, 30 * u);
    for (const k of [-1, 0, 1]) eng.push(stroke([[cx + k * 6 * u, top + 8 * u], [cx + k * 5 * u, top + 19 * u - Math.abs(k) * 3 * u]], 2.6 * u, 0.6 * u));
  } else if (kind === 'tiger') {
    sym(s => eye(cx + s * 19 * u, cy - 7 * u, 8.5 * u, 7.5 * u, circ(cx + s * 19 * u, cy - 7 * u, 4.4 * u, 30)));
    // muzzle: two puffy cheeks under the nose
    sym(s => eng.push(fill(ell(cx + s * 7 * u, cy + 14 * u, 9.5 * u, 7 * u, 0, 40)) + hole(ell(cx + s * 7 * u, cy + 14 * u, 8.2 * u, 5.7 * u, 0, 40))));
    nose(cx, cy + 4 * u, 12 * u, 7 * u); eng.push(stroke([[cx, cy + 11 * u], [cx, cy + 16 * u]], 1.5 * u));
    // stripes: three on the forehead, three on each cheek coming in from the edge
    eng.push(stroke(smooth([[cx, top + 6 * u], [cx + 0.5 * u, top + 13 * u], [cx, top + 22 * u]], 6), 4 * u, 0.6 * u));
    sym(s => {
      eng.push(stroke(smooth([[cx + s * 9 * u, top + 6 * u], [cx + s * 9.5 * u, top + 12 * u], [cx + s * 7.5 * u, top + 18 * u]], 6), 3.2 * u, 0.5 * u));
      for (let k = 0; k < 3; k++) { const y = cy - 2 * u + k * 9 * u, x0 = s < 0 ? 4 * u : W - 4 * u; eng.push(stroke(smooth([[x0, y - 3 * u], [x0 - s * 9 * u, y], [x0 - s * (17 - k * 2) * u, y + 2 * u]], 6), 4.2 * u, 0.6 * u)); }
      eng.push(stroke(smooth([[cx + s * 30 * u, cy - 19 * u], [cx + s * 25 * u, cy - 16 * u], [cx + s * 20 * u, cy - 17 * u]], 6), 2.6 * u, 0.5 * u));
    });
    whiskers(cy + 14 * u, 26 * u, 2);
  } else if (kind === 'bear') {
    sym(s => eng.push(fill(circ(cx + s * 17 * u, cy - 8 * u, 4.6 * u, 30)) + hole(circ(cx + s * 17 * u + 1.4 * u, cy - 9.4 * u, 1.3 * u, 14))));
    eng.push(fill(ell(cx, cy + 11 * u, 21 * u, 15 * u, 0, 72)) + hole(ell(cx, cy + 11 * u, 19.4 * u, 13.4 * u, 0, 72)));
    nose(cx, cy + 3 * u, 12 * u, 7.5 * u); mouth(cx, cy + 10 * u, 7 * u, 4 * u);
    sym(s => eng.push(fill(ell(cx + s * 31 * u, cy + 8 * u, 5.5 * u, 3.5 * u, 0, 30)) + hole(ell(cx + s * 31 * u, cy + 8 * u, 4.3 * u, 2.3 * u, 0, 30))));
  } else if (kind === 'owl') {
    sym(s => {
      const ex = cx + s * 22 * u, ey = cy - 9 * u, R = 18 * u;
      eng.push(fill(circ(ex, ey, R, 72)) + hole(circ(ex, ey, R - 2 * u, 72)));
      // little feather ticks round the eye
      for (let k = 0; k < 14; k++) { const a = Math.PI * 2 * k / 14; eng.push(stroke([[ex + (R - 4 * u) * Math.cos(a), ey + (R - 4 * u) * Math.sin(a)], [ex + (R - 6.5 * u) * Math.cos(a), ey + (R - 6.5 * u) * Math.sin(a)]], 1 * u, 0.5 * u)); }
      eng.push(fill(circ(ex, ey, 8 * u, 40)) + hole(circ(ex + 2.4 * u, ey - 2.6 * u, 2.2 * u, 16)));
      eng.push(stroke(smooth([[cx + s * 41 * u, ey - 19 * u], [cx + s * 22 * u, ey - 23 * u], [cx + s * 3 * u, ey - 13 * u]], 6), 1.2 * u, 3 * u));
    });
    eng.push(fill([[cx, cy + 1 * u], [cx + 5.5 * u, cy + 7 * u], [cx, cy + 18 * u], [cx - 5.5 * u, cy + 7 * u]]));
    // chest feathers: rows of little scallops
    for (let row = 0; row < 2; row++) {
      const y = cy + 22 * u + row * 7.5 * u, n = 5 - (row % 2), w = 9 * u;
      for (let k = 0; k < n; k++) { const x = cx + (k - (n - 1) / 2) * w * 1.25; eng.push(stroke(smooth([[x - w / 2, y], [x, y + 4 * u], [x + w / 2, y]], 6), 1.3 * u)); }
    }
  } else if (kind === 'bunny') {
    sym(s => eye(cx + s * 17 * u, cy - 4 * u, 6.5 * u, 7.5 * u, circ(cx + s * 17 * u, cy - 3.4 * u, 4.4 * u, 30)));
    nose(cx, cy + 7 * u, 8 * u, 5 * u); mouth(cx, cy + 12 * u, 7 * u, 3 * u);
    // two front teeth
    eng.push(fill([[cx - 4.4 * u, cy + 17.5 * u], [cx + 4.4 * u, cy + 17.5 * u], [cx + 4.4 * u, cy + 24 * u], [cx - 4.4 * u, cy + 24 * u]]) + hole([[cx - 3.2 * u, cy + 18.4 * u], [cx - 0.5 * u, cy + 18.4 * u], [cx - 0.5 * u, cy + 22.8 * u], [cx - 3.2 * u, cy + 22.8 * u]]) + hole([[cx + 0.5 * u, cy + 18.4 * u], [cx + 3.2 * u, cy + 18.4 * u], [cx + 3.2 * u, cy + 22.8 * u], [cx + 0.5 * u, cy + 22.8 * u]]));
    whiskers(cy + 11 * u, 26 * u);
    sym(s => eng.push(fill(ell(cx + s * 29 * u, cy + 9 * u, 6 * u, 4 * u, 0, 30)) + hole(ell(cx + s * 29 * u, cy + 9 * u, 4.8 * u, 2.8 * u, 0, 30))));
  }
  // under the face there is room for a name
  const nameRect = { x0: 14, y0: top + B * (kind === 'owl' ? 0.86 : 0.78), x1: W - 14, y1: top + B - 7 };
  return { outline, eng, nameRect };
}
export { rot };
