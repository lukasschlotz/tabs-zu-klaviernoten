/* Bildschirm Songliste (Start) */
import { songName, whenText } from '../kern/index.js';
import { $, escH, setStatus, on, ICON } from './basis.js';
import { app } from './zustand.js';
import { store, saveNow, openSong, newSong, deleteSong, renameSong, sendSong, saveAll, importBackup } from './speicher.js';
import { go } from './navigation.js';

const SRC = {pdf: 'PDF', gp: 'Guitar Pro', chords: 'Akkorde', text: 'Text-Tab', notes: 'MP3'};
let menuOpen = null;

function sources(st){
  const kinds = [...new Set(st.t.map(t => t.kind === 'chords' && t.draft ? 'notes' : t.kind))];
  const draft = st.t.some(t => t.draft);
  return kinds.map(k => `<span class="badge">${SRC[k] || k}</span>`).join('') + (draft ? '<span class="badge draft">Rohentwurf</span>' : '');
}
export function renderSongs(){
  if(!store.lib) return;
  const now = Date.now(), list = store.lib.songs.slice().sort((a, b) => b.changed - a.changed);
  const box = $('songList');
  if(!list.length){
    box.innerHTML = `<div class="leer"><b>Noch keine Songs.</b><span class="mute">Mit „Neuer Song“ geht es los. Als Quelle geht:</span><ul>
      <li>ein Tab-PDF, etwa von Ultimate Guitar („Drucken“ → als PDF sichern),</li><li>eine Guitar-Pro-Datei,</li>
      <li>ein Akkord-Sheet zum Einfügen,</li><li>eine MP3: daraus erkennt die Seite Akkorde und Basslinie.</li></ul>
      <span class="mute">Eine Song-Datei von jemand anderem? „Song-Datei öffnen“.</span></div>`;
  } else box.innerHTML = list.map(x => {
    const nm = escH(songName(x.state)), id = escH(x.id), open = menuOpen === x.id;
    return `<article class="song" data-id="${id}">
      <div class="song-row">
        <button type="button" class="song-open" data-k="open"><span class="song-name">${nm}</span><span class="song-srcs">${sources(x.state)}</span><span class="song-when">${escH(whenText(x.changed, now))}</span></button>
        <button type="button" class="song-more" data-k="more" aria-expanded="${open}" aria-controls="m-${id}" aria-label="Mehr zu „${nm}“">${ICON.dots}</button>
      </div>
      <div class="song-menu" id="m-${id}"${open ? '' : ' hidden'}>
        <label class="feld">Name<input type="text" value="${escH((x.state.s.title || '').trim())}" placeholder="Ohne Titel" data-k="name" autocomplete="off"></label>
        <button type="button" data-k="rename">Umbenennen</button>
        <button type="button" data-k="file">Als Datei sichern</button>
        <button type="button" class="danger" data-k="del">Löschen</button>
      </div>
    </article>`;
  }).join('');
  const n = store.lib.songs.length;
  $('songInfo').textContent = !store.canStore ? 'Dieser Browser erlaubt hier kein Speichern: Die Songs gehen beim Schließen verloren. Vorher „Alle Songs als Datei sichern“.'
    : `Läuft komplett im Browser, nichts wird hochgeladen. ${n ? `${n} ${n === 1 ? 'Song' : 'Songs'} auf diesem Gerät.` : 'Songs bleiben auf diesem Gerät.'}`;
  $('songSave').hidden = !n;
}
function ask(menu, html, okText, onOk){
  menu.querySelectorAll('.frage').forEach(e => e.remove());
  const p = document.createElement('div'); p.className = 'frage card row'; p.setAttribute('role', 'alertdialog');
  p.innerHTML = `<p>${html}</p><button type="button" class="pri danger" data-q="ok">${okText}</button><button type="button" data-q="no">Abbrechen</button>`;
  menu.appendChild(p);
  p.querySelector('[data-q=ok]').addEventListener('click', onOk);
  p.querySelector('[data-q=no]').addEventListener('click', () => p.remove());
  p.querySelector('[data-q=no]').focus();
}

export function initSongliste(){
  $('songNew').addEventListener('click', () => { newSong(); go('quelle'); setTimeout(() => $('title').focus(), 50); });
  $('songLoad').addEventListener('click', () => $('songFile').click());
  $('songFile').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = '';
    if(!f) return;
    const r = await importBackup(f);
    renderSongs();
    if(r.open && !r.err && openSong(r.open)){ go('noten'); setStatus(r.msg); }
    else setStatus(r.msg, r.err);
  });
  $('songSave').addEventListener('click', () => saveAll());
  $('songList').addEventListener('click', e => {
    const b = e.target.closest('[data-k]'), art = e.target.closest('.song'); if(!b || !art) return;
    const id = art.dataset.id, k = b.dataset.k, menu = art.querySelector('.song-menu');
    if(k === 'open'){
      const x = store.lib.songs.find(s => s.id === id); if(!x) return;
      openSong(id); go(x.state.t.length ? 'noten' : 'quelle');
    } else if(k === 'more'){
      menuOpen = menuOpen === id ? null : id; renderSongs();
      if(menuOpen) $('m-' + id).querySelector('input').focus();
    } else if(k === 'rename'){
      const v = menu.querySelector('[data-k=name]').value.trim();
      renameSong(id, v); menuOpen = null; renderSongs(); setStatus(v ? `Umbenannt in „${v}“.` : 'Name entfernt.');
    } else if(k === 'file') sendSong(id);
    else if(k === 'del'){
      const x = store.lib.songs.find(s => s.id === id);
      ask(menu, `„${escH(songName(x.state))}“ wirklich löschen? Das lässt sich nicht rückgängig machen, außer aus einer gesicherten Datei.`, 'Löschen', () => {
        const name = deleteSong(id); menuOpen = null; renderSongs(); setStatus(`„${name}“ gelöscht.`);
      });
    }
  });
  $('songList').addEventListener('keydown', e => {
    if(e.key === 'Enter' && e.target.dataset.k === 'name'){ e.preventDefault(); e.target.closest('.song-menu').querySelector('[data-k=rename]').click(); }
    if(e.key === 'Escape' && menuOpen){ const id = menuOpen; menuOpen = null; renderSongs(); const b = document.querySelector(`.song[data-id="${id}"] [data-k=more]`); if(b) b.focus(); }
  });
  on('screen', name => { if(name === 'liste'){ if(app.opened) saveNow(); renderSongs(); } });
  on('saved', () => { if(!$('s-liste').hidden) renderSongs(); });
}
