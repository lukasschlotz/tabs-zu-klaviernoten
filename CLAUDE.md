# Tabs zu Klaviernoten

Statische Seite ohne Build-Schritt und ohne Server-Teil, veröffentlicht über GitHub Pages (Branch `main`). Zielgruppe: der Pianist einer Band, der Gitarren-Tabs und Akkord-Sheets (meist von Ultimate Guitar) als Klaviernoten braucht. Oberfläche und Texte auf Deutsch.

## Aufbau
- Der reine Rechenteil liegt als ES-Module in `js/kern/` (ohne DOM, `index.js` reicht alles weiter), damit die Tests ihn ohne Browser laden können. Kein Build-Schritt: Die Seite lädt die Module direkt.
- Die Oberfläche liegt in `js/oberflaeche/` (je Bildschirm eine Datei, dazu Zustand, Speicher, Klang, Notenbild), `js/app.js` startet alles. Die Teile reden über `on`/`emit` aus `basis.js`; Navigation über die Adresse (`#liste`, `#quelle`, `#spuren`, `#noten`, `#hilfe`, `#gemeinsam`).
- Songliste mit Ordnern; Songs und Ordner tragen Kennung, `changed` (letzte Änderung am Inhalt) und `moved` (letztes Verschieben), Gelöschtes eine Löschmarke (`gone`, nur solange der gemeinsame Speicher verbunden ist). Der gemeinsame Speicher gleicht darüber mit `songs.json` und `dateien/` im privaten Repo ab: je Eintrag gewinnt beim Inhalt das neuere `changed`, beim Ordner das neuere `moved`. PDFs und Guitar-Pro-Dateien liegen im Cache Storage `klaviernoten-dateien` (ältere noch im localStorage). PDF.js läuft mit `isEvalSupported: false` (PDFs können aus dem gemeinsamen Speicher kommen). Tab-PDFs ohne Schrift (Tab-Seite im Browser als PDF gesichert, Tabs nur als Bild) liest `js/kern/bildtabs.js` aus den Bildpunkten: Notenlinien weg, Ziffern mit den Formen aus `js/kern/ziffern.js` vergleichen (dazu die Formen der Seite selbst); Taktnummern aus dem Bild zählen nur, wenn ein Nachbartakt dazu passt. Das Tempo über der ersten Zeile (♩ = 120, aus Schrift oder Bild) wird beim Übernehmen das Song-Tempo; ältere Songs mit dem voreingestellten Tempo bekommen es beim Öffnen.
- Spurarten: `chords` (Akkord-Sheet → Begleitung), `gp` (Guitar Pro über alphaTab), `pdf` (Tab-PDF über PDF.js) und `text` (Text-Tab, nur noch für ältere Songs und Links; nicht mehr in der Oberfläche anbieten, aber nie kaputt machen). `mergeTracks` führt die Spuren nach Priorität zum Klaviersatz zusammen.
- Liedtext (`js/kern/liedtext.js`): aus Akkord-Sheets (die Zeile direkt unter einer Akkordzeile, an den Akkordspalten geteilt, ganze Wörter) und aus Guitar Pro (Silben, Strophen als `v`). Im Takt als `lyrics: [{on, text, v}]`, gezeichnet unter der linken Hand. Die Hand-Rolle `none` („Nur Text“) spielt nicht mit, liefert aber Liedtext und Akkordnamen. In Tests und Beispielen nur selbst ausgedachte Zeilen, nie echte Liedtexte.
- Keine MP3-Erkennung: Sie wurde am 14.12.2026 bewusst wieder entfernt (jedes Instrument einzeln geht mit frei lizenzierten Modellen nicht). Quellen sind Tab-PDFs und Guitar-Pro-Dateien, je Instrument eine Spur. Nicht wieder einbauen, ohne Lukas zu fragen.
- Zeiten in Vierteln; Notenwerte werden in 24steln einer Viertel gerechnet (Triolen).

## Regeln
- Vor jedem Commit `node tests/run.js`. Neue Kern-Funktionen in `js/kern/` testen; was `js/kern/index.js` weiterreicht, ist in den Tests als `A.…` erreichbar. GitHub Actions führt die Tests bei jedem Push aus.
- Keine fremden Server einbinden (Datenschutz): Bibliotheken liegen in `lib/`, Schriften in `fonts/`, Lizenzen in `lizenzen/` und auf `impressum.html`. Einzige Ausnahme: der gemeinsame Speicher (`js/kern/abgleich.js`, `js/oberflaeche/gemeinsam.js`) spricht mit api.github.com, aber nur, wenn jemand selbst sein privates Repo und seinen Zugangsschlüssel einträgt. Der Schlüssel bleibt im Browser (`tabklavier.gemeinsam`), nie in Sicherung, Song-Datei oder Teilen-Link.
- Offline-Speicher `sw.js`: bei Änderungen in `lib/`, `fonts/`, `icons/`, `css/` oder `js/` die `VERSION` hochzählen; neue Dateien in `css/` und `js/` in `FILES` eintragen (ein Test prüft das). Der Klavierklang in `klang/` wird erst beim ersten Anhören geladen und liegt in einem eigenen Speicher: bei Änderungen dort `KLANG` hochzählen.
- Commits mit der GitHub-noreply-Adresse aus der repo-lokalen git-Konfiguration, nie mit einer privaten Mail.
- Veröffentlichen heißt: Push auf `main`. Nach etwa einer Minute ist https://lukasschlotz.github.io/tabs-zu-klaviernoten/ aktuell.

## Arbeiten
- Vorschau: `python3 -m http.server 8765` im Projektordner, dann http://localhost:8765.
- Weil fast alles in `index.html` steht, arbeiten parallele Sitzungen am besten je in einem eigenen Worktree und Branch; zusammenführen nacheinander, Tests nach jedem Merge.
