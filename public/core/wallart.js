// Line-art wall panels: faith pictures cut as ONE piece of thick wood lines (stencil style), every line about
// 2.5 mm wide or more and every line joined to the frame or the figure's outline. Hang them on two screws by
// keyhole slots or round holes. An optional caption is engraved on a small plaque joined to the bottom.
// The drawings are our own, built here in code from smooth curves; pictures and web pages were ideas only.
// wallartParts() returns raw project parts for finishProject() in core/projects.js.
import { moveD, roundRectD, circleD } from './geom.js';
import { bboxOf, FONTS } from './text.js';
import { compose } from './xtrees.js';
import { S, ring, seg, paint, placeOps, opsBox, strengthen, mirror, mirrorS, rotS, lines } from './lineart.js';

export const WALLART_KINDS = {
  lastsupper: 'The Last Supper',
  mary: 'Praying Mary with a halo',
  prayinghands: 'Praying hands with rays and a rosary',
  dove: 'Dove with an olive branch',
};
export const WALLART_HANG = {
  keyhole: 'Two keyhole slots (screws)',
  holes: 'Two round holes (nails or cord)',
  none: 'No holes',
};
// size: the longer side in mm (min, max, default)
const SPEC = {
  lastsupper: { min: 320, max: 400, def: 380 },
  mary: { min: 250, max: 390, def: 340 },
  prayinghands: { min: 220, max: 390, def: 320 },
  dove: { min: 200, max: 390, def: 280 },
};
export const WALLART_SIZES = Object.fromEntries(Object.entries(SPEC).map(([k, s]) => [k, [s.min, s.max, s.def]]));

const TAU = Math.PI * 2;
const f = v => +v.toFixed(2);
const P = (...a) => a;

// ---------------------------------------------------------------- seated figures for the Last Supper
// One person seated behind the table, head centre at (0, 0), table edge at y = 48, facing right (flip for left).
// o: { pose: 'table' | 'raise' | 'chest' | 'point' | 'lean', beard: true, young: false, bald: false, tilt }
function apostle(o = {}) {
  const fill = [], ink = [], cut = [], hole = [];
  const tilt = o.tilt || 0;
  const hs = 0.9, R = (x, y) => [hs * (x * Math.cos(tilt) - y * Math.sin(tilt)), hs * (x * Math.sin(tilt) + y * Math.cos(tilt)) + 1.4];
  const Rd = d => d.replace(/(-?\d+\.?\d*) (-?\d+\.?\d*)/g, (_, x, y) => R(+x, +y).map(v => v.toFixed(2)).join(' '));
  // the body: shoulders down to below the table
  const body = 'M-5 13C-9 15 -13 18 -15 24C-17 32 -18 42 -19 56L19 56C18 42 17 32 15 24C13 18 9 15 5 13Z';
  hole.push(body, Rd('M0 -12.5C8 -12.5 12.5 -7 12.5 0C12.5 3 13.5 3.5 12 5C11 10 7 16 0 16C-7 16 -11.5 8 -11.5 0C-11.5 -7 -7 -12.5 0 -12.5Z'));
  ink.push(...S(body.replace(/L19 56.*$/, ''), 2.6), ...S('M19 56C18 42 17 32 15 24C13 18 9 15 5 13', 2.6));
  // the collar and one fold
  ink.push(...S('M-5 14C-3 20 -1 24 1 26C3 22 4 18 5 14', 2.4));
  // head: hair (back, top and a sideburn), beard round the jaw, the face line (forehead, nose, lips) and an eye
  const hair = o.bald ? 'M6 -10C2 -12 -4 -12 -8 -8C-12 -3 -12 4 -9 9C-7 12 -5 13 -4 14L-3 6C-2 2 -1 0 0 -1C-1 -5 2 -8 6 -10Z'
    : o.young ? 'M9 -6C8 -11 2 -14 -4 -13C-11 -11 -13 -3 -12 5C-11 11 -9 14 -6 16L-2 10C-1 6 0 2 0 -1C1 -3 4 -5 9 -6Z'
      : 'M8.5 -7C7 -12 0 -14 -6 -11C-12 -7 -13 1 -10 8C-8 11 -7 12 -6 13L-2 7C-1 3 -1 0 0 -2C1 -4 4 -6 8.5 -7Z';
  fill.push(Rd(hair));
  ink.push(...S(Rd('M8.5 -7C9 -5 9.2 -3 9.6 -1.5C10.4 0.5 12.4 2 12.6 3.4C12.2 4.4 10.6 4.6 10.2 5.2C10 6 10.6 6.6 10.2 7.6'), 2.4));
  ink.push(...S(Rd('M9.6 -2C8 -2.6 6 -2.6 4 -1.8'), 2.2, 1.6));
  if (o.beard !== false) { fill.push(Rd('M10.4 7.4C11 11 8.6 15 4 16C-1 17 -4 14 -5 10C-4 8 -2.5 6.5 -2 5C-1 6.5 1 7.5 4 7.8C6 7.6 8 7 10.4 7.4Z')); cut.push(...S(Rd('M3 10.5C2 12.5 0.5 14 -1.5 15'), 1.3, 0, 'leaf')); }
  else ink.push(...S(Rd('M10.2 7.6C10 10.5 8 13 4.5 14C2 14.6 -0.5 14 -2.5 12.5'), 2.4));
  if (!o.bald) cut.push(...S(Rd('M3 -9C-2 -10 -6 -7 -8 -1'), 1.5, 0, 'leaf'));
  // arms and hands by pose
  const hand = (x, y, a, s = 1) => { const c = Math.cos(a), sn = Math.sin(a); return 'M' + [[-3.6, -2.2], [3.4, -2.6], [4.4, 0], [3.4, 2.6], [-3.6, 2.2]].map(([u, v]) => [x + (u * c - v * sn) * s, y + (u * sn + v * c) * s].map(q => q.toFixed(2)).join(' ')).join('L') + 'Z'; };
  const pose = o.pose || 'table';
  if (pose === 'table' || pose === 'lean') { ink.push(...S('M-6 28C0 34 8 40 16 44', 2.5)); fill.push(hand(20, 45, 0.1)); hole.push(hand(20, 45, 0.1, 1.4)); }
  if (pose === 'raise') { ink.push(...S('M12 23C17 22 20 18 21 12', 2.5)); fill.push(hand(21.5, 8, -1.5, 1.05)); hole.push(hand(21.5, 8, -1.5, 1.5)); ink.push(seg(19.5, 4, 19.5, 1, 1.8), seg(23.3, 4.2, 23.6, 1.4, 1.8)); }
  if (pose === 'chest') { ink.push(...S('M-10 24C-4 30 2 32 6 30', 2.5)); fill.push(hand(8, 29, -0.5)); }
  if (pose === 'point') { ink.push(...S('M10 24C14 30 20 32 26 30', 2.5)); fill.push(hand(29, 29, -0.3)); hole.push(hand(29, 29, -0.3, 1.5)); }
  return [{ hole }, { fill, ink }, { cut }];
}
// Jesus in the middle, facing us, both hands open on the table
function christ() {
  const fill = [], ink = [], cut = [], hole = [];
  const body = 'M-6 15C-14 17 -20 21 -23 28C-26 36 -27 46 -28 56L28 56C27 46 26 36 23 28C20 21 14 17 6 15Z';
  hole.push(body, ellipseOf(0, 1, 13, 15.5));
  ink.push(...S('M-28 56C-27 46 -26 36 -23 28C-20 21 -14 17 -6 15', 2.6), ...S('M28 56C27 46 26 36 23 28C20 21 14 17 6 15', 2.6));
  // long hair parted in the middle, falling to the shoulders
  fill.push('M0 -13C-8 -13 -12 -7 -12 1C-12 8 -12 15 -14 20L-8 20C-9 14 -8 6 -7 0C-6 -6 -3 -9 0 -9C3 -9 6 -6 7 0C8 6 9 14 8 20L14 20C12 15 12 8 12 1C12 -7 8 -13 0 -13Z');
  fill.push('M-7 5C-6.6 11 -3.5 15 0 15.8C3.5 15 6.6 11 7 5C5 5.4 3 5 1.6 5.4C0.8 6 -0.8 6 -1.6 5.4C-3 5 -5 5.4 -7 5Z');
  cut.push(...S('M-3 -11C-7 -8 -9 -2 -10 6', 1.4, 0, 'leaf'), ...S('M3 -11C7 -8 9 -2 10 6', 1.4, 0, 'leaf'));
  ink.push(...S('M-7 -1.5C-5 -3 -3 -3 -1 -2C-0.4 0 -0.4 2 -0.6 3.6C0 4.6 1 4.4 1.6 4', 2.2), ...S('M7 -1.5C5 -3 3 -3 1 -2', 2.2));
  // the robe: a sash over one shoulder, arms out to the hands on the table
  ink.push(...S('M-6 16C-3 22 -1 26 0 28C1 26 3 22 6 16', 2.4), ...S('M-17 26C-20 34 -26 42 -33 46', 2.6), ...S('M17 26C20 34 26 42 33 46', 2.6), ...S('M-4 34C-3 40 -2 46 -2 54', 2.4));
  const hand = (x, y, a) => { const c = Math.cos(a), sn = Math.sin(a); return 'M' + [[-4.5, -2.4], [4, -2.8], [5.4, 0], [4, 2.8], [-4.5, 2.4]].map(([u, v]) => [x + u * c - v * sn, y + u * sn + v * c].map(q => q.toFixed(2)).join(' ')).join('L') + 'Z'; };
  fill.push(hand(-38, 47, 2.9), hand(40, 47, 0.25));
  return [{ hole }, { fill, ink }, { cut }];
}
function ellipseOf(cx, cy, rx, ry) { const p = []; for (let i = 0; i < 32; i++) { const a = TAU * i / 32; p.push(`${f(cx + rx * Math.cos(a))} ${f(cy + ry * Math.sin(a))}`); } return 'M' + p.join('L') + 'Z'; }
const merge = (...opsList) => opsList.flat();

// ---------------------------------------------------------------- drawings (units: mm at the reference size)
// Each returns { ops, w, h, frame: 'rect' | 'free', holes: [[x, y], ...], plaque: { cx, y, w } }
const DRAW = {
  lastsupper() {
    const W = 400, H = 268, fw = 6, VX = 200, VY = 112;
    const ops = [];
    const ink = [];
    // the frame
    ink.push({ p: [[fw / 2, fw / 2], [W - fw / 2, fw / 2], [W - fw / 2, H - fw / 2], [fw / 2, H - fw / 2], [fw / 2, fw / 2]], w0: fw, w1: fw });
    // the back wall and the edges of the room, toward the vanishing point
    const bx0 = 124, bx1 = 276, by0 = 54, by1 = 158;
    ink.push({ p: [[bx0, by1], [bx0, by0], [bx1, by0], [bx1, by1]], w0: 2.8, w1: 2.8 });
    ink.push(seg(fw, fw, bx0, by0, 2.8), seg(W - fw, fw, bx1, by0, 2.8));
    // coffered ceiling: lines into the depth and across
    for (const xt of [72, 136, 200, 264, 328]) { const t = (xt - fw) / (W - 2 * fw); ink.push(seg(xt, fw, bx0 + t * (bx1 - bx0), by0, 2.6)); }
    for (const yy of [20, 36]) { const t = (yy - fw) / (by0 - fw); ink.push(seg(fw + t * (bx0 - fw), yy, W - fw - t * (W - fw - bx1), yy, 2.6)); }
    // windows in the back wall: an arched one in the middle, two square ones
    ink.push(...S(`M178 ${by1}L178 88C178 74 188 68 200 68C212 68 222 74 222 88L222 ${by1}`, 2.8));
    ink.push(...S('M140 120L140 78L160 78L160 120Z', 2.6), ...S('M240 120L240 78L260 78L260 120Z', 2.6));
    ink.push(seg(150, 78, 150, 120, 2.4), seg(250, 78, 250, 120, 2.4));
    // side walls: hanging panels in perspective
    const wallY = (x, left) => { const t = left ? (x - fw) / (bx0 - fw) : (W - fw - x) / (W - fw - bx1); return fw + t * (by0 - fw); };
    for (const [a, b] of [[22, 52], [64, 88], [98, 114]]) {
      for (const left of [true, false]) {
        const xa = left ? a : W - a, xb = left ? b : W - b, ya = wallY(xa, left) + 10, yb = wallY(xb, left) + 8;
        ink.push({ p: [[xa, 170], [xa, ya], [xb, yb], [xb, 170]], w0: 2.6, w1: 2.6 });
      }
    }
    ops.push({ ink });
    // the floor under the table, toward the vanishing point
    const fl = [];
    for (const xb of [40, 120, 200, 280, 360]) { const t = (H - fw - 222) / (H - fw - VY); fl.push(seg(xb, H - fw, xb + (VX - xb) * t, 222, 2.6)); }
    fl.push(seg(fw, 236, W - fw, 236, 2.6));
    ops.push({ ink: fl });
    // the thirteen at the table: four groups of three and Jesus in the middle
    const seat = (x, y, k, flip, o) => placeOps(apostle(o), k, x, y, 1, flip, 0);
    const K = 1.22, ty = 170 - 48 * K;
    const people = [
      [34, ty + 4, false, { pose: 'table' }], [58, ty - 1, false, { pose: 'raise', bald: true }], [82, ty + 1, false, { pose: 'table', young: true, beard: false, tilt: 0.12 }],
      [110, ty + 2, true, { pose: 'chest', tilt: 0.08 }], [133, ty - 2, false, { pose: 'lean', tilt: 0.22 }], [157, ty + 4, false, { pose: 'table', young: true, beard: false, tilt: 0.4 }],
      [243, ty + 2, true, { pose: 'raise' }], [267, ty - 2, true, { pose: 'chest', young: true, beard: false, tilt: -0.1 }], [290, ty + 1, true, { pose: 'point' }],
      [318, ty - 1, true, { pose: 'table', bald: true }], [342, ty + 1, true, { pose: 'raise' }], [366, ty + 4, true, { pose: 'table', tilt: -0.12 }],
    ];
    const left = people.filter(q => q[0] < 200), right = people.filter(q => q[0] > 200);
    // drawn from Jesus outward: the one nearer to him sits behind, so the faces turned toward him stay whole
    for (const [x, y, flip, o] of [...left.slice().reverse(), ...right]) ops.push(...seat(x, y, K, flip, o));
    ops.push(...placeOps(christ(), 1.4, 200, 170 - 48 * 1.4, 1));
    // the table: a long cloth with folds, cups and plates on it
    const tY = 170;
    ops.push({ hole: ['M22 167L378 167L378 216L22 216Z'] });
    const hem = [];
    for (let x = 22; x <= 378.1; x += 2) hem.push([x, 212 + 2.4 * Math.sin((x - 22) / 32 * TAU / 2) ** 2]);
    const tab = [seg(18, tY - 2, 382, tY - 2, 2.8), seg(20, tY + 7, 380, tY + 7, 2.6), { p: [[20, tY - 2], [21, 212], ...hem, [379, 212], [380, tY - 2]], w0: 2.8, w1: 2.8 }];
    for (let x = 38, i = 0; x < 370; x += 32, i++) tab.push(...S(`M${x} ${tY + 7}C${x + 2} ${tY + 20} ${x - 2} ${tY + 30} ${x + (i % 2 ? 1 : -1)} 213`, 2.4));
    // table legs below the cloth
    for (const x of [48, 120, 280, 352]) tab.push(seg(x, 215, x - 4, 236, 3), seg(x + 10, 215, x + 14, 236, 3));
    ops.push({ ink: tab });
    const items = [];
    for (const x of [46, 92, 128, 172, 230, 270, 312, 356]) items.push({ p: [[x - 6, tY - 4.6], [x + 6, tY - 4.6]], w0: 3.2, w1: 3.2 });
    for (const x of [70, 150, 250, 334]) items.push(...S(`M${x - 3} ${tY - 13}L${x - 2} ${tY - 7}L${x + 2} ${tY - 7}L${x + 3} ${tY - 13}`, 2.4), seg(x, tY - 7, x, tY - 3, 2.4));
    items.push(...S(`M194 ${tY - 12}C194 ${tY - 7} 206 ${tY - 7} 206 ${tY - 12}`, 2.4), seg(200, tY - 8, 200, tY - 3, 2.4));
    ops.push({ ink: items });
    return { ops, w: W, h: H, frame: 'rect', holes: [[W * 0.25, 14], [W * 0.75, 14]], plaque: { cx: W / 2, y: 250, w: 150 } };
  },
  mary() {
    const W = 260, H = 392, hx = 150, hy = 118, HR = 102;
    const ink = [ring(hx, hy, HR, HR, 6.5, 0, TAU, 120)];
    // rays of the halo, from the veil out to the ring
    for (const a of [-150, -122, -94, -66, -38, -12]) { const r = a * Math.PI / 180; ink.push(seg(hx + 60 * Math.cos(r), hy + 60 * Math.sin(r), hx + HR * Math.cos(r), hy + HR * Math.sin(r), 4.2, 4.2)); }
    const fill = ['M150 44C192 44 220 76 228 118C236 160 240 196 248 226C258 266 260 306 254 336C246 370 210 390 156 390C98 390 52 378 32 346C18 322 22 284 36 256C46 236 54 224 56 210C58 180 60 140 72 108C86 72 112 44 150 44Z'];
    // face and neck (open), facing left and looking down; the right edge is the cheek, the hair is wood
    const face = 'M112 90C122 84 134 82 142 86C146 100 146 120 142 138C140 154 138 170 134 184C132 196 134 210 140 222C146 232 150 242 148 252C138 258 126 258 118 252C120 238 120 222 114 208C108 200 102 198 100 192C98 188 100 184 98 182C96 180 94 178 95 175C93 173 92 172 94 170C92 168 92 166 94 164C92 162 90 160 88 157C86 154 88 150 90 146C94 138 96 130 98 124C98 118 98 114 102 110C104 104 106 98 112 90Z';
    // joined hands (open), drawn upright then tilted toward the face; tips at the top, wrists at the bottom
    const hp = (x, y) => { const a = -0.34, c = Math.cos(a), s = Math.sin(a); return [118 + x * c - y * s, 326 + x * s + y * c]; };
    const hcurve = d => lines(d)[0].map(q => hp(...q));
    const hands = 'M' + hcurve('M-14 2C-16 -8 -17 -22 -16 -32C-15 -48 -14 -62 -11 -74C-9 -84 -6 -92 0 -93C6 -93 8 -86 10 -76C12 -68 13 -60 14 -55C18 -56 21 -53 21 -48C21 -38 20 -26 18 -14C17 -8 16 -3 15 2').map(q => q.map(v => v.toFixed(1)).join(' ')).join('L') + 'Z';
    const hole = [face, hands];
    const ink2 = [
      ...S('M101 116C110 109 121 107 131 110', 2.8, 2.2),          // eyebrow
      ...S('M99 126C107 130 116 132 126 128', 2.8, 2.2),           // closed eye
      ...S('M89 157C93 159 97 157 98 152', 2.6, 2.4),              // nostril
      ...S('M94 170C98 171 101 170 104 168', 2.6, 2.2),            // lips
      { p: hcurve('M-1 -92C-1 -78 -1 -62 0 -46'), w0: 2.5, w1: 2.5 },   // the fingers of the two hands meet
      { p: hcurve('M-8 -86C-10 -74 -11 -62 -11 -50'), w0: 2.5, w1: 2.5 },
      { p: hcurve('M14 -55C11 -44 9 -28 8 2'), w0: 2.6, w1: 2.8 },        // the near thumb
    ];
    // folds and hair: slits cut through the veil, the hair and the robe
    const L = (d, w) => S(d, w, 0, 'leaf');
    const cut = [
      // veil over the head and down the back
      ...L('M146 54C178 56 204 82 212 120', 3.4), ...L('M136 64C164 66 186 88 194 124', 3), ...L('M124 58C104 70 90 94 84 126', 3.2),
      ...L('M216 144C222 184 230 224 240 262', 3.8), ...L('M200 150C206 190 214 230 224 272', 3.8), ...L('M186 160C190 196 196 228 206 262', 3.4),
      ...L('M234 250C244 284 246 312 240 342', 3.8), ...L('M76 140C72 170 70 196 72 222', 3.4), ...L('M88 186C84 204 82 220 84 236', 3),
      // hair falling past the cheek
      ...L('M148 90C154 118 150 150 146 180C144 200 150 220 158 240', 3), ...L('M156 92C164 122 160 156 156 186C154 208 160 226 168 246', 3),
      ...L('M166 100C174 130 170 160 168 190C166 210 172 228 178 246', 2.8),
      // the arm and sleeve, curving from the shoulder round to the hands
      ...L('M176 252C190 270 196 292 186 310C176 322 158 324 140 318', 3.6), ...L('M196 250C212 272 214 302 200 322', 3.2),
      // robe folds falling from the hands
      ...L('M150 330C158 350 162 366 160 384', 4.2), ...L('M174 330C184 348 192 364 194 380', 4), ...L('M128 334C126 352 122 368 114 384', 4.2),
      ...L('M108 322C100 340 90 356 78 370', 4), ...L('M88 300C76 316 62 330 46 342', 3.8), ...L('M206 322C218 342 222 358 220 374', 3.8),
      ...L('M70 262C60 280 50 300 44 322', 3.6), ...L('M110 346C102 360 92 372 80 380', 3.4), ...L('M160 290C168 300 172 312 168 324', 3), ...L('M226 300C236 320 240 336 236 356', 3.6),
    ];
    return { ops: [{ ink }, { fill }, { hole }, { ink: ink2 }, { cut }], w: W, h: H, frame: 'free', holes: [[hx - 70, hy - 66], [hx + 70, hy - 66]], plaque: { cx: 146, y: H - 18, w: 140 } };
  },
  prayinghands() {
    const W = 280, H = 360, cx = 140, cy = 150, R = 132;
    const ink = [ring(cx, cy, R - 3.5, R - 3.5, 7, 0, TAU, 120)];
    // rays from behind the hands out to the ring
    for (let i = 0; i < 26; i++) {
      const a = -Math.PI / 2 + (i - 12.5) * (TAU / 26), c = Math.cos(a), sn = Math.sin(a), long = i % 2 === 0;
      ink.push({ p: [[cx + 44 * c, cy + 44 * sn], [cx + (R - 5) * c, cy + (R - 5) * sn]], w0: long ? 2.6 : 2.5, w1: long ? 6.5 : 4.4 });
    }
    // the hands: upright, side view, tilted a little; wrists in the sleeves at the bottom
    const hp = (x, y) => { const a = -0.08, c = Math.cos(a), s2 = Math.sin(a); return [cx + 2 + (x * c - y * s2) * 2.1, 266 + (x * s2 + y * c) * 2.1]; };
    const hc = d => lines(d)[0].map(q => hp(...q));
    const D = pts => 'M' + pts.map(q => q.map(v => v.toFixed(1)).join(' ')).join('L') + 'Z';
    const hand = D(hc('M-14 0C-16 -10 -16 -24 -16 -36C-15 -50 -14 -64 -12 -78C-10 -88 -7 -96 -4 -99C-1 -102 3 -101 5 -97C9 -90 11 -80 13 -70C14 -66 14 -63 15 -61C17 -61 19 -58 19.5 -54C20 -44 19.5 -32 18.5 -20C18 -12 17 -5 16 0Z'));
    const cuffs = [D(hc('M-19 -2C-6 -5 8 -5 20 -2L22 16C8 13 -6 13 -21 16Z'))];
    const fill = [hand, ...cuffs];
    const L = (d, w) => ({ p: hc(d), w0: w, w1: 0, shape: 'leaf' }), Ln = (d, w0, w1) => ({ p: hc(d), w0, w1 });
    const cut = [
      L('M0 -99C-0.5 -84 -0.3 -68 0.6 -48', 1.7),                        // where the two hands meet
      L('M-6 -92C-8 -82 -9.5 -70 -10 -58', 1.4), L('M5 -94C7 -86 9 -76 10.5 -66', 1.4), // finger edges
      L('M15 -60C12 -48 10.5 -34 10 -10', 1.8),                          // the near thumb
      L('M-14 -76C-12 -74.5 -10 -74.5 -8 -75.5', 1.3), L('M-15.5 -56C-13.5 -54.5 -11.5 -54.5 -9.5 -55.5', 1.3), // knuckles
      L('M6 -82C7.5 -80.5 9.5 -80.5 11 -82', 1.2), L('M-15 -30C-13 -22 -12.5 -12 -13 -3', 1.4),
      Ln('M-19.5 7C-6 5 8 5 21 7', 1.4, 1.4),
    ];
    // a rosary hanging from the hands, ending in a small cross
    const beads = [], chain = lines('M106 196C82 204 70 230 74 254C78 276 94 292 106 302')[0];
    let acc = 0, last = null;
    for (let i = 0; i < chain.length; i++) { if (last) acc += Math.hypot(chain[i][0] - last[0], chain[i][1] - last[1]); last = chain[i]; if (i === 0 || acc >= 8.2) { beads.push(chain[i]); acc = 0; } }
    const rose = beads.map(([x, y]) => ({ p: [[x, y], [x + 0.01, y]], w0: 9.2, w1: 9.2 }));
    const [ex, ey] = chain[chain.length - 1];
    rose.push(seg(ex, ey, ex + 2, ey + 38, 6), seg(ex - 11, ey + 14, ex + 13, ey + 15.5, 6));
    return { ops: [{ ink }, { fill }, { cut }, { ink: rose }], w: W, h: H, frame: 'free', holes: [[cx - 90, cy - 86], [cx + 90, cy - 86]], plaque: { cx, y: 300, w: 150 } };
  },
  dove() {
    const W = 300, H = 300, cx = 150, cy = 150, R = 146;
    const ink = [ring(cx, cy, R - 3.5, R - 3.5, 7, 0, TAU, 120)];
    const D = Math.PI / 180;
    // feathers rooted along a line (a to b), tips on directions d0 -> d1 (degrees), lengths L0 -> L1
    const fan = (a, b, n, d0, d1, L0, L1, w0, w1, bend = 5) => Array.from({ length: n }, (_, i) => {
      const t = n > 1 ? i / (n - 1) : 0, r = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const ang = (d0 + (d1 - d0) * t) * D, L = L0 + (L1 - L0) * t, e = [r[0] + L * Math.cos(ang), r[1] + L * Math.sin(ang)];
      const m = [(r[0] + e[0]) / 2 - bend * Math.sin(ang), (r[1] + e[1]) / 2 + bend * Math.cos(ang)];
      return { p: lines(`M${r[0]} ${r[1]}Q${m[0]} ${m[1]} ${e[0]} ${e[1]}`)[0], w0, w1, shape: 'quill' };
    });
    const fill = [
      // body and head, beak to the right
      'M240 112L226 104C224 94 212 88 202 94C192 102 184 116 168 128C148 142 124 154 102 164L104 182C134 184 166 178 190 164C212 152 224 134 226 117Z',
      // near wing coverts
      'M184 134C182 112 170 90 150 72C140 66 130 70 130 80C132 96 146 118 166 136Z',
      // far wing coverts behind the head
      'M206 104C206 92 204 80 200 70L214 76C218 86 218 96 214 106Z',
    ];
    const feathers = [
      ...fan([148, 72], [162, 116], 8, -124, -188, 77, 46, 7, 13),
      ...fan([202, 72], [212, 98], 5, -98, -56, 52, 34, 6, 11),
      ...fan([108, 166], [104, 180], 5, 160, 124, 58, 62, 8, 13, -3),
    ];
    // olive branch from the beak, hanging down to the right
    const stem = lines('M238 114C248 140 250 170 242 200C236 222 230 240 228 262')[0];
    const leaf = (t, side, L) => { const i = Math.round(t * (stem.length - 1)), p = stem[i], q = stem[Math.min(stem.length - 1, i + 2)], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1;
      const ux = dx / l, uy = dy / l, nx = -uy * side, ny = ux * side, tip = [p[0] + ux * L * 0.6 + nx * L * 0.85, p[1] + uy * L * 0.6 + ny * L * 0.85];
      return { p: lines(`M${p[0]} ${p[1]}Q${p[0] + nx * L * 0.55 + ux * L * 0.05} ${p[1] + ny * L * 0.55 + uy * L * 0.05} ${tip[0]} ${tip[1]}`)[0], w0: 12, w1: 0, shape: 'leaf' }; };
    const leaves = [[0.16, 1, 30], [0.3, -1, 30], [0.46, 1, 30], [0.6, -1, 28], [0.76, 1, 26], [0.9, -1, 24]].map(a => leaf(...a));
    const branch = [{ p: stem, w0: 4.2, w1: 3.6 }, ...leaves];
    const cut = [
      ...leaves.map(l => ({ p: l.p.slice(3, -4), w0: 1.5, w1: 0.6 })),
      { p: [[214, 100]], w0: 4.6, w1: 4.6 },
      // feather lines on the coverts and the body
      ...S('M176 128C164 114 152 100 140 88', 2.2, 1.2, 'leaf'), ...S('M178 116C168 102 158 90 146 80', 2, 1.2, 'leaf'),
      ...S('M176 152C154 162 132 168 112 172', 2.4, 1, 'leaf'), ...S('M212 124C204 138 194 148 182 156', 2.4, 1, 'leaf'),
    ];
    return { ops: [{ fill }, { ink: [...ink, ...feathers, ...branch] }, { cut }], w: W, h: H, frame: 'free', holes: [[cx - 112, 62], [cx + 112, 62]], plaque: { cx, y: H - 26, w: 150 } };
  },
};

// ---------------------------------------------------------------- the panel
const scriptOf = s => /[܀-ݏ]/.test(s) ? 'Syrc' : /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/.test(s) ? 'Arab' : 'Latn';
function fontFor(s, font) {
  const sc = scriptOf(s);
  if (FONTS[font] && FONTS[font].script === sc) return font;
  return sc === 'Syrc' ? 'syriac' : sc === 'Arab' ? 'amiri' : (FONTS[font] ? font : 'cinzel');
}
async function fitText(ctx, s, font, [x0, y0, x1, y1]) {
  const r = await ctx.text(s, fontFor(s, font));
  const b = r.bbox || bboxOf(r.d);
  if (!b || !b.w) return [];
  const k = Math.min((x1 - x0) / b.w, (y1 - y0) / b.h);
  return moveD(r.d, (x0 + x1) / 2 - (b.x0 + b.w / 2) * k, (y0 + y1) / 2 - (b.y0 + b.h / 2) * k, k);
}
function keyholeD(x, y, r = 4.2) {
  const s = 2, a0 = Math.asin(s / r), pts = [[x - s, y - 9], [x + s, y - 9]];
  for (let i = 0; i <= 36; i++) { const a = -Math.PI / 2 + a0 + (TAU - 2 * a0) * i / 36; pts.push([x + r * Math.cos(a), y + r * Math.sin(a)]); }
  return 'M' + pts.map(([px, py]) => `${f(px)} ${f(py)}`).join('L') + 'Z';
}

export async function wallartParts(opts = {}, ctx = {}) {
  const kind = WALLART_KINDS[opts.kind] ? opts.kind : 'lastsupper';
  const spec = SPEC[kind];
  const o = { size: spec.def, hang: 'keyhole', caption: '', font: 'cinzel', t: 3, kerf: 0.1, ...opts, kind };
  const notes = [], warnings = [], steps = [];
  let size = +o.size || spec.def;
  if (size < spec.min) { size = spec.min; notes.push(`Size raised to ${spec.min} mm so every line stays at least 2.5 mm wide.`); }
  if (size > spec.max) { size = spec.max; notes.push(`Size limited to ${spec.max} mm to fit the 400 × 400 mm bed.`); }
  const hang = WALLART_HANG[o.hang] ? o.hang : 'keyhole';
  const caption = String(o.caption || '').trim();

  const dr = DRAW[kind]();
  const k = size / Math.max(dr.w, dr.h), kw = Math.pow(k, 0.45);
  const ops = placeOps(dr.ops, k, 0, 0, kw);
  const W = dr.w * k, H = dr.h * k;
  const pre = [], post = [], eng = [];
  // caption plaque
  let capBox = null;
  if (caption) {
    const lines2 = caption.split('\n').filter(l => l.trim()).slice(0, 2);
    const ph = Math.max(14, Math.min(24, H * 0.06)) * (lines2.length > 1 ? 1.5 : 1), pw = Math.max(dr.plaque.w * k, Math.min(W * 0.8, caption.length * ph * 0.42));
    const pcx = dr.plaque.cx * k, py = dr.plaque.y * k;
    post.push({ fill: [roundRectD(pcx - pw / 2, py - ph / 2, pcx + pw / 2, py + ph / 2, ph * 0.3)] });
    capBox = [pcx - pw / 2 + ph * 0.35, py - ph / 2 + ph * 0.2, pcx + pw / 2 - ph * 0.35, py + ph / 2 - ph * 0.2];
  }
  // hanging bosses and holes
  const holes = hang === 'none' ? [] : dr.holes.map(([x, y]) => [x * k, y * k]);
  if (holes.length) {
    post.push({ fill: holes.map(([x, y]) => circleD(x, y + (hang === 'keyhole' ? -2 : 0), hang === 'keyhole' ? 8.5 : 6.5)) });
    post.push({ hole: holes.map(([x, y]) => hang === 'keyhole' ? keyholeD(x, y + 1) : circleD(x, y, 2.3)) });
  }
  const all = [...pre, ...ops, ...post];
  const bb = opsBox(all);
  const dots = [circleD(bb.x0, bb.y0, 0.05), circleD(bb.x1, bb.y1, 0.05)];
  const res = Math.min(7, Math.max(4.5, Math.sqrt(4.2e6 / ((bb.w + 8) * (bb.h + 8)))));
  const c = compose([{ add: dots }, { fn: (m, C) => strengthen(paint(all, 1, 2.6)(m, C), C, 2.6) }], { res, bridge: 2.6, minIsland: 3, minHole: 2.5, smooth: 0.2, pad: 3 });
  if (caption && capBox) eng.push(...moveD(await fitText(ctx, caption.split('\n')[0], o.font, capBox), c.dx, c.dy));
  const part = { name: 'panel', label: WALLART_KINDS[kind], w: f(c.w), h: f(c.h), cut: [c.d], main: true };
  if (eng.length) part.eng = eng;

  notes.push(`Cut from ${o.t || 3} mm plywood or MDF. Every line is at least 2.5 mm wide and joined to the rest, so it comes out in one piece.`);
  notes.push('Line art like this looks best painted black or gold, on a light wall, about 5 mm off the wall.');
  if (hang === 'keyhole') notes.push('Two keyhole slots at the top: put two screws in the wall at the same distance apart, heads 3 mm out.');
  if (hang === 'holes') notes.push('Two 4.6 mm holes at the top for small nails, screws or a cord.');
  steps.push(eng.length ? 'Engrave the caption first, then cut.' : 'Cut the panel. Use air assist and a few test cuts: there are many small windows.',
    'Lift the panel out gently and push out any piece left in a window from the back.',
    'Sand the back lightly; paint or oil it if you like.',
    hang === 'keyhole' ? 'Measure between the two keyholes, put two screws in the wall that far apart, and slide the panel down over them.'
      : hang === 'holes' ? 'Hang it on two small nails or screws through the holes.' : 'Fix it with double-sided pads or a little glue.');
  return { parts: [part], notes, warnings, steps, sizeText: `${Math.round(c.w)} × ${Math.round(c.h)} mm panel` };
}
