// Small page helpers for the tidy layout: close the "More downloads" menu after a choice
// or a click elsewhere. Reads existing elements only.
const more = document.getElementById('moreDl');
if (more) {
  more.addEventListener('click', e => { if (e.target.closest('.menu button')) more.open = false; });
  document.addEventListener('click', e => { if (more.open && !more.contains(e.target)) more.open = false; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') more.open = false; });
}
