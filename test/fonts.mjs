// Every font shapes every language it claims, with no missing glyph; variable fonts get their weight.
import fs from 'fs';
import { initText, FONTS, LANGS, fontsFor, detectLang } from '../public/core/text.js';
const here = new URL('.', import.meta.url).pathname;
const T = await initText('../vendor/harfbuzz/index.mjs', here + '../public/fonts/', async p => { const b = fs.readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); });
const hb = await import('../public/vendor/harfbuzz/index.mjs');
const S = { en: 'Merry Christmas Saleem 2026', ar: 'عيد ميلاد سعيد', ku: 'جەژنی ڤێۆڕڵ پیرۆز ھ', syr: 'ܥܐܕܘܟܘܢ ܒܪܝܟܐ ܐܠܩܘܫ', tr: 'Mutlu Noeller ğşıİçöü', fr: 'Joyeux Noël élève œuf à été', kmr: 'Cejna we pîroz be, çêîşû ÇÊÎŞÛ' };
let bad = 0;
for (const [k, f] of Object.entries(FONTS)) {
  if (!fs.existsSync(here + '../public/fonts/' + f.file)) { console.log('MISSING FILE', k); bad++; continue; }
  const F = await T.font(k);
  for (const l of f.langs) {
    const buf = new hb.Buffer(); buf.addText(S[l]); buf.guessSegmentProperties(); hb.shape(F.font, buf);
    if (buf.getGlyphInfos().some(g => g.codepoint === 0)) { console.log('notdef', k, l); bad++; }
    const r = T.shape(F, S[l], 20);
    if (!r.d.length || r.width <= 0) { console.log('no outline', k, l); bad++; }
  }
}
for (const l of Object.keys(LANGS)) { if (!fontsFor(l).length) { console.log('no fonts for', l); bad++; } console.log(l, fontsFor(l).length, 'fonts'); }
const det = Object.fromEntries(Object.entries(S).map(([l, s]) => [l, detectLang(s)]));
for (const [l, d] of Object.entries(det)) if (l !== d) { console.log('detect', l, '->', d); bad++; }
if (detectLang('عيد') !== 'ar' || detectLang('ڤان') !== 'ku') { console.log('detect ar/ku'); bad++; }
console.log(bad ? `fonts: ${bad} problems` : 'fonts: all good'); process.exit(bad ? 1 : 0);
