// Checks the free files inside the app: load, search in English, Arabic and French, Use, Download, labels.
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFile } from 'node:fs/promises';
const { JSDOM } = await import(process.env.JSDOM || 'jsdom');
const pub = fileURLToPath(new URL('../public/', import.meta.url));
const html = await readFile(pub + 'index.html', 'utf8');
const dom = new JSDOM(html.replace(/<script[^>]*app\.js[^>]*><\/script>/, ''), { url: 'http://localhost/', pretendToBeVisual: true });
const w = dom.window;
for (const k of ['window', 'document', 'localStorage', 'sessionStorage', 'Node', 'HTMLElement', 'Image', 'Blob', 'URL', 'navigator', 'getComputedStyle', 'DOMParser', 'XMLSerializer', 'File', 'Event', 'CustomEvent'])
  try { globalThis[k] = k === 'window' ? w : w[k]; } catch {}
globalThis.requestAnimationFrame = f => setTimeout(() => f(performance.now()), 16); globalThis.cancelAnimationFrame = h => clearTimeout(h);
const realFetch = globalThis.fetch;
globalThis.fetch = async (u, o) => { const s = String(u);
  if (s.includes('/api/health')) return new Response('{"ok":true,"ai":false,"google":null}');
  if (s.startsWith('file:')) return new Response(await readFile(fileURLToPath(s)));
  if (s.endsWith('free/pack.json')) return new Response(await readFile(pub + 'free/pack.json'));
  { const mm = s.match(/(?:^|\/)i18n\/(\w+)\.json$/); if (mm) return new Response(await readFile(pub + 'i18n/' + mm[1] + '.json')); }
  return realFetch(u, o); };
w.fetch = globalThis.fetch;
const saved = [];
w.URL.createObjectURL = b => { saved.push(b); return 'blob:x'; }; w.URL.revokeObjectURL = () => {}; if (globalThis.URL !== w.URL) globalThis.URL.revokeObjectURL ??= () => {};
w.HTMLAnchorElement.prototype.click = function () { saved.push(this.download); };
const errs = []; w.addEventListener('error', e => errs.push(e.message));
process.on('unhandledRejection', e => errs.push('rej ' + e.stack));
const origErr = console.error; console.error = (...a) => errs.push(a.map(String).join(' ').slice(0, 300));
await import(pathToFileURL(pub + 'app.js').href);
const $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
const wait = ms => new Promise(r => setTimeout(r, ms));
await wait(3000);
const ok = (c, m) => { if (!c) { errs.push('FAIL ' + m); } else console.log('ok', m); };

$('#quick [data-free]').click();
for (let i = 0; i < 100 && !$('#fxGrid .fxcard'); i++) await wait(50);
ok($$('#fxGrid .fxcard').length === 60, 'first page shows 60: ' + $$('#fxGrid .fxcard').length);
ok(/^794 free files/.test($('#fxCount').textContent), 'count: ' + $('#fxCount').textContent);
ok($$('#fxCat option').length === 19, 'groups: ' + $$('#fxCat option').length);
$('#fxMore').click(); await wait(20);
ok($$('#fxGrid .fxcard').length === 120, 'show more: ' + $$('#fxGrid .fxcard').length);
const q = v => { $('#fxQ').value = v; $('#fxQ').dispatchEvent(new w.Event('input')); };
q('dove'); await wait(20);
const doves = $$('#fxGrid .fxcard span').map(s => s.textContent);
ok(doves.length >= 1 && doves.every(t => /dove/i.test(t)), 'search dove: ' + doves.join(', '));
q('حمامة'); await wait(20);
ok($$('#fxGrid .fxcard').length >= 1, 'Arabic search: ' + $$('#fxGrid .fxcard span').map(s => s.textContent).join(', '));
q('colombe'); await wait(20);
ok($$('#fxGrid .fxcard').length >= 1, 'French search: ' + $$('#fxGrid .fxcard').length);
q('zzqq'); await wait(20);
ok(/No free file matches/.test($('#fxCount').textContent), 'no match message');
q(''); $('#fxCat').value = 'medical'; $('#fxCat').dispatchEvent(new w.Event('change')); await wait(20);
const med = $$('#fxGrid .fxcard').length; ok(med > 5 && med < 120, 'medical group: ' + med);
// download
saved.length = 0; $('#fxGrid [data-fxdl]').click(); await wait(300);
const blob = saved.find(x => typeof x !== 'string'), fname = saved.find(x => typeof x === 'string');
const text = blob ? await blob.text() : '';
ok(/\.svg$/.test(fname || '') && /width="100mm"/.test(text) && /CC0|CC BY/.test(text), 'download: ' + fname + ' ' + text.slice(0, 140));
// use (from photo engrave, which needs a picture, it moves to Engrave)
$('.mode[data-mode="photo"]').click(); await wait(50);
const id = $('#fxGrid [data-fxuse]').dataset.fxuse; $('#fxGrid [data-fxuse]').click();
for (let i = 0; i < 100 && !/mm/.test($('#stats').textContent); i++) await wait(100);
await wait(800);
ok($('#motif').value === 'free:' + id, 'motif set: ' + $('#motif').value);
ok($('.mode.active')?.dataset.mode === 'engrave', 'style moved to engrave');
ok(/mm/.test($('#stats').textContent), 'design draws: ' + $('#stats').textContent.slice(0, 60));
ok(JSON.parse(w.localStorage.getItem('freeUsed'))[0].id === id, 'kept in this browser');
ok([...$('#motif').querySelectorAll('optgroup')].some(g => g.label === 'Free files you used'), 'group in shape list');
// Arabic and French labels
$('[data-lang="ar"]').click(); await wait(800);
$('#quick [data-free]').click(); await wait(300);
ok(/ملفات مجانية داخل هذا التطبيق/.test($('#freeDlg').textContent), 'Arabic heading');
const cardAr = $('#fxGrid .fxcard span')?.textContent || '';
ok(cardAr && !/[A-Za-z]/.test(cardAr), 'Arabic card name: ' + cardAr);
ok(/[؀-ۿ]/.test($('#fxCat option:nth-child(2)').textContent), 'Arabic groups: ' + $('#fxCat option:nth-child(2)').textContent);
$('[data-lang="fr"]').click(); await wait(800);
ok(/Fichiers gratuits dans cette application/.test($('#freeDlg').textContent), 'French heading');
$('[data-lang="en"]').click(); await wait(300);
console.log(errs.length ? errs.join('\n') : 'free15: all good');
process.exit(errs.length ? 1 : 0);
