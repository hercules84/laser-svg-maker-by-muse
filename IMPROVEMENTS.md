# Laser SVG Maker — by Muse

A copy of Saleem's `hercules84/laser-svg-maker` (live at laser.doctorsaleem.com),
made 19 Dec 2026 at his request. **The original repository was not changed.**

## What was already in the original (kept as-is)
- Search + categories in Ready designs, ~110 designs in 13 sections
- Sureth/Syriac, Arabic, Kurdish and English names (HarfBuzz shaping)
- Material presets with speed/power, kerf test, bed-size and thin-part warnings
- Save designs in browser + Google Drive, finished-look preview, instructions
- File spec unchanged: mm units, red `#ff0000` 0.1mm = cut, black = engrave, blue = score

## Improvements added in this copy
1. **WhatsApp order button** (`public/improvements.js`) — floating button opens
   WhatsApp to 07507816500 with a ready message, so customers can order a cut.
2. **Pre-cut checklist** — floating "✓ Pre-cut tools" panel: bed fit, cut/engrave
   colours, thickness vs joints, scrap test, focus/air assist, spelling in
   Arabic/Kurdish/Sureth, 2mm bridge minimum. Ticks are remembered.
3. **mm ↔ cm converter** in the same panel.
4. **Material quick-settings table** — starting cut/engrave speed+power for
   birch plywood, MDF 3/6mm, dark acrylic, cardboard, leather (test on scrap;
   clear acrylic warning for blue diode lasers).
5. **Safe deploy identity** — Worker renamed to `laser-svg-maker-by-muse` and the
   `laser.doctorsaleem.com` custom-domain route removed, so deploying this copy
   can never take over the live site; it gets its own workers.dev address.

All additions are one new file plus one script tag in `public/index.html`;
no core code was modified, so the app behaves exactly as the original.

## Not copied
Binary files cannot be pushed through the GitHub snapshot connector, so these
were downloaded locally but are **not** in this repository yet: Android splash/
launcher PNGs, `public/LaserSVGMaker.apk`, gallery PNGs and font files.
Copy them from the original repo if you deploy this version (the web app works
without the APK; gallery pictures and fonts should be added for full fidelity).

## Push note (19 Dec 2026)
Pushed to hercules84/laser-svg-maker-by-muse: 282 text files.
Not pushed: 869 binary files (759 PNG, 108 TTF, 1 APK, 1 WASM) and
`.github/workflows/android.yml` + `deploy.yml` (GitHub App lacks workflows
permission) — copy those from the original repo if deploying this version.
