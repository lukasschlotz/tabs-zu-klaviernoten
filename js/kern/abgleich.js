/* Gemeinsamer Speicher: Songs, Ordner und Dateien in einem privaten GitHub-Repo, auf mehreren Geräten abgeglichen.
   Reiner Rechenteil ohne DOM; fetch wird hereingereicht, damit die Tests eine nachgebaute GitHub-API nehmen können.

   Im Repo liegen:
     songs.json              alle Songs und Ordner, dazu Löschmarken (gone)
     dateien/<Kennung>.<pdf|gp|…>   die PDF- und Guitar-Pro-Dateien; die Kennung kommt aus dem Inhalt, eine Datei ändert sich also nie
   Je Song und Ordner gewinnt beim Inhalt (Titel, Spuren, Name) die Fassung mit dem neueren changed, beim Platz (Ordner) die mit
   dem neueren moved: Verschiebt ein Gerät, während das andere ändert, bleibt beides. Gelöschtes bleibt als Löschmarke
   {Kennung: Zeit} stehen, damit es nicht vom anderen Gerät zurückkommt; wer danach noch ändert, holt den Eintrag zurück. */
import { BACKUP_APP, cleanSongs, cleanFolders, fixFolders, fileRefs, b64enc, b64dec, cleanGone } from './songliste.js';

export const SHARED_FILE = 'songs.json', SHARED_DIR = 'dateien';
const byId = (a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
const sortKeys = m => Object.keys(m).sort().reduce((o, k) => (o[k] = m[k], o), {});
/* Vergleichbare Form: gleiche Daten → gleicher Text, egal in welcher Reihenfolge */
export function canonShared(d){
  return JSON.stringify({songs: d.songs.slice().sort(byId), folders: d.folders.slice().sort(byId), gone: {s: sortKeys(d.gone.s), f: sortKeys(d.gone.f)}});
}
function normShared(d){
  const folders = cleanFolders(d && d.folders);
  return {songs: fixFolders(cleanSongs(d && d.songs), folders), folders, gone: cleanGone(d && d.gone)};
}
/* songs.json aus dem Repo lesen */
export function readShared(text){
  let d; try { d = JSON.parse(text); } catch (e) { throw sharedError('format', `${SHARED_FILE} im Repo ist kein gültiges JSON.`); }
  if(!d || d.app !== BACKUP_APP || !Array.isArray(d.songs)) throw sharedError('format', `${SHARED_FILE} im Repo stammt nicht von „Tabs zu Klaviernoten“.`);
  if(+d.format > 1) throw sharedError('format', 'Im gemeinsamen Speicher liegt eine neuere Fassung. Bitte die Seite neu laden.');
  return normShared(d);
}
/* songs.json schreiben: ein Song je Zeile, damit der Verlauf bei GitHub lesbar bleibt */
export function encodeShared(d, now){
  const line = x => JSON.stringify(x);
  return `{"app":${line(BACKUP_APP)},"format":1,"changed":${line(new Date(now).toISOString())},\n"folders":[\n`
    + d.folders.slice().sort(byId).map(line).join(',\n') + '\n],\n"songs":[\n'
    + d.songs.slice().sort(byId).map(line).join(',\n') + '\n],\n"gone":' + line({s: sortKeys(d.gone.s), f: sortKeys(d.gone.f)}) + '\n}\n';
}

/* Lokalen Stand und Stand im Repo zusammenführen. Liefert {songs, folders, gone, toLocal, toRemote, stats}:
   toLocal/toRemote sagen, ob sich der jeweilige Stand dadurch ändert; stats zählt aus Sicht dieses Geräts. */
export function mergeShared(local, remote, now){
  const L = normShared(local), R = normShared(remote);
  const gone = {s: {}, f: {}};
  for(const k of ['s', 'f']) for(const g of [L.gone[k], R.gone[k]]) for(const id of Object.keys(g)) gone[k][id] = Math.max(gone[k][id] || 0, g[id]);
  // Gibt es einen Eintrag auf beiden Seiten, kommt der Inhalt von der Seite mit dem neueren changed und der Platz von der mit
  // dem neueren moved; gleich alt: der Stand im Repo gilt
  const pick = (mine, theirs, g, join) => {
    const m = new Map();
    for(const x of theirs) m.set(x.id, x);
    for(const x of mine){
      const y = m.get(x.id);
      if(!y){ m.set(x.id, x); continue; }
      const c = x.changed > y.changed ? x : y, p = (x.moved || 0) > (y.moved || 0) ? x : y;
      m.set(x.id, c === p ? c : join(c, p));
    }
    const out = [];
    for(const x of m.values()){
      if(g[x.id] && g[x.id] >= x.changed) continue;   // gelöscht, nachdem der Inhalt zuletzt geändert wurde
      delete g[x.id];
      out.push(x);
    }
    return out;
  };
  const joinFolder = (c, p) => Object.assign({id: c.id, name: c.name, parent: p.parent, changed: c.changed}, p.moved ? {moved: p.moved} : {});
  const joinSong = (c, p) => Object.assign({id: c.id, changed: c.changed}, p.moved ? {moved: p.moved} : {}, p.folder ? {folder: p.folder} : {}, {state: c.state});
  const folders = cleanFolders(pick(L.folders, R.folders, gone.f, joinFolder));
  const songs = fixFolders(pick(L.songs, R.songs, gone.s, joinSong), folders);
  const res = {songs, folders, gone: cleanGone(gone, now)};
  const c = canonShared(res);
  const was = new Map(L.songs.map(x => [x.id, JSON.stringify(x)])), ids = new Set(songs.map(x => x.id));
  const diff = {neu: songs.filter(x => !was.has(x.id)).map(x => x.id),
    geaendert: songs.filter(x => was.has(x.id) && was.get(x.id) !== JSON.stringify(x)).map(x => x.id),
    weg: L.songs.filter(x => !ids.has(x.id)).map(x => x.id)};
  const stats = {neu: diff.neu.length, geaendert: diff.geaendert.length, weg: diff.weg.length};
  return Object.assign(res, {toLocal: c !== canonShared(L), toRemote: c !== canonShared(R), stats, diff});
}

/* Name einer Datei im Repo: Kennung plus Endung der ursprünglichen Datei */
export function sharedFileNames(songs){
  const m = new Map();
  songs.forEach(x => x.state.t.forEach(t => {
    if(!t.fileId || m.has(t.fileId)) return;
    const ext = ((t.file || '').split('.').pop() || '').toLowerCase();
    m.set(t.fileId, t.fileId + '.' + (/^[a-z0-9]{1,8}$/.test(ext) && ext !== (t.file || '').toLowerCase() ? ext : (t.kind === 'pdf' ? 'pdf' : 'gp')));
  }));
  return m;
}

/* ---------- GitHub ---------- */
export function sharedError(code, msg){ const e = new Error(msg); e.code = code; return e; }
export const REPO_RX = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/;
export const TOKEN_RX = /^[A-Za-z0-9_]{20,255}$/;
/* Zugang zum Repo über die REST-API von GitHub. Fehler tragen code: offline, auth, forbidden, rate, notfound, conflict, other. */
export function ghClient(fetchFn, repo, token){
  const base = 'https://api.github.com/repos/' + repo;
  const enc = p => p.split('/').map(encodeURIComponent).join('/');
  async function call(method, path, body, accept){
    const headers = {Accept: accept || 'application/vnd.github+json', Authorization: 'Bearer ' + token, 'X-GitHub-Api-Version': '2022-11-28'};
    if(body) headers['Content-Type'] = 'application/json';
    let r;
    try { r = await fetchFn(base + path, {method, headers, cache: 'no-store', body: body ? JSON.stringify(body) : undefined}); }
    catch (e) { throw sharedError('offline', 'Keine Verbindung zu GitHub. Abgeglichen wird, sobald wieder Internet da ist.'); }
    if(r.ok) return r;
    const s = r.status, h = k => r.headers && r.headers.get ? r.headers.get(k) : null;
    const fail = (code, msg) => { const e = sharedError(code, msg); e.status = s; return e; };
    if(s === 401) throw fail('auth', 'GitHub kennt den Zugangsschlüssel nicht (falsch, abgelaufen oder gelöscht). Bitte neu verbinden.');
    // Bremse: 429, oder 403 mit „rate limit“ (auch die zweite Bremse bei vielen Dateien in kurzer Zeit, mit retry-after)
    const rate = () => fail('rate', 'GitHub bremst gerade, weil in kurzer Zeit sehr viel ankam. Der Abgleich geht von selbst weiter, meist nach ein paar Minuten.');
    if(s === 429) throw rate();
    if(s === 403){
      const text = r.json ? await r.json().then(d => String(d && d.message || ''), () => '') : '';
      if(h('x-ratelimit-remaining') === '0' || h('retry-after') !== null || /rate limit/i.test(text)) throw rate();
      throw fail('forbidden', 'Der Zugangsschlüssel darf in diesem Repo nicht schreiben. Beim Schlüssel muss „Contents: Read and write“ eingestellt sein.');
    }
    if(s === 404) throw fail('notfound', `Repo „${repo}“ nicht gefunden, oder der Zugangsschlüssel gilt nicht dafür.`);
    if(s === 409 || s === 422) throw fail('conflict', 'Gleichzeitig geändert.');
    throw fail('other', `GitHub meldet Fehler ${s}.`);
  }
  const json = r => r.json();
  const utf8 = s => b64enc(new TextEncoder().encode(s));
  return {
    repo,
    info: () => call('GET', '').then(json),
    /* Textdatei lesen: {text, sha} oder null, wenn es sie noch nicht gibt */
    async getText(path){
      let d;
      try { d = await call('GET', '/contents/' + enc(path)).then(json); }
      catch (e) { if(e.code === 'notfound') return null; throw e; }
      let b64 = d.encoding === 'base64' ? d.content : '';
      if(!b64) b64 = (await call('GET', '/git/blobs/' + d.sha).then(json)).content;   // über 1 MB
      return {text: new TextDecoder().decode(b64dec(String(b64).replace(/\s+/g, ''))), sha: d.sha};
    },
    /* Textdatei schreiben; sha ist der Stand, der ersetzt wird (null: neu). Liefert den neuen sha. */
    async putText(path, text, sha, message){
      const body = {message, content: utf8(text)}; if(sha) body.sha = sha;
      const d = await call('PUT', '/contents/' + enc(path), body).then(json);
      return d.content && d.content.sha;
    },
    /* Namen der Dateien in einem Ordner oben im Repo; [] wenn es ihn (oder noch gar nichts) nicht gibt.
       Über den Git-Baum: Die Inhalts-Abfrage eines Ordners zeigt höchstens 1000 Einträge. */
    async list(dir){
      let root;
      try { root = await call('GET', '/contents/').then(json); } catch (e) { if(e.code === 'notfound') return []; throw e; }
      const d = Array.isArray(root) && root.find(x => x.name === dir && x.type === 'dir');
      if(!d) return [];
      const t = await call('GET', '/git/trees/' + d.sha).then(json);
      return (t && Array.isArray(t.tree) ? t.tree : []).filter(x => x.type === 'blob').map(x => x.path);
    },
    /* Datei hochladen; gibt es sie schon, ist das auch recht (gleiche Kennung = gleicher Inhalt).
       409: Ein anderes Gerät hat gerade gleichzeitig geschrieben, dann kurz warten und noch einmal. */
    async putFile(path, b64, message){
      for(let i = 0; ; i++){
        try { await call('PUT', '/contents/' + enc(path), {message, content: b64}); return; }
        catch (e) {
          if(e.code !== 'conflict') throw e;
          if(e.status === 422){   // ohne sha: Die Datei liegt schon da (oder etwas anderes stimmt nicht, dann Fehler)
            try { await call('GET', '/contents/' + enc(path)); return; } catch (e2) { if(e2.code === 'notfound') throw e; throw e2; }
          }
          if(i >= 2) throw e;
          await new Promise(res => setTimeout(res, 300 * (i + 1)));
        }
      }
    },
    /* Datei als Bytes holen, null wenn es sie nicht gibt */
    async getFile(path){
      let r;
      try { r = await call('GET', '/contents/' + enc(path), null, 'application/vnd.github.raw+json'); }
      catch (e) { if(e.code === 'notfound') return null; throw e; }
      // Bricht die Verbindung mitten in der Datei ab, ist das wie offline: später noch einmal
      try { return new Uint8Array(await r.arrayBuffer()); }
      catch (e) { throw sharedError('offline', 'Keine Verbindung zu GitHub. Abgeglichen wird, sobald wieder Internet da ist.'); }
    }
  };
}

/* Ein Abgleich. io verbindet mit dem Gerät:
     local()        → {songs, folders, gone}  (frisch gelesen)
     save(merged)   speichert den zusammengeführten Stand auf dem Gerät; läuft ohne Pause direkt nach local()
     fileB64(id)    → Promise mit dem Inhalt einer Datei als Base64, oder null
     now()          → Zeit
   Erst Dateien hoch (damit das andere Gerät sie findet, sobald es den Song sieht), dann songs.json.
   Hat ein anderes Gerät songs.json inzwischen geändert, wird neu gelesen und neu zusammengeführt.
   Liefert {stats, toLocal, pushed, up, notUp, remoteFiles: Map Kennung → Name im Repo}; notUp zählt Dateien, die GitHub
   nicht annimmt (etwa zu groß). Die bleiben draußen, damit nicht eine Datei jeden Abgleich aufhält. */
export async function syncShared(gh, io){
  const remoteFiles = new Map((await gh.list(SHARED_DIR)).map(n => [n.replace(/\.[^.]*$/, ''), n]));
  let up = 0, notUp = 0;
  const local0 = io.local(), names = sharedFileNames(local0.songs);
  for(const id of fileRefs(local0.songs)){
    if(remoteFiles.has(id)) continue;
    const b64 = await io.fileB64(id); if(!b64) continue;
    const name = names.get(id) || id;
    try { await gh.putFile(SHARED_DIR + '/' + name, b64, `Datei ${name}`); }
    catch (e) { if(e.status === 422 || e.status === 413){ notUp++; continue; } throw e; }
    remoteFiles.set(id, name); up++;
  }
  let toLocal = false;
  // Was dieses Gerät abbekommt, je Kennung gezählt: Ein Song, der sich zwischen zwei Versuchen noch einmal ändert, zählt einmal
  const seen = {neu: new Set(), geaendert: new Set(), weg: new Set()};
  const tally = d => {
    d.neu.forEach(id => { if(seen.weg.delete(id)) seen.geaendert.add(id); else seen.neu.add(id); });
    d.geaendert.forEach(id => { if(!seen.neu.has(id)) seen.geaendert.add(id); });
    d.weg.forEach(id => { if(seen.neu.delete(id)) return; seen.geaendert.delete(id); seen.weg.add(id); });
  };
  const stats = () => ({neu: seen.neu.size, geaendert: seen.geaendert.size, weg: seen.weg.size});
  const count = (n, one, more) => `${n} ${n === 1 ? one : more}`;
  for(let tries = 0; ; tries++){
    const rem = await gh.getText(SHARED_FILE);
    const remote = rem ? readShared(rem.text) : {songs: [], folders: [], gone: {s: {}, f: {}}};
    const m = mergeShared(io.local(), remote, io.now());
    if(m.toLocal){ io.save(m); toLocal = true; tally(m.diff); }
    if(!m.toRemote) return {stats: stats(), toLocal, pushed: false, up, notUp, remoteFiles};
    try {
      await gh.putText(SHARED_FILE, encodeShared(m, io.now()), rem && rem.sha, `Songs abgeglichen: ${count(m.songs.length, 'Song', 'Songs')}, ${count(m.folders.length, 'Ordner', 'Ordner')}`);
      return {stats: stats(), toLocal, pushed: true, up, notUp, remoteFiles};
    } catch (e) { if(e.code !== 'conflict' || tries >= 4) throw e; }
  }
}

/* Zugang für ein zweites Gerät als Teil einer Adresse (#verbinden=…). Bleibt im Browser: Der Teil hinter # geht an keinen Server. */
export function packAccess(repo, token){
  return b64enc(new TextEncoder().encode(JSON.stringify({r: repo, t: token}))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
/* Ein eingefügter Zugangs-Link, als ganze Adresse oder nur ab „#verbinden=“: Repo und Schlüssel, sonst null.
   So bekommt auch die App auf dem Home-Bildschirm den Zugang, die einen Link nicht selbst öffnen kann. */
export function accessFromText(s){
  const m = /#verbinden=([A-Za-z0-9_-]+)/.exec(String(s || ''));
  return m ? unpackAccess(m[1]) : null;
}
export function unpackAccess(s){
  try {
    const d = JSON.parse(new TextDecoder().decode(b64dec(String(s).replace(/-/g, '+').replace(/_/g, '/'))));
    return d && REPO_RX.test(d.r) && TOKEN_RX.test(d.t) ? {repo: d.r, token: d.t} : null;
  } catch (e) { return null; }
}
