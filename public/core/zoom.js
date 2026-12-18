// Zoom and move for the design preview (screen only; the files you download never change).
// Opens on the design itself, not the whole bed. Wheel, pinch, drag, double tap, buttons, and a full-screen view.
export function makeZoom(wrap, pv, bar) {
  let vb0 = null, vb = null, mode = 'fit', key = '', manual = false;
  const svg = () => pv.querySelector(':scope > svg');
  const apply = () => { const s = svg(); if (s && vb) s.setAttribute('viewBox', vb.map(v => +v.toFixed(3)).join(' ')); };
  const box = s => { try { const b = s.getBBox(); if (b.width > 0.5 && b.height > 0.5) return b; } catch { } return null; };
  function fit(which = 'fit') {
    const s = svg(); if (!s || !vb0) return;
    const b = which === 'bed' ? null : box(s);
    if (!b) vb = vb0.slice();
    else { const m = Math.max(b.width, b.height) * 0.05 + 1; vb = [b.x - m, b.y - m, b.width + 2 * m, b.height + 2 * m]; }
    mode = which; manual = false; apply(); mark();
  }
  function mark() { wrap.classList.toggle('zoomed', manual); bar.querySelectorAll('[data-z]').forEach(b => b.classList.toggle('on', !manual && b.dataset.z === mode)); }
  function onNew() {
    const s = svg();
    if (!s || typeof s.getBBox !== 'function' || !pv.clientWidth || !s.viewBox?.baseVal?.width) { wrap.classList.remove('zoomable'); return; }
    wrap.classList.add('zoomable');
    const v = s.viewBox.baseVal; vb0 = [v.x, v.y, v.width, v.height];
    const k = vb0.join(',') + (pv.classList.contains('final') ? 'f' : '');
    if (manual && k === key && vb) apply(); else fit(mode);
    key = k;
  }
  const win = pv.ownerDocument?.defaultView || globalThis, MO = win.MutationObserver;
  if (MO) new MO(onNew).observe(pv, { childList: true });
  function toSvg(cx, cy) { const s = svg(), p = s.createSVGPoint(); p.x = cx; p.y = cy; return p.matrixTransform(s.getScreenCTM().inverse()); }
  function zoomAt(f, cx, cy) {
    const s = svg(); if (!s || !vb) return;
    if (cx == null) { const r = s.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
    const lim = Math.max(vb0[2], vb0[3]) * 2, w2 = Math.min(lim, Math.max(4, vb[2] / f)); f = vb[2] / w2;
    const p = toSvg(cx, cy);
    vb = [p.x - (p.x - vb[0]) / f, p.y - (p.y - vb[1]) / f, vb[2] / f, vb[3] / f];
    manual = true; apply(); mark();
  }
  function panBy(dx, dy) { const s = svg(); if (!s || !vb) return; const k = s.getScreenCTM().a || 1; vb[0] -= dx / k; vb[1] -= dy / k; manual = true; apply(); mark(); }
  pv.addEventListener('wheel', e => { if (!wrap.classList.contains('zoomable') || !svg()) return; e.preventDefault(); zoomAt(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.004), e.clientX, e.clientY); }, { passive: false });
  const pts = new Map(); let pinch = 0, lastTap = 0;
  pv.addEventListener('pointerdown', e => {
    if (!wrap.classList.contains('zoomable') || !svg() || e.button > 0) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); pv.setPointerCapture?.(e.pointerId); pv.classList.add('grabbing');
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
    const now = Date.now(); if (pts.size === 1 && now - lastTap < 300) { zoomAt(2, e.clientX, e.clientY); lastTap = 0; } else lastTap = now;
  });
  pv.addEventListener('pointermove', e => {
    const old = pts.get(e.pointerId); if (!old) return;
    const cur = { x: e.clientX, y: e.clientY };
    if (pts.size === 1) panBy(cur.x - old.x, cur.y - old.y);
    pts.set(e.pointerId, cur);
    if (pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch > 0 && d > 0) zoomAt(d / pinch, (a.x + b.x) / 2, (a.y + b.y) / 2); pinch = d;
    }
  });
  const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = 0; if (!pts.size) pv.classList.remove('grabbing'); };
  pv.addEventListener('pointerup', up); pv.addEventListener('pointercancel', up);
  const big = on => { wrap.classList.toggle('big', on); pv.ownerDocument.body.classList.toggle('pvbig', on); bar.querySelector('[data-zb]').textContent = on ? 'Close' : 'Full screen'; (win.requestAnimationFrame || setTimeout)(() => fit(manual ? 'fit' : mode)); };
  bar.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.z) fit(b.dataset.z);
    else if (b.dataset.zf) zoomAt(+b.dataset.zf);
    else if ('zb' in b.dataset) big(!wrap.classList.contains('big'));
  });
  pv.ownerDocument.addEventListener('keydown', e => { if (e.key === 'Escape' && wrap.classList.contains('big')) big(false); });
  win.addEventListener?.('resize', () => { if (!manual && svg()) fit(mode); });
  return { fit, refresh: onNew };
}
