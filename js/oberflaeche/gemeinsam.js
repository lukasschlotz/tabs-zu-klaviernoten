/* Gemeinsamer Speicher: Songs, Ordner und Dateien mit einem privaten GitHub-Repo abgleichen (Bildschirm #gemeinsam).
   Der Zugang (Repo und Zugangsschlüssel) liegt nur auf diesem Gerät (tabklavier.gemeinsam) und geht nur an api.github.com. */
import { ghClient, syncShared, packAccess, unpackAccess, accessFromText, REPO_RX, TOKEN_RX, SHARED_DIR, sharedFileNames, fileRefs, fileId, whenText } from '../kern/index.js';
import { $, escH, setStatus, on, emit } from './basis.js';
import { app, render } from './zustand.js';
import { store, saveNow, sharedLocal, applyShared } from './speicher.js';
import { fileB64, hasLocalFile, storeBytes, setRemoteSource, loadFiles } from './dateien.js';

const CONF_KEY = 'tabklavier.gemeinsam';
const sync = {conf: null, busy: false, again: false, state: 'aus', err: '', remoteFiles: null, pending: null, timer: null, loading: false};
const failed = new Set();   // Dateien, die nicht da sind, nicht zur Kennung passen oder sich nicht ablegen ließen: in dieser Sitzung nicht jedes Mal neu laden

function readConf(){
  try {
    const d = JSON.parse(localStorage.getItem(CONF_KEY) || 'null');
    return d && REPO_RX.test(d.repo) && TOKEN_RX.test(d.token) ? {repo: d.repo, token: d.token, last: +d.last || 0} : null;
  } catch (e) { return null; }
}
const sameConf = (a, b) => a && b ? a.repo === b.repo && a.token === b.token : !a && !b;
/* Zugang in diesem Fenster setzen (null: getrennt) */
function setConf(c){ sync.conf = c; store.shared = !!c; sync.remoteFiles = null; sync.err = ''; sync.state = c ? 'ok' : 'aus'; failed.clear(); }
function saveConf(){ try { if(sync.conf) localStorage.setItem(CONF_KEY, JSON.stringify(sync.conf)); else localStorage.removeItem(CONF_KEY); return true; } catch (e) { return false; } }
/* Gilt der Zugang dieses Fensters noch? Ein anderes Fenster (oder das Impressum) kann getrennt oder neu verbunden haben:
   Dann gilt der gespeicherte Stand, und dieses Fenster schreibt den alten Schlüssel nie zurück. */
function current(){
  if(!store.canStore) return true;   // ohne localStorage gibt es nur den Zugang in diesem Fenster
  const d = readConf();
  if(sameConf(d, sync.conf)){ if(d && d.last > sync.conf.last) sync.conf.last = d.last; return true; }
  setConf(d); show(); emit('synced', false);
  return false;
}
const client = (c = sync.conf) => ghClient((u, o) => fetch(u, o), c.repo, c.token);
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
  if(!sync.conf || !current()) return;
  if(sync.busy){ sync.again = manual || sync.again === 'manual' ? 'manual' : 'auto'; return; }
  // Der Abgleich gehört zu diesem Zugang: Wird inzwischen getrennt oder neu verbunden (auch in einem anderen Fenster oder
  // über das Impressum), schreibt er nichts mehr
  const conf = sync.conf, live = () => { if(!current() || sync.conf !== conf) throw Object.assign(new Error('getrennt'), {code: 'stopped'}); };
  sync.busy = true; sync.state = 'busy'; show();
  let changed = false, gone = '';
  try {
    const r = await syncShared(client(conf), {
      local: () => { live(); return sharedLocal(); },
      save: m => {
        live(); changed = true;
        const g = applyShared(m);   // schließt den offenen Song, wenn ihn ein anderes Gerät gelöscht hat
        if(g){ gone = g; setStatus(`„${g}“ wurde auf einem anderen Gerät gelöscht.`, true); emit('songClosed'); }
      },
      fileB64: id => { live(); return fileB64(id); },
      now: () => Date.now()});
    if(sync.conf !== conf) return;
    sync.remoteFiles = r.remoteFiles; sync.state = 'ok'; sync.err = '';
    conf.last = Date.now(); if(current()) saveConf();
    const notUp = r.notUp ? ` ${r.notUp} ${r.notUp === 1 ? 'Datei nahm' : 'Dateien nahm'} GitHub nicht an (zu groß?).` : '';
    if(manual && !gone){
      const s = r.stats, parts = [s.neu && `${s.neu} neu`, s.geaendert && `${s.geaendert} geändert`, s.weg && `${s.weg} gelöscht`].filter(Boolean);
      const files = r.up ? ` ${r.up} ${r.up === 1 ? 'Datei' : 'Dateien'} hochgeladen.` : '';
      setStatus((parts.length ? `Abgeglichen: ${parts.join(', ')}.${files}` : r.pushed ? `Abgeglichen: Deine Änderungen sind im gemeinsamen Speicher.${files}` : `Abgeglichen: Alles ist auf dem neuesten Stand.${files}`) + notUp, !!notUp);
    }
    fetchFiles();
  } catch (e) {
    if(sync.conf !== conf) return;
    const was = sync.err;
    sync.state = e.code === 'offline' ? 'offline' : 'fehler'; sync.err = e.message || String(e);
    if(manual || (sync.state === 'fehler' && was !== sync.err)) setStatus(sync.err, true);
  } finally {
    sync.busy = false; show(); emit('synced', changed);
    const again = sync.again; sync.again = false;
    if(again) setTimeout(() => syncNow(again === 'manual'), 300);
  }
}
// Nach Änderungen kurz warten, damit mehrere Schritte in einen Abgleich gehen
function soon(){ if(!sync.conf) return; clearTimeout(sync.timer); sync.timer = setTimeout(() => syncNow(), 2500); }

/* Dateien der Songs, die hier noch fehlen, im Hintergrund holen: dann gehen die Noten auch ohne Internet */
async function fetchFiles(){
  if(sync.loading || !sync.conf || !sync.remoteFiles) return;
  const conf = sync.conf, files = sync.remoteFiles, gh = client(conf);
  sync.loading = true;
  try {
    for(const id of fileRefs(store.lib.songs)){
      if(sync.conf !== conf) break;
      const name = files.get(id);
      if(!name || failed.has(id) || await hasLocalFile(id)) continue;
      let bytes;
      try { bytes = await gh.getFile(SHARED_DIR + '/' + name); }
      catch (e) { if(['offline', 'auth', 'rate', 'forbidden'].includes(e.code)) break; continue; }   // ohne Netz oder kurz gestört: beim nächsten Abgleich noch einmal
      // Nur ablegen, was zur Kennung passt (sie kommt aus dem Inhalt), und nicht immer wieder holen, was nicht passt
      if(sync.conf !== conf) break;
      if(!bytes || fileId(bytes) !== id || !(await storeBytes(id, bytes))){ failed.add(id); continue; }
      // Der offene Song wartet auf genau diese Datei
      if(app.opened && app.tracks.some(t => t.missing && t.fileId === id)) loadFiles().then(ch => { if(ch){ emit('tracks'); render(); } });
    }
  } catch (e) {} finally { sync.loading = false; }
}

/* ---------- Verbinden, trennen, weitergeben ---------- */
async function connect(repo, token){
  // Statt des Schlüssels ein Zugangs-Link eingefügt (etwa in der App auf dem Home-Bildschirm): Repo und Schlüssel kommen aus ihm
  const link = accessFromText(token) || accessFromText(repo);
  if(link){ repo = link.repo; token = link.token; }
  else if(/verbinden=/.test(String(token) + ' ' + String(repo))) return fail('Der Zugangs-Link ist unvollständig. Bitte noch einmal ganz kopieren.');
  repo = String(repo || '').trim().replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/\.git$/, '').replace(/\/+$/, '');
  token = String(token || '').trim();
  if(!REPO_RX.test(repo)) return fail('Das Repo bitte als „Name/Repo“ eintragen, so wie es in der Adresse bei GitHub steht, etwa „deinname/klaviernoten-daten“.');
  if(!TOKEN_RX.test(token)) return fail('Der Zugangsschlüssel sieht nicht richtig aus. Er beginnt meist mit „github_pat_“.');
  $('gmGo').disabled = true; setStatus('Verbinde mit GitHub …');
  try {
    const info = await ghClient((u, o) => fetch(u, o), repo, token).info();
    if(!info.private) return fail(`„${repo}“ ist öffentlich: Dann könnte jeder eure Songs und PDFs sehen. Bitte ein privates Repo nehmen.`);
    setConf({repo: info.full_name || repo, token, last: 0}); sync.pending = null;
    if(!saveConf() && store.canStore){ setConf(null); show(); return fail('Der Speicher des Browsers ist voll, der Zugang lässt sich nicht ablegen. Bitte zuerst alte Songs löschen.'); }
    $('gmRepo').value = ''; $('gmToken').value = '';
    show();
    await syncNow(true);
  } catch (e) { fail(e.message || String(e)); }
  finally { $('gmGo').disabled = false; }
}
function fail(msg){ setStatus(msg, true); return false; }
function disconnect(){
  setConf(null); saveConf(); show(); emit('synced', false);
  setStatus('Getrennt. Die Songs bleiben auf diesem Gerät, der gemeinsame Speicher bei GitHub bleibt, wie er ist.');
}
const accessLink = a => location.origin + location.pathname + '#verbinden=' + packAccess(a.repo, a.token);
async function passOn(){
  const url = accessLink(sync.conf);
  if(navigator.share){
    try { await navigator.share({title: 'Zugang: Tabs zu Klaviernoten', url}); setStatus('Zugang weitergegeben. Auf dem anderen Gerät den Link öffnen und „Verbinden“ tippen. In der App auf dem Home-Bildschirm den Link stattdessen bei „Zugangsschlüssel“ einfügen.'); return; }
    catch (e) { if(e && e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); setStatus('Zugangs-Link kopiert. Nur an euch selbst schicken. Auf dem anderen Gerät öffnen oder unter „Gemeinsam nutzen“ bei „Zugangsschlüssel“ einfügen.'); }
  catch (e) { setStatus('Kopieren ging nicht. Der Link steht unten im Feld.', true); $('gmLinkOut').hidden = false; $('gmLinkOut').value = url; $('gmLinkOut').select(); }
}
/* Im Browser geöffneter Zugangs-Link auf iPad oder Handy: für die App auf dem Home-Bildschirm kopieren, die einen eigenen Speicher hat */
async function copyForApp(){
  if(!sync.pending) return;
  const url = accessLink(sync.pending);
  try { await navigator.clipboard.writeText(url); setStatus('Link kopiert. Jetzt die App auf dem Home-Bildschirm öffnen und ihn unter „Gemeinsam nutzen“ bei „Zugangsschlüssel“ einfügen.'); }
  catch (e) { setStatus('Kopieren ging nicht. Der Link steht unten im Feld: antippen, „Alles auswählen“, „Kopieren“.', true); $('gmAppLink').hidden = false; $('gmAppLink').value = url; $('gmAppLink').select(); }
}
const standalone = () => !!(navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches));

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
  $('gmAppHint').hidden = !p || standalone() || !(navigator.maxTouchPoints > 0);
  if(!p){ $('gmAppLink').hidden = true; $('gmAppLink').value = ''; }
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
  setConf(readConf());
  setRemoteSource(async id => {
    if(!sync.conf || !current()) return null;
    const conf = sync.conf, name = (sync.remoteFiles && sync.remoteFiles.get(id)) || sharedFileNames(store.lib.songs).get(id);
    const bytes = name ? await client(conf).getFile(SHARED_DIR + '/' + name) : null;
    return sync.conf === conf && current() ? bytes : null;   // inzwischen getrennt oder im Impressum alles gelöscht: nicht mehr ablegen
  });
  // Getrennt oder neu verbunden in einem anderen Fenster, oder alles gelöscht im Impressum: diesen Stand übernehmen
  window.addEventListener('storage', e => { if(e.key === CONF_KEY || e.key === null) current(); });
  window.addEventListener('pageshow', e => { if(e.persisted) current(); });
  $('gmGo').addEventListener('click', () => connect($('gmRepo').value, $('gmToken').value));
  $('gmToken').addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); $('gmGo').click(); } });
  // Zugangs-Link eingefügt: zeigen, welches Repo darin steckt
  $('gmToken').addEventListener('input', () => { const a = accessFromText($('gmToken').value); if(a) $('gmRepo').value = a.repo; });
  $('gmCopy').addEventListener('click', copyForApp);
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
