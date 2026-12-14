/* Teilen per Link (#song=…) und geteilte Links öffnen */
import { shareBytes, packShare, decodeShare, cleanState, songName, SHARE_PREFIX } from '../kern/index.js';
import { $, setStatus, framed, coarse, PUBLIC_URL, on } from './basis.js';
import { app, getState } from './zustand.js';
import { store, openSong, addSong } from './speicher.js';

const SHARE_WARN = 8000, SHARE_MAX = 60000;
const LINK_KINDS = ['text', 'chords', 'notes'];   // PDF- und Guitar-Pro-Dateien passen nicht in einen Link
// Im Claude-Rahmen oder als Datei geöffnet zeigt der Link auf die öffentliche Seite
function shareBase(){ return !framed && /^https?:$/.test(location.protocol) ? location.origin + location.pathname : PUBLIC_URL; }
async function deflateNative(bytes){
  if(typeof CompressionStream === 'undefined') return null;
  const cs = new CompressionStream('deflate-raw');
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(cs)).arrayBuffer());
}
const linkState = st => ({s: st.s, t: st.t.filter(x => LINK_KINDS.includes(x.kind))});
export const shareState = () => linkState(getState());

// Der Link wird nach jedem Speichern vorbereitet, damit Kopieren direkt im Klick passiert (Safari verlangt das).
let cache = {key: '', url: ''};
export async function shareLink(){
  const st = shareState(), key = JSON.stringify(st);
  if(cache.key === key) return cache.url;
  const raw = shareBytes(st);
  let z = null; try { z = await deflateNative(raw); } catch (e) {}
  cache = {key, url: shareBase() + '#' + packShare(raw, z)};
  return cache.url;
}
on('saved', () => { shareLink().catch(() => {}); });

export function linkInfo(){
  const n = app.tracks.filter(t => LINK_KINDS.includes(t.kind)).length, files = app.tracks.length - n;
  if(!n) return {ok: false, text: 'Guitar-Pro-Dateien und PDFs passen nicht in einen Link. Nimm „Als Datei“.'};
  return {ok: true, text: files ? `Für die Band-Gruppe. Akkorde, MP3- und Text-Spuren kommen mit, PDF- und Guitar-Pro-Spuren (${files}) nicht: dafür „Als Datei“.`
    : 'Für die Band-Gruppe. Der Song steckt im Link selbst, nichts wird hochgeladen.'};
}
function sendLink(url){
  const n = url.length.toLocaleString('de-DE');
  if(url.length > SHARE_MAX){ setStatus(`Der Link wäre mit ${n} Zeichen zu lang zum Weitergeben. Nimm lieber „Als Datei“.`, true); return; }
  const extra = url.length > SHARE_WARN ? ` Achtung, der Link ist sehr lang (${n} Zeichen): Manche Messenger und Mail-Programme schneiden ihn ab.` : '';
  const box = $('shareBox'), btn = $('btnLink'); box.hidden = true;
  const done = msg => { setStatus(msg + extra, !!extra); btn.textContent = '✓ ' + (msg.startsWith('Link geteilt') ? 'Geteilt' : 'Kopiert'); setTimeout(() => { btn.textContent = 'Link kopieren'; }, 2000); };
  const manual = () => { box.value = url; box.hidden = false; box.focus(); box.select(); setStatus('Kopieren nicht erlaubt: Der Link ist markiert, mit Strg+C bzw. ⌘C kopieren.' + extra, !!extra); };
  const copy = () => { if(!navigator.clipboard || !navigator.clipboard.writeText) return manual();
    navigator.clipboard.writeText(url).then(() => done('Link kopiert. Wer ihn öffnet, bekommt den Song mit allen Einstellungen.'), manual); };
  // Auf iPad und Handy das Teilen-Menü, am Rechner die Zwischenablage
  if(navigator.share && coarse()){
    navigator.share({title: $('title').value.trim() || 'Klaviernoten', url}).then(() => done('Link geteilt.'), e => { if(!e || e.name !== 'AbortError') copy(); });
  } else copy();
}
export function shareNow(){
  const li = linkInfo();
  if(!li.ok){ setStatus(li.text, true); return; }
  const key = JSON.stringify(shareState());
  if(cache.key === key) sendLink(cache.url);
  else shareLink().then(sendLink, e => setStatus('Der Link konnte nicht erzeugt werden: ' + (e && e.message || e), true));
}

/* Geteilten Link öffnen: als neuer Song, oder den vorhandenen, wenn es ihn schon gibt. Liefert true, wenn ein Song offen ist. */
export function takeShare(){
  if(!location.hash.startsWith('#' + SHARE_PREFIX)) return false;
  let d = null, err = null;
  try { d = decodeShare(location.hash); } catch (e) { err = e; }
  // Der lange Teil nach dem # muss nicht in der Adresszeile bleiben, ein Neuladen fragt dann nicht noch einmal
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
  if(err){ setStatus('Geteilter Link: ' + err.message + ' Vielleicht wurde er beim Weitergeben abgeschnitten.', true); return false; }
  if(!d) return false;
  const same = st => JSON.stringify(cleanState(linkState(st))) === JSON.stringify(d);
  const known = store.lib.songs.find(x => same(x.state));
  if(known){ openSong(known.id); setStatus(`Diesen geteilten Song gibt es schon in deiner Songliste: „${songName(known.state)}“ ist geöffnet.`); return true; }
  addSong(d, `Geteilten Song${d.s.title ? ` „${d.s.title}“` : ''} geöffnet und in deine Songliste übernommen.`);
  return true;
}
