/**
 * Formelkatalog des Formelrechners. Jede Formel kennt ihre Eingabegrößen
 * (mit Einheit, Prüfung und Vorgabewert) und berechnet daraus den Kennwert des
 * Bauteils sowie lesbare Zwischenergebnisse.
 */
import type { ElementType, RadiationParams } from '../model/types';
import { fluidLabel, fluidProps, type FluidId } from './fluids';
import { t, tk, tr } from '../i18n';

export const SIGMA = 5.670374419e-8;
const G = 9.81;

export type InputKind = 'positive' | 'fraction' | 'nonneg' | 'any';

export interface FormulaInput {
  key: string;
  /** Formelzeichen, z. B. "λ" */
  symbol: string;
  label: string;
  unit: string;
  kind: InputKind;
  default: number;
  /** Wert kann aus der Materialbibliothek kommen */
  material?: 'lambda' | 'rho' | 'c';
  /** Vorbelegung mit der Anfangstemperatur des ersten (a) oder zweiten (b) Knotens */
  nodeTemperature?: 'a' | 'b';
}

export interface FormulaOption {
  key: string;
  label: string;
  choices: { value: string; label: string }[];
  default: string;
}

export interface Step {
  label: string;
  value: number;
  unit: string;
}

export interface FormulaResult {
  value: number;
  steps: Step[];
  warnings: string[];
}

export interface Formula {
  id: string;
  label: string;
  types: ElementType[];
  /** Formel in lesbarer Form */
  text: string;
  inputs: FormulaInput[];
  options?: FormulaOption[];
  compute: (x: Record<string, number>, o: Record<string, string>) => FormulaResult | { error: string };
  /** Nur RAD: Parameter für die exakte nichtlineare Rechnung */
  radiation?: (x: Record<string, number>) => RadiationParams;
}

const FLUID_OPTION: FormulaOption = {
  key: 'fluid',
  label: tk('Fluid'),
  choices: [
    { value: 'air', label: tk('Luft') },
    { value: 'water', label: tk('Wasser') },
  ],
  default: 'air',
};

function propsWithWarning(fluid: FluidId, T: number, warnings: string[]) {
  const p = fluidProps(fluid, T);
  if (p.outOfRange) warnings.push(t('Stoffwerte für {fluid} bei {T} °C außerhalb der Tabelle – Randwerte verwendet.', { fluid: tr(fluidLabel(fluid)), T: T.toFixed(0) }));
  return p;
}

const ok = (value: number, steps: Step[] = [], warnings: string[] = []): FormulaResult => ({ value, steps, warnings });

/** Freie Konvektion: Rayleigh-Zahl */
function rayleigh(beta: number, dT: number, L: number, nu: number, Pr: number) {
  return (G * beta * Math.abs(dT) * L ** 3 * Pr) / (nu * nu);
}

export const FORMULAS: Formula[] = [
  // ---------- Wärmeleitung ----------
  {
    id: 'cond_wall',
    label: tk('Ebene Wand'),
    types: ['COND'],
    text: tk('R = L / (λ · A)'),
    inputs: [
      { key: 'L', symbol: 'L', label: tk('Dicke'), unit: 'm', kind: 'positive', default: 0.01 },
      { key: 'lambda', symbol: 'λ', label: tk('Wärmeleitfähigkeit'), unit: 'W/(m·K)', kind: 'positive', default: 1, material: 'lambda' },
      { key: 'A', symbol: 'A', label: tk('Fläche'), unit: 'm²', kind: 'positive', default: 1 },
    ],
    compute: ({ L, lambda, A }) => ok(L / (lambda * A)),
  },
  {
    id: 'cond_cylinder',
    label: tk('Zylinderschale (Rohrwand, Dämmung)'),
    types: ['COND'],
    text: tk('R = ln(r₂ / r₁) / (2π · λ · l)'),
    inputs: [
      { key: 'r1', symbol: 'r₁', label: tk('Innenradius'), unit: 'm', kind: 'positive', default: 0.01 },
      { key: 'r2', symbol: 'r₂', label: tk('Außenradius'), unit: 'm', kind: 'positive', default: 0.03 },
      { key: 'lambda', symbol: 'λ', label: tk('Wärmeleitfähigkeit'), unit: 'W/(m·K)', kind: 'positive', default: 0.035, material: 'lambda' },
      { key: 'l', symbol: 'l', label: tk('Länge'), unit: 'm', kind: 'positive', default: 1 },
    ],
    compute: ({ r1, r2, lambda, l }) =>
      r2 > r1 ? ok(Math.log(r2 / r1) / (2 * Math.PI * lambda * l)) : { error: t('Außenradius muss größer als Innenradius sein') },
  },
  {
    id: 'cond_sphere',
    label: tk('Kugelschale'),
    types: ['COND'],
    text: tk('R = (1/r₁ − 1/r₂) / (4π · λ)'),
    inputs: [
      { key: 'r1', symbol: 'r₁', label: tk('Innenradius'), unit: 'm', kind: 'positive', default: 0.05 },
      { key: 'r2', symbol: 'r₂', label: tk('Außenradius'), unit: 'm', kind: 'positive', default: 0.1 },
      { key: 'lambda', symbol: 'λ', label: tk('Wärmeleitfähigkeit'), unit: 'W/(m·K)', kind: 'positive', default: 0.035, material: 'lambda' },
    ],
    compute: ({ r1, r2, lambda }) =>
      r2 > r1 ? ok((1 / r1 - 1 / r2) / (4 * Math.PI * lambda)) : { error: t('Außenradius muss größer als Innenradius sein') },
  },
  {
    id: 'cond_contact',
    label: tk('Kontaktwiderstand'),
    types: ['COND'],
    text: tk('R = R″ / A'),
    inputs: [
      { key: 'Rpp', symbol: 'R″', label: tk('flächenbezogener Kontaktwiderstand'), unit: 'm²·K/W', kind: 'positive', default: 1e-4 },
      { key: 'A', symbol: 'A', label: tk('Kontaktfläche'), unit: 'm²', kind: 'positive', default: 0.01 },
    ],
    compute: ({ Rpp, A }) => ok(Rpp / A),
  },

  // ---------- Konvektion ----------
  {
    id: 'conv_h',
    label: tk('Wärmeübergangskoeffizient bekannt'),
    types: ['CONV'],
    text: tk('R = 1 / (h · A)'),
    inputs: [
      { key: 'h', symbol: 'h', label: tk('Wärmeübergangskoeffizient'), unit: 'W/(m²·K)', kind: 'positive', default: 10 },
      { key: 'A', symbol: 'A', label: tk('Fläche'), unit: 'm²', kind: 'positive', default: 1 },
    ],
    compute: ({ h, A }) => ok(1 / (h * A)),
  },
  {
    id: 'conv_wind',
    label: tk('Außenfläche mit Wind (Näherung)'),
    types: ['CONV'],
    text: tk('h = 5,7 + 3,8 · v;  R = 1 / (h · A)'),
    inputs: [
      { key: 'v', symbol: 'v', label: tk('Windgeschwindigkeit'), unit: 'm/s', kind: 'nonneg', default: 2 },
      { key: 'A', symbol: 'A', label: tk('Fläche'), unit: 'm²', kind: 'positive', default: 1 },
    ],
    compute: ({ v, A }) => {
      const h = 5.7 + 3.8 * v;
      const w = v > 7 ? [t('Näherung gilt etwa bis 7 m/s.')] : [];
      return ok(1 / (h * A), [{ label: 'h', value: h, unit: 'W/(m²·K)' }], w);
    },
  },
  {
    id: 'conv_forced_plate',
    label: tk('Erzwungene Konvektion, ebene Platte (längs angeströmt)'),
    types: ['CONV'],
    text: tk('Re = u·L/ν;  laminar: Nu = 0,664·Re^½·Pr^⅓;  turbulent: Nu = (0,037·Re^0,8 − 871)·Pr^⅓;  h = Nu·λ/L'),
    options: [FLUID_OPTION],
    inputs: [
      { key: 'u', symbol: 'u', label: tk('Anströmgeschwindigkeit'), unit: 'm/s', kind: 'positive', default: 2 },
      { key: 'L', symbol: 'L', label: tk('Länge in Strömungsrichtung'), unit: 'm', kind: 'positive', default: 1 },
      { key: 'A', symbol: 'A', label: tk('Fläche'), unit: 'm²', kind: 'positive', default: 1 },
      { key: 'Ts', symbol: 'T_W', label: tk('Wandtemperatur'), unit: '°C', kind: 'any', default: 40, nodeTemperature: 'a' },
      { key: 'Tf', symbol: 'T_∞', label: tk('Fluidtemperatur'), unit: '°C', kind: 'any', default: 20, nodeTemperature: 'b' },
    ],
    compute: ({ u, L, A, Ts, Tf }, { fluid }) => {
      const warnings: string[] = [];
      const Tm = (Ts + Tf) / 2;
      const p = propsWithWarning(fluid as FluidId, Tm, warnings);
      const Re = (u * L) / p.nu;
      const Pr3 = Math.cbrt(p.Pr);
      const Recrit = 5e5;
      let Nu: number;
      if (Re <= Recrit) Nu = 0.664 * Math.sqrt(Re) * Pr3;
      else Nu = (0.037 * Re ** 0.8 - 871) * Pr3;
      if (Re > 1e8) warnings.push(t('Re > 10⁸: außerhalb des üblichen Gültigkeitsbereichs.'));
      if (p.Pr < 0.6 || p.Pr > 60) warnings.push(t('Pr außerhalb 0,6 … 60: Korrelation nur eingeschränkt gültig.'));
      const h = (Nu * p.lambda) / L;
      return ok(
        1 / (h * A),
        [
          { label: tk('T_m (Filmtemperatur)'), value: Tm, unit: '°C' },
          { label: 'ν', value: p.nu, unit: 'm²/s' },
          { label: 'Pr', value: p.Pr, unit: '' },
          { label: Re <= Recrit ? 'Re (laminar)' : 'Re (laminar/turbulent)', value: Re, unit: '' },
          { label: 'Nu', value: Nu, unit: '' },
          { label: 'h', value: h, unit: 'W/(m²·K)' },
        ],
        warnings,
      );
    },
  },
  {
    id: 'conv_free_vertical',
    label: tk('Freie Konvektion, senkrechte oder geneigte Platte'),
    types: ['CONV'],
    text: tk('Ra = g·β·|ΔT|·H³·Pr/ν² (g·cos θ bei Neigung);  Nu = {0,825 + 0,387·Ra^⅙ / [1 + (0,492/Pr)^(9/16)]^(8/27)}²  (Churchill/Chu);  h = Nu·λ/H'),
    options: [FLUID_OPTION],
    inputs: [
      { key: 'H', symbol: 'H', label: tk('Höhe (Länge in Neigungsrichtung)'), unit: 'm', kind: 'positive', default: 1 },
      { key: 'A', symbol: 'A', label: tk('Fläche'), unit: 'm²', kind: 'positive', default: 1 },
      { key: 'theta', symbol: 'θ', label: tk('Neigung gegen die Senkrechte (0 … 60°)'), unit: '°', kind: 'nonneg', default: 0 },
      { key: 'Ts', symbol: 'T_W', label: tk('Wandtemperatur'), unit: '°C', kind: 'any', default: 40, nodeTemperature: 'a' },
      { key: 'Tf', symbol: 'T_∞', label: tk('Fluidtemperatur'), unit: '°C', kind: 'any', default: 20, nodeTemperature: 'b' },
    ],
    compute: ({ H, A, theta, Ts, Tf }, { fluid }) => {
      const warnings: string[] = [];
      if (theta > 60) return { error: t('Neigung über 60°: Korrelation für waagerechte Platte verwenden') };
      if (Ts === Tf) return { error: t('Wand- und Fluidtemperatur sind gleich – keine freie Konvektion') };
      const Tm = (Ts + Tf) / 2;
      const p = propsWithWarning(fluid as FluidId, Tm, warnings);
      const Ra = rayleigh(p.beta, Ts - Tf, H, p.nu, p.Pr) * Math.cos((theta * Math.PI) / 180);
      const Nu = (0.825 + (0.387 * Ra ** (1 / 6)) / (1 + (0.492 / p.Pr) ** (9 / 16)) ** (8 / 27)) ** 2;
      if (Ra > 1e12) warnings.push(t('Ra > 10¹²: außerhalb des Gültigkeitsbereichs.'));
      const h = (Nu * p.lambda) / H;
      return ok(
        1 / (h * A),
        [
          { label: tk('T_m (Filmtemperatur)'), value: Tm, unit: '°C' },
          { label: 'β', value: p.beta, unit: '1/K' },
          { label: 'Pr', value: p.Pr, unit: '' },
          { label: 'Ra', value: Ra, unit: '' },
          { label: 'Nu', value: Nu, unit: '' },
          { label: 'h', value: h, unit: 'W/(m²·K)' },
        ],
        warnings,
      );
    },
  },
  {
    id: 'conv_free_horizontal',
    label: tk('Freie Konvektion, waagerechte Platte'),
    types: ['CONV'],
    text: tk('L = A/P;  Ra = g·β·|ΔT|·L³·Pr/ν²;  warme Seite oben bzw. kalte unten: Nu = 0,54·Ra^¼ (Ra ≤ 10⁷), 0,15·Ra^⅓ (bis 10¹¹);  sonst Nu = 0,52·Ra^⅕;  h = Nu·λ/L'),
    options: [
      FLUID_OPTION,
      {
        key: 'facing',
        label: tk('Fläche zeigt nach'),
        choices: [
          { value: 'up', label: tk('oben') },
          { value: 'down', label: tk('unten') },
        ],
        default: 'up',
      },
    ],
    inputs: [
      { key: 'A', symbol: 'A', label: tk('Fläche'), unit: 'm²', kind: 'positive', default: 1 },
      { key: 'P', symbol: 'P', label: tk('Umfang'), unit: 'm', kind: 'positive', default: 4 },
      { key: 'Ts', symbol: 'T_W', label: tk('Wandtemperatur'), unit: '°C', kind: 'any', default: 40, nodeTemperature: 'a' },
      { key: 'Tf', symbol: 'T_∞', label: tk('Fluidtemperatur'), unit: '°C', kind: 'any', default: 20, nodeTemperature: 'b' },
    ],
    compute: ({ A, P, Ts, Tf }, { fluid, facing }) => {
      const warnings: string[] = [];
      if (Ts === Tf) return { error: t('Wand- und Fluidtemperatur sind gleich – keine freie Konvektion') };
      const L = A / P;
      const Tm = (Ts + Tf) / 2;
      const p = propsWithWarning(fluid as FluidId, Tm, warnings);
      const Ra = rayleigh(p.beta, Ts - Tf, L, p.nu, p.Pr);
      // Auftrieb weg von der Fläche: warme Fläche oben oder kalte Fläche unten
      const unstable = (Ts > Tf) === (facing === 'up');
      let Nu: number;
      let regime: string;
      if (unstable) {
        if (Ra <= 1e7) {
          Nu = 0.54 * Ra ** 0.25;
          regime = t('warme Seite oben, laminar');
          if (Ra < 1e4) warnings.push(t('Ra < 10⁴: unterhalb des Gültigkeitsbereichs.'));
        } else {
          Nu = 0.15 * Math.cbrt(Ra);
          regime = t('warme Seite oben, turbulent');
          if (Ra > 1e11) warnings.push(t('Ra > 10¹¹: außerhalb des Gültigkeitsbereichs.'));
        }
      } else {
        Nu = 0.52 * Ra ** 0.2;
        regime = t('warme Seite unten (stabil geschichtet)');
        if (Ra < 1e4 || Ra > 1e9) warnings.push(t('Ra außerhalb 10⁴ … 10⁹: Korrelation nur eingeschränkt gültig.'));
      }
      const h = (Nu * p.lambda) / L;
      return ok(
        1 / (h * A),
        [
          { label: 'L = A/P', value: L, unit: 'm' },
          { label: tk('T_m (Filmtemperatur)'), value: Tm, unit: '°C' },
          { label: `Ra (${regime})`, value: Ra, unit: '' },
          { label: 'Nu', value: Nu, unit: '' },
          { label: 'h', value: h, unit: 'W/(m²·K)' },
        ],
        warnings,
      );
    },
  },

  // ---------- Strahlung ----------
  {
    id: 'rad_two_surfaces',
    label: tk('Strahlungsaustausch zweier Flächen (linearisiert)'),
    types: ['RAD'],
    text: tk('R = [(1−ε₁)/(ε₁A₁) + 1/(A₁F₁₂) + (1−ε₂)/(ε₂A₂)] / [σ·(T₁² + T₂²)·(T₁ + T₂)]  (T in K)'),
    inputs: [
      { key: 'e1', symbol: 'ε₁', label: tk('Emissionsgrad Fläche 1'), unit: '–', kind: 'fraction', default: 0.9 },
      { key: 'A1', symbol: 'A₁', label: tk('Fläche 1'), unit: 'm²', kind: 'positive', default: 1 },
      { key: 'F12', symbol: 'F₁₂', label: tk('Sichtfaktor 1 → 2'), unit: '–', kind: 'fraction', default: 1 },
      { key: 'e2', symbol: 'ε₂', label: tk('Emissionsgrad Fläche 2'), unit: '–', kind: 'fraction', default: 0.9 },
      { key: 'A2', symbol: 'A₂', label: tk('Fläche 2'), unit: 'm²', kind: 'positive', default: 1 },
      { key: 'T1', symbol: 'T₁', label: tk('Temperatur Fläche 1 (Schätzwert)'), unit: '°C', kind: 'any', default: 40, nodeTemperature: 'a' },
      { key: 'T2', symbol: 'T₂', label: tk('Temperatur Fläche 2 (Schätzwert)'), unit: '°C', kind: 'any', default: 20, nodeTemperature: 'b' },
    ],
    compute: ({ e1, A1, F12, e2, A2, T1, T2 }) => {
      const a = T1 + 273.15;
      const b = T2 + 273.15;
      if (!(a > 0 && b > 0)) return { error: t('Temperaturen müssen über dem absoluten Nullpunkt liegen') };
      const space = (1 - e1) / (e1 * A1) + 1 / (A1 * F12) + (1 - e2) / (e2 * A2);
      const hr = SIGMA * (a * a + b * b) * (a + b);
      return ok(space / hr, [
        { label: tk('Geometrie-/Oberflächenanteil'), value: space, unit: '1/m²' },
        { label: 'h_r = σ·(T₁²+T₂²)(T₁+T₂)', value: hr, unit: 'W/(m²·K)' },
      ]);
    },
    radiation: ({ e1, A1, F12, e2, A2 }) => ({ mode: 'nonlinear', epsilon1: e1, area1: A1, viewFactor: F12, epsilon2: e2, area2: A2 }),
  },
  {
    id: 'rad_environment',
    label: tk('Fläche gegen große Umgebung / Himmel (linearisiert)'),
    types: ['RAD'],
    text: tk('R = 1 / [ε·σ·A·(T₁² + T₂²)·(T₁ + T₂)]  (T in K)'),
    inputs: [
      { key: 'e', symbol: 'ε', label: tk('Emissionsgrad'), unit: '–', kind: 'fraction', default: 0.9 },
      { key: 'A', symbol: 'A', label: tk('Fläche'), unit: 'm²', kind: 'positive', default: 1 },
      { key: 'T1', symbol: 'T₁', label: tk('Flächentemperatur (Schätzwert)'), unit: '°C', kind: 'any', default: 30, nodeTemperature: 'a' },
      { key: 'T2', symbol: 'T₂', label: tk('Umgebungs-/Himmelstemperatur'), unit: '°C', kind: 'any', default: 5, nodeTemperature: 'b' },
    ],
    compute: ({ e, A, T1, T2 }) => {
      const a = T1 + 273.15;
      const b = T2 + 273.15;
      if (!(a > 0 && b > 0)) return { error: t('Temperaturen müssen über dem absoluten Nullpunkt liegen') };
      const hr = SIGMA * (a * a + b * b) * (a + b);
      return ok(1 / (e * A * hr), [
        { label: 'h_r = σ·(T₁²+T₂²)(T₁+T₂)', value: hr, unit: 'W/(m²·K)' },
        { label: 'ε·h_r', value: e * hr, unit: 'W/(m²·K)' },
      ]);
    },
    radiation: ({ e, A }) => ({ mode: 'nonlinear', epsilon1: e, area1: A }),
  },

  // ---------- Wärmekapazität ----------
  {
    id: 'cap_volume',
    label: tk('Aus Volumen und Material'),
    types: ['CAP'],
    text: tk('C = ρ · V · c'),
    inputs: [
      { key: 'rho', symbol: 'ρ', label: tk('Dichte'), unit: 'kg/m³', kind: 'positive', default: 2700, material: 'rho' },
      { key: 'V', symbol: 'V', label: tk('Volumen'), unit: 'm³', kind: 'positive', default: 0.001 },
      { key: 'c', symbol: 'c', label: tk('spez. Wärmekapazität'), unit: 'J/(kg·K)', kind: 'positive', default: 900, material: 'c' },
    ],
    compute: ({ rho, V, c }) => ok(rho * V * c, [{ label: 'm = ρ·V', value: rho * V, unit: 'kg' }]),
  },
  {
    id: 'cap_layer',
    label: tk('Schicht (Fläche × Dicke)'),
    types: ['CAP'],
    text: tk('C = ρ · A · d · c'),
    inputs: [
      { key: 'rho', symbol: 'ρ', label: tk('Dichte'), unit: 'kg/m³', kind: 'positive', default: 2500, material: 'rho' },
      { key: 'A', symbol: 'A', label: tk('Fläche'), unit: 'm²', kind: 'positive', default: 1 },
      { key: 'd', symbol: 'd', label: tk('Dicke'), unit: 'm', kind: 'positive', default: 0.004 },
      { key: 'c', symbol: 'c', label: tk('spez. Wärmekapazität'), unit: 'J/(kg·K)', kind: 'positive', default: 750, material: 'c' },
    ],
    compute: ({ rho, A, d, c }) => ok(rho * A * d * c, [{ label: 'm = ρ·A·d', value: rho * A * d, unit: 'kg' }]),
  },
  {
    id: 'cap_mass',
    label: tk('Aus Masse'),
    types: ['CAP'],
    text: tk('C = m · c'),
    inputs: [
      { key: 'm', symbol: 'm', label: tk('Masse'), unit: 'kg', kind: 'positive', default: 1 },
      { key: 'c', symbol: 'c', label: tk('spez. Wärmekapazität'), unit: 'J/(kg·K)', kind: 'positive', default: 900, material: 'c' },
    ],
    compute: ({ m, c }) => ok(m * c),
  },

  // ---------- Fluidstrom ----------
  {
    id: 'flow_volume',
    label: tk('Aus Volumenstrom'),
    types: ['FLOW'],
    text: tk('ṁ·cₚ = ρ · V̇ · cₚ  (V̇ in l/min → m³/s: ÷ 60 000)'),
    options: [
      {
        key: 'fluid',
        label: tk('Fluid'),
        choices: [
          { value: 'water', label: tk('Wasser') },
          { value: 'glycol40', label: tk('Wasser-Propylenglykol 40 %') },
          { value: 'air', label: tk('Luft') },
        ],
        default: 'water',
      },
    ],
    inputs: [
      { key: 'Vdot', symbol: 'V̇', label: tk('Volumenstrom'), unit: 'l/min', kind: 'positive', default: 2 },
      { key: 'T', symbol: 'T', label: tk('mittlere Fluidtemperatur'), unit: '°C', kind: 'any', default: 40, nodeTemperature: 'a' },
    ],
    compute: ({ Vdot, T }, { fluid }) => {
      const warnings: string[] = [];
      const p = propsWithWarning(fluid as FluidId, T, warnings);
      if (fluid === 'glycol40') warnings.push(t('Glykolgemisch: Richtwerte ohne Temperaturabhängigkeit.'));
      const mdot = (p.rho * Vdot) / 60000;
      return ok(
        mdot * p.cp,
        [
          { label: 'ρ', value: p.rho, unit: 'kg/m³' },
          { label: 'cₚ', value: p.cp, unit: 'J/(kg·K)' },
          { label: 'ṁ', value: mdot, unit: 'kg/s' },
        ],
        warnings,
      );
    },
  },
  {
    id: 'flow_mass',
    label: tk('Aus Massenstrom'),
    types: ['FLOW'],
    text: tk('ṁ·cₚ'),
    inputs: [
      { key: 'mdot', symbol: 'ṁ', label: tk('Massenstrom'), unit: 'kg/s', kind: 'positive', default: 0.03 },
      { key: 'cp', symbol: 'cₚ', label: tk('spez. Wärmekapazität'), unit: 'J/(kg·K)', kind: 'positive', default: 4180 },
    ],
    compute: ({ mdot, cp }) => ok(mdot * cp),
  },

  // ---------- Quellen ----------
  {
    id: 'qsrc_irradiance',
    label: tk('Absorbierte Einstrahlung'),
    types: ['QSRC'],
    text: tk('Q̇ = τ · α · G · A'),
    inputs: [
      { key: 'tau', symbol: 'τ', label: tk('Transmissionsgrad Abdeckung (1 = keine)'), unit: '–', kind: 'fraction', default: 1 },
      { key: 'alpha', symbol: 'α', label: tk('Absorptionsgrad'), unit: '–', kind: 'fraction', default: 0.95 },
      { key: 'G', symbol: 'G', label: tk('Globalstrahlung'), unit: 'W/m²', kind: 'nonneg', default: 800 },
      { key: 'A', symbol: 'A', label: tk('Fläche'), unit: 'm²', kind: 'positive', default: 2 },
    ],
    compute: ({ tau, alpha, G, A }) => ok(tau * alpha * G * A),
  },
  {
    id: 'qsrc_electric',
    label: tk('Elektrische Verlustleistung'),
    types: ['QSRC'],
    text: tk('Q̇ = U · I'),
    inputs: [
      { key: 'U', symbol: 'U', label: tk('Spannung'), unit: 'V', kind: 'nonneg', default: 12 },
      { key: 'I', symbol: 'I', label: tk('Strom'), unit: 'A', kind: 'nonneg', default: 1 },
    ],
    compute: ({ U, I }) => ok(U * I),
  },
  {
    id: 'tsrc_sky',
    label: tk('Himmelstemperatur (Swinbank)'),
    types: ['TSRC'],
    text: tk('T_Himmel = 0,0552 · T_Luft^1,5  (T in K)'),
    inputs: [{ key: 'Tamb', symbol: 'T_Luft', label: tk('Lufttemperatur'), unit: '°C', kind: 'any', default: 20 }],
    compute: ({ Tamb }) => {
      const T = Tamb + 273.15;
      if (!(T > 0)) return { error: t('Temperatur unter dem absoluten Nullpunkt') };
      return ok(0.0552 * T ** 1.5 - 273.15, [], ['Näherung für klaren Himmel.']);
    },
  },
];

export function formulasFor(type: ElementType): Formula[] {
  return FORMULAS.filter((f) => f.types.includes(type));
}

export function findFormula(id: string): Formula | undefined {
  return FORMULAS.find((f) => f.id === id);
}

/** Prüft eine Eingabe; gibt Fehlermeldung oder null zurück. */
export function checkInput(kind: InputKind, v: number): string | null {
  if (!Number.isFinite(v)) return t('Keine gültige Zahl');
  if (kind === 'positive' && !(v > 0)) return t('Muss größer als 0 sein');
  if (kind === 'nonneg' && v < 0) return t('Darf nicht negativ sein');
  if (kind === 'fraction' && !(v > 0 && v <= 1)) return t('Muss zwischen 0 und 1 liegen');
  return null;
}

/**
 * Berechnet eine Formel mit vollständiger Prüfung aller Eingaben.
 * Fehlende Eingaben → Fehler.
 */
export function evaluateFormula(
  f: Formula,
  inputs: Record<string, number | null | undefined>,
  options: Record<string, string> = {},
): FormulaResult | { error: string } {
  const x: Record<string, number> = {};
  for (const inp of f.inputs) {
    const v = inputs[inp.key];
    if (v === null || v === undefined) return { error: t('{symbol} ({label}) fehlt', { symbol: inp.symbol, label: tr(inp.label) }) };
    const err = checkInput(inp.kind, v);
    if (err) return { error: `${inp.symbol}: ${err}` };
    x[inp.key] = v;
  }
  const o: Record<string, string> = {};
  for (const opt of f.options ?? []) o[opt.key] = options[opt.key] ?? opt.default;
  const r = f.compute(x, o);
  if ('error' in r) return r;
  if (!Number.isFinite(r.value) || (f.types[0] !== 'TSRC' && f.types[0] !== 'QSRC' && !(r.value > 0))) {
    return { error: t('Ergebnis ist nicht sinnvoll – Eingaben prüfen') };
  }
  return r;
}
