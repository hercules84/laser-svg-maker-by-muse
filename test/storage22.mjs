// Round 22: nothing stays in localStorage; work is kept in sessionStorage only. No other names as samples.
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFile } from 'node:fs/promises';
const { JSDOM } = await import(process.env.JSDOM || 'jsdom');
const pub = fileURLToPath(new URL('../public/', import.meta.url));
const html = await readFile(pub + 'index.html', 'utf8');
const dom = new JSDOM(html.replace(/<script[^>]*app\.js[^>]*><\/script>/, ''), { url: 'http://localhost/', pretendToBeVisual: true });
const w = dom.window;
for (const k of ['window', 'document', 'localStorage', 'sessionStorage', 'Node', 'HTMLElement', 'Image', 'Blob', 'URL', 'navigator', 'getComputedStyle', 'DOMParser', 'XMLSerializer', 'File'])
  try { globalThis[k] = k === 'window' ? w : w[k]; } catch {}
globalThis.requestAnimationFrame = f => setTimeout(f, 0);
const realFetch = globalThis.fetch;
globalThis.fetch = async (u, o) => { const s = String(u);
  if (s.includes('/api/health')) return new Response('{"ok":true,"ai":false,"google":null}');
  if (s.startsWith('file:')) return new Response(await readFile(fileURLToPath(s)));
  return realFetch(u, o); };
w.fetch = globalThis.fetch;
const saved = [];
w.URL.createObjectURL = b => { saved.push(b); return 'blob:x'; }; w.URL.revokeObjectURL = () => {}; if (globalThis.URL !== w.URL) globalThis.URL.revokeObjectURL ??= () => {};
w.HTMLAnchorElement.prototype.click = function () { saved.push(this.download); };
const errs = []; w.addEventListener('error', e => errs.push(e.message));
process.on('unhandledRejection', e => errs.push('rej ' + e.stack));
const origErr = console.error; console.error = (...a) => errs.push(a.map(String).join(' ').slice(0, 300));
w.localStorage.setItem('laser-svg-maker-v1', '{"vals":{"birthName":"Old"}}'); w.localStorage.setItem('laser-fav', '["x"]');
await import(pathToFileURL(pub + 'app.js').href);
const $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
const wait = ms => new Promise(r => setTimeout(r, ms));
await wait(3000);
const ok = (c, m) => { if (!c) errs.push('FAIL ' + m); else console.log('ok', m); };
ok(w.localStorage.length === 0, 'old localStorage wiped at start');
ok($('#birthName').value === 'Saleem', 'old saved values not restored');
const inp = $('#birthName'); inp.value = 'Test'; inp.dispatchEvent(new w.Event('input', { bubbles: true })); await wait(1500);
ok(w.localStorage.length === 0, 'nothing written to localStorage');
ok((w.sessionStorage.getItem('laser-svg-maker-v1') || '').includes('Test'), 'work kept in sessionStorage');
const names = /\b(Maria|Sandy|Adam|Lina|Noah|Lara|Emma|Yousif)\b|ماريا|ساندي/;
const bad = $$('input,textarea').filter(e => names.test(e.value + ' ' + (e.placeholder || ''))).map(e => e.id);
ok(!bad.length, 'no other names in fields ' + bad.join(','));
const { GALLERY } = await import(pathToFileURL(pub + 'core/gallery.js').href);
const g = JSON.stringify(GALLERY);
ok(!names.test(g), 'no other names in ready designs');
const errs2 = errs.filter(e => !/Could not load|fetch failed|ECONNREFUSED|getContext|Not implemented/.test(e));
if (errs2.length) { console.log(errs2.join('\n')); process.exit(1); }
console.log('storage22: all good'); process.exit(0);
