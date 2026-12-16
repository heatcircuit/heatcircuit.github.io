/**
 * Stoffwerte von Fluiden in Abhängigkeit der Temperatur (bei ca. 1 bar).
 * Tabellenwerte aus der Standardliteratur (Wärmeübertragungs-Lehrbücher,
 * Stoffwerttabellen für Luft und Wasser), gerundet; zwischen den
 * Stützstellen wird linear interpoliert.
 */

import { tk } from '../i18n';
export interface FluidProps {
  /** Dichte in kg/m³ */
  rho: number;
  /** spez. Wärmekapazität in J/(kg·K) */
  cp: number;
  /** Wärmeleitfähigkeit in W/(m·K) */
  lambda: number;
  /** kinematische Viskosität in m²/s */
  nu: number;
  /** Prandtl-Zahl */
  Pr: number;
  /** Volumenausdehnungskoeffizient in 1/K */
  beta: number;
}

export type FluidId = 'air' | 'water' | 'glycol40';

export interface FluidInfo {
  id: FluidId;
  label: string;
  /** Gültigkeitsbereich der Tabelle in °C */
  range: [number, number];
  note?: string;
}

// Luft, 1 atm: T in K, ρ, cp, ν·1e6, λ·1e3, Pr
const AIR: number[][] = [
  [250, 1.3947, 1006, 11.44, 22.3, 0.72],
  [300, 1.1614, 1007, 15.89, 26.3, 0.707],
  [350, 0.995, 1009, 20.92, 30.0, 0.7],
  [400, 0.8711, 1014, 26.41, 33.8, 0.69],
  [450, 0.774, 1021, 32.39, 37.3, 0.686],
  [500, 0.6964, 1030, 38.79, 40.7, 0.684],
  [600, 0.5804, 1051, 52.69, 46.9, 0.685],
];

// Wasser (flüssig): T in K, ρ, cp, μ·1e6 (Pa·s), λ·1e3, Pr, β·1e6
const WATER: number[][] = [
  [273.15, 1000, 4217, 1750, 569, 12.99, -68.05],
  [280, 1000, 4198, 1422, 582, 10.26, 46.04],
  [290, 999, 4184, 1080, 598, 7.56, 174.0],
  [300, 997, 4179, 855, 613, 5.83, 276.1],
  [310, 993, 4178, 695, 628, 4.62, 361.9],
  [320, 989, 4180, 577, 640, 3.77, 436.7],
  [330, 984, 4184, 489, 650, 3.15, 504.0],
  [340, 979, 4188, 420, 660, 2.66, 566.0],
  [350, 974, 4195, 365, 668, 2.29, 624.2],
  [360, 967, 4203, 324, 674, 2.02, 697.9],
  [370, 961, 4214, 289, 679, 1.8, 750.0],
];

export const FLUIDS: FluidInfo[] = [
  { id: 'air', label: tk('Luft'), range: [-23, 327] },
  { id: 'water', label: tk('Wasser'), range: [0, 97] },
  {
    id: 'glycol40',
    label: tk('Wasser-Propylenglykol 40 %'),
    range: [0, 80],
    note: tk('Richtwerte ohne Temperaturabhängigkeit; für genaue Rechnungen Herstellerdaten verwenden.'),
  },
];

function interpolate(table: number[][], T: number): number[] {
  const n = table.length;
  if (T <= table[0][0]) return table[0];
  if (T >= table[n - 1][0]) return table[n - 1];
  let i = 0;
  while (table[i + 1][0] < T) i++;
  const a = table[i];
  const b = table[i + 1];
  const f = (T - a[0]) / (b[0] - a[0]);
  return a.map((v, k) => v + f * (b[k] - v));
}

/**
 * Stoffwerte bei der Temperatur T (°C).
 * `outOfRange` = Temperatur liegt außerhalb der Tabelle (dann Randwerte).
 */
export function fluidProps(id: FluidId, T: number): FluidProps & { outOfRange: boolean } {
  const info = FLUIDS.find((f) => f.id === id)!;
  const outOfRange = T < info.range[0] || T > info.range[1];
  const TK = T + 273.15;
  if (id === 'air') {
    const [, rho, cp, nu, lambda, Pr] = interpolate(AIR, TK);
    // ideales Gas: β = 1/T
    return { rho, cp, nu: nu * 1e-6, lambda: lambda * 1e-3, Pr, beta: 1 / TK, outOfRange };
  }
  if (id === 'water') {
    const [, rho, cp, mu, lambda, Pr, beta] = interpolate(WATER, TK);
    return { rho, cp, nu: (mu * 1e-6) / rho, lambda: lambda * 1e-3, Pr, beta: beta * 1e-6, outOfRange };
  }
  // Propylenglykol 40 Vol.-% – Richtwerte um 20 °C
  return { rho: 1038, cp: 3740, nu: 4.0e-6, lambda: 0.4, Pr: 38, beta: 6.5e-4, outOfRange };
}

export function fluidLabel(id: FluidId): string {
  return FLUIDS.find((f) => f.id === id)?.label ?? id;
}
