/* Start der Seite: Module verbinden, Songliste lesen, geteilten Link öffnen, ersten Bildschirm zeigen */
import { $, setStatus, initStatus, framed } from './oberflaeche/basis.js';
import { app } from './oberflaeche/zustand.js';
import { store, restore, refresh, openSong, saveNow } from './oberflaeche/speicher.js';
import { initNavigation, route, go, nav } from './oberflaeche/navigation.js';
import { initSongliste, renderSongs } from './oberflaeche/songliste.js';
import { initQuelle } from './oberflaeche/quelle.js';
import { initSpuren } from './oberflaeche/spuren.js';
import { initKlang, restoreUeben } from './oberflaeche/klang.js';
import { initNotenbild } from './oberflaeche/notenbild.js';
import { initEinstellungen } from './oberflaeche/einstellungen.js';
import { initNoten } from './oberflaeche/noten.js';
import { initProbenmodus } from './oberflaeche/probenmodus.js';
import { initMp3 } from './oberflaeche/mp3.js';
import { takeShare } from './oberflaeche/teilen.js';

initStatus();
initNavigation();
initSongliste();
initQuelle();
initSpuren();
initKlang();
initNotenbild();
initEinstellungen();
initNoten();
initProbenmodus();
initMp3();

if(!window.Vex) setStatus('Die Notensatz-Bibliothek konnte nicht geladen werden. Bitte die Seite neu laden.', true);
// Als App installierbar und offline nutzbar (nicht im eingebetteten Claude-Fenster)
if(!framed && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')){
  const l = document.createElement('link'); l.rel = 'manifest'; l.href = 'manifest.webmanifest'; document.head.appendChild(l);
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

restore();
restoreUeben();
if(takeShare()) go('noten', true);
else {
  // Neu geladen mitten in einem Song: denselben Song wieder öffnen
  const h = location.hash.slice(1);
  if(['quelle', 'spuren', 'noten', 'mp3'].includes(h) && store.lib.cur && store.lib.songs.some(x => x.id === store.lib.cur)) openSong(store.lib.cur);
  route();
}
window.addEventListener('hashchange', () => { if(location.hash.startsWith('#song=') && takeShare()) go('noten', true); });
// Songliste in einem anderen Fenster geändert
window.addEventListener('storage', e => { if(e.key === 'tabklavier.songs'){ refresh(); if(nav.cur === 'liste') renderSongs(); } });
// Beim Verlassen nichts verlieren
window.addEventListener('pagehide', () => { if(app.opened) saveNow(); });
document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'hidden' && app.opened) saveNow(); });
