/* Kleine Werkzeuge für alle Bildschirme: Elemente, Meldungen, Ereignisse, Herunterladen. */
export const $ = id => document.getElementById(id);
export const escH = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export let framed = true;
try { framed = window.self !== window.top; } catch (e) {}
export const reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
export const coarse = () => !!(window.matchMedia && matchMedia('(pointer:coarse)').matches);
export const PUBLIC_URL = 'https://lukasschlotz.github.io/tabs-zu-klaviernoten/';

/* Meldung unten: Hinweise verschwinden nach einigen Sekunden, Fehler bleiben, bis man sie schließt oder eine neue kommt */
let mT = 0, lastMsg = '';
export function setStatus(msg, err){
  const box = $('meldung');
  clearTimeout(mT);
  lastMsg = msg || '';
  if(!msg){ box.hidden = true; return; }
  $('meldungText').textContent = msg;
  box.classList.toggle('err', !!err);
  box.hidden = false;
  if(!err) mT = setTimeout(() => { box.hidden = true; }, Math.min(12000, 4000 + msg.length * 40));
}
export const statusText = () => $('meldung').hidden ? '' : lastMsg;
export function initStatus(){ $('meldungZu').addEventListener('click', () => setStatus('')); }

/* Einfache Ereignisse zwischen den Modulen (ohne gegenseitige Importe) */
const subs = {};
export function on(name, fn){ (subs[name] = subs[name] || []).push(fn); }
export function emit(name, ...args){ (subs[name] || []).forEach(fn => { try { fn(...args); } catch (e) { console.error(e); } }); }

/* Datei herunterladen; im eingebetteten Fenster gesperrt (der Aufrufer kümmert sich darum) */
export function download(name, data, type){
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], {type}));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
/* Auf iPad und Handy über das Teilen-Menü (AirDrop, Dateien …), sonst herunterladen. Liefert 'shared', 'saved' oder 'aborted'. */
export async function sendFile(name, data, type){
  const file = typeof File !== 'undefined' ? new File([data], name, {type}) : null;
  if(file && coarse() && navigator.canShare && navigator.canShare({files: [file]})){
    try { await navigator.share({files: [file], title: name}); return 'shared'; }
    catch (e) { if(e && e.name === 'AbortError') return 'aborted'; }
  }
  download(name, data, type);
  return 'saved';
}
export function fileBaseName(title, fallback){
  return (title || '').trim().replace(/[^\w\-äöüÄÖÜß ]+/g, '').trim() || fallback || 'klaviernoten';
}

/* Symbole (Linien-Icons, Farbe aus der Schrift) */
export const ICON = {
  grip: '<svg width="16" height="22" viewBox="0 0 16 22" fill="currentColor" aria-hidden="true"><circle cx="5" cy="5" r="1.7"/><circle cx="11" cy="5" r="1.7"/><circle cx="5" cy="11" r="1.7"/><circle cx="11" cy="11" r="1.7"/><circle cx="5" cy="17" r="1.7"/><circle cx="11" cy="17" r="1.7"/></svg>',
  play: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
  stop: '<svg width="18" height="18" viewBox="0 0 24 24" fill="#ff5b2e" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
  regler: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
  dots: '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>',
  check: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>'
};
