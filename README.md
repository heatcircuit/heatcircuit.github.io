# HeatCircuit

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

### Bedienung

| Aktion | Wie |
|---|---|
| Ansicht verschieben | mittlere Maustaste oder Leertaste + Ziehen |
| Zoom | Mausrad, Knöpfe unten rechts, ⤢ = alles anzeigen |
| Einrasten aus | Alt gedrückt halten |
| Abbrechen / Werkzeug beenden | Esc |
| Stationär berechnen | Strg+Enter |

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

MIT – siehe [LICENSE](LICENSE).
