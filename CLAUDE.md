# Tabs zu Klaviernoten

Statische Seite ohne Build-Schritt und ohne Server-Teil, veröffentlicht über GitHub Pages (Branch `main`). Zielgruppe: der Pianist einer Band, der Gitarren-Tabs und Akkord-Sheets (meist von Ultimate Guitar) als Klaviernoten braucht. Oberfläche und Texte auf Deutsch.

## Aufbau
- Fast alles steht in `index.html`. Der reine Rechenteil liegt zwischen `/*PURE*/` und `/*/PURE*/` und greift nicht aufs DOM zu, damit die Tests ihn ohne Browser laden können.
- Spurarten: `text` (Text-Tab), `chords` (Akkord-Sheet → Begleitung), `gp` (Guitar Pro über alphaTab), `pdf` (Tab-PDF über PDF.js). `mergeTracks` führt die Spuren nach Priorität zum Klaviersatz zusammen.
- Zeiten in Vierteln; Notenwerte werden in 24steln einer Viertel gerechnet (Triolen).

## Regeln
- Vor jedem Commit `node tests/run.js`. Neue Funktionen im PURE-Teil in `tests/harness.js` (NAMES) eintragen und testen. GitHub Actions führt die Tests bei jedem Push aus.
- Keine fremden Server einbinden (Datenschutz): Bibliotheken liegen in `lib/`, Schriften in `fonts/`, Lizenzen in `lizenzen/` und auf `impressum.html`.
- Offline-Speicher `sw.js`: bei Änderungen in `lib/`, `fonts/` oder `icons/` die `VERSION` hochzählen. Der Klavierklang in `klang/` wird erst beim ersten Anhören geladen und liegt in einem eigenen Speicher: bei Änderungen dort `KLANG` hochzählen.
- Commits mit der GitHub-noreply-Adresse aus der repo-lokalen git-Konfiguration, nie mit einer privaten Mail.
- Veröffentlichen heißt: Push auf `main`. Nach etwa einer Minute ist https://lukasschlotz.github.io/tabs-zu-klaviernoten/ aktuell.

## Arbeiten
- Vorschau: `python3 -m http.server 8765` im Projektordner, dann http://localhost:8765.
- Weil fast alles in `index.html` steht, arbeiten parallele Sitzungen am besten je in einem eigenen Worktree und Branch; zusammenführen nacheinander, Tests nach jedem Merge.
