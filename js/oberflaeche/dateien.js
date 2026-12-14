/* Dateien lesen (Tab-PDF, Guitar Pro) und im Browser mitspeichern */
import { analysePage, readGp, fileId, b64enc, b64dec, fileRefs } from '../kern/index.js';
import { setStatus } from './basis.js';
import { app, FILE_GONE } from './zustand.js';

/* ---------- Bibliotheken bei Bedarf laden: alles vom eigenen Server, keine fremden Dienste ---------- */
const libs = {};
export function loadScript(u){
  return libs[u] || (libs[u] = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = u; s.async = true;
    s.onload = () => res(); s.onerror = () => { delete libs[u]; rej(new Error('Bibliothek konnte nicht geladen werden (Internetverbindung?)')); };
    document.body.appendChild(s);
  }));
}

/* ---------- PDF (exportierte Tab-PDFs) ---------- */
async function analysePdf(pdfjsLib, buf){
  const pdf = await pdfjsLib.getDocument({data: buf}).promise;
  const result = {staves: [], tuningLetters: null, nText: 0};   // nText: Schriftstücke im PDF (fast keine = Tabs nur als Bild)
  for(let p = 1; p <= pdf.numPages; p++){
    setStatus(`Lese PDF-Seite ${p} von ${pdf.numPages} …`);
    const page = await pdf.getPage(p);
    const base = page.getViewport({scale: 1});
    const scale = 2400 / base.width;
    const vp = page.getViewport({scale});
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(vp.width); canvas.height = Math.ceil(vp.height);
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({canvasContext: ctx, viewport: vp}).promise;
    const tc = await page.getTextContent();
    const texts = tc.items.filter(it => it.str && it.str.trim()).map(it => {
      const tx = pdfjsLib.Util.transform(vp.transform, it.transform);
      const fs = Math.hypot(tx[2], tx[3]) || 10;
      const w = (it.width || 0) * scale || fs * 0.6 * it.str.length;
      return {str: it.str, x: tx[4], yb: tx[5], fs, w};
    });
    result.nText += texts.length;
    if(!result.tuningLetters){
      for(const t of texts){
        const m = /(tuning|stimmung)\s*:?\s*(.*)$/i.exec(t.str);
        if(m){
          let rest = m[2];
          if(!rest.trim()) rest = texts.filter(o => Math.abs(o.yb - t.yb) < t.fs * 0.4 && o.x > t.x).sort((a, b) => a.x - b.x).map(o => o.str).join(' ');
          const letters = rest.match(/[A-Ha-h](#|b)?/g);
          if(letters && letters.length >= 4 && letters.length <= 8) result.tuningLetters = letters;
        }
      }
    }
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    analysePage(data, canvas.width, canvas.height, texts).forEach(s => result.staves.push(s));
    canvas.width = canvas.height = 0;   // Speicher gleich freigeben (iPad)
  }
  return result;
}
export async function parseFile(kind, bytes){
  if(kind === 'pdf'){
    setStatus('Lade PDF-Leser …');
    await loadScript('lib/pdf.min.js'); await loadScript('lib/pdf.worker.min.js');
    return analysePdf(window['pdfjs-dist/build/pdf'], bytes.slice());
  }
  setStatus('Lade Guitar-Pro-Leser (ca. 1,2 MB) …');
  await loadScript('lib/alphaTab.min.js');
  return readGp(bytes, window.alphaTab);
}

/* ---------- Gespeicherte Dateien (Guitar Pro, PDF) ----------
   Neu im Dateispeicher des Browsers (Cache Storage „klaviernoten-dateien“): Der fasst viel mehr als der localStorage.
   Ältere Stände liegen als Base64 im localStorage. Der hat meist 5 MB, Safari zählt aber doppelt: Dateien bekommen dort
   höchstens 1,6 Mio. Zeichen, der Rest bleibt für die Songs. Ohne Cache Storage (unsichere Adresse) geht es nur so. */
export const FILE_PRE = 'tabklavier.file.', FILE_MAX = 600 * 1024, FILE_BUDGET = 1600000;
const FILE_CACHE = 'klaviernoten-dateien';   // nicht „tabklavier-…“: Solche Speicher räumt sw.js bei neuen Versionen ab
const hasCaches = () => typeof caches !== 'undefined' && window.isSecureContext !== false;
const cacheUrl = id => new URL('dateien/' + id, location.href).href;
const fileCache = {};   // Kennung → gelesene Datei, damit ein Songwechsel nicht neu rechnet
let remoteSource = null;   // gemeinsamer Speicher: holt eine Datei, die hier fehlt
export function setRemoteSource(fn){ remoteSource = fn; }
async function cacheGet(id){
  if(!hasCaches()) return null;
  try { const r = await (await caches.open(FILE_CACHE)).match(cacheUrl(id)); return r ? new Uint8Array(await r.arrayBuffer()) : null; } catch (e) { return null; }
}
export async function storeBytes(id, bytes){
  if(hasCaches()) try { await (await caches.open(FILE_CACHE)).put(cacheUrl(id), new Response(bytes)); return true; } catch (e) {}
  return bytes.length <= FILE_MAX && putFile(id, b64enc(bytes));
}
/* Liegt die Datei schon auf diesem Gerät? */
export async function hasLocalFile(id){ return getFile(id) !== null || (await cacheGet(id)) !== null; }
/* Datei als Base64, nur von diesem Gerät (Sicherung, Hochladen) */
export async function fileB64(id){ const b = getFile(id); if(b) return b; const c = await cacheGet(id); return c ? b64enc(c) : null; }
/* Datei als Bytes: von diesem Gerät, sonst aus dem gemeinsamen Speicher (und dann hier ablegen) */
export async function fileBytes(id){
  const b = getFile(id); if(b) return b64dec(b);
  const c = await cacheGet(id); if(c) return c;
  if(!remoteSource) return null;
  const r = await remoteSource(id);
  if(r && fileId(r) === id){ await storeBytes(id, r); return r; }
  return null;
}
export function putFile(id, b64){
  const key = FILE_PRE + id;
  try {
    if(localStorage.getItem(key) !== null) return true;
    let used = 0;
    for(let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if(k && k.startsWith(FILE_PRE)) used += (localStorage.getItem(k) || '').length; }
    if(used + b64.length > FILE_BUDGET) return false;
    localStorage.setItem(key, b64); return true;
  } catch (e) { return false; }
}
export function getFile(id){ try { return localStorage.getItem(FILE_PRE + id); } catch (e) { return null; } }
export function keepFile(name, bytes, parsed){
  const id = fileId(bytes);
  fileCache[id] = parsed;
  if(hasCaches()){ storeBytes(id, bytes); return id; }
  if(bytes.length <= FILE_MAX && putFile(id, b64enc(bytes))) return id;
  app.note += ` Die Datei „${name}“ ist zu groß, um sie im Browser mitzuspeichern: Nach einem Songwechsel oder Neustart bitte neu laden.`;
  return '';
}
/* Dateien löschen, die kein Song mehr braucht */
export function gcFiles(songs){
  try {
    const refs = fileRefs(songs), drop = [];
    for(let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if(k && k.startsWith(FILE_PRE) && !refs.has(k.slice(FILE_PRE.length))) drop.push(k); }
    drop.forEach(k => localStorage.removeItem(k));
  } catch (e) {}
  if(hasCaches()) caches.open(FILE_CACHE).then(c => c.keys().then(keys => {
    const refs = fileRefs(songs);
    keys.forEach(k => { const id = decodeURIComponent(k.url.split('/').pop()); if(!refs.has(id)) c.delete(k); });
  })).catch(() => {});
}
/* Gespeicherte Dateien zu einer Liste von Songs, für Sicherung und Song-Datei */
export async function filesFor(songs){
  const files = {};
  for(const id of fileRefs(songs)){ const b = await fileB64(id); if(b) files[id] = b; }
  return files;
}
function fillTrack(t, res){
  if(t.kind === 'pdf') t.parsed = res; else t.gp = res.tracks[t.part || 0];
  t.missing = (t.kind === 'pdf' ? res.staves.length : t.gp) ? '' : FILE_GONE(t);
}
/* Nach dem Öffnen eines Songs: Guitar-Pro- und PDF-Spuren aus dem Speicher lesen. Liefert true, wenn sich etwas geändert hat. */
export async function loadFiles(){
  const todo = app.tracks.filter(t => t.missing && t.fileId);
  for(const id of [...new Set(todo.map(t => t.fileId))]){
    const list = todo.filter(t => t.fileId === id);
    try {
      if(!fileCache[id]){
        const bytes = await fileBytes(id);
        if(!bytes) throw new Error('nicht gespeichert');
        fileCache[id] = await parseFile(list[0].kind, bytes);
      }
      list.forEach(t => fillTrack(t, fileCache[id]));
    } catch (e) { list.forEach(t => { t.missing = FILE_GONE(t); }); }
  }
  return todo.some(t => app.tracks.includes(t));
}
// Lädt man eine Datei neu, deren Spuren im Song noch fehlen, werden diese gefüllt statt neue anzulegen
function refillTracks(kind, name, fid, res){
  const ph = app.tracks.filter(t => t.missing && t.kind === kind && t.file === name && (kind === 'pdf' || res.tracks[t.part || 0]));
  ph.forEach(t => { fillTrack(t, res); t.fileId = fid; });
  if(ph.length) app.note = ` „${name}“ wieder eingesetzt.` + app.note;
  return ph.length;
}

/* ---------- Eine Datei als Spur(en) übernehmen ---------- */
export const baseName = n => n.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
export const extOf = n => (n.split('.').pop() || '').toLowerCase();
export const GP_EXT = ['gp', 'gp3', 'gp4', 'gp5', 'gpx', 'gp7', 'musicxml', 'xml', 'mxl'];
// Liefert die neuen Spuren (leer, wenn nichts zu holen war; dann steht schon eine Meldung da)
export async function readTabFile(f, newTrack, song){
  const ext = extOf(f.name), bytes = new Uint8Array(await f.arrayBuffer());
  if(ext === 'pdf'){
    const parsed = await parseFile('pdf', bytes);
    if(!parsed.staves.length){
      // Fast keine Schrift im PDF: Die Tabs sind Bilder. So wird es, wenn man die Tab-Seite im Browser über den Druckdialog
      // als PDF sichert (etwa Safari „Als PDF sichern“); eingescannte Blätter genauso. Lesbar sind PDFs mit Bundzahlen als Schrift.
      setStatus(parsed.nText < 12
        ? `${f.name}: In dieser PDF sind die Tabs nur Bilder, keine Schrift. Die kann die Seite nicht lesen. Das passiert, wenn der Browser die Tab-Seite selbst als PDF sichert (im Druckdialog „Als PDF sichern“). Nimm die PDF, die Ultimate Guitar selbst erzeugt, oder die Guitar-Pro-Datei.`
        : `${f.name}: keine Tab-Zeilen gefunden. Die Seite liest Tabs (Bundzahlen auf Saitenlinien); reine Notenzeilen ohne Tab gehen nicht.`, true);
      return null;
    }
    const name = baseName(f.name), fid = keepFile(f.name, bytes, parsed);
    if(refillTracks('pdf', f.name, fid, parsed)) return [];
    return [newTrack('pdf', {name, parsed, file: f.name, fileId: fid, role: (/bass/i.test(name) || parsed.staves[0].nStrings <= 5) ? 'lh' : 'auto'})];
  }
  const res = await parseFile('gp', bytes);
  if(!res.tracks.length){ setStatus(`${f.name}: keine Spur mit Noten gefunden.`, true); return null; }
  const fid = keepFile(f.name, bytes, res);
  if(refillTracks('gp', f.name, fid, res)) return [];
  let pick = res.tracks.findIndex(g => /guit|gtr|git/i.test(g.name)); if(pick < 0) pick = 0;
  if(res.title) song.title = res.title;
  if(res.tempo) song.bpm = Math.round(res.tempo);
  if(res.tracks.length > 1) app.note += ` ${res.tracks.length} Spuren aus „${f.name}“ übernommen, eingeschaltet ist „${res.tracks[pick].name}“.`;
  return res.tracks.map((g, k) => newTrack('gp', {name: g.name, gp: g, file: f.name, fileId: fid, part: k, active: k === pick,
    role: (/bass/i.test(g.name) || (g.tuning.length && g.tuning.length <= 5)) ? 'lh' : 'auto'}));
}
