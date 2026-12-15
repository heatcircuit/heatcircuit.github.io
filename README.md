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
