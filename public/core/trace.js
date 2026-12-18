// Marching-squares contour tracing of a scalar field with sub-pixel accuracy, then simplification.
// Field values are sampled at pixel centres; "inside" is value >= level.
// Returned rings are in pixel units (pixel i spans [i, i+1)). Inside is kept on the left of each ring,
// so outer rings and holes wind in opposite directions (good for both non-zero and even-odd fills).

export function traceField(field, W, H, level = 0.5) {
  const GW = W + 2, GH = H + 2; // padded grid of samples, border = outside
  // sample values minus the level; the border ring stays -1 (outside)
  const G = new Float64Array(GW * GH).fill(-1);
  for (let y = 0; y < H; y++) { const o = (y + 1) * GW + 1, f = y * W; for (let x = 0; x < W; x++) G[o + x] = field[f + x] - level; }
  // edge ids: H edge (gx,gy)-(gx+1,gy) = 2*(gy*GW+gx); V edge (gx,gy)-(gx,gy+1) = 2*(gy*GW+gx)+1
  const next = new Int32Array(2 * GW * GH).fill(-1);
  const px = new Float32Array(2 * GW * GH), py = new Float32Array(2 * GW * GH);
  const setH = (id, gx, gy, a, b) => { const t = a / (a - b); px[id] = gx - 0.5 + t; py[id] = gy - 0.5; };
  const setV = (id, gx, gy, a, b) => { const t = a / (a - b); px[id] = gx - 0.5; py[id] = gy - 0.5 + t; };
  // sample (gx,gy) sits at pixel-centre coordinate (gx-1+0.5, gy-1+0.5) = (gx-0.5, gy-0.5)
  const starts = [];
  const seg = (a, b) => { next[a] = b; starts.push(a); };
  for (let gy = 0; gy < GH - 1; gy++) {
    const row = gy * GW;
    for (let gx = 0; gx < GW - 1; gx++) {
      const i = row + gx;
      const tl = G[i], tr = G[i + 1], br = G[i + GW + 1], bl = G[i + GW];
      const c = (tl >= 0 ? 1 : 0) | (tr >= 0 ? 2 : 0) | (br >= 0 ? 4 : 0) | (bl >= 0 ? 8 : 0);
      if (c === 0 || c === 15) continue;
      const T = 2 * i, B = 2 * (i + GW), L = 2 * i + 1, R = 2 * (i + 1) + 1;
      switch (c) {
        case 1: setV(L, gx, gy, tl, bl); setH(T, gx, gy, tl, tr); seg(L, T); break;
        case 2: setH(T, gx, gy, tl, tr); setV(R, gx + 1, gy, tr, br); seg(T, R); break;
        case 4: setV(R, gx + 1, gy, tr, br); setH(B, gx, gy + 1, bl, br); seg(R, B); break;
        case 8: setH(B, gx, gy + 1, bl, br); setV(L, gx, gy, tl, bl); seg(B, L); break;
        case 14: setH(T, gx, gy, tl, tr); setV(L, gx, gy, tl, bl); seg(T, L); break;
        case 13: setV(R, gx + 1, gy, tr, br); setH(T, gx, gy, tl, tr); seg(R, T); break;
        case 11: setH(B, gx, gy + 1, bl, br); setV(R, gx + 1, gy, tr, br); seg(B, R); break;
        case 7: setV(L, gx, gy, tl, bl); setH(B, gx, gy + 1, bl, br); seg(L, B); break;
        case 3: setV(L, gx, gy, tl, bl); setV(R, gx + 1, gy, tr, br); seg(L, R); break;
        case 6: setH(T, gx, gy, tl, tr); setH(B, gx, gy + 1, bl, br); seg(T, B); break;
        case 12: setV(R, gx + 1, gy, tr, br); setV(L, gx, gy, tl, bl); seg(R, L); break;
        case 9: setH(B, gx, gy + 1, bl, br); setH(T, gx, gy, tl, tr); seg(B, T); break;
        case 5: case 10: {
          setV(L, gx, gy, tl, bl); setH(T, gx, gy, tl, tr); setV(R, gx + 1, gy, tr, br); setH(B, gx, gy + 1, bl, br);
          const ctr = (tl + tr + br + bl) / 4;
          if (c === 5) { if (ctr >= 0) { seg(R, T); seg(L, B); } else { seg(L, T); seg(R, B); } }
          else if (ctr >= 0) { seg(T, L); seg(B, R); } else { seg(T, R); seg(B, L); }
          break; }
      }
    }
  }
  const rings = [];
  const used = new Uint8Array(next.length);
  for (const s of starts) {
    if (used[s]) continue;
    const ring = [];
    let e = s, guard = 0;
    while (e >= 0 && !used[e] && guard++ < 1e7) { used[e] = 1; ring.push([px[e], py[e]]); e = next[e]; }
    if (ring.length > 2) rings.push(ring);
  }
  return rings;
}

export function ringArea(r) {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]);
  return a / 2;
}

function rdp(pts, a, b, tol2, keep) {
  let maxD = 0, idx = -1;
  const [ax, ay] = pts[a], [bx, by] = pts[b];
  const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
  for (let i = a + 1; i < b; i++) {
    const [x, y] = pts[i];
    let d;
    if (L2 === 0) d = (x - ax) ** 2 + (y - ay) ** 2;
    else { const c = (x - ax) * dy - (y - ay) * dx; d = c * c / L2; }
    if (d > maxD) { maxD = d; idx = i; }
  }
  if (maxD > tol2 && idx > 0) { keep[idx] = 1; rdp(pts, a, idx, tol2, keep); rdp(pts, idx, b, tol2, keep); }
}

// Douglas-Peucker for a closed ring.
export function simplifyRing(r, tol) {
  if (r.length < 8 || !(tol > 0)) return r;
  // split at the point farthest from r[0]
  let far = 0, fd = -1;
  for (let i = 1; i < r.length; i++) { const d = (r[i][0] - r[0][0]) ** 2 + (r[i][1] - r[0][1]) ** 2; if (d > fd) { fd = d; far = i; } }
  const pts = r.concat([r[0]]);
  const keep = new Uint8Array(pts.length); keep[0] = keep[far] = keep[pts.length - 1] = 1;
  rdp(pts, 0, far, tol * tol, keep); rdp(pts, far, pts.length - 1, tol * tol, keep);
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) if (keep[i]) out.push(pts[i]);
  return out.length >= 3 ? out : r;
}

// Smooth curves through a simplified ring (Catmull-Rom as cubic Beziers); sharp turns stay corners.
function curveD(q, dp, cornerDeg = 50) {
  const n = q.length, f = v => v.toFixed(dp);
  if (n < 4) return 'M' + q.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
  const P = i => q[(i % n + n) % n];
  const cosLim = Math.cos(cornerDeg * Math.PI / 180);
  const corner = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const a = P(i - 1), b = P(i), c = P(i + 1);
    const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1];
    const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
    if (!lu || !lv) { corner[i] = 1; continue; }
    const cos = (ux * vx + uy * vy) / (lu * lv);
    // a sharp turn, or a long straight run meeting a short bit, is a corner
    corner[i] = cos < cosLim || (Math.max(lu, lv) > 6 * Math.min(lu, lv) && cos < 0.94) ? 1 : 0;
  }
  let start = corner.indexOf(1); if (start < 0) start = 0;
  let d = `M${f(P(start)[0])} ${f(P(start)[1])}`;
  for (let k = 0; k < n; k++) {
    const i = start + k;
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const ci = corner[(i % n + n) % n], cj = corner[((i + 1) % n + n) % n];
    if (ci && cj) { d += `L${f(p2[0])} ${f(p2[1])}`; continue; }
    const seg = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const lim = (vx, vy) => { const L = Math.hypot(vx, vy), m = seg * 0.45; return L > m ? [vx * m / L, vy * m / L] : [vx, vy]; };
    const t1 = ci ? [0, 0] : lim((p2[0] - p0[0]) / 6, (p2[1] - p0[1]) / 6);
    const t2 = cj ? [0, 0] : lim((p3[0] - p1[0]) / 6, (p3[1] - p1[1]) / 6);
    d += `C${f(p1[0] + t1[0])} ${f(p1[1] + t1[1])} ${f(p2[0] - t2[0])} ${f(p2[1] - t2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d + 'Z';
}

// ---------- HD: corner-keeping Bezier fitting (least squares, refined by Newton steps) ----------
// pts: dense ring in mm. fitMM: largest allowed distance between curve and outline. cornerDeg: a turn sharper than this stays a corner.
function hdRingD(ring, dp, fitMM = 0.04, cornerDeg = 60) {
  // fewer points on straight runs, then evenly re-filled so the fit is checked all along every edge
  const sr = simplifyRing(ring, Math.min(0.012, fitMM / 3)), pts = [];
  for (let i = 0; i < sr.length; i++) {
    const a = sr[i], b = sr[(i + 1) % sr.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.floor(L / 0.4);
    pts.push(a); for (let j = 1; j < k; j++) pts.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k]);
  }
  const n = pts.length, f = v => v.toFixed(dp);
  if (n < 6) return 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
  // perimeter-based window for measuring the turn at each point
  let per = 0; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; per += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  const win = Math.min(0.5, Math.max(0.12, per / 60));
  const P = i => pts[((i % n) + n) % n];
  const reach = (i, dir) => { let d = 0, j = i; for (let k = 0; k < n / 3 && d < win; k++) { const a = P(j), b = P(j + dir); d += Math.hypot(b[0] - a[0], b[1] - a[1]); j += dir; } return P(j); };
  const turn = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const p = P(i), a = reach(i, -1), b = reach(i, 1);
    const ux = p[0] - a[0], uy = p[1] - a[1], vx = b[0] - p[0], vy = b[1] - p[1];
    const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
    turn[i] = lu && lv ? Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / (lu * lv)))) : 0;
  }
  const lim = cornerDeg * Math.PI / 180, corners = [];
  for (let i = 0; i < n; i++) {
    if (turn[i] < lim) continue;
    // keep only the sharpest point of each corner zone
    let best = true;
    for (let k = 1; k <= 4 && best; k++) if (turn[(i + k) % n] > turn[i] || turn[(i - k + n) % n] >= turn[i]) best = false;
    if (best) corners.push(i);
  }
  const isCorner = new Uint8Array(n); corners.forEach(i => isCorner[i] = 1);
  const tangentAt = (i, side) => {
    // side -1: tangent leaving backwards (towards earlier points); +1: forwards
    const p = P(i), q = isCorner[i] ? reach(i, side) : null;
    let v;
    if (q) v = [q[0] - p[0], q[1] - p[1]];
    else { const a = reach(i, -1), b = reach(i, 1); v = side > 0 ? [b[0] - a[0], b[1] - a[1]] : [a[0] - b[0], a[1] - b[1]]; }
    const L = Math.hypot(v[0], v[1]) || 1; return [v[0] / L, v[1] / L];
  };
  // split points: corners, or two far-apart points for a smooth ring
  let splits = corners.slice();
  if (!splits.length) splits = [0, Math.floor(n / 2)];
  else if (splits.length === 1) splits.push((splits[0] + Math.floor(n / 2)) % n);
  splits.sort((a, b) => a - b);
  let d = `M${f(P(splits[0])[0])} ${f(P(splits[0])[1])}`;
  for (let s = 0; s < splits.length; s++) {
    const i0 = splits[s], i1 = s + 1 < splits.length ? splits[s + 1] : splits[0] + n;
    const seg = []; for (let i = i0; i <= i1; i++) seg.push(P(i));
    if (seg.length < 3) { d += `L${f(seg[seg.length - 1][0])} ${f(seg[seg.length - 1][1])}`; continue; }
    const out = [];
    fitCubic(seg, 0, seg.length - 1, tangentAt(i0, 1), tangentAt(i1 % n, -1), fitMM * fitMM, out, 0);
    for (const b of out) d += `C${f(b[1][0])} ${f(b[1][1])} ${f(b[2][0])} ${f(b[2][1])} ${f(b[3][0])} ${f(b[3][1])}`;
  }
  return d + 'Z';
}
const bez = (b, t) => { const r = 1 - t; return [r * r * r * b[0][0] + 3 * r * r * t * b[1][0] + 3 * r * t * t * b[2][0] + t * t * t * b[3][0], r * r * r * b[0][1] + 3 * r * r * t * b[1][1] + 3 * r * t * t * b[2][1] + t * t * t * b[3][1]]; };
function chordParams(p, a, b) { const u = [0]; for (let i = a + 1; i <= b; i++) u.push(u[u.length - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); const L = u[u.length - 1] || 1; return u.map(x => x / L); }
function fitOne(p, a, b, t1, t2, u) {
  const p0 = p[a], p3 = p[b];
  let C00 = 0, C01 = 0, C11 = 0, X0 = 0, X1 = 0;
  for (let i = 0; i < u.length; i++) {
    const t = u[i], r = 1 - t, b1 = 3 * r * r * t, b2 = 3 * r * t * t, b0 = r * r * r, b3 = t * t * t;
    const A1 = [t1[0] * b1, t1[1] * b1], A2 = [t2[0] * b2, t2[1] * b2];
    C00 += A1[0] * A1[0] + A1[1] * A1[1]; C01 += A1[0] * A2[0] + A1[1] * A2[1]; C11 += A2[0] * A2[0] + A2[1] * A2[1];
    const q = p[a + i], tx = q[0] - (p0[0] * (b0 + b1) + p3[0] * (b2 + b3)), ty = q[1] - (p0[1] * (b0 + b1) + p3[1] * (b2 + b3));
    X0 += A1[0] * tx + A1[1] * ty; X1 += A2[0] * tx + A2[1] * ty;
  }
  const det = C00 * C11 - C01 * C01, seg = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]);
  let al = det ? (X0 * C11 - X1 * C01) / det : 0, be = det ? (C00 * X1 - C01 * X0) / det : 0;
  if (u.length < 5 || !(al > seg * 1e-3) || !(be > seg * 1e-3) || al > seg || be > seg) al = be = seg / 3;
  return [p0, [p0[0] + t1[0] * al, p0[1] + t1[1] * al], [p3[0] + t2[0] * be, p3[1] + t2[1] * be], p3];
}
function maxErr(p, a, bz, u) { let m = 0, at = a + Math.floor(u.length / 2); for (let i = 1; i < u.length - 1; i++) { const q = bez(bz, u[i]), d = (q[0] - p[a + i][0]) ** 2 + (q[1] - p[a + i][1]) ** 2; if (d > m) { m = d; at = a + i; } } return [m, at]; }
function newton(p, a, bz, u) {
  return u.map((t, i) => {
    const q = p[a + i], r = 1 - t, P0 = bez(bz, t);
    const d1 = [3 * (r * r * (bz[1][0] - bz[0][0]) + 2 * r * t * (bz[2][0] - bz[1][0]) + t * t * (bz[3][0] - bz[2][0])), 3 * (r * r * (bz[1][1] - bz[0][1]) + 2 * r * t * (bz[2][1] - bz[1][1]) + t * t * (bz[3][1] - bz[2][1]))];
    const d2 = [6 * (r * (bz[2][0] - 2 * bz[1][0] + bz[0][0]) + t * (bz[3][0] - 2 * bz[2][0] + bz[1][0])), 6 * (r * (bz[2][1] - 2 * bz[1][1] + bz[0][1]) + t * (bz[3][1] - 2 * bz[2][1] + bz[1][1]))];
    const num = (P0[0] - q[0]) * d1[0] + (P0[1] - q[1]) * d1[1], den = d1[0] * d1[0] + d1[1] * d1[1] + (P0[0] - q[0]) * d2[0] + (P0[1] - q[1]) * d2[1];
    const nt = den ? t - num / den : t; return Math.max(0, Math.min(1, nt));
  });
}
function fitCubic(p, a, b, t1, t2, err2, out, depth) {
  if (b - a === 1 || depth > 24) { const L = Math.hypot(p[b][0] - p[a][0], p[b][1] - p[a][1]) / 3; out.push([p[a], [p[a][0] + t1[0] * L, p[a][1] + t1[1] * L], [p[b][0] + t2[0] * L, p[b][1] + t2[1] * L], p[b]]); return; }
  // a straight run stays a straight line
  const A = p[a], B = p[b], cx = B[0] - A[0], cy = B[1] - A[1], cl = Math.hypot(cx, cy);
  if (cl > 0) { let m = 0; for (let i = a + 1; i < b; i++) m = Math.max(m, Math.abs((p[i][0] - A[0]) * cy - (p[i][1] - A[1]) * cx) / cl); if (m * m <= err2 / 4) { out.push([A, [A[0] + cx / 3, A[1] + cy / 3], [A[0] + 2 * cx / 3, A[1] + 2 * cy / 3], B]); return; } }
  let u = chordParams(p, a, b), bz = fitOne(p, a, b, t1, t2, u), [e, at] = maxErr(p, a, bz, u);
  if (e <= err2) { out.push(bz); return; }
  if (e <= err2 * 16) for (let k = 0; k < 4; k++) { u = newton(p, a, bz, u); bz = fitOne(p, a, b, t1, t2, u); [e, at] = maxErr(p, a, bz, u); if (e <= err2) { out.push(bz); return; } }
  at = Math.max(a + 1, Math.min(b - 1, at));
  const c = [p[at + 1][0] - p[at - 1][0], p[at + 1][1] - p[at - 1][1]], L = Math.hypot(c[0], c[1]) || 1;
  fitCubic(p, a, at, t1, [-c[0] / L, -c[1] / L], err2, out, depth + 1);
  fitCubic(p, at, b, [c[0] / L, c[1] / L], t2, err2, out, depth + 1);
}

// Rings in px -> SVG path data in mm. Drops rings smaller than minArea (mm^2).
// curves: smooth Bezier curves instead of many short straight lines (smaller files, smoother cuts).
// hd: corner-keeping curve fitting on the dense outline (fitMM = how close the curve stays, cornerDeg = what counts as a corner).
export function ringsToPath(rings, pxPerMM, ox = 0, oy = 0, { tol = 0.04, minArea = 0, dp = 2, curves = false, hd = false, fitMM = 0.04, cornerDeg = 60 } = {}) {
  const s = 1 / pxPerMM;
  const parts = [];
  for (const r of rings) {
    const mm = r.map(([x, y]) => [x * s + ox, y * s + oy]);
    if (Math.abs(ringArea(mm)) < minArea) continue;
    if (hd) parts.push(hdRingD(mm, Math.max(dp, 3), fitMM, cornerDeg));
    else if (curves) {
      const q = simplifyRing(mm, Math.max(tol, 0.05));
      parts.push(curveD(q, dp));
    } else {
      const q = simplifyRing(mm, tol);
      parts.push('M' + q.map(([x, y]) => `${x.toFixed(dp)} ${y.toFixed(dp)}`).join('L') + 'Z');
    }
  }
  return parts.join('');
}

export function ringsLengthMM(rings, pxPerMM) {
  let L = 0;
  for (const r of rings) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; L += Math.hypot(q[0] - p[0], q[1] - p[1]); }
  return L / pxPerMM;
}
