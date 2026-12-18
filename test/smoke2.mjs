// Clicks through the new parts of the page in jsdom: quick bar, languages, DXF, test card, star signs.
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
await import(pathToFileURL(pub + 'app.js').href);
const $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
const wait = ms => new Promise(r => setTimeout(r, ms));
await wait(3000);
const ok = (c, m) => { if (!c) { errs.push('FAIL ' + m); } else console.log('ok', m); };
for (const b of $$('#quick button[data-group]')) {
  b.click(); await wait(10);
  const tabs = $$('#galTabs .gtab').map(t => t.dataset.g);
  ok(tabs.length > 0 && $$('#galBody .gtile').length > 0, `quick ${b.dataset.group}: ${tabs.join(',')}`);
}
$('#galClose').click();
// languages
const lang = $('#projLang') || $('#lang');
for (const L of ['ar', 'ku', 'syr', 'tr', 'fr', 'en']) {
  lang.value = L; lang.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(5);
  ok($('#projFont1').options.length > 0, `fonts for ${L}: ${$('#projFont1').options.length}`);
}
// each new project builds
const setv = (id, v) => { const el = $('#' + id); el.value = v; el.dispatchEvent(new w.Event('change', { bubbles: true })); };
for (const [proj, extra] of [['box', { boxStyle: 'drawer' }], ['flexbox', { flexShape: 'letter', flexLetter: 'A' }], ['keychain', { keyStyle: 'cutname' }], ['starsign', { starHow: 'alone' }], ['tissue', { tisStyle: 'napkin' }], ['birth', { birthDate: '2015-08-01' }], ['xorn', { xornStyle: 'nameband' }], ['xorn', { xornStyle: 'family', xornLine1: 'The Andraws', xornLine2: '2026' }], ['xorn', { xornStyle: 'scene', xornScene: 'nativity', xornNames: 'Sandy' }], ['tree2', { tree2Style: 'words' }], ['figure', { figKind: 'santaStand', figName: 'Noah' }], ['stand', { standStyle: 'couple', standWords: 'Saleem & Maria' }], ['stand', { standStyle: 'doves', standUse: 'napkin' }], ['cross', { crossStyle: 'word', crossHow: 'stand', crossName: 'Sandy' }], ['wedding', { wedStyle: 'hearts' }], ['wedding', { wedStyle: 'ramadan' }], ['xmas3d', { x3Kind: 'nameflake', x3Name: 'Emma' }], ['gift', { giftKind: 'ringcal', giftLang: 'ar' }], ['gift', { giftKind: 'basket' }]]) {
  $$('[data-src="project"]')[0]?.click();
  setv('project', proj); for (const [k, v] of Object.entries(extra)) setv(k, v);
  if (proj === 'birth') { $('#birthStars').checked = true; setv('birthStars', true); $('#birthStars').checked = true; setv('birthName', 'Sandy'); }
  const before = $('#stats').textContent;
  for (let i = 0; i < 200 && $('#stats').textContent === before; i++) await wait(100);
  await wait(300);
  ok(!/could not|Type at least/.test($('#stats').textContent + ($('#msg')?.textContent || '')), `${proj}: ${$('#stats').textContent.slice(0, 90)}`);
}
// the new pictures are in the picture lists, under their own headings
const groups = [...$('#ornMotif').querySelectorAll('optgroup')].map(g => g.label);
ok(groups.includes('Christmas scenes and figures') && groups.includes('Weddings and occasions'), 'new picture groups: ' + groups.length);
ok(['Faith: crosses and scenes', 'Weddings, gifts and Ramadan', 'Christmas 3D builds', 'Gifts and calendars'].every(g => groups.includes(g)), 'faith, wedding, 3D and gift picture groups');
ok($('#quick [data-group="faith"]'), 'Faith button on the first screen');
ok($('#ornMotif').querySelector('option[value="xNativity"]') && $('#ornMotif').querySelector('option[value="twodoves"]'), 'nativity and doves pictures listed');
// a gallery design opens the new project
for (const id of ['xorn', 'tree2', 'stands', 'crosses', 'crosses2', 'weddings', 'ramadan2', 'xmas3d', 'gifts', 'calendars']) {
  $('#openGallery').click(); await wait(10);
  const tab = $(`#galTabs .gtab[data-g="${id}"]`); ok(tab, 'gallery section ' + id); if (!tab) continue;
  tab.click(); await wait(10);
  const tiles = $$('#galBody .gtile'); ok(tiles.length >= 3, `${id}: ${tiles.length} designs`);
  tiles[0].click(); await wait(10);
  ok(['xorn', 'tree2', 'figure', 'stand', 'cross', 'wedding', 'xmas3d', 'gift'].includes($('#project').value), `${id} opens project ${$('#project').value}`);
}
// place cards, tags and bookmarks: one build, and its gallery section opens the project
{
  $$('[data-src="project"]')[0]?.click(); setv('project', 'tags2'); setv('tg2Kind', 'plate'); setv('tg2Names', 'Saleem\nسليم');
  const before = $('#stats').textContent;
  for (let i = 0; i < 200 && $('#stats').textContent === before; i++) await wait(100);
  await wait(300);
  ok(/desk name plates/.test($('#stats').textContent), `tags2: ${$('#stats').textContent.slice(0, 90)}`);
  $('#openGallery').click(); await wait(10);
  const tab = $('#galTabs .gtab[data-g="tags2"]'); ok(tab, 'gallery section tags2');
  if (tab) { tab.click(); await wait(10); const tiles = $$('#galBody .gtile'); ok(tiles.length >= 9, `tags2: ${tiles.length} designs`); tiles[1].click(); await wait(10); ok($('#project').value === 'tags2' && $('#tg2Frame').value === 'arch', 'tags2 design opens with its shape'); }
}
// party toppers and occasion signs: builds, its pictures and its gallery sections
for (const [kind, extra] of [['eid', {}], ['cupcakes', { ev2Theme: 'tooth' }], ['ramadancount', {}]]) {
  $$('[data-src="project"]')[0]?.click();
  setv('project', 'events2'); setv('ev2Kind', kind); for (const [k, v] of Object.entries(extra)) setv(k, v);
  const before = $('#stats').textContent;
  for (let i = 0; i < 200 && $('#stats').textContent === before; i++) await wait(100);
  await wait(300);
  ok(!/could not|Type at least/.test($('#stats').textContent + ($('#msg')?.textContent || '')) && /mm/.test($('#stats').textContent), `events2 ${kind}: ${$('#stats').textContent.slice(0, 90)}`);
}
ok([...$('#ornMotif').querySelectorAll('optgroup')].some(g => g.label === 'Party and occasion pictures') && $('#ornMotif').querySelector('option[value="ev2Stork"]'), 'party pictures listed');
for (const id of ['toppers', 'baby', 'dental2']) {
  $('#openGallery').click(); await wait(10);
  const tab = $(`#galTabs .gtab[data-g="${id}"]`); ok(tab, 'gallery section ' + id); if (!tab) continue;
  tab.click(); await wait(10);
  const tiles = $$('#galBody .gtile'); ok(tiles.length >= 6, `${id}: ${tiles.length} designs`);
  tiles[tiles.length - 1].click(); await wait(10);
  ok($('#project').value === 'events2' && $('#ev2Use').value, `${id} opens project ${$('#project').value} (${$('#ev2Kind').value}, ${$('#ev2Use').value})`);
}
// stands, lanterns and plaques: builds, and both gallery sections open the project
for (const [kind, re] of [['chalice', /chalice stand/], ['lantern', /lantern/], ['medallions', /plaque/], ['napkin', /napkin box/]]) {
  $$('[data-src="project"]')[0]?.click();
  setv('project', 'decor'); setv('decKind', kind);
  const before = $('#stats').textContent;
  for (let i = 0; i < 200 && $('#stats').textContent === before; i++) await wait(100);
  await wait(300);
  ok(re.test($('#stats').textContent), `decor ${kind}: ${$('#stats').textContent.slice(0, 90)}`);
}
for (const id of ['decor', 'islamic']) {
  $('#openGallery').click(); await wait(10);
  const tab = $(`#galTabs .gtab[data-g="${id}"]`); ok(tab, 'gallery section ' + id); if (!tab) continue;
  tab.click(); await wait(10);
  const tiles = $$('#galBody .gtile'); ok(tiles.length >= 5, `${id}: ${tiles.length} designs`);
  tiles[tiles.length - 1].click(); await wait(10);
  ok($('#project').value === 'decor' && $('#decKind').value, `${id} opens project ${$('#project').value} (${$('#decKind').value})`);
}
// love and weddings: builds, its section and its first-screen tile
for (const [kind, extra] of [['calplate', {}], ['necklace', { loveAccent: 'crown' }], ['infinity', {}], ['valtags', {}]]) {
  $$('[data-src="project"]')[0]?.click();
  setv('project', 'love'); setv('loveKind', kind); for (const [k, v] of Object.entries(extra)) setv(k, v);
  const before = $('#stats').textContent;
  for (let i = 0; i < 200 && $('#stats').textContent === before; i++) await wait(100);
  await wait(300);
  ok(!/could not|Type at least/.test($('#stats').textContent + ($('#msg')?.textContent || '')) && /mm/.test($('#stats').textContent), `love ${kind}: ${$('#stats').textContent.slice(0, 90)}`);
}
ok($('.quick button[data-group="love"]'), 'Love tile on the first screen');
{
  $('#openGallery').click(); await wait(10);
  const tab = $('#galTabs .gtab[data-g="love"]'); ok(tab, 'gallery section love');
  if (tab) { tab.click(); await wait(10); const tiles = $$('#galBody .gtile'); ok(tiles.length >= 14, `love: ${tiles.length} designs`); tiles[2].click(); await wait(10); ok($('#project').value === 'love' && $('#loveKind').value === 'infinity' && $('#loveUse').value === 'pendant', `love design opens (${$('#loveKind').value}, ${$('#loveUse').value})`); }
}
// logos and monograms: builds, quick-bar group and gallery sections
for (const [kind, extra] of [['logo', { lgShape: 'ring', lgHow: 'cutout' }], ['split', {}], ['heart', {}]]) {
  $$('[data-src="project"]')[0]?.click();
  setv('project', 'logos'); setv('lgKind', kind); for (const [k, v] of Object.entries(extra)) setv(k, v);
  const before = $('#stats').textContent;
  for (let i = 0; i < 200 && $('#stats').textContent === before; i++) await wait(100);
  await wait(300);
  ok(/mm/.test($('#stats').textContent) && !/could not/.test($('#stats').textContent), `logos ${kind}: ${$('#stats').textContent.slice(0, 90)}`);
}
ok($('#quick button[data-group="logos"]'), 'Logos tile on the quick bar');
for (const id of ['logos', 'monograms']) {
  $('#openGallery').click(); await wait(10);
  const tab = $(`#galTabs .gtab[data-g="${id}"]`); ok(tab, 'gallery section ' + id); if (!tab) continue;
  tab.click(); await wait(10);
  const tiles = $$('#galBody .gtile'); ok(tiles.length >= 7, `${id}: ${tiles.length} designs`);
  tiles[tiles.length - 1].click(); await wait(10);
  ok($('#project').value === 'logos', `${id} opens ${$('#lgKind').value}`);
}
// maps: one build, the Maps tile opens its section, a design opens the project
{
  $$('[data-src="project"]')[0]?.click(); setv('project', 'maps'); setv('mapRegion', 'kurdistan'); setv('mapStyle', 'highlight'); setv('mapHighlight', 'duhok');
  const before = $('#stats').textContent;
  for (let i = 0; i < 300 && $('#stats').textContent === before; i++) await wait(100);
  await wait(300);
  ok(/Kurdistan Region/.test($('#stats').textContent), `maps: ${$('#stats').textContent.slice(0, 90)}`);
  ok($('#mapPattern').closest('[data-map]').hidden && !$('#mapHighlight').closest('[data-map]').hidden, 'maps: only the fields of the style show');
  const tile = $('#quick button[data-group="maps"]'); ok(tile, 'Maps tile');
  if (tile) { tile.click(); await wait(20); const tab = $('#galTabs .gtab[data-g="maps"]'); ok(tab && tab.classList.contains('active'), 'Maps tile opens the maps section');
    const tiles = $$('#galBody .gtile'); ok(tiles.length >= 10, `maps: ${tiles.length} designs`);
    const b2 = $('#stats').textContent; tiles[4]?.click(); await wait(10); ok($('#project').value === 'maps' && $('#mapRegion').value === 'iraq', 'a map design opens the maps project');
    for (let i = 0; i < 300 && $('#stats').textContent === b2; i++) await wait(100); await wait(300); }
  // end on a small map so the laser files below stay quick
  { const b3 = $('#stats').textContent; setv('mapRegion', 'halabja'); setv('mapStyle', 'cut'); setv('mapSize', '60');
    for (let i = 0; i < 300 && $('#stats').textContent === b3; i++) await wait(100); await wait(300); }
}
// keychains: name on a raised outline, big letter with the name, family photo
{
  const built = async () => { const b = $('#stats').textContent + $('#warnings').textContent; for (let i = 0; i < 300 && $('#stats').textContent + $('#warnings').textContent === b; i++) await wait(100); await wait(300); };
  setv('project', 'keychain'); $('#keyNames').value = 'Emily\nسليم'; setv('keyW', '70'); setv('keyStyle', 'outline'); await built();
  ok(/2<\/b> keychains/.test($('#stats').innerHTML) || /2 keychains/.test($('#stats').textContent), 'outline keychains: ' + $('#stats').textContent.slice(0, 80));
  ok(!$('#keyOff').closest('label').hidden && $('#keyMotif').closest('label').hidden, 'outline keychains: only their fields show');
  setv('keyStyle', 'outline1'); await built(); ok(/keychain/.test($('#stats').textContent), 'one-piece outline keychains');
  $('#keyNames').value = 'B Bailey\nV Violet'; setv('keyW', '60'); setv('keyStyle', 'letter'); await built();
  ok(/2 keychains, about 60 mm tall/.test($('#stats').textContent), 'big letter keychains: ' + $('#stats').textContent.slice(0, 80));
  ok(!$('#keyLetterFont').closest('label').hidden, 'big letter: letter font shows');
  setv('keyStyle', 'photo'); await built();
  ok(/photo/i.test($('#warnings').textContent + $('#stats').textContent + $('#preview').textContent), 'photo keychain: built or a friendly note: ' + ($('#warnings').textContent + $('#stats').textContent + $('#preview').textContent).slice(0, 100));
  setv('keyStyle', 'engrave'); $('#keyNames').value = 'Sandy'; await built();
}
// family tree panel: builds, its gallery section and the quick-bar groups
for (const [shape, extra] of [['round', {}], ['heart', { ftNameHow: 'engrave', ftStand: 'hang' }]]) {
  $$('[data-src="project"]')[0]?.click();
  setv('project', 'famtree'); setv('ftShape', shape); for (const [k, v] of Object.entries(extra)) setv(k, v);
  const before = $('#stats').textContent;
  for (let i = 0; i < 300 && $('#stats').textContent === before; i++) await wait(100);
  await wait(300);
  ok(!/could not|Type at least/.test($('#stats').textContent + ($('#msg')?.textContent || '')) && /family tree/.test($('#stats').textContent), `family tree ${shape}: ${$('#stats').textContent.slice(0, 90)}`);
}
{
  $('#openGallery').click(); await wait(10);
  const tab = $('#galTabs .gtab[data-g="famtree"]'); ok(tab, 'gallery section famtree');
  if (tab) { tab.click(); await wait(10); const tiles = $$('#galBody .gtile'); ok(tiles.length >= 6, `famtree: ${tiles.length} designs`); tiles[1].click(); await wait(10); ok($('#project').value === 'famtree' && $('#ftShape').value === 'heart', `family tree design opens (${$('#ftShape').value})`); }
}
// laser files
setv('lzMaterial', 'mdf3'); ok($('#lzCutF').value == '300', 'material sets cut speed');
setv('lzAnchor', 'c'); setv('lzTabs', '2');
const n0 = saved.length;
$('#saveDxf').click(); await wait(800); ok(saved.length > n0, 'DXF saved');
$('#saveGcode').click(); await wait(800); ok(saved.length > n0 + 1, 'G-code saved');
$('#lzTest').click(); await wait(800); $('#lzFocus').click(); await wait(800);
ok(saved.length >= n0 + 4, 'test card and focus test saved ' + (saved.length - n0));
// put my picture in it: a frame and an ornament take a picture (jsdom has no canvas, so a small fake one draws a dark disc)
{
  const fakeCtx = { fillRect() {}, drawImage() {}, putImageData() {}, imageSmoothingEnabled: true,
    getImageData: (x, y, W, H) => { const d = new Uint8ClampedArray(W * H * 4).fill(255); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (Math.hypot(i - W / 2, j - H / 2) < Math.min(W, H) * 0.35) { const k = 4 * (j * W + i); d[k] = d[k + 1] = d[k + 2] = 40; } return { data: d }; } };
  w.HTMLCanvasElement.prototype.getContext = () => fakeCtx; w.URL.revokeObjectURL = () => {};
  globalThis.Image = class { set src(v) { this._s = v; this.naturalWidth = 160; this.naturalHeight = 120; setTimeout(() => this.onload?.(), 0); } get src() { return this._s; } };
  const built = async () => { const before = $('#warnings').textContent + $('#stats').textContent; for (let i = 0; i < 200 && $('#warnings').textContent + $('#stats').textContent === before; i++) await wait(100); await wait(300); };
  $$('[data-src="project"]')[0]?.click(); setv('project', 'frame'); await built();
  ok(!$('#reuseDesign').disabled, 'Use in a new design is on');
  $('#mergeBox').open = true; $('#mergeUseDesign').click(); await built();
  ok($('#mergeOn').checked && /My design/.test($('#mergeName').textContent), 'the design on screen became the picture');
  ok(/shows through the window/.test($('#warnings').textContent), 'frame: picture engraved on the back: ' + $('#warnings').textContent.slice(0, 120));
  setv('project', 'ornament'); setv('mergeMode', 'cut'); await built();
  ok(/light parts of your picture are cut out/.test($('#warnings').textContent), 'ornament: picture cut in');
  $('#mergeText').value = 'Sandy'; setv('mergeMode', 'shape'); await built();
  ok(/outline of your picture/.test($('#warnings').textContent), 'ornament: picture outline is the shape');
  $('#mergeOn').checked = false; setv('mergeMode', 'engrave'); await built();
  setv('project', 'keychain'); $('#keyNames').value = ''; setv('keyStyle', 'photo'); await built();
  ok(/Family photo keychain/.test($('#stats').textContent) && /outline of the people/.test($('#warnings').textContent), 'photo keychain from the picture: ' + ($('#stats').textContent + ' ' + $('#warnings').textContent).slice(0, 120));
  setv('keyStyle', 'engrave'); $('#keyNames').value = 'Sandy'; await built();
}
// photo puzzle in a frame and photo standee (no photo loaded in jsdom: a sample drawing and a friendly note)
{
  const built = async () => { const before = $('#warnings').textContent + $('#stats').textContent; for (let i = 0; i < 300 && $('#warnings').textContent + $('#stats').textContent === before; i++) await wait(100); await wait(300); };
  $$('[data-src="project"]')[0]?.click(); setv('project', 'photo2'); setv('ph2Kind', 'puzzle'); await built();
  ok(/Photo puzzle/.test($('#stats').textContent), 'photo puzzle builds: ' + $('#stats').textContent.slice(0, 80));
  ok(!$('[data-ph2="puzzle"]').hidden && $('[data-ph2="standee"]').hidden, 'puzzle fields shown');
  setv('ph2Kind', 'standee'); setv('ph2Scene', 'castle'); await built();
  ok(/standee/.test($('#stats').textContent), 'photo standee builds: ' + $('#stats').textContent.slice(0, 80));
  ok($('[data-ph2="puzzle"]').hidden && !$('[data-ph2="standee"]').hidden, 'standee fields shown');
}
console.log(errs.length ? 'ERRORS\n' + errs.join('\n') : 'smoke2: all good');
process.exit(errs.length ? 1 : 0);
