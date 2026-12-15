import { describe, expect, it } from 'vitest';
import { suggestElementName, suggestNodeName } from '../src/model/factory';
import { createSampleProject } from '../src/model/sample';
import { checkName, validateProject } from '../src/model/validate';

describe('Prüfung', () => {
  it('Beispielprojekt ist fehlerfrei', () => {
    expect(validateProject(createSampleProject())).toEqual([]);
  });

  it('erkennt doppelte Namen über Knoten und Bauteile hinweg', () => {
    const p = createSampleProject();
    p.elements[0].name = 'Absorber';
    const issues = validateProject(p);
    expect(issues.some((i) => i.severity === 'error' && /doppelt/.test(i.message))).toBe(true);
  });

  it('erkennt fehlende Werte als Warnung', () => {
    const p = createSampleProject();
    p.elements.find((e) => e.name === 'C_abs')!.value = null;
    const issues = validateProject(p);
    expect(issues).toEqual([expect.objectContaining({ severity: 'warning', message: 'C_abs: Wert C fehlt' })]);
  });

  it('erkennt nicht-positive Widerstände', () => {
    const p = createSampleProject();
    p.elements.find((e) => e.name === 'R_abs_fluid')!.value = 0;
    expect(validateProject(p)[0]).toMatchObject({ severity: 'error' });
  });

  it('erlaubt negative Wärmeströme (Kühlung)', () => {
    const p = createSampleProject();
    p.elements.find((e) => e.name === 'Q_sonne')!.value = -50;
    expect(validateProject(p)).toEqual([]);
  });

  it('verbietet zwei Temperaturquellen am selben Knoten', () => {
    const p = createSampleProject();
    p.elements.push({ id: 'x', type: 'TSRC', name: 'T2', a: 'n_amb', x: 0, y: 0, value: 25 });
    expect(validateProject(p).some((i) => /2 Temperaturquellen/.test(i.message))).toBe(true);
  });

  it('meldet unverbundene Knoten', () => {
    const p = createSampleProject();
    p.nodes.push({ id: 'lonely', name: 'Einsam', x: 0, y: 0, T0: 20 });
    expect(validateProject(p)).toEqual([expect.objectContaining({ severity: 'warning', ref: 'lonely' })]);
  });

  it('prüft Namen', () => {
    expect(checkName('Absorber_1')).toBeNull();
    expect(checkName('Wärme')).toBeNull();
    expect(checkName('')).not.toBeNull();
    expect(checkName('mit Leerzeichen')).not.toBeNull();
  });

  it('schlägt freie Namen vor', () => {
    const p = createSampleProject();
    expect(suggestNodeName(p)).toBe('N1');
    p.nodes[0].name = 'N1';
    expect(suggestNodeName(p)).toBe('N2');
    expect(suggestElementName(p, 'CONV')).toBe('R1');
    expect(suggestElementName(p, 'FLOW')).toBe('F1');
  });
});
