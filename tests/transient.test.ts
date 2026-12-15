import { describe, expect, it } from 'vitest';
import { addNode, addOneTerminal, addTwoTerminal } from '../src/model/edit';
import { createEmptyProject } from '../src/model/factory';
import { createSampleProject } from '../src/model/sample';
import { parseTwoColumns, profileAt, seriesAt } from '../src/model/timeFunctions';
import type { CircuitElement, OneTerminalType, Project, ThermalNode, TwoTerminalType } from '../src/model/types';
import { solveSteady } from '../src/solver/steady';
import { checkTimeSettings, nearestIndex, solveTransient, type TransientResult } from '../src/solver/transient';

function net() {
  const p = createEmptyProject();
  let x = 0;
  const node = (name: string, T0 = 20): ThermalNode => {
    const n = addNode(p, { x: (x += 100), y: 0 }, name);
    n.T0 = T0;
    return n;
  };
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

function run(p: Project): TransientResult {
  const r = solveTransient(p);
  if (!r.ok) throw new Error(r.issues.map((i) => i.message).join('\n'));
  return r;
}

/** RC-Glied: C = 1000 J/K, R = 0,1 K/W → τ = 100 s; Abkühlung von 80 °C auf 20 °C. */
function rc() {
  const b = net();
  const amb = b.node('Umgebung');
  const body = b.node('Koerper', 80);
  b.one('TSRC', amb, 20);
  b.two('COND', body, amb, 0.1);
  const cap = b.one('CAP', body, 1000);
  b.p.simulation = { ...b.p.simulation, mode: 'transient', tEnd: 500, dt: 1 };
  return { ...b, amb, body, cap };
}
const exact = (t: number) => 20 + 60 * Math.exp(-t / 100);

describe('Zeitfunktionen', () => {
  it('Sprung, Rampe, Sinus', () => {
    expect(profileAt({ kind: 'step', before: 1, after: 5, t: 10 }, 9.9)).toBe(1);
    expect(profileAt({ kind: 'step', before: 1, after: 5, t: 10 }, 10)).toBe(5);
    const ramp = { kind: 'ramp', from: 0, to: 100, t0: 10, t1: 20 } as const;
    expect([0, 15, 30].map((t) => profileAt(ramp, t))).toEqual([0, 50, 100]);
    const sine = { kind: 'sine', mean: 20, amplitude: 10, period: 86400, phase: 0 } as const;
    expect(profileAt(sine, 21600)).toBeCloseTo(30, 9);
  });

  it('Zeitreihe linear interpoliert, außen konstant', () => {
    const s = { t: [0, 10, 30], v: [0, 100, 0] };
    expect([-5, 0, 5, 20, 30, 99].map((t) => seriesAt(s, t))).toEqual([0, 0, 50, 50, 0, 0]);
  });

  it('liest eingefügte Tabellen (Semikolon, Tab, Dezimalkomma, Kopfzeile)', () => {
    const r = parseTwoColumns('Zeit;Wert\n0;20,5\n60;21\n\n120;22');
    expect(r).toEqual({ t: [0, 60, 120], v: [20.5, 21, 22], skipped: 1 });
    expect(parseTwoColumns('0\t1.5\n10\t2.5')).toMatchObject({ t: [0, 10], v: [1.5, 2.5] });
    expect(parseTwoColumns('0,20.5\n60,21')).toMatchObject({ t: [0, 60], v: [20.5, 21] });
    expect(parseTwoColumns('0 1\n0 2')).toHaveProperty('error');
    expect(parseTwoColumns('nichts')).toHaveProperty('error');
  });
});

describe('Dynamische Simulation', () => {
  it('RC-Glied mit implizitem Euler folgt der e-Funktion (Fehler ~ Δt)', () => {
    const { p, body } = rc();
    const r = run(p);
    const T = r.temperatures.get(body.id)!;
    expect(T[0]).toBe(80);
    for (const t of [50, 100, 300]) {
      expect(Math.abs(T[nearestIndex(r.times, t)] - exact(t))).toBeLessThan(0.25);
    }
  });

  it('Crank-Nicolson ist deutlich genauer', () => {
    const { p, body } = rc();
    p.simulation.method = 'crank_nicolson';
    const r = run(p);
    const T = r.temperatures.get(body.id)!;
    for (const t of [50, 100, 300]) {
      expect(Math.abs(T[nearestIndex(r.times, t)] - exact(t))).toBeLessThan(0.002);
    }
  });

  it('Kapazität: gespeicherte Leistung = −abgegebene Leistung', () => {
    const { p, cap, body } = rc();
    p.simulation.method = 'crank_nicolson';
    const r = run(p);
    const i = nearestIndex(r.times, 100);
    const T = r.temperatures.get(body.id)!;
    // C·ΔT/Δt = −(T_mittel − 20)/R  (Crank-Nicolson erfüllt das über den Schritt exakt)
    expect(r.flows.get(cap.id)![i]).toBeCloseTo(-((T[i] + T[i - 1]) / 2 - 20) / 0.1, 6);
  });

  it('startet auf Wunsch im stationären Zustand und bleibt dort', () => {
    const { p, body } = rc();
    p.simulation.initial = 'steady';
    const r = run(p);
    const T = r.temperatures.get(body.id)!;
    expect(Math.max(...T.map((v) => Math.abs(v - 20)))).toBeLessThan(1e-9);
  });

  it('Sprung der Heizleistung: Endwert = stationäre Lösung', () => {
    const { p, body, node, two, one } = rc();
    void node;
    void two;
    body.T0 = 20;
    const q = one('QSRC', body, 0);
    q.profile = { kind: 'step', before: 0, after: 200, t: 100 };
    p.simulation.tEnd = 2000;
    const r = run(p);
    const T = r.temperatures.get(body.id)!;
    expect(T[nearestIndex(r.times, 99)]).toBeCloseTo(20, 9);
    expect(T[T.length - 1]).toBeCloseTo(40, 3); // 20 °C + 200 W · 0,1 K/W
    expect(r.times[r.times.length - 1]).toBe(2000);
  });

  it('Zeitreihe als Umgebungstemperatur', () => {
    const { p, amb, body } = rc();
    const src = p.elements.find((e) => e.type === 'TSRC' && e.a === amb.id)!;
    p.series.push({ id: 's1', name: 'Tamb', unit: '°C', t: [0, 1000], v: [20, 20] });
    src.series = 's1';
    src.value = null;
    const r = run(p);
    expect(r.temperatures.get(body.id)![nearestIndex(r.times, 100)]).toBeCloseTo(exact(100), 0);
  });

  it('Fluidstrom zeitabhängig: Matrix wird neu aufgebaut', () => {
    const b = net();
    const inlet = b.node('Ein');
    const out = b.node('Aus');
    b.one('TSRC', inlet, 10);
    const f = b.two('FLOW', inlet, out, 1);
    f.value = null;
    f.profile = { kind: 'step', before: 10, after: 100, t: 50 };
    b.one('QSRC', out, 1000);
    b.one('CAP', out, 100);
    b.p.simulation = { ...b.p.simulation, tEnd: 200, dt: 0.5, initial: 'steady' };
    const r = run(b.p);
    const T = r.temperatures.get(out.id)!;
    expect(T[0]).toBeCloseTo(110, 6); // 10 + 1000/10
    expect(T[T.length - 1]).toBeCloseTo(20, 3); // 10 + 1000/100
  });

  it('Beispielprojekt: läuft gegen die stationäre Lösung', () => {
    const p = createSampleProject();
    p.simulation = { ...p.simulation, tEnd: 20000, dt: 20, method: 'implicit_euler', initial: 'T0' };
    const r = run(p);
    const s = solveSteady(p);
    if (!s.ok) throw new Error('stationär fehlgeschlagen');
    for (const n of p.nodes) {
      const T = r.temperatures.get(n.id)!;
      expect(T[T.length - 1]).toBeCloseTo(s.temperatures.get(n.id)!, 1);
    }
  });

  it('dünnt lange Rechnungen aus, letzter Zeitpunkt bleibt erhalten', () => {
    const { p } = rc();
    p.simulation.tEnd = 10000.5;
    p.simulation.dt = 1;
    const r = run(p);
    expect(r.times.length).toBeLessThanOrEqual(4001);
    expect(r.times[r.times.length - 1]).toBe(10000.5);
    expect(r.steps).toBe(10001);
  });

  it('prüft Zeiteinstellungen', () => {
    expect(checkTimeSettings(100, 0)).toMatch(/Zeitschritt/);
    expect(checkTimeSettings(0, 1)).toMatch(/Endzeit/);
    expect(checkTimeSettings(1e9, 1)).toMatch(/Zu viele/);
    expect(checkTimeSettings(3600, 10)).toBeNull();
    const { p } = rc();
    p.simulation.dt = -1;
    expect(solveTransient(p).ok).toBe(false);
  });
});
