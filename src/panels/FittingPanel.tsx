/**
 * Reiter „Fitting“: Messdaten laden, Spalten zuordnen, Parameter wählen,
 * Anpassung starten, Ergebnis prüfen und übernehmen.
 */
import { track } from '../analytics';
import { useMemo, useRef, useState } from 'react';
import { TYPE_COLORS } from '../editor/Symbols';
import type { FitFailure, FitResult } from '../fitting/fit';
import { setElementSeries, setFit } from '../model/edit';
import {
  checkBounds,
  defaultBounds,
  fitBlocker,
  type ColumnMapping,
  type FittingConfig,
  type MeasuredData,
} from '../model/fitting';
import { parseMeasurements, TIME_FACTORS, type TimeUnitId } from '../model/measurements';
import { ELEMENT_INFO, type Project } from '../model/types';
import { formatDuration } from '../solver/exportCsv';
import { applyFit, cancelFit, startFit } from '../store/fitActions';
import { fmtInt, lang, locale, t } from '../i18n';
import { useProjectStore } from '../store/projectStore';
import { formatNumber } from '../ui/format';
import { NumberInput } from '../ui/NumberInput';
import { SERIES_COLORS, TimeChart, timeUnitFor, type Curve } from '../ui/TimeChart';

const FITTABLE_TYPES = ['COND', 'CONV', 'RAD', 'FLOW', 'CAP', 'QSRC', 'TSRC'];

function commitFitting(mutate: (f: FittingConfig, d: Project) => void) {
  useProjectStore.getState().commit((d) => mutate(d.fitting, d));
}

const fmt = (v: number, digits = 3) => v.toLocaleString(locale(), { maximumSignificantDigits: digits });

/** Beispiel-Messdaten passend zum Flachkollektor (Spaltennamen in der jeweiligen Sprache) */
const sampleFile = () => (lang() === 'en' ? 'sample-measurements.csv' : 'beispiel-messdaten.csv');

/** Spalten automatisch Knoten zuordnen, wenn der Name passt. */
function guessMapping(project: Project, data: MeasuredData): Record<string, ColumnMapping> {
  const out: Record<string, ColumnMapping> = {};
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9äöüß]/g, '');
  for (const c of data.columns) {
    const cn = norm(c.name);
    const node = project.nodes.find((n) => norm(n.name) === cn) ?? project.nodes.find((n) => norm(n.name).length >= 3 && cn.includes(norm(n.name)));
    if (node) out[c.name] = { kind: 'node', id: node.id };
  }
  return out;
}

function DataSection({ cfg }: { cfg: FittingConfig }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [unit, setUnit] = useState<TimeUnitId>('s');
  const [paste, setPaste] = useState<string | null>(null);
  // info = nur Hinweis (z. B. übersprungene Zeilen), kein Fehler
  const [error, setError] = useState<{ text: string; info?: boolean } | null>(null);
  const [last, setLast] = useState<{ text: string; name: string } | null>(null);

  const load = (text: string, name: string, u = unit) => {
    const r = parseMeasurements(text, u, name);
    if ('error' in r) {
      setError({ text: r.error });
      return;
    }
    setError(r.skipped ? { text: t('{n} Zeile(n) ohne lesbare Zeit übersprungen.', { n: r.skipped }), info: true } : null);
    setLast({ text, name });
    track('messdaten', { zeilen: r.data.t.length > 5000 ? '>5000' : r.data.t.length > 500 ? '501-5000' : '<=500', beispiel: name === sampleFile() });
    setPaste(null);
    commitFitting((f, d) => {
      f.data = r.data;
      const keep = Object.fromEntries(Object.entries(f.mapping).filter(([k]) => r.data.columns.some((c) => c.name === k)));
      f.mapping = { ...guessMapping(d, r.data), ...keep };
    });
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (/\.xlsx?$/i.test(file.name)) {
      setError({ text: t('Excel-Dateien bitte in Excel als „CSV (Trennzeichen-getrennt)“ speichern und diese Datei laden.') });
      return;
    }
    load(await file.text(), file.name);
  };

  const data = cfg.data;
  return (
    <section className="fit-section">
      <h4>1 · {t('Messdaten')}</h4>
      <div className="fit-row">
        <button type="button" onClick={() => fileRef.current?.click()}>
          {t('Datei laden…')}
        </button>
        <button type="button" onClick={() => setPaste(paste === null ? '' : null)} aria-pressed={paste !== null}>
          {t('Einfügen')}
        </button>
        <button
          type="button"
          title={t('Synthetische Messung zum Beispiel „Flachkollektor“ (Zeit in min, mit Rauschen)')}
          onClick={async () => {
            try {
              const res = await fetch(`${import.meta.env.BASE_URL}${sampleFile()}`);
              if (!res.ok) throw new Error(String(res.status));
              setUnit('min');
              load(await res.text(), sampleFile(), 'min');
            } catch {
              setError({ text: t('Beispieldaten konnten nicht geladen werden.') });
            }
          }}
        >
          {t('Beispieldaten')}
        </button>
        <label className="inline" title={t('Einheit der Zeitspalte, wenn sie Zahlen enthält (Datum/Uhrzeit wird erkannt)')}>
          {t('Zeit in')}
          <select
            value={unit}
            onChange={(e) => {
              const u = e.target.value as TimeUnitId;
              setUnit(u);
              if (last) load(last.text, last.name, u);
            }}
          >
            {Object.keys(TIME_FACTORS).map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </label>
        {data && (
          <button
            type="button"
            className="link"
            onClick={() => {
              setLast(null);
              commitFitting((f) => {
                f.data = null;
                f.mapping = {};
              });
            }}
          >
            {t('Entfernen')}
          </button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept=".csv,.txt,.tsv,.dat,.xls,.xlsx"
          hidden
          onChange={(e) => {
            void onFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
      {paste !== null && (
        <div className="fit-paste">
          <textarea
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
            placeholder={t('Zeit;T_Absorber;T_Glas\n0;20,1;19,8\n300;24,5;21,0\n…')}
            rows={4}
            aria-label={t('Messdaten einfügen')}
          />
          <button type="button" disabled={!paste.trim()} onClick={() => load(paste, t('Eingefügte Daten'))}>
            {t('Übernehmen')}
          </button>
        </div>
      )}
      {error && <p className={data && !error.info ? 'sim-failed' : 'muted small'}>{error.text}</p>}
      {data ? (
        <p className="small">
          <strong>{data.name}</strong>:{' '}
          {t('{n} Zeitpunkte über {time}, {k} Messspalte(n)', {
            n: fmtInt(data.t.length),
            time: formatDuration(data.t[data.t.length - 1]),
            k: data.columns.length,
          })}
        </p>
      ) : (
        <p className="muted small">
          {t('Textdatei/CSV: erste Spalte Zeit (Zahl oder Datum/Uhrzeit), weitere Spalten Messwerte. Trennzeichen und Dezimalkomma werden erkannt.')}
        </p>
      )}
    </section>
  );
}

function MappingSection({ cfg, project }: { cfg: FittingConfig; project: Project }) {
  const data = cfg.data;
  if (!data) return null;
  const sources = project.elements.filter((e) => e.type === 'TSRC' || e.type === 'QSRC');
  const change = (col: string, value: string) => {
    const column = data.columns.find((c) => c.name === col)!;
    commitFitting((f, d) => {
      if (value === '') {
        delete f.mapping[col];
        return;
      }
      const [kind, id] = value.split(':') as ['node' | 'input', string];
      f.mapping[col] = { kind, id };
      if (kind === 'input') {
        // Messung als Zeitverlauf der Quelle übernehmen
        const t: number[] = [];
        const v: number[] = [];
        data.t.forEach((time, i) => {
          const x = column.v[i];
          if (x !== null) {
            t.push(time);
            v.push(x);
          }
        });
        const el = d.elements.find((e) => e.id === id);
        if (el) setElementSeries(d, id, { t, v }, ELEMENT_INFO[el.type].unit);
      }
    });
  };
  return (
    <section className="fit-section">
      <h4>2 · {t('Zuordnung')}</h4>
      <table className="fit-table">
        <thead>
          <tr>
            <th>{t('Messspalte')}</th>
            <th className="num">{t('Bereich')}</th>
            <th>{t('vergleichen mit / Eingang für')}</th>
          </tr>
        </thead>
        <tbody>
          {data.columns.map((c) => {
            const vals = c.v.filter((x): x is number => x !== null);
            const m = cfg.mapping[c.name];
            const valid = m && (m.kind === 'node' ? project.nodes.some((n) => n.id === m.id) : sources.some((s) => s.id === m.id));
            return (
              <tr key={c.name}>
                <td>{c.name}</td>
                <td className="num">
                  {fmt(Math.min(...vals))} … {fmt(Math.max(...vals))}
                </td>
                <td>
                  <select value={m && valid ? `${m.kind}:${m.id}` : ''} onChange={(e) => change(c.name, e.target.value)} aria-label={t('Zuordnung {name}', { name: c.name })}>
                    <option value="">– {t('nicht verwenden')} –</option>
                    <optgroup label={t('Vergleichen mit Knoten (Temperatur)')}>
                      {project.nodes.map((n) => (
                        <option key={n.id} value={`node:${n.id}`}>
                          Knoten {n.name}
                        </option>
                      ))}
                    </optgroup>
                    {sources.length > 0 && (
                      <optgroup label={t('Als Eingang (Zeitverlauf der Quelle)')}>
                        {sources.map((s) => (
                          <option key={s.id} value={`input:${s.id}`}>
                            {s.type === 'TSRC' ? t('Temperatur') : t('Wärmestrom')} {s.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function ParamSection({ project, disabled }: { project: Project; disabled: boolean }) {
  const candidates = project.elements.filter((e) => FITTABLE_TYPES.includes(e.type));
  const edit = (id: string, patch: Parameters<typeof setFit>[2]) => useProjectStore.getState().commit((d) => setFit(d, id, patch));
  if (candidates.length === 0) return null;
  return (
    <section className="fit-section">
      <h4>3 · {t('Anzupassende Werte')}</h4>
      <table className="fit-table">
        <thead>
          <tr>
            <th />
            <th>{t('Bauteil')}</th>
            <th className="num">{t('Startwert')}</th>
            <th className="num">min</th>
            <th className="num">max</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {candidates.map((e) => {
            const blocker = fitBlocker(e);
            const on = !!e.fit?.enabled && !blocker;
            const d = defaultBounds(e);
            const err = on ? checkBounds(e) : null;
            const unit = ELEMENT_INFO[e.type].unit;
            return (
              <tr key={e.id} className={on ? 'selected' : blocker ? 'blocked' : ''} title={blocker ?? undefined}>
                <td>
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={!!blocker || disabled}
                    onChange={(ev) => edit(e.id, { enabled: ev.target.checked })}
                    aria-label={t('{name} anpassen', { name: e.name })}
                  />
                </td>
                <td>
                  <span className="badge" style={{ color: TYPE_COLORS[e.type], borderColor: TYPE_COLORS[e.type] }}>
                    {ELEMENT_INFO[e.type].short}
                  </span>{' '}
                  {e.name}
                </td>
                <td className="num">{blocker ? <span className="muted small">{blocker}</span> : `${formatNumber(e.value!)} ${unit}`}</td>
                {on ? (
                  <>
                    <td className="num">
                      <NumberInput ariaLabel={t('{name} Untergrenze', { name: e.name })} value={e.fit?.min} placeholder={formatNumber(d.min)} onChange={(v) => edit(e.id, { min: v ?? undefined })} />
                    </td>
                    <td className="num">
                      <NumberInput ariaLabel={t('{name} Obergrenze', { name: e.name })} value={e.fit?.max} placeholder={formatNumber(d.max)} onChange={(v) => edit(e.id, { max: v ?? undefined })} />
                    </td>
                    <td className="sim-failed small">{err}</td>
                  </>
                ) : (
                  <td colSpan={3} />
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="muted small">{t('Leere Grenzen = Startwert ÷ 10 … × 10 (Temperaturen/Wärmeströme: ± Betrag, mind. ± 10).')}</p>
    </section>
  );
}

function WindowSection({ cfg }: { cfg: FittingConfig }) {
  if (!cfg.data) return null;
  const tMax = cfg.data.t[cfg.data.t.length - 1];
  return (
    <section className="fit-section">
      <h4>4 · {t('Auswertezeitraum')}</h4>
      <div className="fit-row">
        <label className="inline">
          {t('von')}
          <NumberInput ariaLabel={t('Auswertung ab (s)')} value={cfg.tFrom} placeholder="0" onChange={(v) => commitFitting((f) => void (f.tFrom = v))} />
          s
        </label>
        <label className="inline">
          {t('bis')}
          <NumberInput ariaLabel={t('Auswertung bis (s)')} value={cfg.tTo} placeholder={formatNumber(tMax)} onChange={(v) => commitFitting((f) => void (f.tTo = v))} />
          s
        </label>
        <span className="muted small">{t('z. B. die Einschwingphase am Anfang ausschließen. Simuliert wird immer ab t = 0.')}</span>
      </div>
    </section>
  );
}

function ResultView({ result, project }: { result: FitResult | FitFailure; project: Project }) {
  const [target, setTarget] = useState(0);
  const chart = useMemo(() => {
    if (!result.ok) return null;
    const all = [...new Set(result.targets.flatMap((tg) => tg.t))].sort((a, b) => a - b);
    const index = new Map(all.map((time, i) => [time, i]));
    const shown = [Math.min(target, result.targets.length - 1)];
    const curves: Curve[] = [];
    for (const j of shown) {
      const tg = result.targets[j];
      // Je Diagramm eine Messgröße: Messung blau (Punkte), Start grau gestrichelt, angepasst orange
      const [color, fitted] = SERIES_COLORS;
      const spread = (vals: number[]) => {
        const out = new Array<number | null>(all.length).fill(null);
        tg.t.forEach((time, i) => (out[index.get(time)!] = vals[i]));
        return out;
      };
      curves.push({ id: `m${j}`, label: t('{name} gemessen', { name: tg.label }), color, values: spread(tg.v), points: true });
      curves.push({ id: `s${j}`, label: t('Start'), color: '#8a8a8a', values: spread(result.simStart[j]), dash: [5, 4], width: 1.5 });
      curves.push({ id: `e${j}`, label: t('angepasst'), color: fitted, values: spread(result.simEnd[j]) });
    }
    return { times: Float64Array.from(all), curves, unit: timeUnitFor(all[all.length - 1] ?? 1) };
  }, [result, target]);

  if (!result.ok) return <p className="sim-failed">{result.message}</p>;
  const stale = result.params.some((p) => project.elements.find((e) => e.id === p.id)?.value !== p.start);
  return (
    <div className="fit-result">
      <p>
        RMSE <strong>{fmt(result.rmseStart)} K → {fmt(result.rmse)} K</strong> ·{' '}
        {t('{n} Iteration(en), {k} Simulationen', { n: result.iterations, k: result.evaluations })} ·{' '}
        {result.converged ? t('konvergiert') : t('nicht konvergiert')}
      </p>
      <div className="results-grid">
        <table>
          <thead>
            <tr>
              <th>Parameter</th>
              <th className="num">{t('Start')}</th>
              <th className="num">{t('angepasst')}</th>
              <th className="num">± σ</th>
            </tr>
          </thead>
          <tbody>
            {result.params.map((p, i) => (
              <tr key={p.id}>
                <td>{p.name}</td>
                <td className="num">{formatNumber(p.start)}</td>
                <td className="num">
                  <strong>{formatNumber(Number(result.values[i].toPrecision(6)))}</strong> {p.unit}
                  {result.atBound[i] && <span className="bound-flag" title={t('liegt an einer Grenze')}> ⚠</span>}
                </td>
                <td className="num">
                  {result.sigma[i] === null
                    ? '–'
                    : `${fmt(result.sigma[i]!, 2)}${p.log ? ` (${fmt((100 * result.sigma[i]!) / result.values[i], 2)} %)` : ''}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <table>
          <thead>
            <tr>
              <th>{t('Messgröße')}</th>
              <th className="num">RMSE</th>
            </tr>
          </thead>
          <tbody>
            {result.targets.map((tg, j) => (
              <tr key={tg.label} className={`pick${j === Math.min(target, result.targets.length - 1) ? ' selected' : ''}`} onClick={() => setTarget(j)} title={t('Im Diagramm zeigen')}>
                <td>{tg.label}</td>
                <td className="num">{fmt(result.rmseByTarget[j])} K</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {result.warnings.length > 0 && (
        <ul className="sim-issues">
          {result.warnings.map((w) => (
            <li key={w} className="warning">
              {w}
            </li>
          ))}
        </ul>
      )}
      {chart && <TimeChart times={chart.times} curves={chart.curves} yLabel={t('Temperatur in °C')} unit={chart.unit} marker={-1} onPick={() => {}} height={200} />}
      <div className="fit-row">
        <button type="button" className="primary" onClick={() => applyFit(result)} disabled={stale} title={stale ? t('Werte wurden inzwischen geändert – Fitting neu starten') : undefined}>
          {t('Werte übernehmen')}
        </button>
        <button type="button" onClick={() => useProjectStore.getState().setFitResult(null)}>
          {t('Verwerfen')}
        </button>
        {stale && <span className="stale">{t('Startwerte wurden inzwischen geändert.')}</span>}
      </div>
    </div>
  );
}

export function FittingPanel() {
  const project = useProjectStore((s) => s.project);
  const fitRun = useProjectStore((s) => s.fitRun);
  const result = useProjectStore((s) => s.fitResult);
  const running = useProjectStore((s) => s.running);
  const cfg = project.fitting;
  const selected = project.elements.filter((e) => e.fit?.enabled && !fitBlocker(e));
  const p = fitRun?.progress;

  return (
    <div className="fit-tab">
      <div className="fit-config">
        <DataSection cfg={cfg} />
        <MappingSection cfg={cfg} project={project} />
        <ParamSection project={project} disabled={!!fitRun} />
        <WindowSection cfg={cfg} />
      </div>
      <div className="fit-output">
        <div className="sim-controls">
          {fitRun ? (
            <>
              <span className="small">
                {p
                  ? t('Iteration {n} · RMSE {rmse} K · {k} Simulationen', { n: p.iteration, rmse: fmt(p.rmse), k: p.evaluations })
                  : t('Startet …')}
              </span>
              <button type="button" onClick={cancelFit}>
                {t('Abbrechen')}
              </button>
            </>
          ) : (
            <button type="button" className="primary" onClick={startFit} disabled={!!running}>
              ▶ {t('Fitting starten')}
            </button>
          )}
          {!fitRun && <span className="muted small">{t('{n} Parameter gewählt · Zeitschritt {dt} s aus „Simulation“', { n: selected.length, dt: formatNumber(project.simulation.dt) })}</span>}
        </div>
        {fitRun && p && (
          <p className="small muted">
            {selected
              .map((e, i) => `${e.name} = ${formatNumber(Number(p.values[i]?.toPrecision(4)))}`)
              .join(' · ')}
          </p>
        )}
        {result && <ResultView result={result} project={project} />}
        {!result && !fitRun && (
          <p className="muted small">
            {t('Ablauf: Messdaten laden → Messspalten Knoten zuordnen (gemessene Umgebung/Einstrahlung als Eingang der Quellen) → Werte ankreuzen → starten. Verfahren: Levenberg-Marquardt, jede Iteration rechnet die dynamische Simulation mehrfach.')}
          </p>
        )}
      </div>
    </div>
  );
}

