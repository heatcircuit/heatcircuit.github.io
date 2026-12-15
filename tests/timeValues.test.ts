import { describe, expect, it } from 'vitest';
import { deleteItems, setElementSeries, setProfile } from '../src/model/edit';
import { parseProject, serializeProject } from '../src/model/fileFormat';
import { createSampleProject } from '../src/model/sample';
import { validateProject } from '../src/model/validate';

describe('Zeitabhängige Werte im Projekt', () => {
  it('Funktion und Zeitreihe überstehen Speichern und Laden', () => {
    const p = createSampleProject();
    setProfile(p, 'e_q1', { kind: 'sine', mean: 700, amplitude: 300, period: 86400, phase: 0 });
    setElementSeries(p, 'e_tamb', { t: [0, 3600], v: [10, 20] }, '°C');
    p.simulation = { ...p.simulation, mode: 'transient', initial: 'steady', method: 'crank_nicolson' };
    const r = parseProject(serializeProject(p));
    if (!r.ok) throw new Error(r.error);
    const q = r.project.elements.find((e) => e.id === 'e_q1')!;
    expect(q.profile).toEqual({ kind: 'sine', mean: 700, amplitude: 300, period: 86400, phase: 0 });
    const t = r.project.elements.find((e) => e.id === 'e_tamb')!;
    const s = r.project.series.find((x) => x.id === t.series)!;
    expect(s).toMatchObject({ t: [0, 3600], v: [10, 20], unit: '°C', owner: 'e_tamb' });
    expect(r.project.simulation).toMatchObject({ mode: 'transient', initial: 'steady', method: 'crank_nicolson' });
  });

  it('lehnt unbekannte Funktionsart ab', () => {
    const p = createSampleProject();
    const raw = JSON.parse(serializeProject(p));
    raw.elements.find((e: { id: string }) => e.id === 'e_q1').profile = { kind: 'saw' };
    const r = parseProject(JSON.stringify(raw));
    expect(r.ok).toBe(false);
  });

  it('Zeitreihe wird ersetzt, beim Wechsel auf Funktion und beim Löschen entfernt', () => {
    const p = createSampleProject();
    setElementSeries(p, 'e_tamb', { t: [0, 1], v: [1, 2] }, '°C');
    setElementSeries(p, 'e_tamb', { t: [0, 2], v: [3, 4] }, '°C');
    expect(p.series).toHaveLength(1);
    expect(p.series[0].v).toEqual([3, 4]);
    setProfile(p, 'e_tamb', { kind: 'step', before: 0, after: 1, t: 5 });
    expect(p.series).toHaveLength(0);
    setElementSeries(p, 'e_tamb', { t: [0, 1], v: [1, 2] }, '°C');
    expect(p.elements.find((e) => e.id === 'e_tamb')!.profile).toBeNull();
    deleteItems(p, ['e_tamb']);
    expect(p.series).toHaveLength(0);
  });

  it('prüft Funktionen: Rampe rückwärts, Fluidstrom ≤ 0', () => {
    const p = createSampleProject();
    setProfile(p, 'e_q1', { kind: 'ramp', from: 0, to: 1, t0: 10, t1: 5 });
    setProfile(p, 'e_f1', { kind: 'sine', mean: 100, amplitude: 150, period: 100, phase: 0 });
    const msgs = validateProject(p).filter((i) => i.severity === 'error').map((i) => i.message);
    expect(msgs.some((m) => /Rampe/.test(m))).toBe(true);
    expect(msgs.some((m) => /Fluidstrom muss immer/.test(m))).toBe(true);
  });
});
