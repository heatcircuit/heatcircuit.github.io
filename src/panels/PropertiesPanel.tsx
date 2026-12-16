/** Eigenschaften des gewählten Objekts (bei genau einer Auswahl). */
import { useEffect, useState } from 'react';
import { checkRename, renameItem, reverseFlow, setElementValue, setNodeT0, updateRadiation } from '../model/edit';
import { ELEMENT_INFO, isTwoTerminal, TIME_DEPENDENT_TYPES, type CircuitElement, type RadiationParams, type ThermalNode } from '../model/types';
import { formatDuration } from '../solver/exportCsv';
import { useProjectStore } from '../store/projectStore';
import { NumberInput } from '../ui/NumberInput';
import { formatNumber } from '../ui/format';
import { TimeValueField } from './TimeValueField';
import { findFormula } from '../physics/formulas';
import { t, tr } from '../i18n';

function NameField({ id, name }: { id: string; name: string }) {
  const commit = useProjectStore((s) => s.commit);
  const [text, setText] = useState(name);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setText(name);
    setError(null);
  }, [name, id]);
  const apply = () => {
    const next = text.trim();
    if (next === name) return;
    const err = checkRename(useProjectStore.getState().project, id, next);
    if (err) {
      setError(err);
      return;
    }
    commit((d) => renameItem(d, id, next));
  };
  return (
    <label className="prop">
      <span>{t('Name')}</span>
      <input
        value={text}
        aria-invalid={error ? true : undefined}
        title={error ?? undefined}
        onChange={(e) => {
          setText(e.target.value);
          setError(null);
        }}
        onBlur={apply}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          if (e.key === 'Escape') {
            setText(name);
            setError(null);
          }
        }}
      />
      {error && <em className="prop-error">{error}</em>}
    </label>
  );
}

const positive = (v: number) => (v > 0 ? null : t('Muss größer als 0 sein'));
const fraction = (v: number) => (v > 0 && v <= 1 ? null : t('Muss zwischen 0 und 1 liegen'));

function RadiationFields({ el }: { el: CircuitElement & { rad?: RadiationParams | null } }) {
  const commit = useProjectStore((s) => s.commit);
  const rad = el.rad ?? { mode: 'linear' as const };
  const patch = (p: Partial<RadiationParams>) => commit((d) => updateRadiation(d, el.id, p));
  const field = (key: keyof RadiationParams, label: string, unit: string, check: (v: number) => string | null, optional = false) => (
    <label className="prop">
      <span>{label}</span>
      <span className="prop-value">
        <NumberInput
          value={rad[key] as number | undefined}
          ariaLabel={label}
          placeholder={optional ? t('leer = große Umgebung') : '—'}
          validate={check}
          onChange={(v) => patch({ [key]: v ?? undefined })}
        />
        <span className="unit">{unit}</span>
      </span>
    </label>
  );
  return (
    <>
      <div className="prop">
        <span>{t('Berechnung')}</span>
        <div className="segmented" role="radiogroup" aria-label={t('Strahlungsmodell')}>
          <button type="button" role="radio" aria-checked={rad.mode === 'linear'} className={rad.mode === 'linear' ? 'on' : ''} onClick={() => patch({ mode: 'linear' })}>
            {t('Linear (R fest)')}
          </button>
          <button type="button" role="radio" aria-checked={rad.mode === 'nonlinear'} className={rad.mode === 'nonlinear' ? 'on' : ''} onClick={() => patch({ mode: 'nonlinear' })}>
            {t('Nichtlinear (T⁴)')}
          </button>
        </div>
      </div>
      {rad.mode === 'nonlinear' ? (
        <>
          {field('epsilon1', t('ε₁ Fläche 1'), '–', fraction)}
          {field('area1', t('A₁ Fläche 1'), 'm²', positive)}
          {field('viewFactor', t('F₁₂ Sichtfaktor'), '–', fraction, true)}
          {field('epsilon2', t('ε₂ Fläche 2'), '–', fraction, true)}
          {field('area2', t('A₂ Fläche 2'), 'm²', positive, true)}
          <p className="prop-note">
            Q = σ·(T₁⁴ − T₂⁴) / [(1−ε₁)/(ε₁A₁) + 1/(A₁F₁₂) + (1−ε₂)/(ε₂A₂)]. {t('Ohne ε₂/A₂ strahlt Fläche 1 gegen eine große Umgebung, F₁₂ leer = 1.')}
          </p>
        </>
      ) : (
        <ValueField el={el} />
      )}
    </>
  );
}

function ValueField({ el }: { el: CircuitElement }) {
  const commit = useProjectStore((s) => s.commit);
  const info = ELEMENT_INFO[el.type];
  const allowNegative = el.type === 'TSRC' || el.type === 'QSRC';
  return (
    <label className="prop">
      <span>
        {info.quantity} ({tr(info.label)})
      </span>
      <span className="prop-value">
        <NumberInput
          value={el.value}
          ariaLabel={`${info.quantity} ${el.name}`}
          placeholder="—"
          className={el.value === null ? 'missing' : undefined}
          validate={(v) => (!allowNegative && v <= 0 ? t('Muss größer als 0 sein') : null)}
          onChange={(v) => commit((d) => setElementValue(d, el.id, v))}
        />
        <span className="unit">{info.unit}</span>
      </span>
    </label>
  );
}

function ResultLine({ id, isNode }: { id: string; isNode: boolean }) {
  const sim = useProjectStore((s) => s.simulation);
  const project = useProjectStore((s) => s.project);
  const timeIndex = useProjectStore((s) => s.timeIndex);
  if (!sim || sim.kind === 'failed' || sim.project !== project) return null;
  let v: number | undefined;
  let when = t('stationär');
  if (sim.kind === 'steady') {
    v = isNode ? sim.result.temperatures.get(id) : sim.result.flows.get(id);
  } else {
    const i = Math.min(timeIndex, sim.result.times.length - 1);
    v = (isNode ? sim.result.temperatures.get(id) : sim.result.flows.get(id))?.[i];
    when = `t = ${formatDuration(sim.result.times[i])}`;
  }
  if (v === undefined) return null;
  return (
    <div className="prop result-line">
      <span>
        {isNode ? t('Temperatur') : t('Wärmestrom')} ({when})
      </span>
      <b>
        {formatNumber(Number(v.toFixed(isNode ? 2 : 3)))} {isNode ? '°C' : 'W'}
      </b>
    </div>
  );
}

export function PropertiesPanel() {
  const selection = useProjectStore((s) => s.selection);
  const project = useProjectStore((s) => s.project);
  const commit = useProjectStore((s) => s.commit);
  if (selection.length !== 1) return null;
  const id = selection[0];
  const node: ThermalNode | undefined = project.nodes.find((n) => n.id === id);
  const el: CircuitElement | undefined = project.elements.find((e) => e.id === id);
  if (!node && !el) return null;
  const nodeName = (nid: string) => project.nodes.find((n) => n.id === nid)?.name ?? '?';

  return (
    <section className="properties" aria-label={t('Eigenschaften')}>
      <h2>
        {t('Eigenschaften')} <span className="count">{node ? t('Temperaturknoten') : tr(ELEMENT_INFO[el!.type].label)}</span>
      </h2>
      <div className="props">
        <NameField id={id} name={(node ?? el)!.name} />
        {node && (
          <label className="prop">
            <span>{t('T₀ Anfangstemperatur')}</span>
            <span className="prop-value">
              <NumberInput value={node.T0} allowEmpty={false} ariaLabel={t('Anfangstemperatur')} onChange={(v) => v !== null && commit((d) => setNodeT0(d, id, v))} />
              <span className="unit">°C</span>
            </span>
          </label>
        )}
        {el && (
          <div className="prop">
            <span>{el.type === 'FLOW' ? t('Richtung') : t('Anschluss')}</span>
            <span className="prop-value">
              {isTwoTerminal(el) ? `${nodeName(el.a)} ${el.type === 'FLOW' ? '→' : '–'} ${nodeName(el.b)}` : nodeName(el.a)}
              {el.type === 'FLOW' && (
                <button type="button" className="small" onClick={() => commit((d) => reverseFlow(d, id))}>
                  ⇄ {t('umkehren')}
                </button>
              )}
            </span>
          </div>
        )}
        {el &&
          (el.type === 'RAD' ? (
            <RadiationFields el={el} />
          ) : TIME_DEPENDENT_TYPES.includes(el.type) ? (
            <TimeValueField key={el.id} el={el} valueField={<ValueField el={el} />} />
          ) : (
            <ValueField el={el} />
          ))}
        {el && <FormulaLine el={el} />}
        <ResultLine id={id} isNode={!!node} />
      </div>
    </section>
  );
}

function FormulaLine({ el }: { el: CircuitElement }) {
  const openFormula = useProjectStore((s) => s.openFormula);
  const f = el.formula ? findFormula(el.formula.kind) : undefined;
  return (
    <div className="prop">
      <span>{t('Herkunft')}</span>
      <span className="prop-value">
        <span className={f ? '' : 'muted'}>{f ? t('Formel: {label}', { label: tr(f.label) }) : t('direkt eingegeben')}</span>
        <button type="button" className="small fx-open" onClick={() => openFormula(el.id)}>
          ƒx {t('Formelrechner')}
        </button>
      </span>
    </div>
  );
}
