import { ELEMENT_INFO, isTwoTerminal, type CircuitElement } from '../model/types';

const numberFormat = new Intl.NumberFormat('de-DE', { maximumSignificantDigits: 6 });

export function formatNumber(v: number): string {
  if (v !== 0 && (Math.abs(v) >= 1e7 || Math.abs(v) < 1e-4)) {
    return v.toExponential(3).replace('.', ',');
  }
  return numberFormat.format(v);
}

/**
 * Zahl aus einer Eingabe lesen. Akzeptiert Komma oder Punkt als Dezimalzeichen
 * und Exponenten („1,5e-3“). Leere Eingabe → null, ungültig → NaN.
 */
export function parseNumber(text: string): number | null {
  const t = text.trim().replace(/\s/g, '');
  if (t === '') return null;
  // Tausenderpunkte wie "15.000" nur akzeptieren, wenn zusätzlich ein Komma vorkommt
  const normalized = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t;
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(normalized)) return NaN;
  return Number(normalized);
}

/** Zahl für ein Eingabefeld (ohne Tausendertrennung, Komma als Dezimalzeichen). */
export function formatForInput(v: number | null | undefined): string {
  if (v === null || v === undefined) return '';
  return String(Number(v.toPrecision(12))).replace('.', ',');
}

/** Kurzdarstellung des Kennwerts eines Bauteils, z. B. "0,05 K/W". */
export function formatValue(e: CircuitElement): string {
  if (e.series) return 'Zeitreihe';
  if (e.type === 'RAD' && isTwoTerminal(e) && e.rad?.mode === 'nonlinear') return 'nichtlinear';
  if (e.value === null) return '—';
  return `${formatNumber(e.value)} ${ELEMENT_INFO[e.type].unit}`;
}
