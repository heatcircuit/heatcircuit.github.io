/**
 * Export einer dynamischen Rechnung als CSV (Semikolon, Dezimalkomma –
 * so öffnet Excel mit deutschen Einstellungen die Datei direkt richtig).
 */
import { ELEMENT_INFO, type Project } from '../model/types';
import type { TransientResult } from './transient';

const num = (v: number) => (Number.isFinite(v) ? String(Number(v.toPrecision(10))).replace('.', ',') : '');

export function transientToCsv(project: Project, result: TransientResult): string {
  const cols: { head: string; values: ArrayLike<number> }[] = [{ head: 't in s', values: result.times }];
  for (const n of project.nodes) {
    const v = result.temperatures.get(n.id);
    if (v) cols.push({ head: `${n.name} in °C`, values: v });
  }
  for (const e of project.elements) {
    const v = result.flows.get(e.id);
    if (v) cols.push({ head: `${e.name} (${ELEMENT_INFO[e.type].short}) in W`, values: v });
  }
  const lines = [cols.map((c) => c.head).join(';')];
  for (let i = 0; i < result.times.length; i++) lines.push(cols.map((c) => num(c.values[i])).join(';'));
  return lines.join('\r\n') + '\r\n';
}

/** Lesbare Dauer, z. B. 3600 → "1 h", 90 → "1,5 min". */
export function formatDuration(s: number): string {
  if (!Number.isFinite(s)) return '–';
  const f = (v: number) => Number(v.toFixed(2)).toLocaleString('de-DE');
  if (s >= 86400) return `${f(s / 86400)} d`;
  if (s >= 3600) return `${f(s / 3600)} h`;
  if (s >= 60) return `${f(s / 60)} min`;
  return `${f(s)} s`;
}
