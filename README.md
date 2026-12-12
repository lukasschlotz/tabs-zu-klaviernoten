# Tabs zu Klaviernoten

Wandelt Gitarren- und Bass-Tabs in Klaviernoten für zwei Hände um: Text-Tabs, wie man sie etwa von Ultimate Guitar kopiert, Guitar-Pro-Dateien und Tab-PDFs. Mit Vorspielen, Drucken und MusicXML für MuseScore.

**Zur Seite:** https://lukasschlotz.github.io/tabs-zu-klaviernoten/

Alles läuft im Browser, es gibt keinen Server-Teil. Schriften und Bibliotheken liegen in `fonts/` und `lib/`, der Klavierklang in `klang/`, ihre Lizenzen in `lizenzen/`.

## Entwickeln

- Tests: `node tests/run.js` (ohne Abhängigkeiten). Sie laufen auch bei jedem Push über GitHub Actions.
- Offline-Speicher: `sw.js`. Wenn sich Dateien in `lib/` oder `fonts/` ändern, dort `VERSION` hochzählen. Der Klavierklang hat einen eigenen Speicher: Ändern sich Dateien in `klang/`, `KLANG` hochzählen.
