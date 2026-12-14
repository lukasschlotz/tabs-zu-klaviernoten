# Tabs zu Klaviernoten

Macht aus Tab-PDFs (etwa von Ultimate Guitar), Guitar-Pro-Dateien und Akkord-Sheets Klaviernoten für zwei Hände. Jedes Instrument wird eine eigene Spur, die sich einer Hand zuteilen lässt. Drei Schritte: Song, Spuren, Noten. Mit Vorspielen und Üben, Probenmodus fürs iPad, Drucken, MIDI und MusicXML für MuseScore. Songs lassen sich in Ordnern sortieren und auf Wunsch über ein eigenes privates GitHub-Repo zwischen Geräten und Bandmitgliedern abgleichen.

**Zur Seite:** https://lukasschlotz.github.io/tabs-zu-klaviernoten/

Alles läuft im Browser, es gibt keinen Server-Teil und keinen Build-Schritt. Nur wer den gemeinsamen Speicher einrichtet, verbindet die Seite mit seinem eigenen Repo über api.github.com. Schriften und Bibliotheken liegen in `fonts/` und `lib/`, der Klavierklang in `klang/`, ihre Lizenzen in `lizenzen/`.

## Aufbau

- `index.html`: Gerüst der Bildschirme (Songliste, Song, Spuren, Noten, Hilfe, Gemeinsamer Speicher), `css/app.css` das Aussehen.
- `js/kern/`: der reine Rechenteil als ES-Module ohne DOM (Tab-Leser, Akkorde, Klaviersatz, MusicXML, MIDI …), `index.js` reicht alles weiter.
- `js/oberflaeche/`: die Bildschirme und Werkzeuge der Seite, `js/app.js` startet alles.

## Entwickeln

- Vorschau: `python3 -m http.server 8765` im Projektordner, dann http://localhost:8765.
- Tests: `node tests/run.js` (ohne Abhängigkeiten). Sie laufen auch bei jedem Push über GitHub Actions.
- Offline-Speicher: `sw.js`. Ändern sich Dateien in `lib/`, `fonts/`, `icons/`, `css/` oder `js/`, dort `VERSION` hochzählen; neue Dateien in `css/` und `js/` in `FILES` eintragen (ein Test prüft das). Seite und eigene Programmteile kommen zuerst aus dem Netz, damit alte und neue Module sich nicht mischen. Der Klavierklang (`klang/`) hat einen eigenen Speicher, der erst beim ersten Anhören gefüllt wird: bei Änderungen `KLANG` hochzählen.
