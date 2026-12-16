/**
 * Wert eines Bauteils, das zeitabhängig sein darf (Temperatur-/Wärmestromquelle,
 * Fluidstrom): konstant, als Funktion (Sprung/Rampe/Sinus) oder als Zeitreihe.
 */
import { useMemo, useRef, useState } from 'react';
import { setElementSeries, setElementValue, setProfile } from '../model/edit';
import { checkProfile, parseTwoColumns, PROFILE_LABELS, valueFunction } from '../model/timeFunctions';
import { ELEMENT_INFO, type CircuitElement, type Profile } from '../model/types';
import { formatDuration } from '../solver/exportCsv';
import { locale, t, tk, tr } from '../i18n';
import { useProjectStore } from '../store/projectStore';
import { NumberInput } from '../ui/NumberInput';
import { SERIES_COLORS, TimeChart, timeUnitFor } from '../ui/TimeChart';

type Mode = 'const' | 'profile' | 'series';

function defaultProfile(kind: Profile['kind'], el: CircuitElement): Profile {
  const v = el.value ?? (el.type === 'TSRC' ? 20 : el.type === 'FLOW' ? 100 : 0);
  switch (kind) {
    case 'step':
      return { kind: 'step', before: v, after: el.type === 'TSRC' ? v + 10 : v === 0 ? 100 : v * 2, t: 600 };
    case 'ramp':
      return { kind: 'ramp', from: v, to: el.type === 'TSRC' ? v + 10 : v === 0 ? 100 : v * 2, t0: 0, t1: 3600 };
    case 'sine':
      return {
        kind: 'sine',
        mean: v,
        amplitude: el.type === 'TSRC' ? 10 : Math.abs(v) / 2 || 50,
        period: 86400,
        phase: 0,
      };
  }
}

/** Felder je Funktionsart: [Schlüssel, Beschriftung, ist Zeit?] */
const PROFILE_FIELDS: Record<Profile['kind'], [string, string, boolean][]> = {
  step: [
    ['before', tk('Wert vorher'), false],
    ['after', tk('Wert nachher'), false],
    ['t', tk('Sprung bei'), true],
  ],
  ramp: [
    ['from', tk('Startwert'), false],
    ['to', tk('Endwert'), false],
    ['t0', tk('Beginn'), true],
    ['t1', tk('Ende'), true],
  ],
  sine: [
    ['mean', tk('Mittelwert'), false],
    ['amplitude', tk('Amplitude'), false],
    ['period', tk('Periodendauer'), true],
    ['phase', tk('Nulldurchgang bei'), true],
  ],
};

function Preview({ el }: { el: CircuitElement }) {
  const project = useProjectStore((s) => s.project);
  const info = ELEMENT_INFO[el.type];
  const data = useMemo(() => {
    const fn = valueFunction(el, project.series);
    if (!fn) return null;
    const series = el.series ? project.series.find((s) => s.id === el.series) : undefined;
    const tEnd = Math.max(project.simulation.tEnd, series ? series.t[series.t.length - 1] : 0);
    const n = 241;
    const times = new Float64Array(n);
    const values = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      times[i] = (tEnd * i) / (n - 1);
      values[i] = fn(times[i]);
    }
    return { times, curves: [{ id: el.id, label: el.name, color: SERIES_COLORS[0], values }], unit: timeUnitFor(tEnd) };
  }, [el, project.series, project.simulation.tEnd]);
  if (!data) return null;
  return (
    <div className="profile-preview">
      <TimeChart
        times={data.times}
        curves={data.curves}
        yLabel={info.unit}
        unit={data.unit}
        marker={-1}
        onPick={() => {}}
        height={130}
        compact
      />
    </div>
  );
}

function ProfileEditor({ el, profile }: { el: CircuitElement; profile: Profile }) {
  const commit = useProjectStore((s) => s.commit);
  const info = ELEMENT_INFO[el.type];
  const set = (p: Profile) => commit((d) => setProfile(d, el.id, p));
  const error = checkProfile(profile);
  return (
    <>
      <label className="prop">
        <span>{t('Verlauf')}</span>
        <select
          value={profile.kind}
          onChange={(e) => set(defaultProfile(e.target.value as Profile['kind'], el))}
          aria-label={t('Art des Verlaufs')}
        >
          {(Object.keys(PROFILE_LABELS) as Profile['kind'][]).map((k) => (
            <option key={k} value={k}>
              {tr(PROFILE_LABELS[k])}
            </option>
          ))}
        </select>
      </label>
      {PROFILE_FIELDS[profile.kind].map(([key, label, isTime]) => {
        const value = (profile as unknown as Record<string, number>)[key];
        return (
          <label className="prop" key={key}>
            <span>{tr(label)}</span>
            <span className="prop-value">
              <NumberInput
                value={value}
                allowEmpty={false}
                ariaLabel={`${tr(label)} ${el.name}`}
                onChange={(v) => v !== null && set({ ...profile, [key]: v } as Profile)}
              />
              <span className="unit">{isTime ? 's' : info.unit}</span>
              {isTime && value !== 0 && <span className="muted small">{formatDuration(value)}</span>}
            </span>
          </label>
        );
      })}
      {error && <p className="prop-error">{error}</p>}
    </>
  );
}

function SeriesEditor({ el }: { el: CircuitElement }) {
  const commit = useProjectStore((s) => s.commit);
  const series = useProjectStore((s) => (el.series ? s.project.series.find((x) => x.id === el.series) : undefined));
  const info = ELEMENT_INFO[el.type];
  const [text, setText] = useState('');
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const apply = (raw: string) => {
    const r = parseTwoColumns(raw);
    if ('error' in r) {
      setMessage({ error: true, text: r.error });
      return;
    }
    if (el.type === 'FLOW' && r.v.some((v) => !(v > 0))) {
      setMessage({ error: true, text: t('Fluidstrom muss immer größer als 0 sein') });
      return;
    }
    commit((d) => setElementSeries(d, el.id, r, info.unit));
    setText('');
    setMessage({
      error: false,
      text: r.skipped
        ? t('{n} Punkte übernommen, {k} Zeile(n) übersprungen (z. B. Kopfzeile).', { n: r.t.length, k: r.skipped })
        : t('{n} Punkte übernommen.', { n: r.t.length }),
    });
  };

  return (
    <>
      {series && (
        <div className="prop">
          <span>{t('Zeitreihe')}</span>
          <span className="prop-value small">
            {t('{n} Punkte', { n: series.t.length })} · {formatDuration(series.t[0])} … {formatDuration(series.t[series.t.length - 1])} ·{' '}
            {Math.min(...series.v).toLocaleString(locale())} … {Math.max(...series.v).toLocaleString(locale())} {info.unit}
          </span>
        </div>
      )}
      <textarea
        className="series-input"
        rows={4}
        value={text}
        placeholder={t('Zwei Spalten einfügen (z. B. aus Excel):\nZeit in s ; Wert in {unit}\n0 ; 20\n3600 ; 25', { unit: info.unit })}
        aria-label={t('Zeitreihe einfügen')}
        onChange={(e) => {
          setText(e.target.value);
          setMessage(null);
        }}
      />
      <div className="series-actions">
        <button type="button" className="small" disabled={text.trim() === ''} onClick={() => apply(text)}>
          {t('Übernehmen')}
        </button>
        <button type="button" className="small" onClick={() => fileRef.current?.click()}>
          {t('Aus Datei (CSV/TXT)…')}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,.txt,.tsv,text/csv,text/plain"
          hidden
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) apply(await file.text());
          }}
        />
      </div>
      {message && <p className={message.error ? 'prop-error' : 'prop-note'}>{message.text}</p>}
      <p className="prop-note">
        {t('Zwischen den Punkten wird linear interpoliert; vor dem ersten und nach dem letzten Punkt bleibt der Wert konstant.')}
      </p>
    </>
  );
}

export function TimeValueField({ el, valueField }: { el: CircuitElement; valueField: React.ReactNode }) {
  const commit = useProjectStore((s) => s.commit);
  const series = useProjectStore((s) => s.project.series);
  // „Zeitreihe“ gewählt, aber noch keine Daten übernommen
  const [pendingSeries, setPendingSeries] = useState(false);
  const mode: Mode = el.series ? 'series' : el.profile ? 'profile' : 'const';
  const shown: Mode = mode === 'const' && pendingSeries ? 'series' : mode;
  const choose = (m: Mode) => {
    setPendingSeries(m === 'series');
    if (m === mode) return;
    if (m === 'const') {
      // sinnvollen konstanten Wert aus dem bisherigen Verlauf übernehmen (Wert bei t = 0)
      const start = el.value === null ? (valueFunction(el, series)?.(0) ?? null) : el.value;
      commit((d) => {
        setProfile(d, el.id, null);
        setElementValue(d, el.id, start);
      });
    } else if (m === 'profile') {
      commit((d) => setProfile(d, el.id, defaultProfile('step', el)));
    } else if (el.profile) {
      commit((d) => setProfile(d, el.id, null)); // Zeitreihe folgt beim Übernehmen
    }
  };

  return (
    <>
      <div className="prop">
        <span>{t('Zeitverhalten')}</span>
        <div className="segmented" role="radiogroup" aria-label={t('Zeitverhalten')}>
          {(
            [
              ['const', tk('Konstant')],
              ['profile', tk('Funktion')],
              ['series', tk('Zeitreihe')],
            ] as const
          ).map(([m, label]) => (
            <button key={m} type="button" role="radio" aria-checked={shown === m} className={shown === m ? 'on' : ''} onClick={() => choose(m)}>
              {tr(label)}
            </button>
          ))}
        </div>
      </div>
      {shown === 'const' && valueField}
      {shown === 'profile' && el.profile && <ProfileEditor el={el} profile={el.profile} />}
      {shown === 'series' && <SeriesEditor el={el} />}
      {shown !== 'const' && <Preview el={el} />}
    </>
  );
}
