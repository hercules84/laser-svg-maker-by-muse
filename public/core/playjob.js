// Play the job: shows, in order, what the laser does on one sheet, faster than real time.
// Engraving appears row by row, then each score and cut line is drawn in the order the laser takes it,
// with the head moving between them. Nothing is sent to a laser.
import { previewPath, jobStats } from './laserjob.js';

const NS = 'http://www.w3.org/2000/svg';
const f = v => +(+v).toFixed(3);
const el = (tag, at = {}) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); return e; };

// The plan: a list of steps with the time each takes on the real machine (seconds).
export function planJob(job, m, engD = '') {
  const pp = previewPath(job), st = jobStats(job, m);
  const steps = [], spd = (s, d) => Math.max(1, s?.speed || d) / 60, travel = Math.max(1, m.maxSpeed || 6000) / 60;
  let at = [0, job.H];
  const hop = to => { const d = Math.hypot(to[0] - at[0], to[1] - at[1]); if (d > 0.05) steps.push({ kind: 'move', from: at, to, secs: d / travel }); at = to; };
  if ((job.eng?.length && engD) || job.raster) {
    const e = pp.order.find(o => o.kind === 'engrave');
    if (e) hop(e.start);
    steps.push({ kind: 'engrave', secs: st.parts.engrave || 1, d: engD, raster: !!job.raster });
    if (e) at = e.end;
  }
  const passes = Math.max(1, Math.round(m.cut?.passes ?? 1));
  for (const o of pp.order) {
    if (o.kind === 'engrave') continue;
    hop(o.start);
    steps.push({ kind: o.kind, d: o.d, len: o.lengthMM, secs: o.lengthMM * (o.kind === 'cut' ? passes : 1) / spd(o.kind === 'cut' ? m.cut : m.score, o.kind === 'cut' ? 300 : 2000) });
    at = o.end;
  }
  hop([0, job.H]);
  let t = 0; for (const s of steps) { s.t0 = t; t += s.secs; }
  return { steps, total: t, W: job.W, H: job.H };
}

// Draw the plan into box (an element) and return controls: play(speed), pause(), seek(0..1).
export function playJob(box, plan, { onTick } = {}) {
  const { W, H, steps, total } = plan, pad = Math.max(W, H) * 0.03;
  const svg = el('svg', { viewBox: `${f(-pad)} ${f(-pad)} ${f(W + 2 * pad)} ${f(H + 2 * pad)}`, class: 'playsvg' });
  svg.appendChild(el('rect', { x: 0, y: 0, width: f(W), height: f(H), fill: '#f3e3c8', stroke: '#c9b48f', 'stroke-width': f(Math.max(W, H) / 400) }));
  const lw = Math.max(0.25, Math.max(W, H) / 350);
  const ghost = el('g', { fill: 'none', stroke: '#b9a57f', 'stroke-width': f(lw * 0.6), 'stroke-dasharray': `${f(lw * 2)} ${f(lw * 2)}` });
  svg.appendChild(ghost);
  const live = el('g'); svg.appendChild(live);
  const moves = el('g', { stroke: '#4b7bd6', 'stroke-width': f(lw * 0.5), 'stroke-dasharray': `${f(lw)} ${f(lw * 1.5)}`, fill: 'none', opacity: '0.7' });
  svg.appendChild(moves);
  const head = el('circle', { r: f(lw * 2.6), fill: '#ff3b30', stroke: '#fff', 'stroke-width': f(lw * 0.6) });
  svg.appendChild(head);
  box.replaceChildren(svg);
  const items = steps.map((s, i) => {
    if (s.kind === 'move') { const l = el('line', { x1: f(s.from[0]), y1: f(s.from[1]), x2: f(s.from[0]), y2: f(s.from[1]) }); moves.appendChild(l); return { s, l }; }
    if (s.kind === 'engrave') {
      const id = 'pj' + Math.random().toString(36).slice(2, 8), cp = el('clipPath', { id }), r = el('rect', { x: f(-pad), y: f(-pad), width: f(W + 2 * pad), height: 0 });
      cp.appendChild(r); svg.insertBefore(cp, svg.firstChild);
      const g = el('g', { 'clip-path': `url(#${id})` });
      if (s.d) g.appendChild(el('path', { d: s.d, fill: '#3a2414', 'fill-rule': 'evenodd' }));
      else g.appendChild(el('rect', { x: 0, y: 0, width: f(W), height: f(H), fill: '#6b4a2b', opacity: '0.6' }));
      if (s.d) ghost.appendChild(el('path', { d: s.d, fill: '#3a2414', opacity: '0.12', stroke: 'none' }));
      live.appendChild(g); return { s, r };
    }
    ghost.appendChild(el('path', { d: s.d }));
    const p = el('path', { d: s.d, fill: 'none', stroke: s.kind === 'cut' ? '#e0241b' : '#1f5fd6', 'stroke-width': f(lw), 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
    live.appendChild(p);
    let len = s.len || 1; try { len = p.getTotalLength?.() || len; } catch { /* not drawn yet */ }
    p.setAttribute('stroke-dasharray', `${f(len)} ${f(len + 1)}`); p.setAttribute('stroke-dashoffset', f(len));
    return { s, p, len };
  });
  let pos = 0, speed = 50, raf = 0, last = 0;
  const show = t => {
    pos = Math.max(0, Math.min(total, t));
    let hx = 0, hy = H;
    for (const it of items) {
      const s = it.s, k = s.secs > 0 ? Math.max(0, Math.min(1, (pos - s.t0) / s.secs)) : (pos >= s.t0 ? 1 : 0);
      if (s.kind === 'move') {
        const x = s.from[0] + (s.to[0] - s.from[0]) * k, y = s.from[1] + (s.to[1] - s.from[1]) * k;
        it.l.setAttribute('x2', f(x)); it.l.setAttribute('y2', f(y));
        if (pos >= s.t0) { hx = x; hy = y; }
      } else if (s.kind === 'engrave') {
        it.r.setAttribute('height', f((H + 2 * pad) * k));
        if (pos >= s.t0 && k < 1) { hx = W * ((k * 40) % 1 < 0.5 ? ((k * 40) % 0.5) * 2 : 1 - ((k * 40) % 0.5) * 2); hy = -pad + (H + 2 * pad) * k; }
      } else {
        it.p.setAttribute('stroke-dashoffset', f(it.len * (1 - k)));
        if (pos >= s.t0 && k > 0) { try { const q = it.p.getPointAtLength(it.len * k); hx = q.x; hy = q.y; } catch { /* no geometry */ } }
      }
    }
    head.setAttribute('cx', f(hx)); head.setAttribute('cy', f(hy));
    onTick?.(pos, total);
  };
  const frame = now => {
    const dt = last ? (now - last) / 1000 : 0; last = now;
    show(pos + dt * speed);
    if (pos < total) raf = requestAnimationFrame(frame); else raf = 0;
  };
  show(0);
  return {
    play(s) { if (s) speed = s; if (pos >= total) pos = 0; cancelAnimationFrame(raf); last = 0; raf = requestAnimationFrame(frame); },
    pause() { cancelAnimationFrame(raf); raf = 0; },
    speed(s) { speed = s; },
    seek(k) { show(total * k); },
    get playing() { return !!raf; },
    total,
  };
}
