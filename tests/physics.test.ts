import { describe, expect, it } from 'vitest';
import { applyFormula, setElementValue, updateRadiation } from '../src/model/edit';
import { parseProject, serializeProject } from '../src/model/fileFormat';
import { createSampleProject } from '../src/model/sample';
import { isTwoTerminal } from '../src/model/types';
import { fluidProps } from '../src/physics/fluids';
import { evaluateFormula, findFormula, FORMULAS, formulasFor, type FormulaResult } from '../src/physics/formulas';
import { checkMaterial, BUILTIN_MATERIALS } from '../src/physics/materials';

function calc(id: string, inputs: Record<string, number>, options: Record<string, string> = {}): FormulaResult {
  const f = findFormula(id)!;
  const r = evaluateFormula(f, inputs, options);
  if ('error' in r) throw new Error(r.error);
  return r;
}
const step = (r: FormulaResult, label: string) => r.steps.find((s) => s.label.startsWith(label))!.value;

describe('Stoffwerte', () => {
  it('Luft bei 300 K entspricht den Tabellenwerten', () => {
    const p = fluidProps('air', 26.85);
    expect(p.rho).toBeCloseTo(1.1614, 4);
    expect(p.nu).toBeCloseTo(15.89e-6, 9);
    expect(p.Pr).toBeCloseTo(0.707, 3);
    expect(p.beta).toBeCloseTo(1 / 300, 6);
  });
  it('Wasser wird interpoliert und meldet den Bereich', () => {
    const p = fluidProps('water', 31.85); // 305 K, zwischen 300 und 310 K
    expect(p.rho).toBeCloseTo(995, 0);
    expect(p.cp).toBeCloseTo(4178.5, 1);
    expect(fluidProps('water', 120).outOfRange).toBe(true);
    expect(fluidProps('water', 50).outOfRange).toBe(false);
  });
});

describe('Formeln', () => {
  it('jede Formel rechnet mit ihren Vorgabewerten', () => {
    for (const f of FORMULAS) {
      const inputs = Object.fromEntries(f.inputs.map((i) => [i.key, i.default]));
      const r = evaluateFormula(f, inputs);
      expect('error' in r ? `${f.id}: ${r.error}` : 'ok').toBe('ok');
    }
  });

  it('Wärmeleitung: Wand, Rohr, Kugel, Kontakt', () => {
    expect(calc('cond_wall', { L: 0.1, lambda: 0.035, A: 2 }).value).toBeCloseTo(1.4286, 4);
    expect(calc('cond_cylinder', { r1: 0.01, r2: 0.03, lambda: 0.035, l: 1 }).value).toBeCloseTo(Math.log(3) / (2 * Math.PI * 0.035), 9);
    expect(calc('cond_sphere', { r1: 0.05, r2: 0.1, lambda: 1 }).value).toBeCloseTo(10 / (4 * Math.PI), 9);
    expect(calc('cond_contact', { Rpp: 1e-4, A: 0.01 }).value).toBeCloseTo(0.01, 12);
  });

  it('Rohr: Außenradius kleiner als Innenradius ist ein Fehler', () => {
    const r = evaluateFormula(findFormula('cond_cylinder')!, { r1: 0.03, r2: 0.01, lambda: 1, l: 1 });
    expect(r).toHaveProperty('error');
  });

  it('Konvektion: h direkt und Windnäherung', () => {
    expect(calc('conv_h', { h: 10, A: 2 }).value).toBeCloseTo(0.05, 12);
    const w = calc('conv_wind', { v: 3, A: 1 });
    expect(step(w, 'h')).toBeCloseTo(17.1, 9);
  });

  it('Erzwungene Konvektion: Luft 2 m/s über 1 m Platte ≈ 5,5 W/(m²K), laminar', () => {
    const r = calc('conv_forced_plate', { u: 2, L: 1, A: 1, Ts: 30, Tf: 10 }, { fluid: 'air' });
    expect(step(r, 'Re')).toBeGreaterThan(1.2e5);
    expect(step(r, 'Re')).toBeLessThan(1.4e5);
    expect(step(r, 'h')).toBeGreaterThan(5.2);
    expect(step(r, 'h')).toBeLessThan(5.8);
  });

  it('Erzwungene Konvektion: Übergang laminar/turbulent ist stetig', () => {
    // Re = 5·10⁵ genau am Umschlagpunkt: u·L/ν
    const nu = fluidProps('air', 20).nu;
    const at = (Re: number) => step(calc('conv_forced_plate', { u: (Re * nu) / 1, L: 1, A: 1, Ts: 20, Tf: 20 }, { fluid: 'air' }), 'Nu');
    expect(Math.abs(at(5e5 * 0.9999) - at(5e5 * 1.0001)) / at(5e5)).toBeLessThan(0.01);
  });

  it('Freie Konvektion senkrecht: Luft, 1 m hoch, ΔT = 20 K → h ≈ 3,9 W/(m²K)', () => {
    const r = calc('conv_free_vertical', { H: 1, A: 1, theta: 0, Ts: 40, Tf: 20 }, { fluid: 'air' });
    expect(step(r, 'Ra')).toBeGreaterThan(1.5e9);
    expect(step(r, 'Ra')).toBeLessThan(2e9);
    expect(step(r, 'h')).toBeGreaterThan(3.7);
    expect(step(r, 'h')).toBeLessThan(4.1);
    // Neigung verringert den Auftrieb
    const tilted = calc('conv_free_vertical', { H: 1, A: 1, theta: 45, Ts: 40, Tf: 20 }, { fluid: 'air' });
    expect(step(tilted, 'h')).toBeLessThan(step(r, 'h'));
  });

  it('Freie Konvektion waagerecht: warme Seite oben überträgt mehr als warme Seite unten', () => {
    const up = calc('conv_free_horizontal', { A: 1, P: 4, Ts: 40, Tf: 20 }, { fluid: 'air', facing: 'up' });
    const down = calc('conv_free_horizontal', { A: 1, P: 4, Ts: 40, Tf: 20 }, { fluid: 'air', facing: 'down' });
    expect(up.value).toBeLessThan(down.value);
    // kalte Fläche nach unten verhält sich wie warme nach oben
    const coldDown = calc('conv_free_horizontal', { A: 1, P: 4, Ts: 0, Tf: 20 }, { fluid: 'air', facing: 'down' });
    expect(coldDown.steps.some((s) => s.label.includes('warme Seite oben'))).toBe(true);
  });

  it('Strahlung linearisiert: schwarze Fläche bei 20 °C ↔ 4σT³', () => {
    const r = calc('rad_environment', { e: 1, A: 1, T1: 20, T2: 20 });
    const T = 293.15;
    expect(r.value).toBeCloseTo(1 / (4 * 5.670374419e-8 * T ** 3), 9);
    const two = calc('rad_two_surfaces', { e1: 1, A1: 1, F12: 1, e2: 1, A2: 1, T1: 20, T2: 20 });
    expect(two.value).toBeCloseTo(r.value, 9);
  });

  it('Kapazität, Fluidstrom, Einstrahlung, Himmel', () => {
    expect(calc('cap_volume', { rho: 2700, V: 0.001, c: 900 }).value).toBeCloseTo(2430, 9);
    expect(calc('cap_layer', { rho: 2500, A: 2, d: 0.004, c: 750 }).value).toBeCloseTo(15000, 9);
    const f = calc('flow_volume', { Vdot: 2, T: 40 }, { fluid: 'water' });
    expect(f.value).toBeGreaterThan(137);
    expect(f.value).toBeLessThan(139);
    expect(calc('qsrc_irradiance', { tau: 0.9, alpha: 0.95, G: 1000, A: 2 }).value).toBeCloseTo(1710, 9);
    expect(calc('tsrc_sky', { Tamb: 20 }).value).toBeCloseTo(0.0552 * 293.15 ** 1.5 - 273.15, 9);
  });

  it('prüft Eingaben', () => {
    const f = findFormula('rad_environment')!;
    expect(evaluateFormula(f, { e: 1.2, A: 1, T1: 20, T2: 0 })).toHaveProperty('error');
    expect(evaluateFormula(f, { e: 0.9, A: null, T1: 20, T2: 0 })).toHaveProperty('error');
  });

  it('jeder Bauteiltyp außer Knoten hat mindestens eine Formel', () => {
    for (const t of ['COND', 'CONV', 'RAD', 'CAP', 'FLOW', 'TSRC', 'QSRC'] as const) expect(formulasFor(t).length).toBeGreaterThan(0);
  });
});

describe('Formel am Bauteil', () => {
  it('Übernahme merkt Eingaben; Direkteingabe löst die Verknüpfung', () => {
    const p = createSampleProject();
    applyFormula(p, 'e_r1', { kind: 'conv_wind', inputs: { v: 3, A: 2 } }, 0.0292);
    const e = p.elements.find((x) => x.id === 'e_r1')!;
    expect(e.formula).toEqual({ kind: 'conv_wind', inputs: { v: 3, A: 2 } });
    setElementValue(p, 'e_r1', 0.0292);
    expect(e.formula).not.toBeNull();
    setElementValue(p, 'e_r1', 0.05);
    expect(e.formula).toBeNull();
  });

  it('RAD nichtlinear übernehmen; Formel übersteht Speichern/Laden', () => {
    const p = createSampleProject();
    const f = findFormula('rad_two_surfaces')!;
    const inputs = { e1: 0.95, A1: 2, F12: 1, e2: 0.88, A2: 2, T1: 50, T2: 25 };
    applyFormula(p, 'e_r4', { kind: f.id, inputs }, calc(f.id, inputs).value, f.radiation!(inputs));
    const r = parseProject(serializeProject(p));
    if (!r.ok) throw new Error(r.error);
    const e = r.project.elements.find((x) => x.id === 'e_r4')!;
    expect(isTwoTerminal(e) && e.rad?.mode).toBe('nonlinear');
    expect(e.formula?.inputs.e2).toBe(0.88);
    // Von Hand geänderte Strahlungsparameter lösen die Formel
    updateRadiation(r.project, 'e_r4', { epsilon1: 0.5 });
    expect(e.formula).toBeNull();
  });

  it('Optionen (Fluid) werden gespeichert', () => {
    const p = createSampleProject();
    applyFormula(p, 'e_f1', { kind: 'flow_volume', inputs: { Vdot: 2, T: 40 }, options: { fluid: 'glycol40' } }, 130);
    const r = parseProject(serializeProject(p));
    if (!r.ok) throw new Error(r.error);
    expect(r.project.elements.find((x) => x.id === 'e_f1')!.formula?.options).toEqual({ fluid: 'glycol40' });
  });
});

describe('Materialbibliothek', () => {
  it('prüft eigene Materialien', () => {
    expect(checkMaterial({ name: 'Kupfer', lambda: 1, rho: 1, c: 1 }, BUILTIN_MATERIALS)).toMatch(/vergeben/);
    expect(checkMaterial({ name: 'Neu', lambda: 0, rho: 1, c: 1 }, BUILTIN_MATERIALS)).toMatch(/größer/);
    expect(checkMaterial({ name: 'Neu', lambda: 1, rho: 1, c: 1 }, BUILTIN_MATERIALS)).toBeNull();
  });
});
