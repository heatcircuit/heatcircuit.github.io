/**
 * Ausrichten und Verteilen mehrerer Objekte (Knoten und Bauteile).
 * Grundlage ist der Mittelpunkt (x, y) jedes Objekts.
 */
import { tk } from '../i18n';
import type { Project } from './types';

export type AlignMode = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom';
export type DistributeMode = 'horizontal' | 'vertical';

interface Positioned {
  x: number;
  y: number;
}

function items(draft: Project, ids: Iterable<string>): Positioned[] {
  const set = new Set(ids);
  return [...draft.nodes.filter((n) => set.has(n.id)), ...draft.elements.filter((e) => set.has(e.id))];
}

/** Richtet die Objekte aus; gibt die Anzahl der Objekte zurück (0 = nichts zu tun). */
export function alignItems(draft: Project, ids: Iterable<string>, mode: AlignMode): number {
  const list = items(draft, ids);
  if (list.length < 2) return 0;
  const horizontal = mode === 'left' || mode === 'hcenter' || mode === 'right';
  const values = list.map((p) => (horizontal ? p.x : p.y));
  const min = Math.min(...values);
  const max = Math.max(...values);
  const target = mode === 'left' || mode === 'top' ? min : mode === 'right' || mode === 'bottom' ? max : Math.round((min + max) / 2);
  for (const p of list) {
    if (horizontal) p.x = target;
    else p.y = target;
  }
  return list.length;
}

/**
 * Verteilt die Objekte mit gleichen Abständen zwischen dem ersten und dem
 * letzten (nach Lage sortiert). Braucht mindestens 3 Objekte.
 */
export function distributeItems(draft: Project, ids: Iterable<string>, mode: DistributeMode): number {
  const list = items(draft, ids);
  if (list.length < 3) return 0;
  const key = mode === 'horizontal' ? 'x' : 'y';
  const sorted = [...list].sort((a, b) => a[key] - b[key]);
  const first = sorted[0][key];
  const last = sorted[sorted.length - 1][key];
  const step = (last - first) / (sorted.length - 1);
  sorted.forEach((p, i) => {
    p[key] = Math.round(first + i * step);
  });
  return list.length;
}

export const ALIGN_LABELS: Record<AlignMode, string> = {
  left: tk('Links ausrichten'),
  hcenter: tk('Horizontal mittig ausrichten'),
  right: tk('Rechts ausrichten'),
  top: tk('Oben ausrichten'),
  vcenter: tk('Vertikal mittig ausrichten'),
  bottom: tk('Unten ausrichten'),
};
