/**
 * Speichern und Laden von Projektdateien (*.heatcircuit.json).
 *
 * Beim Laden wird die Struktur streng geprüft: Eine Datei, die nicht passt,
 * wird mit einer verständlichen Fehlermeldung abgelehnt, statt die App in
 * einen kaputten Zustand zu bringen.
 */
import { defaultSimulation } from './factory';
import { parseFitting } from './fitting';
import { t, tk } from '../i18n';
import {
  ELEMENT_TYPES,
  FILE_FORMAT,
  FILE_VERSION,
  ONE_TERMINAL_TYPES,
  type CircuitElement,
  type ElementType,
  type FitSettings,
  type FormulaRef,
  type OneTerminalType,
  type Profile,
  type Project,
  type RadiationParams,
  type SimulationSettings,
  type ThermalNode,
  type TimeSeries,
} from './types';

export const FILE_EXTENSION = '.heatcircuit.json';

export type ParseResult =
  | { ok: true; project: Project; migratedFrom?: number }
  | { ok: false; error: string };

/** Projekt → JSON-Text (eingerückt, damit Dateien lesbar und diffbar sind). */
export function serializeProject(project: Project, now = new Date()): string {
  const out: Project = { ...project, meta: { ...project.meta, modified: now.toISOString() } };
  return JSON.stringify(out, null, 2);
}

/** Dateiname aus dem Projekttitel, z. B. "Flachkollektor.heatcircuit.json". */
export function fileNameFor(project: Project): string {
  const base = project.meta.title.trim().replace(/[\\/:*?"<>|]+/g, '_') || 'projekt';
  return base + FILE_EXTENSION;
}

class FormatError extends Error {}

function fail(path: string, expected: string): never {
  throw new FormatError(t('{path}: {expected} erwartet', { path, expected: t(expected) }));
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
function obj(v: unknown, path: string): Record<string, unknown> {
  return isObj(v) ? v : fail(path, tk('Objekt'));
}
function str(v: unknown, path: string): string {
  return typeof v === 'string' ? v : fail(path, tk('Text'));
}
function num(v: unknown, path: string): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fail(path, tk('Zahl'));
}
function optNum(v: unknown, path: string): number | undefined {
  return v === undefined ? undefined : num(v, path);
}
function numOrNull(v: unknown, path: string): number | null {
  return v === null || v === undefined ? null : num(v, path);
}
function arr(v: unknown, path: string): unknown[] {
  return Array.isArray(v) ? v : fail(path, tk('Liste'));
}

function parseNode(v: unknown, path: string): ThermalNode {
  const o = obj(v, path);
  return {
    id: str(o.id, `${path}.id`),
    name: str(o.name, `${path}.name`),
    x: num(o.x, `${path}.x`),
    y: num(o.y, `${path}.y`),
    T0: o.T0 === undefined ? 20 : num(o.T0, `${path}.T0`),
  };
}

function parseRad(v: unknown, path: string): RadiationParams | null {
  if (v === null || v === undefined) return null;
  const o = obj(v, path);
  const mode = o.mode === 'nonlinear' ? 'nonlinear' : o.mode === 'linear' ? 'linear' : fail(`${path}.mode`, tk('"linear" oder "nonlinear"'));
  return {
    mode,
    epsilon1: optNum(o.epsilon1, `${path}.epsilon1`),
    epsilon2: optNum(o.epsilon2, `${path}.epsilon2`),
    area1: optNum(o.area1, `${path}.area1`),
    area2: optNum(o.area2, `${path}.area2`),
    viewFactor: optNum(o.viewFactor, `${path}.viewFactor`),
  };
}

function parseFormula(v: unknown, path: string): FormulaRef | null {
  if (v === null || v === undefined) return null;
  const o = obj(v, path);
  const inputsRaw = obj(o.inputs ?? {}, `${path}.inputs`);
  const inputs: Record<string, number> = {};
  for (const [k, val] of Object.entries(inputsRaw)) inputs[k] = num(val, `${path}.inputs.${k}`);
  const ref: FormulaRef = { kind: str(o.kind, `${path}.kind`), inputs };
  if (o.options !== undefined) {
    const optRaw = obj(o.options, `${path}.options`);
    ref.options = {};
    for (const [k, val] of Object.entries(optRaw)) ref.options[k] = str(val, `${path}.options.${k}`);
  }
  return ref;
}

function parseProfile(v: unknown, path: string): Profile | null {
  if (v === null || v === undefined) return null;
  const o = obj(v, path);
  switch (o.kind) {
    case 'step':
      return { kind: 'step', before: num(o.before, `${path}.before`), after: num(o.after, `${path}.after`), t: num(o.t, `${path}.t`) };
    case 'ramp':
      return {
        kind: 'ramp',
        from: num(o.from, `${path}.from`),
        to: num(o.to, `${path}.to`),
        t0: num(o.t0, `${path}.t0`),
        t1: num(o.t1, `${path}.t1`),
      };
    case 'sine':
      return {
        kind: 'sine',
        mean: num(o.mean, `${path}.mean`),
        amplitude: num(o.amplitude, `${path}.amplitude`),
        period: num(o.period, `${path}.period`),
        phase: o.phase === undefined ? 0 : num(o.phase, `${path}.phase`),
      };
    default:
      return fail(`${path}.kind`, tk('"step", "ramp" oder "sine"'));
  }
}

function parseFit(v: unknown, path: string): FitSettings | null {
  if (v === null || v === undefined) return null;
  const o = obj(v, path);
  return {
    enabled: o.enabled === true,
    min: optNum(o.min, `${path}.min`),
    max: optNum(o.max, `${path}.max`),
  };
}

function parseElement(v: unknown, path: string): CircuitElement {
  const o = obj(v, path);
  const type = str(o.type, `${path}.type`);
  if (!(ELEMENT_TYPES as readonly string[]).includes(type)) {
    fail(`${path}.type`, t('einer von {list}', { list: ELEMENT_TYPES.join(', ') }));
  }
  const base = {
    id: str(o.id, `${path}.id`),
    name: str(o.name, `${path}.name`),
    x: num(o.x, `${path}.x`),
    y: num(o.y, `${path}.y`),
    value: numOrNull(o.value, `${path}.value`),
    series: o.series === undefined || o.series === null ? null : str(o.series, `${path}.series`),
    profile: parseProfile(o.profile, `${path}.profile`),
    formula: parseFormula(o.formula, `${path}.formula`),
    fit: parseFit(o.fit, `${path}.fit`),
    a: str(o.a, `${path}.a`),
  };
  if ((ONE_TERMINAL_TYPES as readonly string[]).includes(type)) {
    return { ...base, type: type as OneTerminalType };
  }
  const rotation = o.rotation === undefined ? 0 : num(o.rotation, `${path}.rotation`);
  if (rotation !== 0 && rotation !== 90) fail(`${path}.rotation`, tk('0 oder 90'));
  return {
    ...base,
    type: type as Exclude<ElementType, OneTerminalType>,
    b: str(o.b, `${path}.b`),
    rotation,
    rad: type === 'RAD' ? parseRad(o.rad, `${path}.rad`) : null,
  };
}

function parseSeries(v: unknown, path: string): TimeSeries {
  const o = obj(v, path);
  const t = arr(o.t, `${path}.t`).map((x, i) => num(x, `${path}.t[${i}]`));
  const values = arr(o.v, `${path}.v`).map((x, i) => num(x, `${path}.v[${i}]`));
  if (t.length !== values.length) fail(path, tk('gleich viele Zeitpunkte und Werte'));
  const s: TimeSeries = { id: str(o.id, `${path}.id`), name: str(o.name, `${path}.name`), unit: str(o.unit ?? '', `${path}.unit`), t, v: values };
  if (o.owner !== undefined) s.owner = str(o.owner, `${path}.owner`);
  return s;
}

function parseSimulation(v: unknown, path: string): SimulationSettings {
  const d = defaultSimulation();
  if (v === undefined) return d;
  const o = obj(v, path);
  return {
    mode: o.mode === 'transient' ? 'transient' : 'steady',
    tEnd: o.tEnd === undefined ? d.tEnd : num(o.tEnd, `${path}.tEnd`),
    dt: o.dt === undefined ? d.dt : num(o.dt, `${path}.dt`),
    method: o.method === 'crank_nicolson' ? 'crank_nicolson' : 'implicit_euler',
    initial: o.initial === 'steady' ? 'steady' : 'T0',
  };
}

/**
 * Hebt ältere Dateiversionen auf den aktuellen Stand.
 * Bisher gibt es nur Version 1 – hier werden künftige Umwandlungen ergänzt.
 */
function migrate(raw: Record<string, unknown>, version: number): Record<string, unknown> {
  // Beispiel für später: if (version < 2) raw = migrateV1toV2(raw);
  void version;
  return raw;
}

/** JSON-Text → Projekt, mit Strukturprüfung. */
export function parseProject(text: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: t('Die Datei ist kein gültiges JSON.') };
  }
  try {
    const root = obj(raw, t('Datei'));
    if (root.format !== FILE_FORMAT) {
      return { ok: false, error: t('Die Datei ist keine HeatCircuit-Projektdatei.') };
    }
    const version = num(root.version, 'version');
    if (version > FILE_VERSION) {
      return {
        ok: false,
        error: t('Die Datei stammt aus einer neueren HeatCircuit-Version (Format {version}). Bitte die App aktualisieren.', { version }),
      };
    }
    const data = migrate(root, version);
    const meta = obj(data.meta ?? {}, 'meta');
    const now = new Date().toISOString();
    const project: Project = {
      format: FILE_FORMAT,
      version: FILE_VERSION,
      meta: {
        title: meta.title === undefined ? t('Unbenannt') : str(meta.title, 'meta.title'),
        description: meta.description === undefined ? '' : str(meta.description, 'meta.description'),
        created: meta.created === undefined ? now : str(meta.created, 'meta.created'),
        modified: meta.modified === undefined ? now : str(meta.modified, 'meta.modified'),
      },
      nodes: arr(data.nodes ?? [], 'nodes').map((n, i) => parseNode(n, `nodes[${i}]`)),
      elements: arr(data.elements ?? [], 'elements').map((e, i) => parseElement(e, `elements[${i}]`)),
      series: arr(data.series ?? [], 'series').map((s, i) => parseSeries(s, `series[${i}]`)),
      simulation: parseSimulation(data.simulation, 'simulation'),
      fitting: parseFitting(data.fitting),
    };
    const ids = new Set<string>();
    for (const item of [...project.nodes, ...project.elements, ...project.series]) {
      if (ids.has(item.id)) return { ok: false, error: t('Interne id „{id}“ ist doppelt vergeben.', { id: item.id }) };
      ids.add(item.id);
    }
    return version < FILE_VERSION ? { ok: true, project, migratedFrom: version } : { ok: true, project };
  } catch (err) {
    if (err instanceof FormatError) return { ok: false, error: t('Ungültige Projektdatei – {msg}.', { msg: err.message }) };
    throw err;
  }
}
