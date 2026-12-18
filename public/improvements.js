// Improvements by Muse (laser-svg-maker-by-muse) — additive only, does not change core app.
// 1) WhatsApp order button  2) Pre-cut checklist  3) mm/cm converter  4) Material quick settings
(function () {
  const WA = '9647507816500';
  const MATERIALS = [
    ['Birch plywood 3mm', 'Cut 600 mm/min · 100% · 1 pass', 'Engrave 6000 mm/min · 35%'],
    ['MDF 3mm', 'Cut 500 mm/min · 100% · 1 pass', 'Engrave 5000 mm/min · 30%'],
    ['MDF 6mm', 'Cut 250 mm/min · 100% · 2 passes', 'Engrave 5000 mm/min · 35%'],
    ['Acrylic dark/coloured 3mm', 'Cut 400 mm/min · 100% · 1 pass', 'Engrave 4000 mm/min · 25%'],
    ['Cardboard / paper', 'Cut 1500 mm/min · 60% · 1 pass', 'Engrave 8000 mm/min · 15%'],
    ['Leather', 'Cut 800 mm/min · 80% · 1 pass', 'Engrave 6000 mm/min · 25%'],
  ];
  const CHECKS = [
    'Size fits the bed (mm shown in preview)',
    'Red 0.1mm lines = cut, black = engrave, blue = score',
    'Material thickness matches joint slots',
    'Test cut on a scrap piece first',
    'Focus / lens clean, air assist on',
    'Names spelled right (Arabic / Kurdish / Sureth)',
    'No part thinner than 2mm bridge minimum',
  ];
  const css = document.createElement('style');
  css.textContent = `#museFab{position:fixed;right:14px;bottom:14px;z-index:9999;display:flex;flex-direction:column;gap:8px}
  #museFab button{border:0;border-radius:999px;padding:11px 16px;font-weight:700;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.25)}
  #museWa{background:#25d366;color:#fff}#museTools{background:#111;color:#fff}
  #musePanel{position:fixed;right:14px;bottom:120px;z-index:9999;width:min(360px,92vw);max-height:70vh;overflow:auto;background:#fff;color:#111;border-radius:16px;box-shadow:0 10px 40px rgba(0,0,0,.3);padding:16px;display:none;font:14px/1.45 system-ui}
  #musePanel h3{margin:12px 0 6px}#musePanel table{width:100%;border-collapse:collapse;font-size:12px}
  #musePanel td,#musePanel th{border-bottom:1px solid #eee;padding:5px 4px;text-align:left}
  #musePanel label{display:block;margin:4px 0}#musePanel input[type=number]{width:90px;padding:6px}`;
  document.head.appendChild(css);
  const fab = document.createElement('div'); fab.id = 'museFab';
  fab.innerHTML = `<button id="museTools" type="button">✓ Pre-cut tools</button>
    <button id="museWa" type="button">Order on WhatsApp</button>`;
  const panel = document.createElement('div'); panel.id = 'musePanel';
  panel.innerHTML = `<h3>Pre-cut checklist</h3>` +
    CHECKS.map((c, i) => `<label><input type="checkbox" data-muse-check="${i}"> ${c}</label>`).join('') +
    `<h3>Size converter</h3><input type="number" id="museMm" placeholder="mm"> mm = <b id="museCm">–</b> cm
     &nbsp; <input type="number" id="museCmIn" placeholder="cm"> cm = <b id="museMmOut">–</b> mm
     <h3>Material quick settings</h3><p>Starting points for a diode laser — always test on scrap. Clear acrylic does not cut properly on a blue diode.</p>
     <table><tr><th>Material</th><th>Cut</th><th>Engrave</th></tr>` +
    MATERIALS.map(m => `<tr><td>${m[0]}</td><td>${m[1]}</td><td>${m[2]}</td></tr>`).join('') + `</table>`;
  document.body.append(fab, panel);
  // remember checklist state
  panel.querySelectorAll('[data-muse-check]').forEach(cb => {
    cb.checked = localStorage.getItem('muse-check-' + cb.dataset.museCheck) === '1';
    cb.onchange = () => localStorage.setItem('muse-check-' + cb.dataset.museCheck, cb.checked ? '1' : '0');
  });
  const mm = panel.querySelector('#museMm'), cmIn = panel.querySelector('#museCmIn');
  mm.oninput = () => panel.querySelector('#museCm').textContent = mm.value ? (mm.value / 10).toFixed(2) : '–';
  cmIn.oninput = () => panel.querySelector('#museMmOut').textContent = cmIn.value ? (cmIn.value * 10).toFixed(1) : '–';
  fab.querySelector('#museTools').onclick = () => panel.style.display = panel.style.display === 'block' ? 'none' : 'block';
  fab.querySelector('#museWa').onclick = () => {
    const title = document.title || 'Laser SVG Maker';
    const msg = encodeURIComponent(`Hello, I made a design with ${title} and I would like to order it cut. I will send the SVG file.`);
    open(`https://wa.me/${WA}?text=${msg}`, '_blank');
  };
})();
