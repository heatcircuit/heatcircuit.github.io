/** Kurzanleitung: in fünf Schritten zum ersten Ergebnis, dazu Bedienung (deutsche und englische Fassung). */
import { useState } from 'react';
import { loadSample } from '../store/fileActions';
import { TextDialog } from '../ui/TextDialog';
import { lang, t } from '../i18n';

function GuideDE({ onExample }: { onExample: () => void }) {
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

function GuideEN({ onExample }: { onExample: () => void }) {
  return (
    <>
      <p>
        HeatCircuit computes temperatures and heat flows in a thermal network – like an electrical circuit: temperature ↔ voltage,
        heat flow ↔ current, thermal resistance ↔ resistor, heat capacity ↔ capacitor.
      </p>
      <p>
        The quickest start is a ready-made project:{' '}
        <button type="button" className="link-button" onClick={onExample}>
          load the flat-plate collector example
        </button>{' '}
        (more under “Examples” at the top).
      </p>

      <h3>Five steps to a result</h3>
      <ol className="help-steps">
        <li>
          <strong>Place nodes.</strong> Choose the “Node” tool and click on the canvas. Each node is a temperature (e.g. glass,
          absorber, ambient). Double-click to rename.
        </li>
        <li>
          <strong>Connect components.</strong> Choose COND (conduction), CONV (convection), RAD (radiation) or FLOW (fluid flow), then
          click two nodes one after the other. Heat capacity (C), temperature source (T) and heat flow source (Q) attach to one node.
        </li>
        <li>
          <strong>Enter values.</strong> Type directly into the “Value” column of the table on the right – or open the formula
          calculator with <em>ƒx</em> (e.g. R = L / (λ·A) with material data).
        </li>
        <li>
          <strong>Calculate.</strong> At the bottom, choose “Steady state” or “Transient” (time response with capacities) and press{' '}
          <kbd>Ctrl</kbd>+<kbd>Enter</kbd>.
        </li>
        <li>
          <strong>Evaluate.</strong> Temperatures are shown at the nodes, details under “Results” (chart, CSV export). “Fitting”
          adjusts values to measured data.
        </li>
      </ol>

      <h3>Controls</h3>
      <table className="help-keys">
        <tbody>
          <tr>
            <td>Pan the view</td>
            <td>
              “Pan” tool (<kbd>H</kbd>), drag with right or middle mouse button, <kbd>Space</kbd> + drag, arrow keys, two-finger
              swipe on a touchpad
            </td>
          </tr>
          <tr>
            <td>Zoom</td>
            <td>Mouse wheel, pinch on a touchpad, buttons + / − / ⤢ at the bottom right</td>
          </tr>
          <tr>
            <td>Select</td>
            <td>
              Click, drag a box, <kbd>Shift</kbd>+click adds
            </td>
          </tr>
          <tr>
            <td>Rotate / delete</td>
            <td>
              <kbd>R</kbd> / <kbd>Del</kbd>
            </td>
          </tr>
          <tr>
            <td>Copy / paste / duplicate</td>
            <td>
              <kbd>Ctrl</kbd>+<kbd>C</kbd> / <kbd>Ctrl</kbd>+<kbd>V</kbd> / <kbd>Ctrl</kbd>+<kbd>D</kbd>
            </td>
          </tr>
          <tr>
            <td>Undo / redo</td>
            <td>
              <kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Y</kbd>
            </td>
          </tr>
          <tr>
            <td>Save / open</td>
            <td>
              <kbd>Ctrl</kbd>+<kbd>S</kbd> / <kbd>Ctrl</kbd>+<kbd>O</kbd> (file on your computer)
            </td>
          </tr>
          <tr>
            <td>Cancel tool</td>
            <td>
              <kbd>Esc</kbd>
            </td>
          </tr>
        </tbody>
      </table>

      <h3>Good to know</h3>
      <ul>
        <li>Units: temperatures in °C, resistances in K/W, capacities in J/K, heat flows in W.</li>
        <li>Every network needs at least one temperature source as a reference, otherwise the result is not unique.</li>
        <li>Your data stays in the browser: projects are only saved as a file on your computer; nothing is uploaded.</li>
      </ul>
    </>
  );
}

export function HelpButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} title={t('Kurzanleitung')}>
        {t('Hilfe')}
      </button>
      {open && (
        <TextDialog title={t('Kurzanleitung')} onClose={() => setOpen(false)}>
          {(() => {
            const Guide = lang() === 'en' ? GuideEN : GuideDE;
            return (
              <Guide
                onExample={() => {
                  setOpen(false);
                  loadSample('kollektor');
                }}
              />
            );
          })()}
        </TextDialog>
      )}
    </>
  );
}
