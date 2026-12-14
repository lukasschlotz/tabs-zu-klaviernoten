/* Bildschirm Schritt 1: Titel und Quelle (Tab-PDF, Guitar Pro, MP3, Akkord-Sheet); Dateien auch per Ziehen */
import { parseChordSheet, parseTextTab } from '../kern/index.js';
import { $, setStatus, on, emit } from './basis.js';
import { app, newTrack, render, KIND_NAME } from './zustand.js';
import { save, saveNow, newSong, importBackup, openSong } from './speicher.js';
import { readTabFile, baseName, extOf, GP_EXT } from './dateien.js';
import { go, nav, updateKopf } from './navigation.js';
import { renderSongs } from './songliste.js';
import { hasMp3 } from './mp3.js';

const AUDIO_EXT = ['mp3', 'm4a', 'aac', 'wav', 'aif', 'aiff', 'ogg', 'oga', 'flac', 'opus', 'webm'];
const TEXT_EXT = ['txt', 'tab', 'crd', 'pro', 'chopro', 'text'];

function quelleInfo(){
  const n = app.tracks.length;
  const kinds = [...new Set(app.tracks.map(t => t.draft ? 'MP3' : KIND_NAME[t.kind]))];
  $('quelleInfo').textContent = n ? `${n} ${n === 1 ? 'Spur' : 'Spuren'} aus ${kinds.join(', ')}` : 'Noch keine Quelle gewählt';
  $('toSpuren').disabled = !n;
}
function takeTracks(list, msg){
  if(!list.length) return;
  app.tracks.push(...list);
  if(!$('title').value.trim() && list[0].file) $('title').value = baseName(list[0].file);
  emit('tracks'); render(); save(); updateKopf(); quelleInfo();
  setStatus(msg + app.note); app.note = '';
  go('spuren');
}
/* Text (Akkord-Sheet oder Text-Datei) als Spur. Liefert false, wenn nichts Brauchbares drin ist. */
function addText(text, name, fromFile){
  const sh = parseChordSheet(text);
  if(sh.count >= 2){ takeTracks([newTrack('chords', {name: name || 'Akkorde', text, role: 'auto'})], `Akkord-Sheet übernommen: ${sh.count} Akkorde.`); return true; }
  const tab = parseTextTab(text);
  if(tab.systems.length){
    if(fromFile){ takeTracks([newTrack('text', {name: name || 'Gitarre', text})], `Text-Tab „${name}“ übernommen.`); return true; }
    setStatus('Das sieht nach einem Gitarren-Tab aus, nicht nach Akkorden. Tabs liest die Seite am besten als PDF: bei Ultimate Guitar „Drucken“ wählen und als PDF sichern.', true);
    return false;
  }
  setStatus('Keine Akkorde erkannt. Akkordnamen sollten in eigenen Zeilen stehen, z. B. „Am   F   C   G“ oder „| Am | F | C G |“.', true);
  return false;
}
/* Dateien übernehmen (Auswahl, Ziehen). Auf der Songliste legt eine Tab- oder MP3-Datei einen neuen Song an. */
export async function addFiles(files){
  files = [...files];
  if(!files.length) return;
  let fresh = nav.cur === 'liste' || nav.cur === 'hilfe' || !app.opened;   // dort wird aus der Datei ein neuer Song
  for(const f of files){
    const ext = extOf(f.name);
    try {
      if(ext === 'json'){
        const r = await importBackup(f); renderSongs();
        if(r.open && !r.err && openSong(r.open)){ go('noten'); setStatus(r.msg); return; }
        setStatus(r.msg, r.err); continue;
      }
      const known = ext === 'pdf' || GP_EXT.includes(ext) || AUDIO_EXT.includes(ext) || TEXT_EXT.includes(ext);
      if(!known){ setStatus(`${f.name}: Dieses Dateiformat kennt die Seite nicht. Es gehen Tab-PDF, Guitar Pro, MP3 und Song-Dateien (.json).`, true); continue; }
      if(fresh){ newSong(); fresh = false; }
      if(AUDIO_EXT.includes(ext)){
        if(!$('title').value.trim()){ $('title').value = baseName(f.name); updateKopf(); }
        go('mp3'); emit('mp3File', f); return;
      }
      if(TEXT_EXT.includes(ext)){ if(!addText(await f.text(), baseName(f.name), true)) continue; return; }
      const song = {};
      const list = await readTabFile(f, newTrack, song);
      if(list === null) continue;
      if(song.title && !$('title').value.trim()) $('title').value = song.title;
      if(song.bpm) $('bpm').value = song.bpm;
      if(!list.length){ emit('tracks'); render(); save(); setStatus(app.note.trim()); app.note = ''; continue; }
      takeTracks(list, `${ext === 'pdf' ? 'Tab-PDF' : 'Guitar-Pro-Datei'} „${f.name}“ übernommen.`);
    } catch (e) { console.error(e); setStatus(`${f.name}: konnte nicht gelesen werden (${e && e.message || e}).`, true); }
  }
}

export function initQuelle(){
  $('title').addEventListener('input', () => { updateKopf(); save(); });
  $('title').addEventListener('change', () => { saveNow(); render(); });
  const chordTile = document.querySelector('.tile[data-src=chords]');
  const closeChords = () => { $('chordBox').hidden = true; chordTile.setAttribute('aria-expanded', 'false'); };
  document.querySelectorAll('.tile[data-src]').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.src;
    if(k === 'pdf') $('filePdf').click();
    else if(k === 'gp') $('fileGp').click();
    else if(k === 'mp3'){ if(hasMp3()) go('mp3'); else $('fileMp3').click(); }
    else {
      const open = $('chordBox').hidden;
      $('chordBox').hidden = !open; b.setAttribute('aria-expanded', String(open));
      if(open){ $('chordText').focus(); $('chordBox').scrollIntoView({block: 'nearest'}); }
    }
  }));
  ['filePdf', 'fileGp', 'fileMp3'].forEach(id => $(id).addEventListener('change', e => { const fs = [...e.target.files]; e.target.value = ''; addFiles(fs); }));
  $('chordOk').addEventListener('click', () => {
    const text = $('chordText').value;
    if(!text.trim()){ $('chordText').focus(); return; }
    if(addText(text, 'Akkorde', false)){ $('chordText').value = ''; closeChords(); }
  });
  $('chordNo').addEventListener('click', () => { $('chordText').value = ''; closeChords(); chordTile.focus(); });

  // Ziehen und Ablegen: auf jedem Bildschirm
  let depth = 0;
  const hasFiles = e => e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
  document.addEventListener('dragenter', e => { if(!hasFiles(e)) return; e.preventDefault(); depth++; document.body.classList.add('dragging'); $('s-quelle').classList.add('hover'); });
  document.addEventListener('dragover', e => { if(!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
  document.addEventListener('dragleave', e => { if(!hasFiles(e)) return; if(--depth <= 0){ depth = 0; document.body.classList.remove('dragging'); $('s-quelle').classList.remove('hover'); } });
  document.addEventListener('drop', e => {
    if(!hasFiles(e)) return;
    e.preventDefault(); depth = 0; document.body.classList.remove('dragging'); $('s-quelle').classList.remove('hover');
    addFiles(e.dataTransfer.files);
  });

  on('state', quelleInfo);
  on('tracks', quelleInfo);
  on('screen', name => { if(name === 'quelle'){ quelleInfo(); closeChords(); } });
}
