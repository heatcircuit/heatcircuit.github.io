/**
 * Bearbeitungsoperationen auf einem Projekt.
 * Alle Funktionen verändern den übergebenen Entwurf (draft) direkt und werden
 * über `commit` im Store aufgerufen – so landet jede Änderung im Undo-Verlauf.
 */
import type { Point } from '../editor/routing';
import { newId, suggestElementName, suggestNodeName } from './factory';
import {
  isTwoTerminal,
  type CircuitElement,
  type FitSettings,
  type FormulaRef,
  type OneTerminalType,
  type Profile,
  type Project,
  type RadiationParams,
  type ThermalNode,
  type TimeSeries,
  type TwoTerminalType,
} from './types';
import { checkName } from './validate';
import { t } from '../i18n';

export const GRID = 20;
/** Abstand paralleler Zweipole zueinander. */
export const PARALLEL_SPACING = 60;
/** Abstand eines Einpols unterhalb seines Knotens. */
export const ONE_TERMINAL_DROP = 80;
/** Seitlicher Abstand mehrerer Einpole am selben Knoten. */
export const ONE_TERMINAL_SPACING = 60;

export function snapToGrid(v: number, grid = GRID): number {
  return Math.round(v / grid) * grid;
}

export function addNode(draft: Project, at: Point, name?: string): ThermalNode {
  const node: ThermalNode = { id: newId('n'), name: name ?? suggestNodeName(draft), x: at.x, y: at.y, T0: 20 };
  draft.nodes.push(node);
  return node;
}

/** Zweipole, die bereits zwischen denselben beiden Knoten liegen (egal in welcher Richtung). */
export function parallelCount(project: Project, a: string, b: string): number {
  return project.elements.filter((e) => isTwoTerminal(e) && ((e.a === a && e.b === b) || (e.a === b && e.b === a))).length;
}

/**
 * Position und Drehung eines neuen Zweipols zwischen zwei Knoten:
 * mittig, waagerecht oder senkrecht je nach Lage der Knoten. Liegen dort
 * schon Bauteile (parallel), wird abwechselnd nach beiden Seiten versetzt.
 */
export function twoTerminalPlacement(project: Project, a: ThermalNode, b: ThermalNode) {
  const rotation: 0 | 90 = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y) ? 0 : 90;
  const k = parallelCount(project, a.id, b.id);
  const offset = k === 0 ? 0 : (k % 2 === 1 ? 1 : -1) * Math.ceil(k / 2) * PARALLEL_SPACING;
  const mx = snapToGrid((a.x + b.x) / 2);
  const my = snapToGrid((a.y + b.y) / 2);
  return rotation === 0 ? { x: mx, y: my + offset, rotation } : { x: mx + offset, y: my, rotation };
}

export function addTwoTerminal(draft: Project, type: TwoTerminalType, a: ThermalNode, b: ThermalNode): CircuitElement {
  const pos = twoTerminalPlacement(draft, a, b);
  const el: CircuitElement = {
    id: newId('e'),
    type,
    name: suggestElementName(draft, type),
    a: a.id,
    b: b.id,
    x: pos.x,
    y: pos.y,
    rotation: pos.rotation,
    value: null,
    ...(type === 'RAD' ? { rad: { mode: 'linear' as const } } : {}),
  };
  draft.elements.push(el);
  return el;
}

/** Position eines neuen Einpols: unterhalb des Knotens, weitere daneben. */
export function oneTerminalPlacement(project: Project, node: ThermalNode): Point {
  const k = project.elements.filter((e) => !isTwoTerminal(e) && e.a === node.id).length;
  return { x: node.x + k * ONE_TERMINAL_SPACING, y: node.y + ONE_TERMINAL_DROP };
}

export function addOneTerminal(draft: Project, type: OneTerminalType, node: ThermalNode): CircuitElement {
  const pos = oneTerminalPlacement(draft, node);
  const el: CircuitElement = {
    id: newId('e'),
    type,
    name: suggestElementName(draft, type),
    a: node.id,
    x: pos.x,
    y: pos.y,
    value: type === 'TSRC' ? 20 : null,
  };
  draft.elements.push(el);
  return el;
}

/** Verschiebt Knoten und Bauteile um `delta`. */
export function moveItems(draft: Project, ids: Iterable<string>, delta: Point): void {
  const set = new Set(ids);
  for (const n of draft.nodes) {
    if (set.has(n.id)) {
      n.x += delta.x;
      n.y += delta.y;
    }
  }
  for (const e of draft.elements) {
    if (set.has(e.id)) {
      e.x += delta.x;
      e.y += delta.y;
    }
  }
}

/** Wie moveItems, aber als neue Kopie (für die Live-Vorschau beim Ziehen). */
export function movedCopy(project: Project, ids: ReadonlySet<string>, delta: Point): Project {
  if (delta.x === 0 && delta.y === 0) return project;
  return {
    ...project,
    nodes: project.nodes.map((n) => (ids.has(n.id) ? { ...n, x: n.x + delta.x, y: n.y + delta.y } : n)),
    elements: project.elements.map((e) => (ids.has(e.id) ? { ...e, x: e.x + delta.x, y: e.y + delta.y } : e)),
  };
}

/**
 * Löscht Knoten und Bauteile. Bauteile, die an einem gelöschten Knoten
 * hängen, werden mitgelöscht. Gibt die Anzahl gelöschter Objekte zurück.
 */
export function deleteItems(draft: Project, ids: Iterable<string>): { nodes: number; elements: number } {
  const set = new Set(ids);
  const nodesBefore = draft.nodes.length;
  const elementsBefore = draft.elements.length;
  draft.nodes = draft.nodes.filter((n) => !set.has(n.id));
  const remaining = new Set(draft.nodes.map((n) => n.id));
  draft.elements = draft.elements.filter(
    (e) => !set.has(e.id) && remaining.has(e.a) && (!isTwoTerminal(e) || remaining.has(e.b)),
  );
  // Zeitreihen gelöschter Bauteile mit entfernen
  const elementIds = new Set(draft.elements.map((e) => e.id));
  draft.series = draft.series.filter((s) => !s.owner || elementIds.has(s.owner));
  return { nodes: nodesBefore - draft.nodes.length, elements: elementsBefore - draft.elements.length };
}

/** Prüft einen neuen Namen für ein Objekt. Gibt eine Fehlermeldung oder null zurück. */
export function checkRename(project: Project, id: string, name: string): string | null {
  const err = checkName(name);
  if (err) return err;
  const taken =
    project.nodes.some((n) => n.id !== id && n.name === name) || project.elements.some((e) => e.id !== id && e.name === name);
  return taken ? t('„{name}“ ist schon vergeben', { name }) : null;
}

export function renameItem(draft: Project, id: string, name: string): void {
  const item = draft.nodes.find((n) => n.id === id) ?? draft.elements.find((e) => e.id === id);
  if (item) item.name = name;
}

/** Dreht Zweipole um 90° (waagerecht ⇄ senkrecht). Einpole bleiben unverändert. */
export function rotateItems(draft: Project, ids: Iterable<string>): number {
  const set = new Set(ids);
  let count = 0;
  for (const e of draft.elements) {
    if (set.has(e.id) && isTwoTerminal(e)) {
      e.rotation = e.rotation === 0 ? 90 : 0;
      count += 1;
    }
  }
  return count;
}

/**
 * Kennwert eines Bauteils direkt setzen (null = leer). Ein abweichender Wert
 * löst die Verknüpfung zum Formelrechner.
 */
export function setElementValue(draft: Project, id: string, value: number | null): void {
  const e = draft.elements.find((x) => x.id === id);
  if (!e) return;
  if (e.value !== value) e.formula = null;
  e.value = value;
}

/**
 * Ergebnis des Formelrechners übernehmen: Wert setzen, Eingaben merken.
 * Der Wert ist danach konstant (Zeitverlauf wird entfernt). Bei RAD mit
 * `radiation` werden die Parameter für die exakte nichtlineare Rechnung gesetzt.
 */
export function applyFormula(
  draft: Project,
  id: string,
  formula: FormulaRef,
  value: number,
  radiation?: RadiationParams,
): void {
  const e = draft.elements.find((x) => x.id === id);
  if (!e) return;
  dropOwnedSeries(draft, e);
  e.profile = null;
  e.value = value;
  e.formula = { kind: formula.kind, inputs: { ...formula.inputs }, ...(formula.options ? { options: { ...formula.options } } : {}) };
  if (e.type === 'RAD' && isTwoTerminal(e)) {
    e.rad = radiation ? { ...radiation } : { mode: 'linear' };
  }
}

export function setNodeT0(draft: Project, id: string, T0: number): void {
  const n = draft.nodes.find((x) => x.id === id);
  if (n) n.T0 = T0;
}

/** Strahlungsparameter eines RAD-Bauteils ändern (nur übergebene Felder). */
export function updateRadiation(draft: Project, id: string, patch: Partial<RadiationParams>): void {
  const e = draft.elements.find((x) => x.id === id);
  if (!e || e.type !== 'RAD' || !isTwoTerminal(e)) return;
  const next: RadiationParams = { ...(e.rad ?? { mode: 'linear' }), ...patch };
  for (const k of Object.keys(next) as (keyof RadiationParams)[]) {
    if (next[k] === undefined) delete next[k];
  }
  e.rad = next;
  // Von Hand geänderte Strahlungsparameter passen nicht mehr zur gemerkten Formel
  if (Object.keys(patch).some((k) => k !== 'mode')) e.formula = null;
}

/** Eigene Zeitreihe eines Bauteils entfernen (falls vorhanden). */
function dropOwnedSeries(draft: Project, e: CircuitElement): void {
  if (e.series) draft.series = draft.series.filter((s) => !(s.id === e.series && s.owner === e.id));
  e.series = null;
}

/** Zeitverlauf als Funktion setzen (null = konstanter Wert). Entfernt eine Zeitreihe. */
export function setProfile(draft: Project, id: string, profile: Profile | null): void {
  const e = draft.elements.find((x) => x.id === id);
  if (!e) return;
  dropOwnedSeries(draft, e);
  e.profile = profile;
  if (profile) e.formula = null;
}

/** Zeitreihe (Tabelle) für ein Bauteil setzen; ersetzt Funktion und frühere Zeitreihe. */
export function setElementSeries(draft: Project, id: string, data: { t: number[]; v: number[] }, unit: string): void {
  const e = draft.elements.find((x) => x.id === id);
  if (!e) return;
  e.profile = null;
  e.formula = null;
  const own = e.series ? draft.series.find((s) => s.id === e.series && s.owner === e.id) : undefined;
  if (own) {
    own.t = [...data.t];
    own.v = [...data.v];
    own.name = e.name;
    own.unit = unit;
  } else {
    const s: TimeSeries = { id: newId('s'), name: e.name, unit, t: [...data.t], v: [...data.v], owner: e.id };
    draft.series.push(s);
    e.series = s.id;
  }
}

/** Fließrichtung eines Fluidstroms umkehren (Eintritt ⇄ Austritt). */
export function reverseFlow(draft: Project, id: string): void {
  const e = draft.elements.find((x) => x.id === id);
  if (e && e.type === 'FLOW' && isTwoTerminal(e)) [e.a, e.b] = [e.b, e.a];
}

/** Position eines Objekts (Knoten oder Bauteil). */
export function itemPosition(project: Project, id: string): Point | null {
  const item = project.nodes.find((n) => n.id === id) ?? project.elements.find((e) => e.id === id);
  return item ? { x: item.x, y: item.y } : null;
}

/** ids aller Objekte, deren Mittelpunkt im Rechteck liegt. */
export function itemsInRect(project: Project, r: { x1: number; y1: number; x2: number; y2: number }): string[] {
  const minX = Math.min(r.x1, r.x2);
  const maxX = Math.max(r.x1, r.x2);
  const minY = Math.min(r.y1, r.y2);
  const maxY = Math.max(r.y1, r.y2);
  const inside = (p: Point) => p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY;
  return [...project.nodes.filter(inside), ...project.elements.filter(inside)].map((i) => i.id);
}

/** Fitting-Einstellungen eines Bauteils ändern (Häkchen, Grenzen). */
export function setFit(draft: Project, id: string, patch: Partial<FitSettings>): void {
  const e = draft.elements.find((x) => x.id === id);
  if (!e) return;
  const next = { enabled: false, ...e.fit, ...patch };
  e.fit = next.enabled || next.min !== undefined || next.max !== undefined ? next : null;
}
