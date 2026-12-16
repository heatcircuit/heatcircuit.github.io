/** Kurzanleitung: in fünf Schritten zum ersten Ergebnis, dazu Bedienung. */
import { useState } from 'react';
import { loadSample } from '../store/fileActions';
import { TextDialog } from '../ui/TextDialog';

function Guide({ onExample }: { onExample: () => void }) {
  return (
    <>
      <p>
        HeatCircuit berechnet Temperaturen und Wärmeströme in einem thermischen Ersatzschaltbild – wie ein elektrisches
        Netzwerk: Temperatur ↔ Spannung, Wärmestrom ↔ Strom, Wärmewiderstand ↔ Widerstand, Wärmekapazität ↔ Kondensator.
      </p>
      <p>
        Am schnellsten geht es mit einem fertigen Projekt:{' '}
        <button type="button" className="link-button" onClick={onExample}>
          Beispiel Flachkollektor laden
        </button>{' '}
        (weitere unter „Beispiele“ oben).
      </p>

      <h3>In fünf Schritten zum Ergebnis</h3>
      <ol className="help-steps">
        <li>
          <strong>Knoten setzen.</strong> Werkzeug „Knoten“ wählen und auf die Fläche klicken. Jeder Knoten ist eine
          Temperatur (z. B. Glas, Absorber, Umgebung). Doppelklick benennt um.
        </li>
        <li>
          <strong>Bauteile verbinden.</strong> COND (Leitung), CONV (Konvektion), RAD (Strahlung) oder FLOW (Fluidstrom)
          wählen, dann nacheinander zwei Knoten anklicken. Kapazität (C), Temperaturquelle (T) und Wärmestromquelle (Q)
          hängen an einem Knoten.
        </li>
        <li>
          <strong>Werte eintragen.</strong> In der Tabelle rechts direkt in die Spalte „Wert“ schreiben – oder mit{' '}
          <em>ƒx</em> den Formelrechner öffnen (z. B. R = L / (λ·A) mit Materialwerten).
        </li>
        <li>
          <strong>Rechnen.</strong> Unten „Stationär“ (Beharrungszustand) oder „Dynamisch“ (zeitlicher Verlauf mit
          Kapazitäten) wählen und <kbd>Strg</kbd>+<kbd>Enter</kbd> drücken.
        </li>
        <li>
          <strong>Auswerten.</strong> Die Temperaturen stehen an den Knoten, Details unter „Ergebnisse“ (Diagramm,
          CSV-Export). Mit „Fitting“ lassen sich Werte an Messdaten anpassen.
        </li>
      </ol>

      <h3>Bedienung</h3>
      <table className="help-keys">
        <tbody>
          <tr>
            <td>Ansicht verschieben</td>
            <td>
              Werkzeug „Ansicht“ (<kbd>H</kbd>), rechte oder mittlere Maustaste ziehen, <kbd>Leertaste</kbd> + Ziehen,
              Pfeiltasten, Touchpad mit zwei Fingern
            </td>
          </tr>
          <tr>
            <td>Zoomen</td>
            <td>Mausrad, Touchpad auseinanderziehen, Knöpfe + / − / ⤢ unten rechts</td>
          </tr>
          <tr>
            <td>Auswählen</td>
            <td>Klicken, Rahmen aufziehen, <kbd>Umschalt</kbd>+Klick ergänzt</td>
          </tr>
          <tr>
            <td>Drehen / Löschen</td>
            <td>
              <kbd>R</kbd> / <kbd>Entf</kbd>
            </td>
          </tr>
          <tr>
            <td>Kopieren / Einfügen / Duplizieren</td>
            <td>
              <kbd>Strg</kbd>+<kbd>C</kbd> / <kbd>Strg</kbd>+<kbd>V</kbd> / <kbd>Strg</kbd>+<kbd>D</kbd>
            </td>
          </tr>
          <tr>
            <td>Rückgängig / Wiederholen</td>
            <td>
              <kbd>Strg</kbd>+<kbd>Z</kbd> / <kbd>Strg</kbd>+<kbd>Y</kbd>
            </td>
          </tr>
          <tr>
            <td>Speichern / Öffnen</td>
            <td>
              <kbd>Strg</kbd>+<kbd>S</kbd> / <kbd>Strg</kbd>+<kbd>O</kbd> (Datei auf Ihrem Rechner)
            </td>
          </tr>
          <tr>
            <td>Werkzeug abbrechen</td>
            <td>
              <kbd>Esc</kbd>
            </td>
          </tr>
        </tbody>
      </table>

      <h3>Gut zu wissen</h3>
      <ul>
        <li>Einheiten: Temperaturen in °C, Widerstände in K/W, Kapazitäten in J/K, Wärmeströme in W.</li>
        <li>Jedes Netz braucht mindestens eine Temperaturquelle als Bezug, sonst ist die Rechnung nicht eindeutig.</li>
        <li>
          Ihre Daten bleiben im Browser: Projekte werden nur als Datei auf Ihrem Rechner gespeichert, nichts wird
          hochgeladen.
        </li>
      </ul>
    </>
  );
}

export function HelpButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} title="Kurzanleitung">
        Hilfe
      </button>
      {open && (
        <TextDialog title="Kurzanleitung" onClose={() => setOpen(false)}>
          <Guide
            onExample={() => {
              setOpen(false);
              loadSample('kollektor');
            }}
          />
        </TextDialog>
      )}
    </>
  );
}
