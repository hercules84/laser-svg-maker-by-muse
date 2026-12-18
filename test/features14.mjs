// Checks the slot fit test, copy settings, cost and price, and Play the job.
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
const setv = (id, v) => { const el = $('#' + id); el.value = v; el.dispatchEvent(new w.Event('change', { bubbles: true })); };
$$('[data-src="project"]')[0]?.click();
setv('project', 'box');
for (let i = 0; i < 200 && !/mm/.test($('#stats').textContent); i++) await wait(100);
await wait(500);
ok(/mm/.test($('#stats').textContent), 'box builds: ' + $('#stats').textContent.slice(0, 60));
// slot fit test
saved.length = 0; $('#lzFit').click(); await wait(300);
const names = saved.filter(s => typeof s === 'string');
ok(names.some(s => /slot-fit-test-3mm\.svg/.test(s)) && names.some(s => /slot-fit-test-3mm\.gcode/.test(s)), 'fit test saves svg and gcode: ' + names.join(', '));
// copy settings
try { Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async t => { w._clip = t; } }, configurable: true }); } catch {}
$('#lzCopySet').click(); await wait(100);
const clip = w._clip || $('#toast')?.textContent || '';
ok(/LightBurn: Engrave|Settings copied/.test(clip), 'settings copied: ' + clip.slice(0, 90));
// cost
if ($('#bedTools')) $('#bedTools').open = true;
const cs = (id, v) => { const el = $('#' + id); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };
ok(/Type the price/.test($('#csOut').textContent), 'cost asks for a price first');
cs('csP', '20'); cs('csRate', '6'); await wait(1500);
ok(/Cost of this job: \d/.test($('#csOut').textContent) && /Sell for \d/.test($('#csOut').textContent), 'cost: ' + $('#csOut').textContent);
// play the job
$('#playJob2').click(); for (let i = 0; i < 50 && !$('#pjBox svg'); i++) await wait(100);
await wait(300);
ok($('#pjBox svg') && $('#pjBox svg').querySelectorAll('path').length > 2, 'play draws paths: ' + ($('#pjBox svg')?.querySelectorAll('path').length || 0));
ok(/of \d+:\d\d on the laser/.test($('#pjTime').textContent), 'play time: ' + $('#pjTime').textContent);
$('#pjSeek').value = 1000; $('#pjSeek').dispatchEvent(new w.Event('input')); await wait(80);
ok(/^(\d+:\d\d) of \1 on the laser/.test($('#pjTime').textContent), 'seek to end: ' + $('#pjTime').textContent);
$('#pjClose').click();
// Arabic: the cost line is translated
$('[data-lang="ar"]').click(); for (let i = 0; i < 40 && !/كلفة/.test($('#csOut').textContent); i++) await wait(100);
ok(/كلفة هذا العمل/.test($('#csOut').textContent), 'Arabic cost: ' + $('#csOut').textContent);
ok(/مدة العمل/.test($('#lzTime').textContent) && !/[A-Za-z]{3}/.test($('#lzTime').textContent), 'Arabic job time: ' + $('#lzTime').textContent);
ok(/اختبار مقاس الشقوق/.test($('#lzFit').textContent) && /شغّل العمل/.test($('#playJob2').textContent), 'Arabic buttons: ' + $('#lzFit').textContent + ' / ' + $('#playJob2').textContent);
$('[data-lang="fr"]').click(); for (let i = 0; i < 40 && !/Coût/.test($('#csOut').textContent); i++) await wait(100);
ok(/Coût de ce travail/.test($('#csOut').textContent), 'French cost: ' + $('#csOut').textContent);
$('[data-lang="en"]').click(); await wait(300);
// a design opened again comes straight from memory
setv('project', 'keychain'); for (let i = 0; i < 100 && !/key/i.test($('#stats').textContent); i++) await wait(100);
await wait(1500); const t0 = Date.now(); setv('project', 'box');
const want = /mm/; let i = 0; for (; i < 200 && (!want.test($('#stats').textContent) || /key/i.test($('#stats').textContent)); i++) await wait(10);
ok(Date.now() - t0 < 1500, 'box again in ' + (Date.now() - t0) + ' ms');
console.log(errs.length ? errs.join('\n') : 'features14: all good');
process.exit(errs.length ? 1 : 0);
