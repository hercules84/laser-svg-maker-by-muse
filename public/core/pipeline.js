// Turns an image (grey raster) or vector artwork (text, shapes) into laser-ready SVG.
// Conventions: units mm, red 0.1 mm stroke = cut, black fill = engrave, blue 0.1 mm stroke = score.
import * as M from './mask.js';
import { traceField, ringsToPath, ringsLengthMM } from './trace.js';
import { toneArt, puzzleLines, VECTOR_STYLES } from './tones.js';
import { rasterizePaths, moveD, circleD, ellipseD, roundRectD, parsePath, flatten } from './geom.js';

function vecLen(ds) { let L = 0; for (const d of ds) for (const r of flatten(parsePath(d), 0.05)) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; L += Math.hypot(q[0] - p[0], q[1] - p[1]); } return L; }

export const DEFAULTS = {
  mode: 'engrave', threshold: 'auto', invert: false, blurMM: 0, minSpeckMM2: 0.5, fillHolesMM2: 0,
  smoothMM: 0.2, tolMM: 0.03, curves: true,
  quality: 'normal', detail: 6, // quality 'hd': finer tracing grid and corner-keeping curves; detail 1 (smoothest) .. 10 (tightest)
  traceStyle: 'fill', adaptMM: 6, edgeMM: 0.3,
  borderD: null, borderHole: null,
  border: 'outline', gapMM: 4, offsetMM: 3, cornerMM: 6,
  weldMM: 0, silhouette: false,
  hole: { on: false, dMM: 4, rimMM: 3 },
  minBridgeMM: 2, bridges: true, bridgeMM: 2,
  layers: 4, frameMM: 6, relPins: false,
  photo: { dither: 'fs', brightness: 0, contrast: 1, gamma: 1, invert: false, cellMM: 1.4 },
  puzzle: { on: false, rows: 4, cols: 5 },
  bed: { w: 300, h: 300 },
};

export function withDefaults(opts) {
  return { ...DEFAULTS, ...opts, hole: { ...DEFAULTS.hole, ...(opts.hole || {}) }, photo: { ...DEFAULTS.photo, ...(opts.photo || {}) }, puzzle: { ...DEFAULTS.puzzle, ...(opts.puzzle || {}) }, bed: { ...DEFAULTS.bed, ...(opts.bed || {}) } };
}

export function marginMM(o) {
  o = withDefaults(o);
  const hs = o.hole?.on ? o.hole.dMM + 2 * o.hole.rimMM : 0;
  return Math.max(o.gapMM || 0, o.offsetMM || 0, o.weldMM || 0) + hs + 6 + (o.border === 'circle' || o.border === 'oval' ? 0.5 * 1 : 0);
}

// Frame = design area plus margin; pixels per mm chosen to keep the work under ~4.5 megapixels.
export function chooseRes(Dw, Dh, o, budget = 2.6e6) {
  o = withDefaults(o);
  const m = marginMM(o);
  let ex = 0; // circles and ovals need more room around a wide design
  if (o.border === 'circle') ex = Math.max(Dw, Dh) * 0.5;
  if (o.border === 'oval') ex = Math.max(Dw, Dh) * 0.25;
  const FW = Dw + 2 * (m + ex), FH = Dh + 2 * (m + ex);
  if (o.quality === 'hd') return Math.max(6, Math.min(40, Math.sqrt(budget * 4 / (FW * FH))));
  return Math.max(3, Math.min(20, Math.sqrt(budget / (FW * FH))));
}

function frameOf(Dw, Dh, o) {
  const m = marginMM(o);
  let ex = 0;
  if (o.border === 'circle') ex = Math.max(Dw, Dh) * 0.5;
  if (o.border === 'oval') ex = Math.max(Dw, Dh) * 0.25;
  return { m: m + ex, FWmm: Dw + 2 * (m + ex), FHmm: Dh + 2 * (m + ex) };
}

const fmt = n => Math.round(n * 10) / 10;

export function build(input, opts) {
  const o = withDefaults(opts);
  if (o.mode === 'photo') return buildPhoto(input, o);
  const Dw = input.w, Dh = input.h;
  const r = input.kind === 'raster' ? input.pxPerMM : (opts.pxPerMM || chooseRes(Dw, Dh, o));
  const { m, FWmm, FHmm } = frameOf(Dw, Dh, o);
  const W = Math.ceil(FWmm * r), H = Math.ceil(FHmm * r);
  const off = Math.round(m * r); // design origin in px
  const warnings = [];
  const mm2px = a => a * r * r;

  // ---- design mask ----
  let design, designField = null;
  if (input.kind === 'raster') {
    const g = new Float32Array(W * H).fill(255);
    for (let y = 0; y < input.hpx; y++) for (let x = 0; x < input.wpx; x++) {
      const X = x + off, Y = y + off; if (X < W && Y < H) g[Y * W + X] = input.gray[y * input.wpx + x];
    }
    let gb = M.blur(g, W, H, o.blurMM * r);
    if (o.traceStyle === 'adaptive') gb = adaptive(gb, W, H, o.adaptMM * r);
    else if (o.traceStyle === 'edges') gb = edges(gb, W, H, Math.max(0.5, o.edgeMM * r));
    let t = o.threshold;
    if (t === 'auto' || t == null) t = o.traceStyle === 'fill' ? M.otsu(input.gray) : 128;
    design = M.thresholdMask(gb, t, o.invert);
    // anything outside the design area is never artwork
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x < off || y < off || x >= off + input.wpx || y >= off + input.hpx) design[y * W + x] = 0;
    design = M.removeSmall(design, W, H, mm2px(o.minSpeckMM2));
    if (o.fillHolesMM2 > 0) design = M.fillHoles(design, W, H, mm2px(o.fillHolesMM2));
    var usedThreshold = t;
  } else {
    designField = rasterizePaths(input.ds, W, H, r, -m, -m, 3);
    design = M.fieldToMask(designField, 0.5);
  }
  if (!M.count(design)) return { empty: true, warnings: ['Nothing to cut or engrave yet. Try another threshold, or turn on Invert.'], sheets: [] };

  const smooth = Math.max(0, o.smoothMM) * r;
  // trace a mask (blurred by the smoothing amount) inside its own bounding box only, for speed
  const traceCropped = (src, isField, sm) => {
    const b = isField ? M.maskBBox(M.fieldToMask(src, 0.02), W, H) : M.maskBBox(src, W, H);
    if (!b) return [];
    const p = Math.ceil(3 * sm) + 3;
    const bx = { x0: Math.max(0, b.x0 - p), y0: Math.max(0, b.y0 - p), x1: Math.min(W, b.x1 + p), y1: Math.min(H, b.y1 + p) };
    const c = M.crop(src, W, H, bx);
    const f = isField ? (sm > 0.3 ? M.blur(c.data, c.w, c.h, sm) : c.data) : M.blur(M.maskToField(c.data), c.w, c.h, sm);
    return traceField(f, c.w, c.h, 0.5).map(ring => ring.map(([x, y]) => [x + bx.x0, y + bx.y0]));
  };
  const traceMask = (mask, sm = smooth) => traceCropped(mask, false, sm);
  const hd = o.quality === 'hd', det = Math.max(1, Math.min(10, +o.detail || 6));
  const opt = { tol: o.tolMM, minArea: 0.05, curves: o.curves, hd, fitMM: 0.04 - det * 0.0025, cornerDeg: 60 - det * 1.5 };

  // ---- the wood piece (cut outline) ----
  const vectorCuts = [];      // exact vector cut paths in frame mm
  let piece = null;           // mask of the wood that remains
  const bb = M.maskBBox(design, W, H);
  const dx0 = bb.x0 / r, dy0 = bb.y0 / r, dx1 = bb.x1 / r, dy1 = bb.y1 / r; // tight design bbox in frame mm
  const hole = o.hole.on ? { d: o.hole.dMM, rim: o.hole.rimMM } : (o.border === 'custom' && o.borderHole ? { d: o.borderHole.d, rim: 0 } : null);

  const shapeBorder = (kind) => {
    const g = o.gapMM; let d, holeC = null;
    const hs = hole ? hole.d + 2 * hole.rim : 0;
    const cx = (dx0 + dx1) / 2, cy = (dy0 + dy1) / 2, w = dx1 - dx0, h = dy1 - dy0;
    if (kind === 'custom' && o.borderD) {
      d = moveD(o.borderD, m, m).join('');
      if (o.borderHole) holeC = [o.borderHole.cx + m, o.borderHole.cy + m];
    } else if (kind === 'rect' || kind === 'rounded') {
      const x0 = dx0 - g, x1 = dx1 + g, y0 = dy0 - g - hs, y1 = dy1 + g;
      d = roundRectD(x0, y0, x1, y1, kind === 'rounded' ? o.cornerMM : 0);
      if (hole) holeC = [cx, y0 + hole.rim + hole.d / 2];
    } else if (kind === 'circle') {
      let R = Math.hypot(w, h) / 2 + g * 0.6;
      if (hole) R = Math.max(R, h / 2 + g * 0.5 + hs);
      d = circleD(cx, cy, R);
      if (hole) holeC = [cx, cy - R + hole.rim + hole.d / 2];
    } else { // oval
      let rx = w / 2 * Math.SQRT2 + g, ry = h / 2 * Math.SQRT2 + g;
      let ccy = cy;
      if (hole) { ry += hs / 2; ccy -= hs / 2; }
      d = ellipseD(cx, ccy, rx, ry);
      if (hole) holeC = [cx, ccy - ry + hole.rim + hole.d / 2];
    }
    const mk = M.fieldToMask(rasterizePaths([d], W, H, r, 0, 0, 2), 0.5);
    vectorCuts.push(d);
    if (holeC) { vectorCuts.push(circleD(holeC[0], holeC[1], hole.d / 2)); M.drawDisc(mk, W, H, holeC[0] * r, holeC[1] * r, hole.d / 2 * r, 0); }
    return mk;
  };

  // add a hanging tab with a hole above the top of a free-form piece
  const addTab = (pc) => {
    if (!hole) return pc;
    const pb = M.maskBBox(pc, W, H);
    const rh = hole.d / 2 * r, rt = (hole.d / 2 + hole.rim) * r;
    // the highest point of the piece in its middle 50%, nearest the centre on ties
    const mid = (pb.x0 + pb.x1) / 2, half = Math.max(2, (pb.x1 - pb.x0) * 0.25);
    let best = null;
    for (let x = Math.round(mid - half); x <= Math.round(mid + half); x++) {
      let y = pb.y0; while (y < pb.y1 && !pc[y * W + x]) y++;
      if (y >= pb.y1) continue;
      if (!best || y < best.y - 0.5 || (Math.abs(y - best.y) <= 0.5 && Math.abs(x - mid) < Math.abs(best.x - mid))) best = { x, y };
    }
    const cxp = best.x, top = best.y;
    const hy = top - rh - hole.rim * r * 0.35;
    const out = Uint8Array.from(pc);
    M.drawDisc(out, W, H, cxp, hy, rt, 1);
    M.drawRect(out, W, H, cxp - rt * 0.7, hy, cxp + rt * 0.7, top + hole.rim * r, 1);
    const sm = M.close(out, W, H, hole.rim * r * 0.8);
    M.drawDisc(sm, W, H, cxp, hy, rh, 0);
    return sm;
  };

  const outlinePiece = (src, offset) => {
    let pc = M.fillHoles(M.dilate(src, W, H, offset * r), W, H);
    pc = M.open(pc, W, H, Math.min(offset, 1.5) * r * 0.5);
    return addTab(pc);
  };

  const sheets = [];
  const result = { warnings, sheets, stats: {}, threshold: usedThreshold };

  if (o.mode === 'engrave' || o.mode === 'score') {
    if (o.border === 'outline') piece = outlinePiece(design, o.offsetMM);
    else if (o.border === 'custom' && !o.borderD) piece = null;
    else if (o.border !== 'none') piece = shapeBorder(o.border);
    else warnings.push('No border: the file has engraving only, nothing is cut out.');
    if (piece) { const ov = M.and(design, M.not(piece)); if (M.count(ov) > mm2px(0.5)) warnings.push('Part of the design sits outside the border. Make the gap or offset bigger.'); }
    const engRings = designField && o.smoothMM <= 0.05 ? traceCropped(designField, true, 0) : traceMask(design);
    const cutRings = piece && o.border === 'outline' ? traceMask(piece) : [];
    sheets.push(assemble({ name: 'design', engRings: o.mode === 'engrave' ? engRings : [], scoreRings: o.mode === 'score' ? engRings : [], cutRings, vectorCuts, piece }));
  } else if (o.mode === 'cutout') {
    let pc = design;
    if (o.weldMM > 0) pc = M.close(M.dilate(design, W, H, o.weldMM * r), W, H, o.weldMM * r * 0.6);
    if (o.silhouette) pc = M.fillHoles(pc, W, H);
    pc = M.removeSmall(pc, W, H, mm2px(1));
    piece = addTab(pc);
    const comps = M.components(piece, W, H);
    if (comps.n > 1) warnings.push(`${comps.n} separate pieces will be cut. Raise "Join letters/parts" to connect them into one piece.`);
    sheets.push(assemble({ name: 'cutout', cutRings: traceMask(piece), vectorCuts, piece }));
  } else if (o.mode === 'stencil') {
    let plate = o.border === 'outline' ? outlinePiece(design, Math.max(o.offsetMM, 4)) : shapeBorder(o.border === 'none' ? 'rect' : o.border);
    let cutDesign = Uint8Array.from(design);
    let bridged = 0;
    for (let round = 0; round < 4; round++) {
      const bg = M.backgroundComponents(cutDesign, W, H);
      const islands = [];
      for (let l = 1; l <= bg.n; l++) if (!bg.touchesBorder[l] && bg.areas[l] > mm2px(0.8)) islands.push(l);
      if (!islands.length) break;
      if (!o.bridges) { warnings.push(`${islands.length} loose middle pieces (like the inside of an O) will fall out. Turn on "Add bridges".`); break; }
      const half = Math.max(1, o.bridgeMM * r / 2);
      const comp = M.components(cutDesign, W, H);
      // centroid row per island
      const sumY = new Float64Array(bg.n + 1), minX = new Int32Array(bg.n + 1).fill(W), maxX = new Int32Array(bg.n + 1);
      for (let i = 0; i < W * H; i++) { const l = bg.labels[i]; if (l) { const x = i % W; sumY[l] += (i - x) / W; if (x < minX[l]) minX[l] = x; if (x > maxX[l]) maxX[l] = x; } }
      for (const l of islands) {
        const yc = Math.round(sumY[l] / bg.areas[l]);
        // the design part around this island
        let lab = 0;
        for (let x = minX[l]; x >= 0 && !lab; x--) lab = comp.labels[yc * W + x];
        if (!lab) continue;
        const bx = comp.bbox[lab];
        for (let y = Math.max(0, Math.round(yc - half)); y <= Math.min(H - 1, Math.round(yc + half)); y++)
          for (let x = bx.x0; x <= bx.x1; x++) if (comp.labels[y * W + x] === lab) cutDesign[y * W + x] = 0;
        bridged++;
      }
    }
    if (bridged) warnings.push(`Added ${bridged} bridge${bridged > 1 ? 's' : ''} so the middles of letters and shapes stay in place.`);
    piece = M.andNot(plate, cutDesign);
    sheets.push(assemble({ name: 'stencil', cutRings: traceMask(cutDesign), vectorCuts, piece, extraCutRings: o.border === 'outline' ? traceMask(plate) : [] }));
  } else if (o.mode === 'layered') {
    const N = Math.max(2, Math.min(8, o.layers | 0));
    let backing = o.border === 'outline' ? outlinePiece(design, o.offsetMM) : shapeBorder(o.border === 'none' ? 'rounded' : o.border);
    const frameRing = M.andNot(backing, M.erode(backing, W, H, o.frameMM * r));
    // depth per pixel: from grey levels for images, 2 levels for vector art
    let depth;
    if (input.kind === 'raster') {
      const g = new Float32Array(W * H).fill(255);
      for (let y = 0; y < input.hpx; y++) for (let x = 0; x < input.wpx; x++) g[(y + off) * W + x + off] = input.gray[y * input.wpx + x];
      const gb = M.blur(g, W, H, Math.max(o.blurMM, 0.6) * r);
      depth = new Uint8Array(W * H);
      for (let i = 0; i < W * H; i++) { let v = gb[i] / 255; if (o.invert) v = 1 - v; depth[i] = Math.min(N - 1, Math.floor((1 - v) * N)); }
    } else {
      depth = new Uint8Array(W * H);
      for (let i = 0; i < W * H; i++) depth[i] = design[i] ? 0 : N - 1;
    }
    // two pin holes (3.2 mm) in the frame, the same place on every layer, so a dowel lines the layers up
    const pinPx = [];
    if (o.relPins && input.kind === 'raster') {
      const fb = M.maskBBox(frameRing, W, H), pr = 1.6 * r;
      if (fb && o.frameMM >= 5.4) {
        const yc = Math.round((fb.y0 + fb.y1) / 2);
        for (const side of [0, 1]) {
          // walk in from the side until the middle of the frame band
          let a = -1, b = -1;
          if (side === 0) { for (let x = fb.x0; x <= fb.x1; x++) { if (frameRing[yc * W + x]) { if (a < 0) a = x; b = x; } else if (a >= 0) break; } }
          else { for (let x = fb.x1; x >= fb.x0; x--) { if (frameRing[yc * W + x]) { if (a < 0) a = x; b = x; } else if (a >= 0) break; } }
          if (a >= 0 && Math.abs(b - a) >= 2 * pr + 2 * r) pinPx.push([(a + b) / 2, yc]);
        }
      }
      if (pinPx.length === 2) warnings.push('Two 3.2 mm pin holes go through the frame of every layer: push 3 mm dowels or cocktail sticks through them while you glue, so the layers line up.');
      else warnings.push('The frame is too thin for pin holes: make it 6 mm or wider.');
    }
    const punch = mat => {
      for (const [px, py] of pinPx) { const R = 1.6 * r; for (let y = Math.floor(py - R); y <= Math.ceil(py + R); y++) for (let x = Math.floor(px - R); x <= Math.ceil(px + R); x++) if (x >= 0 && y >= 0 && x < W && y < H && (x - px) ** 2 + (y - py) ** 2 <= R * R) mat[y * W + x] = 0; }
      return mat;
    };
    if (input.kind === 'raster') {
      for (let k = 0; k < N; k++) {
        let mat = new Uint8Array(W * H);
        for (let i = 0; i < W * H; i++) mat[i] = backing[i] && depth[i] <= k ? 1 : 0;
        mat = M.or(mat, frameRing);
        mat = M.removeSmall(mat, W, H, mm2px(Math.max(1, o.minSpeckMM2 * 2)));
        mat = M.fillHoles(mat, W, H, mm2px(1));
        mat = punch(mat);
        const comps = M.components(mat, W, H);
        if (comps.n > 1 && k < N - 1) warnings.push(`Layer ${k + 1}: ${comps.n - 1} loose piece${comps.n > 2 ? 's' : ''} to glue in place by hand.`);
        sheets.push(assemble({ name: `layer-${k + 1}${k === 0 ? '-top' : k === N - 1 ? '-bottom' : ''}`, cutRings: traceMask(mat), vectorCuts: [], piece: mat, layer: k, of: N }));
      }
    } else {
      // text or shapes: raised letters glued onto a backing plate
      let raised = o.weldMM > 0 ? M.close(M.dilate(design, W, H, o.weldMM * r), W, H, o.weldMM * r * 0.6) : design;
      raised = M.and(raised, backing);
      const comps = M.components(raised, W, H);
      sheets.push(assemble({ name: 'layer-1-raised', cutRings: traceMask(raised), piece: raised, layer: 0, of: 2 }));
      sheets.push(assemble({ name: 'layer-2-backing', cutRings: o.border === 'outline' ? traceMask(backing) : [], vectorCuts, piece: backing, layer: 1, of: 2 }));
      if (comps.n > 1) warnings.push(`The raised layer has ${comps.n} separate pieces to glue on. "Join letters/parts" connects them.`);
    }
  }

  // ---- common: lay out each sheet, measure, warn ----
  function assemble({ name, engRings = [], scoreRings = [], cutRings = [], extraCutRings = [], vectorCuts: vc = [], piece: pc, layer, of }) {
    return { name, engRings, scoreRings, cutRings: cutRings.concat(extraCutRings), vectorCuts: vc.slice(), piece: pc, layer, of };
  }

  // shared bounds so layers line up
  let gb = null;
  for (const s of sheets) {
    const b = s.piece ? M.maskBBox(s.piece, W, H) : M.maskBBox(design, W, H);
    if (!b) continue;
    gb = gb ? { x0: Math.min(gb.x0, b.x0), y0: Math.min(gb.y0, b.y0), x1: Math.max(gb.x1, b.x1), y1: Math.max(gb.y1, b.y1) } : b;
  }
  const pad = 1;
  const ox = -gb.x0 / r + pad, oy = -gb.y0 / r + pad;
  const Wmm = (gb.x1 - gb.x0) / r + 2 * pad, Hmm = (gb.y1 - gb.y0) / r + 2 * pad;
  result.stats = { widthMM: fmt(Wmm - 2 * pad), heightMM: fmt(Hmm - 2 * pad), pxPerMM: fmt(r) };
  if (Wmm - 2 * pad > o.bed.w + 0.01 || Hmm - 2 * pad > o.bed.h + 0.01) warnings.push(`The piece is ${fmt(Wmm - 2)} x ${fmt(Hmm - 2)} mm, bigger than your ${o.bed.w} x ${o.bed.h} mm bed. Make it smaller, or tick "Split the design into pieces that fit" under "Copies on the bed, big designs and job time".`);

  let cutLen = 0, thinTotal = 0;
  for (const s of sheets) {
    const eng = ringsToPath(s.engRings, r, ox, oy, opt);
    const score = ringsToPath(s.scoreRings, r, ox, oy, opt);
    const cut = ringsToPath(s.cutRings, r, ox, oy, { ...opt, minArea: 0.3 }) + moveD(s.vectorCuts, ox, oy).join('');
    cutLen += ringsLengthMM(s.cutRings, r) + vecLen(s.vectorCuts);
    let thin = '';
    if (s.piece && o.minBridgeMM > 0) {
      const rr = o.minBridgeMM * r / 2;
      let t = M.andNot(s.piece, M.open(s.piece, W, H, rr));
      t = M.removeSmall(t, W, H, mm2px(o.minBridgeMM * o.minBridgeMM * 0.6));
      const n = M.count(t);
      if (n) { thinTotal += n; thin = ringsToPath(traceCropped(t, false, 0), r, ox, oy, { tol: 0.1 }); }
    }
    const pieceD = s.piece ? cut : '';
    s.svg = svgDoc(Wmm, Hmm, { eng, score, cut });
    s.preview = { Wmm, Hmm, eng, score, cut, thin, piece: pieceD };
    delete s.engRings; delete s.scoreRings; delete s.cutRings; delete s.vectorCuts; delete s.piece;
  }
  if (thinTotal) warnings.push(`Orange areas are thinner than ${o.minBridgeMM} mm and may break. Make the design bigger, raise smoothing, or use "Join letters/parts".`);
  result.stats.cutLengthMM = Math.round(cutLen);
  if (o.mode === 'layered' && sheets.length) {
    // combined file with all layers side by side
    const gap = 5;
    const parts = sheets.map((s, i) => `<g transform="translate(${fmt(i * (Wmm + gap))} 0)">${inner(s.preview)}</g>`);
    const totalW = sheets.length * Wmm + (sheets.length - 1) * gap;
    result.combined = wrap(totalW, Hmm, parts.join(''));
  }
  return result;
}

function inner({ eng, score, cut }, rule = 'evenodd') {
  let s = '';
  if (eng) s += `<g id="engrave" fill="#000000" stroke="none" fill-rule="${rule}"><path d="${eng}"/></g>`;
  if (score) s += `<g id="score" fill="none" stroke="#0000ff" stroke-width="0.1"><path d="${score}"/></g>`;
  if (cut) s += `<g id="cut" fill="none" stroke="#ff0000" stroke-width="0.1"><path d="${cut}"/></g>`;
  return s;
}
function wrap(W, H, body, extra = '') {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${fmt(W)}mm" height="${fmt(H)}mm" viewBox="0 0 ${fmt(W)} ${fmt(H)}">\n<title>Laser SVG Maker design</title>\n<desc>Made with Laser SVG Maker. Copyright (c) Doctor Saleem Andraws.</desc>\n<!-- Laser file: units mm. Red 0.1 mm stroke = cut, black fill = engrave, blue stroke = score. Made with Laser SVG Maker, (c) Doctor Saleem Andraws. -->\n${extra}${body}\n</svg>\n`;
}
function svgDoc(W, H, parts, rule) { return wrap(W, H, inner(parts, rule)); }

// ---------------- photo engraving ----------------
function buildPhoto(input, o) {
  const warnings = [];
  const r = input.pxPerMM; // engraving lines per mm
  const w = input.wpx, h = input.hpx;
  const g = new Float32Array(w * h);
  const { brightness, contrast, gamma, invert, dither } = o.photo;
  for (let i = 0; i < w * h; i++) {
    let v = input.gray[i] / 255;
    v = (v - 0.5) * contrast + 0.5 + brightness;
    v = Math.min(1, Math.max(0, v));
    v = Math.pow(v, 1 / gamma);
    if (invert) v = 1 - v;
    g[i] = v * 255;
  }
  const vec = VECTOR_STYLES.includes(dither);
  const bits = vec ? null : ditherGray(g, w, h, dither); // 1 = burn
  // border shapes in mm around the photo rectangle [0,w/r] x [0,h/r]
  const Dw = w / r, Dh = h / r;
  const pz = o.puzzle.on ? { rows: Math.max(1, Math.min(30, Math.round(o.puzzle.rows))), cols: Math.max(1, Math.min(30, Math.round(o.puzzle.cols))) } : null;
  if (pz && o.hole.on) warnings.push('A puzzle has no hanging hole, so the hole was left out.');
  const hole = o.hole.on && !pz ? { d: o.hole.dMM, rim: o.hole.rimMM } : null;
  const hs = hole ? hole.d + 2 * hole.rim : 0;
  const gp = o.gapMM;
  let cutD = [], clipD = null, bx0 = 0, by0 = 0, bx1 = Dw, by1 = Dh;
  const cx = Dw / 2, cy = Dh / 2;
  let kind = o.border === 'outline' || o.border === 'none' ? (o.border === 'none' ? 'none' : 'rounded') : o.border;
  if (pz && (kind === 'circle' || kind === 'oval' || kind === 'none')) { warnings.push('A puzzle needs a square edge, so the border is a rectangle.'); kind = 'rect'; }
  if (kind === 'rect' || kind === 'rounded') {
    bx0 = -gp; by0 = -gp - hs; bx1 = Dw + gp; by1 = Dh + gp;
    cutD.push(roundRectD(bx0, by0, bx1, by1, kind === 'rounded' ? o.cornerMM : 0));
    if (hole) cutD.push(circleD(cx, by0 + hole.rim + hole.d / 2, hole.d / 2));
  } else if (kind === 'circle') {
    const R = Math.min(Dw, Dh) / 2 + gp * 0; // photo is clipped to the circle
    clipD = circleD(cx, cy, R - 0.2);
    const Rc = R + gp;
    bx0 = cx - Rc; by0 = cy - Rc; bx1 = cx + Rc; by1 = cy + Rc;
    cutD.push(circleD(cx, cy, Rc));
    if (hole) { warnings.push('With a circle, the hole is drilled through the top edge of the photo area. Use a bigger gap to keep it clear.'); cutD.push(circleD(cx, cy - Rc + hole.rim + hole.d / 2, hole.d / 2)); }
  } else if (kind === 'oval') {
    clipD = ellipseD(cx, cy, Dw / 2 - 0.2, Dh / 2 - 0.2);
    bx0 = -gp; by0 = -gp; bx1 = Dw + gp; by1 = Dh + gp;
    cutD.push(ellipseD(cx, cy, Dw / 2 + gp, Dh / 2 + gp));
    if (hole) cutD.push(circleD(cx, -gp + hole.rim + hole.d / 2, hole.d / 2));
  }
  let inside = () => true;
  if (clipD) {
    const cm = rasterizePaths([clipD], w, h, r, 0, 0, 1);
    if (bits) for (let i = 0; i < w * h; i++) if (cm[i] < 0.5) bits[i] = 0;
    inside = (x, y) => { const i = Math.floor(y * r) * w + Math.floor(x * r); return cm[i] >= 0.5; };
  }
  let puzzleD = '';
  if (pz) {
    const P = puzzleLines(bx0, by0, bx1, by1, pz.rows, pz.cols, 3);
    puzzleD = P.d;
    if (Math.min(P.pieceW, P.pieceH) < 15) warnings.push(`Puzzle pieces are only ${fmt(P.pieceW)} x ${fmt(P.pieceH)} mm. Use fewer rows or columns, or a bigger size, so the knobs don't break.`);
    else warnings.push(`${pz.rows * pz.cols} puzzle pieces, each about ${fmt(P.pieceW)} x ${fmt(P.pieceH)} mm.`);
  }
  if (kind === 'none') warnings.push('No border: the file has engraving only, nothing is cut out.');
  const pad = 1;
  const ox = -bx0 + pad, oy = -by0 + pad;
  const Wmm = bx1 - bx0 + 2 * pad, Hmm = by1 - by0 + 2 * pad;
  const cut = moveD(cutD, ox, oy).join('') + (puzzleD ? moveD([puzzleD], ox, oy)[0] : '');
  if (vec) {
    const art = toneArt(g, w, h, r, { style: dither, cellMM: o.photo.cellMM, inside, ox, oy });
    if (!art.eng && !art.score) warnings.push('The picture came out empty. Raise the contrast, or lower the brightness.');
    if (Wmm - 2 > o.bed.w || Hmm - 2 > o.bed.h) warnings.push(`The piece is ${fmt(Wmm - 2)} x ${fmt(Hmm - 2)} mm, bigger than your ${o.bed.w} x ${o.bed.h} mm bed.`);
    if (dither === 'hatch') warnings.push('Cross-hatching is drawn as blue lines: set that layer to Line in LightBurn with low power, so the lines burn thin.');
    const svg = svgDoc(Wmm, Hmm, { eng: art.eng, score: art.score, cut }, 'nonzero');
    const kb = Math.round(svg.length / 1024);
    if (kb > 3000) warnings.push(`The file is large (${kb} KB). A wider dot or line spacing makes it lighter and faster to engrave.`);
    return { warnings, sheets: [{ name: dither, svg, preview: { Wmm, Hmm, cut, eng: art.eng, score: art.score, hatch: dither === 'hatch', engRule: 'nonzero', puzzle: puzzleD ? moveD([puzzleD], ox, oy)[0] : '' } }],
      stats: { widthMM: fmt(Wmm - 2), heightMM: fmt(Hmm - 2), pxPerMM: r, kb } };
  }
  const img = `<g id="engrave"><image x="${fmt(ox)}" y="${fmt(oy)}" width="${+(Dw).toFixed(3)}" height="${+(Dh).toFixed(3)}" preserveAspectRatio="none" style="image-rendering:pixelated" xlink:href="__PHOTO__" href="__PHOTO__"/></g>`;
  const cutG = cut ? `<g id="cut" fill="none" stroke="#ff0000" stroke-width="0.1"><path d="${cut}"/></g>` : '';
  if (Wmm - 2 > o.bed.w || Hmm - 2 > o.bed.h) warnings.push(`The piece is ${fmt(Wmm - 2)} x ${fmt(Hmm - 2)} mm, bigger than your ${o.bed.w} x ${o.bed.h} mm bed.`);
  const pixels = new Uint8ClampedArray(w * h);
  for (let i = 0; i < w * h; i++) pixels[i] = bits[i] ? 0 : 255;
  const svg = wrap(Wmm, Hmm, img + cutG);
  return { warnings, photo: { pixels, w, h }, sheets: [{ name: 'photo', svg, preview: { Wmm, Hmm, cut, imageSvg: img, puzzle: puzzleD ? moveD([puzzleD], ox, oy)[0] : '' } }], stats: { widthMM: fmt(Wmm - 2), heightMM: fmt(Hmm - 2), pxPerMM: r, dpi: Math.round(r * 25.4) } };
}

export function ditherGray(g, w, h, method) {
  const out = new Uint8Array(w * h);
  if (method === 'threshold') { for (let i = 0; i < w * h; i++) out[i] = g[i] < 128 ? 1 : 0; return out; }
  if (method === 'bayer') {
    const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = g[y * w + x] < (B[(y & 3) * 4 + (x & 3)] + 0.5) * 16 ? 1 : 0;
    return out;
  }
  const e = Float32Array.from(g);
  const ker = method === 'atkinson'
    ? [[1, 0, 1 / 8], [2, 0, 1 / 8], [-1, 1, 1 / 8], [0, 1, 1 / 8], [1, 1, 1 / 8], [0, 2, 1 / 8]]
    : [[1, 0, 7 / 16], [-1, 1, 3 / 16], [0, 1, 5 / 16], [1, 1, 1 / 16]];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, old = e[i], nv = old < 128 ? 0 : 255;
    out[i] = nv ? 0 : 1;
    const err = old - nv;
    for (const [dx, dy, k] of ker) { const X = x + dx, Y = y + dy; if (X >= 0 && X < w && Y < h) e[Y * w + X] += err * k; }
  }
  return out;
}

// Local contrast: dark compared with the area around it (uneven light, pencil sketches, shadows).
function adaptive(g, W, H, sigma) {
  const mean = M.blur(g, W, H, sigma);
  const out = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) out[i] = g[i] < 60 ? 0 : Math.max(0, Math.min(255, 128 + (g[i] - mean[i]) * 3 + 12)); // solid black stays black
  return out;
}
// Edge lines: outlines of a photo or a coloured drawing as dark lines.
function edges(g, W, H, sigma) {
  const b = M.blur(g, W, H, sigma);
  const mag = new Float32Array(W * H);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x;
    const gx = b[i - W + 1] + 2 * b[i + 1] + b[i + W + 1] - b[i - W - 1] - 2 * b[i - 1] - b[i + W - 1];
    const gy = b[i + W - 1] + 2 * b[i + W] + b[i + W + 1] - b[i - W - 1] - 2 * b[i - W] - b[i - W + 1];
    mag[i] = Math.hypot(gx, gy);
  }
  // scale by a high percentile so the strongest edges are black
  const sample = [];
  for (let i = 0; i < W * H; i += 7) if (mag[i] > 4) sample.push(mag[i]);
  sample.sort((a, c) => a - c);
  const p = sample.length ? sample[Math.floor(sample.length * 0.9)] : 1;
  const out = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) out[i] = 255 - Math.min(255, mag[i] / p * 200);
  return out;
}
