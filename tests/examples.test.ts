import { describe, expect, it } from 'vitest';
import { EXAMPLES, createHeatsinkProject, createWallProject } from '../src/model/examples';
import { parseProject, serializeProject } from '../src/model/fileFormat';
import { validateProject } from '../src/model/validate';
import { solveSteady } from '../src/solver/steady';
import { solveTransient } from '../src/solver/transient';

describe('Beispielprojekte', () => {
  it.each(EXAMPLES.map((e) => [e.id, e] as const))('%s: fehlerfrei, rechenbar, speicherbar', (_id, ex) => {
    const p = ex.create();
    expect(validateProject(p).filter((i) => i.severity === 'error')).toEqual([]);
    expect(solveSteady(p).ok).toBe(true);
    expect(solveTransient(p).ok).toBe(true);
    const back = parseProject(serializeProject(p));
    expect(back.ok).toBe(true);
  });

  it('Außenwand: U-Wert und Dämpfung plausibel', () => {
    const p = createWallProject();
    const s = solveSteady(p);
    if (!s.ok) throw new Error('stationär');
    // U ≈ 1/(0,13+0,242+4+0,04) ≈ 0,227 W/(m²K) (U = q / ΔT)
    const dT = s.temperatures.get('w_in')! - s.temperatures.get('w_out')!;
    expect(s.flows.get('w_rsi')! / dT).toBeCloseTo(0.2266, 3);
    const t = solveTransient(p);
    if (!t.ok) throw new Error('dynamisch');
    const inner = t.temperatures.get('w_si')!;
    const last = Array.from(inner.slice(Math.floor(inner.length / 2)));
    // Innenoberfläche schwankt kaum (Außenluft ± 6 K)
    expect(Math.max(...last) - Math.min(...last)).toBeLessThan(0.2);
  });

  it('Kühlkörper: Sperrschicht stationär plausibel', () => {
    const s = solveSteady(createHeatsinkProject());
    if (!s.ok) throw new Error('stationär');
    const tj = s.temperatures.get('k_j')!;
    expect(tj).toBeGreaterThan(60);
    expect(tj).toBeLessThan(90);
  });
});
