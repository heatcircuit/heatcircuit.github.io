import { createEmptyProject } from './factory';
import type { Project } from './types';

/**
 * Beispielprojekt: vereinfachter Flachkollektor.
 * Werte sind plausible Größenordnungen für ca. 2 m² Kollektorfläche,
 * keine Messwerte.
 */
export function createSampleProject(now = new Date()): Project {
  const p = createEmptyProject('Beispiel Flachkollektor', now);
  p.meta.description =
    'Vereinfachter Flachkollektor: Glasabdeckung, Absorber und Wärmeträger. ' +
    'Werte sind Beispiel-Größenordnungen, keine Messdaten.';
  p.nodes = [
    { id: 'n_amb', name: 'Umgebung', x: 120, y: 140, T0: 20 },
    { id: 'n_sky', name: 'Himmel', x: 120, y: 300, T0: 5 },
    { id: 'n_glass', name: 'Glas', x: 360, y: 220, T0: 20 },
    { id: 'n_abs', name: 'Absorber', x: 600, y: 220, T0: 20 },
    { id: 'n_out', name: 'Fluid_aus', x: 840, y: 220, T0: 20 },
    { id: 'n_in', name: 'Fluid_ein', x: 840, y: 420, T0: 30 },
  ];
  p.elements = [
    { id: 'e_tamb', type: 'TSRC', name: 'T_amb', a: 'n_amb', x: 40, y: 220, value: 20 },
    { id: 'e_tsky', type: 'TSRC', name: 'T_sky', a: 'n_sky', x: 40, y: 380, value: 5 },
    { id: 'e_tin', type: 'TSRC', name: 'T_ein', a: 'n_in', x: 960, y: 500, value: 30 },
    { id: 'e_r1', type: 'CONV', name: 'R_glas_amb', a: 'n_glass', b: 'n_amb', x: 240, y: 140, rotation: 0, value: 0.05 },
    {
      id: 'e_r2', type: 'RAD', name: 'R_glas_sky', a: 'n_glass', b: 'n_sky', x: 240, y: 300, rotation: 0, value: 0.06,
      rad: { mode: 'linear' },
    },
    { id: 'e_r3', type: 'CONV', name: 'R_abs_glas_k', a: 'n_abs', b: 'n_glass', x: 480, y: 160, rotation: 0, value: 0.18 },
    {
      id: 'e_r4', type: 'RAD', name: 'R_abs_glas_s', a: 'n_abs', b: 'n_glass', x: 480, y: 280, rotation: 0, value: 0.12,
      rad: { mode: 'linear' },
    },
    { id: 'e_r5', type: 'CONV', name: 'R_abs_fluid', a: 'n_abs', b: 'n_out', x: 720, y: 220, rotation: 0, value: 0.01 },
    { id: 'e_f1', type: 'FLOW', name: 'F_fluid', a: 'n_in', b: 'n_out', x: 840, y: 320, rotation: 90, value: 140 },
    { id: 'e_c1', type: 'CAP', name: 'C_glas', a: 'n_glass', x: 360, y: 360, value: 15000 },
    { id: 'e_c2', type: 'CAP', name: 'C_abs', a: 'n_abs', x: 560, y: 360, value: 9000 },
    { id: 'e_q1', type: 'QSRC', name: 'Q_sonne', a: 'n_abs', x: 640, y: 360, value: 1400 },
  ];
  return p;
}
