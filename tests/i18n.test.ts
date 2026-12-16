/**
 * Prüft, dass jeder übersetzbare Text (t('…'), tr('…'), tk('…') im Quelltext)
 * eine englische Übersetzung mit denselben Platzhaltern hat.
 */
import { describe, expect, it } from 'vitest';
import { EN } from '../src/i18n/en';
import { setLanguage, t } from '../src/i18n';

/** Alle Quelltexte außer den Übersetzungsdateien selbst */
const SOURCES = import.meta.glob<string>(['../src/**/*.{ts,tsx}', '!../src/i18n/**'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

const CALL = /(?<![\w.$])(?:t|tr|tk)\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g;

function unescape(s: string): string {
  return s.replace(/\\(.)/g, (_, c: string) => (c === 'n' ? '\n' : c === 't' ? '\t' : c));
}

function collectKeys() {
  const keys = new Map<string, string>();
  const templates: string[] = [];
  for (const [file, text] of Object.entries(SOURCES)) {
    for (const m of text.matchAll(CALL)) {
      if (m[1] === '`' && m[2].includes('${')) {
        templates.push(`${file}: ${m[0].slice(0, 60)}`);
        continue;
      }
      keys.set(unescape(m[2]), file);
    }
  }
  return { keys, templates };
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('Übersetzungen', () => {
  const { keys, templates } = collectKeys();

  it('findet Texte im Quelltext', () => {
    expect(keys.size).toBeGreaterThan(100);
  });

  it('keine zusammengesetzten Texte als Schlüssel', () => {
    expect(templates).toEqual([]);
  });

  it('jeder Text hat eine englische Übersetzung', () => {
    const missing = [...keys].filter(([k]) => !(k in EN)).map(([k, f]) => `${f}: ${k}`);
    expect(missing).toEqual([]);
  });

  it('Platzhalter stimmen überein', () => {
    const wrong = Object.entries(EN)
      .filter(([de, en]) => placeholders(de).join() !== placeholders(en).join())
      .map(([de]) => de);
    expect(wrong).toEqual([]);
  });

  it('keine überflüssigen Einträge', () => {
    const unused = Object.keys(EN).filter((k) => !keys.has(k));
    expect(unused).toEqual([]);
  });

  it('übersetzt und setzt Platzhalter ein', () => {
    setLanguage('en', false);
    expect(t('{n} Knoten', { n: 3 })).toBe('3 nodes');
    expect(t('Gibt es nicht')).toBe('Gibt es nicht');
    setLanguage('de', false);
    expect(t('{n} Knoten', { n: 3 })).toBe('3 Knoten');
  });
});
