import { describe, expect, it } from 'vitest';
import { addNode, addOneTerminal, addTwoTerminal } from '../src/model/edit';
import { createEmptyProject } from '../src/model/factory';
import { createSampleProject } from '../src/model/sample';
import type { CircuitElement, OneTerminalType, Project, ThermalNode, TwoTerminalType } from '../src/model/types';
import { Matrix, SingularMatrixError, solve } from '../src/solver/linalg';
import { KELVIN, SIGMA } from '../src/solver/network';
import { solveSteady, type SteadyResult } from '../src/solver/steady';

/** Kleiner Baukasten für Testnetze. */
function net() {
  const p = createEmptyProject();
  let x = 0;
  const node = (name: string): ThermalNode => addNode(p, { x: (x += 100), y: 0 }, name);
  const two = (type: TwoTerminalType, a: ThermalNode, b: ThermalNode, value: number): CircuitElement => {
    const e = addTwoTerminal(p, type, a, b);
    e.value = value;
    return e;
  };
  const one = (type: OneTerminalType, n: ThermalNode, value: number): CircuitElement => {
    const e = addOneTerminal(p, type, n);
    e.value = value;
    return e;
  };
  return { p, node, two, one };
}

function ok(p: Project): SteadyResult {
  const r = solveSteady(p);
  if (!r.ok) throw new Error(r.issues.map((i) => i.message).join('\n'));
  return r;
}

describe('Lineare Algebra', () => {
  it('löst ein 3×3-System mit Pivotisierung', () => {
    const A = new Matrix(3, new Float64Array([0, 2, 1, 1, 1, 1, 2, 1, 0]));
    // A·[1, 2, 1] = [5, 4, 4]; erste Zeile hat Pivot 0 → Zeilentausch nötig
    const x = solve(A, [5, 4, 4]);
    expect([...x].map((v) => Math.round(v * 1e9) / 1e9)).toEqual([1, 2, 1]);
  });

  it('erkennt singuläre Matrizen', () => {
    const A = new Matrix(2, new Float64Array([1, 1, 2, 2]));
    expect(() => solve(A, [1, 2])).toThrow(SingularMatrixError);
  });
});

describe('Stationäre Lösung', () => {
  it('Reihenschaltung: Temperatur teilt sich wie beim Spannungsteiler', () => {
    const { p, node, two, one } = net();
    const hot = node('Heiss');
    const mid = node('Mitte');
    const cold = node('Kalt');
    one('TSRC', hot, 100);
    one('TSRC', cold, 0);
    const r1 = two('COND', hot, mid, 1);
    two('CONV', mid, cold, 3);
    const r = ok(p);
    expect(r.temperatures.get(mid.id)).toBeCloseTo(75, 9);
    expect(r.flows.get(r1.id)).toBeCloseTo(25, 9); // 100 K / 4 K/W
    expect(r.balance.residual).toBeCloseTo(0, 9);
  });

  it('Parallelschaltung addiert Leitwerte', () => {
    const { p, node, two, one } = net();
    const a = node('A');
    const b = node('B');
    one('TSRC', b, 20);
    one('QSRC', a, 30);
    two('COND', a, b, 2);
    two('RAD', a, b, 2); // linear
    // R_ges = 1 K/W → ΔT = 30 K
    expect(ok(p).temperatures.get(a.id)).toBeCloseTo(50, 9);
  });

  it('Wärmestromquelle an einem Knoten', () => {
    const { p, node, two, one } = net();
    const amb = node('Umgebung');
    const body = node('Koerper');
    one('TSRC', amb, 25);
    const q = one('QSRC', body, 10);
    two('CONV', body, amb, 0.5);
    const r = ok(p);
    expect(r.temperatures.get(body.id)).toBeCloseTo(30, 9);
    expect(r.flows.get(q.id)).toBe(10);
    const tsrc = p.elements.find((e) => e.type === 'TSRC')!;
    expect(r.flows.get(tsrc.id)).toBeCloseTo(-10, 9); // Quelle nimmt 10 W auf
  });

  it('Fluidstrom erwärmt sich um Q/(ṁ·cₚ)', () => {
    const { p, node, two, one } = net();
    const inlet = node('Ein');
    const outlet = node('Aus');
    one('TSRC', inlet, 30);
    one('QSRC', outlet, 700);
    const f = two('FLOW', inlet, outlet, 140);
    const r = ok(p);
    expect(r.temperatures.get(outlet.id)).toBeCloseTo(35, 9);
    expect(r.flows.get(f.id)).toBeCloseTo(700, 9);
    expect(r.balance.toFluid).toBeCloseTo(700, 9);
    expect(r.balance.residual).toBeCloseTo(0, 9);
  });

  it('Fluidstrom ist gerichtet: Eintrittsknoten wird nicht vom Austritt beeinflusst', () => {
    const { p, node, two, one } = net();
    const amb = node('Umgebung');
    const n1 = node('N1');
    const n2 = node('N2');
    one('TSRC', amb, 20);
    two('COND', n1, amb, 1);
    two('FLOW', n1, n2, 10);
    one('QSRC', n2, 50);
    const r = ok(p);
    expect(r.temperatures.get(n1.id)).toBeCloseTo(20, 9);
    expect(r.temperatures.get(n2.id)).toBeCloseTo(25, 9);
  });

  it('nichtlineare Strahlung gegen große Umgebung (analytisch)', () => {
    const { p, node, two, one } = net();
    const plate = node('Platte');
    const sky = node('Himmel');
    one('TSRC', sky, 0);
    one('QSRC', plate, 300);
    const rad = two('RAD', plate, sky, 1);
    if (rad.type === 'RAD' && 'rad' in rad) rad.rad = { mode: 'nonlinear', epsilon1: 0.9, area1: 2 };
    const r = ok(p);
    const expected = Math.pow(300 / (0.9 * 2 * SIGMA) + KELVIN ** 4, 0.25) - KELVIN;
    expect(r.temperatures.get(plate.id)).toBeCloseTo(expected, 6);
    expect(r.flows.get(rad.id)).toBeCloseTo(300, 6);
    expect(r.iterations).toBeGreaterThan(1);
  });

  it('Strahlung zwischen zwei Flächen mit Sichtfaktor', () => {
    const { p, node, two, one } = net();
    const a = node('A');
    const b = node('B');
    one('TSRC', a, 100);
    one('TSRC', b, 20);
    const rad = two('RAD', a, b, 1);
    if ('rad' in rad) rad.rad = { mode: 'nonlinear', epsilon1: 0.8, area1: 1, epsilon2: 0.5, area2: 2, viewFactor: 0.9 };
    const r = ok(p);
    const res = (1 - 0.8) / (0.8 * 1) + 1 / (1 * 0.9) + (1 - 0.5) / (0.5 * 2);
    const Ta = 100 + KELVIN;
    const Tb = 20 + KELVIN;
    expect(r.flows.get(rad.id)).toBeCloseTo((SIGMA * (Ta ** 4 - Tb ** 4)) / res, 9);
  });

  it('Beispielprojekt: plausible Temperaturen und geschlossene Energiebilanz', () => {
    const r = ok(createSampleProject());
    const T = (id: string) => r.temperatures.get(id)!;
    // Absorber ist am wärmsten, Glas liegt zwischen Absorber und Umgebung
    expect(T('n_abs')).toBeGreaterThan(T('n_out'));
    expect(T('n_out')).toBeGreaterThan(30);
    expect(T('n_glass')).toBeLessThan(T('n_abs'));
    expect(T('n_glass')).toBeGreaterThan(5);
    expect(Math.abs(r.balance.residual)).toBeLessThan(1e-6);
    expect(r.balance.toFluid).toBeGreaterThan(0);
    expect(r.balance.toFluid).toBeLessThan(1400);
  });

  it('meldet fehlende Temperaturquelle', () => {
    const { p, node, two } = net();
    two('COND', node('A'), node('B'), 1);
    const r = solveSteady(p);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.issues.some((i) => /Mindestens eine Temperaturquelle/.test(i.message))).toBe(true);
  });

  it('meldet Knotengruppen ohne Verbindung zu einer Temperaturquelle', () => {
    const { p, node, two, one } = net();
    one('TSRC', node('Umgebung'), 20);
    two('COND', node('Insel1'), node('Insel2'), 1);
    const r = solveSteady(p);
    expect(!r.ok && r.issues.find((i) => /keine Verbindung/.test(i.message))?.message).toMatch(/Insel1.*Insel2/);
  });

  it('meldet fehlende Werte als Fehler', () => {
    const p = createSampleProject();
    p.elements.find((e) => e.name === 'R_abs_fluid')!.value = null;
    const r = solveSteady(p);
    expect(!r.ok && r.issues.some((i) => i.severity === 'error' && /R_abs_fluid/.test(i.message))).toBe(true);
  });

  it('meldet unbestimmte Temperatur am Fluideintritt', () => {
    const { p, node, two, one } = net();
    const a = node('Ein');
    const b = node('Aus');
    const amb = node('Umgebung');
    one('TSRC', amb, 20);
    two('FLOW', a, b, 10);
    two('COND', b, amb, 1);
    const r = solveSteady(p);
    expect(!r.ok && r.issues.at(-1)?.message).toMatch(/„Ein“ ist nicht bestimmt/);
  });
});
