/**
 * Bauteiltabelle: entsteht automatisch aus dem Schaltbild.
 * Werte sind direkt in der Tabelle editierbar.
 */
import { useMemo } from 'react';
import { TYPE_COLORS } from '../editor/Symbols';
import { setElementValue, setNodeT0 } from '../model/edit';
import { PROFILE_LABELS } from '../model/timeFunctions';
import { ELEMENT_INFO, isTwoTerminal, type CircuitElement, type ElementType, type Project } from '../model/types';
import type { Issue } from '../model/validate';
import { useProjectStore } from '../store/projectStore';
import { NumberInput } from '../ui/NumberInput';
import { formatNumber } from '../ui/format';
import { t, tk, tr } from '../i18n';

interface Row {
  id: string;
  type: ElementType | 'NODE';
  name: string;
  connection: string;
  /** Bearbeitbarer Wert; null = nicht in der Tabelle bearbeitbar (Text in `display`). */
  value: number | null;
  editable: boolean;
  display?: string;
  unit: string;
  missing: boolean;
  allowNegative: boolean;
  /** Wert stammt aus dem Formelrechner */
  hasFormula: boolean;
}

const GROUPS: { title: string; types: ElementType[] }[] = [
  { title: tk('Widerstände'), types: ['COND', 'CONV', 'RAD'] },
  { title: tk('Fluidströme'), types: ['FLOW'] },
  { title: tk('Wärmekapazitäten'), types: ['CAP'] },
  { title: tk('Quellen'), types: ['TSRC', 'QSRC'] },
];

function elementRow(e: CircuitElement, nodeName: (id: string) => string): Row {
  const connection = isTwoTerminal(e)
    ? `${nodeName(e.a)} ${e.type === 'FLOW' ? '→' : '–'} ${nodeName(e.b)}`
    : nodeName(e.a);
  const radNonlinear = isTwoTerminal(e) && e.type === 'RAD' && e.rad?.mode === 'nonlinear';
  const special = e.series
    ? t('Zeitreihe')
    : e.profile
      ? tr(PROFILE_LABELS[e.profile.kind])
      : radNonlinear
        ? t('nichtlinear (ε, A)')
        : undefined;
  return {
    id: e.id,
    type: e.type,
    name: e.name,
    connection,
    value: e.value,
    editable: !special,
    display: special,
    unit: ELEMENT_INFO[e.type].unit,
    missing: e.value === null && !special,
    allowNegative: e.type === 'TSRC' || e.type === 'QSRC',
    hasFormula: !!e.formula,
  };
}

function buildGroups(project: Project) {
  const names = new Map(project.nodes.map((n) => [n.id, n.name]));
  const nodeName = (id: string) => names.get(id) ?? '?';
  const groups: { title: string; rows: Row[] }[] = [
    {
      title: t('Temperaturknoten (Anfangstemperatur)'),
      rows: project.nodes.map((n) => ({
        id: n.id,
        type: 'NODE' as const,
        name: n.name,
        connection: '',
        value: n.T0,
        editable: true,
        unit: '°C',
        missing: false,
        allowNegative: true,
        hasFormula: false,
      })),
    },
  ];
  for (const g of GROUPS) {
    groups.push({
      title: tr(g.title),
      rows: project.elements.filter((e) => g.types.includes(e.type)).map((e) => elementRow(e, nodeName)),
    });
  }
  return groups;
}

export function ComponentTable({ issues }: { issues: Issue[] }) {
  const project = useProjectStore((s) => s.project);
  const selection = useProjectStore((s) => s.selection);
  const setSelection = useProjectStore((s) => s.setSelection);
  const commit = useProjectStore((s) => s.commit);
  const openFormula = useProjectStore((s) => s.openFormula);
  const groups = useMemo(() => buildGroups(project), [project]);
  const errorRefs = useMemo(() => new Set(issues.filter((i) => i.severity === 'error').map((i) => i.ref)), [issues]);
  const total = project.nodes.length + project.elements.length;

  const onValue = (r: Row, v: number | null) => {
    if (r.type === 'NODE') {
      if (v !== null) commit((d) => setNodeT0(d, r.id, v));
    } else {
      commit((d) => setElementValue(d, r.id, v));
    }
  };

  return (
    <section className="component-table" aria-label={t('Bauteiltabelle')}>
      <h2>{t('Bauteile')} {total > 0 && <span className="count">{total}</span>}</h2>
      {total === 0 ? (
        <p className="muted pad">{t('Noch keine Bauteile. Die Tabelle füllt sich automatisch, sobald Bauteile gezeichnet werden.')}</p>
      ) : (
        <table>
          <colgroup>
            <col className="c-type" />
            <col className="c-name" />
            <col className="c-conn" />
            <col className="c-value" />
            <col className="c-unit" />
            <col className="c-fx" />
          </colgroup>
          <thead>
            <tr>
              <th>{t('Typ')}</th>
              <th>{t('Name')}</th>
              <th>{t('Verbindung')}</th>
              <th className="num">{t('Wert')}</th>
              <th>{t('Einheit')}</th>
              <th aria-label={t('Formelrechner')} />
            </tr>
          </thead>
          {groups
            .filter((g) => g.rows.length > 0)
            .map((g) => (
              <tbody key={g.title}>
                <tr className="group-row">
                  <th colSpan={6}>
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
                        <span
                          className="badge"
                          style={{ color: TYPE_COLORS[r.type], borderColor: TYPE_COLORS[r.type] }}
                          title={tr(ELEMENT_INFO[r.type].label)}
                        >
                          {ELEMENT_INFO[r.type].short}
                        </span>
                      )}
                    </td>
                    <td className="name-cell" title={r.name}>
                      {r.name}
                    </td>
                    <td className="muted conn-cell" title={r.connection}>
                      {r.connection}
                    </td>
                    <td className="num">
                      {r.editable ? (
                        <NumberInput
                          value={r.value}
                          ariaLabel={t('Wert {name}', { name: r.name })}
                          placeholder="—"
                          className={r.missing ? 'missing' : undefined}
                          allowEmpty={r.type !== 'NODE'}
                          validate={(v) => (!r.allowNegative && v <= 0 ? t('Wert muss größer als 0 sein') : null)}
                          onChange={(v) => onValue(r, v)}
                        />
                      ) : (
                        <span className="muted">{r.display}</span>
                      )}
                    </td>
                    <td className="unit">{r.editable ? r.unit : ''}</td>
                    <td className="fx-cell">
                      {r.type !== 'NODE' && (
                        <button
                          type="button"
                          className={`fx-button${r.hasFormula ? ' on' : ''}`}
                          title={r.hasFormula ? t('Wert stammt aus dem Formelrechner – öffnen') : t('Formelrechner öffnen')}
                          aria-label={t('Formelrechner für {name}', { name: r.name })}
                          onClick={(e) => {
                            e.stopPropagation();
                            openFormula(r.id);
                          }}
                        >
                          ƒx
                        </button>
                      )}
                    </td>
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
    <section className="issues" aria-label={t('Prüfhinweise')}>
      <h2>
        {t('Prüfung')}{' '}
        <span className={`count ${errors > 0 ? 'error' : 'warning'}`}>
          {errors > 0 ? t('{n} Fehler', { n: errors }) : t('{n} Hinweise', { n: issues.length })}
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

/** Hilfsfunktion für andere Panels: formatiert Zahl mit Einheit. */
export function withUnit(v: number, unit: string): string {
  return `${formatNumber(v)} ${unit}`;
}
