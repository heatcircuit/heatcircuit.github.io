/**
 * Kopieren und Einfügen von Teilen eines Schaltbilds.
 *
 * Ein Ausschnitt enthält Knoten, Bauteile und die bauteileigenen Zeitreihen.
 * Wird ein Bauteil ohne seine Knoten kopiert, kommen die Knoten mit – ein
 * Bauteil ohne Anschlüsse ergibt keinen Sinn.
 */
import { newId } from './factory';
import { isTwoTerminal, type CircuitElement, type Project, type ThermalNode, type TimeSeries } from './types';

export interface Fragment {
  format: 'heatcircuit-fragment';
  nodes: ThermalNode[];
  elements: CircuitElement[];
  series: TimeSeries[];
}

/** Abstand, um den eingefügte Objekte gegenüber dem Original versetzt werden. */
export const PASTE_OFFSET = 40;

/** Erstellt einen Ausschnitt aus den gewählten Objekten (null = nichts gewählt). */
export function copyFragment(project: Project, ids: Iterable<string>): Fragment | null {
  const set = new Set(ids);
  const elements = project.elements.filter((e) => set.has(e.id));
  const nodeIds = new Set(project.nodes.filter((n) => set.has(n.id)).map((n) => n.id));
  for (const e of elements) {
    nodeIds.add(e.a);
    if (isTwoTerminal(e)) nodeIds.add(e.b);
  }
  const nodes = project.nodes.filter((n) => nodeIds.has(n.id));
  if (nodes.length === 0 && elements.length === 0) return null;
  const elementIds = new Set(elements.map((e) => e.id));
  const series = project.series.filter((s) => s.owner && elementIds.has(s.owner));
  return structuredClone({ format: 'heatcircuit-fragment', nodes, elements, series });
}

/** Freier Name: hängt _2, _3 … an bzw. zählt eine vorhandene Endziffer hoch. */
export function uniqueName(name: string, taken: Set<string>): string {
  if (!taken.has(name)) return name;
  const m = /^(.*?)(\d+)$/.exec(name);
  const stem = m ? m[1] : `${name}_`;
  let i = m ? Number(m[2]) + 1 : 2;
  while (taken.has(`${stem}${i}`)) i++;
  return `${stem}${i}`;
}

/**
 * Fügt einen Ausschnitt ein (neue ids, freie Namen, um `offset` versetzt).
 * Gibt die ids der eingefügten Objekte zurück.
 */
export function pasteFragment(draft: Project, fragment: Fragment, offset: { x: number; y: number }): string[] {
  const frag = structuredClone(fragment);
  const taken = new Set([...draft.nodes.map((n) => n.name), ...draft.elements.map((e) => e.name)]);
  const idMap = new Map<string, string>();
  const created: string[] = [];

  for (const n of frag.nodes) {
    const id = newId('n');
    idMap.set(n.id, id);
    const name = uniqueName(n.name, taken);
    taken.add(name);
    draft.nodes.push({ ...n, id, name, x: n.x + offset.x, y: n.y + offset.y });
    created.push(id);
  }
  const seriesMap = new Map<string, string>();
  for (const e of frag.elements) {
    const id = newId('e');
    idMap.set(e.id, id);
  }
  for (const s of frag.series) {
    const id = newId('s');
    seriesMap.set(s.id, id);
    draft.series.push({ ...s, id, owner: s.owner ? idMap.get(s.owner) : undefined });
  }
  for (const e of frag.elements) {
    const id = idMap.get(e.id)!;
    const name = uniqueName(e.name, taken);
    taken.add(name);
    const copy = { ...e, id, name, x: e.x + offset.x, y: e.y + offset.y, a: idMap.get(e.a) ?? e.a } as CircuitElement;
    if (isTwoTerminal(copy) && isTwoTerminal(e)) copy.b = idMap.get(e.b) ?? e.b;
    // Zeitreihe: eigene wird mitkopiert, eine gemeinsame (z. B. Messdaten) bleibt verknüpft
    if (e.series) copy.series = seriesMap.get(e.series) ?? (draft.series.some((s) => s.id === e.series) ? e.series : null);
    draft.elements.push(copy);
    created.push(id);
  }
  return created;
}

/** Prüft, ob ein Text ein Ausschnitt ist (z. B. aus der Zwischenablage). */
export function parseFragment(text: string): Fragment | null {
  try {
    const v = JSON.parse(text) as Partial<Fragment>;
    if (v.format !== 'heatcircuit-fragment' || !Array.isArray(v.nodes) || !Array.isArray(v.elements)) return null;
    return { format: v.format, nodes: v.nodes, elements: v.elements, series: Array.isArray(v.series) ? v.series : [] };
  } catch {
    return null;
  }
}
