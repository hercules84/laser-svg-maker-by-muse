// Checks the fonts window: open, language filter, search, pick a font for a line, Aa button, labels.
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
const $ = (s, r = w.document) => r.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
const wait = ms => new Promise(r => setTimeout(r, ms));
await wait(3000);
const ok = (c, m) => { if (!c) { errs.push('FAIL ' + m); } else console.log('ok', m); };

const { FONTS } = await import(pathToFileURL(pub + 'core/text.js').href);
const nFonts = Object.keys(FONTS).length;
$('#exAlqosh').click(); await wait(500);
$('#quick [data-fonts]').click(); await wait(100);
ok($('#fontDlg').open, 'Fonts opens the window');
ok($$('#fpGrid .fpcard').length === nFonts, 'all fonts shown: ' + $$('#fpGrid .fpcard').length + ' of ' + nFonts);
ok(new RegExp('^' + nFonts + ' fonts').test($('#fpCount').textContent), 'count: ' + $('#fpCount').textContent);
const lang = v => { $('#fpLang').value = v; $('#fpLang').dispatchEvent(new w.Event('change')); };
const keys = () => $$('#fpGrid .fpcard').map(b => b.dataset.fp);
const lang0 = $('#lang').value, fonts0 = $$('#lines .lfont').map(s => s.value).join();
lang('kmr'); await wait(20);
ok($('#lang').value === lang0 && $$('#lines .lfont').map(s => s.value).join() === fonts0, 'the window filter leaves the design language and fonts alone');
ok(keys().length > 40 && keys().every(k => FONTS[k].script === 'Latn'), 'Kurdish Latin letters: ' + keys().length);
lang('ku'); await wait(20);
ok(keys().length >= 20 && keys().every(k => FONTS[k].script === 'Arab'), 'Kurdish Arabic letters: ' + keys().length);
lang('syr'); await wait(20);
ok(keys().length >= 10 && keys().every(k => FONTS[k].script === 'Syrc'), 'Sureth: ' + keys().length);
ok(keys().includes('syrEstrB'), 'Estrangela black is there');
lang('ar'); await wait(20);
ok(keys().length >= 35, 'Arabic: ' + keys().length);
lang('');
$('#fpQ').value = 'stencil'; $('#fpQ').dispatchEvent(new w.Event('input')); await wait(20);
ok(keys().length >= 4 && keys().every(k => /stencil/i.test(FONTS[k].label)), 'search stencil: ' + keys().length);
$('#fpQ').value = 'zzqq'; $('#fpQ').dispatchEvent(new w.Event('input')); await wait(20);
ok(/No font matches/.test($('#fpCount').textContent), 'no match message');
$('#fpQ').value = ''; $('#fpQ').dispatchEvent(new w.Event('input'));
$('#fontDlg').close?.();
// Aa on the second line (Alqosh, English) opens the window for that line, already on Latin fonts
const line2 = $$('#lines .line')[1];
$('.ltext', line2).value = 'Alqosh'; $('.ltext', line2).dispatchEvent(new w.Event('input', { bubbles: true })); await wait(50);
$('.lfontpick', line2).click(); await wait(50);
ok($('#fontDlg').open && keys().every(k => FONTS[k].script === 'Latn'), 'Aa opens Latin fonts for an English line: ' + $('#fpLang').value);
ok($$('#fpGrid .fps')[0]?.textContent === 'Alqosh', 'preview shows your words: ' + $$('#fpGrid .fps')[0]?.textContent);
$('#fpGrid [data-fp="oswald"]').click(); await wait(50);
ok($('.lfont', line2).value === 'oswald', 'line font changed: ' + $('.lfont', line2).value);
for (let i = 0; i < 100 && !/mm/.test($('#stats').textContent); i++) await wait(100);
await wait(1500);
ok(/mm/.test($('#stats').textContent), 'design draws: ' + $('#stats').textContent.slice(0, 60));
// a Sureth line gets Sureth fonts
$('.lfontpick', $$('#lines .line')[0]).click(); await wait(50);
ok(keys().every(k => FONTS[k].script === 'Syrc'), 'Sureth line shows Sureth fonts');
$('#fpGrid [data-fp="syrEstrB"]').click(); await wait(50);
ok($('.lfont', $$('#lines .line')[0]).value === 'syrEstrB', 'Sureth line font changed');
// labels in the shape list group fonts by script
ok([...$('.lfont', line2).querySelectorAll('optgroup')].length >= 1, 'font list has groups');
$('[data-lang="ar"]').click(); await wait(800);
$('#quick [data-fonts]').click(); await wait(300);
ok(/ابحث عن خط/.test($('#fpQ').placeholder), 'Arabic search box: ' + $('#fpQ').placeholder);
ok(/[؀-ۿ]/.test($('#fpGrid small')?.textContent || ''), 'Arabic font names: ' + $('#fpGrid small')?.textContent);
$('[data-lang="fr"]').click(); await wait(800);
ok(/Chercher une police/.test($('#fpQ').placeholder), 'French search box');
$('[data-lang="en"]').click(); await wait(300);
console.log(errs.length ? errs.join('\n') : 'fonts16: all good');
process.exit(errs.length ? 1 : 0);
