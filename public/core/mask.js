// Binary-mask and grey-field operations. A mask is Uint8Array (0/1) of W*H, a field is Float32Array.

export function otsu(gray) {
  const hist = new Float64Array(256);
  for (let i = 0; i < gray.length; i++) hist[Math.max(0, Math.min(255, gray[i] | 0))]++;
  const total = gray.length;
  let sum = 0; for (let t = 0; t < 256; t++) sum += t * hist[t];
  let sumB = 0, wB = 0, best = 0, thr = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]; if (!wB) continue;
    const wF = total - wB; if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB, mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) { best = between; thr = t; }
  }
  return thr + 0.5;
}

// Approximate gaussian blur by three box passes. sigma in px.
export function blur(src, W, H, sigma) {
  if (!(sigma > 0.3)) return Float32Array.from(src);
  const n = 3;
  const wIdeal = Math.sqrt((12 * sigma * sigma / n) + 1);
  let wl = Math.floor(wIdeal); if (wl % 2 === 0) wl--;
  const wu = wl + 2;
  const m = Math.round((12 * sigma * sigma - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4));
  let a = Float32Array.from(src), b = new Float32Array(src.length);
  for (let k = 0; k < n; k++) {
    const r = ((k < m ? wl : wu) - 1) / 2;
    boxH(a, b, W, H, r); boxV(b, a, W, H, r);
  }
  return a;
}
function boxH(s, d, W, H, r) {
  const iarr = 1 / (r + r + 1);
  for (let y = 0; y < H; y++) {
    const o = y * W; let acc = 0;
    for (let x = -r - 1; x < r; x++) acc += s[o + clamp(x, 0, W - 1)];
    for (let x = 0; x < W; x++) {
      acc += s[o + clamp(x + r, 0, W - 1)] - s[o + clamp(x - r - 1, 0, W - 1)];
      d[o + x] = acc * iarr;
    }
  }
}
// Vertical box pass done row by row (one running sum per column), so memory is read in order.
function boxV(s, d, W, H, r) {
  const iarr = 1 / (r + r + 1), acc = new Float64Array(W);
  for (let y = -r - 1; y < r; y++) { const o = clamp(y, 0, H - 1) * W; for (let x = 0; x < W; x++) acc[x] += s[o + x]; }
  for (let y = 0; y < H; y++) {
    const a = clamp(y + r, 0, H - 1) * W, b = clamp(y - r - 1, 0, H - 1) * W, o = y * W;
    for (let x = 0; x < W; x++) { acc[x] += s[a + x] - s[b + x]; d[o + x] = acc[x] * iarr; }
  }
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export function thresholdMask(gray, t, invert = false) {
  const m = new Uint8Array(gray.length);
  for (let i = 0; i < gray.length; i++) m[i] = (gray[i] < t) !== invert ? 1 : 0;
  return m;
}

export function fieldToMask(f, level = 0.5) {
  const m = new Uint8Array(f.length);
  for (let i = 0; i < f.length; i++) m[i] = f[i] >= level ? 1 : 0;
  return m;
}
export function maskToField(m) { const f = new Float32Array(m.length); for (let i = 0; i < m.length; i++) f[i] = m[i]; return f; }

// Exact squared euclidean distance to the nearest pixel where mask==1 (Meijster / Felzenszwalb).
// Column distances by two row-by-row sweeps (fast in memory), then the lower envelope of parabolas along each row.
export function edt(mask, W, H) {
  const INF = 1e20, N = W * H;
  const dist = new Float64Array(N);
  for (let x = 0; x < W; x++) dist[x] = mask[x] ? 0 : INF;
  for (let y = 1; y < H; y++) {
    const o = y * W, p = o - W;
    for (let x = 0; x < W; x++) dist[o + x] = mask[o + x] ? 0 : dist[p + x] + 1;
  }
  for (let y = H - 2; y >= 0; y--) {
    const o = y * W, n = o + W;
    for (let x = 0; x < W; x++) { const b = dist[n + x] + 1; if (b < dist[o + x]) dist[o + x] = b; }
  }
  for (let i = 0; i < N; i++) { const g = dist[i]; dist[i] = g >= INF ? INF : g * g; }
  const f = new Float64Array(W), v = new Int32Array(W), z = new Float64Array(W + 1), d = new Float64Array(W);
  for (let y = 0; y < H; y++) {
    const o = y * W;
    let any = false;
    for (let x = 0; x < W; x++) { const t = dist[o + x]; f[x] = t; if (t < INF) any = true; }
    if (!any) continue;
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < W; q++) {
      let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < W; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; }
    for (let x = 0; x < W; x++) dist[o + x] = d[x];
  }
  return dist;
}

// Grow by a disc of radius r (a pixel is set when its squared distance to the mask is at most r*r). Same answer
// as thresholding edt(), but only distances up to r are worked out: column distances by two sweeps, then each
// pixel near the mask in its column marks the stretch of its row that the disc reaches.
export function dilate(mask, W, H, r) {
  if (!(r > 0)) return Uint8Array.from(mask);
  // Only the box around the set pixels, widened by the radius, can change: work on that box alone.
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) {
    const o = y * W; let a = -1, b = -1;
    for (let x = 0; x < W; x++) if (mask[o + x]) { if (a < 0) a = x; b = x; }
    if (a < 0) continue;
    if (y < y0) y0 = y; y1 = y; if (a < x0) x0 = a; if (b > x1) x1 = b;
  }
  if (y1 < 0) return new Uint8Array(W * H);
  const R = Math.floor(r) + 1;
  x0 = Math.max(0, x0 - R); y0 = Math.max(0, y0 - R); x1 = Math.min(W - 1, x1 + R); y1 = Math.min(H - 1, y1 + R);
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  if (w * h > 0.6 * W * H) return grow(mask, W, H, r, false);
  const sub = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) sub.set(mask.subarray((y + y0) * W + x0, (y + y0) * W + x0 + w), y * w);
  const g = grow(sub, w, h, r, false), out = new Uint8Array(W * H);
  for (let y = 0; y < h; y++) out.set(g.subarray(y * w, y * w + w), (y + y0) * W + x0);
  return out;
}
// Shrink by a disc of radius r: the same as not(dilate(not(mask))), worked out in one go without the two copies.
export function erode(mask, W, H, r) {
  if (!(r > 0)) return Uint8Array.from(mask);
  return grow(mask, W, H, r, true);
}
// inv false: grow the set pixels. inv true: grow the empty pixels and give back what is left (an erode).
function grow(mask, W, H, r, inv) {
  const r2 = r * r, R = Math.floor(r) + 1, N = W * H;
  const g = R < 65000 ? new Uint16Array(N) : new Int32Array(N);
  if (inv) { for (let x = 0; x < W; x++) g[x] = mask[x] ? R : 0; }
  else { for (let x = 0; x < W; x++) g[x] = mask[x] ? 0 : R; }
  for (let y = 1; y < H; y++) {
    const o = y * W, p = o - W;
    if (inv) for (let x = 0; x < W; x++) { const a = g[p + x] + 1; g[o + x] = mask[o + x] ? (a < R ? a : R) : 0; }
    else for (let x = 0; x < W; x++) { const a = g[p + x] + 1; g[o + x] = mask[o + x] ? 0 : a < R ? a : R; }
  }
  for (let y = H - 2; y >= 0; y--) {
    const o = y * W, n = o + W;
    for (let x = 0; x < W; x++) { const b = g[n + x] + 1; if (b < g[o + x]) g[o + x] = b; }
  }
  const half = new Int32Array(R + 1);
  for (let k = 0; k <= R; k++) {
    const rest = r2 - k * k;
    if (rest < 0) { half[k] = -1; continue; }
    let w = Math.floor(Math.sqrt(rest));
    while ((w + 1) * (w + 1) <= rest) w++;
    while (w > 0 && w * w > rest) w--;
    half[k] = w;
  }
  // A pixel is reached when some pixel of its row, k columns away, has a half-width of at least k:
  // one sweep from the left and one from the right carry the longest reach so far.
  const out = new Uint8Array(N), left = new Int32Array(W);
  if (inv) out.fill(1);
  const hit = inv ? 0 : 1;
  for (let y = 0; y < H; y++) {
    const o = y * W;
    let reach = -1, any = false;
    for (let x = 0; x < W; x++) { const w = half[g[o + x]]; reach = reach - 1 > w ? reach - 1 : w; left[x] = reach; if (w >= 0) any = true; }
    if (!any) continue;
    reach = -1;
    for (let x = W - 1; x >= 0; x--) { const w = half[g[o + x]]; reach = reach - 1 > w ? reach - 1 : w; if (reach >= 0 || left[x] >= 0) out[o + x] = hit; }
  }
  return out;
}
export function open(mask, W, H, r) { return dilate(erode(mask, W, H, r), W, H, r); }
export function close(mask, W, H, r) { return erode(dilate(mask, W, H, r), W, H, r); }

export function not(m) { const o = new Uint8Array(m.length); for (let i = 0; i < m.length; i++) o[i] = m[i] ? 0 : 1; return o; }
export function or(a, b) { const o = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] | b[i]; return o; }
export function and(a, b) { const o = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] & b[i]; return o; }
export function andNot(a, b) { const o = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] & (b[i] ^ 1); return o; }
export function count(m) { let c = 0; for (let i = 0; i < m.length; i++) c += m[i]; return c; }

// Labelling works on runs (stretches of same-valued pixels along a row): runs that touch the run above are joined
// with union-find, then each component gets its final number in the order it is first met reading from the
// top-left, which is the same numbering a flood fill from the top-left gives.
function runLabels(mask, W, H, fg, eight) {
  let cap = 4096, rx0 = new Int32Array(cap), rx1 = new Int32Array(cap), ry = new Int32Array(cap), par = new Int32Array(cap);
  let n = 0, prevA = 0, prevB = 0;
  const find = i => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
  for (let y = 0; y < H; y++) {
    const o = y * W, curA = n;
    let x = 0;
    while (x < W) {
      while (x < W && (mask[o + x] ? 1 : 0) !== fg) x++;
      if (x >= W) break;
      const x0 = x; while (x < W && (mask[o + x] ? 1 : 0) === fg) x++;
      if (n >= cap) { cap *= 2; const g = a => { const q = new Int32Array(cap); q.set(a); return q; }; rx0 = g(rx0); rx1 = g(rx1); ry = g(ry); par = g(par); }
      rx0[n] = x0; rx1[n] = x; ry[n] = y; par[n] = n;
      const lo = eight ? x0 - 1 : x0, hi = eight ? x + 1 : x;
      while (prevA < prevB && rx1[prevA] <= lo) prevA++;
      for (let j = prevA; j < prevB && rx0[j] < hi; j++) {
        const a = find(n), b = find(j); if (a !== b) { if (a < b) par[b] = a; else par[a] = b; }
      }
      n++;
    }
    prevA = curA; prevB = n;
  }
  return { n, rx0, rx1, ry, par, find };
}

// Connected components (8-connected). Returns {labels Int32Array (0 = none), n, areas, touchesBorder, bbox}
export function components(mask, W, H) {
  const R = runLabels(mask, W, H, 1, true), fin = new Int32Array(R.n), labels = new Int32Array(W * H);
  const areas = [0], border = [false], boxes = [null];
  let n = 0;
  for (let i = 0; i < R.n; i++) {
    const r = R.find(i), x0 = R.rx0[i], x1 = R.rx1[i], y = R.ry[i];
    let l = fin[r];
    if (!l) { l = fin[r] = ++n; areas.push(0); border.push(false); boxes.push({ x0, y0: y, x1: x1 - 1, y1: y }); }
    labels.fill(l, y * W + x0, y * W + x1); areas[l] += x1 - x0;
    if (y === 0 || y === H - 1 || x0 === 0 || x1 === W) border[l] = true;
    const b = boxes[l]; if (x0 < b.x0) b.x0 = x0; if (x1 - 1 > b.x1) b.x1 = x1 - 1; if (y > b.y1) b.y1 = y;
  }
  return { labels, n, areas, touchesBorder: border, bbox: boxes };
}

// Background components (4-connected so that diagonal gaps don't leak) — used for holes.
export function backgroundComponents(mask, W, H) {
  const R = runLabels(mask, W, H, 0, false), fin = new Int32Array(R.n), labels = new Int32Array(W * H);
  const areas = [0], border = [false], seeds = [0];
  let n = 0;
  for (let i = 0; i < R.n; i++) {
    const r = R.find(i), x0 = R.rx0[i], x1 = R.rx1[i], y = R.ry[i];
    let l = fin[r];
    if (!l) { l = fin[r] = ++n; areas.push(0); border.push(false); seeds.push(y * W + x0); }
    labels.fill(l, y * W + x0, y * W + x1); areas[l] += x1 - x0;
    if (y === 0 || y === H - 1 || x0 === 0 || x1 === W) border[l] = true;
  }
  return { labels, n, areas, touchesBorder: border, seeds };
}

export function removeSmall(mask, W, H, minArea) {
  if (!(minArea > 0)) return mask;
  const c = components(mask, W, H), out = Uint8Array.from(mask);
  for (let i = 0; i < out.length; i++) if (out[i] && c.areas[c.labels[i]] < minArea) out[i] = 0;
  return out;
}

// Fill enclosed holes smaller than maxArea (Infinity = all holes).
export function fillHoles(mask, W, H, maxArea = Infinity) {
  const c = backgroundComponents(mask, W, H), out = Uint8Array.from(mask);
  for (let i = 0; i < out.length; i++) {
    const l = c.labels[i];
    if (l && !c.touchesBorder[l] && c.areas[l] <= maxArea) out[i] = 1;
  }
  return out;
}

export function drawDisc(mask, W, H, cx, cy, r, val = 1) {
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(W - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(H - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
    if (dx * dx + dy * dy <= r * r) mask[y * W + x] = val;
  }
}
export function drawRect(mask, W, H, x0, y0, x1, y1, val = 1) {
  for (let y = Math.max(0, Math.floor(y0)); y < Math.min(H, Math.ceil(y1)); y++)
    for (let x = Math.max(0, Math.floor(x0)); x < Math.min(W, Math.ceil(x1)); x++) mask[y * W + x] = val;
}

export function maskBBox(mask, W, H) {
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) { const o = y * W; for (let x = 0; x < W; x++) if (mask[o + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
}

// Resize a grey image: box average when shrinking, bilinear when enlarging.
export function resampleGray(src, sw, sh, dw, dh) {
  const out = new Float32Array(dw * dh);
  const sx = sw / dw, sy = sh / dh;
  if (sx <= 1 && sy <= 1) {
    for (let y = 0; y < dh; y++) {
      const fy = Math.max(0, Math.min(sh - 1.001, (y + 0.5) * sy - 0.5)), y0 = Math.floor(fy), ty = fy - y0, y1 = Math.min(sh - 1, y0 + 1);
      for (let x = 0; x < dw; x++) {
        const fx = Math.max(0, Math.min(sw - 1.001, (x + 0.5) * sx - 0.5)), x0 = Math.floor(fx), tx = fx - x0, x1 = Math.min(sw - 1, x0 + 1);
        out[y * dw + x] = (src[y0 * sw + x0] * (1 - tx) + src[y0 * sw + x1] * tx) * (1 - ty) + (src[y1 * sw + x0] * (1 - tx) + src[y1 * sw + x1] * tx) * ty;
      }
    }
    return out;
  }
  for (let y = 0; y < dh; y++) {
    const ya = Math.floor(y * sy), yb = Math.max(ya + 1, Math.min(sh, Math.floor((y + 1) * sy)));
    for (let x = 0; x < dw; x++) {
      const xa = Math.floor(x * sx), xb = Math.max(xa + 1, Math.min(sw, Math.floor((x + 1) * sx)));
      let s = 0, n = 0;
      for (let yy = ya; yy < yb; yy++) for (let xx = xa; xx < xb; xx++) { s += src[yy * sw + xx]; n++; }
      out[y * dw + x] = s / n;
    }
  }
  return out;
}

export function crop(arr, W, H, b) {
  const w = b.x1 - b.x0, h = b.y1 - b.y0;
  const out = new arr.constructor(w * h);
  for (let y = 0; y < h; y++) out.set(arr.subarray((y + b.y0) * W + b.x0, (y + b.y0) * W + b.x0 + w), y * w);
  return { data: out, w, h };
}
