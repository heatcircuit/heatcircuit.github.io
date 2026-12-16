/**
 * Fitting-Einstellungen im Projekt: Messdaten, Zuordnung der Messspalten,
 * Auswertezeitraum. Welche Bauteilwerte angepasst werden, steht am Bauteil
 * selbst (CircuitElement.fit).
 */
import type { CircuitElement, FitSettings, Project } from './types';
import { tr } from '../i18n';

export interface MeasuredColumn {
  name: string;
  /** Messwerte je Zeitpunkt; null = fehlender Wert */
  v: (number | null)[];
}

export interface MeasuredData {
  /** Dateiname bzw. Herkunft */
  name: string;
  /** Zeitpunkte in s (aufsteigend, ab 0) */
  t: number[];
  columns: MeasuredColumn[];
}

/** Zuordnung einer Messspalte: Vergleich mit einem Knoten oder Eingang einer Quelle. */
export type ColumnMapping = { kind: 'node'; id: string } | { kind: 'input'; id: string };

export interface FittingConfig {
  data: MeasuredData | null;
  /** Spaltenname → Zuordnung */
  mapping: Record<string, ColumnMapping>;
  /** Auswertezeitraum in s (null = ab Beginn / bis Ende der Messung) */
  tFrom: number | null;
  tTo: number | null;
}

export function defaultFitting(): FittingConfig {
  return { data: null, mapping: {}, tFrom: null, tTo: null };
}

/** Typen, deren Wert angepasst werden kann. */
const FITTABLE = new Set(['COND', 'CONV', 'RAD', 'FLOW', 'CAP', 'TSRC', 'QSRC']);

/** Kann der Wert dieses Bauteils angepasst werden? Gibt sonst den Grund zurück. */
export function fitBlocker(e: CircuitElement): string | null {
  if (!FITTABLE.has(e.type)) return tr('nicht anpassbar');
  if (e.type === 'RAD' && 'rad' in e && e.rad?.mode === 'nonlinear') return tr('nichtlineare Strahlung (Parameter ε, A)');
  if (e.series) return tr('Zeitreihe statt festem Wert');
  if (e.profile) return tr('Funktion statt festem Wert');
  if (e.value === null || !Number.isFinite(e.value)) return tr('kein Wert eingegeben');
  return null;
}

/** Physikalisch immer positive Größen werden logarithmisch angepasst. */
export function isPositiveQuantity(e: CircuitElement): boolean {
  return e.type !== 'TSRC' && e.type !== 'QSRC';
}

/** Vorschlag für die Grenzen eines Parameters. */
export function defaultBounds(e: CircuitElement): { min: number; max: number } {
  const v = e.value ?? 0;
  if (isPositiveQuantity(e)) {
    const base = v > 0 ? v : 1;
    return { min: round(base / 10), max: round(base * 10) };
  }
  const span = Math.max(Math.abs(v), 10);
  return { min: round(v - span), max: round(v + span) };
}

function round(x: number): number {
  return Number(x.toPrecision(4));
}

/** Wirksame Grenzen (eingetragene oder Vorschlag). */
export function boundsOf(e: CircuitElement): { min: number; max: number } {
  const d = defaultBounds(e);
  return { min: e.fit?.min ?? d.min, max: e.fit?.max ?? d.max };
}

/** Prüft die Grenzen; gibt Fehlermeldung oder null zurück. */
export function checkBounds(e: CircuitElement, fit: FitSettings | null | undefined = e.fit): string | null {
  const d = defaultBounds(e);
  const min = fit?.min ?? d.min;
  const max = fit?.max ?? d.max;
  if (!(min < max)) return tr('Untergrenze muss kleiner als Obergrenze sein');
  if (isPositiveQuantity(e) && !(min > 0)) return tr('Untergrenze muss größer als 0 sein');
  const v = e.value ?? NaN;
  if (v < min || v > max) return tr('Startwert liegt außerhalb der Grenzen');
  return null;
}

/** Ausgewählte, anpassbare Parameter. */
export function fitParameters(project: Project): CircuitElement[] {
  return project.elements.filter((e) => e.fit?.enabled && fitBlocker(e) === null);
}

/** Liest Fitting-Einstellungen aus einer Datei; Unbekanntes wird verworfen. */
export function parseFitting(v: unknown): FittingConfig {
  const out = defaultFitting();
  if (!v || typeof v !== 'object') return out;
  const o = v as Record<string, unknown>;
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
  out.tFrom = num(o.tFrom);
  out.tTo = num(o.tTo);
  const d = o.data as Record<string, unknown> | null | undefined;
  if (d && Array.isArray(d.t) && Array.isArray(d.columns) && d.t.every((x) => typeof x === 'number')) {
    const t = d.t as number[];
    const columns = (d.columns as unknown[])
      .filter((c): c is { name: string; v: unknown[] } => {
        const cc = c as Record<string, unknown>;
        return !!cc && typeof cc.name === 'string' && Array.isArray(cc.v) && cc.v.length === t.length;
      })
      .map((c) => ({ name: c.name, v: c.v.map((x) => (typeof x === 'number' && Number.isFinite(x) ? x : null)) }));
    out.data = { name: typeof d.name === 'string' ? d.name : tr('Messdaten'), t, columns };
  }
  if (o.mapping && typeof o.mapping === 'object') {
    for (const [k, m] of Object.entries(o.mapping as Record<string, unknown>)) {
      const mm = m as Record<string, unknown>;
      if (mm && (mm.kind === 'node' || mm.kind === 'input') && typeof mm.id === 'string') {
        out.mapping[k] = { kind: mm.kind, id: mm.id };
      }
    }
  }
  return out;
}
