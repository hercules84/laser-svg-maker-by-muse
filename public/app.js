// Laser SVG Maker — page logic. Heavy work runs in build-worker.js; text is shaped here with HarfBuzz.
import { chooseRes, withDefaults } from './core/pipeline.js';
import { FONTS, LANGS, fontsFor, detectLang, initText, moveD, bboxOf } from './core/text.js';
import { boxGen, BOX_STYLES, BOX_FRONTS, BOX_SIZES, BOX_GRIDS, BOX_POCKETS } from './core/boxes2.js';
import { jewelGen, JEWEL_STYLES, JEWEL_LIDS, JEWEL_SIZES, JEWEL_MIRRORS, JEWEL_MIRROR_SIZES } from './core/jewel.js';
import { FLEX_SHAPES, flexShape, outlineFromDs, flexBox, ptsToD, pointIn } from './core/flex.js';
import { TISSUE_STYLES, TISSUE_PATTERNS, TISSUE_THEMES, TISSUE_ANIMALS, tissueBox2 } from './core/tissue2.js';
import { CONSTELLATIONS, CONSTELLATION_KEYS, constellationArt } from './core/stars.js';
import { MATERIALS, toDXF, toGcodePlus, testGrid, focusTest, fitTest, kerfTest, jobStats } from './core/laserjob.js';
import { copiesResult, splitResult, fitCount } from './core/bedtools.js';
import { importAny } from './core/importers.js';
import { XORN_STYLES, XORN_SCENES, XORN_TOPS, XMAS_MOTIFS, xornParts } from './core/xmas.js';
import { TREE2_STYLES, TREE2_STANDS, TREE2_DEFAULTS, FIGURES, XTREE_MOTIFS, tree2Parts, figureParts } from './core/xtrees.js';
import { STAND_STYLES, STAND_USES, XSTAND_MOTIFS, standParts } from './core/xstands.js';
import { LOGO_KINDS, LOGO_DEFAULTS, LOGO_SHAPES, LOGO_SYMBOLS, LOGO_HOW, LOGO_MOTIFS, LOGO_GROUP, BADGE_SHAPES, BADGE_STRIPES, BADGE_BALLS, BADGE_HOW, logosParts } from './core/logos.js';
import { outlineKey, letterKey, photoKey, letterLine } from './core/keys2.js';
import { TAGS2_KINDS, TAGS2_DEFAULTS, TAGS2_FRAMES, TAGS2_HOW, TAGS2_PATTERNS, TAGS2_ANIMALS, TAGS2_SHAPES, TAGS2_MOTIFS, TAGS2_GROUP, tags2Parts } from './core/tags2.js';
import { CROSS_STYLES, CROSS_HOW, CROSS_MOTIFS, crossParts } from './core/crosses.js';
import { DECOR_KINDS, DECOR_HOW, DECOR_PIECES, DECOR_DEFAULTS, decorParts } from './core/decor.js';
import { WED_STYLES, WED_USES, WED_MOTIFS, weddingParts } from './core/weddings.js';
import { EV2_KINDS, EV2_USES, EV2_TYPE_USES, EV2_THEMES, EV2_MOTIFS, EV2_GROUP, events2Parts } from './core/events2.js';
import { FAMTREE_SHAPES, FAMTREE_STYLES, FAMTREE_NAMEHOW, FAMTREE_STANDS, FAMTREE_KINDS, FAMTREE_PETS, famtreeParts } from './core/famtree.js';
import { trayParts } from './core/tray.js';
import { mechParts } from './core/mech.js';
import { RULER_THEMES, RULER_LENGTHS, RULER_LAYERS, rulerParts } from './core/rulers.js';
import { CV_STYLES, CV_PRESETS, CV_PATTERNS, CV_SIDES, CV_REFHOW, CV_HOLES, crossverseParts } from './core/crossverse.js';
import { WORDCROSS_LAYOUTS, WORDCROSS_REFS, WORDCROSS_ENDS, WORDCROSS_SIDES, wordcrossParts } from './core/wordcross.js';
import { TEXTCROSS_STYLES, TEXTCROSS_PRESETS, TEXTCROSS_HOW, TEXTCROSS_EDGES, TEXTCROSS_FONTS, textcrossParts } from './core/textcross.js';
import { QR_WHAT, QR_KINDS, QR_LEVELS, QR_LOOKS, QR_DEFAULT_SIZE, qrContent, qrPieces } from './core/qrcode.js';
import { TREESTAND_NAMEHOW, TREESTAND_BASES, TREESTAND_FAMILY, TREESTAND_FOOT, TREESTAND_LEAVES, treestandParts } from './core/treestand.js';
import { HEARTTREE_BASES, HEARTTREE_USES, hearttreeParts } from './core/hearttree.js';
import { OF_DESIGNS, OF_DECO, OF_WORDS, OF_SIZE, officeParts } from './core/office.js';
import { ST_SHAPES, ST_PROFILES, WF_FORMS, stackParts, waffleParts } from './core/luban.js';
import { MK_KINDS, MK_SHAPES, MK_STYLES, MK_PICS, MK_LANGS, MK_WORDS, MK_SIZE, makerParts } from './core/makers.js';
import { KS_DESIGNS, KS_NAMEHOW, KS_FRAMES, KS_POSES, KS_BASES, KS_WORDS, keepsakeParts } from './core/keepsakes.js';
import { WF_KINDS, WF_SHAPES, WF_LAYERS, WF_STANDS, WF_TEXTHOW, WF_DEFAULTS, wordframeParts } from './core/wordframe.js';
import { WALLART_KINDS, WALLART_HANG, WALLART_SIZES, wallartParts } from './core/wallart.js';
import { CAL2_KINDS, CAL2_THEMES, CAL2_SCENES, CAL2_WEEKS, CAL2_LAYOUTS, CAL2_USES, CAL2_DIGITS, CAL2_SLIDES, CAL2_PEGS, CAL2_LANGS, cal2Parts } from './core/cal2.js';
import { LOVE_KINDS, LOVE_USES, LOVE_TYPE_USES, LOVE_ACCENTS, LOVE_LANGS, LOVE_MOTIFS, LOVE_GROUP, loveParts } from './core/love.js';
import { XMAS2_KINDS, XMAS2_DEFAULTS, XMAS2_PATTERNS, XMAS2_MOTIFS, xmas2Parts } from './core/xmas2.js';
import { XMAS3_KINDS, XMAS3_DEFAULTS, XMAS3_SCENES, XMAS3_MOUNTS, xmas3Parts } from './core/xmas3.js';
import { XMAS4_KINDS, XMAS4_DEFAULTS, XMAS4_SCENES, XMAS4_ROOFS, XMAS4_SIDES, xmas4Parts } from './core/xmas4.js';
import { XMAS5_KINDS, XMAS5_DEFAULTS, XMAS5_PATTERNS, XMAS5_RINGS, XMAS5_TOPS, xmas5Parts } from './core/xmas5.js';
import { XFLAT_KINDS, XFLAT_DEFAULTS, XFLAT_STYLES, XFLAT_HOWS, xflatParts } from './core/xflat.js';
import { GIFT_KINDS, GIFT_MOTIFS, CAL_LANGS, giftParts } from './core/gifts.js';
import { PH2_KINDS, PH2_STYLES, PH2_BORDERS, PH2_SCENES, photo2Parts } from './core/photo2.js';
import { toneArt } from './core/tones.js';
import { build } from './core/pipeline.js';
import { MOTIFS, GROUPS } from './core/motifs.js';
import { importSVG, shapeThumb } from './core/svgimport.js';
import { VECTOR_STYLES } from './core/tones.js';
import * as T from './core/templates.js';
import { circleD, roundRectD, parsePath, transformCmds, cmdsToD } from './core/geom.js';
import { finishedLook, pictureToPNG, COPYRIGHT } from './core/finished.js';
import { mergePicture, designDrawing } from './core/merge.js';
import { MACHINES, sheetJob, toLightBurn, toGcode, frameGcode } from './core/machine.js';
import { signOf, SIGN_NAMES } from './core/motifs2.js';
import * as F from './core/frames.js';
import { MAP_REGIONS, MAP_STYLES, MAP_PLAQUES, MAP_PATTERNS, MAP_HIGHLIGHTS, MAP_CITY_KEYS, mapsParts } from './core/maps.js';
import { illusionArt } from './core/illusion.js';
import { GALLERY, FRESH_IDS } from './core/gallery.js';
import { makeZoom } from './core/zoom.js';
import { requestUsbSerialPort, useWebUsb } from './core/usb-serial.js';
import { startI18n, english, tr } from './core/i18n.js';
import { setDriveConfig, driveReady, disconnectDrive, saveToDrive, pickFromDrive } from './core/drive.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const BASE = new URL('.', import.meta.url).href;

const EMPTY_HTML = document.getElementById('empty')?.outerHTML || '';
const state = {
  src: 'text', mode: 'engrave', view: 'wood', sheet: 0,
  img: null, imgName: 'picture', imgId: 0,
  ideaImg: null, ideaId: 0,
  result: null, reqId: 0, grayCache: null, ai: false,
};

// ---------- persistence ----------
// Nothing personal stays on the device after the app or page is closed: everything is kept in
// sessionStorage (gone when the tab or app closes), and anything an older version left in
// localStorage is wiped at start.
try { localStorage.clear(); } catch { /* blocked: nothing kept there anyway */ }
const store = {
  getItem(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
  setItem(k, v) { sessionStorage.setItem(k, v); },
  removeItem(k) { try { sessionStorage.removeItem(k); } catch {} },
};
const SAVE_KEY = 'laser-svg-maker-v1';
const saved = (() => { try { return JSON.parse(store.getItem(SAVE_KEY) || '{}'); } catch { return {}; } })();
function persist() {
  try {
    const vals = {};
    $$('#panel input, #panel select, #panel textarea').forEach(el => { if (el.id && el.type !== 'file') vals[el.id] = el.type === 'checkbox' ? el.checked : el.value; });
    store.setItem(SAVE_KEY, JSON.stringify({ vals, src: state.src, mode: state.mode, lines: getLines() }));
  } catch { /* private mode */ }
}

// ---------- text lines ----------
// Fonts: every one is free (open licence). The Language menus show only the fonts that have all its letters.
const FONT_GROUPS = { Syrc: 'Sureth', Arab: 'Arabic and Kurdish', Latn: 'English and other Latin letters' };
const fontOpts = lang => {
  const keys = lang ? fontsFor(lang) : Object.keys(FONTS);
  return Object.entries(FONT_GROUPS).map(([sc, g]) => { const o = keys.filter(k => FONTS[k].script === sc); return o.length ? `<optgroup label="${g}">${o.map(k => `<option value="${k}">${FONTS[k].label}</option>`).join('')}</optgroup>` : ''; }).join('');
};
const fontOptions = fontOpts('');
const langOptions = '<option value="">All languages</option>' + Object.entries(LANGS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
// Put a font list in a select, keep its font if the language has it, otherwise take the language's first font.
function setFontList(sel, lang, want = sel.value) {
  sel.innerHTML = fontOpts(lang);
  sel.value = [...sel.options].some(o => o.value === want) ? want : sel.options[0]?.value;
}
// When the words typed are in another language than the font has letters for, switch to a font that has them.
function matchFont(sel, text) {
  if (!text.trim()) return;
  const l = detectLang(text), ok = fontsFor(l);
  if (ok.includes(sel.value)) return;
  if (![...sel.options].some(o => o.value === ok[0])) sel.innerHTML = fontOptions;
  sel.value = ok[0];
}
function addLine(text = '', font = 'syriac', size = 100) {
  const node = $('#lineTpl').content.firstElementChild.cloneNode(true);
  const lang = document.getElementById('lang')?.value || '';
  $('.ltext', node).value = text; setFontList($('.lfont', node), lang, font); $('.lsize', node).value = size;
  if (!lang && !$('.lfont', node).value) $('.lfont', node).value = font;
  $('.ldel', node).onclick = () => { node.remove(); changed(); };
  $('.lfontpick', node).onclick = () => openFontPicker($('.lfont', node), $('.ltext', node).value);
  $('.ltext', node).addEventListener('input', () => matchFont($('.lfont', node), $('.ltext', node).value));
  node.addEventListener('input', changed); node.addEventListener('change', changed);
  $('#lines').append(node);
}
function getLines() {
  return $$('#lines .line').map(n => ({ text: $('.ltext', n).value, font: $('.lfont', n).value, size: +$('.lsize', n).value || 100 }));
}
function setLines(lines) { $('#lines').innerHTML = ''; lines.forEach(l => addLine(l.text, l.font, l.size)); }
$('#addLine').onclick = () => { addLine('', 'lobster', 50); changed(); };
$('#exAlqosh').onclick = () => { setLines([{ text: 'ܐܠܩܘܫ', font: 'syriac', size: 100 }, { text: 'Alqosh', font: 'lobster', size: 50 }]); changed(); };
$('#exMar').onclick = () => { setLines([{ text: 'ܡܪܝ ܐܝܬܐܠܗܐ', font: 'syriac', size: 100 }, { text: 'Mar Eth Alaha', font: 'alfa', size: 40 }]); $('#motif').value = 'eastcross'; $('#motifPos').value = 'above'; changed(); };

// ---------- shapes: ready-made ones and "My SVG files" kept until the app is closed ----------
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const SVG_KEY = 'laser-svg-maker-svgs';
const mySvgs = () => { try { return JSON.parse(store.getItem(SVG_KEY) || '[]'); } catch { return []; } };
let libVer = 0; // goes up whenever My SVG files change, so a remembered design that used them is made again
function saveSvgs(list) { libVer++; try { store.setItem(SVG_KEY, JSON.stringify(list)); return true; } catch { return false; } }
function registerMine() {
  libVer++;
  for (const k of Object.keys(MOTIFS)) if (k.startsWith('my:')) delete MOTIFS[k];
  for (const s of mySvgs()) MOTIFS['my:' + s.id] = { label: s.name, group: 'mine', d: s.d };
}
const motifSelects = () => [$('#motif'), ...$$('.motif-list')];
function fillMotifSelects() {
  const by = {};
  for (const [k, m] of Object.entries(MOTIFS)) (by[m.group] ??= []).push(`<option value="${esc(k)}">${esc(m.label)}</option>`);
  const html = '<option value="">None</option>' + Object.entries(GROUPS).filter(([g]) => by[g]).map(([g, l]) => `<optgroup label="${l}">${by[g].join('')}</optgroup>`).join('');
  for (const el of motifSelects()) { const v = el.value; el.innerHTML = html; el.value = MOTIFS[v] ? v : ''; }
}
// the twelve star signs drawn as their stars, joined by lines strong enough to cut
GROUPS.starsky = 'Star signs as their stars';
// Christmas scenes and figures, wedding and occasion pictures. Copy each entry as it is: some draw only when first used.
GROUPS.christmas2 = 'Christmas scenes and figures';
GROUPS.occasions2 = 'Weddings and occasions';
GROUPS.faith2 = 'Faith: crosses and scenes';
GROUPS.occasions3 = 'Weddings, gifts and Ramadan';
Object.assign(GROUPS, EV2_GROUP);
Object.assign(GROUPS, LOVE_GROUP);
GROUPS.christmas3 = 'Christmas 3D builds';
GROUPS.gifts = 'Gifts and calendars';
Object.assign(GROUPS, TAGS2_GROUP);
Object.assign(GROUPS, LOGO_GROUP);
for (const k of Object.keys(TAGS2_MOTIFS)) if (!MOTIFS[k]) MOTIFS[k] = TAGS2_MOTIFS[k];
for (const k of Object.keys(LOGO_MOTIFS)) if (!MOTIFS[k]) MOTIFS[k] = LOGO_MOTIFS[k];
for (const src of [XMAS_MOTIFS, XTREE_MOTIFS, XSTAND_MOTIFS, CROSS_MOTIFS, WED_MOTIFS, EV2_MOTIFS, LOVE_MOTIFS, XMAS2_MOTIFS, GIFT_MOTIFS]) for (const k of Object.keys(src)) if (!MOTIFS[k]) MOTIFS[k] = src[k];
for (const k of CONSTELLATION_KEYS) MOTIFS['stars:' + k] = { label: `${CONSTELLATIONS[k].label} (stars)`, group: 'starsky', d: constellationArt(k, { w: 100, h: 100, style: 'cut' }).ds };
registerMine();
fillMotifSelects();
for (const el of motifSelects()) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'small ghost pick'; b.textContent = 'Pick by picture';
  b.onclick = e => { e.preventDefault(); openLib(el.id); };
  el.after(b);
}
$$('.font-list').forEach(el => { el.innerHTML = fontOptions; });
$$('.lang-list').forEach(el => { el.innerHTML = langOptions; });
$('#fpLang').innerHTML = langOptions; // the Fonts window filter only, it does not change the design's language
// Each words box and the font that goes with it: the font follows the language typed.
[['projText1', 'projFont1'], ['projText2', 'projFont2'], ['birthName', 'birthFont'], ['tagNames', 'tagFont'], ['keyNames', 'keyFont'], ['tg2Names', 'tg2Font'], ['tg2Line', 'tg2Font2'], ['flexLetter', 'flexFont'], ['xornNames', 'xornNameFont'], ['xornLine1', 'xornNameFont'], ['xornLine2', 'xornLineFont'], ['tree2Words', 'tree2Font'], ['figName', 'figFont'], ['standWords', 'standFont'], ['crossWord1', 'crossFont'], ['crossName', 'crossFont'], ['wedName1', 'wedFont'], ['wedLine', 'wedFont2'], ['x3Name', 'x3Font'], ['x3Words', 'x3Font'], ['giftWords', 'giftFont'], ['giftName', 'giftFont'], ['ph2Names', 'ph2Font'], ['ph2Name', 'ph2Font'], ['ph2Words', 'ph2Font2']]
  .forEach(([t, f]) => document.getElementById(t)?.addEventListener('input', e => matchFont(document.getElementById(f), e.target.value)));
function langChanged(lang) {
  $$('.lang-list').forEach(el => { el.value = lang; });
  $$('select.font-list, #lines .lfont').forEach(sel => setFontList(sel, lang));
  changed();
}
$$('.lang-list').forEach(el => el.addEventListener('change', () => langChanged(el.value)));
const optList = o => Object.entries(o).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
$('#tisStyle').innerHTML = '<option value="classic">Classic cover (finger joints)</option>' + optList(TISSUE_STYLES);
$('#tisPattern').innerHTML = optList(TISSUE_PATTERNS);
$('#tisAnimal').innerHTML = optList(TISSUE_ANIMALS);
$('#tisTheme').innerHTML = optList(TISSUE_THEMES);
$('#boxStyle').innerHTML = optList({ ...BOX_STYLES, ...JEWEL_STYLES }); $('#boxLid').innerHTML = optList(JEWEL_LIDS);
// a jewelry or keepsake box starts at its own inside size when you pick it
$('#boxGrid').innerHTML = optList(BOX_GRIDS); $('#boxPockets').innerHTML = optList(BOX_POCKETS); $('#boxMirror').innerHTML = optList(JEWEL_MIRRORS); $('#boxMirrorSize').innerHTML = optList(JEWEL_MIRROR_SIZES);
$('#boxGrid').value = '3x3'; $('#boxPockets').value = '3x3'; $('#boxMirrorSize').value = 'medium';
$('#boxStyle').addEventListener('change', () => { const z = JEWEL_SIZES[$('#boxStyle').value] || BOX_SIZES[$('#boxStyle').value]; if (z) ['boxL', 'boxW', 'boxH'].forEach((id, i) => { $('#' + id).value = z[i]; }); });
$('#boxFront').innerHTML = optList(BOX_FRONTS);
$('#flexShape').innerHTML = optList(FLEX_SHAPES) + '<option value="letter">A letter or number</option>';
$('#starSign').innerHTML = CONSTELLATION_KEYS.map(k => `<option value="${k}">${CONSTELLATIONS[k].label}</option>`).join('');
$('#xornStyle').innerHTML = optList(XORN_STYLES);
$('#xornScene').innerHTML = optList(XORN_SCENES);
$('#xornTop').innerHTML = optList(XORN_TOPS);
$('#tree2Style').innerHTML = optList(TREE2_STYLES);
$('#tree2Stand').innerHTML = optList(TREE2_STANDS);
$('#figKind').innerHTML = optList(FIGURES);
// place cards, tags and bookmarks (next to the keychains): each kind has its own size and second line
$('#tg2Kind').innerHTML = optList(TAGS2_KINDS);
$('#tg2Frame').innerHTML = optList(TAGS2_FRAMES);
$('#tg2How').innerHTML = optList(TAGS2_HOW);
$('#tg2Shape').innerHTML = optList(TAGS2_SHAPES);
$('#tg2Pattern').innerHTML = optList(TAGS2_PATTERNS);
$('#tg2Animal').innerHTML = optList(TAGS2_ANIMALS);
function tg2KindChanged(keep) {
  const d = TAGS2_DEFAULTS[$('#tg2Kind').value] || TAGS2_DEFAULTS.place, s = $('#tg2Size');
  s.min = d.min; s.max = d.max; $('#tg2SizeLabel').textContent = d.sizeLabel;
  if (!keep) { s.value = d.size; $('#tg2Line').value = d.line; }
}
tg2KindChanged(false);
$('#tg2Kind').addEventListener('change', () => { tg2KindChanged(false); refreshVisibility(); });
// logos and monograms
$('#lgKind').innerHTML = optList(LOGO_KINDS);
$('#lgShape').innerHTML = optList(LOGO_SHAPES);
$('#lgSymbol').innerHTML = optList(LOGO_SYMBOLS);
$('#lgHow').innerHTML = optList(LOGO_HOW);
$('#bdShape').innerHTML = optList(BADGE_SHAPES);
$('#bdStripes').innerHTML = optList(BADGE_STRIPES);
$('#bdBall').innerHTML = optList(BADGE_BALLS);
$('#bdHow').innerHTML = optList(BADGE_HOW);
function lgKindChanged(keep) {
  const d = LOGO_DEFAULTS[$('#lgKind').value] || LOGO_DEFAULTS.logo, s = $('#lgSize');
  s.min = d.min; s.max = d.max; $('#lgSizeLabel').textContent = d.label;
  if (!keep) { s.value = d.size; $('#lgHole').checked = $('#lgKind').value === 'heart'; if ($('#lgKind').value === 'badge') { $('#lgText').value = 'MLF'; $('#lgLine').value = 'MOUNTAIN LIONS FC'; $('#lgLine2').value = '1995'; } }
}
lgKindChanged(false);
$('#lgKind').addEventListener('change', () => { lgKindChanged(false); refreshVisibility(); });
$('#standStyle').innerHTML = optList(STAND_STYLES);
$('#standUse').innerHTML = optList(STAND_USES);
$('#crossStyle').innerHTML = optList(CROSS_STYLES);
$('#crossHow').innerHTML = optList(CROSS_HOW);
// stands, lanterns and plaques: the boxes, their labels and starting words follow the chosen kind
$('#decKind').innerHTML = optList(DECOR_KINDS); $('#decHow').innerHTML = optList(DECOR_HOW); $('#decPieces').innerHTML = optList(DECOR_PIECES);
function setDecFont(v) { const sel = $('#decFont'); if (![...sel.options].some(o => o.value === v)) sel.innerHTML = fontOptions; sel.value = v; }
function decKindChanged(fill) {
  const d = DECOR_DEFAULTS[$('#decKind').value] || DECOR_DEFAULTS.chalice;
  $('#decSizeLabel').textContent = d.sizeLabel;
  for (const i of [1, 2, 3]) { $(`#decText${i}Row`).hidden = !d['t' + i]; $(`#decText${i}Label`).textContent = d['t' + i] || 'Words'; }
  $('#decHint').hidden = !['lantern', 'medallions', 'cartouche', 'trio'].includes($('#decKind').value);
  $('#decSize').max = $('#decKind').value === 'trio' ? 560 : 380;
  if (fill) { $('#decSize').value = d.size; for (const i of [1, 2, 3]) $(`#decText${i}`).value = d['text' + i]; if (d.lines) $('#decLines').value = d.lines; setDecFont(d.font); }
}
setDecFont('cinzel');
$('#wedStyle').innerHTML = optList(WED_STYLES);
$('#ph2Kind').innerHTML = optList(PH2_KINDS); $('#ph2Style').innerHTML = optList(PH2_STYLES); $('#ph2Border').innerHTML = optList(PH2_BORDERS); $('#ph2Scene').innerHTML = optList(PH2_SCENES);
$('#wedUse').innerHTML = optList(WED_USES);
$('#ev2Kind').innerHTML = Object.entries(EV2_KINDS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
$('#ev2Theme').innerHTML = optList(EV2_THEMES);
// party toppers: the uses, fields and starting words follow the chosen kind
function ev2KindChanged(keep) {
  const K = EV2_KINDS[$('#ev2Kind').value] || EV2_KINDS.birthday, u = $('#ev2Use'), uv = u.value, uses = EV2_TYPE_USES[K.type];
  u.innerHTML = uses.map(k => `<option value="${k}">${EV2_USES[k]}</option>`).join(''); u.value = uses.includes(uv) ? uv : uses[0];
  if (!keep) { $('#ev2Line1').value = K.line1 || ''; $('#ev2Name').value = K.name || ''; $('#ev2Number').value = K.number || ''; $('#ev2W').value = K.W; }
  const pick = K.type === 'picks', show = (id, on) => { document.getElementById(id).closest('label').hidden = !on; };
  show('ev2Line1', !pick); show('ev2Name', !pick && !['newyear', 'toothclock', 'ramadancount'].includes($('#ev2Kind').value)); show('ev2Number', 'number' in K);
  show('ev2Theme', pick); show('ev2List', pick); show('ev2Use', uses.length > 1);
  $('#ev2NumberLabel').textContent = K.type === 'house' ? 'Hooks' : K.type === 'countdown' ? 'Days' : 'Number or year';
  $('#ev2WLabel').textContent = pick ? 'Pick width (mm)' : K.type === 'box' ? 'Box width (mm)' : 'Width (mm)';
}
// love and weddings: the uses, fields and starting words follow the chosen kind
$('#loveKind').innerHTML = Object.entries(LOVE_KINDS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
$('#loveAccent').innerHTML = optList(LOVE_ACCENTS);
$('#loveLang').innerHTML = optList(LOVE_LANGS);
function loveKindChanged(keep) {
  const K = LOVE_KINDS[$('#loveKind').value] || LOVE_KINDS.calplate, u = $('#loveUse'), uv = u.value, uses = LOVE_TYPE_USES[K.type];
  u.innerHTML = uses.map(k => `<option value="${k}">${LOVE_USES[k]}</option>`).join(''); u.value = uses.includes(uv) ? uv : uses[0];
  if (!keep) { $('#loveName1').value = K.name1 || ''; $('#loveName2').value = K.name2 || ''; $('#loveJoiner').value = K.joiner || ''; $('#loveDate').value = K.date || ''; $('#loveLine').value = K.line || ''; $('#loveList').value = K.list || ''; $('#loveW').value = K.W; $('#loveInitial').value = K.initial || ''; $('#loveTime').value = K.time || ''; $('#loveDateText').value = ''; }
  const ty = K.type, show = (id, on) => { document.getElementById(id).closest('label').hidden = !on; };
  show('loveName1', ty !== 'tags'); show('loveName2', ['calplate', 'clockplaque', 'infinity', 'heartnames', 'doublehearts', 'photoheart'].includes(ty));
  show('loveJoiner', ['calplate', 'heartnames', 'photoheart'].includes(ty)); show('loveDate', ['calplate', 'clockplaque', 'infinity', 'heartnames', 'photoheart'].includes(ty));
  show('loveLine', ['calplate', 'clockplaque', 'word'].includes(ty)); for (const id of ['loveBig', 'loveTime', 'loveDateText']) show(id, ty === 'clockplaque'); show('loveInitial', ty === 'clockplaque' && $('#loveBig').checked); show('loveAccent', ty === 'necklace'); show('loveList', ty === 'tags'); show('loveUse', uses.length > 1);
  for (const id of ['loveLang', 'loveWeek', 'loveMonthTitle', 'loveDays']) show(id, ['calplate', 'clockplaque'].includes(ty));
  $('#loveName1Label').textContent = ty === 'necklace' ? 'Name' : ty === 'word' ? 'Names under the words (optional)' : 'First name';
  $('#loveWLabel').textContent = ['calplate', 'clockplaque'].includes(ty) ? 'Diameter (mm)' : ty === 'tags' ? 'Tag width (mm)' : 'Width (mm)';
}
$('#ftShape').innerHTML = optList(FAMTREE_SHAPES); $('#ftStyle').innerHTML = optList(FAMTREE_STYLES); $('#ftNameHow').innerHTML = optList(FAMTREE_NAMEHOW); $('#ftStand').innerHTML = optList(FAMTREE_STANDS); $('#ftKind').innerHTML = optList(FAMTREE_KINDS); $('#ftPet').innerHTML = optList(FAMTREE_PETS);
$('#rlTheme').innerHTML = optList(RULER_THEMES); $('#rlLen').innerHTML = optList(RULER_LENGTHS); $('#rlLayers').innerHTML = optList(RULER_LAYERS);
$('#cvStyle').innerHTML = optList(CV_STYLES); $('#cvPreset').innerHTML = Object.entries(CV_PRESETS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join(''); $('#cvPattern').innerHTML = optList(CV_PATTERNS); $('#cvSide').innerHTML = optList(CV_SIDES); $('#cvRefHow').innerHTML = optList(CV_REFHOW); $('#cvHoles').innerHTML = optList(CV_HOLES);
$('#cvPreset').addEventListener('change', () => { const p = CV_PRESETS[val('cvPreset')]; if (p && p.lines) { $('#cvVerse').value = p.lines; $('#cvRef').value = p.ref; } changed(); });
$('#tcStyle').innerHTML = optList(TEXTCROSS_STYLES); $('#tcPreset').innerHTML = Object.entries(TEXTCROSS_PRESETS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join(''); $('#tcHow').innerHTML = optList(TEXTCROSS_HOW); $('#tcEdge').innerHTML = optList(TEXTCROSS_EDGES);
// a preset fills the text box; the font follows the style and the script of the words
const tcFontPick = () => { const ar = /[\u0600-\u06FF]/.test(val('tcText')); $('#tcFont').value = TEXTCROSS_FONTS[val('tcStyle')][ar ? 1 : 0]; };
$('#tcPreset').addEventListener('change', () => { const p = TEXTCROSS_PRESETS[val('tcPreset')]; if (p && val('tcPreset') !== 'own') { $('#tcText').value = p.text; $('#tcBig').value = p.big; tcFontPick(); } changed(); });
$('#tcStyle').addEventListener('change', () => { tcFontPick(); if (val('tcStyle') === 'round' && num('tcH') > 390) $('#tcH').value = 300; refreshVisibility(); changed(); });
$('#wcLayout').innerHTML = optList(WORDCROSS_LAYOUTS); $('#wcRef').innerHTML = optList(WORDCROSS_REFS); $('#wcEnds').innerHTML = optList(WORDCROSS_ENDS); $('#wcSide').innerHTML = optList(WORDCROSS_SIDES);
$('#qrWhat').innerHTML = optList(QR_WHAT); $('#qrKind').innerHTML = optList(QR_KINDS); $('#qrLevel').innerHTML = optList(QR_LEVELS); $('#qrLook').innerHTML = optList(QR_LOOKS);
const QR_FIELDS = { text: ['Link or text', ''], whatsapp: ['Phone number with country code', 'Message (optional)'], phone: ['Phone number with country code', ''], wifi: ['Wi-Fi name', 'Wi-Fi password (empty for an open network)'], email: ['Email address', 'Subject (optional)'], sms: ['Phone number with country code', 'Message (optional)'] };
function qrWhatChanged() { const w = $('#qrWhat').value, L = QR_FIELDS[w] || QR_FIELDS.text; $('#qrMainLabel').textContent = L[0]; $('#qrExtraLabel').textContent = L[1]; $$('[data-qr]').forEach(el => { el.hidden = !el.dataset.qr.split(' ').includes(w); }); }
function qrKindChanged(setSize) { const k = $('#qrKind').value; $('#qrSizeHint').textContent = k === 'coaster' ? '(across)' : k === 'card' ? '(always 85.6 × 54)' : k === 'engrave' ? '(the code)' : '(width)'; if (setSize) $('#qrSize').value = QR_DEFAULT_SIZE[k] || 70; }
$('#qrWhat').addEventListener('change', qrWhatChanged); $('#qrKind').addEventListener('change', () => qrKindChanged(true));
$('#tsNameHow').innerHTML = optList(TREESTAND_NAMEHOW); $('#tsBase').innerHTML = optList(TREESTAND_BASES); $('#tsFamHow').innerHTML = optList(TREESTAND_FAMILY); $('#tsFoot').innerHTML = optList(TREESTAND_FOOT); $('#tsLeaves').innerHTML = optList(TREESTAND_LEAVES);
$('#ksDesign').innerHTML = optList(KS_DESIGNS); $('#ksFrame').innerHTML = optList(KS_FRAMES); $('#ksPose').innerHTML = optList(KS_POSES); $('#ksPose2').innerHTML = optList(KS_POSES); $('#ksBase').innerHTML = optList(KS_BASES);
// heart keepsakes: show the fields this design uses; open heart frames only on the round tree
function ksShow() { const d = $('#ksDesign').value, how = $('#ksNameHow').value; $('#ksNameHow').innerHTML = optList(d === 'roundtree' ? KS_NAMEHOW : { raised: KS_NAMEHOW.raised, engrave: KS_NAMEHOW.engrave }); $('#ksNameHow').value = how || 'raised'; if (!$('#ksNameHow').value) $('#ksNameHow').value = 'raised'; $$('[data-ks]').forEach(el => { el.hidden = !el.dataset.ks.split(' ').includes(d); }); }
function ksFill() { const d = $('#ksDesign').value, w = KS_WORDS[d]; if (!w) return; if (d === 'couplestand') $('#ksCouple').value = w.names; else $('#ksNames').value = w.names; $('#ksMsg').value = w.msg; $('#ksBase1').value = w.base; $('#ksBase2').value = w.base2; }
$('#htUse').innerHTML = optList(Object.fromEntries(Object.entries(HEARTTREE_USES).map(([k, u]) => [k, u.label]))); $('#htBase').innerHTML = optList(HEARTTREE_BASES);
$('#wfKind').innerHTML = optList(WF_KINDS); $('#wfShapes').innerHTML = optList(WF_SHAPES); $('#wfLayers').innerHTML = optList(WF_LAYERS); $('#wfStand').innerHTML = optList(WF_STANDS); $('#wfTextHow').innerHTML = optList(WF_TEXTHOW);
// a new word frame design brings its own word, font, photos and size; a word the user typed stays
$('#wfKind').addEventListener('change', () => { const d = WF_DEFAULTS[val('wfKind')]; if (d) { if (d.word && (!val('wfWord').trim() || Object.values(WF_DEFAULTS).some(x => x.word && x.word === val('wfWord').trim()))) $('#wfWord').value = d.word; $('#wfFont').value = d.font; $('#wfPhotos').value = d.photos; $('#wfW').value = d.width; $('#wfRim').value = d.rim; } refreshVisibility(); changed(); });
$('#waKind').innerHTML = optList(WALLART_KINDS); $('#waHang').innerHTML = optList(WALLART_HANG);
$('#waKind').addEventListener('change', () => { const z = WALLART_SIZES[val('waKind')]; if (z) $('#waSize').value = z[2]; changed(); });
$('#ksDesign').addEventListener('change', () => { ksShow(); ksFill(); changed(); });
// gifts to make and sell: show the fields each make uses
$('#mkKind').innerHTML = optList(MK_KINDS); $('#mkShape').innerHTML = optList(MK_SHAPES); $('#mkStyle').innerHTML = optList(MK_STYLES); $('#mkPic').innerHTML = optList(MK_PICS); $('#mkLang').innerHTML = optList(MK_LANGS);
function mkShow() {
  const k = $('#mkKind').value, [lab, mn, mx] = MK_SIZE[k] || MK_SIZE.earrings;
  $$('[data-mk]').forEach(el => { el.hidden = !el.dataset.mk.split(' ').includes(k); });
  $('#mkSizeLab').textContent = lab; $('#mkSize').min = mn; $('#mkSize').max = mx;
}
function mkFill() { const w = MK_WORDS[$('#mkKind').value]; if (!w) return; $('#mkLine1').value = w.line1; $('#mkLine2').value = w.line2; $('#mkSize').value = w.size; }
$('#mkKind').addEventListener('change', () => { mkShow(); mkFill(); changed(); });
// layered stack and slot-together grid
$('#stShape').innerHTML = optList(ST_SHAPES); $('#stProfile').innerHTML = optList(ST_PROFILES); $('#wgForm').innerHTML = optList(WF_FORMS);
function stShow() {
  const hollow = ['bowl', 'vase'].includes($('#stProfile').value), words = $('#stShape').value === 'words';
  $$('[data-st]').forEach(el => { const k = el.dataset.st; el.hidden = !(k === 'words' ? words : k === 'hollow' ? hollow : !hollow && !words); });
}
$('#stShape').addEventListener('change', () => { if (val('stShape') === 'words') $('#stProfile').value = 'straight'; stShow(); changed(); });
$('#stProfile').addEventListener('change', () => { const h = ['bowl', 'vase'].includes(val('stProfile')); $('#stLayers').value = h ? 14 : 10; stShow(); changed(); });
$('#wgForm').addEventListener('change', () => { const f = val('wgForm'); $('#wgHeight').value = f === 'wave' ? 90 : f === 'pyramid' ? 150 : Math.round(num('wgSize') / 2); changed(); });
// office stands: show the fields this design uses, with its own size limits and labels
$('#ofDesign').innerHTML = optList(OF_DESIGNS); $('#ofDeco').innerHTML = optList(OF_DECO);
function ofShow() {
  const d = $('#ofDesign').value, [lab, mn, mx] = OF_SIZE[d] || OF_SIZE.phone;
  $$('[data-of]').forEach(el => { el.hidden = !el.dataset.of.split(' ').includes(d); });
  $('#ofSizeLab').textContent = lab; $('#ofSize').min = mn; $('#ofSize').max = mx;
}
function ofFill() { const w = OF_WORDS[$('#ofDesign').value]; if (!w) return; $('#ofLine1').value = w.line1; $('#ofLine2').value = w.line2; $('#ofDeco').value = w.deco; $('#ofSize').value = w.size; if (w.slot) $('#ofSlot').value = w.slot; if (w.angle) $('#ofAngle').value = w.angle; if (w.width) $('#ofWidth').value = w.width; }
$('#ofDesign').addEventListener('change', () => { ofShow(); ofFill(); changed(); });
$('#htUse').addEventListener('change', () => { const u = HEARTTREE_USES[val('htUse')]; if (u && val('htUse') !== 'custom') { $('#htNames').value = u.names; $('#htMsg').value = u.msg; $('#htMsgName').value = u.name; $('#htBaseText').value = u.base; } changed(); });
$('#x3Kind').innerHTML = optList(XMAS2_KINDS);
$('#xlKind').innerHTML = optList(XMAS3_KINDS); $('#xlMount').innerHTML = optList(XMAS3_MOUNTS);
$('#x4Kind').innerHTML = optList(XMAS4_KINDS); $('#x4Scene').innerHTML = optList(XMAS4_SCENES); $('#x4Roof').innerHTML = optList(XMAS4_ROOFS); $('#x4Side').innerHTML = optList(XMAS4_SIDES);
$('#x5Kind').innerHTML = optList(XMAS5_KINDS); $('#x5Ring').innerHTML = optList(XMAS5_RINGS); $('#x5Top').innerHTML = optList(XMAS5_TOPS);
$('#xfKind').innerHTML = optList(XFLAT_KINDS);
// the size box, the two choices and the word boxes follow the chosen Christmas design
function xfKindChanged(keep) {
  const k = $('#xfKind').value, d = XFLAT_DEFAULTS[k] || XFLAT_DEFAULTS.moneycard, s = $('#xfSize');
  s.min = d.min; s.max = d.max; if (!keep || !(+s.value >= d.min && +s.value <= d.max)) s.value = d.size;
  $('#xfSizeLabel').textContent = d.sizeLabel + ' (mm)'; $('#xfStyleLabel').textContent = d.styleLabel; $('#xfHowLabel').textContent = d.howLabel;
  for (const [id, map, dv] of [['xfStyle', XFLAT_STYLES[k], d.style], ['xfHow', XFLAT_HOWS[k], d.how]]) { const el = $('#' + id), v = el.value; el.innerHTML = optList(map || {}); el.value = keep && map?.[v] ? v : dv; }
  if (!keep) Object.entries({ xfWords: d.words, xfName: d.name, xfLine: d.line, xfYear: d.year || '', xfLetter: d.letter || '' }).forEach(([id, v]) => { $('#' + id).value = v ?? ''; });
  $$('[data-xf]').forEach(el => { el.hidden = !d.fields.includes(el.dataset.xf); });
}
$('#giftKind').innerHTML = Object.entries(GIFT_KINDS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
$('#giftLang').innerHTML = optList(CAL_LANGS);
$('#c2Kind').innerHTML = optList(Object.fromEntries(Object.entries(CAL2_KINDS).map(([k, v]) => [k, v.label]))); $('#c2Theme').innerHTML = optList(CAL2_THEMES); $('#c2Scene').innerHTML = optList(CAL2_SCENES); $('#c2Week').innerHTML = optList(CAL2_WEEKS); $('#c2Layout').innerHTML = optList(CAL2_LAYOUTS); $('#c2Use').innerHTML = optList(CAL2_USES); $('#c2Digits').innerHTML = optList(CAL2_DIGITS); $('#c2Slides').innerHTML = optList(CAL2_SLIDES); $('#c2Peg').innerHTML = optList(CAL2_PEGS); $('#c2Lang').innerHTML = optList(CAL2_LANGS);
// the size box and patterns follow the chosen kind
function x3KindChanged(keepSize) {
  const k = $('#x3Kind').value, d = XMAS2_DEFAULTS[k] || XMAS2_DEFAULTS.cabin, s = $('#x3Size');
  s.min = d.min; s.max = d.max; if (!keepSize || !(+s.value >= d.min && +s.value <= d.max)) s.value = d.size;
  $('#x3SizeLabel').textContent = d.sizeLabel + ' (mm)';
  const p = $('#x3Pattern'), pv = p.value; p.innerHTML = optList(XMAS2_PATTERNS[k] || {}); p.value = XMAS2_PATTERNS[k]?.[pv] ? pv : d.pattern;
  $('#x3PatternRow').hidden = Object.keys(XMAS2_PATTERNS[k] || {}).length < 2;
}
// Christmas lights and advent calendars: size, scenes, count, mount and words follow the build
function xlKindChanged(keepSize) {
  const k = $('#xlKind').value, d = XMAS3_DEFAULTS[k] || XMAS3_DEFAULTS.trilight, s = $('#xlSize'), sc = XMAS3_SCENES[k] || {};
  s.min = d.min; s.max = d.max; if (!keepSize || !(+s.value >= d.min && +s.value <= d.max)) s.value = d.size;
  $('#xlSizeLabel').textContent = d.sizeLabel + ' (mm)';
  const p = $('#xlScene'), pv = p.value; p.innerHTML = optList(sc); p.value = sc[pv] ? pv : d.scene;
  $('#xlSceneRow').style.display = (Object.keys(sc).length < 2) ? 'none' : '';
  $('#xlSceneLabel').textContent = k === 'advtree' ? 'Calendar' : 'Scene';
  const c = $('#xlCount'); $('#xlCountRow').style.display = (!d.count) ? 'none' : '';
  if (d.count) { c.min = d.cmin; c.max = d.cmax; $('#xlCountLabel').textContent = d.countLabel; if (!keepSize || !(+c.value >= d.cmin && +c.value <= d.cmax)) c.value = d.count; }
  $('#xlMountRow').style.display = (!d.mount) ? 'none' : '';
  $('#xlNameLabel').textContent = d.nameHint;
  const w = $('#xlWords'), defs = Object.values(XMAS3_DEFAULTS).map(v => v.words);
  if (!keepSize && (!w.value.trim() || defs.includes(w.value.trim()))) w.value = d.words;
  $('#xlWordsRow').style.display = (k === 'village') ? 'none' : '';
}
// door lantern and gingerbread houses: size limits and which rows show follow the build
function x4KindChanged(keepSize) {
  const k = $('#x4Kind').value, d = XMAS4_DEFAULTS[k] || XMAS4_DEFAULTS.doorlantern, s = $('#x4Size'), h = $('#x4Height'), house = k !== 'doorlantern';
  s.min = d.min; s.max = d.max; if (!keepSize || !(+s.value >= d.min && +s.value <= d.max)) s.value = d.size;
  $('#x4SizeLabel').textContent = d.sizeLabel + ' (mm)';
  if (d.height) { h.min = d.hmin; h.max = d.hmax; if (!keepSize || !(+h.value >= d.hmin && +h.value <= d.hmax)) h.value = d.height; }
  $('#x4SceneRow').style.display = house ? 'none' : '';
  $('#x4HeightRow').style.display = d.height ? '' : 'none';
  for (const id of ['x4RoofRow', 'x4SideRow']) $('#' + id).style.display = house ? '' : 'none';
  $('#x4HouseRow').style.display = house ? '' : 'none';
  $('#x4Base').closest('label').style.display = k === 'gingervillage' ? 'none' : '';
  $('#x4NameLabel').textContent = d.nameHint;
}
// 3D balls and the sleigh team: size, pattern, count, ring, top and name follow the build
function x5Rows() {
  const k = $('#x5Kind').value, named = k === 'sleighteam' || (k === 'ball3d' && $('#x5Pattern').value === 'name');
  $('#x5RingRow').style.display = k === 'ball3d' ? '' : 'none';
  $('#x5TopRow').style.display = k === 'sleighteam' ? 'none' : '';
  $('#x5NameRow').style.display = $('#x5FontRow').style.display = named ? '' : 'none';
  $('#x5NameLabel').textContent = k === 'sleighteam' ? 'Name on the sleigh sides (or leave empty)' : 'Name on the front disc';
}
function x5KindChanged(keepSize) {
  const k = $('#x5Kind').value, d = XMAS5_DEFAULTS[k] || XMAS5_DEFAULTS.ball3d, s = $('#x5Size'), pt = XMAS5_PATTERNS[k] || {};
  s.min = d.min; s.max = d.max; if (!keepSize || !(+s.value >= d.min && +s.value <= d.max)) s.value = d.size;
  $('#x5SizeLabel').textContent = d.sizeLabel + ' (mm)';
  const p = $('#x5Pattern'), pv = p.value; p.innerHTML = optList(pt); p.value = pt[pv] ? pv : d.pattern;
  const c = $('#x5Count'); $('#x5CountRow').style.display = d.count ? '' : 'none';
  if (d.count) { c.min = d.cmin; c.max = d.cmax; $('#x5CountLabel').textContent = d.countLabel; if (!keepSize || !(+c.value >= d.cmin && +c.value <= d.cmax)) c.value = d.count; }
  if (!keepSize && d.top) $('#x5Top').value = d.top;
  x5Rows();
}
function giftKindChanged(keepSize) {
  const g = GIFT_KINDS[$('#giftKind').value] || GIFT_KINDS.guitar, s = $('#giftSize');
  s.min = g.min; s.max = g.max; if (!keepSize || !(+s.value >= g.min && +s.value <= g.max)) s.value = g.size;
  $('#giftSizeLabel').textContent = `Size: ${g.sizeWhat} (mm)`;
}
const WED_GREET = { ramadan: 'أهلاً رمضان', lantern: 'عيد مبارك' };
function wedStyleChanged() {
  const st = $('#wedStyle').value, line = $('#wedLine');
  if (WED_GREET[st] && (!line.value.trim() || Object.values(WED_GREET).includes(line.value.trim()))) { line.value = WED_GREET[st]; $('#wedFont2').value = 'naskh'; }
  else if (!WED_GREET[st] && Object.values(WED_GREET).includes(line.value.trim())) line.value = '';
}
$('#lzMaterial').innerHTML = '<option value="">Keep my own numbers</option>' + Object.entries(MATERIALS).map(([k, m]) => `<option value="${k}">${m.label}</option>`).join('');
// Christmas and fun outlines for ornaments, tags and plates (drawn by the bendy-box shapes)
const XSHAPES = ['stocking', 'mitten', 'tree', 'snowman', 'santa', 'cookie', 'bauble', 'house', 'cloud', 'heart', 'star'];
const xshapeOpts = `<optgroup label="Christmas and fun shapes">${XSHAPES.map(k => `<option value="f:${k}">${FLEX_SHAPES[k]}</option>`).join('')}</optgroup>`;
$('#ornShape').innerHTML = Object.entries(T.ORNAMENT_SHAPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
$('#tagShape').innerHTML = Object.entries(T.TAG_SHAPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
$('#ornShape').insertAdjacentHTML('beforeend', xshapeOpts);
$('#tagShape').insertAdjacentHTML('beforeend', xshapeOpts);
$('#birthShape').innerHTML = $('#ornShape').innerHTML;
$('#starShape').innerHTML = $('#ornShape').innerHTML;
$('#birthSign').innerHTML = '<option value="auto">From the date</option><option value="none">No star sign</option>' + Object.entries(SIGN_NAMES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
$('#frameShape').innerHTML = Object.entries(F.FRAME_SHAPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
$('#framePhoto').innerHTML = Object.keys(F.PHOTO_SIZES).map(k => `<option value="${k}">${k.replace('x', ' × ')}</option>`).join('');
// maps: regions grouped, styles, plaques, patterns, places
$('#mapRegion').innerHTML = [...new Set(Object.values(MAP_REGIONS).map(r => r.group))].map(g => `<optgroup label="${g}">` + Object.entries(MAP_REGIONS).filter(([, r]) => r.group === g).map(([k, r]) => `<option value="${k}">${r.label}</option>`).join('') + '</optgroup>').join('');
$('#mapStyle').innerHTML = optList(MAP_STYLES);
$('#mapPlaque').innerHTML = optList(MAP_PLAQUES);
$('#mapPattern').innerHTML = optList(MAP_PATTERNS);
$('#mapHighlight').innerHTML = optList(MAP_HIGHLIGHTS);
$('#mapCity').innerHTML = '<option value="">None</option>' + optList(MAP_CITY_KEYS);
$('#mapFont').value = 'cinzel';
function mapVis() { const st = $('#mapStyle').value; $$('[data-map]').forEach(el => { el.hidden = !el.dataset.map.split(' ').includes(st); }); }
$('#mapStyle').addEventListener('change', mapVis); mapVis();
// a sensible size for each style
$('#mapStyle').addEventListener('change', () => { const st = $('#mapStyle').value, s = $('#mapSize'); if (st === 'ornament' && +s.value > 120) s.value = 80; else if (st !== 'ornament' && +s.value < 100) s.value = 200; });
// starting values for the project fields (saved settings below win)
Object.entries({ ornShape: 'bauble', ornMotif: 'star', projText1: 'Merry Christmas', projFont1: 'lobster', projText2: '2026', projFont2: 'alfa', tagFont: 'lobster', tagMotif: '', tisMotif: 'tooth', jewMotif: 'heart', manMotif: 'dove', manCentre: 'eastcross', birthFont: 'lobster', birthShape: 'circle', birthSign: 'auto', frameShape: 'rounded', framePhoto: '10x15', frameMotif: 'heart', tisSideMotif: 'snowflake', jewSideMotif: 'heart', lampMotif: 'tree', keyFont: 'lobster', keyLetterFont: 'alfa', ev2Kind: 'birthday', ev2Font: 'lobster', ev2Font2: 'alfa', ev2Theme: 'hearts', loveKind: 'calplate', loveFont: 'greatvibes', loveFont2: 'cinzel', loveAccent: 'heart', loveLang: 'en', tg2Font: 'lobster', tg2Font2: 'cinzel', lgShape: 'ring', lgSymbol: 'molar', lgHow: 'engrave', lgFont: 'alfa', lgFont2: 'poppins', flexFont: 'alfa', boxStyle: 'slide', boxFront: 'tree', boxMotif: 'heart', boxLid: 'star', boxRings: '2', flexShape: 'heart', flexMotif: 'heart', starSign: 'leo', starShape: 'circle', keyMotif: '', tisStyle: 'classic', tisPattern: 'diamond', tisAnimal: 'cat', xornStyle: 'nameband', xornScene: 'deer', xornTop: 'none', xornNameFont: 'lobster', xornLineFont: 'cinzel', tree2Style: 'words', tree2Stand: 'round', tree2Font: 'lobster', figKind: 'angel3d', figFont: 'lobster', standStyle: 'doves', standUse: 'napkin', standFont: 'lobster', crossStyle: 'budded', crossHow: 'hang', crossFont: 'cinzel', wedStyle: 'swirl', wedUse: 'stand', wedFont: 'lobster', wedFont2: 'cinzel', x3Kind: 'cabin', x3Font: 'lobster', xlKind: 'trilight', xlFont: 'lobster', xlMount: 'stand', x4Kind: 'doorlantern', x4Font: 'lobster', x4Scene: 'mix', x4Roof: 'tiles', x4Side: 'snowflake', x5Kind: 'ball3d', x5Font: 'lobster', x5Ring: 'ring', x5Top: 'loop', giftKind: 'guitar', giftLang: 'en', giftFont: 'lobster', ftKind: 'panel', ftPet: 'dog', ftShape: 'round', ftStyle: 'leafy', ftNameHow: 'raised', ftStand: 'feet', ftFont: 'lobster', ftFont2: 'cinzel', ph2Kind: 'puzzle', ph2Style: 'halftone', ph2Border: 'hearts', ph2Scene: 'house', ph2Font: 'greatvibes', ph2Font2: 'cinzel' })
  .forEach(([id, v]) => { document.getElementById(id).value = v; });
Object.entries({ xfKind: 'moneycard', xfFont: 'lobster', xfFont2: 'cinzel' }).forEach(([id, v]) => { document.getElementById(id).value = v; });
Object.entries({ trFont: 'lobster', trFont2: 'cinzel', mcFont: 'cinzel' }).forEach(([id, v]) => { document.getElementById(id).value = v; });
Object.entries({ rlTheme: 'owl', rlLen: '20', rlLayers: 'one', rlFont: 'lobster' }).forEach(([id, v]) => { document.getElementById(id).value = v; });
Object.entries({ c2Kind: 'yearplate', c2Size: 300, c2Year: 2027, c2Lang: 'en', c2Week: 'auto', c2Digits: 'latin', c2Theme: 'modern', c2Use: 'stand', c2Layout: 'wide', c2Scene: 'cat', c2Slides: 'digits', c2Peg: 'heart', c2Name1: '', c2Name2: '', c2Joiner: '&', c2NameFont: 'greatvibes', c2Date: '', c2Words: '', c2Months: '', c2Days: '', c2Font: 'playfair', c2Font2: 'lobster' }).forEach(([id, v]) => { document.getElementById(id).value = v; });
Object.entries({ cvPreset: 'joshua', cvStyle: 'plain', cvPattern: 'script', cvSide: 'auto', cvRefHow: 'cut', cvHoles: 'two', cvFont: 'lobster', cvFont2: 'alfa' }).forEach(([id, v]) => { document.getElementById(id).value = v; });
Object.entries({ decLines: DECOR_DEFAULTS.trio.lines, decHow: 'engrave', decPieces: 'one' }).forEach(([id, v]) => { document.getElementById(id).value = v; });
Object.entries({ tcStyle: 'block', tcPreset: 'lords', tcText: TEXTCROSS_PRESETS.lords.text, tcBig: TEXTCROSS_PRESETS.lords.big, tcH: '400', tcFont: 'anton', tcHow: 'cut', tcEdge: 'cross' }).forEach(([id, v]) => { document.getElementById(id).value = v; });
Object.entries({ wcLayout: 'joined', wcRef: 'engrave', wcEnds: 'square', wcSide: 'auto', wcFont: 'lobster', wcFont2: 'poppins' }).forEach(([id, v]) => { document.getElementById(id).value = v; });
Object.entries({ qrWhat: 'text', qrKind: 'plate', qrLevel: 'M', qrLook: 'square', qrFont: 'poppins' }).forEach(([id, v]) => { document.getElementById(id).value = v; });
Object.entries({ tsNameHow: 'cut', tsBase: 'rect', tsFamHow: 'stencil', tsFoot: 'none', tsLeaves: 'leafy', tsFont: 'fredoka', tsFont2: 'anton' }).forEach(([id, v]) => { document.getElementById(id).value = v; });
Object.entries({ ksDesign: 'familyheart', ksNameHow: 'raised', ksFrame: 'heart', ksPose: 'kiss', ksPose2: 'kiss', ksBase: 'rounded', ksSize: 260, ksFont: 'greatvibes', ksFont2: 'cinzel', ksSeed: 5, ksCouple: KS_WORDS.couplestand.names }).forEach(([id, v]) => { document.getElementById(id).value = v; }); ksShow(); ksFill();
Object.entries({ mkKind: 'earrings', mkShape: 'heart', mkStyle: 'frame', mkPic: 'crescent', mkLang: 'en', mkFont: 'greatvibes', mkFont2: 'poppins' }).forEach(([id, v]) => { document.getElementById(id).value = v; }); mkShow(); mkFill();
Object.entries({ stShape: 'heart', stProfile: 'dome', stFont: 'titan', wgForm: 'dome' }).forEach(([id, v]) => { document.getElementById(id).value = v; }); stShow();
Object.entries({ ofDesign: 'phone', ofFont: 'cinzel', ofFont2: 'poppins' }).forEach(([id, v]) => { document.getElementById(id).value = v; }); ofShow(); ofFill();
Object.entries({ htUse: 'teacher', htNames: HEARTTREE_USES.teacher.names, htMsg: HEARTTREE_USES.teacher.msg, htMsgName: HEARTTREE_USES.teacher.name, htBase: 'scalloped', htBaseText: HEARTTREE_USES.teacher.base, htFont: 'lobster', htFont2: 'cinzel' }).forEach(([id, v]) => { document.getElementById(id).value = v; });
Object.entries({ wfKind: 'collage', wfWord: 'FAMILY', wfSmall: 'I LOVE U', wfFont: 'playfair', wfTextHow: 'cut', wfPhotos: 6, wfShapes: 'mix', wfSeed: 0, wfW: 300, wfRim: 9, wfLayers: 'back', wfStand: 'fin' }).forEach(([id, v]) => { document.getElementById(id).value = v; });
Object.entries({ waKind: 'lastsupper', waSize: '380', waHang: 'keyhole', waFont: 'cinzel' }).forEach(([id, v]) => { document.getElementById(id).value = v; });

// ---------- restore saved settings ----------
if (saved.vals) for (const [id, v] of Object.entries(saved.vals)) { const el = document.getElementById(id); if (el && el.type !== 'file') { try { if (el.type === 'checkbox') el.checked = v; else el.value = v; } catch { /* an old saved value that no longer fits */ } } }
if (saved.lines?.length) setLines(saved.lines); else setLines([{ text: 'ܐܠܩܘܫ', font: 'syriac', size: 100 }, { text: 'Alqosh', font: 'lobster', size: 50 }]);
if (!saved.vals || !('machine' in saved.vals)) applyMachine('x20pro');
{ const xs = saved.vals?.xlScene; xlKindChanged(true); if (xs && XMAS3_SCENES[$('#xlKind').value]?.[xs]) $('#xlScene').value = xs; }
{ const p = saved.vals?.x3Pattern; x3KindChanged(true); if (p && XMAS2_PATTERNS[$('#x3Kind').value]?.[p]) $('#x3Pattern').value = p; giftKindChanged(true); tg2KindChanged(true); lgKindChanged(true); }
{ const p = saved.vals?.x3Pattern; x3KindChanged(true); if (p && XMAS2_PATTERNS[$('#x3Kind').value]?.[p]) $('#x3Pattern').value = p; giftKindChanged(true); c2KindChanged(true); tg2KindChanged(true); lgKindChanged(true); }
$('#x3Kind').addEventListener('change', () => x3KindChanged(false));
$('#xlKind').addEventListener('change', () => xlKindChanged(false));
x4KindChanged(true);
$('#x4Kind').addEventListener('change', () => x4KindChanged(false));
{ const p = saved.vals?.x5Pattern; x5KindChanged(true); if (p && XMAS5_PATTERNS[$('#x5Kind').value]?.[p]) $('#x5Pattern').value = p; x5Rows(); }
$('#x5Kind').addEventListener('change', () => x5KindChanged(false)); $('#x5Pattern').addEventListener('change', x5Rows);
$('#x5Name').addEventListener('input', e => matchFont($('#x5Font'), e.target.value));
{ const st = saved.vals?.xfStyle, hw = saved.vals?.xfHow; xfKindChanged(true); if (st && XFLAT_STYLES[$('#xfKind').value]?.[st]) $('#xfStyle').value = st; if (hw && XFLAT_HOWS[$('#xfKind').value]?.[hw]) $('#xfHow').value = hw; }
$('#xfKind').addEventListener('change', () => xfKindChanged(false));
[['xfWords', 'xfFont'], ['xfName', 'xfFont'], ['xfLetter', 'xfFont'], ['xfLine', 'xfFont2']].forEach(([t, f]) => $('#' + t).addEventListener('input', e => matchFont($('#' + f), e.target.value)));
$('#giftKind').addEventListener('change', () => giftKindChanged(false));
function c2KindChanged(keepSize) {
  const K = CAL2_KINDS[$('#c2Kind').value] || CAL2_KINDS.yearplate, s = $('#c2Size');
  s.min = K.min; s.max = K.max; if (!keepSize || !(+s.value >= K.min && +s.value <= K.max)) s.value = K.size;
  $('#c2SizeLabel').textContent = K.sizeWhat === 'cube size' ? 'Cube size (mm)' : 'Width (mm)';
}
$('#c2Kind').addEventListener('change', () => { c2KindChanged(false); refreshVisibility(); });
$('#wedStyle').addEventListener('change', wedStyleChanged);
{ const u = saved.vals?.ev2Use; ev2KindChanged(true); if (u && [...$('#ev2Use').options].some(o => o.value === u)) $('#ev2Use').value = u; }
$('#ev2Kind').addEventListener('change', () => ev2KindChanged(false));
{ const u = saved.vals?.loveUse; loveKindChanged(!!saved.vals?.loveKind); if (u && [...$('#loveUse').options].some(o => o.value === u)) $('#loveUse').value = u; }
$('#loveKind').addEventListener('change', () => loveKindChanged(false));
$('#loveBig').addEventListener('change', () => loveKindChanged(true));
decKindChanged(false);
qrWhatChanged(); qrKindChanged(false);
$('#decKind').addEventListener('change', () => { decKindChanged(true); refreshVisibility(); });
if (saved.mode) state.mode = saved.mode;
if (saved.src && saved.src !== 'image') state.src = saved.src;

// ---------- tabs, modes, view ----------
function setSrc(src) {
  state.src = src;
  $$('.tab').forEach(t => t.classList.toggle('active', t.dataset.src === src));
  $$('.src-pane').forEach(p => p.hidden = p.dataset.pane !== src);
  refreshVisibility(); changed();
}
$$('.tab').forEach(t => t.onclick = () => setSrc(t.dataset.src));
function setMode(m) {
  state.mode = m;
  $$('.mode').forEach(b => b.classList.toggle('active', b.dataset.mode === m));
  refreshVisibility(); changed();
}
$$('.mode').forEach(b => b.onclick = () => setMode(b.dataset.mode));
$$('#viewSeg button').forEach(b => b.onclick = () => { state.view = b.dataset.view; $$('#viewSeg button').forEach(x => x.classList.toggle('active', x === b)); render(); });

function refreshVisibility() {
  const src = state.src, mode = state.mode, border = $('#border').value;
  const has = (el, attr, v) => !el.dataset[attr] || el.dataset[attr].split(' ').includes(v);
  $$('[data-show], [data-show-mode], [data-border]').forEach(el => {
    el.hidden = !(has(el, 'show', src) && has(el, 'showMode', mode) && has(el, 'border', border));
  });
  const proj = $('#project').value;
  $$('[data-proj]').forEach(el => { el.hidden = !el.dataset.proj.split(' ').includes(proj); });
  $$('[data-needs]').forEach(el => { el.hidden = !document.getElementById(el.dataset.needs).checked; });
  $('#threshold').disabled = $('#autoThr').checked;
  $('#cellRow').hidden = !VECTOR_STYLES.includes($('#dither').value);
  const sub = (attr, v) => $$(`[data-${attr}]`).forEach(el => { el.hidden = !el.dataset[attr].split(' ').includes(v); });
  sub('tis', $('#tisStyle').value); sub('box', $('#boxStyle').value); sub('flex', $('#flexShape').value);
  sub('wf', $('#wfKind').value);
  sub('xorn', $('#xornStyle').value); sub('stand', $('#standUse').value); sub('gift', $('#giftKind').value); sub('tg2', $('#tg2Kind').value); sub('lg', $('#lgKind').value); sub('key', $('#keyStyle').value); sub('ph2', $('#ph2Kind').value); sub('mech', $('#mcKind').value); sub('ft', $('#ftKind').value); sub('tc', $('#tcStyle').value); sub('dec', $('#decKind').value); $('#tcHLabel').textContent = $('#tcStyle').value === 'round' ? 'Across (mm)' : 'Height (mm)'; sub('c2', $('#c2Kind').value);
  $('#detailRow').hidden = $('#quality').value !== 'hd';
}
['tisStyle', 'boxStyle', 'flexShape', 'quality', 'xornStyle', 'standUse', 'giftKind', 'keyStyle', 'ph2Kind', 'ftKind', 'mcKind', 'tcStyle'].forEach(id => $('#' + id).addEventListener('change', refreshVisibility));
// the couple design is a topper; the others start as napkin holders
// a new tree style brings its own font, stand and height; sample words change only if the box still holds another sample
$('#tree2Style').addEventListener('change', () => { const d = TREE2_DEFAULTS[val('tree2Style')] || {}, norm = s => String(s || '').replace(/\s+/g, ' ').trim(); if (d.words && Object.values(TREE2_DEFAULTS).some(x => x.words && norm(x.words) === norm(val('tree2Words')))) $('#tree2Words').value = d.words; if (d.font) $('#tree2Font').value = d.font; if (d.stand) $('#tree2Stand').value = d.stand; $('#tree2H').value = d.H || 220; });
$('#standStyle').addEventListener('change', () => { $('#standUse').value = $('#standStyle').value === 'couple' ? 'topper' : 'napkin'; refreshVisibility(); });
// each tissue style has its own usual size
$('#tisStyle').addEventListener('change', () => {
  const st = $('#tisStyle').value, ins = st === 'classic' ? [245, 125, 95] : tissueBox2({ style: st }).inside;
  [['tisL', 0], ['tisW', 1], ['tisH', 2]].forEach(([id, i]) => { $('#' + id).value = ins[i]; });
});

// ---------- slider value labels ----------
function labelVals() {
  $$('.val').forEach(s => {
    const el = document.getElementById(s.dataset.for); if (!el) return;
    let v = el.value;
    if (s.dataset.for === 'threshold' && $('#autoThr').checked) v = state.result?.threshold ? `auto (${Math.round(state.result.threshold)})` : 'auto';
    if (s.dataset.for === 'tracking') v = `${v}%`;
    if (s.dataset.for === 'motifSize') v = `${v}%`;
    if (s.dataset.for === 'cellMM' || s.dataset.for === 'mergeCell') v = `${(+v).toFixed(1)} mm`;
    if (s.dataset.for === 'mergeScale') v = `${v}%`;
    if (s.dataset.for === 'mergeRot') v = `${v}°`;
    s.textContent = v;
  });
}

// ---------- picture input ----------
const fileInput = $('#file'), drop = $('#drop');
fileInput.onchange = () => fileInput.files[0] && loadFile(fileInput.files[0]);
drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) loadFile(f); });
window.addEventListener('paste', e => {
  const item = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith('image/'));
  if (item && state.src === 'project' && $('#mergeBox').open) { mergeFromFile(item.getAsFile()); return; }
  if (item) { loadFile(item.getAsFile()); if (state.src !== 'image') setSrc('image'); const cs = document.getElementById('copySteps'); if (cs) cs.hidden = false; }
});
// DXF, PDF and Silhouette Studio files become SVG first.
const VEC_EXT = /\.(dxf|pdf|studio3?|gsp)$/i;
async function convertVector(file) {
  const r = await importAny(file.name, await file.arrayBuffer());
  if (r.ok && r.svgText) return { file: new File([r.svgText], file.name.replace(VEC_EXT, '.svg'), { type: 'image/svg+xml' }), notes: r.notes || [] };
  return { message: r.message || 'This file could not be opened.', png: r.previewPng || null };
}
async function loadFile(file) {
  if (VEC_EXT.test(file.name || '')) {
    try {
      const c = await convertVector(file);
      if (c.file) { file = c.file; if (c.notes.length) toast(c.notes.join(' ')); }
      else {
        toast(c.message);
        if (!c.png) return;
        file = new File([c.png], file.name.replace(VEC_EXT, '') + '-preview.png', { type: 'image/png' });
        $('#quality').value = 'hd'; refreshVisibility();
      }
    } catch (e) { toast(e.message); return; }
  }
  if (/svg/i.test(file.type) || /\.svg$/i.test(file.name || '')) addSvgFiles([file], { fromPicture: true });
  const url = URL.createObjectURL(file);
  const img = await loadImage(url);
  state.img = img; state.imgId++; state.imgName = (file.name || 'picture').replace(/\.[^.]+$/, '');
  $('#thumb').src = url; $('#thumb').hidden = false; $('#dropText').textContent = file.name || 'Pasted picture';
  if (state.mode === 'photo' && !/photo|jpe?g/i.test(file.type)) { /* keep user's mode */ }
  changed();
}
function loadImage(url) {
  return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; });
}
// Background removal and trimming, done once per picture and setting, on a canvas.
const prepKey = () => `${$('#removeBg').checked ? 'bg' + num('bgTol') : ''}|${$('#trim').checked ? 'trim' : ''}`;
let prepCache = null;
function prepImage(img, id) {
  const key = id + '|' + prepKey();
  if (prepCache?.key === key) return prepCache.canvas;
  const sc = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(2, Math.round(img.naturalWidth * sc)), h = Math.max(2, Math.round(img.naturalHeight * sc));
  let c = document.createElement('canvas'); c.width = w; c.height = h;
  let ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(img, 0, 0, w, h);
  const id0 = ctx.getImageData(0, 0, w, h), d = id0.data;
  if ($('#removeBg').checked) { removeBackground(d, w, h, num('bgTol')); ctx.putImageData(id0, 0, 0); }
  if ($('#trim').checked) {
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = 4 * (y * w + x); if (d[i] + d[i + 1] + d[i + 2] < 3 * 235) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
    if (x1 > x0 && y1 > y0) {
      const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.02) + 2;
      x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
      if (x1 - x0 < w - 4 || y1 - y0 < h - 4) {
        const c2 = document.createElement('canvas'); c2.width = x1 - x0 + 1; c2.height = y1 - y0 + 1;
        c2.getContext('2d').drawImage(c, x0, y0, c2.width, c2.height, 0, 0, c2.width, c2.height); c = c2;
      }
    }
  }
  prepCache = { key, canvas: c };
  return c;
}
// Flood-fill from the picture edges through pixels close to the edge colour, and make them white.
function removeBackground(d, w, h, tol) {
  const edge = [];
  for (let x = 0; x < w; x += Math.max(1, w >> 7)) edge.push(4 * x, 4 * ((h - 1) * w + x));
  for (let y = 0; y < h; y += Math.max(1, h >> 7)) edge.push(4 * (y * w), 4 * (y * w + w - 1));
  const med = k => { const v = edge.map(i => d[i + k]).sort((a, b) => a - b); return v[v.length >> 1]; };
  const bg = [med(0), med(1), med(2)], t2 = tol * tol;
  const close = i => { const a = d[i] - bg[0], b = d[i + 1] - bg[1], c = d[i + 2] - bg[2]; return a * a + b * b + c * c <= t2; };
  const seen = new Uint8Array(w * h), stack = [];
  const push = p => { if (!seen[p] && close(4 * p)) { seen[p] = 1; stack.push(p); } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (stack.length) {
    const p = stack.pop(), x = p % w, y = (p - x) / w;
    if (x > 0) push(p - 1); if (x < w - 1) push(p + 1); if (y > 0) push(p - w); if (y < h - 1) push(p + w);
  }
  for (let p = 0; p < w * h; p++) if (seen[p]) { d[4 * p] = d[4 * p + 1] = d[4 * p + 2] = 255; }
}
function grayFrom(img, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = 0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2];
  return g;
}

// ---------- put my picture in it: a picture, screenshot or design placed inside a project ----------
state.merge = { img: null, name: '', id: 0 };
let mergeCache = null;
function setMergePic(img, name, thumbUrl) {
  state.merge = { img, name, id: state.merge.id + 1 };
  $('#mergeThumb').src = thumbUrl || img.src || ''; $('#mergeThumb').hidden = false;
  $('#mergeName').textContent = name;
  if (!$('#mergeOn').checked) $('#mergeOn').checked = true;
  $('#mergeBox').open = true;
  refreshVisibility(); changed();
}
async function mergeFromFile(file) {
  if (!file) return;
  if (VEC_EXT.test(file.name || '') || /\.svg$/i.test(file.name || '') || /svg/i.test(file.type || '')) {
    try {
      let text;
      if (VEC_EXT.test(file.name || '')) { const c = await convertVector(file); if (!c.file) { toast(c.message); return; } text = await c.file.text(); }
      else text = await file.text();
      return mergeFromPaths(importSVG(text).d, (file.name || 'My file').replace(/\.[a-z0-9]+$/i, ''));
    } catch (e) { toast('This file could not be opened: ' + e.message); return; }
  }
  const url = URL.createObjectURL(file);
  try { setMergePic(await loadImage(url), file.name || 'Pasted picture', url); }
  catch { toast('This picture could not be opened. Try a PNG or JPG.'); }
}
async function mergeFromSvg(svg, name) {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  setMergePic(await loadImage(url), name, url);
}
// grey pixels of the chosen picture, 600 px on the long side
function mergePic() {
  const m = state.merge; if (!m.img) return null;
  if (mergeCache?.id === m.id) return mergeCache.pic;
  const iw = m.img.naturalWidth || m.img.width || 600, ih = m.img.naturalHeight || m.img.height || 600;
  const k = 600 / Math.max(iw, ih), w = Math.max(2, Math.round(iw * k)), h = Math.max(2, Math.round(ih * k));
  const pic = { gray: grayFrom(m.img, w, h), w, h };
  mergeCache = { id: m.id, pic };
  return pic;
}
async function withMerge(input) {
  if (!input || input.message || !$('#mergeOn').checked) return input;
  if ($('#project').value === 'keychain' && val('keyStyle') === 'photo') return input; // the photo keychain already uses the picture
  const pic = mergePic(); if (!pic) return input;
  const words = $('#mergeText').value.trim();
  const text = words ? { ds: await layoutArt({ lines: [{ text: words, font: val('mergeFont'), size: 100 }] }) } : null;
  mergePicture(input, pic, {
    mode: val('mergeMode'), style: val('mergeStyle'), scale: num('mergeScale') / 100, rot: num('mergeRot'), dx: num('mergeX'), dy: num('mergeY'),
    cellMM: num('mergeCell'), invert: $('#mergeInvert').checked, inside: $('#mergeInside').checked, text, textPos: val('mergeTextPos'),
  });
  return input;
}
// The design on the screen, as a black drawing, becomes the picture for a new design.
async function reuseDesign() {
  const svg = designDrawing(state.result);
  if (!svg) { toast('Make a design first.'); return false; }
  await mergeFromSvg(svg, 'My design (' + baseName() + ')');
  return true;
}
function fillMergeMine() {
  const sel = $('#mergeMine'), list = mySvgs();
  sel.innerHTML = '<option value="">Choose…</option>' + list.map(it => `<option value="${it.id}">${String(it.name).replace(/[<>&"]/g, '')}</option>`).join('');
}
$('#mergeChoose').onclick = () => $('#mergeFile').click();
$('#mergeFile').onchange = () => { mergeFromFile($('#mergeFile').files[0]); $('#mergeFile').value = ''; };
$('#mergeUseMain').onclick = () => state.img ? setMergePic(state.img, state.imgName, $('#thumb').src) : toast('Choose a picture on the Picture tab first, or use "Choose a picture" here.');
$('#mergeUseDesign').onclick = () => reuseDesign();
$('#mergePaste').onclick = async () => {
  try {
    for (const it of await navigator.clipboard.read()) {
      const type = it.types.find(t => t.startsWith('image/'));
      if (type) { const b = await it.getType(type); return mergeFromFile(new File([b], 'Pasted screenshot.png', { type })); }
    }
    toast('There is no picture to paste. Copy a screenshot first.');
  } catch { toast('Press Ctrl+V (on a phone: long-press and Paste) to paste the screenshot here.'); }
};
$('#mergeBox').addEventListener('toggle', fillMergeMine);
$('#mergeMine').onchange = () => {
  const it = mySvgs().find(x => x.id === $('#mergeMine').value); if (it) mergeFromPaths(it.d, it.name);
};
// black shapes on white, the picture used by "Put my picture in it"
function mergeFromPaths(d, name) {
  const ds = Array.isArray(d) ? d : [d], b = bboxOf(ds); if (!b) { toast('This file has no shapes to use.'); return; }
  const p = Math.max(b.w, b.h) * 0.04;
  mergeFromSvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x0 - p} ${b.y0 - p} ${b.w + 2 * p} ${b.h + 2 * p}" width="${Math.round(600 * (b.w + 2 * p) / Math.max(b.w, b.h))}" height="${Math.round(600 * (b.h + 2 * p) / Math.max(b.w, b.h))}"><rect x="${b.x0 - p}" y="${b.y0 - p}" width="${b.w + 2 * p}" height="${b.h + 2 * p}" fill="#fff"/><path d="${ds.join('')}" fill="#000"/></svg>`, name);
}
$('#reuseDesign').onclick = async () => {
  $('#moreDl').open = false;
  if (!(await reuseDesign())) return;
  setSrc('project');
  $('#mergeBox').scrollIntoView({ behavior: 'smooth', block: 'center' });
  toast('Your design is ready to go inside a project. Pick a project (a frame, an ornament, a heart tag), then choose how under "Put my picture in it".');
};

// ---------- options ----------
const num = id => +document.getElementById(id).value;
function getOpts() {
  return withDefaults({
    mode: state.mode,
    threshold: $('#autoThr').checked ? 'auto' : num('threshold'),
    traceStyle: $('#traceStyle').value, curves: $('#curves').checked, quality: $('#quality').value, detail: num('detail'),
    invert: $('#invert').checked, blurMM: num('blurMM'), minSpeckMM2: num('minSpeckMM2'), fillHolesMM2: num('fillHolesMM2'),
    smoothMM: num('smoothMM'), tolMM: num('tolMM'), minBridgeMM: num('minBridgeMM'),
    border: $('#border').value, gapMM: num('gapMM'), offsetMM: num('offsetMM'), cornerMM: num('cornerMM'),
    weldMM: num('weldMM'), silhouette: $('#silhouette').checked,
    bridges: $('#bridges').checked, bridgeMM: num('bridgeMM'),
    layers: num('layers'), frameMM: num('frameMM'), relPins: !!$('#relPins')?.checked,
    hole: { on: $('#holeOn').checked, dMM: num('holeD'), rimMM: num('holeRim') },
    photo: { dither: $('#dither').value, brightness: num('brightness'), contrast: num('contrast'), gamma: num('gamma'), invert: $('#photoInvert').checked, cellMM: num('cellMM') },
    puzzle: { on: $('#puzzleOn').checked, rows: num('puzRows'), cols: num('puzCols') },
    bed: { w: num('bedW'), h: num('bedH') },
  });
}

// ---------- text art ----------
let textEngine = null;
const engine = async () => (textEngine ||= await initText(BASE + 'vendor/harfbuzz/index.mjs', BASE + 'fonts/'));
// Lay out lines of text plus an optional shape. k scales the gap so it stays the same in mm after fitting.
async function layoutArt({ lines, motifKey = '', motifPos = 'above', motifPct = 1, gap = 6, track = 0 }, k = 1) {
  const te = await engine();
  lines = lines.filter(l => l.text && l.text.trim());
  if (!lines.length && !motifKey) return [];
  const em = 50; gap /= k;
  const shaped = [];
  for (const l of lines) { const f = await te.font(fontFor(l.text, l.font)); const size = em * (l.size || 100) / 100; shaped.push(te.shape(f, l.text.trim(), size, track * size)); }
  const tw = shaped.length ? Math.max(...shaped.map(s => s.bbox.w)) : 0;
  let y = 0; const ds = [];
  shaped.forEach((s, i) => { ds.push(...moveD(s.d, (tw - s.bbox.w) / 2 - s.bbox.x0, y - s.bbox.y0)); y += s.bbox.h + (i < shaped.length - 1 ? gap : 0); });
  const th = y;
  if (motifKey && MOTIFS[motifKey]) {
    const ms = (th || em) * motifPct, ks = ms / 100, mgap = Math.max(gap, em * 0.08);
    let mx = 0, my = 0;
    if (!lines.length) { mx = 0; my = 0; }
    else if (motifPos === 'left') { mx = -ms - mgap; my = th / 2 - ms / 2; }
    else if (motifPos === 'right') { mx = tw + mgap; my = th / 2 - ms / 2; }
    else if (motifPos === 'above') { mx = tw / 2 - ms / 2; my = -ms - mgap; }
    else { mx = tw / 2 - ms / 2; my = th + mgap; }
    ds.push(...moveD(MOTIFS[motifKey].d, mx, my, ks));
  }
  return ds;
}
// A font that has no letters for the script typed would show empty boxes: switch to one that does.
function fontFor(text, key) {
  const l = detectLang(text);
  return FONTS[key]?.langs?.includes(l) ? key : fontsFor(l)[0];
}
async function textArt(widthMM) {
  const p = { lines: getLines(), motifKey: $('#motif').value, motifPos: $('#motifPos').value, motifPct: num('motifSize') / 100, gap: num('lineGap'), track: num('tracking') / 100 * 0.25 };
  let ds = await layoutArt(p, 1);
  let b = bboxOf(ds); if (!b) return null;
  ds = await layoutArt(p, widthMM / b.w); b = bboxOf(ds);
  const k2 = widthMM / b.w;
  ds = moveD(ds, -b.x0 * k2, -b.y0 * k2, k2);
  return { kind: 'vector', ds, w: widthMM, h: b.h * k2 };
}

// ---------- build ----------
let worker = null, workerOk = true;
try { worker = new Worker(BASE + 'build-worker.js', { type: 'module' }); } catch { workerOk = false; }
const pending = new Map();
if (worker) {
  worker.onmessage = e => { const p = pending.get(e.data.id); if (p) { pending.delete(e.data.id); e.data.error ? p.rej(new Error(e.data.error)) : p.res(e.data.res); } };
  worker.onerror = () => { workerOk = false; for (const p of pending.values()) p.rej(new Error('worker failed')); pending.clear(); };
}
async function runBuild(input, opts) {
  if (worker && workerOk) {
    const id = ++state.reqId;
    try {
      return await new Promise((res, rej) => { pending.set(id, { res, rej }); worker.postMessage({ id, input, opts }); });
    } catch (e) { if (workerOk) throw e; }
  }
  if (input.kind === 'project') { const { finishProject } = await import('./core/projects.js'); return finishProject(input, opts); }
  const { build } = await import('./core/pipeline.js');
  return build(input, opts);
}

let timer = null, running = false, again = false;
function changed() { labelVals(); persist(); histNote(); clearTimeout(timer); timer = setTimeout(go, 200); }
// ---------- undo and redo: a picture of every setting after each change ----------
const hist = { past: [], future: [], last: null, lastJ: '', lock: 0, t: 0 };
function snapVals() {
  const v = {}; $$('#panel input, #panel select, #panel textarea').forEach(el => { if (el.id && el.type !== 'file' && el.id !== 'jobNotes') v[el.id] = el.type === 'checkbox' ? el.checked : el.value; });
  return { v, mode: state.mode, src: state.src };
}
function histButtons() { const u = $('#undoBtn'), r = $('#redoBtn'); if (u) u.disabled = !hist.past.length; if (r) r.disabled = !hist.future.length; }
function histNote() {
  if (hist.lock) return;
  clearTimeout(hist.t);
  hist.t = setTimeout(() => {
    if (hist.lock) return;
    const s = snapVals(), j = JSON.stringify(s);
    if (j === hist.lastJ) return;
    if (hist.last) { hist.past.push(hist.last); if (hist.past.length > 80) hist.past.shift(); hist.future = []; }
    hist.last = s; hist.lastJ = j; histButtons();
  }, 600);
}
function histRestore(s) {
  hist.lock++;
  const setAll = () => { for (const [id, v] of Object.entries(s.v)) { const el = document.getElementById(id); if (!el) continue; try { if (el.type === 'checkbox') el.checked = !!v; else el.value = v; } catch { /* gone */ } } };
  setAll();
  // lists that depend on another choice are rebuilt, then every value is put back
  for (const id of Object.keys(s.v)) if (/(Kind|Design|Shape|Profile|Form)$/.test(id)) { const el = document.getElementById(id); if (el?.tagName === 'SELECT') el.dispatchEvent(new Event('change')); }
  setAll();
  if (state.src !== s.src) setSrc(s.src);
  if (state.mode !== s.mode) setMode(s.mode);
  refreshVisibility(); ofShow(); stShow(); mkShow(); ksShow();
  hist.last = s; hist.lastJ = JSON.stringify(s);
  clearTimeout(timer); labelVals(); persist(); timer = setTimeout(go, 50);
  setTimeout(() => { hist.lock--; histButtons(); }, 700);
}
function undo() { if (!hist.past.length) return; hist.future.push(hist.last || snapVals()); histRestore(hist.past.pop()); toast('Undone.'); }
function redo() { if (!hist.future.length) return; hist.past.push(hist.last || snapVals()); histRestore(hist.future.pop()); toast('Done again.'); }
$('#panel').addEventListener('input', e => { if (e.target.closest('#lines')) return; if (e.target.closest('[data-norebuild]')) { persist(); return; } if (e.target.id === 'border' || e.target.id === 'autoThr') refreshVisibility(); changed(); });
$('#panel').addEventListener('change', e => { if (e.target.closest('#lines')) return; if (e.target.closest('[data-norebuild]')) { persist(); return; } refreshVisibility(); changed(); });

// ---------- copies on the bed and splitting big designs (applied after the design is made) ----------
function bedApply(res) {
  if (!res?.sheets?.length || res.empty) return res;
  const bedW = num('bedW') || 400, bedH = num('bedH') || 400;
  if ($('#spOn')?.checked) res = splitResult(res, { maxW: Math.min(num('spW') || bedW, bedW), maxH: Math.min(num('spH') || bedH, bedH), joint: val('spJoint') || 'keys', numbers: $('#spNum')?.checked !== false, kerf: Math.max(0, num('kerf') || 0.1) });
  const rows = Math.round(num('cpRows')) || 1, cols = Math.round(num('cpCols')) || 1;
  if (rows * cols > 1) res = copiesResult(res, { rows, cols, gap: Math.max(0, num('cpGap') || 0), bedW, bedH });
  return res;
}
// how long the laser will take, worked out a moment after the design changes
let timeTimer = null;
function timeSoon() {
  clearTimeout(timeTimer);
  if (!$('#bedTools')?.open) return;
  timeTimer = setTimeout(showTime, 300);
}
function showTime() {
  const res = state.result, el = $('#lzTime'); if (!el) return;
  if (!res?.sheets?.length) { el.textContent = 'Make a design to see how long the laser will take.'; return; }
  try {
    const m = machineOpts(); let secs = 0; const parts = { engrave: 0, score: 0, cut: 0, moves: 0 };
    const list = chosenSheets();
    for (const { s } of list) { const st = jobStats(sheetJob(res, s), m); secs += st.seconds; for (const k in parts) parts[k] += st.parts?.[k] || 0; }
    const t = v => v < 60 ? `${Math.max(0, Math.round(v))} s` : `${Math.round(v / 60)} min`;
    const total = secs < 60 ? 'under a minute' : secs < 5400 ? `about ${Math.round(secs / 60)} min` : `about ${Math.floor(secs / 3600)} h ${Math.round(secs % 3600 / 60)} min`;
    const bits = [['Engrave', parts.engrave], ['Score', parts.score], ['Cut', parts.cut], ['Moving between parts', parts.moves]].filter(([, v]) => v >= 1).map(([k, v]) => `<span>${k} ${t(v)}</span>`);
    showCost(secs, list);
    // each piece is its own span, so the Arabic and French words replace each piece whole
    el.innerHTML = `<span>Job time: <b>${total}</b></span>${list.length > 1 ? ` <span>for ${list.length} sheets</span>` : ''}${bits.length ? ' (' + bits.join(', ') + ')' : ''}. <span>${res.photo ? 'Photo engraving takes longest; slower wood takes longer too.' : 'A guess from your speeds; the real job can differ a little.'}</span>`;
  } catch (e) { el.textContent = 'Could not work out the job time for this design.'; }
}
// What a job costs: the wood it covers (plus waste), the laser time and your own time, then a sell price.
function showCost(secs, list) {
  const out = $('#csOut'); if (!out) return;
  const price = num('csP') || 0, rate = num('csRate') || 0;
  if (!(price > 0) && !(rate > 0)) { out.textContent = 'Type the price of a sheet of wood to see what this job costs.'; return; }
  const sheetA = Math.max(1, (num('csW') || 600) * (num('csH') || 400));
  let area = 0; for (const { s } of list) { const pv = s.preview || {}; area += (pv.Wmm || 0) * (pv.Hmm || 0); }
  const waste = Math.max(0, num('csWaste') || 0) / 100, mk = Math.max(1, num('csMk') || 1), mine = Math.max(0, num('csMin') || 0);
  const wood = area * (1 + waste) / sheetA * price, laser = secs / 3600 * rate, you = mine / 60 * rate, cost = wood + laser + you, sell = cost * mk;
  const m = v => v >= 100 ? String(Math.round(v)) : v >= 10 ? v.toFixed(1) : v.toFixed(2);
  const n = (Math.round(num('cpRows')) || 1) * (Math.round(num('cpCols')) || 1);
  out.innerHTML = `<span>Cost of this job: <b>${m(cost)}</b> (wood ${m(wood)}, laser ${m(laser)}, your time ${m(you)}).</span> <span>Sell for <b>${m(sell)}</b>.</span>` +
    (n > 1 ? ` <span>Each of the ${n} pieces: cost ${m(cost / n)}, sell for ${m(sell / n)}.</span>` : '');
}
['csW', 'csH', 'csP', 'csRate', 'csMin', 'csWaste', 'csMk'].forEach(id => document.getElementById(id)?.addEventListener('input', timeSoon));
$('#bedTools')?.addEventListener('toggle', timeSoon);
['lzEngF', 'lzScoF', 'lzCutF', 'lzPasses', 'lzLpmm', 'lzMaterial', 'machine'].forEach(id => document.getElementById(id)?.addEventListener('change', timeSoon));
$('#cpFill')?.addEventListener('click', () => {
  const res = state.raw || state.result; if (!res?.sheets?.length) { toast('Make a design first.'); return; }
  const pv = res.sheets[0].preview, gap = Math.max(0, num('cpGap') || 0);
  const { cols, rows } = fitCount(pv, num('bedW') || 400, num('bedH') || 400, gap);
  $('#cpCols').value = cols; $('#cpRows').value = rows; changed();
  toast(cols * rows > 1 ? `${cols * rows} copies fit on your bed.` : 'Only one fits on your bed at this size.');
});
$('#cpOne')?.addEventListener('click', () => { $('#cpCols').value = 1; $('#cpRows').value = 1; changed(); });

// Designs made earlier in this visit are remembered (the last 10), so going back to one shows it at once.
// Only names and projects, whose look comes from the settings on the left; pictures are made fresh each time.
const memo = new Map();
function cacheKey(opts) {
  if (state.src !== 'project' && state.src !== 'text') return '';
  if (state.src === 'text' && state.mode === 'photo') return '';
  try {
    const vals = {};
    $$('#panel input, #panel select, #panel textarea').forEach(el => { if (el.id && el.type !== 'file' && !el.readOnly && !el.closest('[data-norebuild]')) vals[el.id] = el.type === 'checkbox' ? el.checked : el.value; });
    return JSON.stringify([state.src, state.mode, vals, getLines(), opts, state.imgId, state.merge?.id || 0, libVer]);
  } catch { return ''; }
}
async function go() {
  if (running) { again = true; return; }
  running = true; $('#busy').hidden = false;
  try {
    const opts = getOpts();
    const ck = cacheKey(opts), hit = ck && memo.get(ck);
    let res, input;
    if (hit) { memo.delete(ck); memo.set(ck, hit); ({ res, input } = hit); }
    else {
      input = await makeInput(opts);
      if (!input) { showEmpty(); return; }
      if (input.message) { showMessage(input.message); return; }
      res = await runBuild(input, opts);
      if (res.photo) res.photoUrl = pixelsToPng(res.photo);
      if (ck && cacheKey(opts) === ck) { memo.set(ck, { res, input: { h: input.h } }); while (memo.size > 10) memo.delete(memo.keys().next().value); }
    }
    state.result = bedApply(res); state.opts = opts;
    state.raw = res;
    if (state.sheet >= state.result.sheets.length || (state.sheet < 0 && state.result.split)) state.sheet = 0;
    $('#heightOut').value = input.h ? `${Math.round(input.h * 10) / 10}` : '–';
    render(); labelVals(); timeSoon();
  } catch (err) {
    console.error(err); showMessage('Something went wrong: ' + err.message, true);
  } finally {
    running = false; $('#busy').hidden = true;
    if (again) { again = false; go(); }
  }
}

async function makeInput(opts) {
  const widthMM = Math.max(10, num('width'));
  if (state.src === 'project') return await withMerge(await projectInput());
  if (state.src === 'text') {
    if (state.mode === 'photo') return { message: 'Photo engrave needs a picture. Pick "Picture" on the left, or choose another way to make it.' };
    return await textArt(widthMM);
  }
  const img0 = state.src === 'image' ? state.img : state.ideaImg;
  if (!img0) return null;
  const img = prepImage(img0, state.src === 'image' ? state.imgId : 'i' + state.ideaId);
  const iw = img.width, ih = img.height;
  const Dw = widthMM, Dh = widthMM * ih / iw;
  let r = state.mode === 'photo' ? num('lpmm') : chooseRes(Dw, Dh, opts);
  if (Dw * Dh * r * r > 16e6) r = Math.sqrt(16e6 / (Dw * Dh));
  const wpx = Math.max(2, Math.round(Dw * r)), hpx = Math.max(2, Math.round(Dh * r));
  const key = `${state.src}|${state.src === 'image' ? state.imgId : state.ideaId}|${prepKey()}|${wpx}|${hpx}`;
  if (state.grayCache?.key !== key) state.grayCache = { key, gray: grayFrom(img, wpx, hpx) };
  return { kind: 'raster', gray: state.grayCache.gray, wpx, hpx, w: Dw, h: Dh, pxPerMM: r };
}

function pixelsToPng({ pixels, w, h }) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d'); const id = ctx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) { const v = pixels[i]; id.data[4 * i] = id.data[4 * i + 1] = id.data[4 * i + 2] = v; id.data[4 * i + 3] = 255; }
  ctx.putImageData(id, 0, 0);
  return c.toDataURL('image/png');
}

// ---------- preview ----------
function idle() { $('#copySvg').disabled = $('#reuseDesign').disabled = $('#saveCopy').disabled = $('#saveLbrn').disabled = $('#saveGcode').disabled = $('#saveDxf').disabled = $('#sendLaser').disabled = $('#playJob').disabled = true; $('#savePic').hidden = true; $('#stepsBox').hidden = true; $('#preview').classList.remove('final'); }
function showEmpty() { idle(); state.result = null; $('#preview').innerHTML = EMPTY_HTML; $('#download').disabled = true; $('#downloadAll').hidden = true; $('#sheetSeg').hidden = true; $('#stats').innerHTML = ''; $('#warnings').innerHTML = ''; }
function showMessage(msg, err = false) {
  idle(); state.result = null; $('#download').disabled = true; $('#downloadAll').hidden = true; $('#sheetSeg').hidden = true; $('#stats').innerHTML = '';
  $('#preview').innerHTML = `<div class="empty ${err ? 'error' : ''}"><p>${escapeHtml(msg)}</p></div>`; $('#warnings').innerHTML = '';
}
const escapeHtml = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function sheetSvg(pv, layerIdx = null, of = 1, view = state.view) {
  const wood = view === 'wood';
  const shade = layerIdx == null ? '#e3bf8f' : `hsl(32, 55%, ${Math.round(80 - (layerIdx / Math.max(1, of - 1)) * 28)}%)`;
  let s = '';
  if (pv.piece) s += `<path d="${pv.piece}" fill="${wood ? shade : '#fff'}" fill-rule="evenodd"/>`;
  if (pv.imageSvg) s += pv.imageSvg.replaceAll('__PHOTO__', state.result.photoUrl);
  if (pv.eng) s += `<path d="${pv.eng}" fill="${wood ? '#2a1a0c' : '#000'}" fill-rule="${pv.engRule || 'evenodd'}"/>`;
  if (pv.hatch && wood) s += `<path d="${pv.score}" fill="none" stroke="#2a1a0c" stroke-width="0.22" stroke-linecap="round"/>`;
  if (pv.thin) s += `<path d="${pv.thin}" fill="#ff8c00" fill-opacity=".85"/>`;
  if (pv.score && !(pv.hatch && wood)) s += `<path d="${pv.score}" fill="none" stroke="#1a4fd8" stroke-width="1.3" vector-effect="non-scaling-stroke"/>`;
  if (pv.cut) s += `<path d="${pv.cut}" fill="none" stroke="#e00000" stroke-width="1.3" vector-effect="non-scaling-stroke"/>`;
  return s;
}
function render() {
  const res = state.result; if (!res) return;
  const sheets = res.sheets;
  if (res.empty || !sheets.length) { showMessage(res.warnings[0] || 'Nothing to show.'); return; }
  const seg = $('#sheetSeg');
  if (sheets.length > 1) {
    seg.hidden = false;
    const labels = sheets.map((s, i) => `<button data-i="${i}" class="${state.sheet === i ? 'active' : ''}">${s.label || s.name.replace(/^layer-(\d+).*/, 'Layer $1')}</button>`);
    seg.innerHTML = (res.kind === 'project' || res.split ? '' : `<button data-i="-1" class="${state.sheet === -1 ? 'active' : ''}">Stacked</button>`) + labels.join('');
    $$('button', seg).forEach(b => b.onclick = () => { state.sheet = +b.dataset.i; render(); });
  } else { seg.hidden = true; state.sheet = 0; }
  const fin = state.view === 'final';
  $('#preview').classList.toggle('final', fin);
  $('#savePic').hidden = !fin; $('#copySvg').disabled = false; $('#reuseDesign').disabled = false; $('#saveCopy').disabled = false; $('#saveLbrn').disabled = $('#saveGcode').disabled = $('#saveDxf').disabled = $('#sendLaser').disabled = $('#playJob').disabled = false;
  if (fin) seg.hidden = true;
  showSteps(res);
  const pv0 = sheets[0].preview;
  let body;
  if (state.sheet === -1) {
    // stacked: bottom layer first, small offset shadow per layer
    body = sheets.slice().reverse().map((s, j) => {
      const i = sheets.length - 1 - j;
      return `<g filter="url(#sh)">${sheetSvg({ ...s.preview, thin: '', cut: state.view === 'laser' ? s.preview.cut : '' }, i, sheets.length, 'wood')}</g>`;
    }).join('');
    body = `<defs><filter id="sh" x="-5%" y="-5%" width="110%" height="110%"><feDropShadow dx="0.6" dy="0.8" stdDeviation="0.6" flood-opacity=".45"/></filter></defs>` + body;
  } else {
    const s = sheets[state.sheet];
    body = sheetSvg(s.preview, sheets.length > 1 && res.kind !== 'project' && !res.split ? state.sheet : null, sheets.length);
  }
  const W = pv0.Wmm, H = pv0.Hmm;
  if (fin) {
    try { state.look = finishedLook(res, { photoUrl: res.photoUrl, t: num('matT') || 3 }); $('#preview').innerHTML = state.look.svg; }
    catch (e) { console.error(e); state.look = null; $('#preview').innerHTML = '<div class="empty"><p>The finished look could not be drawn for this design.</p></div>'; }
  } else $('#preview').innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${W * 4}" height="${H * 4}">${body}</svg>`;
  $('#download').disabled = false;
  const unit = res.kind === 'project' || res.split ? 'sheet' : 'layer';
  $('#download').textContent = sheets.length > 1 ? (state.sheet === -1 ? 'Download all layers' : `Download ${unit} ${state.sheet + 1}`) : 'Download SVG';
  $('#downloadAll').hidden = !res.combined;
  $('#downloadAll').textContent = res.kind === 'project' || res.split ? 'All sheets in one file' : 'All layers in one file';
  const st = res.stats;
  $('#stats').innerHTML = [
    st.sizeText ? `${st.sizeText}` : `Size <b>${st.widthMM} × ${st.heightMM} mm</b>`,
    st.parts > 1 ? `<b>${st.parts}</b> parts` : '',
    st.cutLengthMM ? `Cut length <b>${(st.cutLengthMM / 1000).toFixed(2)} m</b>` : '',
    sheets.length > 1 ? `<b>${sheets.length}</b> sheets` : '',
    st.dpi ? `Photo <b>${st.dpi} dpi</b>` : '',
  ].filter(Boolean).join('<span>·</span>');
  const curP = state.sheet >= 0 && sheets[state.sheet]?.parts;
  const cur = curP ? `<li class="note"><span>On this sheet:</span> ${curP.map(p => `<span>${escapeHtml(p)}</span>`).join(' · ')}</li>` : '';
  $('#warnings').innerHTML = res.warnings.map(w => `<li>${escapeHtml(w)}</li>`).join('') + (res.notes || []).map(n => `<li class="note">${escapeHtml(n)}</li>`).join('') + cur;
}

// ---------- downloads ----------
function baseName() {
  if (state.src === 'project') {
    const k = $('#project').value, words = k === 'birth' ? val('birthName') : k === 'logos' ? (val('lgKind') === 'logo' ? val('lgText') || val('lgLine') : val('lgLetter') + '-' + val('lgText')) : k === 'tags2' ? val('tg2Names').split('\n')[0] : k === 'xorn' ? (['family', 'bauble'].includes(val('xornStyle')) ? val('xornLine1') : val('xornNames').split('\n')[0]) : k === 'tree2' ? val('tree2Year') : k === 'figure' ? val('figName') : k === 'stand' ? val('standWords') : k === 'cross' ? (val('crossName').split('\n')[0] || val('crossWord1')) : k === 'decor' ? (val('decName').split('\n')[0] || val('decText1')) : k === 'wedding' ? [val('wedName1'), val('wedName2')].filter(Boolean).join('-') || val('wedLine') : k === 'events2' ? (val('ev2Name') || val('ev2Line1') || val('ev2Number')) : k === 'love' ? ([val('loveName1'), val('loveName2')].filter(Boolean).join('-') || val('loveLine')) : k === 'famtree' ? (val('ftKind') === 'wall' ? val('ftWallWords').split('\n')[0] : val('ftWord') || val('ftNames').split('\n')[0]) : k === 'ruler' ? val('rlName') : k === 'textcross' ? (val('tcPreset') !== 'own' ? val('tcPreset') : val('tcText').split(/\s+/).slice(0, 3).join('-')) : k === 'crossverse' ? val('cvVerse').split('\n')[0] : k === 'wordcross' ? (val('wcHeading') || val('wcLines').split('|')[0]) : k === 'mech' ? (val('mcKind') === 'hinge' ? val('mcPattern') : val('mcName')) : k === 'treestand' ? (val('tsFamily') || val('tsNames').split('\n')[0]) : k === 'hearttree' ? (val('htMsgName') || val('htMsg')) : k === 'keepsake' ? (val('ksDesign') === 'couplestand' ? val('ksCouple') : val('ksNames').split('\n')[0] || val('ksBase1') || val('ksMsg')) : k === 'office' ? (val('ofLine1') || val('ofLine2')) : k === 'makers' ? (val('mkLine1') || val('mkKind')) : k === 'stack' ? (val('stShape') === 'words' ? val('stWords') : val('stTop') || val('stShape') + '-' + val('stProfile')) : k === 'waffle' ? val('wgForm') : k === 'wordframe' ? (val('wfKind') === 'heartcouple' ? val('wfSmall') : val('wfWord')) : k === 'wallart' ? val('waCaption') : k === 'cal2' ? (val('c2Words') || [val('c2Name1'), val('c2Name2')].filter(Boolean).join('-') || val('c2Year')) : k === 'xmas3d' ? (val('x3Name').split('\n')[0] || val('x3Words')) : k === 'xmas3' ? (val('xlName').split('\n')[0] || val('xlWords')) : k === 'xmas4' ? val('x4Name').split('\n')[0] : k === 'xmas5' ? val('x5Name') : k === 'xflat' ? (val('xfName') || val('xfWords') || val('xfLetter')) : k === 'gift' ? (val('giftName') || val('giftWords') || val('giftYear')) : k === 'maps' ? val('mapTitle') : k === 'photo2' ? (val('ph2Kind') === 'standee' ? val('ph2Name') : val('ph2Names')) : k === 'lamp' ? (val('projText1') || MOTIFS[val('lampMotif')]?.label || '') : val('projText1');
    return ({ ornament: 'ornament-' + ($('#ornShape').value), tree: '3d-tree', tissue: 'tissue-box', jewelry: 'jewelry-box', tags: 'name-tags', mandala: 'mandala', birth: 'name-and-birthday', frame: 'photo-frame-' + val('frameShape'), famtree: (val('ftKind') === 'wall' ? 'family-tree-wall-' : 'family-tree-') + val('ftShape'), ruler: 'name-ruler-' + val('rlTheme'), textcross: 'text-cross-' + val('tcStyle'), wordcross: 'word-cross-' + val('wcH') + 'mm', qr: 'qr-' + val('qrKind'), treestand: 'family-tree-stand-' + val('tsBase'), hearttree: 'heart-tree-' + val('htBase'), keepsake: 'keepsake-' + val('ksDesign'), office: 'office-' + val('ofDesign'), wordframe: 'word-frame-' + val('wfKind'), wallart: 'wall-art-' + val('waKind'), cal2: 'calendar-' + val('c2Kind'), photo2: val('ph2Kind') === 'standee' ? 'photo-standee' : 'photo-puzzle', maps: 'map-' + val('mapRegion'), lamp: '3d-lamp', box: 'box-' + val('boxStyle'), flexbox: 'bendy-box-' + val('flexShape'), keychain: 'keychains', tags2: val('tg2Kind') + '-tags', logos: val('lgKind') === 'logo' ? 'logo-' + val('lgShape') : val('lgKind') === 'badge' ? 'club-badge-' + val('bdShape') : 'monogram-' + val('lgKind'), starsign: 'star-sign-' + val('starSign'), xorn: 'christmas-ornament-' + val('xornStyle'), tree2: 'christmas-tree-' + val('tree2Style'), figure: val('figKind') === 'angel3d' ? 'angel' : 'santa', stand: (val('standUse') === 'napkin' ? 'napkin-holder-' : 'topper-') + val('standStyle'), cross: 'cross-' + val('crossStyle'), decor: val('decKind'), wedding: (val('wedUse') === 'cake' ? 'cake-topper-' : 'sign-') + val('wedStyle'), events2: 'party-' + val('ev2Kind'), love: 'love-' + val('loveKind'), xmas3d: 'christmas-' + val('x3Kind'), xmas3: 'christmas-' + val('xlKind'), xmas4: 'christmas-' + val('x4Kind'), xmas5: 'christmas-' + val('x5Kind'), xflat: 'christmas-' + val('xfKind'), gift: ({ ringcal: 'ring-calendar', deskcal: 'desk-calendar' })[val('giftKind')] || val('giftKind'), tray: 'serving-tray-' + val('trWall'), mech: val('mcKind') === 'hinge' ? 'bendy-panel' : val('mcKind') === 'decor' ? 'gear-' + val('mcDecor') : 'gears-' + val('mcTeeth') + 't', crossverse: 'cross-verse-' + val('cvStyle') })[k] + '_' + (words.trim().replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 24) || 'laser');
  }
  let n = state.src === 'text' ? (getLines().find(l => l.text.trim())?.text.trim() || $('#motif').value || 'design') : state.src === 'idea' ? ($('#prompt').value.trim().split(/\s+/).slice(0, 4).join('-') || 'idea') : state.imgName;
  return n.replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 40) + '_' + state.mode;
}
// In the Claude preview, files go through its save capability; online, a normal download link.
let dl = null;
if (window.claude?.use) window.claude.use('downloads').then(d => { dl = d; }).catch(() => {});
const inFrame = (() => { try { return window.self !== window.top; } catch { return true; } })();
async function saveFile(name, text, type = 'image/svg+xml') {
  if (dl) {
    try { await dl.save({ filename: name, data: text }); return true; }
    catch (e) { if (e?.code === 'declined') return false; if (e?.code === 'rate_limited') { toast('Please wait a moment and press again.'); return false; } }
  }
  if (inFrame && window.claude) { toast('Saving files is not available in this view. Open the page in a browser to download.'); return false; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(text instanceof Blob ? text : new Blob([text], { type }));
  a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return true;
}
function toast(msg) {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; }
  const host = document.querySelector('dialog[open]') || document.body; if (t.parentNode !== host) host.append(t); // over the shape window when it is open
  t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 4000);
}
const finalSvg = (svg) => state.result.photoUrl ? svg.replaceAll('__PHOTO__', state.result.photoUrl) : svg;
$('#download').onclick = async () => {
  const res = state.result; if (!res) return;
  if (res.sheets.length === 1) return saveFile(baseName() + '.svg', finalSvg(res.sheets[0].svg));
  if (state.sheet >= 0) return saveFile(`${baseName()}_${res.sheets[state.sheet].name}.svg`, res.sheets[state.sheet].svg);
  for (const s of res.sheets) { if (!await saveFile(`${baseName()}_${s.name}.svg`, s.svg)) break; await new Promise(r => setTimeout(r, 400)); }
};
$('#downloadAll').onclick = () => state.result?.combined && saveFile(baseName() + '_all-layers.svg', state.result.combined);

// ---------- Google Drive ----------
function driveUI() {
  const ok = driveReady();
  ['driveSave', 'driveOpen', 'driveMine'].forEach(id => { $('#' + id).disabled = !ok; });
  if (!ok) $('#driveNote').textContent = 'Google Drive works once the app is online and a Google sign-in key is added to it (see the README). Until then, use Download.';
}
async function driveDo(btn, fn) {
  const b = $(btn), label = b.textContent; b.disabled = true; b.textContent = 'Working…';
  try { await fn(); $('#driveOff').hidden = false; }
  catch (e) { toast(e.message || 'Google Drive did not answer.'); }
  finally { b.disabled = !driveReady(); b.textContent = label; }
}
$('#driveSave').onclick = () => driveDo('#driveSave', async () => {
  const res = state.result; if (!res?.sheets?.length) { toast('Make a design first.'); return; }
  const n = baseName(), files = res.sheets.map(s => ({ name: res.sheets.length > 1 ? `${n}_${s.name}.svg` : `${n}.svg`, data: finalSvg(s.svg), type: 'image/svg+xml' }));
  if (state.look) { try { files.push({ name: n + '_finished.png', data: await pictureToPNG(state.look), type: 'image/png' }); } catch { /* picture optional */ } }
  if (state.steps?.length) files.push({ name: n + '_instructions.txt', data: state.steps.map((x, i) => `${i + 1}. ${x}`).join('\r\n') + `\r\n\r\n${COPYRIGHT}`, type: 'text/plain' });
  const out = await saveToDrive(files);
  toast(`Saved ${out.length} file${out.length > 1 ? 's' : ''} to the Laser SVG Maker folder in your Drive.`);
});
$('#driveOpen').onclick = () => driveDo('#driveOpen', async () => {
  const got = await pickFromDrive(); if (!got.length) return;
  const svgs = got.filter(g => /svg/i.test(g.type) || /\.svg$/i.test(g.name)), pics = got.filter(g => !svgs.includes(g));
  if (svgs.length) await addSvgFiles(svgs.map(g => new File([g.blob], /\.svg$/i.test(g.name) ? g.name : g.name + '.svg', { type: 'image/svg+xml' })));
  if (pics.length) { setSrc('image'); await loadFile(new File([pics[0].blob], pics[0].name, { type: pics[0].type })); }
});
$('#driveMine').onclick = () => driveDo('#driveMine', async () => {
  const list = mySvgs(); if (!list.length) { toast('My SVG files is empty.'); return; }
  const out = await saveToDrive(list.map(it => ({ name: it.name.replace(/\.svg$/i, '') + '.svg', type: 'image/svg+xml',
    data: it.raw || `<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="100mm" viewBox="0 0 100 100">${it.d.map(d => `<path d="${d}" fill="#000"/>`).join('')}</svg>` })));
  toast(`Saved ${out.length} SVG file${out.length > 1 ? 's' : ''} to your Drive.`);
});
$('#driveOff').onclick = () => { disconnectDrive(); $('#driveOff').hidden = true; toast('Disconnected from Google Drive.'); };

// ---------- AI idea ----------
async function checkAI() {
  try {
    const r = await fetch(BASE + 'api/health', { cache: 'no-store' });
    const j = await r.json(); state.ai = !!j.ai; setDriveConfig(j.google);
  } catch { state.ai = false; }
  driveUI();
  $('#ideaNote').textContent = state.ai
    ? 'Free AI picture, then traced like any other picture. Try a few words; simple subjects work best.'
    : 'AI pictures work once this app runs online on your Cloudflare account. Until then, use a Picture or Name & shapes.';
  $('#ideaGo').disabled = !state.ai;
  $('#aiIdeasGo').disabled = !state.ai; $('#redrawGo').disabled = !state.ai; vecReady(true);
  if (!state.ai) $('#vecNote').textContent = 'AI shapes work once this app runs online on your Cloudflare account.';
  if (!state.ai) {
    $('#aiIdeasNote').textContent = 'AI ideas work once this app runs online. The occasions above work now.';
    $('#redrawNote').textContent = 'Redraw with AI works once this app runs online. Until then, try "Remove the background" and "How to trace" below.';
  }
}
$('#ideaGo').onclick = async () => {
  const prompt = $('#prompt').value.trim(); if (!prompt) return;
  const btn = $('#ideaGo'); btn.disabled = true; btn.textContent = 'Creating…';
  try {
    const headers = { 'content-type': 'application/json' };
    const key = store.getItem('laser-svg-key'); if (key) headers['x-app-key'] = key;
    const r = await fetch(BASE + 'api/idea', { method: 'POST', headers, body: JSON.stringify({ prompt, style: $('#ideaStyle').value }) });
    const j = await r.json();
    if (r.status === 401) { const k = window.prompt('This app needs its access code for AI pictures:'); if (k) { store.setItem('laser-svg-key', k); btn.disabled = false; btn.textContent = 'Create picture'; return btn.click(); } }
    if (!r.ok) throw new Error(j.error || 'The AI picture could not be made.');
    const img = await loadImage(j.image);
    state.ideaImg = img; state.ideaId++;
    $('#ideaImg').src = j.image; $('#ideaImg').hidden = false;
    changed();
  } catch (e) { showMessage(e.message, true); }
  finally { btn.disabled = !state.ai; btn.textContent = 'Create picture'; }
};


// ---------- ready projects ----------
const val = id => document.getElementById(id).value;
const projLines = () => [{ text: val('projText1'), font: val('projFont1'), size: 100 }, { text: val('projText2'), font: val('projFont2'), size: 60 }];
const fmt1 = n => Math.round(n * 10) / 10;
async function artIn(rect, { lines = projLines(), motifKey = '', motifPos = 'above', motifPct = 1.1 } = {}) {
  const ds = await layoutArt({ lines, motifKey, motifPos, motifPct, gap: 6 }, 1);
  return ds.length ? T.fitArt(ds, rect) : [];
}
// A row of shapes across a box wall, inside the finger joints.
function wallPattern(key, w, t, k = 0.7) {
  const r = { x0: 2 * t + 8, y0: t + 8, x1: w.w - 2 * t - 8, y1: w.h - 8 };
  const rw = r.x1 - r.x0, rh = r.y1 - r.y0; if (rw < 10 || rh < 10) return [];
  const s = Math.min(rh, rw) * k, n = Math.max(1, Math.min(6, Math.floor(rw / (s * 1.35))));
  const out = [], cy = (r.y0 + r.y1) / 2;
  for (let i = 0; i < n; i++) { const cx = r.x0 + rw * (i + 0.5) / n; out.push(...T.fitArt(MOTIFS[key].d, { x0: cx - s / 2, y0: cy - s / 2, x1: cx + s / 2, y1: cy + s / 2 })); }
  return out;
}
// A thin rounded band inside a W x H rectangle, `inset` mm from the edge (one path: outer, then the inner traced backwards).
function rectBand(W, H, inset, width, r) {
  const o = roundRectD(inset, inset, W - inset, H - inset, r);
  const i2 = inset + width, iw = W - 2 * i2, ih = H - 2 * i2;
  return o + cmdsToD(transformCmds(parsePath(roundRectD(-iw / 2, -ih / 2, iw / 2, ih / 2, Math.max(0.5, r - width))), [1, 0, 0, -1, W / 2, H / 2]));
}
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function holeFor(o, cutUnion, cut) { cutUnion.push(circleD(o.hole[0], o.hole[1], 5)); cut.push(circleD(o.hole[0], o.hole[1], 2)); }

// Name and date of birth, with the star sign picked from the date.
async function birthParts() {
  const W = Math.max(40, num('birthW')), o = shapeAny(val('birthShape'), W), hole = $('#birthHole').checked;
  const name = val('birthName').trim(), m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(val('birthDate'));
  let date = '', sign = val('birthSign');
  if (m) {
    const [y, mo, d] = [+m[1], +m[2], +m[3]], dd = String(d).padStart(2, '0'), mm = String(mo).padStart(2, '0');
    date = ({ dots: `${dd}.${mm}.${y}`, slash: `${dd}/${mm}/${y}`, long: `${d} ${MONTHS[mo - 1]} ${y}`, none: '' })[val('birthDateStyle')] ?? '';
    if (sign === 'auto') sign = signOf(mo, d);
  } else if (sign === 'auto') sign = '';
  if (sign === 'none') sign = '';
  if (!name && !date && !sign) return { message: 'Type a name or pick a date of birth.' };
  const lines = [];
  if (name) lines.push({ text: name, font: val('birthFont'), size: 100 });
  if (date) lines.push({ text: date, font: 'alfa', size: 42 });
  if (sign && $('#birthShowSign').checked) lines.push({ text: SIGN_NAMES[sign], font: 'alfa', size: 34 });
  if (val('birthLine').trim()) lines.push({ text: val('birthLine').trim(), font: 'lobster', size: 44 });
  const cutUnion = [...o.ds], cut = [];
  if (hole) holeFor(o, cutUnion, cut);
  const eng = await artIn(o.safe, { lines, motifKey: sign ? ($('#birthStars').checked ? 'stars:' + sign : sign) : '', motifPos: 'above', motifPct: lines.length > 2 ? 1.1 : 1.5 });
  return {
    parts: [{ name: 'birth', label: name || 'Birth date', w: o.w, h: o.h, cutUnion, cut, eng, hang: hole ? o.hole : null }],
    sizeText: `<b>${fmt1(o.w)} × ${fmt1(o.h)} mm</b>${sign ? `, star sign ${SIGN_NAMES[sign]}` : ''}`,
    notes: [sign && val('birthSign') === 'auto' ? `${SIGN_NAMES[sign]} is the star sign for this date.` : 'Engrave first, then cut.'],
  };
}

// Photo frame: front with the window, spacer, back and stand.
async function frameParts(t, slot, kerf) {
  const [a, b] = F.PHOTO_SIZES[val('framePhoto')] || [100, 150], wide = val('frameOrient') === 'landscape';
  const photoW = wide ? Math.max(a, b) : Math.min(a, b), photoH = wide ? Math.min(a, b) : Math.max(a, b);
  const words = projLines().filter(l => l.text.trim()), st = val('frameStand'), shape = val('frameShape');
  const fr = F.photoFrame({ shape, photoW, photoH, border: num('frameBorder'), textLines: words.length, t, slot, kerf, stand: st === 'hang' ? 'none' : 'fin', hang: st !== 'fin' });
  const front = fr.parts.find(p => p.name === 'front'), notes = [], warnings = [];
  front.eng = [];
  if (words.length && fr.textBox) front.eng.push(...await artIn(fr.textBox));
  const key = val('frameMotif'), B = fr.border;
  if (MOTIFS[key]) {
    // corners and all-around follow the middle of the whole border (words included); the top uses the band above the photo
    const whole = F.fitShape(shape === 'cloud' ? 'rounded' : shape, B / 2, B / 2, fr.W - B / 2, fr.H - B / 2)[0];
    const at = (ang, d = whole) => F.pointsAlong(d, 1, ang)[0];
    const place = val('framePlace'), up = -Math.PI / 2;
    let pts = place === 'corners' ? [-3, -1, 1, 3].map(k => at(k * Math.PI / 4))
      : place === 'around' ? F.pointsAlong(whole, Math.max(6, Math.min(28, Math.round(2 * (fr.W + fr.H) / (B * 1.25)))), up)
      : shape === 'heart' ? [at(up - 0.5, fr.midline), at(up + 0.5, fr.midline)] : [at(up, fr.midline)];
    const s = B * 0.66, tb = fr.textBox, m = 2;
    if (tb) pts = pts.filter(p => p && !(p[0] + s / 2 > tb.x0 + m && p[0] - s / 2 < tb.x1 - m && p[1] + s / 2 > tb.y0 + m && p[1] - s / 2 < tb.y1 - m));
    const art = pts.filter(Boolean).flatMap(([x, y]) => T.fitArt(MOTIFS[key].d, { x0: x - s / 2, y0: y - s / 2, x1: x + s / 2, y1: y + s / 2 }));
    if (val('frameHow') === 'cut') { front.cutArt = art; notes.push('The pictures are cut through the front, so the spacer shows behind them. Paint the spacer a colour for a nice effect.'); }
    else front.eng.push(...art);
  }
  if (fr.W > 290 || fr.H > 290) warnings.push(`The frame is ${fmt1(fr.W)} × ${fmt1(fr.H)} mm. Your X20 Pro's bed is 400 mm, but check your board is big enough.`);
  notes.push(fr.slide ? 'The photo slides in from the top, between the front and the back.' : 'Trim the photo along the spacer\'s window, then glue the three layers.');
  return {
    parts: fr.parts, warnings, notes,
    sizeText: `Frame <b>${fmt1(fr.W)} × ${fmt1(fr.H)} mm</b> for a ${photoW / 10} × ${photoH / 10} cm photo`,
    view: { frame: { win: front.cut.slice(front.cutUnion ? 0 : 1), slide: fr.slide, box: { x0: fr.mid.x - photoW / 2, y0: fr.mid.y - photoH / 2, x1: fr.mid.x + photoW / 2, y1: fr.mid.y + photoH / 2 } } },
    steps: { slide: fr.slide, stand: st, shapeLabel: F.FRAME_SHAPES[shape] },
  };
}

// 3D illusion lamp: an acrylic plate with glowing lines, standing in a bought LED base.
const LAMP_ART = { rounded: [0.13, 0.1, 0.87, 0.95], arch: [0.15, 0.26, 0.85, 0.95], circle: [0.2, 0.2, 0.8, 0.86], oval: [0.2, 0.18, 0.8, 0.88], heart: [0.25, 0.22, 0.75, 0.7], cloud: [0.2, 0.36, 0.8, 0.9] };
async function lampParts(t) {
  const key = val('lampMotif');
  if (!MOTIFS[key]) return { message: 'Pick a picture for the lamp.' };
  const W = Math.max(80, Math.min(280, num('lampW'))), H = Math.max(80, Math.min(280, num('lampH')));
  const shape = val('lampShape'), baseL = Math.max(30, Math.min(W - 10, num('lampBaseL'))), tabD = Math.max(4, Math.min(20, num('lampTabD')));
  let outer = F.fitShape(shape, 0, 0, W, H);
  // a flat bottom wide enough for the tab
  let yb = H;
  for (let y = H - 0.5; y > H * 0.5; y -= 0.5) { const c = F.chordAt(outer, y); if (c && c[1] - c[0] >= baseL + 10) { yb = y; break; } }
  if (yb < H - 0.01) outer = outer.map(d => F.clipD(d, { y1: yb }));
  const tw = baseL - 1, tab = `M${fmt1(W / 2 - tw / 2)} ${fmt1(yb - 2)}H${fmt1(W / 2 + tw / 2)}V${fmt1(yb + tabD)}H${fmt1(W / 2 - tw / 2)}Z`;
  const [fx0, fy0, fx1, fy1] = LAMP_ART[shape] || LAMP_ART.rounded;
  const words = projLines().filter(l => l.text.trim()), artBottom = Math.min(fy1 * H, yb - 8);
  const textH = words.length ? Math.min(30, 12 + words.length * 9) : 0;
  const artRect = { x0: fx0 * W, y0: fy0 * H, x1: fx1 * W, y1: artBottom - textH - (textH ? 4 : 0) };
  const mds = T.fitArt(MOTIFS[key].d, artRect);
  const eng = [illusionArt(mds, { style: val('lampStyle'), lines: num('lampLines'), gapMM: Math.max(1.6, Math.min(3.2, W / 60)), widthMM: 0.6 })].filter(Boolean);
  if (textH) eng.push(...await artIn({ x0: fx0 * W, y0: artBottom - textH, x1: fx1 * W, y1: artBottom }));
  const flip = $('#lampMirror').checked;
  const engF = flip ? eng.map(d => cmdsToD(transformCmds(parsePath(d), [-1, 0, 0, 1, W, 0]))) : eng;
  const warnings = [];
  if (t < 2.5 || t > 6) warnings.push(`Most LED bases take 3, 4 or 5 mm acrylic. Material is set to ${fmt1(t)} mm.`);
  return {
    parts: [{ name: 'plate', label: 'Acrylic plate', w: W, h: yb + tabD, cutUnion: [...outer, tab], cut: [], eng: engF, res: 12 }],
    sizeText: `Plate <b>${fmt1(W)} × ${fmt1(yb + tabD)} mm</b>, tab ${fmt1(tw)} × ${fmt1(tabD)} mm`,
    warnings,
    notes: [
      'Clear acrylic lets the X20 Pro\'s blue beam pass through, so it will not cut or engrave it properly. Use it with dark or coloured acrylic, or with the surface covered by masking tape or dark paint (test on a scrap), or have the plate cut at a shop with a CO2 laser.',
      `The tab is ${fmt1(tw)} mm long to fit a ${fmt1(baseL)} mm slot. Measure the slot on your LED base and change the length if it differs.`,
      'Try the design first in 3 mm plywood to check the size.',
    ],
    view: { lamp: { mirror: flip, art: eng } },
  };
}

// An outline from the bendy-box shapes, used as an ornament, tag or plate: same answer as T.ornamentShape.
const flexOrnCache = new Map();
function flexOrn(kind, W) {
  const key = kind + ':' + W; if (flexOrnCache.has(key)) return flexOrnCache.get(key);
  const pts = flexShape(kind, W);
  let w = 0, h = 0; for (const [x, y] of pts) { w = Math.max(w, x); h = Math.max(h, y); }
  const inside = (x, y) => pointIn(pts, x, y);
  let hy = 0; while (hy < h && !inside(w / 2, hy)) hy += 0.5;
  const hole = [w / 2, hy + 6];
  let safe = null;
  for (let k = 0.85; k > 0.15 && !safe; k -= 0.05) {
    const cx = w / 2, cy = h * 0.56, hw = w * k / 2, hh = h * k * 0.36;
    const x0 = cx - hw, x1 = cx + hw, y0 = Math.max(cy - hh, hole[1] + 6), y1 = cy + hh;
    if (y1 - y0 < 8) continue;
    const pts9 = [[x0, y0], [x1, y0], [x0, y1], [x1, y1], [cx, y0], [cx, y1], [x0, (y0 + y1) / 2], [x1, (y0 + y1) / 2]];
    if (pts9.every(([x, y]) => inside(x, y))) safe = { x0: x0 + 2, y0: y0 + 1, x1: x1 - 2, y1: y1 - 2 };
  }
  safe ||= { x0: w * 0.3, y0: h * 0.4, x1: w * 0.7, y1: h * 0.75 };
  const r = { ds: [ptsToD(pts)], w, h, safe, hole, tab: true };
  flexOrnCache.set(key, r);
  return r;
}
const shapeAny = (kind, W) => kind.startsWith('f:') ? flexOrn(kind.slice(2), W) : T.ornamentShape(kind, W);
const tagShapeAny = (kind, w, h, holeAt) => {
  if (!kind.startsWith('f:')) return T.tagShape(kind, w, h, holeAt);
  const o = flexOrn(kind.slice(2), w);
  return { ...o, hole: holeAt === 'none' ? null : o.hole };
};
const SIGN_DATES = { aries: '21 March to 19 April', taurus: '20 April to 20 May', gemini: '21 May to 20 June', cancer: '21 June to 22 July', leo: '23 July to 22 August', virgo: '23 August to 22 September', libra: '23 September to 22 October', scorpio: '23 October to 21 November', sagittarius: '22 November to 21 December', capricorn: '22 December to 19 January', aquarius: '20 January to 18 February', pisces: '19 February to 20 March' };

// A traced piece from the main engine: the outline that follows the art, with the art engraved (keychains).
function outlinePiece(ds, { offsetMM = 3, hole = true, mode = 'engrave', weldMM = 0 } = {}) {
  const b = bboxOf(ds); if (!b) return null;
  const o = withDefaults({ mode, border: mode === 'engrave' ? 'outline' : 'none', offsetMM, weldMM, minSpeckMM2: 0.05, fillHolesMM2: 0, bridges: false, hole: { on: hole, dMM: 4, rimMM: 3 }, pxPerMM: 12 });
  const r = build({ kind: 'vector', ds: moveD(ds, -b.x0, -b.y0), w: b.w, h: b.h }, o);
  const pv = r.sheets?.[0]?.preview; if (!pv) return null;
  return { w: pv.Wmm, h: pv.Hmm, cut: pv.cut ? [pv.cut] : [], eng: pv.eng ? [pv.eng] : [] };
}

// keychains: a name on an outline with a hole tab, a big letter with the name along it, a family photo
async function keychainParts2(style) {
  const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(fontFor(s, k)), s, 50); } };
  const W = Math.max(30, num('keyW')), parts = [], notes = [], lines = val('keyNames').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 40);
  if (style === 'photo') {
    const img = state.img ? prepImage(state.img, state.imgId) : state.merge?.img;
    if (!img) return { message: 'Choose a family photo on the Picture tab first (a plain, light background works best), then come back to Projects. You can also add it under "Put my picture in it".' };
    const iw = img.naturalWidth || img.width || 600, ih = img.naturalHeight || img.height || 600, k = 600 / Math.max(iw, ih);
    const w = Math.max(2, Math.round(iw * k)), h = Math.max(2, Math.round(ih * k));
    const words = lines[0] ? { ds: await layoutArt({ lines: [{ text: lines[0], font: val('keyFont'), size: 100 }] }) } : null;
    const r = photoKey({ gray: grayFrom(img, w, h), w, h }, { W, style: val('keyPhotoLook'), cellMM: 0.6, words });
    if (r.failed) return { message: r.warnings[0] || 'No clear outline of the people was found. Try a photo with a plain, light background, or turn on background removal on the Picture tab.' };
    notes.push('The keychain follows the outline of the people, with a rim of wood round them and a hole at the top. Engrave first, then cut.', ...r.warnings);
    const p = r.parts[0];
    return { parts: [p], notes, sizeText: `Family photo keychain, <b>${fmt1(p.w)} × ${fmt1(p.h)} mm</b>` };
  }
  if (!lines.length) return { message: style === 'letter' ? 'Type a letter and a name, one per line, like "S Saleem".' : 'Type at least one name, one per line.' };
  for (const line of lines) {
    if (style === 'letter') {
      const L = letterLine(line); if (!L) continue;
      const r = await letterKey({ letter: L.letter, name: L.name, letterFont: val('keyLetterFont'), nameFont: val('keyFont'), H: W }, ctx);
      if (r) { parts.push(...r.parts); notes.push(...r.notes); }
    } else {
      const r = await outlineKey({ name: line, font: val('keyFont'), W, off: Math.max(1.5, num('keyOff') || 3), how: style === 'outline' ? 'two' : 'one' }, ctx);
      if (r) parts.push(...r.parts);
    }
  }
  if (!parts.length) return { message: 'The names could not be drawn. Try another font.' };
  if (style === 'outline') notes.push('Cut the backs in one colour of wood and the names in another (or paint them), then glue each name on its back, over the lightly engraved name. The hole tab sits at the start of the name.');
  if (style === 'outline1') notes.push('One piece: the name is engraved and a thin blue line round it looks like a raised edge. The hole tab sits at the start of the name.');
  if (style === 'letter') notes.push('A bold letter font (slab or heavy) leaves the most room for the name.');
  const n = style === 'outline' ? parts.length / 2 : parts.length;
  return { parts, notes, sizeText: `<b>${Math.round(n)}</b> keychain${n > 1 ? 's' : ''}, about ${fmt1(W)} mm ${style === 'letter' ? 'tall' : style === 'photo' ? 'wide' : 'long'}` };
}

async function keychainParts() {
  if (['outline', 'outline1', 'letter', 'photo'].includes(val('keyStyle'))) return keychainParts2(val('keyStyle'));
  const names = val('keyNames').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 40);
  if (!names.length) return { message: 'Type at least one name, one per line.' };
  const style = val('keyStyle'), W = Math.max(30, num('keyW')), parts = [], notes = [];
  for (const [i, name] of names.entries()) {
    const lines = [{ text: name, font: fontFor(name, val('keyFont')), size: 100 }];
    if (style === 'engrave') {
      const g = T.tagShape('rounded', W, Math.max(16, W * 0.34), 'left');
      const cutUnion = [...g.ds, circleD(g.hole[0], g.hole[1], 5)], cut = [circleD(g.hole[0], g.hole[1], 2)];
      parts.push({ name: `key-${i + 1}`, label: name, w: g.w, h: g.h, cutUnion, cut, eng: await artIn(g.safe, { lines, motifKey: val('keyMotif'), motifPos: 'right', motifPct: 1 }), res: 12, hang: g.hole });
      continue;
    }
    let art = await layoutArt({ lines: style === 'initial' ? [{ ...lines[0], text: [...name][0] }] : lines, motifKey: style === 'initial' ? '' : val('keyMotif'), motifPos: 'right', motifPct: 1 }, 1);
    const b = bboxOf(art); if (!b) continue;
    const k = (style === 'initial' ? W * 0.75 : W) / Math.max(b.w, b.h * (style === 'initial' ? 1 : 0));
    art = moveD(art, -b.x0 * k, -b.y0 * k, k);
    if (style === 'initial') {
      const bi = bboxOf(art), small = await layoutArt({ lines: [{ text: name, font: 'alfa', size: 100 }] }, 1), bs = bboxOf(small);
      const ks = Math.min(bi.w * 0.7 / bs.w, bi.h * 0.16 / bs.h);
      const p = outlinePiece(art, { offsetMM: 2.5 }); if (!p) continue;
      const nm = moveD(small, 0, 0, ks), bn = bboxOf(nm);
      p.eng.push(...moveD(nm, (p.w - bn.w) / 2 - bn.x0, p.h - bn.h - 6 - bn.y0));
      parts.push({ name: `key-${i + 1}`, label: name, ...p, res: 12 });
      notes.push('The name is engraved small on the big letter. Use a bold font so the letter is wide enough.');
      continue;
    }
    const base = outlinePiece(art, { offsetMM: 3 }); if (!base) continue;
    if (style === 'layered') {
      const top = outlinePiece(art, { offsetMM: 0, hole: false, mode: 'cutout', weldMM: 0.6 });
      parts.push({ name: `key-${i + 1}-base`, label: `${name}, back layer`, w: base.w, h: base.h, cut: base.cut, eng: base.eng, res: 12 });
      if (top) parts.push({ name: `key-${i + 1}-letters`, label: `${name}, letters to glue on`, w: top.w, h: top.h, cut: top.cut, eng: [], res: 12 });
    } else parts.push({ name: `key-${i + 1}`, label: name, ...base, res: 12 });
  }
  if (!parts.length) return { message: 'The names could not be drawn. Try another font.' };
  if (style === 'layered') notes.push('Cut the back layer in one colour of wood and the letters in another, then glue the letters on top, over the lightly engraved name. Joined fonts like Lobster or Pacifico keep each name in one piece.');
  if (style === 'cutname') notes.push('The tag follows the shape of the letters. A key ring goes through the hole at the top.');
  return { parts, notes, sizeText: `<b>${names.length}</b> keychain${names.length > 1 ? 's' : ''}, about ${fmt1(W)} mm long` };
}

async function starParts() {
  const key = val('starSign'), how = val('starHow'), W = Math.max(50, num('starW')), hole = $('#starHole').checked;
  const label = CONSTELLATIONS[key].label, name = val('starName').trim(), notes = [];
  const lines = [];
  if (name) lines.push({ text: name, font: fontFor(name, 'lobster'), size: 100 });
  if ($('#starShowName').checked) { lines.push({ text: label, font: 'cinzel', size: name ? 46 : 80 }); lines.push({ text: SIGN_DATES[key], font: 'alfa', size: 30 }); }
  if (how === 'alone') {
    const a = constellationArt(key, { w: W, h: W * 0.75, style: 'cut', starKind: val('starKind') });
    const b = bboxOf(a.ds), ds = moveD(a.ds, 4 - b.x0, 4 - b.y0), w = b.w + 8, h = b.h + 8;
    const cutUnion = [...ds], cut = [];
    let hang = null;
    if (hole) {
      const top = a.points.reduce((m, p) => p[1] < m[1] ? p : m), hx = top[0] + 4 - b.x0, hy = top[1] + 4 - b.y0;
      cutUnion.push(circleD(hx, hy - 4, 4.5)); cut.push(circleD(hx, hy - 4, 1.8)); hang = [hx, hy - 4];
    }
    notes.push('The stars and the lines are one piece of wood. Thread a thin ribbon through the hole at the top star.');
    const parts = [{ name: 'stars', label: `${label} stars`, w, h, cutUnion, cut, eng: [], hang }];
    if (lines.length) {
      const o = T.ornamentShape('plaque', Math.min(W, 140)), eng = await artIn(o.safe, { lines });
      parts.push({ name: 'name-plaque', label: 'Name plaque', w: o.w, h: o.h, cutUnion: [...o.ds], cut: [], eng });
      notes.push('The name is on a small plaque of its own, to glue below the stars or hang beside them.');
    }
    return { parts, notes, sizeText: `${label}, <b>${fmt1(w)} × ${fmt1(h)} mm</b>` };
  }
  const o = shapeAny(val('starShape'), W), r = o.safe;
  const split = lines.length ? r.y0 + (r.y1 - r.y0) * 0.64 : r.y1;
  const a = constellationArt(key, { w: r.x1 - r.x0, h: split - r.y0 - 2, style: how === 'plate' ? 'cut' : 'engrave', starKind: val('starKind') });
  const art = T.fitArt(a.ds, { x0: r.x0, y0: r.y0, x1: r.x1, y1: split - 2 });
  const cutUnion = [...o.ds], cut = [];
  if (hole) holeFor(o, cutUnion, cut);
  let eng = [], cutArt = [];
  if (how === 'plate') { cutArt = art; notes.push('The stars and their lines are cut through, and come out as one piece you can keep as a second ornament.'); }
  else eng = art;
  if (lines.length) eng = [...eng, ...await artIn({ x0: r.x0, y0: split + 1, x1: r.x1, y1: r.y1 }, { lines })];
  return { parts: [{ name: 'star-sign', label, w: o.w, h: o.h, cutUnion, cut, eng, cutArt, hang: hole ? o.hole : null }], notes, sizeText: `${label}, <b>${fmt1(o.w)} × ${fmt1(o.h)} mm</b>` };
}

// The loaded picture as engraved halftone dots for the family photo ornament (null when no picture is loaded).
function xornPhoto(W) {
  const img0 = state.img; if (!img0) return null;
  try {
    const img = prepImage(img0, state.imgId), aw = img.width, ah = img.height;
    const w = Math.max(20, 0.6 * W), h = w * ah / aw, r = 6;
    const wpx = Math.max(2, Math.round(w * r)), hpx = Math.max(2, Math.round(h * r));
    const g = grayFrom(img, wpx, hpx);
    const a = toneArt(g, wpx, hpx, r, { style: 'halftone', cellMM: Math.max(0.9, w / 55), inside: (x, y) => ((x - w / 2) / (w / 2)) ** 2 + ((y - h / 2) / (h / 2)) ** 2 <= 1 });
    return a.eng ? { ds: [a.eng], w, h } : null;
  } catch (e) { console.warn('photo for the ornament', e); return null; }
}

// The loaded picture for the photo puzzle and standee: grey values and colours, at most 600 px across (null when no picture).
function ph2Picture() {
  const img0 = state.img; if (!img0) return null;
  try {
    const img = prepImage(img0, state.imgId), k = Math.min(1, 600 / Math.max(img.width, img.height));
    const w = Math.max(8, Math.round(img.width * k)), h = Math.max(8, Math.round(img.height * k));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const cx = c.getContext('2d', { willReadFrequently: true });
    cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(img, 0, 0, w, h);
    const rgba = cx.getImageData(0, 0, w, h).data, gray = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) gray[i] = 0.299 * rgba[4 * i] + 0.587 * rgba[4 * i + 1] + 0.114 * rgba[4 * i + 2];
    return { gray, rgba, w, h };
  } catch (e) { console.warn('photo for the puzzle or standee', e); return null; }
}

async function projectInput() {
  const kind = val('project'), t = Math.max(1, num('matT')), kerf = Math.max(0, num('kerf')), slot = Math.max(0.5, num('slotMM'));
  const notes = [], warnings = [];
  let parts = [], sizeText = '', extraView = {}, extraSteps = {};
  if (kind === 'ornament') {
    const W = Math.max(30, num('ornW')), o = shapeAny(val('ornShape'), W);
    const holeD = 4, rim = 3, hole = $('#ornHole').checked;
    const cutUnion = [...o.ds], cut = [];
    if (hole) { cutUnion.push(circleD(o.hole[0], o.hole[1], holeD / 2 + rim)); cut.push(circleD(o.hole[0], o.hole[1], holeD / 2)); }
    const motif = val('ornMotif'), how = val('ornMotifHow'), hasText = projLines().some(l => l.text.trim());
    let eng = [], cutArt = [];
    if (motif && how === 'cut') {
      const r = o.safe, split = hasText ? r.y0 + (r.y1 - r.y0) * 0.55 : r.y1;
      cutArt = T.fitArt(MOTIFS[motif].d, { x0: r.x0, y0: r.y0, x1: r.x1, y1: split - 2 });
      if (hasText) eng = await artIn({ x0: r.x0, y0: split + 1, x1: r.x1, y1: r.y1 });
      notes.push('The picture is cut through. Any part of it that is not joined to the rest will fall out.');
    } else eng = await artIn(o.safe, { motifKey: motif, motifPct: projLines().filter(l => l.text.trim()).length > 1 ? 1.3 : 2.2 });
    const n = Math.max(1, Math.min(40, Math.round(num('ornCount'))));
    for (let i = 0; i < n; i++) parts.push({ name: `ornament-${i + 1}`, label: n > 1 ? `Ornament ${i + 1}` : 'Ornament', w: o.w, h: o.h, cutUnion, cut, eng, cutArt, hang: hole ? o.hole : null });
    sizeText = `Ornament <b>${fmt1(o.w)} mm</b> wide`;
    notes.push('Engrave first, then cut. Thread a ribbon or string through the loop.');
  } else if (kind === 'tree') {
    const H = num('treeH'), W = num('treeW'), tiers = Math.round(num('treeTiers'));
    const star = $('#treeStar').checked;
    parts = T.tree3D({ H, W, tiers, trunkW: num('treeTrunk'), slot, holes: $('#treeHoles').checked, star });
    if (projLines().some(l => l.text.trim())) {
      const Hc = H * 0.9, ybp = Hc * (tiers - 1) / tiers;
      parts[1].eng = await artIn({ x0: W / 2 - W * 0.26, y0: ybp + (Hc - ybp) * 0.35, x1: W / 2 + W * 0.26, y1: Hc - 3 });
      // piece A: its slot comes up from the bottom to the middle, so its words go in the upper half
      if ($('#treeBoth').checked) parts[0].eng = await artIn({ x0: W / 2 - W * 0.17, y0: H * 0.3, x1: W / 2 + W * 0.17, y1: H * 0.46 });
    }
    if (star) notes.push('The star on the top is part of piece A, so it stays strong.');
    sizeText = `Tree <b>${fmt1(W)} × ${fmt1(H)} mm</b>, slot ${fmt1(slot)} mm`;
    notes.push('Slide piece B down onto piece A at right angles, slot into slot. If it is loose, make the slot narrower; if it is tight, make it wider.');
  } else if (kind === 'tissue' && val('tisStyle') !== 'classic') {
    const r = tissueBox2({ style: val('tisStyle'), L: num('tisL'), Wd: num('tisW'), H: num('tisH'), t, kerf, pattern: val('tisPattern'), opening: val('tisOpen'), theme: val('tisTheme'), animal: val('tisAnimal') });
    parts = r.parts; notes.push(...r.notes); extraSteps = { list: r.steps };
    if (r.view) extraView = r.view;
    const face = parts.find(p => p.artRect);
    if (face) face.eng = [...(face.eng || []), ...await artIn(face.artRect, { motifKey: val('tisMotif'), motifPos: 'left', motifPct: 1.3 })];
    for (const p of parts) if (p.themeRect) p.cutArt = p.theme === 'name' ? await artIn(p.themeRect, { motifKey: '' }) : MOTIFS[p.theme] ? T.fitArt(MOTIFS[p.theme].d, p.themeRect) : [];
    sizeText = `Outside <b>${r.outer.map(fmt1).join(' × ')} mm</b>`;
  } else if (kind === 'tissue') {
    const r = T.tissueBox({ L: num('tisL'), Wd: num('tisW'), H: num('tisH'), t, kerf, opening: val('tisOpen'), openL: Math.min(num('tisL') * 0.6, 150), openW: Math.min(num('tisW') * 0.36, 45) });
    parts = r.parts; const front = parts.find(p => p.name === 'front');
    front.eng = await artIn({ x0: 2 * t + 10, y0: t + 10, x1: front.w - 2 * t - 10, y1: front.h - 10 }, { motifKey: val('tisMotif'), motifPos: 'left', motifPct: 1.3 });
    const how = val('tisSides'), key = val('tisSideMotif');
    if (how !== 'none' && MOTIFS[key]) {
      for (const w of parts.filter(p => p.name === 'back' || p.name === 'left' || p.name === 'right')) {
        const art = wallPattern(key, w, t, how === 'cut' ? 0.62 : 0.7);
        if (how === 'cut') w.cutArt = art; else w.eng = art;
      }
      if (how === 'cut') notes.push('The back and the sides have cut-out shapes, so the tissue box shows through. Parts of a shape that are not joined to the rest fall out.');
    }
    sizeText = `Outside <b>${r.outer.map(fmt1).join(' × ')} mm</b>`;
    notes.push('Glue the four walls and the top at the finger joints. The cover slips over the tissue box from above.');
  } else if (kind === 'jewelry') {
    const r = T.jewelryBox({ L: num('jewL'), Wd: num('jewW'), H: num('jewH'), t, kerf, dividers: Math.max(0, Math.min(4, Math.round(num('jewDiv')))) });
    parts = r.parts; const lid = parts.find(p => p.name === 'lid');
    const border = $('#jewBorder').checked;
    lid.eng = await artIn(border ? { x0: 14, y0: 12, x1: lid.w - 14, y1: lid.h - 12 } : { x0: 12, y0: 10, x1: lid.w - 12, y1: lid.h - 10 }, { motifKey: val('jewMotif'), motifPos: 'above', motifPct: 1.1 });
    if (border) lid.eng.push(rectBand(lid.w, lid.h, 5, 1.2, 3));
    const key = val('jewSideMotif');
    if (val('jewSides') === 'engrave' && MOTIFS[key]) for (const w of parts.filter(p => ['front', 'back', 'left', 'right'].includes(p.name))) w.eng = wallPattern(key, w, t, 0.62);
    sizeText = `Outside <b>${r.outer.map(fmt1).join(' × ')} mm</b>`;
    notes.push('Glue the walls to the bottom. Glue the lip centred under the lid so the lid sits inside the walls. Dividers push in across the box.');
  } else if (kind === 'tags') {
    const names = val('tagNames').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 80);
    if (!names.length) return { message: 'Type at least one name, one per line.' };
    const g = tagShapeAny(val('tagShape'), Math.max(20, num('tagW')), Math.max(12, num('tagH')), val('tagHole'));
    const cutUnion = [...g.ds], cut = [];
    if (g.hole) { if (g.tab) cutUnion.push(circleD(g.hole[0], g.hole[1], 5)); cut.push(circleD(g.hole[0], g.hole[1], 2)); }
    for (const [i, name] of names.entries()) {
      const eng = await artIn(g.safe, { lines: [{ text: name, font: val('tagFont'), size: 100 }, { text: val('tagLine2'), font: 'alfa', size: 42 }], motifKey: val('tagMotif'), motifPos: 'left', motifPct: 1.0 });
      parts.push({ name: `tag-${i + 1}`, label: name, w: g.w, h: g.h, cutUnion, cut, eng, res: 12, hang: g.hole || null });
    }
    sizeText = `<b>${names.length}</b> tags, ${fmt1(g.w)} × ${fmt1(g.h)} mm`;
    notes.push('Each name is sized to fit its tag. Long names come out smaller.');
  }
  else if (kind === 'mandala') {
    const D = Math.max(40, Math.min(290, num('manD'))), N = Math.max(3, Math.min(24, Math.round(num('manCount'))));
    const hole = $('#manHole').checked, off = hole ? 6 : 0, cx = D / 2, cy = D / 2 + off;
    const cutUnion = [circleD(cx, cy, D / 2)], cut = [];
    if (hole) { cutUnion.push(circleD(cx, 5, 5)); cut.push(circleD(cx, 5, 2)); }
    // band (annulus) as one path: outer circle, inner circle traced the other way
    const band = (r0, r1) => circleD(cx, cy, r1) + cmdsToD(transformCmds(parsePath(circleD(0, 0, r0)), [1, 0, 0, -1, cx, cy]));
    const ring = (key, R, n, size, start) => {
      const out = [], ds = MOTIFS[key]?.d || [], k = size / 100;
      for (let i = 0; i < n; i++) {
        const th = start + i * 2 * Math.PI / n, ph = th + Math.PI / 2, co = Math.cos(ph) * k, si = Math.sin(ph) * k;
        const m = [co, si, -si, co, cx + R * Math.cos(th) - 50 * (co - si), cy + R * Math.sin(th) - 50 * (si + co)];
        for (const d of ds) out.push(cmdsToD(transformCmds(parsePath(d), m)));
      }
      return out;
    };
    const top = -Math.PI / 2, rR = D * 0.3, sR = Math.min(D * 0.24, 2 * Math.PI * rR / N * 0.92);
    const shapes = [], eng = [band(D / 2 - 4, D / 2 - 2.6)];
    const key = val('manMotif'), mid = val('manCentre');
    if (key) shapes.push(...ring(key, rR, N, sR, top));
    if (mid && MOTIFS[mid]) shapes.push(...T.fitArt(MOTIFS[mid].d, { x0: cx - D * 0.12, y0: cy - D * 0.12, x1: cx + D * 0.12, y1: cy + D * 0.12 }));
    const r2 = val('manRing2'), R2 = D / 2 - 9;
    if (r2 === 'dots') for (let i = 0; i < 2 * N; i++) { const a = top + (i + 0.5) * Math.PI / N; eng.push(circleD(cx + R2 * Math.cos(a), cy + R2 * Math.sin(a), Math.min(2.2, D * 0.018))); }
    else if (r2 === 'small' && key) eng.push(...ring(key, R2, 2 * N, Math.min(9, 2 * Math.PI * R2 / (2 * N) * 0.85), top + Math.PI / (2 * N)));
    else if (r2 === 'band') eng.push(band(R2 - 1.5, R2 + 1.5));
    let cutArt = [];
    if (val('manHow') === 'cut') { cutArt = shapes; notes.push('The shapes are cut through. Any part of a shape that is not joined to the rest will fall out.'); }
    else eng.push(...shapes);
    if (!key && !mid) warnings.push('Pick a shape for the ring or the middle.');
    if (sR < 10) warnings.push(`Each shape in the ring is only ${fmt1(sR)} mm. Use fewer shapes or a bigger diameter so the details stay clear.`);
    parts.push({ name: 'mandala', label: 'Mandala', w: D, h: D + off, cutUnion, cut, eng, cutArt, hang: hole ? [cx, 5] : null });
    sizeText = `Mandala <b>${fmt1(D)} mm</b> across, ${N} shapes in the ring`;
    notes.push(D <= 110 ? 'At this size it makes a good coaster. Seal it with oil or varnish if cups will stand on it.' : 'Engrave first, then cut.');
  }
  else if (kind === 'birth') {
    const r = await birthParts(); if (r.message) return r;
    parts = r.parts; sizeText = r.sizeText; notes.push(...r.notes);
  } else if (kind === 'frame') {
    const r = await frameParts(t, slot, kerf);
    parts = r.parts; sizeText = r.sizeText; notes.push(...r.notes); warnings.push(...r.warnings); extraView = r.view; extraSteps = r.steps;
  } else if (kind === 'photo2') {
    const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(fontFor(s, k)), s, 50); } };
    const r = await photo2Parts({ kind: val('ph2Kind'), style: val('ph2Style'), W: num('ph2W'), rows: num('ph2Rows'), cols: num('ph2Cols'), names: val('ph2Names'), words: val('ph2Words'), date: val('ph2Date'), border: val('ph2Border'), easel: $('#ph2Easel').checked, H: num('ph2H'), name: val('ph2Name'), scene: val('ph2Scene'), tol: num('ph2Tol'), font: val('ph2Font'), font2: val('ph2Font2'), t, kerf, slot }, ctx, ph2Picture());
    if (r.message) return r;
    parts = r.parts; notes.push(...(r.notes || [])); warnings.push(...(r.warnings || [])); sizeText = r.sizeText || ''; extraSteps = { list: r.steps || [] }; extraView = r.view?.layout ? { layout: r.view.layout } : {};
    const m = parts.findIndex(p => p.main); if (m > 0) parts.unshift(...parts.splice(m, 1));
  } else if (kind === 'maps') {
    mapVis();
    const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(fontFor(s, k)), s, 50); } };
    const r = await mapsParts({ region: val('mapRegion'), style: val('mapStyle'), size: num('mapSize'), plaque: val('mapPlaque'), fill: val('mapFill'), pattern: val('mapPattern'), patternHow: val('mapPatternHow'), title: val('mapTitle'), sub: val('mapSub'), font: val('mapFont'), city: val('mapCity'), cities: $('#mapCities').checked, lines: $('#mapLines').checked, highlight: val('mapHighlight') }, ctx);
    parts = r.parts; notes.push(...(r.notes || [])); sizeText = r.sizeText || ''; extraSteps = { list: r.steps || [] };
  } else if (kind === 'box') {
    const st = val('boxStyle'), poly = ['tri', 'penta', 'hex', 'oct'].includes(st);
    const jew = !!JEWEL_STYLES[st];
    const r = jew ? jewelGen({ style: st, L: num('boxL'), W: num('boxW'), H: num('boxH'), t, kerf, lidArt: val('boxLid'), rings: num('boxRings'), mirror: val('boxMirror'), mirrorSize: val('boxMirrorSize') })
      : boxGen({ style: st, L: num('boxL'), W: num('boxW'), H: poly ? num('boxH2') : num('boxH'), D: num('boxD'), t, kerf, front: val('boxFront'),
        grid: val('boxGrid'), cells: num('boxCells'), drawers: num('boxDrawers'), pull: val('boxPull'), decks: num('boxDecks'), slots: num('boxSlots'), pockets: val('boxPockets') });
    parts = r.parts; notes.push(...r.notes); extraSteps = { list: r.steps }; if (r.view) extraView = r.view;
    // a patterned or lace lid already has its picture, so only the words go there
    const motifKey = ['keepsake', 'filigree'].includes(st) ? '' : val('boxMotif');
    const face = parts.find(p => p.artRect);
    // the monogram box: a big initial on the first line, the name small under it
    const lines = st === 'organizer' ? [{ text: val('projText1'), font: val('projFont1'), size: 100 }, { text: val('projText2'), font: val('projFont2'), size: 28 }] : projLines();
    if (face) face.eng = [...(face.eng || []), ...await artIn(face.artRect, { lines, motifKey, motifPos: 'above', motifPct: 1.1 })];
    // a message under the lid: engraved mirrored, because that piece is glued engraved side down
    for (const p of parts.filter(q => q.msgRect)) {
      const msg = val('boxMsg').trim(); if (!msg) continue;
      const a = await artIn(p.msgRect, { lines: [{ text: msg, font: val('projFont2'), size: 60 }] });
      p.eng = [...(p.eng || []), ...a.map(d => cmdsToD(transformCmds(parsePath(d), [-1, 0, 0, 1, p.w, 0])))];
    }
    for (const p of parts.filter(q => q.artMore)) p.eng = [...(p.eng || []), ...await artIn(p.artMore, { motifKey: '', motifPos: 'above', motifPct: 1 })];
    sizeText = `${BOX_STYLES[st] || JEWEL_STYLES[st]}, outside <b>${r.outer.map(fmt1).join(' × ')} mm</b>`;
  } else if (kind === 'flexbox') {
    const sh = val('flexShape'), W = Math.max(50, num('flexW'));
    let pts;
    if (sh === 'letter') {
      const txt = val('flexLetter').trim() || 'S', te = await engine(), f = await te.font(fontFor(txt, val('flexFont')));
      const s0 = te.shape(f, txt, 100), k = W / Math.max(1, s0.bbox.w), s1 = te.shape(f, txt, 100 * k);
      pts = outlineFromDs(s1.d, Math.max(2, num('flexRound')));
      if (!pts) return { message: 'That letter could not be made into a box. Try a bolder font.' };
      notes.push('A letter box follows the outside of the letter. The hole in letters like O or A is left out.');
    } else pts = flexShape(sh, W);
    const r = flexBox({ pts, H: Math.max(20, num('flexH')), t, kerf, lid: $('#flexLid').checked, maxStrip: Math.max(150, Math.min(num('bedW'), num('bedH')) - 10) });
    parts = r.parts; notes.push(...r.notes); extraSteps = { list: r.steps };
    const face = parts.find(p => p.name === 'lid') || parts.find(p => p.artRect);
    if (face?.artRect) face.eng = await artIn(face.artRect, { motifKey: val('flexMotif'), motifPos: 'above', motifPct: 1.1 });
    sizeText = `${sh === 'letter' ? 'Letter' : FLEX_SHAPES[sh]} box <b>${r.outer.map(fmt1).join(' × ')} mm</b>, wall strip ${fmt1(r.stripLength || r.perimeter)} mm`;
  } else if (kind === 'keychain') {
    const r = await keychainParts(); if (r.message) return r;
    parts = r.parts; sizeText = r.sizeText; notes.push(...r.notes);
  } else if (kind === 'tags2') {
    const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(fontFor(s, k)), s, 50); } };
    const r = await tags2Parts({ kind: val('tg2Kind'), names: val('tg2Names'), line: val('tg2Line'), size: num('tg2Size'), frame: val('tg2Frame'), how: val('tg2How'), shape: val('tg2Shape'), pattern: val('tg2Pattern'), animal: val('tg2Animal'), font: val('tg2Font'), font2: val('tg2Font2'), t, kerf }, ctx);
    parts = r.parts; notes.push(...(r.notes || [])); sizeText = r.sizeText || ''; extraSteps = { list: r.steps || [] };
    const m = parts.findIndex(p => p.main); if (m > 0) parts.unshift(...parts.splice(m, 1));
  } else if (kind === 'logos') {
    const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(fontFor(s, k)), s, 50); } };
    const r = await logosParts({ kind: val('lgKind'), text: val('lgText'), line: val('lgLine'), line2: val('lgLine2'), letter: val('lgLetter'), shape: val('lgShape'), symbol: val('lgSymbol'), how: val('lgHow'), size: num('lgSize'), hole: $('#lgHole').checked, badgeShape: val('bdShape'), badgeHow: val('bdHow'), stripes: val('bdStripes'), ball: val('bdBall'), stars: num('bdStars'), stand: $('#bdStand').checked, font: val('lgFont'), font2: val('lgFont2'), t, kerf }, ctx);
    if (r.message) return r;
    parts = r.parts; notes.push(...(r.notes || [])); sizeText = r.sizeText || ''; extraSteps = { list: r.steps || [] };
  } else if (kind === 'starsign') {
    const r = await starParts(); if (r.message) return r;
    parts = r.parts; sizeText = r.sizeText; notes.push(...r.notes);
  } else if (['xorn', 'tree2', 'figure', 'stand'].includes(kind)) {
    const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(fontFor(s, k)), s, 50); } };
    const r = kind === 'xorn' ? await xornParts({ style: val('xornStyle'), W: num('xornW'), name: val('xornNames'), line1: val('xornLine1'), line2: val('xornLine2'), nameFont: val('xornNameFont'), lineFont: val('xornLineFont'), scene: val('xornScene'), top: val('xornTop'), how: val('xornHow'), t, photo: val('xornStyle') === 'family' && $('#xornPhoto').checked ? xornPhoto(num('xornW')) : null }, ctx)
      : kind === 'tree2' ? await tree2Parts({ style: val('tree2Style'), H: num('tree2H'), words: val('tree2Words'), year: val('tree2Year'), font: val('tree2Font'), stand: val('tree2Stand'), t, kerf }, ctx)
      : kind === 'figure' ? await figureParts({ kind: val('figKind'), H: num('figH'), name: val('figName'), font: val('figFont'), t, kerf }, ctx)
      : await standParts({ style: val('standStyle'), use: val('standUse'), W: num('standW'), H: num('standH'), gap: num('standGap'), words: val('standWords').trim() || undefined, font: val('standFont'), t, kerf }, ctx);
    parts = r.parts; notes.push(...(r.notes || [])); sizeText = r.sizeText || ''; extraSteps = { list: r.steps || [] }; if (kind === 'tree2' && r.view) extraView = r.view;
    // the main piece first, so the flat picture shows it; for layered pieces, the most detailed layer
    const layered = kind === 'xorn' ? parts.filter(p => /layer/.test(p.name)) : [];
    const size = p => [...(p.cut || []), ...(p.eng || [])].reduce((n, d) => n + d.length, 0);
    const best = layered.length > 1 ? layered.reduce((a, b) => size(b) > size(a) ? b : a) : parts.find(p => p.main);
    const m = parts.indexOf(best); if (m > 0) parts.unshift(...parts.splice(m, 1));
  } else if (kind === 'tray') {
    const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(fontFor(s, k)), s, 50); } };
    const r = await trayParts({ L: num('trL'), W: num('trW'), H: num('trH'), handles: val('trHandles'), rise: num('trRise'), wall: val('trWall'), base: val('trBase'), words: val('trWords'), words2: val('trWords2'), font: val('trFont'), font2: val('trFont2'), t, kerf }, ctx);
    parts = r.parts; notes.push(...r.notes); warnings.push(...r.warnings); sizeText = r.sizeText; extraSteps = { list: r.steps }; extraView = r.view;
  } else if (kind === 'decor') {
    const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(fontFor(s, k)), s, 50); } };
    const r = await decorParts({ kind: val('decKind'), size: num('decSize'), text1: val('decText1'), text2: val('decText2'), text3: val('decText3'), lines: val('decLines'), how: val('decHow'), pieces: val('decPieces'), nums: $('#decNums').checked, name: val('decName').trim(), font: val('decFont'), t, kerf, slot }, ctx);
    parts = r.parts; notes.push(...(r.notes || [])); warnings.push(...(r.warnings || [])); sizeText = r.sizeText || ''; extraSteps = { list: r.steps || [] }; if (r.view) extraView = r.view;
    const m = parts.findIndex(p => p.main); if (m > 0) parts.unshift(...parts.splice(m, 1));
  } else if (['cross', 'wedding', 'events2', 'love', 'xmas3d', 'gift', 'famtree'].includes(kind)) {
    const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(fontFor(s, k)), s, 50); } };
    const r = kind === 'cross' ? await crossParts({ style: val('crossStyle'), how: val('crossHow'), H: num('crossH'), word1: val('crossWord1'), word2: val('crossWord2'), name: val('crossName').trim(), font: val('crossFont'), t, kerf }, ctx)
      : kind === 'wedding' ? await weddingParts({ style: val('wedStyle'), use: val('wedUse'), W: num('wedW'), name1: val('wedName1'), name2: val('wedName2'), date: val('wedDate'), line: val('wedLine'), font: val('wedFont'), font2: val('wedFont2'), t, kerf }, ctx)
      : kind === 'events2' ? await events2Parts({ kind: val('ev2Kind'), use: val('ev2Use'), W: num('ev2W'), line1: val('ev2Line1'), name: val('ev2Name'), number: val('ev2Number'), theme: val('ev2Theme'), list: val('ev2List'), font: val('ev2Font'), font2: val('ev2Font2'), t, kerf }, ctx)
      : kind === 'love' ? await loveParts({ kind: val('loveKind'), use: val('loveUse'), W: num('loveW'), name1: val('loveName1'), name2: val('loveName2'), joiner: val('loveJoiner'), date: val('loveDate'), line: val('loveLine'), accent: val('loveAccent'), lang: val('loveLang'), weekStart: val('loveWeek'), monthTitle: val('loveMonthTitle'), days: val('loveDays'), bigLetter: $('#loveBig').checked, initial: val('loveInitial'), time: val('loveTime'), dateText: val('loveDateText'), list: val('loveList'), font: val('loveFont'), font2: val('loveFont2'), t, kerf }, ctx)
      : kind === 'xmas3d' ? await xmas2Parts({ kind: val('x3Kind'), size: num('x3Size'), pattern: val('x3Pattern'), words: val('x3Words'), name: val('x3Name').trim(), font: val('x3Font'), t, kerf }, ctx)
      : kind === 'famtree' ? await famtreeParts({ kind: val('ftKind'), parents: num('ftParents'), kids: num('ftKids'), pet: val('ftPet'), birds: num('ftBirds'), words: val('ftWallWords'), hole: $('#ftHole').checked, shape: val('ftShape'), size: num('ftSize'), style: val('ftStyle'), names: val('ftNames'), nameHow: val('ftNameHow'), stand: val('ftStand'), word: val('ftWord'), line: val('ftLine'), font: val('ftFont'), nameFont: val('ftFont2'), seed: num('ftSeed') || 0, t, kerf }, ctx)
      : await giftParts({ kind: val('giftKind'), size: num('giftSize'), depth: num('giftDepth'), words: val('giftWords'), name: val('giftName'), year: +val('giftYear') || 2027, lang: val('giftLang'), months: val('giftMonths').trim() || undefined, font: val('giftFont'), t, kerf }, ctx);
    parts = r.parts; notes.push(...(r.notes || [])); warnings.push(...(r.warnings || [])); sizeText = r.sizeText || ''; extraSteps = { list: r.steps || [] };
    if (kind === 'cross' && r.view) extraView = r.view;
    const m = parts.findIndex(p => p.main); if (m > 0) parts.unshift(...parts.splice(m, 1));
  } else if (kind === 'xmas3') {
    const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(fontFor(s, k)), s, 50); } };
    const r = await xmas3Parts({ kind: val('xlKind'), size: num('xlSize'), scene: val('xlScene'), count: num('xlCount'), mount: val('xlMount'), words: val('xlWords'), name: val('xlName').trim(), font: val('xlFont'), t, kerf }, ctx);
    parts = r.parts; notes.push(...(r.notes || [])); warnings.push(...(r.warnings || [])); sizeText = r.sizeText || ''; extraSteps = { list: r.steps || [] };
    if (r.view) extraView = r.view;
    const m = parts.findIndex(p => p.main); if (m > 0) parts.unshift(...parts.splice(m, 1));
  } else if (kind === 'xmas4') {
    const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(fontFor(s, k)), s, 50); } };
    const r = await xmas4Parts({ kind: val('x4Kind'), size: num('x4Size'), height: num('x4Height'), scene: val('x4Scene'), roof: val('x4Roof'), side: val('x4Side'), base: $('#x4Base').checked, light: $('#x4Light').checked, name: val('x4Name').trim(), font: val('x4Font'), t, kerf }, ctx);
    parts = r.parts; notes.push(...(r.notes || [])); warnings.push(...(r.warnings || [])); sizeText = r.sizeText || ''; extraSteps = { list: r.steps || [] };
    if (r.view) extraView = r.view;
    const m = parts.findIndex(p => p.main); if (m > 0) parts.unshift(...parts.splice(m, 1));
  } else if (kind === 'xmas5') {
    const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(fontFor(s, k)), s, 50); } };
    const r = await xmas5Parts({ kind: val('x5Kind'), size: num('x5Size'), pattern: val('x5Pattern'), count: num('x5Count'), ring: val('x5Ring'), top: val('x5Top'), name: val('x5Name').trim(), font: val('x5Font'), t, kerf }, ctx);
    parts = r.parts; notes.push(...(r.notes || [])); warnings.push(...(r.warnings || [])); sizeText = r.sizeText || ''; extraSteps = { list: r.steps || [] };
    if (r.view) extraView = r.view;
  } else if (kind === 'xflat') {
    const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(fontFor(s, k)), s, 50); } };
    const r = await xflatParts({ kind: val('xfKind'), size: num('xfSize'), style: val('xfStyle'), how: val('xfHow'), words: val('xfWords'), name: val('xfName'), line: val('xfLine'), year: val('xfYear'), letter: val('xfLetter'), font: val('xfFont'), font2: val('xfFont2'), t, kerf }, ctx);
    parts = r.parts; notes.push(...r.notes); warnings.push(...r.warnings); sizeText = r.sizeText || ''; extraSteps = { list: r.steps };
    const m = parts.findIndex(p => p.main); if (m > 0) parts.unshift(...parts.splice(m, 1));
    if (r.view) extraView = r.view;
  } else if (kind === 'ruler') {
    const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(fontFor(s, k)), s, 50); } };
    const r = await rulerParts({ theme: val('rlTheme'), length: val('rlLen'), layers: val('rlLayers'), name: val('rlName'), hearts: $('#rlHearts').checked, width: num('rlW'), font: val('rlFont'), t, kerf }, ctx);
    parts = r.parts; notes.push(...(r.notes || [])); warnings.push(...(r.warnings || [])); sizeText = r.sizeText || ''; extraSteps = { list: r.steps || [] };
    if (r.view) extraView = r.view;
  } else if (kind === 'crossverse') {
    const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(k), s, 50); } };
    const r = await crossverseParts({ preset: val('cvPreset'), verse: val('cvVerse'), ref: val('cvRef'), refHow: val('cvRefHow'), style: val('cvStyle'), height: num('cvH'), pattern: val('cvPattern'), font: val('cvFont'), font2: val('cvFont2'), side: val('cvSide'), holes: val('cvHoles'), t, kerf }, ctx);
    parts = r.parts; notes.push(...(r.notes || [])); warnings.push(...(r.warnings || [])); sizeText = r.sizeText || ''; extraSteps = { list: r.steps || [] };
  } else if (kind === 'textcross') {
    const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(k), s, 50); } };
    const r = await textcrossParts({ style: val('tcStyle'), preset: val('tcPreset'), text: val('tcText'), big: val('tcBig'), H: num('tcH'), font: val('tcFont'), how: val('tcHow'), edge: val('tcEdge'), hang: $('#tcHang').checked, t, kerf }, ctx);
    parts = r.parts; notes.push(...(r.notes || [])); warnings.push(...(r.warnings || [])); sizeText = r.sizeText || ''; extraSteps = { list: r.steps || [] };
    if (r.view) extraView = r.view;
  } else if (kind === 'wordcross') {
    const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(fontFor(s, k)), s, 50); } };
    const r = await wordcrossParts({ H: num('wcH'), bar: num('wcBar'), span: num('wcSpan'), heading: val('wcHeading'), lines: val('wcLines'), layout: val('wcLayout'), ref: val('wcRef'), ends: val('wcEnds'), side: val('wcSide'), font: val('wcFont'), refFont: val('wcFont2'), hang: $('#wcHang').checked, t, kerf }, ctx);
  } else if (kind === 'mech') {
    const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(fontFor(s, k)), s, 50); } };
    const r = await mechParts({ kind: val('mcKind'), teeth: num('mcTeeth'), teeth2: num('mcTeeth2'), module: num('mcModule'), pair: $('#mcPair').checked, bore: num('mcBore'), boreKind: val('mcBoreKind'), hub: val('mcHub'), name: val('mcName'), font: val('mcFont'), decor: val('mcDecor'), count: num('mcCount'), size: num('mcSize'),
      W: num('mcW'), H: num('mcH'), pattern: val('mcPattern'), zone: val('mcZone'), band: num('mcBand'), L: num('mcL'), gap: num('mcGap'), pitch: num('mcPitch'), t, kerf }, ctx);
    parts = r.parts; notes.push(...r.notes); warnings.push(...r.warnings); sizeText = r.sizeText; extraSteps = { list: r.steps };
    if (r.view) extraView = r.view;
  } else if (kind === 'qr') {
    const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(fontFor(s, k)), s, 50); } };
    const r = await qrPieces({ content: qrContent(val('qrWhat'), val('qrText'), val('qrExtra'), val('qrSec')), level: val('qrLevel'), kind: val('qrKind'), size: num('qrSize'), quiet: num('qrQuiet'), look: val('qrLook'), invert: $('#qrInvert').checked, top: val('qrTop'), bottom: val('qrBottom'), font: val('qrFont'), t, kerf }, ctx);
    if (r.message) return r;
    parts = r.parts; notes.push(...r.notes); warnings.push(...r.warnings); sizeText = r.sizeText; extraSteps = { list: r.steps }; if (r.view) extraView = r.view;
  } else if (kind === 'treestand') {
    const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(fontFor(s, k)), s, 50); } };
    const r = await treestandParts({ names: val('tsNames'), family: val('tsFamily'), nameHow: val('tsNameHow'), base: val('tsBase'), familyHow: val('tsFamHow'), foot: val('tsFoot'), leaves: val('tsLeaves'), size: num('tsSize'), font: val('tsFont'), famFont: val('tsFont2'), seed: num('tsSeed') || 0, t, kerf }, ctx);
    parts = r.parts; notes.push(...(r.notes || [])); warnings.push(...(r.warnings || [])); sizeText = r.sizeText || ''; extraSteps = { list: r.steps || [] };
    if (r.view) extraView = r.view;
  } else if (kind === 'wallart') {
    const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(fontFor(s, k)), s, 50); } };
    const r = await wallartParts({ kind: val('waKind'), size: num('waSize'), hang: val('waHang'), caption: val('waCaption').trim(), font: val('waFont'), t, kerf }, ctx);
    parts = r.parts; notes.push(...r.notes); warnings.push(...(r.warnings || [])); sizeText = r.sizeText; extraSteps = { list: r.steps };
  } else if (kind === 'hearttree') {
    const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(fontFor(s, k)), s, 50); } };
    const r = await hearttreeParts({ names: val('htNames'), msg: val('htMsg'), msgName: val('htMsgName'), base: val('htBase'), baseText: val('htBaseText'), size: num('htSize'), sym: $('#htSym').checked, font: val('htFont'), font2: val('htFont2'), t, kerf }, ctx);
    parts = r.parts; notes.push(...r.notes); warnings.push(...r.warnings); sizeText = r.sizeText; extraSteps = { list: r.steps }; extraView = r.view;
  } else if (kind === 'keepsake') {
    const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(fontFor(s, k)), s, 50); } };
    const d = val('ksDesign');
    const r = await keepsakeParts({ design: d, names: d === 'couplestand' ? val('ksCouple') : val('ksNames'), nameHow: val('ksNameHow'), frame: val('ksFrame'), pose: d === 'couplestand' ? val('ksPose2') : val('ksPose'), msg: val('ksMsg'), baseText: val('ksBase1'), baseText2: val('ksBase2'), base: val('ksBase'), size: num('ksSize'), seed: num('ksSeed'), font: val('ksFont'), font2: val('ksFont2'), t, kerf }, ctx);
    parts = r.parts; notes.push(...r.notes); warnings.push(...r.warnings); sizeText = r.sizeText; extraSteps = { list: r.steps }; extraView = r.view;
  } else if (kind === 'makers') {
    const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(fontFor(s, k)), s, 50); } };
    const r = await makerParts({ kind: val('mkKind'), shape: val('mkShape'), style: val('mkStyle'), pic: val('mkPic'), lang: val('mkLang'), line1: val('mkLine1'), line2: val('mkLine2'), size: num('mkSize'), tiers: num('mkTiers'), dowel: num('mkDowel'), font: val('mkFont'), font2: val('mkFont2'), t, kerf }, ctx);
    parts = r.parts; notes.push(...r.notes); warnings.push(...r.warnings); sizeText = r.sizeText; extraSteps = { list: r.steps }; if (r.view) extraView = r.view;
  } else if (kind === 'stack') {
    const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(fontFor(s, k)), s, 50); } };
    const r = await stackParts({ shape: val('stShape'), profile: val('stProfile'), words: val('stWords'), top: val('stTop').trim(), size: num('stSize'), layers: num('stLayers'), wall: num('stWall'), pins: $('#stPins').checked, guides: $('#stGuides').checked, numbers: $('#stNumbers').checked, font: val('stFont'), t, kerf }, ctx);
    parts = r.parts; notes.push(...r.notes); warnings.push(...r.warnings); sizeText = r.sizeText; extraSteps = { list: r.steps }; extraView = r.view;
  } else if (kind === 'waffle') {
    const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(fontFor(s, k)), s, 50); } };
    const r = await waffleParts({ form: val('wgForm'), size: num('wgSize'), height: num('wgHeight'), count: num('wgCount'), count2: num('wgCount2'), t, kerf }, ctx);
    parts = r.parts; notes.push(...r.notes); warnings.push(...r.warnings); sizeText = r.sizeText; extraSteps = { list: r.steps }; extraView = r.view;
  } else if (kind === 'office') {
    const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(fontFor(s, k)), s, 50); } };
    const r = await officeParts({ design: val('ofDesign'), line1: val('ofLine1'), line2: val('ofLine2'), deco: val('ofDeco'), size: num('ofSize'), angle: num('ofAngle'), slot: num('ofSlot'), width: num('ofWidth'), font: val('ofFont'), font2: val('ofFont2'), t, kerf }, ctx);
    parts = r.parts; notes.push(...r.notes); warnings.push(...r.warnings); sizeText = r.sizeText; extraSteps = { list: r.steps }; extraView = r.view;
  } else if (kind === 'wordframe') {
    const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(fontFor(s, k)), s, 50); } };
    const r = await wordframeParts({ kind: val('wfKind'), word: val('wfWord'), small: val('wfSmall'), font: val('wfFont'), textHow: val('wfTextHow'), photos: num('wfPhotos'), shapes: val('wfShapes'), seed: num('wfSeed'), mirror: $('#wfMirror').checked, couple: $('#wfCouple').checked, width: num('wfW'), rim: num('wfRim'), layers: val('wfLayers'), stand: val('wfStand'), line: $('#wfLine').checked, t, kerf }, ctx);
    parts = r.parts; notes.push(...r.notes); warnings.push(...r.warnings); sizeText = r.sizeText; extraSteps = { list: r.steps }; extraView = r.view;
  } else if (kind === 'cal2') {
    const ctx = { text: async (s, k) => { const te = await engine(); return te.shape(await te.font(fontFor(s, k)), s, 50); } };
    const r = await cal2Parts({ kind: val('c2Kind'), size: num('c2Size'), year: num('c2Year'), lang: val('c2Lang'), week: val('c2Week'), digits: val('c2Digits'), theme: val('c2Theme'), use: val('c2Use'), layout: val('c2Layout'), scene: val('c2Scene'), slides: val('c2Slides'), peg: val('c2Peg'), name1: val('c2Name1'), name2: val('c2Name2'), joiner: val('c2Joiner'), nameFont: val('c2NameFont'), date: val('c2Date'), words: val('c2Words'), months: val('c2Months'), days: val('c2Days'), font: val('c2Font'), font2: val('c2Font2'), t, kerf }, ctx);
    parts = r.parts; notes.push(...r.notes); warnings.push(...r.warnings); sizeText = r.sizeText; extraSteps = { list: r.steps }; extraView = r.view;
  } else if (kind === 'lamp') {
    const r = await lampParts(t); if (r.message) return r;
    parts = r.parts; sizeText = r.sizeText; notes.push(...r.notes); warnings.push(...r.warnings); extraView = r.view;
  }
  if (Math.abs(t - 3) > 0.01 && ['tree', 'tissue', 'jewelry', 'frame', 'box', 'flexbox'].includes(kind)) notes.push(`Joints are made for ${fmt1(t)} mm material.`);
  const names = new Set(parts.map(p => p.name));
  const boxy = ['tissue', 'jewelry', 'box'].includes(kind) && names.has('front') && names.has('right') && (kind !== 'box' || names.has('lid') || names.has('top') || !names.has('lid-top'));
  // for a flat picture, the decorated piece goes first
  if (!boxy) { let i = parts.findIndex(p => p.artRect && p.eng?.length); if (i < 0) i = parts.findIndex(p => p.artRect); if (i > 0) parts.unshift(...parts.splice(i, 1)); }
  const view = { kind: kind === 'tree' ? 'tree' : boxy ? 'box' : kind === 'frame' ? 'frame' : kind === 'lamp' ? 'lamp' : 'flat', project: boxy && kind === 'box' ? 'jewelry' : kind, t, ...extraView };
  const hole = kind === 'makers' ? parts.some(p => p.hang) : ['photo2', 'maps', 'tags2', 'logos', 'xorn', 'tree2', 'figure', 'stand', 'cross', 'decor', 'wedding', 'events2', 'love', 'xmas3d', 'xmas3', 'xmas4', 'xmas5', 'gift', 'famtree', 'ruler', 'crossverse', 'wordcross', 'textcross', 'treestand', 'qr', 'wallart', 'xflat', 'cal2'].includes(kind) ? parts.some(p => p.hang) : kind === 'ornament' ? $('#ornHole').checked : kind === 'mandala' ? $('#manHole').checked : kind === 'birth' ? $('#birthHole').checked : kind === 'starsign' ? $('#starHole').checked : kind === 'keychain' ? true : val('tagHole') !== 'none';
  return { kind: 'project', parts, notes, warnings, sizeText, view, steps: assemblySteps(kind, { t, slot, kerf, dividers: kind === 'jewelry' ? Math.round(num('jewDiv')) : 0, hole, count: parts.length, ...extraSteps }) };
}
$('#project').addEventListener('change', refreshVisibility);

function applyPreset(set) {
  for (const [id, v] of Object.entries(set)) { const el = document.getElementById(id); if (el) { if (el.type === 'checkbox') el.checked = !!v; else el.value = v; } }
  if ('x3Kind' in set) { x3KindChanged(true); if (set.x3Pattern) $('#x3Pattern').value = set.x3Pattern; }
  if ('xlKind' in set) { xlKindChanged(true); for (const id of ['xlScene', 'xlCount', 'xlMount']) if (set[id] != null) $('#' + id).value = set[id]; }
  if ('x4Kind' in set) { x4KindChanged(true); for (const id of ['x4Size', 'x4Height']) if (set[id] != null) $('#' + id).value = set[id]; }
  if ('x5Kind' in set) { x5KindChanged(true); for (const id of ['x5Size', 'x5Pattern', 'x5Count', 'x5Ring', 'x5Top']) if (set[id] != null) $('#' + id).value = set[id]; x5Rows(); }
  if ('xfKind' in set) { xfKindChanged(true); if (set.xfStyle) $('#xfStyle').value = set.xfStyle; if (set.xfHow) $('#xfHow').value = set.xfHow; }
  if ('giftKind' in set) giftKindChanged(true);
  if ('c2Kind' in set) c2KindChanged(true);
  if ('tg2Kind' in set) tg2KindChanged(true);
  if ('lgKind' in set) lgKindChanged(true);
  if ('qrKind' in set) { qrKindChanged(false); qrWhatChanged(); }
  if ('decKind' in set) { decKindChanged(false); if (set.decFont) setDecFont(set.decFont); }
  if ('ev2Kind' in set) { ev2KindChanged(true); if (set.ev2Use) $('#ev2Use').value = set.ev2Use; }
  if ('ksDesign' in set) ksShow();
  if ('ofDesign' in set) ofShow();
  if ('stShape' in set || 'stProfile' in set) stShow();
  if ('mkKind' in set) mkShow();
  if ('loveKind' in set) { loveKindChanged(true); if (set.loveUse) $('#loveUse').value = set.loveUse; }
  if (state.src !== 'project') setSrc('project'); else { refreshVisibility(); changed(); }
}
// ---------- Ready designs: a section for each occasion and project, with pictures ----------
const galDlg = $('#galDlg');
let galTab = GALLERY[0].id, galGroup = null;
const GAL_GROUPS = {
  christmas: ['xorn', 'xflat', 'tree2', 'xtrees3', 'xmas3d', 'xmas3', 'xmas4', 'xmas5', 'christmas', 'trees', 'xmasboxes', 'family', 'lamps'],
  faith: ['crossverse', 'crosses', 'crosses2', 'wordcross', 'textcross', 'wallart', 'islamic', 'decor'],
  events: ['birth', 'keepsakes', 'hearttree', 'weddings', 'toppers', 'baby', 'dental2', 'ramadan2', 'islamic', 'decor', 'stands', 'cal2', 'calendars', 'easter', 'newyear', 'school', 'ramadan', 'more', 'zodiac'],
  boxes: ['flat3d', 'makers', 'office', 'jewelry', 'boxes', 'tray', 'gifts', 'flexboxes', 'xmasboxes', 'mech'],
  tissue: ['tissue', 'tissue2', 'tissue17', 'stands', 'decor'],
  tags: ['keychains', 'tags2', 'qr', 'ruler', 'family', 'famtree', 'treestand', 'school'],
  logos: ['logos', 'monograms', 'qr'],
  love: ['keepsakes', 'love', 'wordframe', 'famtree', 'treestand', 'hearttree', 'weddings', 'stands', 'toppers'],
  signs: ['starsky', 'zodiac', 'birth'],
  frames: ['frames', 'wordframe', 'photo2', 'lamps'],
  maps: ['maps'],
};
// favourites and recently opened ready designs (kept until the app is closed)
const FAV_KEY = 'laser-fav', RECENT_KEY = 'laser-recent';
const readIds = k => { try { const l = JSON.parse(store.getItem(k) || '[]'); return Array.isArray(l) ? l.filter(x => typeof x === 'string') : []; } catch { return []; } };
const writeIds = (k, l) => { try { store.setItem(k, JSON.stringify(l)); } catch { /* full or blocked: fine */ } };
const GAL_ITEMS = new Map(); for (const sec of GALLERY) for (const it of sec.items) GAL_ITEMS.set(it.id, { it, sec });
const PROJ_NAMES = [...$('#project').options].map(o => ({ value: o.value, en: (() => { try { return english(o); } catch { return ''; } })() || o.textContent.trim(), group: o.parentElement?.tagName === 'OPTGROUP' ? o.parentElement.dataset.i18nlabel || o.parentElement.label : '' }));
let galSearch = '';
const MINE = { fav: 'My favourites', recent: 'Recently opened', search: 'Search results' };
const fold = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[ً-ٰٟ̀-ͯ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
function searchHits(q) {
  const words = fold(q).split(/\s+/).filter(Boolean); if (!words.length) return { items: [], projects: [] };
  const hit = txt => { const f = fold(txt); return words.every(w => f.includes(w)); };
  const items = [];
  for (const [id, { it, sec }] of GAL_ITEMS) { const hay = [it.title, sec.label, tr(it.title), tr(sec.label)].join(' '); if (hit(hay)) items.push(id); }
  const projects = PROJ_NAMES.filter(p => hit([p.en, p.group, tr(p.en), tr(p.group)].join(' ')));
  return { items: items.slice(0, 120), projects };
}
// ---------- Popular projects on the start screen: picture cards with filter chips ----------
const SC_CHIPS = { new: 'New', fresh: 'Fresh ideas', flat3d: '3D from flat sheets', makers: 'To make and sell', office: 'Office and desk', love: 'Love and weddings', family: 'Family', christmas: 'Christmas', faith: 'Faith', home: 'Home and gifts', kids: 'Kids and parties' };
const SHOWCASE = {
  fresh: FRESH_IDS.slice(0, 8),
  office: ['of-phone', 'of-nameplate', 'of-cards', 'of-pencup', 'of-tablet', 'of-laptop', 'of-headphone', 'of-bookends'],
  new: ['sk-heart-bowl', 'wg-tooth', 'mk-earrings-lace', 'mk-night-moon', 'sk-tooth-dome', 'wg-dome', 'mk-tablenum', 'mk-menu'],
  makers: ['mk-earrings-lace', 'mk-tablenum', 'mk-menu', 'mk-memorial', 'mk-tiered', 'mk-night-moon', 'mk-earrings-moon', 'mk-night-mosque'],
  flat3d: ['sk-heart-bowl', 'sk-tooth-dome', 'sk-love', 'sk-vase', 'wg-dome', 'wg-tooth', 'wg-ball', 'wg-wave'],
  love: ['ks-coupletree', 'ks-dovering', 'ks-stand-heart', 'wd-swirl', 'lv-infinity', 'lv-heartnames', 'sn-couple', 'wd-hearts'],
  family: ['ks-familyheart', 'ks-roundtree', 'ft-heart', 'ft-round', 'ts-eight', 'ht-family', 'wf-family', 'tr-family'],
  christmas: ['xn-names', 'x3-cabin', 'x4-lantern-village', 'xo-bethlehem', 't2w-swirl', 'xb-tree', 'xl-tri-village', 'la-bethlehem'],
  faith: ['cv-psalm23', 'cr-celtic', 'wa-lastsupper', 'tc-round-lords', 'is-bismillah', 'wc-iam', 'cr-nativity', 'dc-chalice'],
  home: ['bx-hinge', 'fx-heart', 'ti-flower', 'st-mandala', 'jw-name', 'c2-modern', 'map-krg-cut', 'fr-family'],
  kids: ['rl-ship', 'bi-baby', 'kc-initial', 'ev2-stork', 'sc-tags', 'ph2-kids', 'zo-leo', 'ev2-birthday'],
};
let scChip = 'new';
function renderShowcase() {
  const grid = $('#scGrid'); if (!grid) return;
  $('#scChips').innerHTML = Object.entries(SC_CHIPS).map(([k, l]) => `<button type="button" class="chip${k === scChip ? ' on' : ''}" data-sc="${k}" aria-pressed="${k === scChip}">${esc(l)}</button>`).join('');
  grid.innerHTML = SHOWCASE[scChip].map(id => GAL_ITEMS.get(id)).filter(Boolean).map(({ it, sec }) =>
    `<button type="button" class="sccard" data-scid="${esc(it.id)}"><span class="scpic"><img src="${BASE}gallery/${esc(it.pic || it.id)}.png" alt="" loading="lazy" onerror="this.remove()">${/^(ks|of|nx|sk|wg|mk)-/.test(it.id) ? '<em class="scnew">New</em>' : ''}</span><b>${esc(it.title)}</b><small>${esc(sec.label)}</small></button>`).join('');
  $('#scChips').insertAdjacentHTML('beforeend', '<button type="button" class="chip dice" id="scDice" title="Open a ready design picked at random">🎲 Surprise me</button>');
  $$('#scChips [data-sc]').forEach(b => b.onclick = () => {
    scChip = b.dataset.sc;
    // fresh ideas: another 8 each time the chip is pressed
    if (scChip === 'fresh') SHOWCASE.fresh = [...FRESH_IDS].sort(() => Math.random() - 0.5).slice(0, 8);
    renderShowcase();
  });
  $('#scDice').onclick = () => { const ids = [...GAL_ITEMS.keys()]; scOpen(ids[Math.floor(Math.random() * ids.length)]); };
  $$('#scGrid [data-scid]').forEach(b => b.onclick = () => scOpen(b.dataset.scid));
}
function scOpen(id) {
  const it = GAL_ITEMS.get(id)?.it; if (!it) return;
  writeIds(RECENT_KEY, [it.id, ...readIds(RECENT_KEY).filter(x => x !== it.id)].slice(0, 24));
  applyPreset(it.set);
  $('#pvwrap')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  toast(`${it.title} is open. Change the words, size or pictures on the left.`);
}
setTimeout(renderShowcase, 0);
function openGallery(tab, group) {
  galGroup = group && GAL_GROUPS[group] ? GAL_GROUPS[group].filter(id => GALLERY.some(g => g.id === id)) : null;
  if (galGroup && !galGroup.length) galGroup = null;
  if (tab) galTab = tab; else if (galGroup) galTab = galGroup[0];
  renderGallery();
  if (galDlg.showModal) { if (!galDlg.hasAttribute('open')) galDlg.showModal(); } else galDlg.setAttribute('open', '');
}
function closeGallery() { if (galDlg.close) galDlg.close(); else galDlg.removeAttribute('open'); }
const tileHtml = (it, favs) => { const on = favs.includes(it.id); return `<div class="gwrap"><button type="button" class="tile gtile" data-id="${esc(it.id)}"><img src="${BASE}gallery/${esc(it.pic || it.id)}.png" alt="" loading="lazy" onerror="this.remove()"><span>${esc(it.title)}</span></button><button type="button" class="favbtn${on ? ' on' : ''}" data-fav="${esc(it.id)}" aria-pressed="${on}" title="${on ? 'Remove from my favourites' : 'Add to my favourites'}" aria-label="${on ? 'Remove from my favourites' : 'Add to my favourites'}">${on ? '★' : '☆'}</button></div>`; };
function renderGallery() {
  const favs = readIds(FAV_KEY), mineTab = galTab.startsWith('@') ? galTab.slice(1) : null;
  const shown = galGroup ? galGroup.map(id => GALLERY.find(g => g.id === id)).filter(Boolean) : GALLERY;
  const sec = mineTab ? null : (shown.find(g => g.id === galTab) || shown[0]);
  const mineBtns = ['fav', 'recent'].concat(galSearch ? ['search'] : []).map(k => `<button type="button" class="gtab mine ${mineTab === k ? 'active' : ''}" data-g="@${k}"><span aria-hidden="true">${k === 'fav' ? '★' : k === 'recent' ? '🕘' : '🔍'}</span> ${esc(MINE[k])}</button>`).join('');
  $('#galTabs').innerHTML = mineBtns + '<span class="gsep" aria-hidden="true"></span>' + shown.map(g => `<button type="button" class="gtab ${sec && g.id === sec.id ? 'active' : ''}" data-g="${g.id}">${esc(g.label)}</button>`).join('') +
    (galGroup ? '<button type="button" class="gtab all" data-g="*">All sections</button>' : '');
  $$('#galTabs .gtab').forEach(b => b.onclick = () => { if (b.dataset.g === '*') { galGroup = null; if (galTab.startsWith('@')) galTab = GALLERY[0].id; } else galTab = b.dataset.g; renderGallery(); });
  let items, head = '', more = '';
  if (mineTab) {
    let ids = mineTab === 'fav' ? favs : mineTab === 'recent' ? readIds(RECENT_KEY) : searchHits(galSearch).items;
    items = ids.map(id => GAL_ITEMS.get(id)?.it).filter(Boolean);
    if (mineTab === 'search') {
      const pr = searchHits(galSearch).projects;
      head = `<div class="row gsearch"><input type="search" id="galQ" value="${esc(galSearch)}" aria-label="Search all designs" placeholder="Search all designs, e.g. cross, tissue, wedding"><button type="button" class="small" id="galQGo">Search</button></div>` +
        `<p class="hint">${items.length ? `Found ${items.length} ready designs.` : 'No ready design has those words. Try a shorter word, like box, cross or heart.'}</p>` +
        (pr.length ? `<h3 class="freehead">Projects to make your own</h3><div class="chips">${pr.map(p => `<button type="button" class="chip" data-proj="${esc(p.value)}">${esc(p.en)}</button>`).join('')}</div><h3 class="freehead">Ready designs</h3>` : '');
    } else if (mineTab === 'fav') head = `<p class="hint">${items.length ? 'Your favourite designs. Tap ☆ on any design to add it here.' : 'No favourites yet. Tap ☆ on any design to keep it here.'}</p>`;
    else head = `<p class="hint">${items.length ? 'The designs you opened last, newest first.' : 'Nothing opened yet. The designs you open will show here.'}</p>` + (items.length ? '<p><button type="button" class="small ghost" id="galClearRecent">Clear the list</button></p>' : '');
  } else {
    items = sec.items; head = `<p class="hint">${esc(sec.about)}</p>`;
    more = sec.links ? `<h3 class="freehead">Their pages (open in a new tab)</h3><div class="freesites">${sec.links.map(([n, u]) => `<a class="freesite" href="${esc(u)}" target="_blank" rel="noopener noreferrer"><b>${esc(n)}</b><span>Creative Fabrica</span><small>Check the price and licence there</small></a>`).join('')}</div>` : '';
  }
  $('#galBody').innerHTML = head + `<div class="tiles gal">${items.map(it => tileHtml(it, favs)).join('')}</div>` + more;
  $$('#galBody .gtile').forEach(b => b.onclick = () => {
    const it = GAL_ITEMS.get(b.dataset.id)?.it; if (!it) return;
    writeIds(RECENT_KEY, [it.id, ...readIds(RECENT_KEY).filter(x => x !== it.id)].slice(0, 24));
    closeGallery(); applyPreset(it.set);
    toast(`${it.title} is open. Change the words, size or pictures on the left.`);
  });
  $$('#galBody [data-fav]').forEach(b => b.onclick = () => {
    const id = b.dataset.fav, l = readIds(FAV_KEY), on = !l.includes(id);
    writeIds(FAV_KEY, on ? [id, ...l] : l.filter(x => x !== id));
    if (mineTab === 'fav') renderGallery(); else { b.classList.toggle('on', on); b.textContent = on ? '★' : '☆'; b.setAttribute('aria-pressed', on); const t = on ? 'Remove from my favourites' : 'Add to my favourites'; b.title = t; b.setAttribute('aria-label', t); }
    toast(on ? 'Added to My favourites.' : 'Removed from My favourites.');
  });
  $$('#galBody [data-proj]').forEach(b => b.onclick = () => { closeGallery(); $('#project').value = b.dataset.proj; if (state.src !== 'project') setSrc('project'); else { refreshVisibility(); changed(); } toast('The project is open on the left.'); });
  const q = $('#galQ'); if (q) { const go = () => { galSearch = q.value.trim(); renderGallery(); $('#galQ')?.focus(); }; $('#galQGo').onclick = go; q.onkeydown = e => { if (e.key === 'Enter') go(); }; }
  const cr = $('#galClearRecent'); if (cr) cr.onclick = () => { writeIds(RECENT_KEY, []); renderGallery(); };
}
function searchDesigns(q) { galSearch = String(q || '').trim(); if (!galSearch) { (innerWidth <= 900 ? $('#mSearch') : $('#qSearch'))?.focus(); return; } galGroup = null; galTab = '@search'; openGallery(); }
$('#galClose').onclick = closeGallery;
galDlg.addEventListener('click', e => { if (e.target === galDlg) closeGallery(); });
$('#openGallery').onclick = () => openGallery();
document.addEventListener('click', e => { if (e.target.closest?.('[data-gallery]')) openGallery(); });
$('#events').innerHTML = GALLERY.map(g => `<button class="chip" data-g="${g.id}">${esc(g.label)}</button>`).join('');
$$('#events .chip').forEach(b => b.onclick = () => openGallery(b.dataset.g));
$$('#quick button[data-group]').forEach(b => b.onclick = () => b.dataset.group === 'all' ? openGallery(null) : openGallery(null, b.dataset.group));
$$('#quick button[data-mine]').forEach(b => b.onclick = () => { galGroup = null; openGallery('@' + b.dataset.mine); });
$('#qSearchGo').onclick = () => searchDesigns($('#qSearch').value);
$('#mSearchGo').onclick = () => searchDesigns($('#mSearch').value);
$('#mSearch').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); searchDesigns(e.target.value); } });
$('#qSearch').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); searchDesigns(e.target.value); } });
// quick start buttons on the empty preview
document.addEventListener('click', e => { const b = e.target.closest?.('[data-start]'); if (!b) return; setSrc(b.dataset.start); const p = $('#panel'); if (p && innerWidth <= 900) p.scrollIntoView({ behavior: 'smooth', block: 'start' }); if (b.dataset.start === 'image') $('#file')?.click(); });

// ---------- AI helpers (need the online server) ----------
async function api(path, body) {
  const headers = { 'content-type': 'application/json' };
  const key = store.getItem('laser-svg-key'); if (key) headers['x-app-key'] = key;
  const r = await fetch(BASE + path, { method: 'POST', headers, body: JSON.stringify(body) });
  let j = {}; try { j = await r.json(); } catch { /* not json */ }
  if (r.status === 401) {
    const k = window.prompt && window.prompt('This app needs its access code for AI:');
    if (k) { store.setItem('laser-svg-key', k); return api(path, body); }
  }
  if (!r.ok) throw new Error(j.error || 'The AI could not answer just now.');
  return j;
}
$('#aiIdeasGo').onclick = async () => {
  const ev = $('#aiEvent').value.trim(); if (!ev) { $('#aiEvent').focus(); return; }
  const btn = $('#aiIdeasGo'); btn.disabled = true; btn.textContent = 'Thinking…'; $('#aiIdeasNote').textContent = '';
  try {
    const j = await api('api/ideas', { event: ev });
    const ideas = (j.ideas || []).map(sanitizeIdea).filter(Boolean);
    if (!ideas.length) throw new Error('No ideas came back. Try other words.');
    state.aiIdeas = ideas;
    $('#aiIdeas').innerHTML = ideas.map((d, i) => `<button class="chip ai" data-i="${i}"><b>${escapeHtml(d.title)}</b><small>${escapeHtml(d.why)}</small></button>`).join('');
    $$('#aiIdeas .chip').forEach(b => b.onclick = () => applyPreset(state.aiIdeas[+b.dataset.i].set));
    $('#aiIdeasNote').textContent = 'Tap an idea to fill in the project. You can change any words after.';
  } catch (e) { $('#aiIdeasNote').textContent = e.message; }
  finally { btn.disabled = !state.ai; btn.textContent = 'Ask AI for ideas'; }
};
// Keep only values the app knows; AI text goes into the text boxes, where it can be edited.
function sanitizeIdea(d) {
  if (!d || typeof d !== 'object') return null;
  const project = ['ornament', 'tree', 'tissue', 'jewelry', 'tags'].includes(d.project) ? d.project : 'ornament';
  const motif = MOTIFS[d.motif] ? d.motif : '';
  const clean = v => String(v || '').replace(/[<>]/g, '').slice(0, 40);
  const set = { project };
  if (project === 'ornament') { set.ornShape = T.ORNAMENT_SHAPES[d.shape] ? d.shape : 'circle'; set.ornMotif = motif; set.ornMotifHow = 'engrave'; }
  if (project === 'tags') { set.tagShape = T.TAG_SHAPES[d.shape] ? d.shape : 'rounded'; set.tagMotif = motif; set.tagLine2 = clean(d.text); }
  if (project === 'tissue') set.tisMotif = motif;
  if (project === 'jewelry') set.jewMotif = motif;
  if (project !== 'tags') { set.projText1 = clean(d.text); set.projFont1 = 'lobster'; set.projText2 = clean(d.text2); set.projFont2 = 'alfa'; }
  return { title: clean(d.title) || 'Idea', why: String(d.why || '').replace(/[<>]/g, '').slice(0, 120), set };
}
$('#redrawGo').onclick = async () => {
  if (!state.img) { $('#redrawNote').textContent = 'Choose a picture first.'; return; }
  const btn = $('#redrawGo'); btn.disabled = true; btn.textContent = 'Redrawing…';
  try {
    const c = document.createElement('canvas'); const k = Math.min(1, 768 / Math.max(state.img.naturalWidth, state.img.naturalHeight));
    c.width = Math.round(state.img.naturalWidth * k); c.height = Math.round(state.img.naturalHeight * k);
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(state.img, 0, 0, c.width, c.height);
    const j = await api('api/redraw', { image: c.toDataURL('image/jpeg', 0.85), style: $('#redrawStyle').value });
    const img = await loadImage(j.image);
    state.img = img; state.imgId++; state.imgName += '-redrawn';
    $('#thumb').src = j.image; $('#dropText').textContent = 'AI redraw' + (j.description ? ': ' + j.description.slice(0, 80) : '');
    $('#redrawNote').textContent = 'Done. If you prefer the original, choose the file again.';
    changed();
  } catch (e) { $('#redrawNote').textContent = e.message; }
  finally { btn.disabled = !state.ai; btn.textContent = 'Redraw with AI'; }
};

// ---------- how to cut and put it together ----------
function assemblySteps(kind, o) {
  const T1 = `Cut the sheet in ${fmt1(o.t)} mm plywood or MDF. Run the engraving (black) first, then the cut (red). Try a small test on a scrap first to check power and speed.`;
  const sand = 'Press the pieces out gently. Sand the edges lightly with fine sandpaper (about 240) and wipe the smoke marks off with a slightly damp cloth.';
  const glue = 'Use a thin line of wood glue on the joints. Hold the pieces with tape or rubber bands, check the corners are square, wipe off extra glue, and leave it to dry for about an hour.';
  const finish = 'If you like, paint or stain it, then give it a thin coat of clear varnish.';
  const S = {
    ornament: [T1, sand, finish, o.hole ? 'Thread a ribbon or string through the hole and tie a loop to hang it.' : 'Stand it on a shelf, or glue a small loop on the back to hang it.'],
    tree: [T1, sand,
      'Stand piece B upright, with its slot opening at the top.',
      'Hold piece A at right angles to B, with its slot opening at the bottom, and lower it onto B so the two slots slide into each other.',
      'Push down until both bottoms are level. The tree now stands on its own.',
      `If it is loose, make the slot 0.1 mm narrower (now ${fmt1(o.slot)} mm); if it is too tight, make it 0.1 mm wider or sand inside the slot.`,
      finish],
    tissue: [T1, sand,
      'Lay out the five pieces: the top with the opening, the front with the design, the back and the two sides. Mark the inside of each with a pencil.',
      'Fit them together without glue first to check every finger joint closes.',
      'Join the front and the back to the two sides at the finger joints, then press the top on.', glue,
      'The bottom stays open: slip the cover over a tissue box from above, with the tissues coming out of the opening.'],
    jewelry: [T1, sand,
      `Lay out the pieces: the bottom, the front, the back, the two sides, the lid and the lid lip${o.dividers ? `, and ${o.dividers > 1 ? 'the dividers' : 'the divider'}` : ''}.`,
      'Fit the walls around the bottom without glue first to check every finger joint closes.',
      'Glue the front, the back and the two sides around the bottom.', glue,
      'Glue the lid lip in the middle of the plain underside of the lid. When the glue is dry, the lip sits just inside the walls and keeps the lid in place.',
      ...(o.dividers ? [`Slide ${o.dividers > 1 ? 'the dividers' : 'the divider'} in across the box. Glue ${o.dividers > 1 ? 'them' : 'it'} if you want ${o.dividers > 1 ? 'them' : 'it'} fixed.`] : []),
      'If you like, line the bottom with felt.'],
    mandala: [T1, sand, finish, o.hole ? 'Thread a ribbon through the hole to hang it.' : 'Use it as a coaster or a wall piece. Stick small felt dots under it so it does not scratch the table.'],
    birth: [T1, sand, finish, o.hole ? 'Thread a ribbon through the hole and hang it in a child\'s room or on a door.' : 'Stand it on a shelf, or glue a small loop on the back to hang it.'],
    frame: [T1, sand,
      'Lay out the pieces: the front with the window, the spacer, the back' + (o.stand !== 'hang' ? ' and the stand.' : '.'),
      ...(o.slide ? ['Glue the spacer onto the back of the front, edges lined up, with its open side at the top. Then glue the back on. Keep glue away from the opening so the photo can slide in.']
        : ['Lay the photo face down on the back of the front. Trim it along the spacer\'s window so it fits inside, then glue the spacer around it and the back on top.']),
      ...(o.stand !== 'hang' ? ['Push the two tabs of the stand into the two slots on the back. The frame now leans back a little and stands on its own. Add a drop of glue if it is loose.'] : []),
      ...(o.stand !== 'fin' ? ['Hang it on a small nail through the keyhole on the back.'] : []),
      ...(o.slide ? ['Slide the photo in from the top.'] : []),
      finish],
    lamp: ['Peel the protective film off the side you engrave, or engrave through it if it is paper film. Engrave first, then cut.',
      'Clear acrylic: the X20 Pro\'s blue beam passes through it, so cover it with masking tape or dark paint first (test on a scrap), or have it cut at a CO2 laser shop. Dark or coloured acrylic works without that.',
      'Peel off the rest of the film. Wipe off any dust with a soft cloth and a little soapy water. Do not use alcohol or window cleaner, which can crack acrylic.',
      'Push the tab into the slot on the top of the LED base, with the engraved side facing the back if you mirrored the design.',
      'Switch on the light. The lines glow and the picture looks 3D. Try it in a dark room.'],
    keychain: [T1, sand, 'Open a split key ring with a thumbnail and turn it through the hole until it closes.', finish],
    starsign: [T1, sand, finish, o.hole ? 'Thread a thin ribbon through the hole and hang it in a child\'s room or by a window.' : 'Stand it on a shelf, or glue a small loop on the back to hang it.'],
    tags: [T1, sand, o.hole ? 'Thread a ribbon through each hole and tie the tag to its gift, or lay it on the table as a place card.' : 'Lay each tag on the table as a place card, or glue it to the gift.'],
  };
  if (o.list?.length) return [T1, sand, ...o.list, ...(kind === 'flexbox' ? [] : [finish])];
  return S[kind] || [];
}
function genericSteps(res) {
  const t = fmt1(num('matT') || 3);
  const hasCut = res.sheets.some(s => s.preview.cut), hasEng = res.sheets.some(s => s.preview.eng || s.preview.imageSvg);
  const st = [];
  const dith = $('#dither').value;
  if (state.mode === 'photo' && VECTOR_STYLES.includes(dith)) {
    st.push('Engrave it on light, even wood such as birch plywood or maple. Try the power on a scrap first.');
    st.push(dith === 'hatch' ? 'In LightBurn set the blue layer to Line with low power, so each line burns thin and clean. Then cut the red.' : 'In LightBurn set the black layer to Fill. Then cut the red.');
  } else if (state.mode === 'photo') st.push('Engrave the photo on light, even wood such as birch plywood or maple. Try the power on a scrap first: the picture should go from pale to dark brown, not black.');
  else if (hasEng && hasCut) st.push('Run the engraving (black) first, then the cut (red), so the piece does not move while it is engraved.');
  else if (hasCut) st.push(`Cut it in ${t} mm plywood or MDF. Try a small test on a scrap first to check power and speed.`);
  else st.push('Engrave it on a board of your choice. Try the power on a scrap first.');
  if (res.sheets.length > 1) st.push(`Cut each layer as its own sheet, all in ${t} mm wood. Glue them on top of each other with the edges lined up: the highest layer number goes at the bottom and Layer 1 on top.`);
  if (hasCut) st.push('Press the piece out gently, sand the edges lightly and wipe the smoke marks off with a slightly damp cloth.');
  if (state.mode === 'photo' && $('#puzzleOn').checked) st.push('Leave the sheet on the bed until all the cuts are done. Lift the pieces out, sand the backs lightly and keep the puzzle in a bag or box. 4 mm wood gives stronger pieces than 3 mm.');
  else if ($('#holeOn')?.checked && state.src !== 'project') st.push('Thread a ribbon or string through the hole to hang it.');
  st.push('If you like, paint or stain it, then give it a thin coat of clear varnish.');
  return st;
}
function showSteps(res) {
  const steps = res.kind === 'project' ? (res.steps || []) : genericSteps(res);
  state.steps = steps;
  $('#steps').innerHTML = steps.map(x => `<li>${escapeHtml(x)}</li>`).join('');
  $('#stepsBox').hidden = !steps.length;
}
function designTitle() {
  if (state.src === 'project') {
    const label = (english($('#project').selectedOptions[0]) || 'Project').split(' / ')[0];
    const k = $('#project').value, words = k === 'tags' ? val('tagNames').split('\n')[0].trim() : k === 'birth' ? val('birthName').trim() : val('projText1').trim();
    return words ? `${label}: ${words}` : label;
  }
  return baseName().replace(/_[a-z]+$/, '').replace(/-/g, ' ');
}
$('#stepsDl').onclick = () => {
  if (!state.steps?.length) return;
  const title = designTitle();
  const parts = state.result?.kind === 'project' ? state.result.pieces.map(p => p.label || p.name) : [];
  const txt = [`${title}: how to cut and put it together`, '',
    ...(parts.length > 1 ? [`Parts: ${parts.join(', ')}.`, ''] : []),
    ...state.steps.map((x, i) => `${i + 1}. ${x}`), '',
    `Laser SVG Maker. ${COPYRIGHT}.`].join('\r\n');
  saveFile(baseName() + '_instructions.txt', txt, 'text/plain');
};

// ---------- finished-look picture ----------
$('#savePic').onclick = async () => {
  if (!state.look) return;
  try { const png = await pictureToPNG(state.look); await saveFile(baseName() + '_finished.png', png, 'image/png'); }
  catch { await saveFile(baseName() + '_finished.svg', state.look.svg); }
};

// ---------- copy the design ----------
function currentSvg() {
  const res = state.result; if (!res) return '';
  if (res.sheets.length === 1) return finalSvg(res.sheets[0].svg);
  if (state.sheet >= 0) return res.sheets[state.sheet].svg;
  return res.combined || res.sheets[0].svg;
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* blocked */ }
  try {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.append(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok;
  } catch { return false; }
}
$('#copySvg').onclick = async () => {
  const svg = currentSvg(); if (!svg) return;
  toast(await copyText(svg) ? 'SVG copied. Paste it into LightBurn, Inkscape or a text file.' : 'Copying is blocked here. Use Download SVG instead.');
};

// "My designs": settings plus the picture, kept until the app is closed, to open and change.
const MY_KEY = 'laser-svg-maker-designs';
const myDesigns = () => { try { return JSON.parse(store.getItem(MY_KEY) || '[]'); } catch { return []; } };
function shrink(img, max = 900, type = 'image/jpeg') {
  if (!img) return null;
  const k = Math.min(1, max / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round((img.naturalWidth || img.width) * k)); c.height = Math.max(1, Math.round((img.naturalHeight || img.height) * k));
  try { const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height); return c.toDataURL(type, 0.82); }
  catch { return null; }
}
async function thumbOf() {
  try {
    const look = finishedLook(state.result, { photoUrl: state.result.photoUrl });
    const img = await Promise.race([loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(look.svg)), new Promise((_, rej) => setTimeout(rej, 3000))]);
    return shrink(img, 96);
  } catch { return null; }
}
function renderMine() {
  const list = myDesigns();
  $('#myBox').hidden = !list.length; $('#myCount').textContent = list.length ? `(${list.length})` : '';
  $('#myList').innerHTML = list.map((d, i) => `<li>${d.thumb ? `<img src="${d.thumb}" alt="">` : ''}<span><b>${escapeHtml(d.name)}</b><small>${escapeHtml(d.when)}</small></span><button class="small" data-open="${i}">Open</button><button class="small ghost" data-del="${i}" aria-label="Delete">Delete</button></li>`).join('');
  $$('#myList [data-open]').forEach(b => b.onclick = () => openDesign(myDesigns()[+b.dataset.open]));
  $$('#myList [data-del]').forEach(b => b.onclick = () => { const l = myDesigns(); l.splice(+b.dataset.del, 1); store.setItem(MY_KEY, JSON.stringify(l)); renderMine(); });
}
$('#saveCopy').onclick = async () => {
  if (!state.result) return;
  const vals = {};
  $$('#panel input, #panel select, #panel textarea').forEach(el => { if (el.id && el.type !== 'file') vals[el.id] = el.type === 'checkbox' ? el.checked : el.value; });
  const d = {
    name: designTitle().slice(0, 40), when: new Date().toLocaleString(),
    snap: { vals, src: state.src, mode: state.mode, lines: getLines() },
    img: state.src === 'image' ? shrink(state.img) : state.src === 'idea' ? shrink(state.ideaImg) : null,
    imgName: state.imgName, thumb: await thumbOf(),
  };
  const list = myDesigns(); list.unshift(d);
  while (list.length > 12) list.pop();
  for (;;) {
    try { store.setItem(MY_KEY, JSON.stringify(list)); break; }
    catch { if (list.length <= 1) { toast('There is no room left in this browser to keep designs.'); return; } list.pop(); }
  }
  renderMine(); $('#myBox').open = true;
  toast(`Saved a copy under My designs: ${d.name}.`);
};
async function openDesign(d) {
  if (!d) return;
  for (const [id, v] of Object.entries(d.snap.vals || {})) { const el = document.getElementById(id); if (el && el.type !== 'file') { if (el.type === 'checkbox') el.checked = v; else el.value = v; } }
  if (d.snap.lines?.length) setLines(d.snap.lines);
  if (d.img) {
    const img = await loadImage(d.img);
    if (d.snap.src === 'idea') { state.ideaImg = img; state.ideaId++; $('#ideaImg').src = d.img; $('#ideaImg').hidden = false; }
    else { state.img = img; state.imgId++; state.imgName = d.imgName || 'picture'; $('#thumb').src = d.img; $('#thumb').hidden = false; $('#dropText').textContent = state.imgName; }
  }
  state.mode = d.snap.mode || state.mode;
  $$('.mode').forEach(b => b.classList.toggle('active', b.dataset.mode === state.mode));
  setSrc(d.snap.src || 'text');
  toast(`Opened ${d.name}. Change anything; your saved copy stays as it was.`);
}
renderMine();

// ---------- pictures from Pinterest ----------
async function loadDataUrl(dataUrl, name) {
  const img = await loadImage(dataUrl);
  state.img = img; state.imgId++; state.imgName = name;
  $('#thumb').src = dataUrl; $('#thumb').hidden = false; $('#dropText').textContent = name;
  if (state.src !== 'image') setSrc('image'); else changed();
}
$('#pasteGo').onclick = async () => {
  try {
    const items = await navigator.clipboard.read();
    for (const it of items) {
      const type = it.types.find(t => t.startsWith('image/'));
      if (type) { const b = await it.getType(type); await loadFile(new File([b], 'Pasted picture', { type })); $('#copySteps').hidden = false; $('#pinNote').textContent = 'Got it. Pick a look below to change how it is made.'; return; }
    }
    $('#pinNote').textContent = 'No picture found on the clipboard. Take a screenshot first, then press Paste screenshot again.';
  } catch { $('#pinNote').textContent = 'The browser did not allow reading the clipboard here. Click the picture box above and press Ctrl+V (or Cmd+V on a Mac).'; }
};
// Any public page or picture link: the server opens the page (no sign-in) and lists its pictures to pick.
function copyNote(t) { $('#pinNote').textContent = t; }
function copyReady() { $('#copySteps').hidden = false; }
async function pickLinked(u, btn) {
  if (btn) btn.classList.add('busy');
  try {
    const j = await api('api/fetch-image', { url: u });
    if (j.svg) {
      const name = /\.svg$/i.test(j.name || '') ? j.name : 'design.svg';
      await loadFile(new File([j.svg], name, { type: 'image/svg+xml' }));
      if (state.src !== 'image') setSrc('image');
      copyNote('Opened the SVG file itself, so its shapes come in exactly.');
    } else {
      await loadDataUrl(j.image, 'Picture from the link');
      copyNote('Got it. The preview shows it traced. Pick a look below to change how it is made.');
    }
    copyReady();
  } catch (e) { copyNote(e.message); }
  finally { if (btn) btn.classList.toggle('busy', false); }
}
async function fromLink(url) {
  url = (url || '').trim();
  if (url && !/^https?:\/\//i.test(url) && /\.[a-z]{2,}/i.test(url)) url = 'https://' + url;
  if (!/^https?:\/\/[^\s]+\.[^\s]+/i.test(url)) { copyNote('Paste a full link, for example https://example.com/page, or take a screenshot and paste it.'); return; }
  if (!state.ai) { copyNote('Links work on the online app (laser.doctorsaleem.com). Here, take a screenshot and press Paste screenshot.'); return; }
  const btn = $('#pinGo'), box = $('#linkPics'); btn.disabled = true; btn.textContent = 'Looking…'; copyNote('');
  box.hidden = true; box.innerHTML = '';
  try {
    const j = await api('api/page-images', { url });
    const imgs = (j.images || []).filter(x => /^https?:\/\//i.test(x.url));
    if (imgs.length === 1) { await pickLinked(imgs[0].url); return; }
    box.innerHTML = imgs.map((x, i) => `<button type="button" class="lp" data-i="${i}" title="Use this picture">${/\.svg(\?|$)/i.test(x.url) ? '<span class="svgtag">SVG</span>' : ''}<img loading="lazy" referrerpolicy="no-referrer" alt="" src="${escapeHtml(x.url)}"></button>`).join('');
    box.hidden = false;
    $$('#linkPics img').forEach(im => im.onerror = () => { im.closest('.lp').hidden = true; });
    $$('#linkPics .lp').forEach(b => b.onclick = () => { $$('#linkPics .lp').forEach(o => o.classList.toggle('on', o === b)); pickLinked(imgs[+b.dataset.i].url, b); });
    copyNote("Tap the picture you want to copy.");
  } catch (e) { copyNote(e.message); }
  finally { btn.disabled = false; btn.textContent = 'Find pictures'; }
}
$('#pinGo').onclick = () => fromLink($('#pinUrl').value);
$('#pinUrl').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); fromLink($('#pinUrl').value); } });
$('#copyFile').onclick = () => fileInput.click();
$$('[data-copylook]').forEach(b => b.onclick = () => { const l = $(`#looks [data-look="${b.dataset.copylook}"]`); if (l) l.click(); $$('[data-copylook]').forEach(o => o.classList.toggle('on', o === b)); });
$$('[data-copyredraw]').forEach(b => b.onclick = () => { const r = $('#redrawGo'); if (r.disabled) { copyNote('Choose or paste a picture first.'); return; } r.click(); });
$$('#quick [data-copy]').forEach(b => b.onclick = () => { setSrc('image'); const box = $('#copyBox'); box.open = true; box.scrollIntoView({ behavior: 'smooth', block: 'start' }); setTimeout(() => $('#pinUrl').focus(), 400); });
// a picture dragged straight from a web page arrives as a link, not a file
drop.addEventListener('drop', e => {
  if (e.dataTransfer.files[0]) return;
  const html = e.dataTransfer.getData('text/html') || '';
  const src = /<img[^>]+src="(https:[^"]+)"/i.exec(html)?.[1];
  const url = src || (e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain') || '').split('\n')[0];
  if (url) { $('#copyBox').open = true; $('#pinUrl').value = url; fromLink(url); }
});

// ---------- looks: one tap sets the way of making and its settings ----------
const LOOKS = [
  { label: 'Clean engraving', mode: 'engrave', set: { traceStyle: 'fill' } },
  { label: 'Silhouette cut-out', mode: 'cutout', set: { traceStyle: 'fill', silhouette: true } },
  { label: 'Line drawing', mode: 'engrave', set: { traceStyle: 'adaptive' } },
  { label: 'Outline (score)', mode: 'score', set: { traceStyle: 'edges' } },
  { label: 'Stencil', mode: 'stencil', set: { traceStyle: 'fill' } },
  { label: 'Layered 3D', mode: 'layered', set: { traceStyle: 'fill', relPins: false } },
  { label: 'Photo relief (5 layers)', mode: 'layered', set: { traceStyle: 'fill', layers: 5, frameMM: 10, border: 'rect', relPins: true, blurMM: 0.8 } },
  { label: 'Dotted photo', mode: 'photo', set: { dither: 'fs', puzzleOn: false } },
  { label: 'Halftone', mode: 'photo', set: { dither: 'halftone', cellMM: 1.4, puzzleOn: false } },
  { label: 'Stipple', mode: 'photo', set: { dither: 'stipple', cellMM: 1.2, puzzleOn: false } },
  { label: 'Engraving lines', mode: 'photo', set: { dither: 'lines', cellMM: 1, puzzleOn: false } },
  { label: 'Wavy lines', mode: 'photo', set: { dither: 'waves', cellMM: 1.2, puzzleOn: false } },
  { label: 'Cross-hatch', mode: 'photo', set: { dither: 'hatch', cellMM: 1.1, puzzleOn: false } },
  { label: 'Jigsaw puzzle', mode: 'photo', set: { dither: 'fs', puzzleOn: true, border: 'rect', width: 200 } },
];
$('#looks').innerHTML = LOOKS.map((l, i) => `<button type="button" class="chip" data-look="${i}">${l.label}</button>`).join('');
$$('#looks [data-look]').forEach(b => b.onclick = () => {
  const l = LOOKS[+b.dataset.look];
  for (const [id, v] of Object.entries(l.set)) { const el = document.getElementById(id); if (!el) continue; if (el.type === 'checkbox') el.checked = v; else el.value = v; }
  if (!('silhouette' in l.set)) $('#silhouette').checked = false;
  $$('#looks .chip').forEach(c => c.classList.toggle('on', c === b));
  setMode(l.mode);
});

// ---------- shape library: pick by picture, and My SVG files ----------
let libTarget = 'motif', libTab = 'faith';
const dlg = $('#shapeDlg');
function openLib(target, tab) {
  libTarget = target || 'motif';
  libTab = tab || MOTIFS[document.getElementById(libTarget)?.value]?.group || libTab;
  renderLib();
  if (dlg.showModal) { if (!dlg.hasAttribute('open')) dlg.showModal(); } else dlg.setAttribute('open', '');
}
function closeLib() { if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); }
$('#dlgClose').onclick = closeLib;
dlg.addEventListener('click', e => { if (e.target === dlg) closeLib(); });
$$('[data-lib]').forEach(b => b.onclick = () => openLib('motif', b.dataset.lib || undefined));
function useShape(k) {
  const sel = document.getElementById(libTarget); if (!sel) return;
  sel.value = k; closeLib(); changed();
  toast(`${MOTIFS[k]?.label || 'Shape'} is on your design. Change its size and place under the shape list.`);
}
function renderLib() {
  $('#dlgFor').textContent = libTarget === 'motif' ? 'for your name design' : 'for your project';
  $('#dlgTabs').innerHTML = Object.entries(GROUPS).map(([g, l]) => `<button type="button" class="gtab ${g === libTab ? 'active' : ''}" data-g="${g}">${l}${g === 'mine' ? ` (${mySvgs().length})` : ''}</button>`).join('');
  $$('#dlgTabs .gtab').forEach(b => b.onclick = () => { libTab = b.dataset.g; renderLib(); });
  const cur = document.getElementById(libTarget)?.value;
  const items = Object.entries(MOTIFS).filter(([, m]) => m.group === libTab);
  if (libTab !== 'mine') {
    $('#dlgBody').innerHTML = `<div class="tiles">${items.map(([k, m]) => `<button type="button" class="tile ${k === cur ? 'on' : ''}" data-k="${esc(k)}">${shapeThumb(m.d)}<span>${esc(m.label)}</span></button>`).join('')}</div>`;
  } else {
    const list = mySvgs();
    $('#dlgBody').innerHTML = `<div class="row"><button type="button" class="primary small" id="addSvgs">Add SVG files</button></div>
      <p class="hint">Pick .svg files or drop them here. Each one becomes a shape you can put on names, ornaments, tags and boxes. They are kept only until you close the app or the page, so download a copy of any file you want to keep.</p>
      ${list.length ? `<ul class="mysvgs">${list.map(s => `<li class="${'my:' + s.id === cur ? 'on' : ''}">
        <button type="button" class="tile mini" data-k="my:${esc(s.id)}" title="Use this shape">${shapeThumb(s.d)}</button>
        <span><b>${esc(s.name)}</b><small>${esc(s.when || '')}${s.note ? ' · ' + esc(s.note) : ''}</small>
          ${s.hasLines ? `<label class="inline">Lines as <select data-lines="${esc(s.id)}" ${s.raw ? '' : 'disabled title="The original file was too big to keep, so this can\'t change."'}><option value="shapes" ${s.lines !== 'thin' ? 'selected' : ''}>filled shapes</option><option value="thin" ${s.lines === 'thin' ? 'selected' : ''}>thin lines</option></select></label>` : ''}</span>
        <span class="acts"><button type="button" class="small" data-k="my:${esc(s.id)}">Use</button><button type="button" class="small ghost" data-alone="my:${esc(s.id)}">On its own</button><button type="button" class="small ghost" data-edit="${esc(s.id)}">Move or remove shapes</button><button type="button" class="small ghost" data-dl="${esc(s.id)}">Download</button><button type="button" class="small ghost" data-rm="${esc(s.id)}">Delete</button></span></li>`).join('')}</ul>`
        : '<p class="empty-mine">No files yet.</p>'}`;
    $('#addSvgs').onclick = () => $('#svgFiles').click();
    $$('#dlgBody [data-lines]').forEach(sel => sel.onchange = () => {
      const list = mySvgs(), it = list.find(x => x.id === sel.dataset.lines); if (!it?.raw) return;
      try { it.d = importSVG(it.raw, { lines: sel.value }).d; it.lines = sel.value; } catch (e) { toast(e.message); return; }
      if (!saveSvgs(list)) { toast('There is no room left in this browser to change it.'); return; }
      registerMine(); renderLib(); changed();
    });
    $$('#dlgBody [data-alone]').forEach(b => b.onclick = () => {
      const k = b.dataset.alone; libTarget = 'motif'; setLines([]); $('#motif').value = k; $('#motifSize').value = 100;
      closeLib(); setSrc('text'); if (state.mode === 'photo') setMode('engrave');
      toast(`${MOTIFS[k]?.label || 'Your file'} is now the whole design. Add a line of text any time.`);
    });
    $$('#dlgBody [data-edit]').forEach(b => b.onclick = () => { closeLib(); openEditor(b.dataset.edit); });
    $$('#dlgBody [data-dl]').forEach(b => b.onclick = () => {
      const it = mySvgs().find(x => x.id === b.dataset.dl); if (!it) return;
      saveFile(it.name + '.svg', it.raw || `<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="100mm" viewBox="0 0 100 100">${it.d.map(d => `<path d="${d}" fill="#000"/>`).join('')}</svg>`);
    });
    $$('#dlgBody [data-rm]').forEach(b => b.onclick = () => {
      const list = mySvgs(), i = list.findIndex(x => x.id === b.dataset.rm); if (i < 0) return;
      const [gone] = list.splice(i, 1); saveSvgs(list);
      const used = motifSelects().some(el => el.value === 'my:' + gone.id);
      registerMine(); fillMotifSelects(); renderLib(); if (used) changed();
      toast(`Deleted ${gone.name} from this browser.`);
    });
  }
  $$('#dlgBody [data-k]').forEach(b => b.onclick = () => useShape(b.dataset.k));
}
$('#svgFiles').onchange = () => { addSvgFiles([...$('#svgFiles').files]); $('#svgFiles').value = ''; };
// ---------- free designs library (InfySVG opens in a new tab; their files are not copied into this app) ----------
const freeDlg = $('#freeDlg');
const freeOpen = path => window.open('https://infysvg.com' + path, '_blank', 'noopener');
function closeFree() { if (freeDlg.close) freeDlg.close(); else freeDlg.removeAttribute('open'); }
$$('#quick [data-free]').forEach(b => b.onclick = () => { loadFree(); if (freeDlg.showModal) { if (!freeDlg.hasAttribute('open')) freeDlg.showModal(); } else freeDlg.setAttribute('open', ''); });
$('#freeClose').onclick = closeFree;
freeDlg.addEventListener('click', e => { if (e.target === freeDlg) closeFree(); });
const FREE_FIND = { openclipart: ['https://openclipart.org/search/?query=', 'https://openclipart.org/'], svgrepo: ['https://www.svgrepo.com/vectors/', 'https://www.svgrepo.com/', '/'], thingiverse: ['https://www.thingiverse.com/search?type=things&q=', 'https://www.thingiverse.com/'], printables: ['https://www.printables.com/search/models?q=', 'https://www.printables.com/'], instructables: ['https://www.instructables.com/search/?q=', 'https://www.instructables.com/'] };
$('#freeSearch').onsubmit = e => {
  e.preventDefault(); const q = $('#freeQ').value.trim(), w = FREE_FIND[$('#freeWhere').value];
  if (!w) return freeOpen(q ? '/search?q=' + encodeURIComponent(q) : '/tags');
  const term = /thingiverse|printables|instructables/.test(w[0]) ? q + ' laser' : q;
  window.open(q ? w[0] + encodeURIComponent(term) + (w[2] || '') : w[1], '_blank', 'noopener');
};
$$('#freeDlg [data-freecat]').forEach(b => b.onclick = () => freeOpen('/free-svg/' + b.dataset.freecat));
$('#freeAdd').onclick = () => $('#svgFiles').click();
$('#freeMine').onclick = () => { closeFree(); openLib('motif', 'mine'); };
$('#freeMerge').onclick = () => { closeFree(); setSrc('project'); $('#mergeBox').open = true; $('#mergeBox').scrollIntoView({ behavior: 'smooth', block: 'center' }); toast('Pick a project, then press "Choose a picture" and pick the SVG or DXF you downloaded, or choose it from My SVG files.'); };
// ---------- free files inside this app (game-icons.net CC BY 3.0, Font Awesome CC BY 4.0, Fluent Emoji MIT, Health Icons CC0; credit in free/CREDITS.txt) ----------
GROUPS.freeused = 'Free files you used';
const FX_KEY = 'freeUsed', FX_PAGE = 60;
let fxPack = null, fxLoading = null, fxShown = FX_PAGE;
const fxUsed = () => { try { return JSON.parse(store.getItem(FX_KEY) || '[]'); } catch { return []; } };
function registerFree() { for (const u of fxUsed()) if (u?.id && u.d) MOTIFS['free:' + u.id] = { label: u.label, group: 'freeused', d: u.d }; }
registerFree(); fillMotifSelects();
function loadFree() {
  fxLoading ??= fetch('free/pack.json').then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(p => {
    fxPack = p; const sel = $('#fxCat');
    sel.innerHTML = '<option value="">All groups</option>' + p.cats.map(c => `<option value="${esc(c.id)}">${esc(c.en)}</option>`).join('');
    renderFree();
  }).catch(e => { fxLoading = null; $('#fxCount').textContent = 'Could not load the free files. Check the internet and open this window again.'; });
  return fxLoading;
}
const fxNorm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[ً-ٰٟ̀-ͯ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
function fxFind() {
  if (!fxPack) return [];
  const q = fxNorm($('#fxQ').value.trim()), cat = $('#fxCat').value, words = q.split(/\s+/).filter(Boolean);
  return fxPack.items.filter(it => (!cat || it[1] === cat) && (!words.length || words.every(w => fxNorm(it[2] + ' ' + it[3] + ' ' + it[4] + ' ' + it[0]).includes(w))));
}
const fxSvg = (it, extra = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${it[6]} ${it[7]}"${extra}>${it[8]}</svg>`;
function renderFree() {
  if (!fxPack) return;
  const list = fxFind(), show = list.slice(0, fxShown);
  $('#fxCount').textContent = list.length ? `${list.length} free files` : 'No free file matches. Try another word, or search the other free sites below.';
  $('#fxGrid').innerHTML = show.map(it => `<div class="fxcard"><div class="fxthumb">${fxSvg(it, ' aria-hidden="true"')}</div><span>${esc(it[2])}</span><div class="fxbtns"><button type="button" class="small primary" data-fxuse="${esc(it[0])}">Use</button><button type="button" class="small" data-fxdl="${esc(it[0])}" title="Download SVG" aria-label="Download SVG">⬇ SVG</button></div></div>`).join('');
  $('#fxMore').hidden = list.length <= fxShown;
}
const fxItem = id => fxPack?.items.find(it => it[0] === id);
function fxUse(id) {
  const it = fxItem(id); if (!it) return;
  let d; try { d = importSVG(fxSvg(it)).d; } catch (e) { toast(e.message); return; }
  const list = fxUsed().filter(u => u.id !== id); list.unshift({ id, label: it[2], d });
  for (let n = list.length; n > 0; n--) { try { store.setItem(FX_KEY, JSON.stringify(list.slice(0, Math.min(n, 40)))); break; } catch {} }
  MOTIFS['free:' + id] = { label: it[2], group: 'freeused', d }; libVer++; fillMotifSelects();
  libTarget = 'motif'; setLines([]); $('#motif').value = 'free:' + id; $('#motifSize').value = 100;
  closeFree(); setSrc('text'); if (state.mode === 'photo') setMode('engrave'); changed();
  toast(`${tr(it[2])}: ${tr('This free file is now the whole design. Add a line of text any time. You find it again under "Free files you used".')}`);
}
function fxDownload(id) {
  const it = fxItem(id); if (!it) return;
  const set = fxPack.sets[it[5]] || {}, w = 100, h = Math.round(100 * it[7] / it[6] * 10) / 10;
  saveFile(it[2].replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '.svg',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${it[6]} ${it[7]}"><!-- ${esc(it[2])}: ${esc(set.name || '')} by ${esc(set.by || '')}, ${esc(set.lic || '')} ${esc(set.licUrl || '')} --><title>${esc(it[2])}</title>${it[8]}</svg>`);
}
$('#fxQ').oninput = () => { fxShown = FX_PAGE; renderFree(); };
$('#fxCat').onchange = () => { fxShown = FX_PAGE; renderFree(); };
$('#fxMore').onclick = () => { fxShown += FX_PAGE; renderFree(); };
$('#fxGrid').onclick = e => { const u = e.target.closest('[data-fxuse]'), d = e.target.closest('[data-fxdl]'); if (u) fxUse(u.dataset.fxuse); else if (d) fxDownload(d.dataset.fxdl); };
// ---------- font previews: every font with your own words; a font file loads only when its card is seen ----------
const fontDlg = $('#fontDlg');
const FP_SAMPLE = { Syrc: 'ܐܠܩܘܫ', Arab: 'القوش جەژنی پیرۆز', Latn: 'Alqosh Saleem' };
const FP_SCRIPT = { syr: 'Syrc', ar: 'Arab', ku: 'Arab' };
let fpTarget = null, lastFontSel = null, fpSeen = new Set(), fpObs = null;
document.addEventListener('change', e => { if (e.target.matches?.('select.lfont, select.font-list')) lastFontSel = e.target; });
document.addEventListener('focusin', e => { if (e.target.matches?.('select.lfont, select.font-list')) lastFontSel = e.target; });
function fpLoad(k) {
  if (fpSeen.has(k) || !window.FontFace || !document.fonts) return; fpSeen.add(k);
  const f = FONTS[k], ff = new FontFace('fp-' + k, `url(fonts/${f.file})`, f.vars?.wght ? { weight: '100 1000' } : {});
  ff.load().then(x => document.fonts.add(x)).catch(() => {});
}
function fpText(k) {
  const t = $('#fpText').value.trim(), sc = FONTS[k].script;
  if (!t) return FP_SAMPLE[sc];
  return (FP_SCRIPT[detectLang(t)] || 'Latn') === sc ? t : FP_SAMPLE[sc];
}
function renderFonts() {
  const lang = $('#fpLang').value, q = $('#fpQ').value.trim().toLowerCase();
  const keys = (lang ? fontsFor(lang) : Object.keys(FONTS)).filter(k => !q || FONTS[k].label.toLowerCase().includes(q) || tr(FONTS[k].label).toLowerCase().includes(q) || k.includes(q));
  $('#fpCount').textContent = keys.length ? `${keys.length} fonts` : 'No font matches. Try another word or language.';
  const cur = fpTarget?.value;
  $('#fpGrid').innerHTML = keys.map(k => `<button type="button" class="fpcard${k === cur ? ' on' : ''}" data-fp="${k}"><span class="fps" dir="auto" translate="no" style="font-family:'fp-${k}',sans-serif;${FONTS[k].vars?.wght ? `font-weight:${FONTS[k].vars.wght}` : ''}">${esc(fpText(k))}</span><small>${esc(FONTS[k].label)}</small></button>`).join('');
  fpObs?.disconnect();
  if ('IntersectionObserver' in window) {
    fpObs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { fpLoad(e.target.dataset.fp); fpObs.unobserve(e.target); } }), { root: $('#fpGrid'), rootMargin: '120px' });
    $$('#fpGrid [data-fp]').forEach(b => fpObs.observe(b));
  } else keys.slice(0, 12).forEach(fpLoad);
}
function openFontPicker(sel, text = '') {
  fpTarget = sel || null;
  $('#fpText').value = text || (sel?.closest('.line') ? $('.ltext', sel.closest('.line')).value : '') || '';
  const l = $('#fpText').value.trim() ? detectLang($('#fpText').value) : (document.getElementById('lang')?.value || '');
  $('#fpLang').value = [...$('#fpLang').options].some(o => o.value === l) ? l : '';
  $('#fpQ').value = '';
  $('#fpFor').textContent = fpTarget ? 'Press a font to use it' : 'Type your words to see them in every font';
  renderFonts();
  if (fontDlg.showModal) { if (!fontDlg.hasAttribute('open')) fontDlg.showModal(); } else fontDlg.setAttribute('open', '');
}
function closeFonts() { if (fontDlg.close) fontDlg.close(); else fontDlg.removeAttribute('open'); }
$('#fpClose').onclick = closeFonts;
fontDlg.addEventListener('click', e => { if (e.target === fontDlg) closeFonts(); });
$('#fpText').oninput = () => { for (const el of $$('#fpGrid [data-fp] .fps')) el.textContent = fpText(el.parentElement.dataset.fp); };
$('#fpLang').onchange = renderFonts;
$('#fpQ').oninput = renderFonts;
$('#fpGrid').onclick = e => {
  const b = e.target.closest('[data-fp]'); if (!b) return; const k = b.dataset.fp;
  const sel = fpTarget || (lastFontSel?.isConnected ? lastFontSel : $('#lines .lfont'));
  if (!sel) { toast(`${tr(FONTS[k].label)}: ${tr('Pick a project or a line of text first, then choose its font here.')}`); return; }
  if (![...sel.options].some(o => o.value === k)) sel.innerHTML = fontOptions;
  sel.value = k; sel.dispatchEvent(new Event('change', { bubbles: true }));
  closeFonts(); changed();
  toast(`${tr(FONTS[k].label)}: ${tr('This font is now used for these words.')}`);
};
$$('#quick [data-fonts]').forEach(b => b.onclick = () => openFontPicker(lastFontSel?.isConnected && lastFontSel.offsetParent ? lastFontSel : null));
dlg.addEventListener('dragover', e => { e.preventDefault(); dlg.classList.add('over'); });
dlg.addEventListener('dragleave', e => { if (e.target === dlg) dlg.classList.remove('over'); });
dlg.addEventListener('drop', e => { e.preventDefault(); dlg.classList.remove('over'); if (e.dataTransfer.files.length) addSvgFiles([...e.dataTransfer.files]); });
async function addSvgFiles(files, { fromPicture = false } = {}) {
  const list = mySvgs(), added = [], problems = [];
  for (let f of files) {
    if (VEC_EXT.test(f.name || '')) {
      try { const c = await convertVector(f); if (!c.file) { problems.push(c.message); continue; } f = c.file; }
      catch (e) { problems.push(`${f.name}: ${e.message}`); continue; }
    }
    if (!/\.svg$/i.test(f.name || '') && !/svg/i.test(f.type)) { problems.push(`${f.name} is not an SVG, DXF, PDF or Silhouette file`); continue; }
    if (f.size > 5e6) { problems.push(`${f.name} is over 5 MB`); continue; }
    const text = await f.text();
    try {
      let r = importSVG(text);
      if (JSON.stringify(r.d).length > 250000) r = importSVG(text, { tol: 0.3 });
      const it = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        name: (f.name || 'my shape').replace(/\.svg$/i, '').slice(0, 40), d: r.d, lines: 'shapes', hasLines: r.hasLines,
        raw: text.length < 200000 ? text : null, when: new Date().toLocaleDateString(), note: r.notes.join('; '),
      };
      list.unshift(it); added.push(it);
    } catch (e) { problems.push(`${f.name}: ${e.message}`); }
  }
  if (added.length && !saveSvgs(list)) {
    for (const it of added) it.raw = null;          // try again without the original files
    if (!saveSvgs(list)) { toast('There is no room left in this browser for more SVG files. Delete some under My SVG files first.'); return; }
  }
  registerMine(); fillMotifSelects();
  if (dlg.hasAttribute('open') && libTab === 'mine') renderLib();
  if (added.length) {
    const names = added.map(a => a.name).join(', ');
    toast(fromPicture ? `Also kept ${names} under My SVG files, so you can put it on names and projects too.` : `Added ${names} to My SVG files.${problems.length ? ' ' + problems.join('. ') + '.' : ''}`);
  } else if (problems.length && !fromPicture) toast(problems.join('. ') + '.');
}

// ---------- AI shapes: the AI draws the vector itself (ideas from Saleem's laserburn app, own code) ----------
// Only plain drawing elements and attributes are kept, so nothing in an AI or user file can run in the page.
const SVG_NS = 'http://www.w3.org/2000/svg';
const KEEP_EL = new Set(['svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'title']);
const KEEP_AT = new Set(['viewBox', 'd', 'points', 'x', 'y', 'width', 'height', 'rx', 'ry', 'cx', 'cy', 'r', 'x1', 'y1', 'x2', 'y2',
  'transform', 'fill', 'stroke', 'stroke-width', 'fill-rule', 'clip-rule', 'stroke-linecap', 'stroke-linejoin', 'opacity', 'fill-opacity', 'stroke-opacity']);
const SHAPE_EL = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon']);
function cleanVector(text) {
  const t = String(text || ''), a = t.search(/<svg\b/i), b = t.lastIndexOf('</svg>');
  const doc = new DOMParser().parseFromString(a >= 0 && b > a ? t.slice(a, b + 6) : t, 'image/svg+xml');
  const root = doc.documentElement;
  if (!root || root.localName !== 'svg' || doc.querySelector('parsererror')) throw new Error('That is not a usable drawing.');
  const out = document.createElementNS(SVG_NS, 'svg');
  const copy = (src, dst) => {
    for (const a of src.attributes) {
      if (!KEEP_AT.has(a.name)) continue;
      const v = a.value;
      if (/url\(|javascript:|expression|[<>]/i.test(v)) continue;   // no links, gradients or tricks
      dst.setAttribute(a.name, v.slice(0, 20000));
    }
    for (const c of src.children) {
      if (!KEEP_EL.has(c.localName) || c.localName === 'svg') continue;
      const e = document.createElementNS(SVG_NS, c.localName);
      if (c.localName === 'title') e.textContent = (c.textContent || '').slice(0, 80);
      else copy(c, e);
      dst.append(e);
    }
  };
  copy(root, out);
  if (!out.getAttribute('viewBox')) {
    const w = parseFloat(root.getAttribute('width')) || 512, h = parseFloat(root.getAttribute('height')) || 512;
    out.setAttribute('viewBox', `0 0 ${w} ${h}`);
  }
  if (!out.querySelector(':not(title):not(g)')) throw new Error('The drawing came back empty. Try other words.');
  return new XMLSerializer().serializeToString(out);
}
const vecTitle = svg => (/<title>([^<]{1,60})<\/title>/.exec(svg)?.[1] || '').trim();

// Put a drawing in My SVG files and make it the whole design (or update the one it came from).
function useVector(svg, { name, id } = {}) {
  const r = importSVG(svg);
  const list = mySvgs();
  let it = id && list.find(x => x.id === id);
  if (it) { it.d = r.d; it.raw = svg; it.hasLines = r.hasLines; it.lines = 'shapes'; it.when = new Date().toLocaleDateString(); }
  else {
    it = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: (name || 'AI drawing').slice(0, 40), d: r.d, lines: 'shapes',
      hasLines: r.hasLines, raw: svg, when: new Date().toLocaleDateString(), note: 'drawn by AI' };
    list.unshift(it);
  }
  if (!saveSvgs(list)) throw new Error('There is no room left in this browser. Delete some files under My SVG files first.');
  registerMine(); fillMotifSelects();
  return it;
}
function showOnItsOwn(it) {
  setLines([]); $('#motif').value = 'my:' + it.id; $('#motifSize').value = 100;
  setSrc('text'); changed();
}
state.vec = null; // { id, svg, idea, past: [earlier svgs] }
function vecReady(on) {
  $('#vecMore').hidden = !state.vec;
  $('#vecGo').disabled = !state.ai || !on; $('#vecChangeGo').disabled = !state.ai || !on;
  $('#vecBack').disabled = !state.vec?.past?.length;
}
$('#vecGo').onclick = async () => {
  const idea = $('#prompt').value.trim(); if (!idea) { $('#prompt').focus(); $('#vecNote').textContent = 'Describe the design in the box above first.'; return; }
  const btn = $('#vecGo'); vecReady(false); btn.textContent = 'Drawing…'; $('#vecNote').textContent = '';
  try {
    const j = await api('api/vector', { idea, style: $('#vecStyle').value });
    const svg = cleanVector(j.svg);
    const it = useVector(svg, { name: vecTitle(svg) || idea.split(/\s+/).slice(0, 4).join(' ') });
    state.vec = { id: it.id, svg, idea, past: [] };
    showOnItsOwn(it);
    toast(`${it.name} is your design now, kept under My SVG files too. To change it or move shapes, go back to Idea (AI).`);
    $('#vecNote').textContent = 'Done. Type a change below, or move and remove shapes. The design shows under Name & shapes.';
  } catch (e) { $('#vecNote').textContent = e.message; }
  finally { btn.textContent = 'Draw as shapes'; vecReady(true); }
};
$('#vecChangeGo').onclick = async () => {
  const change = $('#vecChange').value.trim(); if (!change || !state.vec) return;
  const btn = $('#vecChangeGo'); vecReady(false); btn.textContent = 'Changing…';
  try {
    const j = await api('api/vector', { idea: state.vec.idea, change, previous: state.vec.svg });
    const svg = cleanVector(j.svg);
    const it = useVector(svg, { id: state.vec.id, name: state.vec.idea });
    state.vec.past.push(state.vec.svg); state.vec.svg = svg; state.vec.id = it.id;
    $('#vecChange').value = '';
    showOnItsOwn(it);
    $('#vecNote').textContent = 'Changed. "Go back one change" brings the last version back.';
  } catch (e) { $('#vecNote').textContent = e.message; }
  finally { btn.textContent = 'Change'; vecReady(true); }
};
$('#vecBack').onclick = () => {
  if (!state.vec?.past.length) return;
  state.vec.svg = state.vec.past.pop();
  try { showOnItsOwn(useVector(state.vec.svg, { id: state.vec.id })); } catch (e) { toast(e.message); }
  vecReady(true);
};
$('#vecEdit').onclick = () => state.vec && openEditor(state.vec.id);
vecReady(true);

// ---------- move or remove shapes, for AI drawings and My SVG files ----------
const ed = { id: null, svg: null, sel: null, undo: [], drag: null };
const edDlg = $('#editDlg');
function openEditor(id) {
  const it = mySvgs().find(x => x.id === id);
  if (!it) return;
  let raw = it.raw;
  if (!raw) raw = `<svg xmlns="${SVG_NS}" viewBox="0 0 100 100">${it.d.map(d => `<path d="${esc(d)}" fill="#000"/>`).join('')}</svg>`;
  try { raw = cleanVector(raw); } catch (e) { toast(e.message); return; }
  ed.id = id; ed.undo = []; ed.sel = null;
  $('#edStage').innerHTML = raw; ed.svg = $('#edStage svg');
  ed.svg.removeAttribute('width'); ed.svg.removeAttribute('height');
  $('#edFor').textContent = it.name;
  edButtons();
  if (edDlg.showModal) { if (!edDlg.hasAttribute('open')) edDlg.showModal(); } else edDlg.setAttribute('open', '');
  $('#edStage').focus();
}
function closeEditor() { if (edDlg.close) edDlg.close(); else edDlg.removeAttribute('open'); ed.svg = null; ed.drag = null; }
function edButtons() {
  $('#edDel').disabled = !ed.sel; $('#edUndo').disabled = !ed.undo.length;
  const n = ed.svg ? ed.svg.querySelectorAll([...SHAPE_EL].join(',')).length : 0;
  $('#edInfo').textContent = `${n} shape${n === 1 ? '' : 's'}${ed.sel ? ' · one picked' : ''}`;
}
function edSnap() { ed.undo.push(ed.svg.innerHTML); if (ed.undo.length > 40) ed.undo.shift(); }
function edPick(el) {
  ed.svg.querySelectorAll('.edsel').forEach(x => x.classList.remove('edsel'));
  ed.sel = el && SHAPE_EL.has(el.localName) ? el : null;
  if (ed.sel) ed.sel.classList.add('edsel');
  edButtons();
}
// Move a shape by (dx, dy) in its parent's units: a translate in front of its own transform.
function edMove(el, dx, dy) {
  const t = el.getAttribute('transform') || '';
  const m = /^translate\(([-\d.e]+)[ ,]+([-\d.e]+)\)\s*/.exec(t);
  const x = (m ? +m[1] : 0) + dx, y = (m ? +m[2] : 0) + dy;
  const rest = m ? t.slice(m[0].length) : t;
  el.setAttribute('transform', `translate(${+x.toFixed(3)} ${+y.toFixed(3)})${rest ? ' ' + rest : ''}`);
}
// screen pixels to the parent's units
function edScale(el) {
  const p = el.parentNode;
  const m = p.getScreenCTM ? p.getScreenCTM() : null;
  if (m && m.a) return { k: 1 / Math.hypot(m.a, m.b), inv: m.inverse() };
  const vb = (ed.svg.getAttribute('viewBox') || '0 0 512 512').split(/[\s,]+/).map(Number);
  const w = ed.svg.clientWidth || 512;
  return { k: vb[2] / w, inv: null };
}
$('#edStage').addEventListener('pointerdown', e => {
  if (!ed.svg) return;
  const el = e.target.closest ? e.target : null;
  if (!el || !SHAPE_EL.has(el.localName)) { edPick(null); return; }
  edPick(el); edSnap();
  ed.drag = { el, x: e.clientX, y: e.clientY, moved: false, ...edScale(el) };
  try { $('#edStage').setPointerCapture(e.pointerId); } catch { /* not supported */ }
  e.preventDefault();
});
$('#edStage').addEventListener('pointermove', e => {
  const d = ed.drag; if (!d) return;
  const dx = (e.clientX - d.x) * d.k, dy = (e.clientY - d.y) * d.k;
  if (!dx && !dy) return;
  edMove(d.el, dx, dy); d.x = e.clientX; d.y = e.clientY; d.moved = true;
});
const edEnd = () => { if (ed.drag && !ed.drag.moved) ed.undo.pop(); ed.drag = null; edButtons(); };
$('#edStage').addEventListener('pointerup', edEnd);
$('#edStage').addEventListener('pointercancel', edEnd);
$('#edStage').addEventListener('keydown', e => {
  if (!ed.sel) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { $('#edDel').click(); e.preventDefault(); return; }
  const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!dir) return;
  const vb = (ed.svg.getAttribute('viewBox') || '0 0 512 512').split(/[\s,]+/).map(Number);
  const step = vb[2] * (e.shiftKey ? 0.05 : 0.005);
  edSnap(); edMove(ed.sel, dir[0] * step, dir[1] * step); edButtons(); e.preventDefault();
});
$('#edDel').onclick = () => { if (!ed.sel) return; edSnap(); ed.sel.remove(); ed.sel = null; edButtons(); };
$('#edUndo').onclick = () => { if (!ed.undo.length) return; ed.svg.innerHTML = ed.undo.pop(); ed.sel = null; ed.svg.querySelectorAll('.edsel').forEach(x => x.classList.remove('edsel')); edButtons(); };
$('#edCancel').onclick = closeEditor;
$('#edDone').onclick = () => {
  if (!ed.svg) return;
  ed.svg.querySelectorAll('.edsel').forEach(x => x.classList.remove('edsel'));
  ed.svg.querySelectorAll('[class]').forEach(x => x.removeAttribute('class'));
  try {
    const svg = cleanVector(new XMLSerializer().serializeToString(ed.svg));
    const it = useVector(svg, { id: ed.id });
    if (state.vec?.id === it.id) { state.vec.past.push(state.vec.svg); state.vec.svg = svg; vecReady(true); }
    closeEditor();
    const used = motifSelects().some(el => el.value === 'my:' + it.id);
    if (used) changed(); else showOnItsOwn(it);
    toast('Saved. Your design uses the new layout.');
  } catch (e) { toast(e.message); }
};

// ---------- start ----------
setMode(state.mode);
setSrc(state.src);
labelVals();
checkAI();


// ---------- your laser: LightBurn file, G-code, and Send to laser over USB ----------
function applyMachine(key) {
  const m = MACHINES[key] || MACHINES.x20pro;
  const set = { machine: key, bedW: m.bedW, bedH: m.bedH, lzEngF: m.engrave.speed, lzEngP: m.engrave.power, lzLpmm: m.engrave.lpmm,
    lzScoF: m.score.speed, lzScoP: m.score.power, lzCutF: m.cut.speed, lzCutP: m.cut.power, lzPasses: m.cut.passes, lzSmax: m.sMax };
  for (const [id, v] of Object.entries(set)) { const el = document.getElementById(id); if (el) el.value = v; }
}
function machineOpts() {
  const m = MACHINES[val('machine')] || MACHINES.x20pro;
  const n = (id, lo, hi, d) => { const v = num(id); return Number.isFinite(v) && v > 0 ? Math.min(hi, Math.max(lo, v)) : d; };
  return { ...m, sMax: n('lzSmax', 1, 100000, m.sMax),
    engrave: { speed: n('lzEngF', 10, 30000, m.engrave.speed), power: n('lzEngP', 0, 100, m.engrave.power), lpmm: n('lzLpmm', 1, 40, 10) },
    score: { speed: n('lzScoF', 10, 30000, m.score.speed), power: n('lzScoP', 0, 100, m.score.power) },
    cut: { speed: n('lzCutF', 10, 30000, m.cut.speed), power: n('lzCutP', 0, 100, m.cut.power), passes: Math.round(n('lzPasses', 1, 20, 1)) } };
}
function applyMaterial(key) {
  const mt = MATERIALS[key]; if (!mt) { $('#lzMatNote').textContent = ''; return; }
  const set = { lzEngF: mt.engrave.speed, lzEngP: mt.engrave.power, lzLpmm: mt.engrave.lpmm, lzScoF: mt.score.speed, lzScoP: mt.score.power, lzCutF: mt.cut.speed, lzCutP: mt.cut.power, lzPasses: mt.cut.passes };
  for (const [id, v] of Object.entries(set)) { const el = document.getElementById(id); if (el && v != null) el.value = v; }
  $('#lzMatNote').textContent = mt.note || '';
}
$('#lzMaterial')?.addEventListener('change', () => { applyMaterial(val('lzMaterial')); if (MATERIALS[val('lzMaterial')]) toast('Speed and power set for ' + MATERIALS[val('lzMaterial')].label + '. Test on a scrap first.'); });
// extra G-code choices: where the job sits, tabs, dotted lines, dynamic power
function gcodeOpts() {
  const tabs = +val('lzTabs') || 0;
  return { origin: val('lzOrigin'), anchor: val('lzOrigin') === 'here' ? (val('lzAnchor') || 'bl') : 'bl', dynamic: $('#lzM4')?.checked !== false,
    tabs: tabs ? { count: tabs, sizeMM: Math.max(0.2, Math.min(3, num('lzTabMM') || 0.6)) } : null,
    perforate: val('lzPerf') === 'score' ? { cutMM: 2, skipMM: 1, on: 'score' } : null, name: baseName() };
}
// frame the job around the point the head stands on
function frameAt(job) {
  const o = gcodeOpts(), a = o.anchor, W = job.W, H = job.H;
  if (o.origin !== 'here') return frameGcode(job, { origin: 'home' });
  const ax = a === 'c' ? W / 2 : a[1] === 'l' ? 0 : a[1] === 'r' ? W : W / 2;
  const ay = a === 'c' ? H / 2 : a[0] === 'b' ? 0 : a[0] === 't' ? H : H / 2;
  const f = v => Math.round(v * 1000) / 1000;
  const pts = [[0, 0], [W, 0], [W, H], [0, H], [0, 0]].map(([x, y]) => `G0 X${f(x - ax)} Y${f(y - ay)}`);
  return ['G92 X0 Y0', 'G21', 'G90', 'M5', 'F3000', ...pts, 'G0 X0 Y0', 'G92.1'];
}
$('#machine').addEventListener('change', () => { applyMachine(val('machine')); changed(); toast(`Bed set to ${num('bedW')} × ${num('bedH')} mm, with speed and power to start from.`); });
// the sheets to send: the one picked above the preview, or all of them
function chosenSheets() {
  const res = state.result; if (!res) return [];
  if (res.sheets.length === 1 || state.sheet < 0) return res.sheets.map((s, i) => ({ s, i }));
  return [{ s: res.sheets[state.sheet], i: state.sheet }];
}
const sheetSuffix = (res, s) => res.sheets.length > 1 ? '_' + s.name : '';
$('#saveLbrn').onclick = async () => {
  const res = state.result; if (!res) return;
  const m = machineOpts();
  if (res.photo) toast('The dotted photo itself is not in the LightBurn file, only its cut line. For the photo, use G-code, or open the SVG in LightBurn.');
  for (const { s } of chosenSheets()) {
    const job = sheetJob(res, s);
    if (!await saveFile(`${baseName()}${sheetSuffix(res, s)}.lbrn2`, toLightBurn(job, m, { name: baseName() }), 'application/xml')) break;
    await new Promise(r => setTimeout(r, 400));
  }
};
$('#saveDxf').onclick = async () => {
  const res = state.result; if (!res) return;
  for (const { s } of chosenSheets()) {
    if (!await saveFile(`${baseName()}${sheetSuffix(res, s)}.dxf`, toDXF(sheetJob(res, s)), 'application/dxf')) return;
    await new Promise(r => setTimeout(r, 400));
  }
  toast('DXF saved: cut lines on the CUT layer, engraving on ENGRAVE, folds on SCORE.');
};
$('#lzTest').onclick = async () => {
  const k = val('lzMaterial') || 'birch3', r = testGrid({ material: k, m: machineOpts(), origin: val('lzOrigin') });
  if (await saveFile(`speed-power-test-${k}.gcode`, r.gcode, 'text/plain')) await saveFile(`speed-power-test-${k}.svg`, r.svg, 'image/svg+xml');
  toast('Test card saved. Each square is one speed and power: pick the cleanest and type those numbers in.');
};
$('#lzFocus').onclick = async () => {
  const mt = MATERIALS[val('lzMaterial')] || MATERIALS.birch3;
  const r = focusTest({ m: machineOpts(), speed: mt.engrave.speed, power: mt.engrave.power, origin: val('lzOrigin') });
  if (await saveFile('focus-test.gcode', r.gcode, 'text/plain')) await saveFile('focus-test.svg', r.svg, 'image/svg+xml');
  toast('Focus test saved. Burn the line and look where it is thinnest: that is your best height.');
};
// Play the job: the order the laser takes, shown on one sheet
const pjDlg = $('#playDlg'); let pjCtl = null;
const clock = v => { v = Math.round(v); return v >= 3600 ? `${Math.floor(v / 3600)}:${String(Math.floor(v % 3600 / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}` : `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`; };
async function openPlay() {
  const res = state.result; if (!res?.sheets?.length) { toast('Make a design first.'); return; }
  const { s, i } = chosenSheets()[0];
  const { planJob, playJob } = await import('./core/playjob.js');
  pjCtl?.pause();
  const job = sheetJob(res, s), plan = planJob(job, machineOpts(), s.preview?.eng || '');
  $('#pjFor').textContent = res.sheets.length > 1 ? `${res.kind === 'project' || res.split ? 'Sheet' : 'Layer'} ${i + 1}` : '';
  let lastT = '', lastP = '';
  pjCtl = playJob($('#pjBox'), plan, { onTick: (t, T) => {
    const tt = `${clock(t)} of ${clock(T)} on the laser`, pp = pjCtl?.playing && t < T ? 'Pause' : 'Play';
    if (tt !== lastT) { lastT = tt; $('#pjTime').textContent = tt; }
    if (pp !== lastP) { lastP = pp; $('#pjPlay').textContent = pp; }
    $('#pjSeek').value = T ? Math.round(t / T * 1000) : 0; } });
  if (pjDlg.showModal) { if (!pjDlg.hasAttribute('open')) pjDlg.showModal(); } else pjDlg.setAttribute('open', '');
  pjCtl.play(+val('pjSpeed') || 50);
}
$('#playJob').onclick = openPlay;
$('#playJob2').onclick = openPlay;
$('#pjPlay').onclick = () => { if (!pjCtl) return; if (pjCtl.playing) { pjCtl.pause(); $('#pjPlay').textContent = 'Play'; } else { pjCtl.play(+val('pjSpeed') || 50); $('#pjPlay').textContent = 'Pause'; } };
$('#pjSpeed').onchange = () => pjCtl?.speed(+val('pjSpeed') || 50);
$('#pjSeek').oninput = () => { if (!pjCtl) return; pjCtl.pause(); pjCtl.seek(+$('#pjSeek').value / 1000); $('#pjPlay').textContent = 'Play'; };
$('#pjClose').onclick = () => { pjCtl?.pause(); if (pjDlg.close) pjDlg.close(); else pjDlg.removeAttribute('open'); };
pjDlg?.addEventListener('close', () => pjCtl?.pause());
$('#lzFit').onclick = async () => {
  const t = Math.max(0.5, num('matT') || 3), r = fitTest({ t, m: machineOpts(), gopts: { origin: val('lzOrigin'), anchor: val('lzOrigin') === 'here' ? (val('lzAnchor') || 'bl') : 'bl', dynamic: $('#lzM4')?.checked !== false } });
  const tag = String(t).replace('.', '-');
  if (await saveFile(`slot-fit-test-${tag}mm.svg`, r.svg, 'image/svg+xml')) await saveFile(`slot-fit-test-${tag}mm.gcode`, r.gcode, 'text/plain');
  toast(`Slot fit test saved for ${t} mm wood. Push the small tab into each slot and use the number under the snug one.`);
};
$('#lzKerf').onclick = async () => {
  const r = kerfTest({ m: machineOpts(), gopts: { origin: val('lzOrigin'), anchor: val('lzOrigin') === 'here' ? (val('lzAnchor') || 'bl') : 'bl', dynamic: $('#lzM4')?.checked !== false } });
  if (await saveFile('kerf-test.svg', r.svg, 'image/svg+xml')) await saveFile('kerf-test.gcode', r.gcode, 'text/plain');
  toast('Kerf test saved. Cut the ten strips, push them tight together and measure them: kerf = (100 − what you measure) ÷ 10. Type it under "Material and fit".');
};
$('#lzCopySet').onclick = async () => {
  const m = machineOpts(), mms = f => Math.round(f / 60 * 10) / 10, S = p => Math.round(p / 100 * (m.sMax || 1000));
  const mat = $('#lzMaterial')?.selectedOptions[0]?.textContent || '';
  const lines = [
    `Laser settings${mat ? ' for ' + mat : ''} (Laser SVG Maker)`,
    `LightBurn: Engrave ${mms(m.engrave.speed)} mm/s ${m.engrave.power}%, line interval ${Math.round(1000 / m.engrave.lpmm) / 1000} mm. Score ${mms(m.score.speed)} mm/s ${m.score.power}%. Cut ${mms(m.cut.speed)} mm/s ${m.cut.power}%, ${m.cut.passes} pass${m.cut.passes > 1 ? 'es' : ''}.`,
    `LaserGRBL: Engrave F${m.engrave.speed} S${S(m.engrave.power)}. Score F${m.score.speed} S${S(m.score.power)}. Cut F${m.cut.speed} S${S(m.cut.power)} x${m.cut.passes}. Full power S${m.sMax || 1000}.`,
  ];
  toast(await copyText(lines.join('\n')) ? 'Settings copied. Paste them in a note, or type them into LightBurn or LaserGRBL.' : lines.join(' '));
};
$('#saveGcode').onclick = async () => {
  const res = state.result; if (!res) return;
  const m = machineOpts();
  for (const { s } of chosenSheets()) {
    const g = toGcodePlus(sheetJob(res, s), m, gcodeOpts());
    if (!await saveFile(`${baseName()}${sheetSuffix(res, s)}.gcode`, g.text, 'text/plain')) break;
    toast(`G-code saved. About ${g.minutes} minutes on the laser.`);
    await new Promise(r => setTimeout(r, 400));
  }
};

// GRBL over Web Serial (Chrome or Edge on a computer). The laser only fires after you press Start.
const lz = { port: null, writer: null, reader: null, lines: [], waiting: [], inFlight: 0, running: false, stop: false, settings: {}, job: null };
const lzDlg = $('#laserDlg');
const lzSay = msg => { $('#lzStatus').textContent = msg; };
function lzButtons() {
  const on = !!lz.port;
  $('#lzConnect').textContent = on ? 'Connected' : 'Connect the laser'; $('#lzConnect').disabled = on;
  $('#lzFrame').disabled = !on || lz.running; $('#lzStart').disabled = !on || lz.running;
  $('#lzPause').disabled = $('#lzResume').disabled = $('#lzStop').disabled = !lz.running;
  document.querySelectorAll('#lzHome, #lzUnlock, .lzj').forEach(b => { b.disabled = !on || lz.running; });
}
function lzPrepare() {
  const res = state.result; if (!res) return null;
  const { s, i } = chosenSheets()[0];
  const g = toGcodePlus(sheetJob(res, s), machineOpts(), gcodeOpts());
  const job = sheetJob(res, s);
  lz.job = { gcode: g, job, name: res.sheets.length > 1 ? `${res.kind === 'project' || res.split ? 'Sheet' : 'Layer'} ${i + 1}` : '' };
  $('#lzFor').textContent = lz.job.name;
  const corner = (english($('#lzAnchor')?.selectedOptions[0]) || 'Front left corner').trim().toLowerCase();
  $('#lzJob').innerHTML = `<span>Job <b>${fmt1(job.W)} × ${fmt1(job.H)} mm</b>, about <b>${g.minutes} min</b>.</span> <span>` +
    (val('lzOrigin') === 'here' ? `Move the laser head to the ${corner} of where the job should go.` : "The job starts at the machine's home corner.") + '</span>' +
    (res.sheets.length > 1 && state.sheet < 0 ? ' <span>This sends the first sheet; pick another sheet above the preview to send it.</span>' : '');
  return lz.job;
}
$('#sendLaser').onclick = () => {
  if (!lzPrepare()) return;
  const usb = useWebUsb();
  $('#lzUsbHint').hidden = !usb;
  if (lz.port) lzSay('Ready.');
  else if (usb) lzSay('Plug the laser into this phone or tablet with a USB OTG cable, switch the laser on, then press Connect. When Android asks, allow the app to use the laser.');
  else if (!('serial' in navigator)) lzSay('Sending straight from the app works in Chrome or Edge on a computer, and in Chrome or the Android app on an Android phone with a USB OTG cable. Here, save the G-code and open it in LaserGRBL or LightBurn.');
  else lzSay('Plug the laser into this computer with its USB cable, switch it on, then press Connect.');
  lzButtons();
  if (lzDlg.showModal) { if (!lzDlg.hasAttribute('open')) lzDlg.showModal(); } else lzDlg.setAttribute('open', '');
};
$('#lzClose').onclick = () => { if (lzDlg.close) lzDlg.close(); else lzDlg.removeAttribute('open'); };
async function lzWrite(text) { await lz.writer.write(new TextEncoder().encode(text)); }
async function lzReadLoop() {
  let buf = '';
  const dec = new TextDecoder();
  try {
    while (lz.port?.readable) {
      lz.reader = lz.port.readable.getReader();
      while (true) {
        const { value, done } = await lz.reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let k; while ((k = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, k).trim(); buf = buf.slice(k + 1); if (line) lzLine(line); }
      }
      lz.reader.releaseLock();
    }
  } catch (e) { lzSay('The laser was disconnected.'); if (lz.port?.device) lz.port.close(); lz.port = null; lz.running = false; lzButtons(); }
}
function lzLine(line) {
  const m = line.match(/^\$(\d+)=([-\d.]+)/);
  if (m) lz.settings[m[1]] = +m[2];
  if (line === 'ok' || line.startsWith('error')) {
    const w = lz.waiting.shift(); if (w) { lz.inFlight -= w.len; w.resolve(line); }
    if (line.startsWith('error')) lz.lastError = `${line} at: ${w?.text || ''}`;
  } else if (line.startsWith('ALARM')) { lz.alarm = line; lz.stop = true; lzSay('The laser stopped with an alarm (' + line + '). Check the machine, then press Stop and start again.'); }
}
// character-counting stream: keeps GRBL's 128-byte input buffer full without overflowing it
// Resolves once the line has gone out, with .ack, a promise for the laser's answer. Lines go out strictly in order.
async function lzSend(text) {
  const len = text.length + 1;
  while (lz.inFlight + len > 120 && !lz.stop) await new Promise(r => setTimeout(r, 2));
  lz.inFlight += len;
  const ack = new Promise(resolve => lz.waiting.push({ len, text, resolve }));
  await lzWrite(text + '\n');
  return { ack };
}
async function lzRun(lines, label) {
  lz.running = true; lz.stop = false; lz.lastError = ''; lz.alarm = ''; lzButtons();
  let lock = null; try { lock = await navigator.wakeLock?.request('screen'); } catch { } // keep a phone awake while it sends
  const prog = $('#lzProg'); prog.hidden = false; prog.max = lines.length; prog.value = 0;
  const pending = [];
  for (let i = 0; i < lines.length; i++) {
    if (lz.stop) break;
    const t = lines[i].split(';')[0].trim(); if (!t) continue;
    pending.push((await lzSend(t)).ack);
    if (i % 50 === 0) { prog.value = i; lzSay(`${label}: ${Math.round(100 * i / lines.length)}%`); }
    if (lz.lastError) { lz.stop = true; break; }
  }
  await Promise.race([Promise.all(pending), new Promise(r => setTimeout(r, lz.stop ? 300 : 3600000))]);
  prog.value = prog.max; lz.running = false; lzButtons(); try { await lock?.release(); } catch { }
  if (lz.lastError) lzSay(`The laser refused a line (${lz.lastError}). The job was stopped.`);
  else if (!lz.stop) lzSay(`${label} finished.`);
}
$('#lzConnect').onclick = async () => {
  try {
    lz.port = useWebUsb() ? await requestUsbSerialPort() : await navigator.serial.requestPort();
    await lz.port.open({ baudRate: 115200 });
    lz.writer = lz.port.writable.getWriter(); lz.waiting = []; lz.inFlight = 0;
    lzReadLoop();
    await lzWrite('\r\n\r\n'); await new Promise(r => setTimeout(r, 1500));
    lz.waiting = []; lz.inFlight = 0;
    await Promise.race([(await lzSend('$$')).ack, new Promise(r => setTimeout(r, 3000))]);
    const st = lz.settings, notes = [];
    if (st[30]) { $('#lzSmax').value = st[30]; notes.push(`full power S${st[30]}`); }
    if (st[130] && st[131]) notes.push(`bed ${st[130]} × ${st[131]} mm`);
    if (st[32] === 0) notes.push('laser mode is off, so the laser may pause at corners: set $32=1 in LaserGRBL');
    lzSay('Connected' + (notes.length ? ': ' + notes.join(', ') : '') + '. Press Frame to see where it will burn.');
    lzPrepare();
  } catch (e) {
    try { await lz.port?.close?.(); } catch { }
    lz.port = null;
    lzSay(e?.name === 'NotFoundError' ? 'No laser was picked.'
      : useWebUsb() && (e?.name === 'NetworkError' || e?.name === 'SecurityError' || e?.name === 'InvalidStateError') ? 'The phone would not open this USB device. Unplug the cable, plug it in again, and press Connect.'
      : e?.name === 'SecurityError' ? 'This page is not allowed to use USB. It works once the app is online, in Chrome or Edge.' : 'Could not connect: ' + (e?.message || e));
  }
  lzButtons();
};
$('#lzFrame').onclick = () => { const j = lzPrepare(); if (j) lzRun(frameAt(j.job), 'Frame'); };
$('#lzStart').onclick = () => { const j = lzPrepare(); if (j) lzRun(j.gcode.text.split('\n'), 'Job'); };
$('#lzPause').onclick = () => { lzWrite('!'); lzSay('Paused. Press Go on to carry on.'); };
$('#lzResume').onclick = () => { lzWrite('~'); lzSay('Going on.'); };
$('#lzStop').onclick = async () => {
  lz.stop = true; await lzWrite('\x18'); // soft reset: stops at once
  lz.waiting.forEach(w => w.resolve('stopped')); lz.waiting = []; lz.inFlight = 0;
  await new Promise(r => setTimeout(r, 800)); await lzWrite('$X\nM5\n');
  lzSay('Stopped. The laser is off.'); lz.running = false; lzButtons();
};

async function lzOne(cmd, say) {
  if (!lz.port || lz.running) return;
  try {
    const r = await Promise.race([(await lzSend(cmd)).ack, new Promise(r => setTimeout(r, cmd === '$H' ? 60000 : 5000))]);
    lzSay(typeof r === 'string' && r.startsWith('error') ? `The laser said ${r}. Press Unlock, then try again.` : say);
  } catch (e) { lzSay('Could not send: ' + (e?.message || e)); }
}
$('#lzHome').onclick = () => { lzSay('Going home…'); lzOne('$H', 'The head is at home.'); };
$('#lzUnlock').onclick = () => lzOne('$X', 'Unlocked.');
document.querySelectorAll('.lzj').forEach(b => {
  b.onclick = () => { const ax = b.dataset.jog[0], d = (+val('lzStep') || 10) * (b.dataset.jog[1] === '-' ? -1 : 1); lzOne(`$J=G91 G21 ${ax}${d} F3000`, 'Moved.'); };
});

// zoom and move on the preview (screen only)
makeZoom($('#pvwrap'), $('#preview'), $('#zoombar'));
startI18n(document);

// fit phone, tablet and computer: name the device from the screen size, and on a phone
// give one button that jumps between the settings and the design
(() => {
  const root = document.documentElement;
  const coarse = globalThis.matchMedia ? matchMedia('(pointer: coarse)') : { matches: false };
  const setDevice = () => {
    const w = globalThis.innerWidth || 1280;
    root.dataset.device = w < 700 ? 'phone' : (w <= 900 || (coarse.matches && w <= 1180)) ? 'tablet' : 'desktop';
  };
  setDevice();
  globalThis.addEventListener?.('resize', setDevice, { passive: true });
  globalThis.addEventListener?.('orientationchange', setDevice);
  const btn = $('#jumpBtn'), stage = $('.stage'), panel = $('#panel');
  if (!btn || !stage || !panel || !globalThis.IntersectionObserver) return;
  let stageSeen = false;
  const show = () => {
    const phone = root.dataset.device === 'phone';
    btn.hidden = !phone;
    btn.querySelector('[data-j=pv]').hidden = stageSeen;
    btn.querySelector('[data-j=set]').hidden = !stageSeen;
  };
  new IntersectionObserver(es => { for (const e of es) stageSeen = e.intersectionRatio > 0.35; show(); }, { threshold: [0, 0.35, 0.6] }).observe(stage);
  globalThis.addEventListener?.('resize', show, { passive: true });
  btn.addEventListener('click', () => (stageSeen ? panel : stage).scrollIntoView({ behavior: 'smooth', block: 'start' }));
  show();
})();
// undo and redo buttons and keys (in a text box the browser's own undo works as usual)
$('#undoBtn').onclick = undo; $('#redoBtn').onclick = redo;
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  const tg = e.target, typing = tg && (tg.tagName === 'TEXTAREA' || (tg.tagName === 'INPUT' && /^(text|search|url|email|number)$/.test(tg.type)));
  if (typing) return;
  const k = e.key.toLowerCase();
  if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); } else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo(); }
});
setTimeout(() => { if (!hist.last) { hist.last = snapVals(); hist.lastJ = JSON.stringify(hist.last); } }, 1200);
