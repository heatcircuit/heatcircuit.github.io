/**
 * Kleine Links „Impressum“ und „Datenschutz“ unten rechts; öffnen jeweils
 * ein Fenster mit dem Text (keine eigene Seite nötig).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { analyticsActive, isOptedOut, setOptOut } from '../analytics';
import { MIT_TEXT, OWNER, PRIVACY_DATE, THIRD_PARTY } from './site';

type Page = 'impressum' | 'datenschutz';

function Mail() {
  return OWNER.email ? <a href={`mailto:${OWNER.email}`}>{OWNER.email}</a> : <em>(E-Mail-Adresse folgt)</em>;
}

function Address() {
  return (
    <p>
      {OWNER.name}
      <br />
      {OWNER.street}
      <br />
      {OWNER.city}
      <br />
      {OWNER.country}
    </p>
  );
}

function Impressum() {
  return (
    <>
      <h3>Angaben gemäß § 5 DDG</h3>
      <Address />
      <h3>Kontakt</h3>
      <p>
        E-Mail: <Mail />
      </p>
      <h3>Hinweis zur Nutzung</h3>
      <p>
        HeatCircuit ist ein kostenloses Hilfsmittel zur Abschätzung thermischer Netzwerke. Alle Ergebnisse sind ohne Gewähr. Modelle,
        Stoffwerte und Korrelationen sind Näherungen; für sicherheitsrelevante oder verbindliche Auslegungen sind die Ergebnisse
        eigenverantwortlich zu prüfen.
      </p>
      <h3>Urheberrecht</h3>
      <p>© 2026 {OWNER.name}. Alle Rechte vorbehalten.</p>
      <h3>Verwendete Open-Source-Software</h3>
      <p>HeatCircuit enthält folgende Bibliotheken unter der MIT-Lizenz:</p>
      <ul>
        {THIRD_PARTY.map((t) => (
          <li key={t.name}>
            {t.name} – {t.copyright}
          </li>
        ))}
      </ul>
      <details>
        <summary>Lizenztext (MIT)</summary>
        <pre className="license-text">{MIT_TEXT}</pre>
      </details>
    </>
  );
}

function StatsSwitch() {
  const [off, setOff] = useState(isOptedOut());
  return (
    <p>
      <label className="inline-check">
        <input
          type="checkbox"
          checked={!off}
          onChange={(e) => {
            setOptOut(!e.target.checked);
            setOff(!e.target.checked);
          }}
        />
        Anonyme Nutzungsstatistik in diesem Browser erlauben
      </label>
      <br />
      <span className="muted small">
        {off
          ? 'Abgeschaltet – es werden keine Statistikdaten mehr gesendet (gespeichert in diesem Browser).'
          : analyticsActive()
            ? 'Eingeschaltet. Ein Haken weg genügt, um sie abzuschalten.'
            : 'Die Statistik ist auf dieser Seite derzeit nicht aktiv.'}
      </span>
    </p>
  );
}

function Datenschutz() {
  return (
    <>
      <p className="muted small">Stand: {PRIVACY_DATE}</p>
      <h3>1. Verantwortlicher</h3>
      <Address />
      <p>
        E-Mail: <Mail />
      </p>

      <h3>2. Das Wichtigste in Kürze</h3>
      <p>
        HeatCircuit läuft vollständig in Ihrem Browser. Ihre Projekte, Werte und Messdaten werden <strong>nicht</strong> an mich oder
        Dritte übertragen. Es gibt keine Anmeldung, keine Cookies und keine Werbung. Erhoben werden nur die technisch nötigen Zugriffsdaten
        beim Hosting und eine anonyme Nutzungsstatistik.
      </p>

      <h3>3. Hosting (GitHub Pages)</h3>
      <p>
        Die Seite wird über GitHub Pages bereitgestellt, einen Dienst der GitHub, Inc., 88 Colin P. Kelly Jr. Street, San Francisco, CA
        94107, USA. Beim Aufruf verarbeitet GitHub technisch notwendige Daten wie IP-Adresse, Datum und Uhrzeit, aufgerufene Datei,
        Browser und Betriebssystem, um die Seite auszuliefern und den Betrieb abzusichern. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f
        DSGVO (berechtigtes Interesse an einer sicheren und zuverlässigen Bereitstellung). Dabei können Daten in die USA übermittelt
        werden; GitHub stützt solche Übermittlungen nach eigenen Angaben auf Standardvertragsklauseln der EU-Kommission. Näheres:{' '}
        <a href="https://docs.github.com/de/site-policy/privacy-policies/github-general-privacy-statement" target="_blank" rel="noreferrer">
          Datenschutzerklärung von GitHub
        </a>
        .
      </p>

      <h3>4. Anonyme Nutzungsstatistik (Umami)</h3>
      <p>
        Um zu sehen, wie oft HeatCircuit genutzt wird und welche Funktionen gebraucht werden, verwende ich Umami Cloud (Umami Software,
        Inc., USA). Umami setzt <strong>keine Cookies</strong>, speichert keine IP-Adressen und erstellt keine Profile; Besuche werden
        über eine täglich wechselnde, nicht rückverfolgbare Kennung gezählt. Erfasst werden: aufgerufene Seite, verweisende Seite,
        Browser, Betriebssystem, Gerätetyp, Land sowie die Nutzung einzelner Funktionen (z. B. „Simulation gestartet“, „Fitting
        übernommen“, grobe Netzgröße) – <strong>niemals</strong> Inhalte, Namen, Werte oder Messdaten Ihrer Projekte. Die Daten werden
        auf Servern in der EU gespeichert. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse an der Verbesserung
        des Angebots). Ist in Ihrem Browser „Do Not Track“ aktiviert, wird nichts erfasst. Sie können die Statistik hier jederzeit
        abschalten:
      </p>
      <StatsSwitch />

      <h3>5. Speicherung im Browser</h3>
      <p>
        Damit Ihre Arbeit nicht verloren geht, speichert HeatCircuit im lokalen Speicher Ihres Browsers (localStorage): das aktuelle
        Projekt (automatische Sicherung), den Inhalt der Zwischenablage, selbst angelegte Materialien und ggf. Ihre Entscheidung zur
        Statistik. Diese Daten verlassen Ihr Gerät nicht und sind für die von Ihnen gewünschten Funktionen unbedingt erforderlich
        (§ 25 Abs. 2 Nr. 2 TDDDG). Sie können sie jederzeit über die Browsereinstellungen („Websitedaten löschen“) entfernen.
      </p>

      <h3>6. Dateien</h3>
      <p>
        Projektdateien und Messdaten, die Sie öffnen, einfügen oder speichern, werden ausschließlich lokal in Ihrem Browser verarbeitet.
      </p>

      <h3>7. Kontakt per E-Mail</h3>
      <p>
        Wenn Sie mir schreiben, verarbeite ich Ihre Angaben nur zur Bearbeitung Ihrer Anfrage (Art. 6 Abs. 1 lit. f DSGVO) und lösche
        sie, wenn sie dafür nicht mehr benötigt werden.
      </p>

      <h3>8. Ihre Rechte</h3>
      <p>
        Sie haben das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit sowie das Recht,
        der Verarbeitung zu widersprechen (Art. 15–21 DSGVO). Wenden Sie sich dazu an die oben genannte Adresse. Außerdem können Sie sich
        bei einer Datenschutz-Aufsichtsbehörde beschweren, z. B. beim Bayerischen Landesamt für Datenschutzaufsicht (BayLDA), Promenade
        18, 91522 Ansbach.
      </p>
    </>
  );
}

function LegalDialog({ page, onClose }: { page: Page; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
    // Tasten nicht an den Editor weitergeben (z. B. Strg+C kopiert hier Text, nicht Bauteile)
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Escape') onClose();
      // Strg+A markiert nur den Text des Fensters, nicht die ganze Seite
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && ref.current) {
        e.preventDefault();
        const range = document.createRange();
        range.selectNodeContents(ref.current.querySelector('.legal-body') ?? ref.current);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  const title = page === 'impressum' ? 'Impressum' : 'Datenschutzerklärung';
  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className="dialog legal-dialog" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <header className="legal-head">
          <h2>{title}</h2>
          <button type="button" className="dialog-close" onClick={onClose} aria-label="Schließen">
            ×
          </button>
        </header>
        <div className="legal-body">{page === 'impressum' ? <Impressum /> : <Datenschutz />}</div>
      </div>
    </div>
  );
}

export function LegalLinks(): ReactNode {
  const [page, setPage] = useState<Page | null>(null);
  return (
    <span className="legal-links">
      <button type="button" onClick={() => setPage('impressum')}>
        Impressum
      </button>
      <button type="button" onClick={() => setPage('datenschutz')}>
        Datenschutz
      </button>
      {page && createPortal(<LegalDialog page={page} onClose={() => setPage(null)} />, document.body)}
    </span>
  );
}
