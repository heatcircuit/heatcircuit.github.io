/**
 * Import von Messdaten: Textdatei/CSV mit Zeitspalte und beliebig vielen
 * Messspalten. Trennzeichen und Dezimalzeichen werden erkannt, eine
 * Kopfzeile liefert die Spaltennamen. Die Zeit darf eine Zahl (in der
 * gewählten Einheit) oder ein Datum/Uhrzeit sein.
 */
import type { MeasuredData } from './fitting';
import { tr } from '../i18n';

export type TimeUnitId = 's' | 'min' | 'h' | 'd';
export const TIME_FACTORS: Record<TimeUnitId, number> = { s: 1, min: 60, h: 3600, d: 86400 };

type Delim = ';' | '\t' | ',' | ' ';

function detectDelimiter(lines: string[]): Delim {
  const sample = lines.slice(0, 20);
  const score = (d: string) => {
    const counts = sample.map((l) => l.split(d).length - 1);
    const min = Math.min(...counts);
    return min > 0 ? min : 0;
  };
  if (score(';') > 0) return ';';
  if (score('\t') > 0) return '\t';
  if (score(',') > 0 && sample.some((l) => l.includes('.') || l.split(',').length > 2)) return ',';
  return ' ';
}

function split(line: string, d: Delim): string[] {
  const parts = d === ' ' ? line.trim().split(/\s+/) : line.split(d);
  return parts.map((p) => p.trim().replace(/^"(.*)"$/, '$1').trim());
}

function parseNumber(s: string, decimalComma: boolean): number | null {
  if (s === '' || /^(nan|na|n\/a|-|null)$/i.test(s)) return null;
  let x = s.replace(/\s/g, '');
  if (decimalComma) x = x.replace(/\./g, '').replace(',', '.');
  const v = Number(x);
  return Number.isFinite(v) ? v : null;
}

/** Datum/Uhrzeit in ms (ISO „2024-07-01 12:00[:00]“ oder deutsch „01.07.2024 12:00[:00]“). */
export function parseDateTime(s: string): number | null {
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}(?:[.,]\d+)?))?/.exec(s);
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], 0) + (m[6] ? Number(m[6].replace(',', '.')) * 1000 : 0);
  m = /^(\d{1,2})\.(\d{1,2})\.(\d{2,4})[ T](\d{1,2}):(\d{2})(?::(\d{2}(?:[.,]\d+)?))?/.exec(s);
  if (m) {
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    return Date.UTC(y, +m[2] - 1, +m[1], +m[4], +m[5], 0) + (m[6] ? Number(m[6].replace(',', '.')) * 1000 : 0);
  }
  m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  if (m) return ((+m[1] * 60 + +m[2]) * 60 + (m[3] ? +m[3] : 0)) * 1000;
  return null;
}

export interface ParseResult {
  data: MeasuredData;
  /** übersprungene Zeilen (unlesbare Zeit) */
  skipped: number;
  /** Zeitspalte war Datum/Uhrzeit */
  dateTime: boolean;
}

export function parseMeasurements(text: string, unit: TimeUnitId, name = 'Messdaten'): ParseResult | { error: string } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '' && !l.trim().startsWith('#'));
  if (lines.length < 2) return { error: tr('Zu wenige Zeilen – erwartet werden eine Zeitspalte und mindestens eine Messspalte.') };
  const delim = detectDelimiter(lines);
  // Dezimalkomma, wenn das Trennzeichen kein Komma ist und Kommas in Zahlen vorkommen
  const decimalComma = delim !== ',' && lines.slice(0, 50).some((l) => /\d,\d/.test(l));

  const rows = lines.map((l) => split(l, delim));
  const isTime = (s: string) => parseDateTime(s) !== null || parseNumber(s, decimalComma) !== null;
  // Kopfzeilen: führende Zeilen, deren erste Spalte keine Zeit ist
  let start = 0;
  while (start < rows.length && !isTime(rows[start][0])) start++;
  if (start >= rows.length) return { error: tr('Keine Datenzeilen gefunden – die erste Spalte muss die Zeit enthalten.') };
  const width = Math.max(...rows.slice(start, start + 20).map((r) => r.length));
  if (width < 2) return { error: tr('Nur eine Spalte gefunden – Trennzeichen (; Tab , Leerzeichen) prüfen.') };
  const header = start > 0 ? rows[start - 1] : [];
  const names: string[] = [];
  for (let j = 1; j < width; j++) {
    let n = header[j]?.trim() || `Spalte ${j + 1}`;
    while (names.includes(n)) n += '_';
    names.push(n);
  }

  const dateTime = parseNumber(rows[start][0], decimalComma) === null;
  const t: number[] = [];
  const cols: (number | null)[][] = names.map(() => []);
  let skipped = 0;
  let t0: number | null = null;
  for (let i = start; i < rows.length; i++) {
    const r = rows[i];
    let time: number | null;
    if (dateTime) {
      const ms = parseDateTime(r[0]);
      time = ms === null ? null : ms / 1000;
    } else {
      const v = parseNumber(r[0], decimalComma);
      time = v === null ? null : v * TIME_FACTORS[unit];
    }
    if (time === null) {
      skipped++;
      continue;
    }
    if (t0 === null) t0 = time;
    const rel = time - t0;
    if (t.length > 0 && !(rel > t[t.length - 1])) {
      return { error: tr('Zeit muss aufsteigend sein (Zeile {n})', { n: i + 1 }) };
    }
    t.push(rel);
    for (let j = 0; j < names.length; j++) cols[j].push(parseNumber(r[j + 1] ?? '', decimalComma));
  }
  if (t.length < 2) return { error: tr('Zu wenige Messzeitpunkte (mindestens 2).') };
  const columns = names
    .map((n, j) => ({ name: n, v: cols[j] }))
    .filter((c) => c.v.some((x) => x !== null));
  if (columns.length === 0) return { error: tr('Keine Messwerte gefunden.') };
  return { data: { name, t, columns }, skipped, dateTime };
}
