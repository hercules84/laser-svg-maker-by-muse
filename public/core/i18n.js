// Screen language: English (built in), Arabic (right to left) and French.
// Only the words of the page change. Designs, the preview and downloads are never touched.
const LANGS = { en: { name: 'English', dir: 'ltr' }, ar: { name: 'العربية', dir: 'rtl' }, fr: { name: 'Français', dir: 'ltr' } };
const KEY = 'laser-lang';
const INL = new Set(['B', 'U', 'I', 'EM', 'STRONG', 'CODE', 'KBD', 'BR', 'A']);
const ATTRS = ['placeholder', 'title', 'aria-label', 'alt', 'label'];
const SKIP = 'script,style,svg,textarea,[translate=no],.notranslate';
const NUM = /\d+(?:[.,]\d+)?/g;
const norm = s => s.replace(/\s+/g, ' ').trim();
let lang = 'en', dict = null, busy = false, doc = null;
const src = new WeakMap();      // node -> English text it showed
const shown = new WeakMap();    // node -> text we put in it
const units = new WeakSet();    // elements translated as one piece of html

export function currentLang() { return lang; }
export function langs() { return LANGS; }
// The words shown for an English text in the language on screen (for search).
export function tr(en) { return lang === 'en' ? en : (look(en) ?? en); }

function look(en) {
  if (!dict) return null;
  const t = norm(en); if (!t) return null;
  if (dict[t] != null) return dict[t];
  const nums = t.match(NUM); if (!nums) return null;
  const tpl = dict[t.replace(NUM, '{n}')]; if (tpl == null) return null;
  let i = 0; return tpl.replace(/\{n\}/g, () => nums[i++] ?? '');
}
function keepSpace(orig, out) { const a = orig.match(/^\s*/)[0], b = orig.match(/\s*$/)[0]; return a + out + b; }
function isUnit(el) {
  let txt = false; if (!el.firstElementChild) return false;
  for (const c of el.childNodes) {
    if (c.nodeType === 3) { if (/\S/.test(c.data)) txt = true; }
    else if (c.nodeType === 1 && (!INL.has(c.tagName) || c.id || c.querySelector('[id]'))) return false;
  }
  return txt;
}
function doText(n) {
  const p = n.parentElement; if (!p || p.closest(SKIP)) return;
  let en;
  if (shown.has(n) && shown.get(n) === n.data) en = src.get(n);
  else { if (!/[A-Za-z]/.test(n.data)) { src.delete(n); shown.delete(n); return; } en = n.data; src.set(n, en); }
  const t = lang === 'en' ? null : look(en), out = t == null ? en : keepSpace(en, t);
  if (n.data !== out) n.data = out;
  shown.set(n, out);
}
function doUnit(el) {
  if (!src.has(el)) src.set(el, el.innerHTML);
  else if (shown.get(el) !== el.innerHTML) src.set(el, el.innerHTML);
  const en = src.get(el);
  if (lang === 'en') { if (el.innerHTML !== en) el.innerHTML = en; shown.delete(el); return; }
  const t = look(en); if (t == null) return;
  el.innerHTML = t; shown.set(el, el.innerHTML);
}
function doAttrs(el) {
  for (const a of ATTRS) {
    if (!el.hasAttribute(a)) continue;
    const k = 'i18n' + a.replace(/-/g, ''), v = el.getAttribute(a);
    if (el.dataset[k] == null || (el.dataset[k + 'shown'] !== v)) el.dataset[k] = v;
    const en = el.dataset[k], t = lang === 'en' ? en : (look(en) ?? en);
    if (v !== t) el.setAttribute(a, t);
    el.dataset[k + 'shown'] = t;
  }
}
function walk(root) {
  if (root.nodeType === 3) return doText(root);
  if (root.nodeType !== 1 || root.closest(SKIP)) return;
  const stack = [root];
  while (stack.length) {
    const el = stack.pop();
    if (el.matches(SKIP)) continue;
    doAttrs(el);
    if (units.has(el) || (dict || lang === 'en') && isUnit(el) && look(src.get(el) || el.innerHTML) != null) { units.add(el); doUnit(el); continue; }
    for (const c of el.childNodes) { if (c.nodeType === 3) doText(c); else if (c.nodeType === 1) stack.push(c); }
  }
}

// English words a control showed, whatever language is on screen (for file names).
export function english(el) {
  if (!el) return '';
  let s = ''; const w = doc.createTreeWalker(el, 4); let n;
  while ((n = w.nextNode())) s += shown.get(n) === n.data ? src.get(n) : n.data;
  return s;
}

export async function setLang(l) {
  if (!LANGS[l]) l = 'en';
  if (l !== 'en') {
    try { const r = await fetch('i18n/' + l + '.json'); dict = await r.json(); }
    catch { dict = null; l = 'en'; }
  } else dict = null;
  lang = l;
  try { sessionStorage.setItem(KEY, l); } catch {}
  const h = doc.documentElement; h.lang = l; h.dir = LANGS[l].dir;
  busy = true; walk(doc.body); busy = false;
  doc.querySelectorAll('[data-lang]').forEach(b => b.classList.toggle('active', b.dataset.lang === l));
  doc.dispatchEvent(new CustomEvent('langchange', { detail: l }));
}

export function startI18n(d = globalThis.document) {
  doc = d; const win = d.defaultView;
  if (!win || !win.MutationObserver) return;
  d.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', () => setLang(b.dataset.lang)));
  new win.MutationObserver(list => {
    if (busy || lang === 'en') return; busy = true;
    try {
      for (const m of list) {
        if (m.type === 'childList') {
          const u = m.target.nodeType === 1 && units.has(m.target) ? m.target : null;
          if (u) { if (shown.get(u) !== u.innerHTML) doUnit(u); continue; }
          m.addedNodes.forEach(walk);
        } else if (m.type === 'characterData') doText(m.target);
        else if (m.type === 'attributes') doAttrs(m.target);
      }
    } finally { busy = false; }
  }).observe(d.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  let want = 'en';
  try { want = sessionStorage.getItem(KEY) || ''; } catch {}
  if (!want) { const n = (win.navigator?.language || 'en').slice(0, 2); want = LANGS[n] ? n : 'en'; }
  if (want !== 'en') setLang(want);
}
