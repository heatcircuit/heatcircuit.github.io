import { useEffect, useMemo, useState } from 'react';
import { ELEMENT_INFO } from '../model/types';
import type { SimIssue } from '../solver/network';
import type { SteadyResult } from '../solver/steady';
import { useProjectStore } from '../store/projectStore';
import { runSteady } from '../store/simulationActions';
import { formatNumber } from '../ui/format';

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

function SimulationTab() {
  const sim = useProjectStore((s) => s.simulation);
  const project = useProjectStore((s) => s.project);
  const stale = sim !== null && sim.project !== project;

  return (
    <div className="sim-tab">
      <div className="sim-controls">
        <button type="button" className="primary" onClick={runSteady}>
          ▶ Stationär berechnen
        </button>
        <button type="button" disabled title="Folgt in Phase 4">
          ▶ Dynamisch (folgt)
        </button>
        {stale && <span className="stale">Projekt wurde geändert – Ergebnis ist veraltet.</span>}
      </div>
      {!sim && <p className="muted">Berechnet die Temperaturen im Beharrungszustand (Kapazitäten spielen dabei keine Rolle).</p>}
      {sim?.kind === 'failed' && (
        <>
          <p className="sim-failed">Berechnung nicht möglich:</p>
          <IssueList issues={sim.issues} />
        </>
      )}
      {sim?.kind === 'steady' && <SteadySummary result={sim.result} />}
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
  const sim = useProjectStore((s) => s.simulation);

  // Nach einer erfolgreichen Rechnung die Ergebnisse zeigen
  useEffect(() => {
    if (sim?.kind === 'steady') {
      setTab('results');
      setOpen(true);
    } else if (sim?.kind === 'failed') {
      setTab('sim');
      setOpen(true);
    }
  }, [sim]);

  return (
    <section className={`bottom-panel${open ? '' : ' collapsed'}`}>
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
          {tab === 'fit' && <p className="muted">Parameteranpassung an Messdaten – in Vorbereitung.</p>}
        </div>
      )}
    </section>
  );
}
