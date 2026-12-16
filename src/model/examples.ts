/**
 * Beispielprojekte. Alle Werte sind plausible Größenordnungen aus
 * Lehrbuchwerten, keine Messdaten. Wo sinnvoll, sind die Werte mit dem
 * Formelrechner hinterlegt (ƒx), damit man die Herleitung sieht.
 */
import { createEmptyProject } from './factory';
import { createSampleProject } from './sample';
import type { Project } from './types';
import { byLang as L, t, tk } from '../i18n';

export interface Example {
  id: string;
  title: string;
  description: string;
  create: () => Project;
}

/** Wert auf 6 gültige Stellen (wie beim Übernehmen aus dem Formelrechner). */
const r6 = (x: number) => Number(x.toPrecision(6));

/**
 * Außenwand 1 m²: 24 cm Kalksandstein, 14 cm EPS-Dämmung. Außen ein
 * Tagesgang der Lufttemperatur, innen 20 °C. Zeigt die Dämpfung und
 * Verzögerung durch die Speichermasse (dynamisch, 4 Tage).
 */
export function createWallProject(now = new Date()): Project {
  const p = createEmptyProject(t('Beispiel Außenwand'), now);
  p.meta.description = t(
    'Außenwand 1 m² aus 24 cm Kalksandstein mit 14 cm EPS-Dämmung. Außen schwankt die Lufttemperatur im Tagesgang (0 °C ± 6 K), innen sind es 20 °C. Die dynamische Rechnung zeigt, wie die Speichermasse die Schwankung dämpft.',
  );
  const y = 200;
  p.nodes = [
    { id: 'w_in', name: L('Innenraum', 'Indoor'), x: 100, y, T0: 20 },
    { id: 'w_si', name: L('Wand_innen', 'Wall_inside'), x: 260, y, T0: 15 },
    { id: 'w_ks', name: L('Mauerwerk', 'Masonry'), x: 420, y, T0: 15 },
    { id: 'w_md', name: L('Mauer_Dämmung', 'Masonry_Insulation'), x: 580, y, T0: 12 },
    { id: 'w_eps', name: L('Dämmung', 'Insulation'), x: 740, y, T0: 6 },
    { id: 'w_se', name: L('Wand_außen', 'Wall_outside'), x: 900, y, T0: 1 },
    { id: 'w_out', name: L('Außenluft', 'Outdoor_air'), x: 1060, y, T0: 0 },
  ];
  const ks = { L: 0.12, lambda: 0.99, A: 1 };
  const eps = { L: 0.07, lambda: 0.035, A: 1 };
  const two = { rotation: 0 as const };
  p.elements = [
    {
      id: 'w_rsi', type: 'CONV', name: 'R_si', a: 'w_in', b: 'w_si', x: 180, y, ...two, value: r6(1 / 7.7),
      formula: { kind: 'conv_h', inputs: { h: 7.7, A: 1 } },
    },
    {
      id: 'w_rks1', type: 'COND', name: L('R_KS_innen', 'R_brick_in'), a: 'w_si', b: 'w_ks', x: 340, y, ...two, value: r6(ks.L / (ks.lambda * ks.A)),
      formula: { kind: 'cond_wall', inputs: ks },
    },
    {
      id: 'w_rks2', type: 'COND', name: L('R_KS_außen', 'R_brick_out'), a: 'w_ks', b: 'w_md', x: 500, y, ...two, value: r6(ks.L / (ks.lambda * ks.A)),
      formula: { kind: 'cond_wall', inputs: ks },
    },
    {
      id: 'w_reps1', type: 'COND', name: L('R_EPS_innen', 'R_EPS_in'), a: 'w_md', b: 'w_eps', x: 660, y, ...two, value: r6(eps.L / (eps.lambda * eps.A)),
      formula: { kind: 'cond_wall', inputs: eps },
    },
    {
      id: 'w_reps2', type: 'COND', name: L('R_EPS_außen', 'R_EPS_out'), a: 'w_eps', b: 'w_se', x: 820, y, ...two, value: r6(eps.L / (eps.lambda * eps.A)),
      formula: { kind: 'cond_wall', inputs: eps },
    },
    {
      id: 'w_rse', type: 'CONV', name: 'R_se', a: 'w_se', b: 'w_out', x: 980, y, ...two, value: r6(1 / 25),
      formula: { kind: 'conv_h', inputs: { h: 25, A: 1 } },
    },
    {
      id: 'w_cks', type: 'CAP', name: L('C_Mauerwerk', 'C_masonry'), a: 'w_ks', x: 420, y: y + 100, value: 1800 * 1 * 0.24 * 1000,
      formula: { kind: 'cap_layer', inputs: { rho: 1800, A: 1, d: 0.24, c: 1000 } },
    },
    {
      id: 'w_ceps', type: 'CAP', name: L('C_Dämmung', 'C_insulation'), a: 'w_eps', x: 740, y: y + 100, value: 20 * 1 * 0.14 * 1500,
      formula: { kind: 'cap_layer', inputs: { rho: 20, A: 1, d: 0.14, c: 1500 } },
    },
    { id: 'w_tin', type: 'TSRC', name: L('T_innen', 'T_indoor'), a: 'w_in', x: 100, y: y + 100, value: 20 },
    {
      id: 'w_tout', type: 'TSRC', name: L('T_außen', 'T_outdoor'), a: 'w_out', x: 1060, y: y + 100, value: 0,
      // Minimum gegen 3 Uhr, Maximum gegen 15 Uhr
      profile: { kind: 'sine', mean: 0, amplitude: 6, period: 86400, phase: 32400 },
    },
  ];
  p.simulation = { mode: 'transient', tEnd: 4 * 86400, dt: 600, method: 'crank_nicolson', initial: 'steady' };
  return p;
}

/**
 * Leistungshalbleiter (25 W) auf Aluminium-Kühlkörper: Sperrschicht →
 * Gehäuse → Wärmeleitpaste → Kühlkörper → Luft (Konvektion + Strahlung).
 * Eingeschaltet ab t = 0, Aufheizen über eine Stunde.
 */
export function createHeatsinkProject(now = new Date()): Project {
  const p = createEmptyProject(t('Beispiel Kühlkörper'), now);
  p.meta.description = t(
    'Leistungshalbleiter mit 25 W auf einem Aluminium-Kühlkörper. Ab t = 0 wird eingeschaltet; die dynamische Rechnung zeigt das Aufheizen von Sperrschicht, Gehäuse und Kühlkörper. Stationär ergibt sich die Sperrschichttemperatur.',
  );
  const y = 200;
  p.nodes = [
    { id: 'k_j', name: L('Sperrschicht', 'Junction'), x: 160, y, T0: 25 },
    { id: 'k_c', name: L('Gehäuse', 'Case'), x: 360, y, T0: 25 },
    { id: 'k_s', name: L('Kühlkörper', 'Heat_sink'), x: 560, y, T0: 25 },
    { id: 'k_a', name: L('Umgebung', 'Ambient'), x: 800, y, T0: 25 },
  ];
  const tim = { L: 0.0001, lambda: 3, A: 0.0004 };
  p.elements = [
    { id: 'k_rjc', type: 'COND', name: 'R_jc', a: 'k_j', b: 'k_c', x: 260, y, rotation: 0, value: 0.8 },
    {
      id: 'k_rtim', type: 'COND', name: L('R_Paste', 'R_paste'), a: 'k_c', b: 'k_s', x: 460, y, rotation: 0, value: r6(tim.L / (tim.lambda * tim.A)),
      formula: { kind: 'cond_wall', inputs: tim },
    },
    {
      id: 'k_rconv', type: 'CONV', name: L('R_Konvektion', 'R_convection'), a: 'k_s', b: 'k_a', x: 680, y: y - 60, rotation: 0, value: r6(1 / (12 * 0.06)),
      formula: { kind: 'conv_h', inputs: { h: 12, A: 0.06 } },
    },
    {
      id: 'k_rrad', type: 'RAD', name: L('R_Strahlung', 'R_radiation'), a: 'k_s', b: 'k_a', x: 680, y: y + 60, rotation: 0, value: 2.4,
      rad: { mode: 'linear' },
    },
    {
      id: 'k_cj', type: 'CAP', name: L('C_Chip', 'C_chip'), a: 'k_j', x: 160, y: y + 100, value: r6(0.002 * 700),
      formula: { kind: 'cap_mass', inputs: { m: 0.002, c: 700 } },
    },
    {
      id: 'k_cc', type: 'CAP', name: L('C_Gehäuse', 'C_case'), a: 'k_c', x: 360, y: y + 100, value: r6(0.01 * 385),
      formula: { kind: 'cap_mass', inputs: { m: 0.01, c: 385 } },
    },
    {
      id: 'k_cs', type: 'CAP', name: L('C_Kühlkörper', 'C_heat_sink'), a: 'k_s', x: 560, y: y + 100, value: r6(0.2 * 900),
      formula: { kind: 'cap_mass', inputs: { m: 0.2, c: 900 } },
    },
    {
      id: 'k_q', type: 'QSRC', name: L('P_Verlust', 'P_loss'), a: 'k_j', x: 80, y: y + 100, value: 25,
    },
    { id: 'k_ta', type: 'TSRC', name: L('T_Umgebung', 'T_ambient'), a: 'k_a', x: 800, y: y + 100, value: 25 },
  ];
  p.simulation = { mode: 'transient', tEnd: 3600, dt: 1, method: 'implicit_euler', initial: 'T0' };
  return p;
}

export const EXAMPLES: Example[] = [
  {
    id: 'kollektor',
    title: tk('Flachkollektor'),
    description: tk('Glas, Absorber, Wärmeträger; stationär, mit Beispiel-Messdaten fürs Fitting'),
    create: () => createSampleProject(),
  },
  {
    id: 'wand',
    title: tk('Außenwand'),
    description: tk('Mauerwerk mit Dämmung im Tagesgang; dynamisch über 4 Tage'),
    create: () => createWallProject(),
  },
  {
    id: 'kuehlkoerper',
    title: tk('Kühlkörper'),
    description: tk('Leistungshalbleiter 25 W; Aufheizen nach dem Einschalten'),
    create: () => createHeatsinkProject(),
  },
];
