/* „Mehr Einstellungen“: Seitenleiste neben den Noten, auf schmalen Bildschirmen ein Einblendfenster */
import { $, on } from './basis.js';
import { app, OPT_IDS, render } from './zustand.js';
import { save } from './speicher.js';
import { replay, showUeben } from './klang.js';

export function syncEinst(){
  const tr = +$('transpose').value;
  $('trOut').textContent = tr ? `${tr > 0 ? '+' : '−'}${Math.abs(tr)} ${Math.abs(tr) === 1 ? 'Halbton' : 'Halbtöne'}` : 'Original';
  $('trDown').disabled = tr <= -6; $('trUp').disabled = tr >= 6;
  const pm = $('pm').value === '1';
  $('pmSwitch').setAttribute('aria-checked', String(pm));
  document.querySelectorAll('.pmx').forEach(el => { el.hidden = !pm; });
  $('cpbBox').hidden = !app.tracks.some(t => t.kind === 'text');
}
const isOverlay = () => window.matchMedia('(max-width: 1099px)').matches;
export function openEinst(open){
  const el = $('einst'), btn = $('btnEinst');
  el.hidden = !open; btn.setAttribute('aria-expanded', String(open));
  el.classList.toggle('overlay', open && isOverlay());
  document.body.classList.toggle('einst-offen', open && isOverlay());
  if(open) $('einstZu').focus({preventScroll: !isOverlay()});
}

export function initEinstellungen(){
  OPT_IDS.forEach(id => $(id).addEventListener('change', () => { syncEinst(); render(); save(); }));
  const step = d => { const el = $('transpose'), v = Math.max(-6, Math.min(6, +el.value + d)); el.value = String(v); syncEinst(); render(); save(); };
  $('trDown').addEventListener('click', () => step(-1));
  $('trUp').addEventListener('click', () => step(1));
  $('pmSwitch').addEventListener('click', () => { $('pm').value = $('pm').value === '1' ? '0' : '1'; syncEinst(); render(); save(); });
  $('bpm').addEventListener('change', () => { const v = Math.round(+$('bpm').value); if(!(v >= 30 && v <= 300)) $('bpm').value = v > 300 ? 300 : v >= 1 ? 30 : $('bpm').defaultValue; showUeben(); save(); replay(); });
  $('btnEinst').addEventListener('click', () => openEinst($('einst').hidden));
  $('einstZu').addEventListener('click', () => { openEinst(false); $('btnEinst').focus(); });
  document.addEventListener('keydown', e => { if(e.key === 'Escape' && !$('einst').hidden && isOverlay()){ openEinst(false); $('btnEinst').focus(); } });
  document.addEventListener('pointerdown', e => {
    if($('einst').hidden || !isOverlay()) return;
    if(!e.target.closest('#einst, #btnEinst')) openEinst(false);
  });
  on('state', syncEinst);
  on('tracks', syncEinst);
  on('screen', name => { if(name !== 'noten' && isOverlay()) openEinst(false); });
}
