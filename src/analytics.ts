/**
 * Nutzungsstatistik (Umami, cookielos, ohne personenbezogene Daten).
 *
 * Gezählt wird nur, WELCHE Funktion benutzt wird – nie Projektinhalte,
 * Namen, Werte oder Messdaten. Ist das Statistik-Skript nicht geladen
 * (lokal, blockiert, abgeschaltet), passiert nichts.
 */
type Data = Record<string, string | number | boolean>;

declare global {
  interface Window {
    umami?: { track: (event: string, data?: Data) => void };
  }
}

const OPT_OUT_KEY = 'umami.disabled';

export function track(event: string, data?: Data): void {
  try {
    window.umami?.track(event, data);
  } catch {
    // Statistik darf die App nie stören
  }
}

/** Grobe Größenklasse statt genauer Zahl. */
export function sizeClass(n: number): string {
  if (n <= 5) return '1-5';
  if (n <= 20) return '6-20';
  if (n <= 50) return '21-50';
  return '>50';
}

export function analyticsActive(): boolean {
  return typeof document !== 'undefined' && !!document.querySelector('script[data-website-id]');
}

export function isOptedOut(): boolean {
  try {
    return localStorage.getItem(OPT_OUT_KEY) === '1';
  } catch {
    return false;
  }
}

/** Statistik für diesen Browser ab-/anschalten (Umami liest denselben Schlüssel). */
export function setOptOut(off: boolean): void {
  try {
    if (off) localStorage.setItem(OPT_OUT_KEY, '1');
    else localStorage.removeItem(OPT_OUT_KEY);
  } catch {
    // ignorieren
  }
}
