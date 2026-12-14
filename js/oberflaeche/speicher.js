/* Songliste im Browser (tabklavier.songs), Sicherungsdatei und Song-Datei */
import { readLib, migrateLegacy, normState, songName, makeBackup, readBackup, mergeSongs, fileId, b64dec,
  fixFolders, withFolder, folderPath, folderAndBelow, removeFolder, mergeFolders } from '../kern/index.js';
import { $, setStatus, statusText, emit, sendFile, fileBaseName } from './basis.js';
import { app, getState, setState, render } from './zustand.js';
import { gcFiles, storeBytes, filesFor, loadFiles } from './dateien.js';

const SONGS_KEY = 'tabklavier.songs', OLD_KEY = 'tabklavier.v1';
const NEW_SONG_RESET = ['time', 'rhythm', 'key', 'transpose', 'cpb'];   // gehören zum Song; alles andere übernimmt ein neuer Song
export const store = {lib: null, canStore: true};
let saveT = null;

export function newSongId(){ return 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function readStore(){ try { return readLib(localStorage.getItem(SONGS_KEY)); } catch (e) { return null; } }
function writeStore(){ try { localStorage.setItem(SONGS_KEY, JSON.stringify(store.lib)); return true; } catch (e) { return false; } }
// Änderungen aus anderen Fenstern nicht überschreiben
function fresh(){ const f = readStore(); if(f){ store.lib.songs = f.songs; store.lib.folders = f.folders; store.lib.gone = f.gone; if(!f.folders.some(x => x.id === store.lib.dir)) store.lib.dir = ''; } }
/* Songliste aus dem Speicher neu lesen (Änderung in einem anderen Fenster) */
export function refresh(){ if(store.lib) fresh(); }
export const songs = () => store.lib ? store.lib.songs : [];
export const curSong = () => store.lib && store.lib.songs.find(x => x.id === store.lib.cur);
const isBlank = st => !(st.s.title || '').trim() && !st.t.length;

export function save(){ clearTimeout(saveT); saveT = setTimeout(saveNow, 400); }
export function saveNow(){
  clearTimeout(saveT);
  // Nur einen offenen Song speichern: Nach dem Start ist keiner offen, die Eingaben sind dann leer und dürfen den
  // zuletzt bearbeiteten Song (store.lib.cur) nicht überschreiben
  if(!store.lib || !store.lib.cur || !app.opened) return;
  fresh();
  const st = normState(getState()), i = store.lib.songs.findIndex(x => x.id === store.lib.cur);
  if(i < 0 && isBlank(st)) return;   // ein neuer, noch leerer Song kommt erst in die Liste, wenn etwas drin ist
  if(i >= 0 && JSON.stringify(store.lib.songs[i].state) === JSON.stringify(st)) return;
  // Der Ordner bleibt; ein neuer Song kommt in den Ordner, der beim Anlegen offen war
  const folder = i >= 0 ? store.lib.songs[i].folder : store.lib.folders.some(f => f.id === app.newFolder) ? app.newFolder : '';
  const entry = withFolder({id: store.lib.cur, changed: Date.now(), state: st}, folder);
  if(i < 0) store.lib.songs.push(entry); else store.lib.songs[i] = entry;
  if(writeStore()) gcFiles(store.lib.songs);
  else if(store.canStore){ gcFiles(store.lib.songs); if(!writeStore()) setStatus('Der Speicher des Browsers ist voll. Bitte alte Songs löschen oder mit „Alle Songs als Datei sichern“ wegsichern.', true); }
  emit('saved');
}
/* Beim Start: Songliste lesen, alten Einzelstand übernehmen. Öffnet noch keinen Song. */
export function restore(){
  try { localStorage.setItem('tabklavier.test', '1'); localStorage.removeItem('tabklavier.test'); } catch (e) { store.canStore = false; }
  let lib = readStore();
  if(!lib){
    let old = null; try { old = localStorage.getItem(OLD_KEY); } catch (e) {}
    lib = migrateLegacy(old, Date.now(), newSongId());
    if(lib && writeLib(lib)) try { localStorage.removeItem(OLD_KEY); } catch (e) {}
  }
  store.lib = lib || {v: 1, cur: null, songs: [], folders: [], dir: '', sort: 'name', gone: {s: {}, f: {}}};
}
function writeLib(lib){ store.lib = lib; return writeStore(); }

/* Einen Zustand als offenen Song zeigen; Dateien (PDF, Guitar Pro) werden danach im Hintergrund gelesen */
export function showSong(st, msg){
  emit('beforeOpen');
  setState(st); render();
  if(msg) setStatus(msg);
  loadFiles().then(changed => {
    if(/^(Lade|Lese) /.test(statusText())) setStatus(msg || '');   // „Lade PDF-Leser …“ nicht stehen lassen
    if(changed){ emit('tracks'); render(); }
  });
}
export function openSong(id){
  if(store.lib.cur !== id) saveNow();
  const x = store.lib.songs.find(s => s.id === id); if(!x) return false;
  if(store.lib.cur !== id || !app.opened){ store.lib.cur = id; writeStore(); showSong(x.state); }
  app.opened = true;
  return true;
}
export function newSong(){
  if(app.opened) saveNow();
  const s = Object.assign({}, app.opened ? getState().s : {}, {title: '', bpm: ''}); NEW_SONG_RESET.forEach(k => delete s[k]);
  store.lib.cur = newSongId(); app.newFolder = store.lib.dir; writeStore();
  showSong({s, t: []});
  app.opened = true;
}
/* Neuen Song mit fertigem Zustand anlegen (geteilter Link, Song-Datei) */
export function addSong(st, msg){
  if(app.opened) saveNow();
  store.lib.cur = newSongId(); app.newFolder = store.lib.dir;
  showSong(st, msg);
  app.opened = true;
  saveNow();
}
export function deleteSong(id){
  clearTimeout(saveT);
  fresh();
  const gone = store.lib.songs.find(x => x.id === id);
  store.lib.songs = store.lib.songs.filter(x => x.id !== id);
  if(gone) store.lib.gone.s[id] = Date.now();   // Löschmarke für den gemeinsamen Speicher
  if(store.lib.cur === id){ store.lib.cur = null; app.opened = false; emit('beforeOpen'); }
  writeStore(); gcFiles(store.lib.songs); emit('saved');
  return gone ? songName(gone.state) : 'Song';
}
export function renameSong(id, title){
  if(store.lib.cur === id && app.opened){ $('title').value = title; saveNow(); emit('title'); return; }
  fresh();
  const x = store.lib.songs.find(s => s.id === id); if(!x) return;
  x.state = Object.assign({}, x.state, {s: Object.assign({}, x.state.s, {title})}); x.changed = Date.now();
  writeStore(); emit('saved');
}

/* ---------- Ordner ---------- */
export function newFolderId(){ return 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
const cleanName = v => String(v || '').replace(/\s+/g, ' ').trim().slice(0, 80);
export function setDir(id){ store.lib.dir = store.lib.folders.some(f => f.id === id) ? id : ''; writeStore(); }
export function setSort(v){ store.lib.sort = v === 'recent' ? 'recent' : 'name'; writeStore(); }
export function createFolder(name, parent){
  fresh();
  const f = {id: newFolderId(), name: cleanName(name) || 'Neuer Ordner', parent: store.lib.folders.some(x => x.id === parent) ? parent : '', changed: Date.now()};
  store.lib.folders.push(f); writeStore(); emit('saved');
  return f;
}
export function renameFolder(id, name){
  fresh();
  const f = store.lib.folders.find(x => x.id === id), v = cleanName(name); if(!f || !v) return false;
  f.name = v; f.changed = Date.now(); writeStore(); emit('saved');
  return true;
}
/* Ordner verschieben; nicht in sich selbst oder einen eigenen Unterordner */
export function moveFolder(id, parent){
  fresh();
  const f = store.lib.folders.find(x => x.id === id); if(!f) return false;
  if(parent && (folderAndBelow(store.lib.folders, id).has(parent) || !store.lib.folders.some(x => x.id === parent))) return false;
  f.parent = parent || ''; f.changed = Date.now(); writeStore(); emit('saved');
  return true;
}
export function deleteFolder(id){
  fresh();
  const now = Date.now(), r = removeFolder(store.lib.folders, store.lib.songs, id, now);
  if(r.folders.length < store.lib.folders.length) store.lib.gone.f[id] = now;
  store.lib.folders = r.folders; store.lib.songs = r.songs;
  if(!store.lib.folders.some(f => f.id === store.lib.dir)) store.lib.dir = '';
  writeStore(); emit('saved');
}
export function moveSong(id, folder){
  if(store.lib.cur === id && app.opened) saveNow();
  fresh();
  const i = store.lib.songs.findIndex(x => x.id === id); if(i < 0) return false;
  const to = store.lib.folders.some(f => f.id === folder) ? folder : '';
  if((store.lib.songs[i].folder || '') === to) return false;
  store.lib.songs[i] = Object.assign(withFolder(store.lib.songs[i], to), {changed: Date.now()});
  writeStore(); emit('saved');
  return true;
}
export const folderName = id => { const f = store.lib.folders.find(x => x.id === id); return f ? f.name : 'Alle Songs'; };

/* ---------- Gemeinsamer Speicher (gemeinsam.js) ---------- */
/* Songs, Ordner und Löschmarken frisch aus dem Speicher */
export function sharedLocal(){ fresh(); return {songs: store.lib.songs, folders: store.lib.folders, gone: store.lib.gone}; }
/* Zusammengeführten Stand übernehmen; läuft direkt nach sharedLocal, ohne Pause dazwischen */
export function applyShared(m){
  store.lib.songs = m.songs; store.lib.folders = m.folders; store.lib.gone = m.gone;
  if(!m.folders.some(f => f.id === store.lib.dir)) store.lib.dir = '';
  if(!writeStore() && store.canStore) setStatus('Der Speicher des Browsers ist voll. Bitte alte Songs löschen.', true);
  gcFiles(store.lib.songs);
}

/* ---------- Sicherungsdatei und Song-Datei (dasselbe Format) ---------- */
export async function saveAll(){
  if(app.opened) saveNow();
  if(!store.lib.songs.length){ setStatus('Noch keine Songs zum Sichern.', true); return; }
  const data = JSON.stringify(makeBackup(store.lib.songs, await filesFor(store.lib.songs), Date.now(), store.lib.folders));
  const d = new Date(), p = v => String(v).padStart(2, '0');
  const r = await sendFile(`klaviernoten-songs-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`, data, 'application/json');
  if(r !== 'aborted') setStatus(`${store.lib.songs.length} ${store.lib.songs.length === 1 ? 'Song' : 'Songs'} gesichert. Mit „Song-Datei öffnen“ lässt sich die Datei wieder einlesen, auch auf einem anderen Gerät.`);
}
export async function sendSong(id){
  if(store.lib.cur === id && app.opened) saveNow();
  const x = store.lib.songs.find(s => s.id === id);
  if(!x){ setStatus('Der Song ist noch leer: erst eine Quelle wählen.', true); return; }
  const data = JSON.stringify(makeBackup([x], await filesFor([x]), Date.now(), folderPath(store.lib.folders, x.folder)));   // mit dem Weg zu seinem Ordner
  const r = await sendFile(fileBaseName(songName(x.state), 'song') + '.json', data, 'application/json');
  if(r === 'shared') setStatus('Song-Datei geteilt. Auf dem anderen Gerät in der Songliste „Song-Datei öffnen“ wählen.');
  else if(r === 'saved') setStatus('Song-Datei gespeichert. Auf dem anderen Gerät in der Songliste „Song-Datei öffnen“ wählen.');
}
/* Sicherung oder Song-Datei einlesen. Liefert {msg, err, open}: open ist die Kennung, wenn es genau ein Song war. */
export async function importBackup(f){
  try {
    let d; try { d = JSON.parse(await f.text()); } catch (e) { throw new Error('Die Datei ist kein gültiges JSON.'); }
    const b = readBackup(d);
    let lost = 0;
    for(const id of Object.keys(b.files)){ try { const bytes = b64dec(b.files[id]); if(fileId(bytes) !== id || !(await storeBytes(id, bytes))) lost++; } catch (e) { lost++; } }
    // ab hier ohne Pause bis zum Speichern
    if(app.opened) saveNow();
    fresh();
    const cur = store.lib.songs.find(x => x.id === store.lib.cur), before = cur && JSON.stringify(cur.state);
    const had = new Set(store.lib.songs.map(x => x.id));
    store.lib.folders = mergeFolders(store.lib.folders, b.folders);
    const m = mergeSongs(store.lib.songs, b.songs);
    // Neue Songs ohne Ordner kommen in den Ordner, der gerade offen ist
    store.lib.songs = fixFolders(m.songs, store.lib.folders).map(x => had.has(x.id) || x.folder || !store.lib.dir ? x : withFolder(x, store.lib.dir));
    if(!writeStore() && store.canStore) throw new Error('Der Speicher des Browsers ist voll.');
    gcFiles(store.lib.songs); emit('saved');
    // Der offene Song wurde durch eine neuere Fassung ersetzt: neu zeigen
    const now = store.lib.songs.find(x => x.id === store.lib.cur);
    if(app.opened && now && JSON.stringify(now.state) !== before) showSong(now.state);
    const lostMsg = lost ? ` ${lost} ${lost === 1 ? 'Datei passte' : 'Dateien passten'} nicht in den Speicher und ${lost === 1 ? 'muss' : 'müssen'} neu geladen werden.` : '';
    if(b.songs.length === 1){
      const nm = songName(b.songs[0].state);
      return {msg: (m.added ? `„${nm}“ ist jetzt in deiner Songliste.` : m.updated ? `„${nm}“ auf die neuere Fassung aktualisiert.` : `„${nm}“ war schon in deiner Songliste.`) + lostMsg, open: b.songs[0].id};
    }
    return {msg: `${f.name} geladen: ${m.added} neu, ${m.updated} aktualisiert, ${m.kept} schon vorhanden.` + lostMsg};
  } catch (e) { return {msg: `${f.name}: ${e && e.message || e}`, err: true}; }
}
