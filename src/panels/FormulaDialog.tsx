/**
 * Formelrechner: Formel wählen, Größen eingeben, Ergebnis prüfen und in das
 * Bauteil übernehmen. Die Eingaben werden am Bauteil gespeichert.
 */
import { track } from '../analytics';
import { useEffect, useMemo, useRef, useState } from 'react';
import { applyFormula } from '../model/edit';
import { ELEMENT_INFO, isTwoTerminal, type CircuitElement, type Project } from '../model/types';
import { FLUIDS } from '../physics/fluids';
import { evaluateFormula, findFormula, formulasFor, type Formula } from '../physics/formulas';
import { allMaterials, checkMaterial, loadCustomMaterials, saveCustomMaterials, type Material } from '../physics/materials';
import { newId } from '../model/factory';
import { useProjectStore } from '../store/projectStore';
import { NumberInput } from '../ui/NumberInput';
import { decimalSep, locale, t, tr } from '../i18n';

type Inputs = Record<string, number | null>;

/** Zahl lesbar mit 4 gültigen Stellen (große/kleine Zahlen mit Exponent). */
export function fmtSig(v: number): string {
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e6 || a < 1e-3) return v.toExponential(3).replace('.', decimalSep()).replace('e+', 'e');
  return Number(v.toPrecision(4)).toLocaleString(locale(), { maximumFractionDigits: 6 });
}

/** Schätzwerte für Temperaturen: letzte stationäre Lösung, sonst Anfangstemperaturen. */
function nodeTemperatures(project: Project, el: CircuitElement): { a: number; b: number | undefined } {
  const sim = useProjectStore.getState().simulation;
  const temp = (id: string) => {
    if (sim?.kind === 'steady' && sim.result.temperatures.has(id)) return sim.result.temperatures.get(id)!;
    return project.nodes.find((n) => n.id === id)?.T0 ?? 20;
  };
  return { a: temp(el.a), b: isTwoTerminal(el) ? temp(el.b) : undefined };
}

function initialInputs(f: Formula, el: CircuitElement, project: Project, previous: Inputs): Inputs {
  if (el.formula?.kind === f.id) {
    return Object.fromEntries(f.inputs.map((i) => [i.key, el.formula!.inputs[i.key] ?? i.default]));
  }
  const temps = nodeTemperatures(project, el);
  return Object.fromEntries(
    f.inputs.map((i) => {
      // Werte mit gleichem Schlüssel aus der vorher gewählten Formel übernehmen (z. B. Fläche A)
      if (previous[i.key] !== undefined && previous[i.key] !== null) return [i.key, previous[i.key]];
      if (i.nodeTemperature === 'a') return [i.key, Math.round(temps.a * 10) / 10];
      if (i.nodeTemperature === 'b' && temps.b !== undefined) return [i.key, Math.round(temps.b * 10) / 10];
      return [i.key, i.default];
    }),
  );
}

function initialOptions(f: Formula, el: CircuitElement): Record<string, string> {
  return Object.fromEntries(
    (f.options ?? []).map((o) => [o.key, el.formula?.kind === f.id ? (el.formula.options?.[o.key] ?? o.default) : o.default]),
  );
}

function MaterialPicker({ formula, inputs, setInputs }: { formula: Formula; inputs: Inputs; setInputs: (i: Inputs) => void }) {
  const [materials, setMaterials] = useState<Material[]>(allMaterials);
  const [selected, setSelected] = useState('');
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ name: '', lambda: null as number | null, rho: null as number | null, c: null as number | null });
  const [error, setError] = useState<string | null>(null);
  const fields = formula.inputs.filter((i) => i.material);
  if (fields.length === 0) return null;

  const pick = (id: string) => {
    setSelected(id);
    const m = materials.find((x) => x.id === id);
    if (!m) return;
    const next = { ...inputs };
    for (const f of fields) next[f.key] = m[f.material!];
    setInputs(next);
  };
  const startAdd = () => {
    const from = (prop: 'lambda' | 'rho' | 'c') => {
      const f = fields.find((x) => x.material === prop);
      return f ? (inputs[f.key] ?? null) : null;
    };
    setDraft({ name: '', lambda: from('lambda'), rho: from('rho'), c: from('c') });
    setError(null);
    setAdding(true);
  };
  const save = () => {
    const m = { name: draft.name.trim(), lambda: draft.lambda ?? NaN, rho: draft.rho ?? NaN, c: draft.c ?? NaN };
    const err = checkMaterial(m, materials);
    if (err) {
      setError(err);
      return;
    }
    const created: Material = { ...m, id: newId('mat'), custom: true };
    saveCustomMaterials([...loadCustomMaterials(), created]);
    setMaterials(allMaterials());
    setAdding(false);
    pick(created.id);
  };
  const remove = () => {
    saveCustomMaterials(loadCustomMaterials().filter((m) => m.id !== selected));
    setMaterials(allMaterials());
    setSelected('');
  };
  const current = materials.find((m) => m.id === selected);

  return (
    <div className="material-picker">
      <label>
        <span>{t('Material')}</span>
        <select value={selected} onChange={(e) => pick(e.target.value)} aria-label={t('Material aus der Bibliothek')}>
          <option value="">– {t('aus Bibliothek wählen')} –</option>
          <optgroup label={t('Bibliothek')}>
            {materials
              .filter((m) => !m.custom)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {tr(m.name)} (λ {fmtSig(m.lambda)}, ρ {fmtSig(m.rho)}, c {fmtSig(m.c)})
                </option>
              ))}
          </optgroup>
          {materials.some((m) => m.custom) && (
            <optgroup label={t('Eigene Materialien')}>
              {materials
                .filter((m) => m.custom)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {tr(m.name)} (λ {fmtSig(m.lambda)}, ρ {fmtSig(m.rho)}, c {fmtSig(m.c)})
                  </option>
                ))}
            </optgroup>
          )}
        </select>
        {current?.custom && (
          <button type="button" className="small" onClick={remove} title={t('Eigenes Material löschen')}>
            {t('Löschen')}
          </button>
        )}
        {!adding && (
          <button type="button" className="small" onClick={startAdd}>
            + {t('Eigenes Material')}
          </button>
        )}
      </label>
      {adding && (
        <div className="material-new">
          <input
            placeholder={t('Name')}
            aria-label={t('Name des Materials')}
            value={draft.name}
            onChange={(e) => {
              setDraft({ ...draft, name: e.target.value });
              setError(null);
            }}
            autoFocus
          />
          {(['lambda', 'rho', 'c'] as const).map((k) => (
            <span key={k} className="material-field">
              {k === 'lambda' ? 'λ' : k === 'rho' ? 'ρ' : 'c'}
              <NumberInput ariaLabel={`Material ${k}`} value={draft[k]} onChange={(v) => setDraft({ ...draft, [k]: v })} />
            </span>
          ))}
          <button type="button" className="small" onClick={save}>
            {t('Speichern')}
          </button>
          <button type="button" className="small" onClick={() => setAdding(false)}>
            {t('Abbrechen')}
          </button>
          {error && <em className="prop-error">{error}</em>}
          <span className="muted small">{t('Einheiten: λ in W/(m·K), ρ in kg/m³, c in J/(kg·K). Gespeichert in diesem Browser.')}</span>
        </div>
      )}
    </div>
  );
}

function DialogBody({ el, project, onClose }: { el: CircuitElement; project: Project; onClose: () => void }) {
  const commit = useProjectStore((s) => s.commit);
  const setNotice = useProjectStore((s) => s.setNotice);
  const formulas = useMemo(() => formulasFor(el.type), [el.type]);
  const info = ELEMENT_INFO[el.type];
  const startFormula = (el.formula && findFormula(el.formula.kind)?.types.includes(el.type) ? findFormula(el.formula.kind) : formulas[0])!;
  const [formula, setFormula] = useState<Formula>(startFormula);
  const [inputs, setInputs] = useState<Inputs>(() => initialInputs(startFormula, el, project, {}));
  const [options, setOptions] = useState<Record<string, string>>(() => initialOptions(startFormula, el));

  const result = useMemo(() => evaluateFormula(formula, inputs, options), [formula, inputs, options]);
  const ok = !('error' in result);

  const choose = (f: Formula) => {
    setFormula(f);
    setInputs(initialInputs(f, el, project, inputs));
    setOptions(initialOptions(f, el));
  };

  const apply = (nonlinear: boolean) => {
    if ('error' in result) return;
    const ref = {
      kind: formula.id,
      inputs: Object.fromEntries(formula.inputs.map((i) => [i.key, inputs[i.key] as number])),
      ...(formula.options ? { options } : {}),
    };
    const rad = nonlinear && formula.radiation ? formula.radiation(ref.inputs) : undefined;
    // 6 gültige Stellen genügen und bleiben in der Tabelle lesbar
    const value = Number(result.value.toPrecision(6));
    commit((d) => applyFormula(d, el.id, ref, value, rad));
    track('formel', { formel: formula.id });
    setNotice({
      kind: 'info',
      text: nonlinear
        ? t('{name}: Strahlungsparameter übernommen (nichtlinear).', { name: el.name })
        : t('{name} = {value} {unit} übernommen.', { name: el.name, value: fmtSig(result.value), unit: info.unit }),
    });
    onClose();
  };

  const timeDependent = !!el.series || !!el.profile;
  const temperatureSource = useMemo(() => {
    const sim = useProjectStore.getState().simulation;
    return sim?.kind === 'steady' && sim.result.temperatures.has(el.a) ? 'steady' : 'T0';
  }, [el.a]);
  const fluidNote = options.fluid ? FLUIDS.find((f) => f.id === options.fluid)?.note : undefined;

  return (
    <>
      <div className="formula-layout">
        <nav className="formula-list" aria-label={t('Formeln')}>
          {formulas.map((f) => (
            <button
              key={f.id}
              type="button"
              className={f.id === formula.id ? 'on' : ''}
              aria-pressed={f.id === formula.id}
              onClick={() => choose(f)}
            >
              {tr(f.label)}
              {el.formula?.kind === f.id && <span className="muted small"> · {t('aktuell')}</span>}
            </button>
          ))}
        </nav>
        <div className="formula-main">
          <p className="formula-text">{tr(formula.text)}</p>
          {formula.inputs.some((i) => i.nodeTemperature) && !el.formula && (
            <p className="muted small">
              {temperatureSource === 'steady'
                ? t('Temperaturen vorbelegt aus der letzten stationären Lösung.')
                : t('Temperaturen vorbelegt aus den Anfangstemperaturen der Knoten. Tipp: Zuerst stationär rechnen, dann werden die berechneten Temperaturen vorgeschlagen.')}
            </p>
          )}
          {formula.options?.map((o) => (
            <label className="formula-row" key={o.key}>
              <span className="sym" />
              <span>{tr(o.label)}</span>
              <select value={options[o.key]} onChange={(e) => setOptions({ ...options, [o.key]: e.target.value })}>
                {o.choices.map((c) => (
                  <option key={c.value} value={c.value}>
                    {tr(c.label)}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <MaterialPicker formula={formula} inputs={inputs} setInputs={setInputs} />
          {formula.inputs.map((i) => (
            <label className="formula-row" key={`${formula.id}.${i.key}`}>
              <span className="sym">{i.symbol}</span>
              <span>{tr(i.label)}</span>
              <span className="prop-value">
                <NumberInput
                  ariaLabel={`${i.symbol} ${tr(i.label)}`}
                  value={inputs[i.key]}
                  onChange={(v) => setInputs({ ...inputs, [i.key]: v })}
                />
                <span className="unit">{i.unit}</span>
              </span>
            </label>
          ))}
          <div className={`formula-result${ok ? '' : ' failed'}`} aria-live="polite">
            {'error' in result ? (
              <span className="prop-error">{result.error}</span>
            ) : (
              <>
                {result.steps.length > 0 && (
                  <table className="formula-steps">
                    <tbody>
                      {result.steps.map((s) => (
                        <tr key={s.label}>
                          <td>{tr(s.label)}</td>
                          <td className="num">{fmtSig(s.value)}</td>
                          <td className="unit">{s.unit}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                <p className="formula-value">
                  {info.quantity} = <b>{fmtSig(result.value)}</b> {info.unit}
                </p>
                {[...result.warnings, ...(fluidNote ? [tr(fluidNote)] : [])].map((w) => (
                  <p key={w} className="formula-warning">
                    ⚠ {w}
                  </p>
                ))}
              </>
            )}
          </div>
          {timeDependent && <p className="formula-warning">{t('Das Bauteil hat einen Zeitverlauf – beim Übernehmen wird daraus ein konstanter Wert.')}</p>}
          {formula.radiation && (
            <p className="muted small">
              {t('„Linear übernehmen“ setzt einen festen Widerstand für die geschätzten Temperaturen. „Nichtlinear übernehmen“ rechnet in der Simulation exakt mit T⁴ (die Temperaturen hier dienen dann nur der Vorschau).')}
            </p>
          )}
        </div>
      </div>
      <footer className="dialog-actions">
        <button type="button" onClick={onClose}>
          {t('Abbrechen')}
        </button>
        {formula.radiation && (
          <button type="button" disabled={!ok} onClick={() => apply(true)}>
            {t('Nichtlinear übernehmen')}
          </button>
        )}
        <button type="button" className="primary" disabled={!ok} onClick={() => apply(false)} title={t('Strg+Enter')}>
          {formula.radiation ? t('Linear übernehmen') : t('Übernehmen')}
        </button>
      </footer>
    </>
  );
}

export function FormulaDialog() {
  const formulaFor = useProjectStore((s) => s.formulaFor);
  const openFormula = useProjectStore((s) => s.openFormula);
  const project = useProjectStore((s) => s.project);
  const el = formulaFor ? project.elements.find((e) => e.id === formulaFor) : undefined;
  const dialogRef = useRef<HTMLDivElement>(null);
  const close = () => openFormula(null);

  // Bauteil gelöscht (z. B. per Undo) → Dialog schließen
  useEffect(() => {
    if (formulaFor && !el) openFormula(null);
  }, [formulaFor, el, openFormula]);

  // Tastatur, solange der Dialog offen ist. Läuft in der Capture-Phase am
  // Fenster, damit die Tastenkürzel der App (Entf, Strg+Z, Strg+Enter …) nicht
  // greifen – auch wenn der Fokus nach Enter im Feld nicht mehr im Dialog ist.
  useEffect(() => {
    if (!formulaFor) return;
    const onKey = (e: KeyboardEvent) => {
      const inDialog = dialogRef.current?.contains(e.target as Node) ?? false;
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        e.stopPropagation();
        (document.activeElement as HTMLElement | null)?.blur?.(); // offenes Feld übernehmen
        setTimeout(() => dialogRef.current?.querySelector<HTMLButtonElement>('.dialog-actions .primary:not(:disabled)')?.click(), 0);
        return;
      }
      if (e.key === 'Escape') {
        // Esc im Eingabefeld setzt nur das Feld zurück; ein zweites Esc schließt
        if (inDialog && e.target instanceof HTMLInputElement) return;
        e.stopPropagation();
        openFormula(null);
        return;
      }
      // Tasten nicht an die App weitergeben – außer in Eingabefeldern des Dialogs,
      // die Enter/Esc selbst brauchen (die App ignoriert Tasten in Eingabefeldern)
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if (!inDialog || !typing) e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [formulaFor, openFormula]);

  // Fokus in den Dialog, danach zurück
  useEffect(() => {
    if (!el) return;
    const before = document.activeElement as HTMLElement | null;
    const first = dialogRef.current?.querySelector<HTMLElement>('.formula-row input, .formula-row select');
    first?.focus();
    return () => before?.focus?.();
    // nur beim Öffnen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formulaFor]);

  if (!el) return null;
  return (
    <div className="dialog-backdrop">
      <div
        ref={dialogRef}
        className="dialog formula-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="formula-title"
      >
        <header>
          <h2 id="formula-title">
            ƒx {t('Formelrechner')} · <span className="badge-inline">{tr(ELEMENT_INFO[el.type].label)}</span> {el.name}
          </h2>
          <button type="button" className="dialog-close" onClick={close} aria-label={t('Schließen')}>
            ×
          </button>
        </header>
        <DialogBody key={el.id} el={el} project={project} onClose={close} />
      </div>
    </div>
  );
}
