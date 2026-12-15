/**
 * Bauteiltabelle: entsteht automatisch aus dem Schaltbild.
 * Phase 1: Anzeige und Auswahl; Bearbeiten der Werte folgt in Phase 3.
 */
import { useMemo } from 'react';
import { TYPE_COLORS } from '../editor/Symbols';
import { ELEMENT_INFO, isTwoTerminal, type CircuitElement, type ElementType, type Project } from '../model/types';
import type { Issue } from '../model/validate';
import { useProjectStore } from '../store/projectStore';
import { formatNumber, formatValue } from '../ui/format';

interface Row {
  id: string;
  type: ElementType | 'NODE';
  name: string;
  connection: string;
  value: string;
  missing: boolean;
}

const GROUPS: { title: string; types: ElementType[] }[] = [
  { title: 'Widerstände', types: ['COND', 'CONV', 'RAD'] },
  { title: 'Fluidströme', types: ['FLOW'] },
  { title: 'Wärmekapazitäten', types: ['CAP'] },
  { title: 'Quellen', types: ['TSRC', 'QSRC'] },
];

function elementRow(e: CircuitElement, nodeName: (id: string) => string): Row {
  const connection = isTwoTerminal(e)
    ? `${nodeName(e.a)} ${e.type === 'FLOW' ? '→' : '–'} ${nodeName(e.b)}`
    : nodeName(e.a);
  const radNonlinear = isTwoTerminal(e) && e.type === 'RAD' && e.rad?.mode === 'nonlinear';
  return {
    id: e.id,
    type: e.type,
    name: e.name,
    connection,
    value: formatValue(e),
    missing: e.value === null && !e.series && !radNonlinear,
  };
}

function buildGroups(project: Project) {
  const names = new Map(project.nodes.map((n) => [n.id, n.name]));
  const nodeName = (id: string) => names.get(id) ?? '?';
  const groups: { title: string; rows: Row[] }[] = [
    {
      title: 'Temperaturknoten',
      rows: project.nodes.map((n) => ({
        id: n.id,
        type: 'NODE' as const,
        name: n.name,
        connection: '',
        value: `T₀ = ${formatNumber(n.T0)} °C`,
        missing: false,
      })),
    },
  ];
  for (const g of GROUPS) {
    groups.push({
      title: g.title,
      rows: project.elements.filter((e) => g.types.includes(e.type)).map((e) => elementRow(e, nodeName)),
    });
  }
  return groups;
}

export function ComponentTable({ issues }: { issues: Issue[] }) {
  const project = useProjectStore((s) => s.project);
  const selection = useProjectStore((s) => s.selection);
  const setSelection = useProjectStore((s) => s.setSelection);
  const groups = useMemo(() => buildGroups(project), [project]);
  const errorRefs = useMemo(() => new Set(issues.filter((i) => i.severity === 'error').map((i) => i.ref)), [issues]);
  const total = project.nodes.length + project.elements.length;

  return (
    <section className="component-table" aria-label="Bauteiltabelle">
      <h2>Bauteile {total > 0 && <span className="count">{total}</span>}</h2>
      {total === 0 ? (
        <p className="muted pad">Noch keine Bauteile. Die Tabelle füllt sich automatisch, sobald Bauteile gezeichnet werden.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Typ</th>
              <th>Name</th>
              <th>Verbindung</th>
              <th className="num">Wert</th>
            </tr>
          </thead>
          {groups
            .filter((g) => g.rows.length > 0)
            .map((g) => (
              <tbody key={g.title}>
                <tr className="group-row">
                  <th colSpan={4}>
                    {g.title} <span className="count">{g.rows.length}</span>
                  </th>
                </tr>
                {g.rows.map((r) => (
                  <tr
                    key={r.id}
                    className={`${selection.includes(r.id) ? 'selected' : ''}${errorRefs.has(r.id) ? ' has-error' : ''}`}
                    onClick={() => setSelection([r.id])}
                  >
                    <td>
                      {r.type === 'NODE' ? (
                        <span className="badge node-badge">●</span>
                      ) : (
                        <span className="badge" style={{ color: TYPE_COLORS[r.type], borderColor: TYPE_COLORS[r.type] }} title={ELEMENT_INFO[r.type].label}>
                          {ELEMENT_INFO[r.type].short}
                        </span>
                      )}
                    </td>
                    <td className="name-cell">{r.name}</td>
                    <td className="muted">{r.connection}</td>
                    <td className={`num${r.missing ? ' missing' : ''}`}>{r.value}</td>
                  </tr>
                ))}
              </tbody>
            ))}
        </table>
      )}
    </section>
  );
}

export function IssuesList({ issues }: { issues: Issue[] }) {
  const setSelection = useProjectStore((s) => s.setSelection);
  if (issues.length === 0) return null;
  const errors = issues.filter((i) => i.severity === 'error').length;
  return (
    <section className="issues" aria-label="Prüfhinweise">
      <h2>
        Prüfung{' '}
        <span className={`count ${errors > 0 ? 'error' : 'warning'}`}>
          {errors > 0 ? `${errors} Fehler` : `${issues.length} Hinweise`}
        </span>
      </h2>
      <ul>
        {issues.map((i, k) => (
          <li key={k} className={i.severity} onClick={() => i.ref && setSelection([i.ref])}>
            {i.message}
          </li>
        ))}
      </ul>
    </section>
  );
}
