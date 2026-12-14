// Offline-Speicher für „Tabs zu Klaviernoten“.
// Seiten und eigene Programmteile (js/, css/): erst online versuchen (neue Version), sonst gespeicherte Kopie.
// Bibliotheken, Schriften, Bilder: aus dem Speicher, im Hintergrund auffrischen.
// Ändern sich Dateien in lib/, fonts/, icons/, css/ oder js/, VERSION hochzählen. Neue Dateien in css/ und js/ hier eintragen
// (ein Test prüft das).
// Klavierklang (klang/): erst beim ersten Anhören geladen, dann in einem eigenen Speicher, der neue Versionen übersteht.
// Ändern sich Dateien in klang/, KLANG hochzählen.
// MP3-Erkennung (lib/mp3/: TensorFlow.js, Basic-Pitch-Modell): ebenso erst beim ersten Auswerten, eigener Speicher MODELL.
// Ändern sich Dateien in lib/mp3/, MODELL hochzählen.
const VERSION = 'tabklavier-3';
const KLANG = 'tabklavier-klang-1';
const MODELL = 'tabklavier-modell-1';
const FILES = [
  './', 'index.html', 'impressum.html', 'favicon.svg', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  'fonts/archivo-latin-400-normal.woff2', 'fonts/archivo-latin-600-normal.woff2', 'fonts/archivo-latin-800-normal.woff2',
  'fonts/jetbrains-mono-latin-400-normal.woff2', 'fonts/jetbrains-mono-latin-600-normal.woff2',
  'lib/vexflow.js', 'lib/alphaTab.min.js', 'lib/pdf.min.js', 'lib/pdf.worker.min.js',
  'css/app.css', 'js/app.js', 'js/kern/akkorde.js', 'js/kern/beispiel.js', 'js/kern/guitarpro.js', 'js/kern/index.js',
  'js/kern/klaviermodus.js', 'js/kern/midi.js', 'js/kern/mp3.js', 'js/kern/musicxml.js', 'js/kern/notenwerte.js',
  'js/kern/pdf.js', 'js/kern/probe.js', 'js/kern/rhythmus.js', 'js/kern/songliste.js', 'js/kern/teilen.js', 'js/kern/texttab.js',
  'js/kern/tonhoehen.js', 'js/kern/ueben.js', 'js/kern/wiederholungen.js', 'js/kern/zusammenfuehren.js', 'js/mp3/worker.js',
  'js/oberflaeche/basis.js', 'js/oberflaeche/dateien.js', 'js/oberflaeche/einstellungen.js', 'js/oberflaeche/klang.js',
  'js/oberflaeche/mp3.js', 'js/oberflaeche/navigation.js', 'js/oberflaeche/noten.js', 'js/oberflaeche/notenbild.js',
  'js/oberflaeche/probenmodus.js', 'js/oberflaeche/quelle.js', 'js/oberflaeche/songliste.js', 'js/oberflaeche/speicher.js',
  'js/oberflaeche/spuren.js', 'js/oberflaeche/teilen.js', 'js/oberflaeche/zustand.js'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('tabklavier-') && k !== VERSION && k !== KLANG && k !== MODELL).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function fromNetwork(req, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    // no-cache: beim Server nachfragen (sonst 304) statt einer bis zu 10 Minuten alten Kopie aus dem HTTP-Cache des Browsers
    fetch(req, { cache: 'no-cache' }).then(r => { clearTimeout(t); resolve(r); }, err => { clearTimeout(t); reject(err); });
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const path = new URL(req.url).pathname, store = path.includes('/klang/') ? KLANG : path.includes('/lib/mp3/') ? MODELL : null;
  if (store) {
    e.respondWith(caches.open(store).then(c => c.match(req).then(hit => hit || fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; }))));
    return;
  }
  // Seite und eigene Programmteile (js/, css/) erst online: Sie gehören zusammen, alte und neue Module dürfen sich nicht mischen
  const own = /\/(js|css)\//.test(path);
  if (req.mode === 'navigate' || own) {
    e.respondWith(fromNetwork(req, 4000)
      .then(r => { if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(req, copy)); } return r; })
      .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || (own ? Response.error() : caches.match('index.html')))));
    return;
  }
  e.respondWith(caches.match(req).then(hit => {
    const net = fetch(req).then(r => { if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(req, copy)); } return r; });
    if (hit) { net.catch(() => {}); return hit; }
    return net;
  }));
});
