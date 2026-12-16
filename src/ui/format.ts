import { ELEMENT_INFO, isTwoTerminal, type CircuitElement } from '../model/types';
import { decimalSep, lang, locale, t } from '../i18n';

const formats = new Map<string, Intl.NumberFormat>();
function numberFormat(): Intl.NumberFormat {
  const loc = locale();
  let f = formats.get(loc);
  if (!f) formats.set(loc, (f = new Intl.NumberFormat(loc, { maximumSignificantDigits: 6 })));
  return f;
}

export function formatNumber(v: number): string {
  if (v !== 0 && (Math.abs(v) >= 1e7 || Math.abs(v) < 1e-4)) {
    return v.toExponential(3).replace('.', decimalSep());
  }
  return numberFormat().format(v);
}

/**
 * Zahl aus einer Eingabe lesen. Akzeptiert Komma oder Punkt als Dezimalzeichen
 * und Exponenten („1,5e-3“). Leere Eingabe → null, ungültig → NaN.
 * Englisch: Kommas in Tausendergruppen („15,000“) gelten als Tausendertrennung.
 */
export function parseNumber(text: string): number | null {
  const t = text.trim().replace(/\s/g, '');
  if (t === '') return null;
  if (lang() === 'en' && /^[+-]?\d{1,3}(,\d{3})+(\.\d*)?$/.test(t)) return Number(t.replace(/,/g, ''));
  // Tausenderpunkte wie "15.000" nur akzeptieren, wenn zusätzlich ein Komma vorkommt
  const normalized = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t;
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(normalized)) return NaN;
  return Number(normalized);
}

/** Zahl für ein Eingabefeld (ohne Tausendertrennung, Dezimalzeichen der Sprache). */
export function formatForInput(v: number | null | undefined): string {
  if (v === null || v === undefined) return '';
  return String(Number(v.toPrecision(12))).replace('.', decimalSep());
}

/** Kurzdarstellung des Kennwerts eines Bauteils, z. B. "0,05 K/W". */
export function formatValue(e: CircuitElement): string {
  if (e.series) return t('Zeitreihe');
  if (e.type === 'RAD' && isTwoTerminal(e) && e.rad?.mode === 'nonlinear') return t('nichtlinear');
  if (e.value === null) return '—';
  return `${formatNumber(e.value)} ${ELEMENT_INFO[e.type].unit}`;
}
