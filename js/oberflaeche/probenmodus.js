/* Probenmodus: Noten bildschirmfüllend (Vollbild), seitenweise aus ganzen Notenzeilen blättern.
   #score wird schmaler (Breite / Notengröße) und per CSS hochskaliert: Der ResizeObserver im Notenbild setzt die Noten
   dann für diese Breite neu, größer und mit weniger Takten pro Zeile. */
import { pageBreaks, pageAt, zoomStep, ZOOMS } from '../kern/index.js';
import { $, on } from './basis.js';
import { app, songTitle } from './zustand.js';
import { layout } from './notenbild.js';
import { stopPlay } from './klang.js';

const probe = {on: false, z: 1, pages: [{y: 0, first: 0}], cur: 0, anchor: 0, fs: false, wl: null, wlBusy: false, back: null, raf: 0, toastT: 0, sx: null, sy: 0, swiped: false};
const PKEY = 'tabklavier.probe';
let paper = null;
export const probeOn = () => probe.on;

const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement || null;
const fsReqFn = () => { const de = document.documentElement; return (document.fullscreenEnabled || document.webkitFullscreenEnabled) && (de.requestFullscreen || de.webkitRequestFullscreen); };
function fsBtn(show){ paper.querySelector('[data-r=fs]').hidden = !show; }
// Vollbild nur aus einem echten Tipp/Klick heraus anfordern; ohne Vollbild (iPhone) bleibt die feste Vollfläche
function fsReq(){
  const req = fsReqFn(), ua = navigator.userActivation;
  if(!req || (ua && !ua.isActive)) return false;
  try { const p = req.call(document.documentElement); if(p && p.catch) p.catch(() => {}); } catch (e) { return false; }
  setTimeout(() => { if(probe.on && !fsEl()) fsBtn(true); }, 1500);   // abgelehnt oder unbeantwortet
  return true;
}
function toast(msg, ms){
  const t = $('probeToast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(probe.toastT); probe.toastT = setTimeout(() => t.classList.remove('show'), ms || 1600);
}
function show(){
  const pg = probe.pages[probe.cur] || probe.pages[0], nx = probe.pages[probe.cur + 1], h = $('score').offsetHeight;
  paper.style.setProperty('--ry', pg.y);
  // Alles ab der nächsten Seite ausblenden, damit unten keine angeschnittene Zeile hereinragt
  paper.style.setProperty('--rcut', (nx ? Math.max(0, h - nx.y) : 0) + 'px');
  $('probePage').textContent = `Seite ${probe.cur + 1} / ${probe.pages.length}`;
}
// probe.anchor ist der Takt oben auf der Seite: Er bleibt beim Neusetzen (Drehen, Notengröße) im Bild.
function relayout(){
  if(!probe.on) return;
  const kids = [...$('score').children], blocks = kids.map(el => ({top: el.offsetTop, height: el.offsetHeight}));
  probe.pages = pageBreaks(blocks, paper.getBoundingClientRect().height / probe.z);
  const L = layout[probe.anchor], k = L ? kids.indexOf(L.div) : -1;
  probe.cur = k >= 0 ? pageAt(probe.pages, blocks[k].top) : 0;
  show();
}
function soon(){ cancelAnimationFrame(probe.raf); probe.raf = requestAnimationFrame(() => { probe.raf = requestAnimationFrame(relayout); }); }
function goPage(to){
  const n = Math.max(0, Math.min(probe.pages.length - 1, to));
  if(n === probe.cur){ if(to !== n) toast(to > n ? 'Das ist die letzte Seite.' : 'Das ist die erste Seite.'); return; }
  const el = $('score').children[probe.pages[n].first];
  probe.cur = n; probe.anchor = Math.max(0, layout.findIndex(L => L && L.div === el)); show();
}
function zoom(dir){
  if(dir){ const z = zoomStep(probe.z, dir); if(z === probe.z) return; probe.z = z; try { localStorage.setItem(PKEY, JSON.stringify({z})); } catch (e) {} }
  paper.style.setProperty('--rz', probe.z);
  $('probeZoom').textContent = Math.round(probe.z * 100) + ' %';
  paper.querySelector('[data-r=out]').disabled = probe.z === ZOOMS[0];
  paper.querySelector('[data-r=in]').disabled = probe.z === ZOOMS[ZOOMS.length - 1];
  soon();
}
async function lock(){
  if(!('wakeLock' in navigator) || probe.wl || probe.wlBusy || document.visibilityState !== 'visible') return;
  probe.wlBusy = true;
  try {
    const wl = await navigator.wakeLock.request('screen');
    if(!probe.on){ wl.release().catch(() => {}); return; }
    probe.wl = wl; wl.addEventListener('release', () => { if(probe.wl === wl) probe.wl = null; });
  } catch (e) {} finally { probe.wlBusy = false; }
}
function unlock(){ const wl = probe.wl; probe.wl = null; if(wl) wl.release().catch(() => {}); }
export function probeEnter(){
  if(probe.on || !app.lastScore) return;
  fsBtn(fsReqFn() && !fsReq());   // zuerst, solange der Tipp als Nutzeraktion gilt
  stopPlay();
  Object.assign(probe, {on: true, fs: false, back: window.scrollY, cur: 0, anchor: 0});
  document.body.classList.add('probe');
  $('probeTitle').textContent = songTitle();
  paper.setAttribute('tabindex', '-1'); paper.focus({preventScroll: true});
  zoom(0); relayout(); lock();
  toast('Weiter: rechts tippen, Pfeiltaste, Leertaste oder Pedal. Zurück: links tippen. Ende: Esc.', 4500);
}
export function probeExit(){
  if(!probe.on) return;
  probe.on = false;
  document.body.classList.remove('probe');
  paper.removeAttribute('tabindex'); ['--ry', '--rz', '--rcut'].forEach(v => paper.style.removeProperty(v));
  $('probeToast').classList.remove('show');
  unlock();
  if(fsEl()){ try { const ex = document.exitFullscreen || document.webkitExitFullscreen, p = ex && ex.call(document); if(p && p.catch) p.catch(() => {}); } catch (e) {} }
  probe.fs = false;
  $('btnProbe').focus({preventScroll: true});
  const y = probe.back;
  requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, y)));
  setTimeout(() => { probe.back = null; }, 1500);
}
function onFs(){
  if(!probe.on){ if(probe.back !== null && !fsEl()) window.scrollTo(0, probe.back); return; }
  if(fsEl()){ probe.fs = true; fsBtn(false); }
  else if(probe.fs){
    // Am Rechner beendet Esc das Vollbild und damit den Probenmodus. Auf iPad/iPhone beendet Safari das Vollbild
    // auch von sich aus (Schutzhinweis, Wischgeste): Dann bleiben die Noten auf der Seite stehen, nur ohne Vollbild.
    probe.fs = false;
    if(!(window.matchMedia && matchMedia('(any-pointer: coarse)').matches)){ probeExit(); return; }
    fsBtn(!!fsReqFn()); toast('Vollbild beendet. „Vollbild“ holt es zurück, „Beenden“ schließt den Probenmodus.', 3500);
  }
  soon();
}

export function initProbenmodus(){
  paper = document.querySelector('#s-noten .paper');
  paper.insertAdjacentHTML('afterbegin', `<div class="rbar" role="toolbar" aria-label="Probenmodus">
    <span class="rpg" id="probePage" aria-live="polite"></span><span class="rti" id="probeTitle"></span>
    <button type="button" class="sq" data-r="out" aria-label="Noten kleiner">−</button><span class="rzl" id="probeZoom"></span>
    <button type="button" class="sq" data-r="in" aria-label="Noten größer">+</button>
    <button type="button" data-r="fs" hidden>Vollbild</button><button type="button" data-r="end">Beenden</button>
  </div>`);
  paper.insertAdjacentHTML('beforeend', '<div class="rtoast" id="probeToast" role="status"></div>');
  try { const z = +JSON.parse(localStorage.getItem(PKEY) || '{}').z; probe.z = z > 0 ? zoomStep(z, 0) : zoomStep(Math.min(1.5, Math.max(1, Math.min(screen.width, screen.height) / 760)), 0); } catch (e) {}

  $('btnProbe').addEventListener('click', probeEnter);
  document.addEventListener('fullscreenchange', onFs);
  document.addEventListener('webkitfullscreenchange', onFs);
  document.addEventListener('visibilitychange', () => { if(probe.on && document.visibilityState === 'visible') lock(); });
  window.addEventListener('resize', () => { if(probe.on) soon(); });
  on('drawn', () => { if(probe.on) relayout(); });
  on('screen', () => probeExit());
  paper.querySelector('.rbar').addEventListener('click', e => {
    e.stopPropagation();
    const b = e.target.closest('button'); if(!b || !probe.on) return;
    const r = b.dataset.r;
    if(r === 'end'){ probeExit(); return; }
    if(r === 'fs') fsBtn(!fsReq());
    else zoom(r === 'in' ? 1 : -1);
    paper.focus({preventScroll: true});   // Leertaste/Pedal soll wieder blättern, nicht den Knopf auslösen
  });
  paper.addEventListener('click', e => {
    if(!probe.on) return;
    if(probe.swiped){ probe.swiped = false; return; }
    const r = paper.getBoundingClientRect();
    goPage(probe.cur + (e.clientX < r.left + r.width / 2 ? -1 : 1));
  });
  paper.addEventListener('pointerdown', e => { probe.swiped = false; probe.sx = probe.on && e.pointerType !== 'mouse' ? e.clientX : null; probe.sy = e.clientY; });
  paper.addEventListener('pointercancel', () => { probe.sx = null; });
  paper.addEventListener('pointerup', e => {
    if(!probe.on || probe.sx === null) return;
    const dx = e.clientX - probe.sx, dy = e.clientY - probe.sy; probe.sx = null;
    if(Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)){ probe.swiped = true; goPage(probe.cur + (dx < 0 ? 1 : -1)); }
  });
  // Tastatur und Bluetooth-Pedale (senden Pfeiltasten, Bild auf/ab oder Leertaste)
  document.addEventListener('keydown', e => {
    if(!probe.on || e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key;
    if((k === 'Enter' || k === ' ') && e.target.closest && e.target.closest('.rbar button')) return;
    let act = null;
    if(k === 'Escape' || k === 'Esc') act = 'end';
    else if(k === 'ArrowRight' || k === 'ArrowDown' || k === 'PageDown' || k === 'Enter' || (k === ' ' && !e.shiftKey)) act = 1;
    else if(k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp' || k === 'Backspace' || k === ' ') act = -1;
    else if(k === 'Home') act = 'first';
    else if(k === 'End') act = 'last';
    else if(k === '+' || k === '=') act = 'in';
    else if(k === '-' || k === '_') act = 'out';
    if(act === null) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if(e.repeat && typeof act === 'number') return;   // gehaltene Taste blättert nicht durch
    if(act === 'end') probeExit();
    else if(act === 'first') goPage(0);
    else if(act === 'last') goPage(probe.pages.length - 1);
    else if(act === 'in' || act === 'out') zoom(act === 'in' ? 1 : -1);
    else goPage(probe.cur + act);
  }, true);
}
