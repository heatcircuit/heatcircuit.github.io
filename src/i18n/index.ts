/**
 * Sprache der Oberfläche (Deutsch / Englisch).
 *
 * Der deutsche Text ist zugleich der Schlüssel: t('Neues Projekt') liefert auf
 * Englisch den Eintrag aus en.ts, sonst den deutschen Text. Platzhalter in
 * geschweiften Klammern werden ersetzt: t('{n} Knoten', { n: 3 }).
 * Ein Test (tests/i18n.test.ts) prüft, dass jeder Text eine Übersetzung hat.
 *
 * Beim Umschalten wird die Oberfläche neu aufgebaut (siehe main.tsx); das
 * Projekt bleibt dabei erhalten.
 */
import { useSyncExternalStore } from 'react';
import { EN } from './en';

export type Lang = 'de' | 'en';

const KEY = 'heatcircuit.lang';

function detect(): Lang {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored === 'de' || stored === 'en') return stored;
  } catch {
    // kein localStorage (Worker, privater Modus)
  }
  // ohne Browserfenster (Tests, Worker vor der ersten Nachricht): Deutsch
  if (typeof window === 'undefined') return 'de';
  const nav = navigator.language ?? 'de';
  return nav.toLowerCase().startsWith('de') ? 'de' : 'en';
}

let current: Lang = detect();
const listeners = new Set<() => void>();

export function lang(): Lang {
  return current;
}

/** Sprache setzen; mit remember=false nur für diesen Ablauf (z. B. im Worker). */
export function setLanguage(l: Lang, remember = true): void {
  if (l === current) return;
  current = l;
  if (remember) {
    try {
      localStorage.setItem(KEY, l);
    } catch {
      // ignorieren
    }
  }
  if (typeof document !== 'undefined') document.documentElement.lang = l;
  listeners.forEach((f) => f());
}

export function useLang(): Lang {
  return useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    lang,
    lang,
  );
}

type Vars = Record<string, string | number>;

function fill(s: string, vars?: Vars): string {
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** Text in der aktuellen Sprache. */
export function t(de: string, vars?: Vars): string {
  return fill(current === 'en' ? (EN[de] ?? de) : de, vars);
}

/** Wie t(), aber für Texte aus Datentabellen (Bauteilnamen, Formeln, Stoffe …). */
export const tr = t;

/** Locale für Intl / toLocaleString. */
export function locale(): string {
  return current === 'en' ? 'en-US' : 'de-DE';
}

/** Dezimaltrennzeichen der aktuellen Sprache. */
export function decimalSep(): ',' | '.' {
  return current === 'en' ? '.' : ',';
}

/** Ganzzahl mit Tausendertrennung, z. B. 1.234 bzw. 1,234 */
export function fmtInt(n: number): string {
  return n.toLocaleString(locale());
}

/** Zahl mit fester Nachkommazahl, z. B. 0,12 bzw. 0.12 */
export function fmtFixed(n: number, digits: number): string {
  return n.toFixed(digits).replace('.', decimalSep());
}

/**
 * Markiert einen Text in Datentabellen als zu übersetzen, ohne ihn schon zu
 * übersetzen (das geschieht beim Anzeigen mit tr()). So findet der Test ihn.
 */
export function tk<T extends string>(de: T): T {
  return de;
}

/**
 * Wählt zwischen zwei Fassungen, z. B. für Namen in Beispielprojekten
 * (keine Oberflächentexte – die laufen über t()).
 */
export function byLang<T>(de: T, en: T): T {
  return current === 'en' ? en : de;
}
