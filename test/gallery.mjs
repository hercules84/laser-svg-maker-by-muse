import { fileURLToPath, pathToFileURL } from 'node:url';
// Makes a "finished look" picture of every ready design (public/core/gallery.js).
// Needs: npm i jsdom @resvg/resvg-js  (or set JSDOM / RESVG to their entry files).
// Usage: node test/gallery.mjs [section-or-id-prefix] [outDir]
// The pictures in public/gallery were then shrunk to 240 px (96-colour PNG).
const { JSDOM } = await import(process.env.JSDOM || 'jsdom');
const { Resvg } = await import(process.env.RESVG || '@resvg/resvg-js');
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
const pub = fileURLToPath(new URL('../public/', import.meta.url));
const only = process.argv[2] || '';
const outDir = process.argv[3] || fileURLToPath(new URL('./out/gallery/', import.meta.url));
await mkdir(outDir, { recursive: true });
const html = await readFile(pub + 'index.html', 'utf8');
const dom = new JSDOM(html.replace(/<script[^>]*app\.js[^>]*><\/script>/, ''), { url: 'http://localhost/', pretendToBeVisual: true });
const w = dom.window;
for (const k of ['window','document','localStorage','sessionStorage','Node','HTMLElement','Image','Blob','URL','navigator','getComputedStyle','DOMParser','XMLSerializer','File'])
  try { globalThis[k] = k === 'window' ? w : w[k]; } catch {}
globalThis.requestAnimationFrame = f => setTimeout(f, 0);
const realFetch = globalThis.fetch;
globalThis.fetch = async (u, o) => { const s = String(u);
  if (s.includes('/api/health')) return new Response('{"ok":true,"ai":false,"google":null}');
  if (s.startsWith('file:')) return new Response(await readFile(fileURLToPath(s)));
  return realFetch(u, o); };
w.fetch = globalThis.fetch;
const errs = []; w.addEventListener('error', e => errs.push(e.message));
process.on('unhandledRejection', e => errs.push('rej ' + e.stack));
const origErr = console.error; console.error = (...a) => { errs.push(a.map(String).join(' ').slice(0, 300)); };
await import(pathToFileURL(pub + 'app.js').href);
const { GALLERY } = await import(pathToFileURL(pub + 'core/gallery.js').href);
const $ = s => w.document.querySelector(s);
const wait = ms => new Promise(r => setTimeout(r, ms));
await wait(3000);
$('#viewSeg button[data-view="final"]').click();
let n = 0, bad = [];
for (const sec of GALLERY) for (const it of sec.items) {
  if (only && !it.id.startsWith(only) && sec.id !== only) continue;
  if (process.env.SKIP_DONE && existsSync(outDir + it.id + '.png')) continue;
  $('#openGallery').click(); await wait(20);
  [...w.document.querySelectorAll('#galTabs .gtab')].find(b => b.dataset.g === sec.id).click(); await wait(10);
  const before = $('#stats').textContent;
  w.document.querySelector(`#galBody .gtile[data-id="${it.id}"]`).click();
  await wait(450);
  for (let k = 0; k < 200 && !$('#busy').hidden; k++) await wait(100);
  await wait(100);
  const svg = $('#preview svg');
  const warn = [...w.document.querySelectorAll('#warnings li:not(.note)')].map(l => l.textContent);
  console.log(it.id, '|', $('#stats').textContent.replace(/\s+/g, ' ').slice(0, 140), warn.length ? '| WARN ' + warn.join(' / ') : '');
  if (!svg) { bad.push(it.id); continue; }
  const png = new Resvg(svg.outerHTML, { fitTo: { mode: 'width', value: 320 }, font: { loadSystemFonts: true } }).render().asPng();
  await writeFile(outDir + it.id + '.png', png); n++;
}
console.log('made', n, 'missing', bad, 'errors', errs.slice(0, 10));
process.exit(0);
