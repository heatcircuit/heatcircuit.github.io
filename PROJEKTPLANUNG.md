# HeatCircuit – Projektplanung

**Arbeitstitel:** HeatCircuit – Editor und Simulator für thermische Widerstandsnetzwerke
**Stand:** 15.12.2026 · Planungsphase (Entwurf v0.2)
**Status:** Konzept – Entscheidungen siehe Kapitel 12, verbleibende offene Fragen siehe Kapitel 12.2

---

## 1. Ziel und Vision

HeatCircuit ist eine frei zugängliche Webanwendung, mit der man ein thermisches System (z. B. Solarkollektor, Gehäuse, Wand, Elektronikbaugruppe) als **thermisches Ersatzschaltbild (RC-Netzwerk)** grafisch aufbaut, parametriert und simuliert.

Kernablauf aus Nutzersicht:

1. **Zeichnen** – Temperaturknoten platzieren, mit Widerständen (COND / CONV / RAD), Kapazitäten und Quellen verbinden.
2. **Benennen** – jedes Bauteil bekommt einen eindeutigen Namen.
3. **Parametrieren** – Werte in einer automatisch erzeugten Bauteiltabelle eingeben, direkt oder über einen Formelrechner.
4. **Simulieren** – stationär (Steady State) oder dynamisch (Temperaturverlauf über die Zeit).
5. **Fitten** – gemessene Temperaturverläufe Knoten zuordnen und Parameter iterativ anpassen lassen.
6. **Speichern / Laden** – Schaltbild und Parameter jederzeit als Datei sichern und wieder öffnen.

---

## 2. Grundsatzentscheidungen (Vorschlag)

| Thema | Vorschlag | Begründung |
|---|---|---|
| Architektur | **Reine Client-Anwendung (Single Page App), kein Server-Backend** | Rechnungen sind klein (Matrizen mit ~10–500 Knoten) und laufen problemlos im Browser. Kein Server = keine Betriebskosten, kein Datenschutzproblem, keine Nutzerkonten nötig. |
| Hosting | Statisches Hosting (GitHub Pages, Netlify oder Cloudflare Pages) | Kostenlos, frei im Internet erreichbar, einfache Updates per Git. |
| Sprache | **TypeScript** | Typsicherheit im Datenmodell und in der Numerik, gute Wartbarkeit. |
| UI-Framework | **React** + Vite (Build-Tool) | Großes Ökosystem, gut für Tabellen, Dialoge, Zustandsverwaltung. |
| Zeichenfläche | **SVG**, selbst gebauter Editor (React-Komponenten) | Volle Kontrolle über Einrasthilfe, orthogonale Leitungsführung und Symbole; SVG ist scharf beim Zoomen und einfach als Bild exportierbar. |
| Zustand | Zustand-Store (Bibliothek „Zustand“) + Undo/Redo-Verlauf | Leichtgewichtig; Undo/Redo ist für einen Editor Pflicht. |
| Numerik | Eigene kleine Matrix-Bibliothek (dichte LU-Zerlegung) in TypeScript | „Einfache Matrixberechnungen“ wie gewünscht, nachvollziehbar und testbar. Optional später schneller über Sparse-Löser. |
| Rechnen im Hintergrund | **Web Worker** für Transient-Simulation und Fitting | Die Oberfläche bleibt bedienbar, Fortschrittsanzeige und Abbrechen möglich. |
| Diagramme | uPlot (schnell, klein) oder Plotly (komfortabler) | Temperaturverläufe mit vielen Punkten flüssig darstellen. |
| Speichern | JSON-Datei (`.heatcircuit.json`) zum Herunterladen / Hochladen + automatische Zwischenspeicherung im Browser (localStorage/IndexedDB) | Kein Konto nötig, Dateien lassen sich weitergeben und versionieren. |
| Sprache der Oberfläche | Deutsch zuerst, Texte so abgelegt, dass Englisch später leicht ergänzt werden kann | Siehe offene Frage F12. |
| Tests | Vitest (Numerik/Logik), Playwright (Bedienabläufe im Browser) | Numerik wird gegen analytische Lösungen geprüft. |

---

## 3. Bildschirmaufbau (Layout)

```
┌───────────────────────────────────────────────────────────────────────────┐
│ Menüleiste: Datei (Neu/Öffnen/Speichern/Export) · Bearbeiten · Ansicht · ? │
├──────┬───────────────────────────────────────────────┬────────────────────┤
│Werk- │                                               │ Bauteiltabelle     │
│zeug- │                                               │ ┌───┬──────┬─────┐ │
│leiste│          Grafischer Editor (Zeichenfläche)    │ │Typ│Name  │Wert │ │
│      │                                               │ ├───┼──────┼─────┤ │
│ ↖ Auswahl                                            │ │ R │R_abs │0.12 │ │
│ ● Knoten                                             │ │ C │C_abs │ 850 │ │
│ ▭ COND                                               │ └───┴──────┴─────┘ │
│ ▭ CONV                                               │ [ƒx Formelrechner] │
│ ▭ RAD    │                                           ├────────────────────┤
│ ═ Kapaz. │                                           │ Eigenschaften des  │
│ ⊖ T-Quelle                                           │ gewählten Bauteils │
│ ⊕ Q-Quelle                                           │                    │
├──────┴───────────────────────────────────────────────┴────────────────────┤
│ Unterer Bereich (ein-/ausklappbar): Simulation · Ergebnisse · Fitting     │
│ [▶ Stationär] [▶ Dynamisch]  t_end=… dt=…   Diagramm der Knotentemperaturen │
└───────────────────────────────────────────────────────────────────────────┘
```

- Der rechte Bereich ist in der Breite verstellbar; die Tabelle ist filter- und sortierbar.
- Auswahl in der Tabelle ⇄ Auswahl im Editor sind gekoppelt (Klick auf Zeile markiert das Bauteil und umgekehrt).
- Unten liegen Simulation, Ergebnisse und Fitting als Reiter.

---

## 4. Grafischer Editor

### 4.1 Bauteile und Symbole

| Bauteil | Symbol | Anschlüsse | Kennwert (Einheit) |
|---|---|---|---|
| Temperaturknoten | gefüllter Punkt mit Namen | beliebig viele | Anfangstemperatur T₀ (°C) |
| Widerstand COND | Rechteck mit „COND“ | 2 Knoten | R (K/W) |
| Widerstand CONV | Rechteck mit „CONV“ | 2 Knoten | R (K/W) |
| Widerstand RAD | Rechteck mit „RAD“ | 2 Knoten | R (K/W) bzw. εσA-Größe (siehe 6.4) |
| Wärmekapazität | Kondensatorsymbol (zwei Platten) | 1 Knoten (gegen Bezugspunkt) | C (J/K) |
| Temperaturquelle | Kreis mit „T“ | 1 Knoten | T (°C), konstant oder Zeitreihe |
| Wärmestromquelle | Kreis mit Pfeil / „Q“ | 1 Knoten | Q̇ (W), konstant oder Zeitreihe |
| Fluidstrom (FLOW) | Rechteck mit „FLOW“ und Richtungspfeil | 2 Knoten (Eintritt → Austritt) | ṁ·cₚ (W/K), konstant oder Zeitreihe; alternativ ṁ (kg/s) und cₚ (J/(kg·K)) |

> Hinweis: Eine **Temperaturquelle** legt die Knotentemperatur fest (Randbedingung, z. B. Umgebung 20 °C). Eine **Wärmestromquelle** speist Leistung ein (z. B. absorbierte Sonnenstrahlung 800 W). Beide gibt es, beide können konstant oder zeitabhängig sein (entschieden, F2/F3).
>
> **Fluidstrom (FLOW):** Bildet den Wärmetransport durch ein strömendes Medium ab (z. B. Wärmeträger im Solarkollektor). Anders als ein Widerstand ist er **gerichtet**: Das Fluid trägt die Temperatur des Eintrittsknotens zum Austrittsknoten. Zwischen zwei Knoten mehrere Bauteile parallel sind erlaubt (z. B. CONV und RAD) – die Symbole werden automatisch nebeneinander versetzt (entschieden, F5/F7).

### 4.2 Bedienabläufe

**Knoten platzieren**
1. Werkzeug „Knoten“ wählen (oder aus der Werkzeugleiste auf die Fläche ziehen).
2. Beim Bewegen zeigt die **Einrasthilfe** Hilfslinien (siehe 4.3).
3. Loslassen → Knoten entsteht, ein Namensfeld öffnet sich direkt am Knoten (Vorschlag „N1“, „N2“ …, sofort überschreibbar).

**Widerstand einfügen**
1. Typ wählen (COND / CONV / RAD).
2. Ersten Knoten anklicken → gestrichelte Vorschaulinie folgt der Maus.
3. Zweiten Knoten anklicken → Rechteck mit Abkürzung erscheint mittig zwischen den Knoten, Namensfeld öffnet sich (Vorschlag „R1“ …).
4. Esc bricht ab.

**Kapazität / Quellen einfügen**
- Typ wählen, Knoten anklicken → Symbol erscheint versetzt neben dem Knoten (z. B. darunter) mit Verbindungsstrich; Bezugssymbol (Masse) wird mitgezeichnet.

**Nachträglich verschieben (wie EPLAN)**
- Knoten, Widerstände, Kapazitäten und Quellen sind frei verschiebbar (einzeln oder als Mehrfachauswahl per Rahmen / Strg+Klick).
- Verbindungsleitungen werden **automatisch neu geführt** (orthogonal, siehe 4.4).
- Widerstände lassen sich drehen (horizontal / vertikal, Taste R).

**Allgemein**
- Zoom (Mausrad), Verschieben der Ansicht (Leertaste + Ziehen oder mittlere Maustaste).
- Undo/Redo (Strg+Z / Strg+Y), Kopieren/Einfügen, Entf zum Löschen (löscht angeschlossene Bauteile mit Rückfrage).
- Doppelklick auf ein Bauteil → Umbenennen.
- Namensprüfung: eindeutig, nicht leer; ungültige Namen werden rot markiert.

### 4.3 Einrasthilfe

Drei Stufen, die zusammenwirken (jeweils mit Alt-Taste temporär abschaltbar):

1. **Raster:** Unterlegtes Punktraster (z. B. 20 px), Positionen rasten darauf ein. Rasterweite einstellbar.
2. **Ausrichtungslinien:** Liegt die Maus auf gleicher x- oder y-Höhe wie ein bestehender Knoten, erscheint eine Hilfslinie und der Knoten rastet ein → saubere Reihen und Spalten.
3. **Gleichabstands-Hilfe:** Liegen bereits zwei Knoten in einer Reihe mit Abstand d, wird beim dritten die Position im Abstand d vorgeschlagen und mit einer Bemaßung „d = …“ angezeigt.

Zusätzlich: Befehle „Auswahl horizontal/vertikal ausrichten“ und „gleichmäßig verteilen“.

### 4.4 Leitungsführung

- Verbindungen sind **orthogonal** (nur waagerechte und senkrechte Segmente), wie in Schaltplänen üblich.
- Ein Widerstand hat zwei Anschlusspunkte (links/rechts bzw. oben/unten je nach Drehung). Die Leitung läuft vom Knoten zum Anschlusspunkt mit höchstens einem bis zwei Knicken („L“- oder „Z“-Form).
- Die Route wird bei jeder Verschiebung neu berechnet. Version 1: einfache Regel (Z-Form mit Knick in der Mitte). Später optional: Umgehung von Hindernissen.
- Mehrere Leitungen am selben Knoten sind erlaubt; Knoten wird als Verbindungspunkt gezeichnet.

### 4.5 Ergebnisanzeige im Editor

- Nach einer Simulation werden die Temperaturen an den Knoten angezeigt und die Knoten farbig eingefärbt (Farbskala kalt → warm).
- Optional: Wärmestrom durch jeden Widerstand als Zahl am Symbol (W).
- Im dynamischen Fall: Zeitschieber, mit dem man durch den Verlauf „scrollen“ kann.

---

## 5. Bauteiltabelle (rechts)

- Entsteht **automatisch** aus dem Schaltbild; jedes neue Bauteil erscheint sofort als Zeile.
- Spalten: Typ · Name · Verbindung (z. B. „N1 – N2“) · Wert · Einheit · Ursprung (direkt / Formel) · ggf. „wird gefittet“.
- Werte direkt in der Zelle editierbar; Einheit wird angezeigt, Eingabe in technischer Schreibweise (`1.5e-3`, `1,5 m`) – Komma und Punkt als Dezimaltrennzeichen.
- Fehlende oder ungültige Werte rot markiert; Simulation ist erst möglich, wenn alle Pflichtwerte gesetzt sind.
- Gruppierung nach Typ (Knoten, Widerstände, Kapazitäten, Quellen).
- Knopf **„ƒx“** in jeder Zeile öffnet den Formelrechner für genau dieses Bauteil.

---

## 6. Formelrechner (Dialog)

Öffnet sich per Knopfdruck für ein Bauteil. Man wählt eine Formel, gibt die Größen ein, sieht das Ergebnis und übernimmt es in die Tabelle. **Die Eingabegrößen werden mitgespeichert**, sodass die Berechnung später nachvollziehbar und änderbar bleibt (und beim Fitting optional z. B. h statt R angepasst werden kann).

### 6.1 Wärmeleitung (COND)
- Ebene Wand: R = L / (λ · A)
- Zylinderschale (Rohr): R = ln(r₂/r₁) / (2π · λ · L)
- Kugelschale: R = (1/r₁ − 1/r₂) / (4π · λ)
- Kontaktwiderstand: R = R″ / A
- Materialbibliothek mit λ, ρ, c (Kupfer, Aluminium, Glas, Mineralwolle, Luft, …), erweiterbar durch den Nutzer.

### 6.2 Konvektion (CONV)
- Grundformel: R = 1 / (h · A)
- h direkt eingeben **oder** aus Korrelationen berechnen:
  - Erzwungene Konvektion an ebener Platte (laminar/turbulent, über Re, Pr, Nu)
  - Freie Konvektion an senkrechter/geneigter/waagerechter Platte (über Ra, Nu)
  - Windabhängige Näherung für Außenflächen (z. B. h = 5,7 + 3,8 · v, typisch für Solarkollektoren)
  - Stoffwerte von Luft/Wasser temperaturabhängig aus Tabelle

### 6.3 Wärmekapazität
- C = m · c bzw. C = ρ · V · c (mit Materialbibliothek)

### 6.4 Strahlung (RAD)
- Zwei Flächen (Strahlungsaustausch): R = (1−ε₁)/(ε₁A₁) + 1/(A₁F₁₂) + (1−ε₂)/(ε₂A₂), geteilt durch σ · (T₁² + T₂²)(T₁ + T₂)
- Fläche gegen große Umgebung / Himmel: R = 1 / (ε · σ · A · (T₁² + T₂²)(T₁ + T₂))
- **Problem:** Der Strahlungswiderstand hängt von den (noch unbekannten) Temperaturen ab → nichtlinear. Lösungsweg siehe 7.4.
- **Wahlmöglichkeit je RAD-Bauteil (entschieden, F4):**
  - *Linear:* fester Wert R (K/W), direkt eingegeben oder einmalig bei einer gewählten mittleren Temperatur berechnet.
  - *Nichtlinear:* Eingabe von ε, A, F (Sichtfaktor); R wird während der Simulation aus den aktuellen Temperaturen berechnet (exakt T⁴).

### 6.4a Fluidstrom (FLOW)
- ṁ·cₚ direkt eingeben **oder** aus Volumenstrom V̇, Dichte ρ und cₚ berechnen: ṁ·cₚ = ρ · V̇ · cₚ
- Stoffwerte für Wasser und Wasser-Glykol-Gemische (typisch für Solarkreise) aus der Bibliothek.

### 6.5 Quellen
- Wärmestrom z. B. aus Einstrahlung: Q̇ = α · G · A (Absorptionsgrad, Globalstrahlung, Fläche)
- Zeitreihen (z. B. Tagesverlauf der Einstrahlung oder Umgebungstemperatur) als CSV importierbar oder als einfache Funktion (konstant, Sprung, Rampe, Sinus).

---

## 7. Simulation (Rechenkern)

### 7.1 Aufbau des Gleichungssystems (Knotenpotentialverfahren)

- Unbekannte: Temperaturen aller Knoten, die **nicht** durch eine Temperaturquelle festgelegt sind (n Knoten).
- Leitwert G = 1/R jedes Widerstands wird in die **Leitwertmatrix** 𝐆 (n×n) eingetragen:
  - Diagonale: Summe der angeschlossenen Leitwerte
  - Nebendiagonale: −G für jedes verbundene Knotenpaar
- Verbindungen zu festgelegten Knoten wandern in den rechten Vektor 𝐛.
- Kapazitäten bilden die Diagonalmatrix 𝐂.
- Wärmestromquellen addieren sich in 𝐛.
- **Fluidstrom** von Knoten i (Eintritt) nach j (Austritt) mit W = ṁ·cₚ: Energiebilanz am Austrittsknoten erhält W · (Tᵢ − Tⱼ). In der Matrix: 𝐆[j][j] += W, 𝐆[j][i] −= W (der Eintrittsknoten bleibt unberührt). Die Matrix wird dadurch **unsymmetrisch** – die LU-Zerlegung kommt damit problemlos zurecht. Bei sehr großen Strömen und groben Knoten ist eine feinere Unterteilung des Fluidwegs (mehrere Knoten hintereinander) sinnvoll; der Editor kann dafür später eine Hilfe anbieten.

### 7.2 Stationär (Steady State)
```
𝐆 · 𝐓 = 𝐛
```
Lösung per LU-Zerlegung. Ausgabe: alle Knotentemperaturen und Wärmeströme durch jeden Widerstand, plus Energiebilanz-Kontrolle (Summe zu-/abgeführter Leistung ≈ 0).

### 7.3 Dynamisch (Temperaturverlauf)
```
𝐂 · d𝐓/dt = −𝐆 · 𝐓 + 𝐛(t)
```
- Zeitintegration **implizit** (Euler-rückwärts, optional Crank-Nicolson), weil thermische Netzwerke oft sehr unterschiedliche Zeitkonstanten haben („steif“) und explizite Verfahren dann instabil werden:
  ```
  (𝐂/Δt + 𝐆) · 𝐓ₖ₊₁ = 𝐂/Δt · 𝐓ₖ + 𝐛(tₖ₊₁)
  ```
  Bei konstantem Δt und linearen Widerständen wird die Matrix nur **einmal** zerlegt → sehr schnell.
- Knoten **ohne** Kapazität sind „masselos“ und werden in jedem Zeitschritt mitgelöst (kein Sonderfall nötig, da implizit).
- Eingaben: Endzeit, Zeitschritt, Anfangstemperaturen (Standard: aus Knoteneigenschaften oder aus stationärer Lösung).
- Ausgabe: Diagramm aller (oder ausgewählter) Knotentemperaturen über die Zeit, Export als CSV.

### 7.4 Nichtlineare Strahlung
- Stationär: Fixpunkt-Iteration – R_RAD mit Schätztemperaturen berechnen, lösen, R_RAD aktualisieren, bis Änderung < Toleranz (Picard; bei Bedarf Newton).
- Dynamisch: R_RAD in jedem Zeitschritt mit den Temperaturen des letzten Schritts neu berechnen (Linearisierung), Matrix je Schritt neu zerlegen.
- Wichtig: intern immer in **Kelvin** rechnen; Anzeige in °C.

### 7.5 Plausibilitätsprüfung vor dem Rechnen
- Jeder Knoten muss über Widerstände mit mindestens einer Temperaturquelle verbunden sein (sonst ist das stationäre Problem unlösbar) – betroffene Knoten werden markiert.
- Keine negativen/Null-Widerstände, keine fehlenden Werte, eindeutige Namen.
- Warnung bei sehr kleinem/großem Δt im Verhältnis zu den Zeitkonstanten (τ = R · C).

---

## 8. Parameter-Fitting

### 8.1 Ablauf
1. **Messdaten importieren:** CSV/Excel-Export mit Zeitspalte und mehreren Temperaturspalten (Trennzeichen und Dezimalzeichen automatisch erkennen, Vorschau).
2. **Zuordnen:** Messspalte → Knoten (z. B. „T_Absorber_gemessen“ → Knoten „Absorber“). Optional auch Zeitreihen als **Eingänge** zuordnen (gemessene Umgebungstemperatur → Temperaturquelle, gemessene Einstrahlung → Wärmestromquelle).
3. **Parameter wählen:** In der Tabelle ankreuzen, welche Werte angepasst werden dürfen, mit Startwert, Unter- und Obergrenze. Optional statt R direkt eine Formelgröße (z. B. h oder ε) fitten.
4. **Gewichtung / Zeitbereich** festlegen (z. B. Einschwingphase ausschließen).
5. **Starten:** Iteration läuft im Hintergrund mit Live-Anzeige (Fehler pro Iteration, aktuelle Parameter, Diagramm Messung vs. Simulation).
6. **Ergebnis:** angepasste Werte, Restfehler (RMSE je Knoten), Unsicherheit/Korrelation der Parameter; „Übernehmen“ schreibt die Werte in die Tabelle (mit Undo).

### 8.2 Verfahren
- **Levenberg-Marquardt** (Standard für nichtlineare Kleinste-Quadrate): Fehler = Summe der quadrierten Abweichungen Messung – Simulation an allen Messzeitpunkten.
- Jacobi-Matrix per finiten Differenzen (je Parameter eine zusätzliche Simulation pro Iteration – bei kleinen Netzen unkritisch).
- Parameter intern **logarithmisch** skaliert (R, C sind immer positiv und können über Größenordnungen variieren), Grenzen per Transformation eingehalten.
- Optional als Alternative: Nelder-Mead (robuster bei schlechten Startwerten, langsamer).
- Messzeitpunkte müssen nicht zum Simulationsraster passen → Simulation läuft auf eigenem Raster, Ergebnisse werden auf Messzeitpunkte interpoliert.
- Hinweis an den Nutzer bei **nicht identifizierbaren** Parametern (z. B. stark korrelierte Parameter, die sich gegenseitig ausgleichen).

### 8.3 Stand nach Phase 7
Umgesetzt: CSV/Text-Import (Datum/Uhrzeit oder Zahl mit Einheit), Zuordnung Messspalte → Knoten bzw. → Eingang einer Quelle (wird als Zeitreihe der Quelle übernommen), Auswahl der Werte mit Grenzen in der Fitting-Ansicht, Auswertezeitraum, Levenberg-Marquardt im Web Worker mit Live-Fortschritt, Ergebnis mit σ, RMSE je Messgröße, Korrelations- und Grenzwarnungen, Diagramm Messung/Start/angepasst, Übernehmen mit Undo. Beispiel-Messdaten zum Flachkollektor liegen bei.

Noch offen: Formelgrößen (h, ε) statt R fitten, Nelder-Mead als Alternative, Gewichtung je Messgröße, Excel-Dateien direkt (bisher als CSV speichern), Funktion „Testdaten erzeugen“ in der App, Graz-Datensatz als Beispiel.

---

## 9. Datenmodell und Dateiformat

Ein Projekt wird als JSON gespeichert. Grober Aufbau (Entwurf):

```json
{
  "format": "heatcircuit",
  "version": 1,
  "meta": { "title": "Flachkollektor", "created": "2026-12-15", "description": "" },
  "nodes": [
    { "id": "n1", "name": "Absorber", "x": 200, "y": 120, "T0": 20 }
  ],
  "elements": [
    { "id": "e1", "type": "CONV", "name": "R_abs_glas", "a": "n1", "b": "n2",
      "x": 300, "y": 120, "rotation": 0,
      "value": 0.12, "formula": { "kind": "conv_hA", "inputs": { "h": 5.2, "A": 1.6 } },
      "fit": { "enabled": false, "min": 0.01, "max": 1 } },
    { "id": "e2", "type": "CAP", "name": "C_abs", "a": "n1", "value": 850 },
    { "id": "e3", "type": "TSRC", "name": "T_amb", "a": "n3", "value": 20 },
    { "id": "e4", "type": "QSRC", "name": "Q_sun", "a": "n1", "series": "s1" }
  ],
  "series": [ { "id": "s1", "name": "Einstrahlung", "unit": "W", "t": [], "v": [] } ],
  "simulation": { "mode": "transient", "tEnd": 86400, "dt": 60, "method": "implicit_euler" },
  "fitting": { "measurements": [], "mapping": [], "settings": {} }
}
```

- Interne IDs sind unabhängig von den Namen → Umbenennen bricht keine Verbindungen.
- Feld `version` erlaubt spätere Formatänderungen mit automatischer Umwandlung alter Dateien.
- Zusätzlich: Export des Schaltbilds als SVG/PNG, Ergebnisse als CSV.

---

## 10. Software-Architektur

```
src/
  model/        Datenmodell, Typen, Validierung, Dateiformat (laden/speichern/migrieren)
  editor/       SVG-Zeichenfläche, Werkzeuge, Einrasthilfe, Leitungsführung, Auswahl
  panels/       Bauteiltabelle, Eigenschaften, Formelrechner-Dialog
  physics/      Formeln (COND/CONV/RAD/Kapazität), Stoffwerte, Materialbibliothek
  solver/       Matrix-Aufbau, LU-Zerlegung, stationär, transient, Strahlungsiteration
  fitting/      Levenberg-Marquardt, Parametertransformation, CSV-Import, Zuordnung
  workers/      Web Worker für Simulation und Fitting
  results/      Diagramme, Ergebnis-Overlay im Editor, Export
  store/        Anwendungszustand, Undo/Redo
  i18n/         Oberflächentexte
tests/          Unit-Tests (Numerik gegen analytische Lösungen), E2E-Tests
```

Prinzip: **Rechenkern (`model`, `physics`, `solver`, `fitting`) ist völlig unabhängig von der Oberfläche.** Er kann dadurch isoliert getestet und später z. B. auch als Kommandozeilen-Werkzeug oder Python-Vergleich genutzt werden.

---

## 11. Vorgehen in Phasen (Meilensteine)

| Phase | Inhalt | Ergebnis |
|---|---|---|
| **0 – Planung** | Dieses Dokument, Klärung der offenen Fragen | Abgestimmtes Konzept |
| **1 – Grundgerüst** ✅ | Projekt aufsetzen (Vite, React, TS, Tests), Layout mit drei Bereichen, Datenmodell, Speichern/Laden JSON | Leere App, die Projekte speichern/laden kann (erledigt 15.12.2026) |
| **2 – Editor Basis** ✅ | Knoten platzieren/benennen/verschieben, Widerstände zwischen Knoten, orthogonale Leitungen, Raster, Undo/Redo, Zoom – zusätzlich vorgezogen: Ausrichtungs- und Gleichabstands-Hilfslinien, Rahmenauswahl, Drehen | Netzwerke zeichnen (erledigt 15.12.2026) |
| **3 – Tabelle + stationär** ✅ | Automatische Bauteiltabelle, Kapazitäten, Quellen & Fluidstrom, Plausibilitätsprüfung, stationärer Löser, Temperaturen im Editor | **Erstes nutzbares Werkzeug** (erledigt 15.12.2026) |
| **4 – Dynamisch** ✅ | Zeitabhängige Quellen und Fluidströme (Sprung, Rampe, Sinus, Zeitreihe), implizites Euler / Crank-Nicolson, Rechnung im Web Worker mit Fortschritt und Abbrechen, Zeitverlaufsdiagramm, Zeitschieber fürs Schaltbild, CSV-Export | erledigt 15.12.2026 |
| **5 – Formelrechner** ✅ | Dialog mit Formeln, Materialbibliothek, Konvektionskorrelationen, Strahlung inkl. Nichtlinearität | Komfortable Parametrierung (erledigt 15.12.2026) |
| **6 – Einrasthilfe Komfort** ✅ | Befehle Ausrichten/Verteilen, Kopieren/Einfügen (Hilfslinien und Drehen bereits in Phase 2) | Komfortabler Editor (erledigt 15.12.2026) |
| **7 – Fitting** ✅ | CSV-Import, Zuordnung, Levenberg-Marquardt, Live-Fortschritt, Ergebnisübernahme | Parameteridentifikation (erledigt 16.12.2026) |
| **8 – Veröffentlichung** (Teil 1 ✅) | Hosting, Statistik, Impressum/Datenschutz (erledigt 16.12.2026); offen: weitere Beispielprojekte (Wand, Kühlkörper), Kurzanleitung, Feinschliff | Öffentlich erreichbare Version 1.0 |

Nach jeder Phase gibt es einen lauffähigen Stand zum Ausprobieren und Feedback.

**Validierung der Numerik:** Jede Phase des Rechenkerns wird gegen Fälle mit bekannter Lösung getestet – z. B. Reihen-/Parallelschaltung (stationär), Einzel-RC-Glied mit Sprungantwort T(t) = T∞ + (T₀−T∞)·e^(−t/RC), Energieerhaltung, Fitting mit künstlich erzeugten „Messdaten“ bekannter Parameter.

---

## 12. Entscheidungen und offene Fragen

### 12.1 Getroffene Entscheidungen (15.12.2026)

| Nr. | Thema | Entscheidung |
|---|---|---|
| F1 | Kapazität | Immer an genau **einem** Knoten (gegen Bezugspunkt). |
| F2 | Quellen | **Beide** Arten: Temperaturquelle und Wärmestromquelle. |
| F3 | Zeitabhängigkeit | Quellen können **konstant oder zeitabhängig** sein (CSV-Zeitreihe oder Funktion: Sprung, Rampe, Sinus). |
| F4 | Strahlung | Pro RAD-Bauteil **wählbar**: linear (fester R) oder nichtlinear (ε, A, F; T⁴). |
| F5 | Fluidstrom | **Eigenes Bauteil FLOW** (gerichtet, ṁ·cₚ). |
| F7 | Parallele Bauteile | **Erlaubt**, Symbole werden automatisch versetzt. |
| F13/F14 | Betrieb, Hosting, Lizenz | Statische Seite ohne Anmeldung auf GitHub Pages (öffentliches Repository). **Geändert 16.12.2026:** keine MIT-Lizenz mehr, sondern „Alle Rechte vorbehalten“, weil eine spätere Kommerzialisierung möglich bleiben soll. Bei kommerziellem Betrieb Umzug (z. B. Cloudflare Pages), da GitHub Pages kommerzielle Angebote ausschließt. |
| F11 | Testdaten | Keine eigenen Messdaten vorhanden → öffentlicher Datensatz + synthetische Daten (siehe 12.4). |

### 12.2 Noch offen (mit Vorschlag – gilt als angenommen, wenn kein Widerspruch)

- **F6 – Netzgröße:** Annahme bis ca. 200 Knoten → dichte Matrizen reichen. Bei Bedarf später Sparse-Löser.
- **F8 – Leitungsführung:** Automatische orthogonale Führung (L/Z-Form); manuelle Stützpunkte später.
- **F9 – Darstellung:** Widerstände frei verschiebbar, Startposition mittig zwischen den Knoten.
- **F10 – Mehrere Lastfälle:** Nicht in Version 1; Datenmodell so anlegen, dass es später möglich ist.
- **F12 – Sprache:** Deutsch, Texte so abgelegt, dass Englisch nachrüstbar ist.
- **F15 – Endgeräte:** Desktop-Browser zuerst.

### 12.3 Empfehlung zu Betrieb, Hosting und Werkzeugen (F13, F14, F16)

**Einfachster Weg:**

1. **Keine Anmeldung, kein Server.** Die App ist eine reine Webseite; Projekte werden als Datei auf dem Rechner des Nutzers gespeichert. Kein Datenschutz-Aufwand (keine personenbezogenen Daten auf einem Server), keine laufenden Kosten, nichts zu warten.
2. **Hosting auf GitHub Pages** (kostenlos). Der Code liegt in einem GitHub-Repository; bei jeder Änderung baut GitHub die Seite automatisch neu und veröffentlicht sie unter `https://<benutzername>.github.io/heatcircuit`. Später ist auch eine eigene Domain möglich.
3. **Open Source mit MIT-Lizenz.** Bei öffentlichem Hosting ist der Programmcode ohnehin im Browser einsehbar; MIT erlaubt jedem die Nutzung und schützt dich vor Haftungsansprüchen. Alternative: GPL, falls Weiterentwicklungen ebenfalls offen bleiben sollen.

**Benötigte Werkzeuge auf deinem Rechner** (Stand 15.12.2026: **noch nicht installiert**):

| Werkzeug | Wofür | Installation (Windows) |
|---|---|---|
| Node.js (LTS) | Entwicklungsserver, Bauen der Webseite, Tests | `winget install OpenJS.NodeJS.LTS` |
| Git | Versionierung, Hochladen zu GitHub | `winget install Git.Git` |
| GitHub-Konto | Hosting über GitHub Pages | selbst anlegen auf github.com (erst zur Veröffentlichung in Phase 8 nötig) |

Die ersten Phasen laufen komplett lokal – GitHub wird erst zur Veröffentlichung gebraucht.

### 12.4 Test- und Beispieldaten für das Fitting (F11)

Zweigleisig:

1. **Synthetische Daten (Hauptweg für die Entwicklung):** Ein Modell mit bekannten Parametern simulieren, Rauschen addieren, als CSV exportieren und dann die Parameter wieder herausfitten. Nur so lässt sich prüfen, ob das Fitting die *richtigen* Werte findet. Diese Funktion („Testdaten erzeugen“) wird Teil der App.
2. **Reale Messdaten (Praxistest):** Öffentlicher Datensatz einer Flachkollektor-Anlage in Graz (Österreich), Jahr 2017, 1-Minuten-Auflösung, Lizenz CC BY-SA 4.0. Enthält u. a. Volumenstrom, Ein- und Austrittstemperaturen, Einstrahlung auf die geneigte Fläche, Umgebungstemperatur. Quelle: https://zenodo.org/records/13945125 (Beschreibung: https://pmc.ncbi.nlm.nih.gov/articles/PMC10293986). Damit lässt sich ein Kollektormodell mit FLOW-Bauteil realistisch fitten: Einstrahlung → Wärmestromquelle, Umgebung und Eintritt → Temperaturquellen, Austrittstemperatur → Messgröße. Einschränkung: keine Absorbertemperatur gemessen. Weitere Kandidaten: Condat/Frankreich (https://zenodo.org/records/18800051), PVT-Kollektor mit Rückseitentemperatur (https://pmc.ncbi.nlm.nih.gov/articles/PMC10393595/).
   *Hinweis Lizenz:* CC BY-SA erfordert Quellenangabe; wenn ein Ausschnitt als Beispielprojekt in der App mitgeliefert wird, muss er unter derselben Lizenz stehen.

---

## 13. Risiken

| Risiko | Gegenmaßnahme |
|---|---|
| Editor-Bedienung (Einrasten, Leitungen) wird aufwendiger als gedacht | Früh (Phase 2) einen Prototyp testen, Komfortfunktionen in Phase 6 |
| Steife Systeme / falsches Δt liefern unbrauchbare Ergebnisse | Implizites Verfahren, Δt-Warnung auf Basis der Zeitkonstanten |
| Fitting konvergiert nicht oder Parameter sind nicht eindeutig | Log-Skalierung, Grenzen, gute Startwerte aus Formelrechner, Korrelationsanzeige |
| Strahlung nichtlinear → Konvergenzprobleme | Dämpfung in der Iteration, Startwerte aus linearisierter Lösung |
| Datenverlust im Browser | Automatische Zwischenspeicherung + Hinweis, Projekt als Datei zu sichern |
