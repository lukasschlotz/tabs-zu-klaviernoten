/* Bildschirm Schritt 3: Werkzeugleiste (Drucken, Teilen, Export) */
import { buildMusicXML, buildMidi } from '../kern/index.js';
import { $, setStatus, framed, on, download, fileBaseName } from './basis.js';
import { app, songTitle, bpmNow } from './zustand.js';
import { store, sendSong, saveNow } from './speicher.js';
import { shareNow, shareLink, linkInfo } from './teilen.js';
import { drawScore } from './notenbild.js';

const fileBase = () => fileBaseName(songTitle(), 'klaviernoten');
function showXml(xml){ const b = $('xmlbox'); b.value = xml; b.hidden = false; b.focus(); b.select(); }
function panel(id, btnId, open){
  const p = $(id), b = $(btnId);
  if(open === undefined) open = p.hidden;
  p.hidden = !open; b.setAttribute('aria-expanded', String(open));
}
function closePanels(except){ [['sharePanel', 'btnShare'], ['exportPanel', 'btnExport']].forEach(([p, b]) => { if(p !== except) panel(p, b, false); }); }
function setButtons(){
  const ok = !!app.lastScore;
  ['btnPlay', 'btnProbe', 'btnPrint', 'btnExport'].forEach(id => { $(id).disabled = !ok; });
  if(!ok) panel('exportPanel', 'btnExport', false);
}

export function initNoten(){
  $('btnShare').addEventListener('click', () => {
    closePanels('sharePanel'); panel('sharePanel', 'btnShare');
    if(!$('sharePanel').hidden){
      saveNow();
      const li = linkInfo(); $('shareLinkInfo').textContent = li.text; $('btnLink').disabled = !li.ok;
      if(li.ok) shareLink().catch(() => {});
      $('shareBox').hidden = true;
    }
  });
  $('btnLink').addEventListener('click', shareNow);
  $('btnSongFile').addEventListener('click', () => { saveNow(); sendSong(store.lib.cur); });
  $('btnExport').addEventListener('click', () => { closePanels('exportPanel'); panel('exportPanel', 'btnExport'); });

  $('btnPrint').addEventListener('click', () => {
    if(!app.lastScore) return;
    drawScore(true);
    try { window.print(); } catch (e) {}
    drawScore(false);
    if(framed) setStatus('Drucken ist in dieser eingebetteten Ansicht gesperrt. Öffne die öffentliche Version der Seite oder nutze MusicXML mit MuseScore.', true);
  });
  window.addEventListener('beforeprint', () => { if(app.lastScore && !$('s-noten').hidden) drawScore(true); });
  window.addEventListener('afterprint', () => { if(app.lastScore && !$('s-noten').hidden) drawScore(false); });

  $('btnXml').addEventListener('click', () => {
    if(!app.lastScore) return;
    const xml = buildMusicXML(app.lastScore, songTitle()), name = fileBase() + '.musicxml';
    if(framed){ showXml(xml); setStatus('Downloads sind hier gesperrt: Der Text unten ist markiert. Kopieren, als .musicxml speichern und in MuseScore öffnen.'); return; }
    try { download(name, xml, 'application/vnd.recordare.musicxml+xml'); setStatus(`${name} gespeichert. Öffnet sich in MuseScore, Sibelius, Finale oder Dorico.`); }
    catch (e) { showXml(xml); }
  });
  $('btnMidi').addEventListener('click', () => {
    if(!app.lastScore) return;
    const name = fileBase() + '.mid';
    if(framed){ const h = $('midiHint'); h.hidden = false; h.querySelector('a').focus(); setStatus('Downloads sind hier gesperrt: Die MIDI-Datei gibt es in der öffentlichen Version.', true); return; }
    try {
      download(name, buildMidi(app.lastScore, songTitle(), bpmNow()), 'audio/midi');
      setStatus(`${name} gespeichert: rechte Hand auf Kanal 1, linke auf Kanal 2. Öffnet sich am Keyboard, in GarageBand, Logic oder jeder DAW.`);
    } catch (e) { console.error(e); setStatus('MIDI-Datei konnte nicht erstellt werden: ' + (e && e.message || e), true); }
  });
  $('btnCopy').addEventListener('click', async () => {
    if(!app.lastScore) return;
    const xml = buildMusicXML(app.lastScore, songTitle());
    try { await navigator.clipboard.writeText(xml); setStatus('MusicXML kopiert. In eine Textdatei mit Endung .musicxml einfügen und in MuseScore öffnen.'); }
    catch (e) { showXml(xml); setStatus('Kopieren nicht erlaubt: Der Text unten ist markiert, mit Strg+C bzw. ⌘C kopieren.'); }
  });
  document.addEventListener('keydown', e => { if(e.key === 'Escape') closePanels(); });
  document.addEventListener('pointerdown', e => { if(!e.target.closest('.panel, #btnShare, #btnExport, .meldung')) closePanels(); });
  if(framed) $('frameHint').hidden = false;

  on('render', setButtons);
  on('screen', name => { if(name !== 'noten'){ closePanels(); $('xmlbox').hidden = true; $('midiHint').hidden = true; } });
  on('beforeOpen', () => { $('xmlbox').hidden = true; });
}
