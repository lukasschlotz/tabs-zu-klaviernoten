/* Bildschirme über die Adresse (#liste, #quelle, #spuren, #noten, #hilfe, #gemeinsam): so gehen Zurück-Knopf und Wischgeste */
import { $, emit, on } from './basis.js';
import { app, songTitle } from './zustand.js';

const SCREENS = ['liste', 'quelle', 'spuren', 'noten', 'hilfe', 'gemeinsam'];
const SONG_SCREENS = ['quelle', 'spuren', 'noten'];
export const nav = {cur: '', prev: ''};

export function go(name, replace){
  const h = '#' + name;
  if(location.hash === h){ route(); return; }
  if(replace){ try { history.replaceState(null, '', h); } catch (e) {} route(); }
  else location.hash = h;
}
function target(){
  let name = location.hash.slice(1) || 'liste';
  if(!SCREENS.includes(name)) name = 'liste';
  if(SONG_SCREENS.includes(name) && !app.opened) return 'liste';
  if((name === 'spuren' || name === 'noten') && !app.tracks.length) return 'quelle';
  return name;
}
export function route(){
  const name = target();
  if('#' + name !== (location.hash || '#liste')){ try { history.replaceState(null, '', '#' + name); } catch (e) {} }
  if(name === nav.cur) return;
  nav.prev = nav.cur; nav.cur = name;
  SCREENS.forEach(s => { $('s-' + s).hidden = s !== name; });
  $('kopf').hidden = !SONG_SCREENS.includes(name);
  const step = name;
  document.querySelectorAll('#kopf [data-step]').forEach(a => {
    if(a.dataset.step === step) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
  });
  updateKopf();
  document.body.dataset.screen = name;
  window.scrollTo(0, 0);
  emit('screen', name, nav.prev);
}
export function updateKopf(){
  $('kopfTitel').textContent = songTitle() || (app.tracks.length ? 'Ohne Titel' : 'Neuer Song');
  const has = app.tracks.length > 0;
  document.querySelectorAll('#kopf [data-step=spuren], #kopf [data-step=noten]').forEach(a => {
    a.classList.toggle('off', !has);
    if(has) a.removeAttribute('aria-disabled'); else a.setAttribute('aria-disabled', 'true');
  });
}

export function initNavigation(){
  on('title', updateKopf);
  window.addEventListener('hashchange', () => { if(!location.hash.startsWith('#song=') && !location.hash.startsWith('#verbinden=')) route(); });
  document.addEventListener('click', e => {
    const back = e.target.closest('[data-back]');
    if(back){ e.preventDefault(); if(nav.prev && nav.prev !== 'hilfe') history.back(); else go('liste'); return; }
    const el = e.target.closest('[data-go]');
    if(!el || el.disabled) return;
    if(el.getAttribute('aria-disabled') === 'true'){ e.preventDefault(); return; }
    e.preventDefault();
    go(el.dataset.go);
  });
}
