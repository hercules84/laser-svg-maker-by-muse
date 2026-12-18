// Path parsing, flattening and polygon rasterising. Pure JS, works in the browser and in Node.
// Units are whatever the caller uses (mm for design space, px for masks). y points down.

// Parse an SVG path made of absolute or relative M L H V Q C Z commands into absolute commands.
export function parsePath(d) {
  const tokens = d.match(/[MLHVQCZmlhvqcz]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) || [];
  const out = [];
  let i = 0, cmd = null, x = 0, y = 0, sx = 0, sy = 0;
  const num = () => parseFloat(tokens[i++]);
  while (i < tokens.length) {
    const t = tokens[i];
    if (/[A-Za-z]/.test(t)) { cmd = t; i++; if (cmd === 'Z' || cmd === 'z') { out.push(['Z']); x = sx; y = sy; } continue; }
    if (!cmd) { i++; continue; }
    const rel = cmd === cmd.toLowerCase();
    switch (cmd.toUpperCase()) {
      case 'M': { let nx = num(), ny = num(); if (rel) { nx += x; ny += y; } out.push(['M', nx, ny]); x = sx = nx; y = sy = ny; cmd = rel ? 'l' : 'L'; break; }
      case 'L': { let nx = num(), ny = num(); if (rel) { nx += x; ny += y; } out.push(['L', nx, ny]); x = nx; y = ny; break; }
      case 'H': { let nx = num(); if (rel) nx += x; out.push(['L', nx, y]); x = nx; break; }
      case 'V': { let ny = num(); if (rel) ny += y; out.push(['L', x, ny]); y = ny; break; }
      case 'Q': { let a = num(), b = num(), nx = num(), ny = num(); if (rel) { a += x; b += y; nx += x; ny += y; } out.push(['Q', a, b, nx, ny]); x = nx; y = ny; break; }
      case 'C': { let a = num(), b = num(), c = num(), e = num(), nx = num(), ny = num(); if (rel) { a += x; b += y; c += x; e += y; nx += x; ny += y; } out.push(['C', a, b, c, e, nx, ny]); x = nx; y = ny; break; }
      default: i++;
    }
  }
  return out;
}

// Apply x' = a*x + c*y + e, y' = b*x + d*y + f to parsed commands.
export function transformCmds(cmds, [a, b, c, d, e, f]) {
  const T = (x, y) => [a * x + c * y + e, b * x + d * y + f];
  return cmds.map(cm => {
    if (cm[0] === 'Z') return cm;
    const r = [cm[0]];
    for (let k = 1; k < cm.length; k += 2) r.push(...T(cm[k], cm[k + 1]));
    return r;
  });
}

export function cmdsToD(cmds, dp = 3) {
  const f = v => +v.toFixed(dp);
  return cmds.map(c => c[0] + (c.length > 1 ? c.slice(1).map(f).join(' ') : '')).join('');
}

// Flatten commands into closed rings [[x,y],...]. tol = max chord error.
export function flatten(cmds, tol = 0.05) {
  const rings = [];
  let cur = null, x = 0, y = 0;
  const push = () => { if (cur && cur.length > 2) rings.push(cur); };
  for (const c of cmds) {
    if (c[0] === 'M') { push(); cur = [[c[1], c[2]]]; x = c[1]; y = c[2]; }
    else if (c[0] === 'L') { (cur ||= [[x, y]]).push([c[1], c[2]]); x = c[1]; y = c[2]; }
    else if (c[0] === 'Q') {
      const [, qx, qy, ex, ey] = c; cur ||= [[x, y]];
      const len = Math.hypot(qx - x, qy - y) + Math.hypot(ex - qx, ey - qy);
      const n = Math.max(2, Math.min(64, Math.ceil(Math.sqrt(len / tol) * 0.7)));
      for (let k = 1; k <= n; k++) { const t = k / n, u = 1 - t; cur.push([u * u * x + 2 * u * t * qx + t * t * ex, u * u * y + 2 * u * t * qy + t * t * ey]); }
      x = ex; y = ey;
    } else if (c[0] === 'C') {
      const [, ax, ay, bx, by, ex, ey] = c; cur ||= [[x, y]];
      const len = Math.hypot(ax - x, ay - y) + Math.hypot(bx - ax, by - ay) + Math.hypot(ex - bx, ey - by);
      const n = Math.max(2, Math.min(96, Math.ceil(Math.sqrt(len / tol) * 0.8)));
      for (let k = 1; k <= n; k++) {
        const t = k / n, u = 1 - t;
        cur.push([u * u * u * x + 3 * u * u * t * ax + 3 * u * t * t * bx + t * t * t * ex, u * u * u * y + 3 * u * u * t * ay + 3 * u * t * t * by + t * t * t * ey]);
      }
      x = ex; y = ey;
    } else if (c[0] === 'Z') { push(); if (cur) { x = cur[0][0]; y = cur[0][1]; } cur = null; }
  }
  push();
  return rings;
}

export function ringsBBox(rings) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of rings) for (const [x, y] of r) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}

export function ringArea(r) {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]);
  return a / 2;
}

// Non-zero winding scanline fill with ss x ss supersampling, merged into target with max (union).
// Rings are in pixel units: pixel (i,j) covers [i,i+1) x [j,j+1). Returns target (coverage 0..1).
export function rasterize(rings, W, H, ss = 2, target = null) {
  const cov = target || new Float32Array(W * H);
  const edges = [];
  let ymin = Infinity, ymax = -Infinity;
  for (const r of rings) for (let i = 0; i < r.length; i++) {
    const p = r[i], q = r[(i + 1) % r.length];
    if (p[1] === q[1]) continue;
    const dir = q[1] > p[1] ? 1 : -1;
    const [a, b] = dir > 0 ? [p, q] : [q, p];
    edges.push({ y0: a[1], y1: b[1], x0: a[0], k: (b[0] - a[0]) / (b[1] - a[1]), dir });
    if (a[1] < ymin) ymin = a[1]; if (b[1] > ymax) ymax = b[1];
  }
  if (!edges.length) return cov;
  edges.sort((e, f) => e.y0 - f.y0);
  const inc = 1 / (ss * ss);
  // Each pixel only ever gets "+ inc" added, so its value depends only on how many sub-samples hit it.
  // Count the hits per pixel (a whole stretch of pixels at a time) and look up the same float32 value.
  const T = new Float32Array(4 * ss * ss + 1); for (let n = 1; n < T.length; n++) T[n] = T[n - 1] + inc;
  const cnt = new Int32Array(W + 1);
  const xs = [];
  const active = [];
  let start = 0;
  const r0 = Math.max(0, Math.floor(ymin)), r1 = Math.min(H - 1, Math.ceil(ymax));
  for (let row = r0; row <= r1; row++) {
    let any = false, lo = W, hi = -1;
    for (let s = 0; s < ss; s++) {
      const sy = row + (s + 0.5) / ss;
      while (start < edges.length && edges[start].y0 <= sy) active.push(edges[start++]);
      xs.length = 0;
      for (let k = active.length - 1; k >= 0; k--) {
        const e = active[k];
        if (e.y1 <= sy) { active.splice(k, 1); continue; }
        xs.push([e.x0 + (sy - e.y0) * e.k, e.dir]);
      }
      if (xs.length < 2) continue;
      xs.sort((a, b) => a[0] - b[0]);
      let wind = 0;
      for (let k = 0; k < xs.length - 1; k++) {
        wind += xs[k][1];
        if (wind === 0) continue;
        let c0 = Math.ceil(xs[k][0] * ss - 0.5), c1 = Math.ceil(xs[k + 1][0] * ss - 0.5) - 1;
        if (c0 < 0) c0 = 0; if (c1 > W * ss - 1) c1 = W * ss - 1;
        if (c1 < c0) { any = true; continue; }
        const p0 = (c0 / ss) | 0, p1 = (c1 / ss) | 0;
        if (p0 === p1) cnt[p0] += c1 - c0 + 1;
        else {
          cnt[p0] += (p0 + 1) * ss - c0; cnt[p1] += c1 - p1 * ss + 1;
          for (let p = p0 + 1; p < p1; p++) cnt[p] += ss;
        }
        if (p0 < lo) lo = p0; if (p1 > hi) hi = p1;
        any = true;
      }
    }
    if (!any || hi < lo) continue;
    const o = row * W;
    for (let x = lo; x <= hi; x++) { const v = T[cnt[x]]; cnt[x] = 0; if (v > cov[o + x]) cov[o + x] = v; }
  }
  return cov;
}

// Path strings (in mm) -> coverage field at pxPerMM; mm point (ox, oy) lands on pixel 0.
// Each path string is filled non-zero on its own, then all are united.
export function rasterizePaths(ds, W, H, pxPerMM, ox = 0, oy = 0, ss = 3, target = null) {
  const cov = target || new Float32Array(W * H);
  for (const d of ds) {
    const cmds = transformCmds(parsePath(d), [pxPerMM, 0, 0, pxPerMM, -ox * pxPerMM, -oy * pxPerMM]);
    rasterize(flatten(cmds, 0.15), W, H, ss, cov);
  }
  return cov;
}

// Translate / scale path strings: x' = k*x + dx, y' = k*y + dy.
export function moveD(ds, dx, dy, k = 1) {
  return ds.map(d => cmdsToD(transformCmds(parsePath(d), [k, 0, 0, k, dx, dy])));
}

export function circleD(cx, cy, r) {
  const k = 0.5523 * r, f = v => +v.toFixed(3);
  return `M${f(cx + r)} ${f(cy)}C${f(cx + r)} ${f(cy + k)} ${f(cx + k)} ${f(cy + r)} ${f(cx)} ${f(cy + r)}C${f(cx - k)} ${f(cy + r)} ${f(cx - r)} ${f(cy + k)} ${f(cx - r)} ${f(cy)}C${f(cx - r)} ${f(cy - k)} ${f(cx - k)} ${f(cy - r)} ${f(cx)} ${f(cy - r)}C${f(cx + k)} ${f(cy - r)} ${f(cx + r)} ${f(cy - k)} ${f(cx + r)} ${f(cy)}Z`;
}
export function ellipseD(cx, cy, rx, ry) {
  const kx = 0.5523 * rx, ky = 0.5523 * ry, f = v => +v.toFixed(3);
  return `M${f(cx + rx)} ${f(cy)}C${f(cx + rx)} ${f(cy + ky)} ${f(cx + kx)} ${f(cy + ry)} ${f(cx)} ${f(cy + ry)}C${f(cx - kx)} ${f(cy + ry)} ${f(cx - rx)} ${f(cy + ky)} ${f(cx - rx)} ${f(cy)}C${f(cx - rx)} ${f(cy - ky)} ${f(cx - kx)} ${f(cy - ry)} ${f(cx)} ${f(cy - ry)}C${f(cx + kx)} ${f(cy - ry)} ${f(cx + rx)} ${f(cy - ky)} ${f(cx + rx)} ${f(cy)}Z`;
}
export function roundRectD(x0, y0, x1, y1, r) {
  r = Math.max(0, Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2));
  const f = v => +v.toFixed(3);
  if (r <= 0) return `M${f(x0)} ${f(y0)}L${f(x1)} ${f(y0)}L${f(x1)} ${f(y1)}L${f(x0)} ${f(y1)}Z`;
  const k = r * (1 - 0.5523);
  return `M${f(x0 + r)} ${f(y0)}L${f(x1 - r)} ${f(y0)}C${f(x1 - k)} ${f(y0)} ${f(x1)} ${f(y0 + k)} ${f(x1)} ${f(y0 + r)}` +
    `L${f(x1)} ${f(y1 - r)}C${f(x1)} ${f(y1 - k)} ${f(x1 - k)} ${f(y1)} ${f(x1 - r)} ${f(y1)}` +
    `L${f(x0 + r)} ${f(y1)}C${f(x0 + k)} ${f(y1)} ${f(x0)} ${f(y1 - k)} ${f(x0)} ${f(y1 - r)}` +
    `L${f(x0)} ${f(y0 + r)}C${f(x0)} ${f(y0 + k)} ${f(x0 + k)} ${f(y0)} ${f(x0 + r)} ${f(y0)}Z`;
}
