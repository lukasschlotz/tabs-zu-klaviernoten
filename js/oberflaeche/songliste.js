/* Bildschirm Songliste (Start): Ordner, Songs, Suche */
import { songName, whenText, byName, folderPath, folderTree, folderAndBelow, findSongs } from '../kern/index.js';
import { $, escH, setStatus, on, ICON } from './basis.js';
import { app } from './zustand.js';
import { store, saveNow, openSong, newSong, deleteSong, renameSong, sendSong, saveAll, importBackup,
  setDir, setSort, createFolder, renameFolder, moveFolder, deleteFolder, moveSong, folderName } from './speicher.js';
import { go } from './navigation.js';
import { shared, syncText } from './gemeinsam.js';

const SRC = {pdf: 'PDF', gp: 'Guitar Pro', chords: 'Akkorde', text: 'Text-Tab'};
const FOLDER_IC = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/></svg>';
const BACK_IC = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>';
let menuOpen = null, query = '', folderForm = false;

function sources(st){
  const kinds = [...new Set(st.t.map(t => t.kind))];
  return kinds.map(k => `<span class="badge">${SRC[k] || k}</span>`).join('');
}
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/* Auswahl „Ordner“: oben plus alle Ordner eingerückt; skip: Ordner, die nicht in Frage kommen */
function folderOptions(sel, skip){
  return `<option value=""${sel ? '' : ' selected'}>Alle Songs (oben)</option>` + folderTree(store.lib.folders).filter(x => !(skip && skip.has(x.f.id)))
    .map(x => `<option value="${escH(x.f.id)}"${x.f.id === sel ? ' selected' : ''}>${'   '.repeat(x.depth + 1)}${escH(x.f.name)}</option>`).join('');
}
function songHtml(x, now, showPath){
  const nm = escH(songName(x.state)), id = escH(x.id), open = menuOpen === x.id;
  const path = showPath && x.folder ? `<span class="song-path">in ${escH(folderPath(store.lib.folders, x.folder).map(f => f.name).join(' › '))}</span>` : '';
  return `<article class="song" data-id="${id}">
    <div class="song-row">
      <button type="button" class="song-open" data-k="open"><span class="song-name">${nm}${path}</span><span class="song-srcs">${sources(x.state)}</span><span class="song-when">${escH(whenText(x.changed, now))}</span></button>
      <button type="button" class="song-more" data-k="more" aria-expanded="${open}" aria-controls="m-${id}" aria-label="Mehr zu „${nm}“">${ICON.dots}</button>
    </div>
    <div class="song-menu" id="m-${id}"${open ? '' : ' hidden'}>
      <label class="feld">Name<input type="text" value="${escH((x.state.s.title || '').trim())}" placeholder="Ohne Titel" data-k="name" autocomplete="off"></label>
      <button type="button" data-k="rename">Umbenennen</button>
      ${store.lib.folders.length ? `<label class="feld">Ordner<select data-k="move">${folderOptions(x.folder || '')}</select></label>` : ''}
      <button type="button" data-k="file">Als Datei sichern</button>
      <button type="button" class="danger" data-k="del">Löschen</button>
    </div>
  </article>`;
}
function folderHtml(f){
  const below = folderAndBelow(store.lib.folders, f.id), id = escH(f.id), key = 'F:' + f.id, open = menuOpen === key, nm = escH(f.name);
  const nSongs = store.lib.songs.filter(x => below.has(x.folder)).length, nDirs = store.lib.folders.filter(x => x.parent === f.id).length;
  const what = [nSongs || !nDirs ? plural(nSongs, 'Song', 'Songs') : '', nDirs ? plural(nDirs, 'Ordner', 'Ordner') : ''].filter(Boolean).join(' · ');
  return `<article class="song folder" data-fid="${id}">
    <div class="song-row">
      <button type="button" class="song-open" data-k="fopen"><span class="fold-ic">${FOLDER_IC}</span><span class="song-name">${nm}</span><span class="song-when">${what}</span></button>
      <button type="button" class="song-more" data-k="fmore" aria-expanded="${open}" aria-controls="mf-${id}" aria-label="Mehr zum Ordner „${nm}“">${ICON.dots}</button>
    </div>
    <div class="song-menu" id="mf-${id}"${open ? '' : ' hidden'}>
      <label class="feld">Name<input type="text" value="${nm}" data-k="fname" autocomplete="off"></label>
      <button type="button" data-k="frename">Umbenennen</button>
      <label class="feld">Liegt in<select data-k="fmove">${folderOptions(f.parent, below)}</select></label>
      <button type="button" class="danger" data-k="fdel">Ordner löschen</button>
    </div>
  </article>`;
}
function pathHtml(){
  const dir = store.lib.dir, path = folderPath(store.lib.folders, dir);
  if(!dir) return '';
  const up = path.length > 1 ? path[path.length - 2].id : '';
  return `<button type="button" class="small pfad-hoch" data-dir="${escH(up)}">${BACK_IC}${escH(up ? path[path.length - 2].name : 'Alle Songs')}</button>` + (path.length < 2 ? '' : `
    <span class="pfad-weg"><button type="button" class="link" data-dir="">Alle Songs</button>${path.slice(0, -1).map(f => ` › <button type="button" class="link" data-dir="${escH(f.id)}">${escH(f.name)}</button>`).join('')} › <b>${escH(path[path.length - 1].name)}</b></span>`);
}
export function renderSongs(){
  if(!store.lib) return;
  const now = Date.now(), dir = store.lib.dir, box = $('songList');
  const sort = store.lib.sort === 'recent' ? (a, b) => b.changed - a.changed : (a, b) => byName(songName(a.state), songName(b.state)) || b.changed - a.changed;
  $('h-liste').textContent = dir ? folderName(dir) : 'Deine Songs';
  $('listeIntro').hidden = !!dir;
  $('songPath').innerHTML = pathHtml(); $('songPath').hidden = !dir;
  document.querySelectorAll('#songSort [data-sort]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.sort === (store.lib.sort || 'name'))));
  $('folderNew').hidden = !folderForm;
  $('folderNewHint').textContent = dir ? `Der Ordner kommt in „${folderName(dir)}“.` : 'Der Ordner kommt nach oben in „Alle Songs“.';
  if(!store.lib.songs.length && !store.lib.folders.length){
    box.innerHTML = `<div class="leer"><b>Noch keine Songs.</b><span class="mute">Mit „Neuer Song“ geht es los. Als Quelle geht:</span><ul>
      <li>ein Tab-PDF, etwa von Ultimate Guitar („Drucken“ → als PDF sichern), am besten eins je Instrument,</li><li>eine Guitar-Pro-Datei: Jedes Instrument darin wird eine eigene Spur,</li>
      <li>ein Akkord-Sheet zum Einfügen.</li></ul>
      <span class="mute">Mit „Neuer Ordner“ lassen sich Songs sortieren, etwa nach Setlist. Eine Song-Datei von jemand anderem? „Song-Datei öffnen“.</span></div>`;
  } else if(query.trim()){
    const hits = findSongs(store.lib.songs, query).sort(sort);
    box.innerHTML = `<p class="mute treffer" role="status">${hits.length ? plural(hits.length, 'Treffer', 'Treffer') + ' in allen Ordnern' : 'Kein Song gefunden.'}</p>` + hits.map(x => songHtml(x, now, true)).join('');
  } else {
    const dirs = store.lib.folders.filter(f => f.parent === dir).sort((a, b) => byName(a.name, b.name));
    const list = store.lib.songs.filter(x => (x.folder || '') === dir).sort(sort);
    box.innerHTML = dirs.map(folderHtml).join('') + list.map(x => songHtml(x, now)).join('') + (dirs.length || list.length ? ''
      : `<div class="leer"><b>Der Ordner ist leer.</b><span class="mute">„Neuer Song“ legt hier einen Song an. Vorhandene Songs kommen über ihr Menü (⋯) → „Ordner“ hierher.</span></div>`);
  }
  showInfo();
}
/* Zeile unter der Liste: wo die Songs liegen, Stand des Abgleichs */
function showInfo(){
  const n = store.lib.songs.length;
  $('songInfo').textContent = !store.canStore ? 'Dieser Browser erlaubt hier kein Speichern: Die Songs gehen beim Schließen verloren. Vorher „Alle Songs als Datei sichern“.'
    : shared() ? `${n ? plural(n, 'Song', 'Songs') + ', g' : 'G'}emeinsamer Speicher ${shared().repo}. ${syncText()}`
    : `Läuft komplett im Browser, nichts wird hochgeladen. ${n ? `${plural(n, 'Song', 'Songs')} auf diesem Gerät.` : 'Songs bleiben auf diesem Gerät.'}`;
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
function openDir(id){
  setDir(id); menuOpen = null; query = ''; $('songSearch').value = ''; folderForm = false;
  renderSongs(); window.scrollTo(0, 0); $('h-liste').focus();
}
function closeFolderForm(){ folderForm = false; $('folderName').value = ''; renderSongs(); }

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
  $('folderAdd').addEventListener('click', () => { folderForm = !folderForm; renderSongs(); if(folderForm) $('folderName').focus(); });
  $('folderOk').addEventListener('click', () => {
    const f = createFolder($('folderName').value, store.lib.dir); closeFolderForm();
    setStatus(`Ordner „${f.name}“ angelegt.`);
  });
  $('folderNo').addEventListener('click', closeFolderForm);
  $('folderName').addEventListener('keydown', e => {
    if(e.key === 'Enter'){ e.preventDefault(); $('folderOk').click(); }
    if(e.key === 'Escape'){ e.preventDefault(); closeFolderForm(); $('folderAdd').focus(); }
  });
  $('songSearch').addEventListener('input', e => { query = e.target.value; menuOpen = null; renderSongs(); });
  $('songSort').addEventListener('click', e => { const b = e.target.closest('[data-sort]'); if(b){ setSort(b.dataset.sort); renderSongs(); } });
  $('songPath').addEventListener('click', e => { const b = e.target.closest('[data-dir]'); if(b) openDir(b.dataset.dir); });
  $('songList').addEventListener('click', e => {
    const b = e.target.closest('[data-k]'); if(!b || b.tagName === 'SELECT' || b.tagName === 'INPUT') return;
    const k = b.dataset.k, fol = e.target.closest('.folder'), art = e.target.closest('.song');
    if(fol){
      const fid = fol.dataset.fid, menu = fol.querySelector('.song-menu');
      if(k === 'fopen') openDir(fid);
      else if(k === 'fmore'){ menuOpen = menuOpen === 'F:' + fid ? null : 'F:' + fid; renderSongs(); if(menuOpen) $('mf-' + fid).querySelector('input').focus(); }
      else if(k === 'frename'){
        const v = menu.querySelector('[data-k=fname]').value;
        if(renameFolder(fid, v)){ menuOpen = null; renderSongs(); setStatus(`Ordner heißt jetzt „${folderName(fid)}“.`); }
      } else if(k === 'fdel'){
        const f = store.lib.folders.find(x => x.id === fid), n = store.lib.songs.filter(x => x.folder === fid).length + store.lib.folders.filter(x => x.parent === fid).length;
        ask(menu, `Ordner „${escH(f.name)}“ löschen? ${n ? `Was darin liegt (${plural(n, 'Eintrag', 'Einträge')}), kommt nach „${escH(folderName(f.parent))}“. Gelöscht wird kein Song.` : 'Er ist leer.'}`, 'Ordner löschen', () => {
          deleteFolder(fid); menuOpen = null; renderSongs(); setStatus(`Ordner „${f.name}“ gelöscht.`);
        });
      }
      return;
    }
    if(!art) return;
    const id = art.dataset.id, menu = art.querySelector('.song-menu');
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
  $('songList').addEventListener('change', e => {
    const k = e.target.dataset.k;
    if(k === 'move'){
      const id = e.target.closest('.song').dataset.id, x = store.lib.songs.find(s => s.id === id);
      if(moveSong(id, e.target.value)){ menuOpen = null; renderSongs(); setStatus(`„${songName(x.state)}“ liegt jetzt in „${folderName(e.target.value)}“.`); }
    } else if(k === 'fmove'){
      const fid = e.target.closest('.folder').dataset.fid;
      if(moveFolder(fid, e.target.value)){ menuOpen = null; renderSongs(); setStatus(`Ordner „${folderName(fid)}“ liegt jetzt in „${folderName(e.target.value)}“.`); }
    }
  });
  $('songList').addEventListener('keydown', e => {
    if(e.key === 'Enter' && e.target.dataset.k === 'name'){ e.preventDefault(); e.target.closest('.song-menu').querySelector('[data-k=rename]').click(); }
    if(e.key === 'Enter' && e.target.dataset.k === 'fname'){ e.preventDefault(); e.target.closest('.song-menu').querySelector('[data-k=frename]').click(); }
    if(e.key === 'Escape' && menuOpen){
      const m = menuOpen; menuOpen = null; renderSongs();
      const b = m.startsWith('F:') ? document.querySelector(`.folder[data-fid="${m.slice(2)}"] [data-k=fmore]`) : document.querySelector(`.song[data-id="${m}"] [data-k=more]`);
      if(b) b.focus();
    }
  });
  on('screen', name => { if(name === 'liste'){ if(app.opened) saveNow(); renderSongs(); } });
  on('saved', () => { if(!$('s-liste').hidden) renderSongs(); });
  // Nach einem Abgleich die Liste nur neu bauen, wenn er etwas geändert hat und kein Menü offen ist: sonst ginge ein Name verloren,
  // der gerade getippt wird
  on('synced', changed => { if($('s-liste').hidden) return; if(changed && !menuOpen) renderSongs(); else showInfo(); });
}
