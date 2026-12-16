/**
 * Zeitabhängige Werte: Funktionen (Sprung, Rampe, Sinus) und Zeitreihen
 * (Tabelle, linear interpoliert, außerhalb konstant fortgesetzt).
 */
import { t, tk, tr } from '../i18n';
import type { CircuitElement, Profile, TimeSeries } from './types';

export function profileAt(p: Profile, t: number): number {
  switch (p.kind) {
    case 'step':
      return t < p.t ? p.before : p.after;
    case 'ramp': {
      if (t <= p.t0) return p.from;
      if (t >= p.t1) return p.to;
      return p.from + ((p.to - p.from) * (t - p.t0)) / (p.t1 - p.t0);
    }
    case 'sine':
      return p.mean + p.amplitude * Math.sin((2 * Math.PI * (t - p.phase)) / p.period);
  }
}

/** Lineare Interpolation; vor dem ersten / nach dem letzten Punkt konstant. */
export function seriesAt(s: Pick<TimeSeries, 't' | 'v'>, t: number): number {
  const { t: ts, v } = s;
  const n = ts.length;
  if (n === 0) return NaN;
  if (t <= ts[0]) return v[0];
  if (t >= ts[n - 1]) return v[n - 1];
  // binäre Suche nach dem Intervall
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (ts[mid] <= t) lo = mid;
    else hi = mid;
  }
  const f = (t - ts[lo]) / (ts[hi] - ts[lo]);
  return v[lo] + f * (v[hi] - v[lo]);
}

/** Ist der Wert des Bauteils zeitabhängig? */
export function isTimeDependent(e: CircuitElement): boolean {
  return !!e.series || !!e.profile;
}

/**
 * Liefert eine Funktion t → Wert für ein Bauteil (Zeitreihe > Funktion > Konstante).
 * Gibt null zurück, wenn kein Wert vorhanden ist.
 */
export function valueFunction(e: CircuitElement, series: TimeSeries[]): ((t: number) => number) | null {
  if (e.series) {
    const s = series.find((x) => x.id === e.series);
    return s && s.t.length > 0 ? (t) => seriesAt(s, t) : null;
  }
  if (e.profile) {
    const p = e.profile;
    return (t) => profileAt(p, t);
  }
  if (e.value === null || !Number.isFinite(e.value)) return null;
  const v = e.value;
  return () => v;
}

/** Prüft eine Funktion; gibt Fehlermeldung oder null zurück. */
export function checkProfile(p: Profile): string | null {
  const finite = Object.values(p).every((v) => typeof v === 'string' || Number.isFinite(v));
  if (!finite) return t('Verlauf enthält ungültige Zahlen');
  if (p.kind === 'ramp' && !(p.t1 > p.t0)) return t('Rampe: Endzeit muss nach der Startzeit liegen');
  if (p.kind === 'sine' && !(p.period > 0)) return t('Sinus: Periodendauer muss größer als 0 sein');
  return null;
}

/** Prüft eine Zeitreihe; gibt Fehlermeldung oder null zurück. */
export function checkSeries(s: Pick<TimeSeries, 't' | 'v'>): string | null {
  if (s.t.length === 0) return t('Zeitreihe ist leer');
  if (s.t.length !== s.v.length) return t('Zeitreihe: ungleich viele Zeiten und Werte');
  for (let i = 1; i < s.t.length; i++) {
    if (!(s.t[i] > s.t[i - 1])) return t('Zeitreihe: Zeiten müssen aufsteigend sein (Zeile {n})', { n: i + 1 });
  }
  return null;
}

export const PROFILE_LABELS: Record<Profile['kind'], string> = {
  step: tk('Sprung'),
  ramp: tk('Rampe'),
  sine: tk('Sinus'),
};

/**
 * Zwei Spalten (Zeit in s; Wert) aus eingefügtem Text lesen. Trennzeichen
 * Semikolon, Tab, Komma oder Leerzeichen; Dezimalkomma erlaubt; Kopfzeilen
 * und leere Zeilen werden übersprungen.
 */
export function parseTwoColumns(text: string): { t: number[]; v: number[]; skipped: number } | { error: string } {
  const t: number[] = [];
  const v: number[] = [];
  let skipped = 0;
  const lines = text.split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (line === '') continue;
    let parts: string[];
    if (line.includes(';')) parts = line.split(';');
    else if (line.includes('\t')) parts = line.split('\t');
    else if (/\s/.test(line)) parts = line.split(/\s+/);
    // Nur Kommas: englisches CSV ("0,20.5") oder zwei ganze Zahlen ("60,25")
    else if (line.includes('.') || (line.match(/,/g) ?? []).length === 1) parts = line.split(',');
    else parts = [line];
    if (parts.length < 2) {
      skipped++;
      continue;
    }
    const a = Number(parts[0].trim().replace(',', '.'));
    const b = Number(parts[1].trim().replace(',', '.'));
    if (!Number.isFinite(a) || !Number.isFinite(b)) {
      skipped++;
      continue;
    }
    t.push(a);
    v.push(b);
  }
  if (t.length === 0) return { error: tr('Keine Zahlenpaare gefunden (erwartet: Zeit in s; Wert)') };
  const err = checkSeries({ t, v });
  if (err) return { error: err };
  return { t, v, skipped };
}
