import { createEmptyProject } from './factory';
import type { Project } from './types';
import { byLang as L, t } from '../i18n';

/**
 * Beispielprojekt: vereinfachter Flachkollektor.
 * Werte sind plausible Größenordnungen für ca. 2 m² Kollektorfläche,
 * keine Messwerte. Namen je nach Sprache (passend zu den Beispiel-Messdaten
 * public/beispiel-messdaten.csv bzw. public/sample-measurements.csv).
 */
export function createSampleProject(now = new Date()): Project {
  const p = createEmptyProject(t('Beispiel Flachkollektor'), now);
  p.meta.description = t(
    'Vereinfachter Flachkollektor: Glasabdeckung, Absorber und Wärmeträger. Werte sind Beispiel-Größenordnungen, keine Messdaten.',
  );
  p.nodes = [
    { id: 'n_amb', name: L('Umgebung', 'Ambient'), x: 120, y: 140, T0: 20 },
    { id: 'n_sky', name: L('Himmel', 'Sky'), x: 120, y: 300, T0: 5 },
    { id: 'n_glass', name: L('Glas', 'Glass'), x: 360, y: 220, T0: 20 },
    { id: 'n_abs', name: 'Absorber', x: 600, y: 220, T0: 20 },
    { id: 'n_out', name: L('Fluid_aus', 'Fluid_out'), x: 840, y: 220, T0: 20 },
    { id: 'n_in', name: L('Fluid_ein', 'Fluid_in'), x: 840, y: 420, T0: 30 },
  ];
  p.elements = [
    { id: 'e_tamb', type: 'TSRC', name: 'T_amb', a: 'n_amb', x: 40, y: 220, value: 20 },
    { id: 'e_tsky', type: 'TSRC', name: 'T_sky', a: 'n_sky', x: 40, y: 380, value: 5 },
    { id: 'e_tin', type: 'TSRC', name: L('T_ein', 'T_in'), a: 'n_in', x: 960, y: 500, value: 30 },
    { id: 'e_r1', type: 'CONV', name: L('R_glas_amb', 'R_glass_amb'), a: 'n_glass', b: 'n_amb', x: 240, y: 140, rotation: 0, value: 0.05 },
    {
      id: 'e_r2', type: 'RAD', name: L('R_glas_sky', 'R_glass_sky'), a: 'n_glass', b: 'n_sky', x: 240, y: 300, rotation: 0, value: 0.06,
      rad: { mode: 'linear' },
    },
    { id: 'e_r3', type: 'CONV', name: L('R_abs_glas_k', 'R_abs_glass_c'), a: 'n_abs', b: 'n_glass', x: 480, y: 160, rotation: 0, value: 0.18 },
    {
      id: 'e_r4', type: 'RAD', name: L('R_abs_glas_s', 'R_abs_glass_r'), a: 'n_abs', b: 'n_glass', x: 480, y: 280, rotation: 0, value: 0.12,
      rad: { mode: 'linear' },
    },
    { id: 'e_r5', type: 'CONV', name: 'R_abs_fluid', a: 'n_abs', b: 'n_out', x: 720, y: 220, rotation: 0, value: 0.01 },
    { id: 'e_f1', type: 'FLOW', name: 'F_fluid', a: 'n_in', b: 'n_out', x: 840, y: 320, rotation: 90, value: 140 },
    { id: 'e_c1', type: 'CAP', name: L('C_glas', 'C_glass'), a: 'n_glass', x: 360, y: 360, value: 15000 },
    { id: 'e_c2', type: 'CAP', name: 'C_abs', a: 'n_abs', x: 560, y: 360, value: 9000 },
    { id: 'e_q1', type: 'QSRC', name: L('Q_sonne', 'Q_sun'), a: 'n_abs', x: 640, y: 360, value: 1400 },
  ];
  return p;
}
