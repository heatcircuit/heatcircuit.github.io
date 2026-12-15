import { describe, expect, it } from 'vitest';
import { reverseFlow, setElementValue, updateRadiation } from '../src/model/edit';
import { createSampleProject } from '../src/model/sample';
import { isTwoTerminal } from '../src/model/types';
import { formatForInput, parseNumber } from '../src/ui/format';

describe('Zahleneingabe', () => {
  it('liest Komma und Punkt als Dezimalzeichen', () => {
    expect(parseNumber('0,05')).toBe(0.05);
    expect(parseNumber('0.05')).toBe(0.05);
    expect(parseNumber(' 15000 ')).toBe(15000);
    expect(parseNumber('-3,5')).toBe(-3.5);
  });

  it('liest Exponenten', () => {
    expect(parseNumber('1,5e-3')).toBe(0.0015);
    expect(parseNumber('2E4')).toBe(20000);
  });

  it('Tausenderpunkt zusammen mit Dezimalkomma', () => {
    expect(parseNumber('15.000,5')).toBe(15000.5);
  });

  it('leer → null, Unsinn → NaN', () => {
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('   ')).toBeNull();
    expect(parseNumber('abc')).toBeNaN();
    expect(parseNumber('1,2,3')).toBeNaN();
    expect(parseNumber('12 K')).toBeNaN();
  });

  it('Formatierung für Eingabefelder', () => {
    expect(formatForInput(0.05)).toBe('0,05');
    expect(formatForInput(null)).toBe('');
    expect(formatForInput(0.1 + 0.2)).toBe('0,3');
  });
});

describe('Werte bearbeiten', () => {
  it('setzt und leert Kennwerte', () => {
    const p = createSampleProject();
    setElementValue(p, 'e_c1', 12000);
    expect(p.elements.find((e) => e.id === 'e_c1')!.value).toBe(12000);
    setElementValue(p, 'e_c1', null);
    expect(p.elements.find((e) => e.id === 'e_c1')!.value).toBeNull();
  });

  it('Strahlungsparameter ändern und wieder entfernen', () => {
    const p = createSampleProject();
    updateRadiation(p, 'e_r4', { mode: 'nonlinear', epsilon1: 0.9, area1: 2 });
    const r = p.elements.find((e) => e.id === 'e_r4')!;
    expect(isTwoTerminal(r) && r.rad).toEqual({ mode: 'nonlinear', epsilon1: 0.9, area1: 2 });
    updateRadiation(p, 'e_r4', { area1: undefined });
    expect(isTwoTerminal(r) && r.rad).toEqual({ mode: 'nonlinear', epsilon1: 0.9 });
  });

  it('kehrt Fluidstrom um', () => {
    const p = createSampleProject();
    reverseFlow(p, 'e_f1');
    const f = p.elements.find((e) => e.id === 'e_f1')!;
    expect(isTwoTerminal(f) && [f.a, f.b]).toEqual(['n_out', 'n_in']);
  });
});
