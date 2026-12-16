import { track } from '../analytics';
import { useEffect, useMemo, useState } from 'react';
import { ELEMENT_INFO, type Project, type SimulationSettings } from '../model/types';
import { formatDuration, transientToCsv } from '../solver/exportCsv';
import type { SimIssue } from '../solver/network';
import type { SteadyResult } from '../solver/steady';
import { checkTimeSettings, type TransientResult } from '../solver/transient';
import { FittingPanel } from './FittingPanel';
import { useProjectStore } from '../store/projectStore';
import { cancelSimulation, runSimulation } from '../store/simulationActions';
import { formatNumber } from '../ui/format';
import { NumberInput } from '../ui/NumberInput';
import { MAX_CURVES, SERIES_COLORS, TimeChart, timeUnitFor, type Curve } from '../ui/TimeChart';

type TabId = 'sim' | 'results' | 'fit';

const fmt = (v: number, digits: number) => formatNumber(Number(v.toFixed(digits)));

function IssueList({ issues }: { issues: SimIssue[] }) {
  const setSelection = useProjectStore((s) => s.setSelection);
  if (issues.length === 0) return null;
  return (
    <ul className="sim-issues">
      {issues.map((i, k) => (
        <li key={k} className={i.severity} onClick={() => i.ref && setSelection([i.ref])}>
          {i.message}
        </li>
      ))}
    </ul>
  );
}

function setSim(patch: Partial<SimulationSettings>) {
  useProjectStore.getState().commit((d) => {
    d.simulation = { ...d.simulation, ...patch };
  });
}

function TransientSettings({ s }: { s: SimulationSettings }) {
  const timeError = checkTimeSettings(s.tEnd, s.dt);
  const steps = Math.ceil(s.tEnd / s.dt - 1e-9);
  return (
    <div className="sim-settings">
      <label>
        <span>Endzeit</span>
        <NumberInput
          ariaLabel="Endzeit in s"
          value={s.tEnd}
          allowEmpty={false}
          validate={(v) => (v > 0 ? null : 'Muss größer als 0 sein')}
          onChange={(v) => v !== null && setSim({ tEnd: v })}
        />
        <span className="unit">s</span>
        <span className="muted small">= {formatDuration(s.tEnd)}</span>
      </label>
      <label>
        <span>Zeitschritt Δt</span>
        <NumberInput
          ariaLabel="Zeitschritt in s"
          value={s.dt}
          allowEmpty={false}
          validate={(v) => (v > 0 ? null : 'Muss größer als 0 sein')}
          onChange={(v) => v !== null && setSim({ dt: v })}
        />
        <span className="unit">s</span>
        <span className="muted small">{timeError ? '' : `${steps.toLocaleString('de-DE')} Schritte`}</span>
      </label>
      <label>
        <span>Verfahren</span>
        <select
          value={s.method}
          onChange={(e) => setSim({ method: e.target.value as SimulationSettings['method'] })}
          title="Implizites Euler: sehr robust. Crank-Nicolson: genauer bei gleichem Zeitschritt."
        >
          <option value="implicit_euler">Implizites Euler (robust)</option>
          <option value="crank_nicolson">Crank-Nicolson (genauer)</option>
        </select>
      </label>
      <label>
        <span>Anfangszustand</span>
        <select value={s.initial} onChange={(e) => setSim({ initial: e.target.value as SimulationSettings['initial'] })}>
          <option value="T0">Anfangstemperaturen der Knoten</option>
          <option value="steady">Stationäre Lösung bei t = 0</option>
        </select>
      </label>
      {timeError && <p className="sim-failed">{timeError}</p>}
    </div>
  );
}

function SimulationTab() {
  const sim = useProjectStore((s) => s.simulation);
  const project = useProjectStore((s) => s.project);
  const running = useProjectStore((s) => s.running);
  const stale = sim !== null && sim.project !== project;
  const settings = project.simulation;
  const transient = settings.mode === 'transient';

  return (
    <div className="sim-tab">
      <div className="sim-controls">
        <div className="segmented" role="radiogroup" aria-label="Art der Rechnung">
          {(['steady', 'transient'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={settings.mode === m}
              className={settings.mode === m ? 'on' : ''}
              disabled={!!running}
              onClick={() => settings.mode !== m && setSim({ mode: m })}
            >
              {m === 'steady' ? 'Stationär' : 'Dynamisch'}
            </button>
          ))}
        </div>
        {running ? (
          <>
            <progress value={running.progress} max={1} aria-label="Fortschritt" />
            <span className="small">{Math.round(running.progress * 100)} %</span>
            <button type="button" onClick={cancelSimulation}>
              Abbrechen
            </button>
          </>
        ) : (
          <button type="button" className="primary" onClick={runSimulation} title="Strg+Enter">
            ▶ {transient ? 'Dynamisch berechnen' : 'Stationär berechnen'}
          </button>
        )}
        {stale && !running && <span className="stale">Projekt wurde geändert – Ergebnis ist veraltet.</span>}
      </div>
      {transient && <TransientSettings s={settings} />}
      {!sim && !transient && (
        <p className="muted">Berechnet die Temperaturen im Beharrungszustand (Kapazitäten spielen dabei keine Rolle).</p>
      )}
      {sim?.kind === 'failed' && (
        <>
          <p className="sim-failed">Berechnung nicht möglich:</p>
          <IssueList issues={sim.issues} />
        </>
      )}
      {sim?.kind === 'steady' && <SteadySummary result={sim.result} />}
      {sim?.kind === 'transient' && <TransientSummary project={sim.project} result={sim.result} />}
    </div>
  );
}

function SteadySummary({ result }: { result: SteadyResult }) {
  const b = result.balance;
  return (
    <div className="sim-summary">
      <p>
        <b>Stationäre Lösung</b>
        {result.iterations > 1 ? ` · ${result.iterations} Iterationen (nichtlineare Strahlung)` : ''}
      </p>
      <table className="balance">
        <tbody>
          <tr>
            <td>Wärmestromquellen</td>
            <td className="num">{fmt(b.fromHeatSources, 2)} W</td>
          </tr>
          <tr>
            <td>An Temperaturquellen abgegeben</td>
            <td className="num">{fmt(-b.fromTemperatureSources, 2)} W</td>
          </tr>
          <tr>
            <td>Vom Fluid aufgenommen</td>
            <td className="num">{fmt(b.toFluid, 2)} W</td>
          </tr>
          <tr className="muted">
            <td>Bilanzfehler</td>
            <td className="num">{b.residual.toExponential(1).replace('.', ',')} W</td>
          </tr>
        </tbody>
      </table>
      <IssueList issues={result.issues} />
    </div>
  );
}

function TransientSummary({ project, result }: { project: Project; result: TransientResult }) {
  const s = project.simulation;
  return (
    <div className="sim-summary">
      <p>
        <b>Dynamische Lösung</b> · {formatDuration(s.tEnd)} in {result.steps.toLocaleString('de-DE')} Schritten ·{' '}
        {s.method === 'crank_nicolson' ? 'Crank-Nicolson' : 'Implizites Euler'}
        {result.stride > 1 ? ` · jeder ${result.stride}. Schritt gespeichert` : ''}
      </p>
      <IssueList issues={result.issues} />
    </div>
  );
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Sichtbare Kurven: Farbe bleibt am Objekt, solange es angezeigt wird. */
function useCurveSlots(candidates: string[]) {
  const [slots, setSlots] = useState<Record<string, number>>({});
  const key = candidates.join('|');
  // Beim Wechsel der Kandidaten: die ersten (bis zu 8) zeigen
  useEffect(() => {
    const next: Record<string, number> = {};
    candidates.slice(0, MAX_CURVES).forEach((id, i) => (next[id] = i));
    setSlots(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const toggle = (id: string) =>
    setSlots((cur) => {
      if (id in cur) {
        const { [id]: _removed, ...rest } = cur;
        void _removed;
        return rest;
      }
      const used = new Set(Object.values(cur));
      const free = SERIES_COLORS.findIndex((_, i) => !used.has(i));
      return free < 0 ? cur : { ...cur, [id]: free };
    });
  return { slots, toggle, full: Object.keys(slots).length >= MAX_CURVES };
}

function TransientResults({ project, result, stale }: { project: Project; result: TransientResult; stale: boolean }) {
  const selection = useProjectStore((s) => s.selection);
  const setSelection = useProjectStore((s) => s.setSelection);
  const timeIndex = useProjectStore((s) => s.timeIndex);
  const setTimeIndex = useProjectStore((s) => s.setTimeIndex);
  const [view, setView] = useState<'T' | 'Q'>('T');

  const items = useMemo(
    () =>
      view === 'T'
        ? project.nodes.map((n) => ({ id: n.id, name: n.name, type: '', values: result.temperatures.get(n.id)! }))
        : project.elements
            .filter((e) => result.flows.has(e.id))
            .map((e) => ({ id: e.id, name: e.name, type: ELEMENT_INFO[e.type].short, values: result.flows.get(e.id)! })),
    [project, result, view],
  );
  const { slots, toggle, full } = useCurveSlots(items.map((i) => i.id));
  const curves: Curve[] = useMemo(
    () =>
      items
        .filter((i) => i.id in slots)
        .map((i) => ({ id: i.id, label: i.name, color: SERIES_COLORS[slots[i.id]], values: i.values })),
    [items, slots],
  );
  const unit = useMemo(() => timeUnitFor(project.simulation.tEnd), [project.simulation.tEnd]);
  const idx = Math.min(timeIndex, result.times.length - 1);
  const t = result.times[idx];

  return (
    <div className={`results-tab transient${stale ? ' is-stale' : ''}`}>
      {stale && <p className="stale">Ergebnis gehört zu einem älteren Projektstand.</p>}
      <div className="results-toolbar">
        <div className="segmented" role="radiogroup" aria-label="Größe">
          <button type="button" role="radio" aria-checked={view === 'T'} className={view === 'T' ? 'on' : ''} onClick={() => setView('T')}>
            Temperaturen
          </button>
          <button type="button" role="radio" aria-checked={view === 'Q'} className={view === 'Q' ? 'on' : ''} onClick={() => setView('Q')}>
            Wärmeströme
          </button>
        </div>
        <label className="time-slider">
          <span>t =</span>
          <input
            type="range"
            min={0}
            max={result.times.length - 1}
            value={idx}
            onChange={(e) => setTimeIndex(Number(e.target.value))}
            aria-label="Zeitpunkt für die Anzeige im Schaltbild"
          />
          <b>{fmt(t / unit.factor, 3)} {unit.label}</b>
        </label>
        <button
          type="button"
          onClick={() => {
            download(`${project.meta.title.trim() || 'ergebnis'}_dynamisch.csv`, transientToCsv(project, result));
            track('csv-export');
          }}
          title="Alle Temperaturen und Wärmeströme als CSV (Excel)"
        >
          CSV exportieren
        </button>
      </div>
      <div className="transient-layout">
        <div className="chart-box">
          {curves.length > 0 ? (
            <TimeChart
              times={result.times}
              curves={curves}
              yLabel={view === 'T' ? 'T in °C' : 'Q̇ in W'}
              unit={unit}
              marker={idx}
              onPick={setTimeIndex}
            />
          ) : (
            <p className="muted">Keine Kurve gewählt – rechts Häkchen setzen.</p>
          )}
        </div>
        <div className="curve-list">
          <table>
            <thead>
              <tr>
                <th />
                <th>{view === 'T' ? 'Knoten' : 'Bauteil'}</th>
                <th className="num">{view === 'T' ? 'T in °C' : 'Q̇ in W'}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => {
                const on = i.id in slots;
                return (
                  <tr key={i.id} className={selection.includes(i.id) ? 'selected' : ''} onClick={() => setSelection([i.id])}>
                    <td>
                      <input
                        type="checkbox"
                        checked={on}
                        disabled={!on && full}
                        title={!on && full ? `Höchstens ${MAX_CURVES} Kurven gleichzeitig` : 'Im Diagramm zeigen'}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => toggle(i.id)}
                        aria-label={`${i.name} im Diagramm zeigen`}
                      />
                      {on && <span className="swatch" style={{ background: SERIES_COLORS[slots[i.id]] }} />}
                    </td>
                    <td>
                      {i.name} {i.type && <span className="muted">{i.type}</span>}
                    </td>
                    <td className="num">{fmt(i.values[idx], 2)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <p className="muted small">
        Klick ins Diagramm oder Schieberegler wählt den Zeitpunkt für das Schaltbild · Ziehen im Diagramm zoomt, Doppelklick setzt
        zurück · Kapazität = gespeicherte Leistung C·dT/dt.
      </p>
    </div>
  );
}

function ResultsTab() {
  const sim = useProjectStore((s) => s.simulation);
  const project = useProjectStore((s) => s.project);
  const selection = useProjectStore((s) => s.selection);
  const setSelection = useProjectStore((s) => s.setSelection);
  const rows = useMemo(() => {
    if (!sim || sim.kind !== 'steady') return null;
    const p = sim.project;
    return {
      nodes: p.nodes.map((n) => ({ id: n.id, name: n.name, T: sim.result.temperatures.get(n.id)! })),
      elements: p.elements
        .filter((e) => e.type !== 'CAP')
        .map((e) => ({ id: e.id, name: e.name, type: e.type, Q: sim.result.flows.get(e.id) ?? 0 })),
    };
  }, [sim]);
  if (sim?.kind === 'transient') {
    return <TransientResults project={sim.project} result={sim.result} stale={sim.project !== project} />;
  }
  if (!rows) return <p className="muted">Noch keine Ergebnisse. Im Reiter „Simulation“ berechnen.</p>;
  const stale = sim!.project !== project;
  return (
    <div className={`results-tab${stale ? ' is-stale' : ''}`}>
      {stale && <p className="stale">Ergebnis gehört zu einem älteren Projektstand.</p>}
      <div className="results-grid">
        <table>
          <thead>
            <tr>
              <th>Knoten</th>
              <th className="num">T in °C</th>
            </tr>
          </thead>
          <tbody>
            {rows.nodes.map((r) => (
              <tr key={r.id} className={selection.includes(r.id) ? 'selected' : ''} onClick={() => setSelection([r.id])}>
                <td>{r.name}</td>
                <td className="num">{fmt(r.T, 2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <table>
          <thead>
            <tr>
              <th>Bauteil</th>
              <th>Typ</th>
              <th className="num">Q̇ in W</th>
            </tr>
          </thead>
          <tbody>
            {rows.elements.map((r) => (
              <tr key={r.id} className={selection.includes(r.id) ? 'selected' : ''} onClick={() => setSelection([r.id])}>
                <td>{r.name}</td>
                <td className="muted">{ELEMENT_INFO[r.type].short}</td>
                <td className="num">{fmt(r.Q, 2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">
        Vorzeichen: Widerstände von erstem zu zweitem Knoten · Fluidstrom = vom Fluid aufgenommen · Temperaturquelle = an das Netz abgegeben.
      </p>
    </div>
  );
}

const TABS: { id: TabId; label: string }[] = [
  { id: 'sim', label: 'Simulation' },
  { id: 'results', label: 'Ergebnisse' },
  { id: 'fit', label: 'Fitting' },
];

export function BottomPanel() {
  const [open, setOpen] = useState(true);
  const [tab, setTab] = useState<TabId>('sim');
  const [height, setHeight] = useState(240);
  const sim = useProjectStore((s) => s.simulation);

  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = height;
    const move = (ev: PointerEvent) => {
      const max = window.innerHeight * 0.75;
      setHeight(Math.round(Math.min(max, Math.max(120, startH + startY - ev.clientY))));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  // Nach einer erfolgreichen Rechnung die Ergebnisse zeigen
  useEffect(() => {
    if (sim?.kind === 'steady' || sim?.kind === 'transient') {
      setTab('results');
      setOpen(true);
    } else if (sim?.kind === 'failed') {
      setTab('sim');
      setOpen(true);
    }
  }, [sim]);

  return (
    <section className={`bottom-panel${open ? '' : ' collapsed'}`} style={open ? { height } : undefined}>
      {open && (
        <div
          className="resize-handle"
          role="separator"
          aria-orientation="horizontal"
          aria-label="Höhe ändern"
          title="Ziehen, um die Höhe zu ändern"
          onPointerDown={startResize}
          onDoubleClick={() => setHeight(height < 300 ? 420 : 240)}
        />
      )}
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={t.id === tab}
            className={t.id === tab && open ? 'active' : ''}
            onClick={() => {
              setTab(t.id);
              setOpen(true);
            }}
          >
            {t.label}
          </button>
        ))}
        <button type="button" className="collapse" onClick={() => setOpen(!open)} title={open ? 'Einklappen' : 'Ausklappen'}>
          {open ? '▾' : '▴'}
        </button>
      </div>
      {open && (
        <div className="tab-body" role="tabpanel">
          {tab === 'sim' && <SimulationTab />}
          {tab === 'results' && <ResultsTab />}
          {tab === 'fit' && <FittingPanel />}
        </div>
      )}
    </section>
  );
}
