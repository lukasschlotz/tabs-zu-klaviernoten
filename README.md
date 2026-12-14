# Tabs zu Klaviernoten

Macht aus Tab-PDFs (etwa von Ultimate Guitar), Guitar-Pro-Dateien, Akkord-Sheets und MP3s Klaviernoten für zwei Hände. Drei Schritte: Song, Spuren, Noten. Mit Vorspielen und Üben, Probenmodus fürs iPad, Drucken, MIDI und MusicXML für MuseScore. Aus einer MP3 erkennt die Seite Tempo, Akkorde und Basslinie als Rohentwurf.

**Zur Seite:** https://lukasschlotz.github.io/tabs-zu-klaviernoten/

Alles läuft im Browser, es gibt keinen Server-Teil und keinen Build-Schritt. Schriften und Bibliotheken liegen in `fonts/` und `lib/` (die MP3-Erkennung in `lib/mp3/`), der Klavierklang in `klang/`, ihre Lizenzen in `lizenzen/`.

## Aufbau

- `index.html`: Gerüst der Bildschirme (Songliste, Song, Spuren, Noten, MP3, Hilfe), `css/app.css` das Aussehen.
- `js/kern/`: der reine Rechenteil als ES-Module ohne DOM (Tab-Leser, Akkorde, Klaviersatz, MusicXML, MIDI, MP3-Auswertung …), `index.js` reicht alles weiter.
- `js/oberflaeche/`: die Bildschirme und Werkzeuge der Seite, `js/app.js` startet alles.
- `js/mp3/worker.js`: Web Worker für die MP3-Erkennung (Basic Pitch mit TensorFlow.js).

## Entwickeln

- Vorschau: `python3 -m http.server 8765` im Projektordner, dann http://localhost:8765.
- Tests: `node tests/run.js` (ohne Abhängigkeiten). Sie laufen auch bei jedem Push über GitHub Actions.
- Offline-Speicher: `sw.js`. Ändern sich Dateien in `lib/`, `fonts/`, `icons/`, `css/` oder `js/`, dort `VERSION` hochzählen; neue Dateien in `css/` und `js/` in `FILES` eintragen (ein Test prüft das). Seite und eigene Programmteile kommen zuerst aus dem Netz, damit alte und neue Module sich nicht mischen. Klavierklang (`klang/`) und MP3-Modell (`lib/mp3/`) haben eigene Speicher, die erst bei Bedarf gefüllt werden: bei Änderungen `KLANG` bzw. `MODELL` hochzählen.
