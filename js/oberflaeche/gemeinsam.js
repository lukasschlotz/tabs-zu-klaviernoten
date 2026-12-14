/* Gemeinsamer Speicher: Songs, Ordner und Dateien mit einem privaten GitHub-Repo abgleichen (Bildschirm #gemeinsam).
   Der Zugang (Repo und Zugangsschlüssel) liegt nur auf diesem Gerät (tabklavier.gemeinsam) und geht nur an api.github.com. */
import { ghClient, syncShared, packAccess, unpackAccess, REPO_RX, TOKEN_RX, SHARED_DIR, sharedFileNames, fileRefs, whenText, songName } from '../kern/index.js';
import { $, escH, setStatus, on, emit } from './basis.js';
import { app, render } from './zustand.js';
import { store, saveNow, sharedLocal, applyShared, showSong } from './speicher.js';
import { fileB64, hasLocalFile, storeBytes, setRemoteSource, loadFiles } from './dateien.js';

const CONF_KEY = 'tabklavier.gemeinsam';
const sync = {conf: null, busy: false, again: false, state: 'aus', err: '', remoteFiles: null, pending: null, timer: null, loading: false};

function readConf(){
  try {
    const d = JSON.parse(localStorage.getItem(CONF_KEY) || 'null');
    return d && REPO_RX.test(d.repo) && TOKEN_RX.test(d.token) ? {repo: d.repo, token: d.token, last: +d.last || 0} : null;
  } catch (e) { return null; }
}
function writeConf(){ try { if(sync.conf) localStorage.setItem(CONF_KEY, JSON.stringify(sync.conf)); else localStorage.removeItem(CONF_KEY); } catch (e) {} }
const client = () => ghClient((u, o) => fetch(u, o), sync.conf.repo, sync.conf.token);
export const shared = () => sync.conf ? {repo: sync.conf.repo, last: sync.conf.last, state: sync.state, err: sync.err} : null;

/* Kurztext für die Songliste */
export function syncText(){
  if(!sync.conf) return '';
  if(sync.state === 'busy') return 'Gleicht ab …';
  if(sync.state === 'offline') return 'Offline: Abgleich, sobald wieder Internet da ist.';
  if(sync.state === 'fehler') return 'Abgleich gestört: ' + sync.err;
  return sync.conf.last ? `Gemeinsam abgeglichen ${whenText(sync.conf.last, Date.now())}.` : 'Gemeinsamer Speicher verbunden.';
}

/* ---------- Abgleich ---------- */
export async function syncNow(manual){
  if(!sync.conf) return;
  if(sync.busy){ sync.again = true; return; }
  sync.busy = true; sync.state = 'busy'; show();
  if(app.opened) saveNow();
  const cur = store.lib.cur, before = JSON.stringify((store.lib.songs.find(x => x.id === cur) || {}).state);
  try {
    const r = await syncShared(client(), {local: sharedLocal, save: applyShared, fileB64, now: () => Date.now()});
    sync.remoteFiles = r.remoteFiles; sync.conf.last = Date.now(); sync.state = 'ok'; sync.err = ''; writeConf();
    if(r.toLocal){
      const now = store.lib.songs.find(x => x.id === cur);
      if(app.opened && now && JSON.stringify(now.state) !== before){
        showSong(now.state, `„${songName(now.state)}“ wurde auf einem anderen Gerät geändert und ist jetzt auf dem neuen Stand.`);
        emit('title');
      }
    }
    if(manual){
      const s = r.stats, parts = [s.neu && `${s.neu} neu`, s.geaendert && `${s.geaendert} geändert`, s.weg && `${s.weg} gelöscht`].filter(Boolean);
      const files = r.up ? ` ${r.up} ${r.up === 1 ? 'Datei' : 'Dateien'} hochgeladen.` : '';
      setStatus(parts.length ? `Abgeglichen: ${parts.join(', ')}.${files}` : r.pushed ? `Abgeglichen: Deine Änderungen sind im gemeinsamen Speicher.${files}` : `Abgeglichen: Alles ist auf dem neuesten Stand.${files}`);
    }
    fetchFiles();
  } catch (e) {
    const was = sync.err;
    sync.state = e.code === 'offline' ? 'offline' : 'fehler'; sync.err = e.message || String(e);
    if(manual || (sync.state === 'fehler' && was !== sync.err)) setStatus(sync.err, true);
  } finally {
    sync.busy = false; show(); emit('synced');
    if(sync.again){ sync.again = false; setTimeout(() => syncNow(), 300); }
  }
}
// Nach Änderungen kurz warten, damit mehrere Schritte in einen Abgleich gehen
function soon(){ if(!sync.conf) return; clearTimeout(sync.timer); sync.timer = setTimeout(() => syncNow(), 2500); }

/* Dateien der Songs, die hier noch fehlen, im Hintergrund holen: dann gehen die Noten auch ohne Internet */
async function fetchFiles(){
  if(sync.loading || !sync.conf || !sync.remoteFiles) return;
  sync.loading = true;
  try {
    for(const id of fileRefs(store.lib.songs)){
      const name = sync.remoteFiles.get(id);
      if(!name || await hasLocalFile(id)) continue;
      const bytes = await client().getFile(SHARED_DIR + '/' + name);
      if(!bytes) continue;
      await storeBytes(id, bytes);
      // Der offene Song wartet auf genau diese Datei
      if(app.opened && app.tracks.some(t => t.missing && t.fileId === id)) loadFiles().then(ch => { if(ch){ emit('tracks'); render(); } });
    }
  } catch (e) {} finally { sync.loading = false; }
}

/* ---------- Verbinden, trennen, weitergeben ---------- */
async function connect(repo, token){
  repo = String(repo || '').trim().replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/\.git$/, '').replace(/\/+$/, '');
  token = String(token || '').trim();
  if(!REPO_RX.test(repo)) return fail('Das Repo bitte als „Name/Repo“ eintragen, so wie es in der Adresse bei GitHub steht, etwa „deinname/klaviernoten-daten“.');
  if(!TOKEN_RX.test(token)) return fail('Der Zugangsschlüssel sieht nicht richtig aus. Er beginnt meist mit „github_pat_“.');
  $('gmGo').disabled = true; setStatus('Verbinde mit GitHub …');
  try {
    const info = await ghClient((u, o) => fetch(u, o), repo, token).info();
    if(!info.private) return fail(`„${repo}“ ist öffentlich: Dann könnte jeder eure Songs und PDFs sehen. Bitte ein privates Repo nehmen.`);
    sync.conf = {repo: info.full_name || repo, token, last: 0}; sync.pending = null; writeConf();
    $('gmRepo').value = ''; $('gmToken').value = '';
    show();
    await syncNow(true);
  } catch (e) { fail(e.message || String(e)); }
  finally { $('gmGo').disabled = false; }
}
function fail(msg){ setStatus(msg, true); return false; }
function disconnect(){
  sync.conf = null; sync.state = 'aus'; sync.err = ''; sync.remoteFiles = null; writeConf(); show(); emit('synced');
  setStatus('Getrennt. Die Songs bleiben auf diesem Gerät, der gemeinsame Speicher bei GitHub bleibt, wie er ist.');
}
function accessLink(){ return location.origin + location.pathname + '#verbinden=' + packAccess(sync.conf.repo, sync.conf.token); }
async function passOn(){
  const url = accessLink();
  if(navigator.share){
    try { await navigator.share({title: 'Zugang: Tabs zu Klaviernoten', url}); setStatus('Zugang weitergegeben. Auf dem anderen Gerät den Link öffnen und „Verbinden“ tippen.'); return; }
    catch (e) { if(e && e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); setStatus('Zugangs-Link kopiert. Nur an euch selbst schicken und auf dem anderen Gerät öffnen.'); }
  catch (e) { setStatus('Kopieren ging nicht. Der Link steht unten im Feld.', true); $('gmLinkOut').hidden = false; $('gmLinkOut').value = url; $('gmLinkOut').select(); }
}

/* Zugangs-Link (#verbinden=…) beim Öffnen: nicht sofort verbinden, erst fragen. Liefert true, wenn einer da war. */
export function takeConnect(){
  if(!location.hash.startsWith('#verbinden=')) return false;
  sync.pending = unpackAccess(location.hash.slice(11));
  try { history.replaceState(null, '', location.pathname + location.search + '#gemeinsam'); } catch (e) {}   // Schlüssel nicht in der Adresse lassen
  if(!sync.pending) setStatus('Der Zugangs-Link ist unvollständig. Bitte noch einmal schicken lassen.', true);
  show();
  return true;
}

/* ---------- Bildschirm ---------- */
function show(){
  const c = sync.conf, p = sync.pending;
  const chip = $('syncChip');
  if(chip){ chip.dataset.state = c ? sync.state : 'aus'; $('syncChipText').textContent = c ? 'Gemeinsam' : 'Gemeinsam nutzen'; chip.title = c ? syncText() : ''; }
  if(!$('s-gemeinsam')) return;
  $('gmAn').hidden = !c; $('gmAus').hidden = !!c || !!p; $('gmFrage').hidden = !p;
  if(p){
    $('gmFrageText').innerHTML = `Mit dem gemeinsamen Speicher <b>${escH(p.repo)}</b> verbinden? Die Songs auf diesem Gerät kommen dann dazu, und ihr seht beide dieselben Songs und Ordner.`
      + (c && c.repo !== p.repo ? ` Die Verbindung zu <b>${escH(c.repo)}</b> wird dabei ersetzt.` : '');
  }
  if(c){
    $('gmRepoText').textContent = c.repo;
    $('gmState').textContent = syncText();
    $('gmState').classList.toggle('warn', sync.state === 'fehler');
    $('gmNow').disabled = sync.busy;
    $('gmOpen').href = 'https://github.com/' + c.repo;
  } else $('gmLinkOut').hidden = true;
}

export function initGemeinsam(){
  sync.conf = readConf();
  setRemoteSource(async id => {
    if(!sync.conf) return null;
    const name = (sync.remoteFiles && sync.remoteFiles.get(id)) || sharedFileNames(store.lib.songs).get(id);
    return name ? client().getFile(SHARED_DIR + '/' + name) : null;
  });
  $('gmGo').addEventListener('click', () => connect($('gmRepo').value, $('gmToken').value));
  $('gmToken').addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); $('gmGo').click(); } });
  $('gmJa').addEventListener('click', () => { const p = sync.pending; if(p) connect(p.repo, p.token); });
  $('gmNein').addEventListener('click', () => { sync.pending = null; show(); });
  $('gmNow').addEventListener('click', () => syncNow(true));
  $('gmPass').addEventListener('click', passOn);
  $('gmOff').addEventListener('click', () => {
    const b = $('gmOff');
    if(b.dataset.armed){ delete b.dataset.armed; b.textContent = 'Trennen'; disconnect(); return; }
    b.dataset.armed = '1'; b.textContent = 'Wirklich trennen?';
    setTimeout(() => { if(b.dataset.armed){ delete b.dataset.armed; b.textContent = 'Trennen'; } }, 6000);
  });
  on('saved', soon);
  on('screen', name => { if(name === 'gemeinsam') show(); if(name === 'liste' && sync.conf && Date.now() - sync.conf.last > 15000) syncNow(); });
  document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible' && sync.conf && Date.now() - sync.conf.last > 15000) syncNow(); });
  window.addEventListener('online', () => { if(sync.conf) syncNow(); });
  setInterval(() => { if(sync.conf && document.visibilityState === 'visible' && !sync.busy) syncNow(); }, 90000);
  show();
  if(sync.conf) syncNow();
}
