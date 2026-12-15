import { ELEMENT_INFO, isTwoTerminal, type CircuitElement } from '../model/types';

const numberFormat = new Intl.NumberFormat('de-DE', { maximumSignificantDigits: 6 });

export function formatNumber(v: number): string {
  if (v !== 0 && (Math.abs(v) >= 1e7 || Math.abs(v) < 1e-4)) {
    return v.toExponential(3).replace('.', ',');
  }
  return numberFormat.format(v);
}

/** Kurzdarstellung des Kennwerts eines Bauteils, z. B. "0,05 K/W". */
export function formatValue(e: CircuitElement): string {
  if (e.series) return 'Zeitreihe';
  if (e.type === 'RAD' && isTwoTerminal(e) && e.rad?.mode === 'nonlinear') return 'nichtlinear';
  if (e.value === null) return '—';
  return `${formatNumber(e.value)} ${ELEMENT_INFO[e.type].unit}`;
}
