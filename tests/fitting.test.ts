import { describe, expect, it } from 'vitest';
import { buildProblem, fitProject, interpolateAt, simulate } from '../src/fitting/fit';
import { defaultBounds, fitBlocker, parseFitting } from '../src/model/fitting';
import { parseDateTime, parseMeasurements } from '../src/model/measurements';
import { createSampleProject } from '../src/model/sample';
import type { Project } from '../src/model/types';

/** Beispiel mit Sonnenstufe nach 1 h, 4 h Laufzeit. */
function setup(): Project {
  const p = createSampleProject();
  p.simulation = { ...p.simulation, mode: 'transient', tEnd: 4 * 3600, dt: 60, method: 'implicit_euler', initial: 'T0' };
  p.elements.find((e) => e.id === 'e_q1')!.profile = { kind: 'step', before: 0, after: 1400, t: 3600 };
  return p;
}

/** Synthetische Messung: Absorber und Glas alle 5 min, optional mit Rauschen. */
function measure(p: Project, noise = 0) {
  const t = Array.from({ length: 49 }, (_, i) => i * 300);
  const problem = buildProblem({
    ...p,
    elements: p.elements.map((e) => (e.id === 'e_c2' ? { ...e, fit: { enabled: true } } : e)),
    fitting: {
      data: { name: 'x', t, columns: [{ name: 'abs', v: t.map(() => 0) }, { name: 'glas', v: t.map(() => 0) }] },
      mapping: { abs: { kind: 'node', id: 'n_abs' }, glas: { kind: 'node', id: 'n_glass' } },
      tFrom: null,
      tTo: null,
    },
  });
  if ('ok' in problem) throw new Error(problem.message);
  const sim = simulate(problem, [9000]);
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
  return {
    t,
    columns: [
      { name: 'abs', v: sim[0].map((v) => v + noise * rnd()) },
      { name: 'glas', v: sim[1].map((v) => v + noise * rnd()) },
    ],
  };
}

function withFit(p: Project, start: Record<string, number>, data: ReturnType<typeof measure>): Project {
  return {
    ...p,
    elements: p.elements.map((e) => (e.id in start ? { ...e, value: start[e.id], fit: { enabled: true } } : e)),
    fitting: {
      data: { name: 'synthetisch', ...data },
      mapping: { abs: { kind: 'node', id: 'n_abs' }, glas: { kind: 'node', id: 'n_glass' } },
      tFrom: null,
      tTo: null,
    },
  };
}

describe('Fitting', () => {
  it('findet die wahren Werte aus exakten synthetischen Daten', () => {
    const p = setup();
    const data = measure(p);
    const r = fitProject(withFit(p, { e_c2: 20000, e_c1: 6000, e_r5: 0.02 }, data));
    if (!r.ok) throw new Error(r.message);
    expect(r.rmseStart).toBeGreaterThan(0.5);
    expect(r.rmse).toBeLessThan(1e-3);
    const v = Object.fromEntries(r.params.map((q, i) => [q.id, r.values[i]]));
    expect(v.e_c2 / 9000).toBeCloseTo(1, 3);
    expect(v.e_c1 / 15000).toBeCloseTo(1, 3);
    expect(v.e_r5 / 0.01).toBeCloseTo(1, 3);
    expect(r.converged).toBe(true);
  });

  it('mit Rauschen: Werte innerhalb weniger Standardabweichungen, RMSE ≈ Rauschen', () => {
    const p = setup();
    const noise = 0.3; // gleichverteilt ±0,3 K → σ ≈ 0,17 K
    const r = fitProject(withFit(p, { e_c2: 4000, e_r5: 0.03 }, measure(p, noise)));
    if (!r.ok) throw new Error(r.message);
    const sd = noise / Math.sqrt(3);
    expect(r.rmse).toBeGreaterThan(sd * 0.7);
    expect(r.rmse).toBeLessThan(sd * 1.3);
    const truth: Record<string, number> = { e_c2: 9000, e_r5: 0.01 };
    r.params.forEach((q, i) => {
      expect(r.sigma[i]).not.toBeNull();
      expect(Math.abs(r.values[i] - truth[q.id])).toBeLessThan(4 * r.sigma[i]!);
    });
  });

  it('Grenzen werden eingehalten und gemeldet', () => {
    const p = setup();
    const fp = withFit(p, { e_c2: 5000 }, measure(p));
    fp.elements = fp.elements.map((e) => (e.id === 'e_c2' ? { ...e, fit: { enabled: true, min: 1000, max: 6000 } } : e));
    const r = fitProject(fp);
    if (!r.ok) throw new Error(r.message);
    expect(r.values[0]).toBeLessThanOrEqual(6000);
    expect(r.values[0]).toBeGreaterThan(5900);
    expect(r.atBound[0]).toBe(true);
    expect(r.warnings.some((w) => w.includes('Obergrenze'))).toBe(true);
  });

  it('meldet fehlende Angaben verständlich', () => {
    const p = setup();
    expect(buildProblem(p)).toMatchObject({ ok: false, message: expect.stringContaining('Messdaten') });
    const fp = withFit(p, {}, measure(p));
    expect(buildProblem(fp)).toMatchObject({ ok: false, message: expect.stringContaining('Parameter') });
  });

  it('Auswertezeitraum schränkt die Messwerte ein', () => {
    const p = setup();
    const fp = withFit(p, { e_c2: 9000 }, measure(p));
    fp.fitting.tFrom = 3600;
    fp.fitting.tTo = 7200;
    const problem = buildProblem(fp);
    if ('ok' in problem) throw new Error(problem.message);
    expect(problem.targets[0].t[0]).toBe(3600);
    expect(problem.targets[0].t.at(-1)).toBe(7200);
    expect(problem.project.simulation.tEnd).toBe(7200);
  });

  it('nicht anpassbare Bauteile und Grenzvorschläge', () => {
    const p = setup();
    expect(fitBlocker(p.elements.find((e) => e.id === 'e_q1')!)).toMatch(/Funktion/);
    expect(fitBlocker(p.elements.find((e) => e.id === 'e_c2')!)).toBeNull();
    expect(defaultBounds(p.elements.find((e) => e.id === 'e_c2')!)).toEqual({ min: 900, max: 90000 });
    expect(defaultBounds(p.elements.find((e) => e.id === 'e_tamb')!)).toEqual({ min: 0, max: 40 });
  });

  it('Interpolation', () => {
    expect(interpolateAt([0, 10, 20], [0, 1, 3], [-5, 0, 5, 10, 15, 25])).toEqual([0, 0, 0.5, 1, 2, 3]);
  });
});

describe('Messdaten-Import', () => {
  it('deutsches CSV mit Kopfzeile, Dezimalkomma, Lücken, Zeit in h', () => {
    const text = 'Zeit;T_abs;T_glas\n0;20,5;19\n0,5;30,25;\n1;40;25,5\n';
    const r = parseMeasurements(text, 'h');
    if ('error' in r) throw new Error(r.error);
    expect(r.data.t).toEqual([0, 1800, 3600]);
    expect(r.data.columns.map((c) => c.name)).toEqual(['T_abs', 'T_glas']);
    expect(r.data.columns[0].v).toEqual([20.5, 30.25, 40]);
    expect(r.data.columns[1].v).toEqual([19, null, 25.5]);
  });

  it('englisches CSV und Datum/Uhrzeit, Zeit ab erster Zeile', () => {
    const text = 'time,a,b\n2024-07-01 10:00:00,1.5,2\n2024-07-01 10:10:00,2.5,3\n';
    const r = parseMeasurements(text, 's');
    if ('error' in r) throw new Error(r.error);
    expect(r.dateTime).toBe(true);
    expect(r.data.t).toEqual([0, 600]);
    expect(r.data.columns[0].v).toEqual([1.5, 2.5]);
    expect(parseDateTime('01.07.2024 10:10')).toBe(Date.UTC(2024, 6, 1, 10, 10));
  });

  it('Tabulator ohne Kopfzeile; Fehler bei absteigender Zeit', () => {
    const r = parseMeasurements('0\t1\n60\t2\n', 's');
    if ('error' in r) throw new Error(r.error);
    expect(r.data.columns[0].name).toBe('Spalte 2');
    expect(parseMeasurements('0;1\n60;2\n30;3', 's')).toMatchObject({ error: expect.stringContaining('aufsteigend') });
  });

  it('Fitting-Einstellungen aus Datei lesen', () => {
    const f = parseFitting({ data: { name: 'm', t: [0, 1], columns: [{ name: 'a', v: [1, null] }, { name: 'kaputt', v: [1] }] }, mapping: { a: { kind: 'node', id: 'n1' }, b: { kind: 'x' } }, tFrom: 5 });
    expect(f.data?.columns.map((c) => c.name)).toEqual(['a']);
    expect(f.mapping).toEqual({ a: { kind: 'node', id: 'n1' } });
    expect(f.tFrom).toBe(5);
    expect(f.tTo).toBeNull();
    expect(parseFitting('quatsch').data).toBeNull();
  });
});
