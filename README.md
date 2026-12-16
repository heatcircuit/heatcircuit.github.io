| Sprache | Oben rechts DE / EN (wird im Browser gemerkt; beim ersten Besuch nach Browsersprache) |
| Zoom | Mausrad, Touchpad auseinanderziehen, Knöpfe unten rechts, ⤢ = alles anzeigen || Ansicht verschieben | Werkzeug „Ansicht“ (H), rechte oder mittlere Maustaste ziehen, Leertaste + Ziehen, Pfeiltasten, Touchpad mit zwei Fingern, Umschalt + Mausrad (waagerecht) |# HeatCircuit

Webanwendung zum grafischen Modellieren und Simulieren thermischer Widerstandsnetzwerke (RC-Ersatzschaltbilder): Knoten und Bauteile zeichnen, Werte eingeben, stationär oder dynamisch simulieren und Parameter an Messdaten fitten.

Konzept und Planung: [PROJEKTPLANUNG.md](PROJEKTPLANUNG.md)

## Stand

**Phase 1 – Grundgerüst** (fertig)

- Oberfläche mit Menüleiste, Werkzeugleiste, Zeichenfläche (Zoom, Verschieben), Bauteiltabelle, Prüfhinweisen und unterem Bereich
- Datenmodell für Knoten, Widerstände (COND/CONV/RAD), Fluidstrom (FLOW), Kapazität, Temperatur- und Wärmestromquelle
- Projekte als Datei speichern/öffnen (`*.heatcircuit.json`) mit Strukturprüfung
- Automatische Zwischenspeicherung im Browser, Rückgängig/Wiederholen
- Beispielprojekt „Flachkollektor“

**Phase 2 – Editor** (fertig)

- Knoten per Klick setzen und direkt benennen
- Widerstände (COND/CONV/RAD) und Fluidstrom (FLOW) durch Anklicken zweier Knoten; parallele Bauteile werden automatisch versetzt
- Kapazität, Temperatur- und Wärmestromquelle durch Anklicken eines Knotens
- Verschieben per Ziehen (auch Mehrfachauswahl), Leitungen folgen orthogonal
- Einrasthilfe: Raster, Ausrichtungslinien, Gleichabstands-Vorschlag mit Bemaßung (Alt = aus)
- Rahmenauswahl, Strg/Umschalt+Klick, Strg+A, Entf (löscht angeschlossene Bauteile mit), R dreht, Doppelklick/F2 benennt

**Phase 3 – Werte und stationäre Rechnung** (fertig)

- Werte direkt in der Bauteiltabelle eingeben (Komma oder Punkt, z. B. `0,05` oder `1,5e-3`); fehlende Werte sind rot markiert
- Eigenschaften-Bereich für das gewählte Objekt: Name, Wert, Anfangstemperatur, Fluidrichtung umkehren
- Strahlung wahlweise linear (fester R) oder nichtlinear (ε, A, Sichtfaktor; exakt mit T⁴)
- Stationäre Rechnung (Knotenpotentialverfahren, LU-Zerlegung; Picard-Iteration bei nichtlinearer Strahlung) per Knopf oder Strg+Enter
- Prüfung vor dem Rechnen: fehlende Werte, fehlende Temperaturquelle, Knotengruppen ohne Bezugstemperatur, unbestimmter Fluideintritt
- Ergebnisse: Temperaturen farbig an den Knoten, Wärmeströme an den Bauteilen, Ergebnistabellen, Energiebilanz

**Phase 4 – Dynamische Simulation** (fertig)

- Quellen und Fluidströme wahlweise konstant, als Funktion (Sprung, Rampe, Sinus mit Vorschau) oder als Zeitreihe (aus Excel einfügen oder CSV/TXT laden; linear interpoliert)
- Einstellungen: Endzeit, Zeitschritt, Verfahren (implizites Euler oder Crank-Nicolson), Anfangszustand (Anfangstemperaturen oder stationäre Lösung)
- Rechnung im Hintergrund (Web Worker) mit Fortschrittsanzeige und Abbrechen
- Ergebnisse: Zeitverlaufsdiagramm für Temperaturen oder Wärmeströme (bis 8 Kurven, Zoom per Ziehen), Zeitschieber/Klick ins Diagramm zeigt die Werte des Zeitpunkts im Schaltbild, CSV-Export (Semikolon, Dezimalkomma)
- Unterer Bereich in der Höhe verstellbar (oberen Rand ziehen)

**Phase 5 – Formelrechner** (fertig)

- Knopf **ƒx** in jeder Tabellenzeile und im Eigenschaften-Bereich öffnet den Formelrechner für das Bauteil
- Wärmeleitung: ebene Wand, Zylinderschale, Kugelschale, Kontaktwiderstand
- Konvektion: h bekannt, Windnäherung h = 5,7 + 3,8·v, erzwungene Konvektion an der ebenen Platte (laminar/turbulent), freie Konvektion an senkrechter/geneigter (Churchill/Chu) und waagerechter Platte – mit temperaturabhängigen Stoffwerten für Luft und Wasser
- Strahlung: zwei Flächen oder Fläche gegen Umgebung, wahlweise linearisiert oder als nichtlineare Parameter übernommen
- Kapazität (ρ·V·c, Schicht, m·c), Fluidstrom (aus Volumenstrom mit Wasser/Glykol/Luft, aus Massenstrom), Einstrahlung τ·α·G·A, elektrische Leistung, Himmelstemperatur (Swinbank)
- Zwischenergebnisse (Re, Pr, Ra, Nu, h …) und Hinweise bei verlassenem Gültigkeitsbereich
- Materialbibliothek (λ, ρ, c) mit eigenen Materialien (im Browser gespeichert)
- Die Eingaben werden am Bauteil gespeichert; erneutes Öffnen zeigt sie wieder. Direktes Ändern des Werts löst die Verknüpfung.

**Phase 6 – Editor-Komfort** (fertig)

- Leiste über der Zeichenfläche, sobald etwas gewählt ist: Kopieren, Ausschneiden, Einfügen, Duplizieren, Drehen, Löschen
- Ausrichten (links, mittig, rechts, oben, mittig, unten) ab 2 Objekten, gleichmäßig verteilen (horizontal/vertikal) ab 3 Objekten
- Kopieren übernimmt Werte, Formeln und Zeitverläufe; doppelte Namen werden durchnummeriert (Glas → Glas_2, N1 → N2); ein Bauteil ohne seine Knoten kopiert die Knoten mit
- Die Zwischenablage gilt auch für andere Projekte und Browser-Tabs

**Phase 7 – Fitting** (fertig)

- Reiter „Fitting“: Messdaten als CSV/Text laden oder einfügen (Trennzeichen, Dezimalkomma, Kopfzeile und Datum/Uhrzeit werden erkannt); „Beispieldaten“ passt zum Beispielprojekt
- Messspalten Knoten zuordnen (Vergleich) oder als Eingang einer Temperatur-/Wärmestromquelle verwenden (wird als Zeitreihe übernommen); passende Namen werden automatisch zugeordnet
- Anzupassende Werte ankreuzen, Grenzen optional (sonst Startwert ÷ 10 … × 10); Auswertezeitraum einschränkbar
- Levenberg-Marquardt im Hintergrund mit Fortschritt und Abbrechen; Ergebnis mit Unsicherheit (± σ), RMSE je Messgröße, Warnungen bei Grenzen und stark korrelierten Parametern, Diagramm Messung / Start / angepasst
- „Werte übernehmen“ schreibt die Werte in die Bauteile (Strg+Z macht es rückgängig); Messdaten und Zuordnung werden mit dem Projekt gespeichert

**Phase 8 – Veröffentlichung, Teil 1** (fertig)

- Automatisches Veröffentlichen auf GitHub Pages bei jedem Push auf `main` (`.github/workflows/deploy.yml`, vorher laufen die Tests)
- Anonyme, cookielose Nutzungsstatistik mit Umami: Seitenaufrufe und genutzte Funktionen (Simulation, Fitting, Formelrechner, Speichern …), nie Projektinhalte; nur aktiv, wenn die GitHub-Variable `UMAMI_WEBSITE_ID` gesetzt ist; abschaltbar in der Datenschutzerklärung, „Do Not Track“ wird beachtet
- Impressum und Datenschutzerklärung als kleine Links unten rechts

Einrichten (einmalig):

1. Repository öffentlich stellen, Settings → Pages → Source „GitHub Actions“. Die Seite liegt unter `https://heatcircuit.github.io` (Repository `heatcircuit/heatcircuit.github.io` der Organisation `heatcircuit`).
2. Eigene Domain `www.heatcircuit.de`: Domain bei einem Anbieter registrieren und im DNS eintragen:
   - `www` → CNAME → `heatcircuit.github.io`
   - `@` (ohne www) → A-Einträge `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153` (GitHub leitet dann auf www weiter)
3. GitHub: Settings → Pages → Custom domain `www.heatcircuit.de` → nach der DNS-Prüfung „Enforce HTTPS“ anhaken. Empfohlen: Profil-Settings → Pages → „Add a domain“ und `heatcircuit.de` verifizieren (schützt vor Übernahme der Domain durch andere).
$1
**Phase 8 – Veröffentlichung, Teil 2** (fertig)

- Menü „Beispiele“ mit drei Projekten: Flachkollektor, Außenwand (Mauerwerk + Dämmung im Tagesgang, dynamisch über 4 Tage) und Kühlkörper (Leistungshalbleiter 25 W, Aufheizen); Werte mit Formelrechner hinterlegt
- „Hilfe“: Kurzanleitung in fünf Schritten und Tastenübersicht
- Ansicht verschieben auch mit Werkzeug „Ansicht“ (H), rechter Maustaste, Pfeiltasten und Touchpad
- Bauteiltabelle passt immer in den rechten Bereich (ƒx-Spalte sichtbar); Breite des Bereichs per Ziehen am linken Rand änderbar (Doppelklick = Standard)
- Beschreibung und Vorschau für Suchmaschinen und Links in sozialen Medien

### Bedienung

| Aktion | Wie |
|---|---|
| Ansicht verschieben | mittlere Maustaste oder Leertaste + Ziehen |
| Zoom | Mausrad, Knöpfe unten rechts, ⤢ = alles anzeigen |
| Einrasten aus | Alt gedrückt halten |
| Abbrechen / Werkzeug beenden | Esc |
| Berechnen (stationär oder dynamisch) | Strg+Enter |
| Formelrechner: Ergebnis übernehmen / schließen | Strg+Enter / Esc |
| Kopieren / Ausschneiden / Einfügen / Duplizieren | Strg+C / Strg+X / Strg+V / Strg+D |

## Entwicklung

Voraussetzung: [Node.js](https://nodejs.org) (LTS).

```powershell
npm install        # Abhängigkeiten installieren (einmalig)
npm run dev        # Entwicklungsserver auf http://localhost:5173
npm test           # Tests ausführen
npm run build      # Fertige Webseite nach dist/ bauen
```

## Projektstruktur

```
src/
  model/    Datenmodell, Prüfung, Dateiformat, Beispielprojekt
  editor/   Zeichenfläche, Symbole, Leitungsführung
  panels/   Menü, Werkzeugleiste, Bauteiltabelle, unterer Bereich
  store/    Anwendungszustand, Undo/Redo, Zwischenspeicherung, Datei-Aktionen
  ui/       Hilfsfunktionen für die Anzeige
tests/      Unit-Tests (Vitest)
```

## Lizenz

© 2026 Dominik Allgaier. Alle Rechte vorbehalten. Der Quellcode ist einsehbar, darf aber ohne Zustimmung nicht weiterverwendet oder weitergegeben werden. Mitgelieferte Bibliotheken (React, Zustand, uPlot) stehen unter der MIT-Lizenz, siehe Impressum in der App.
