/**
 * Datenmodell von HeatCircuit.
 *
 * Grundregeln:
 * - Alle Bauteile haben eine interne `id`, die sich nie ändert. Verbindungen
 *   verweisen auf diese ids, nicht auf Namen – Umbenennen bricht also nichts.
 * - Temperaturen werden in °C gespeichert und angezeigt; der Rechenkern
 *   rechnet intern in Kelvin.
 * - Koordinaten sind Zeichenflächen-Koordinaten (Pixel bei Zoom 100 %).
 */

import type { FittingConfig } from './fitting';
import { tk } from '../i18n';

export const FILE_FORMAT = 'heatcircuit';
export const FILE_VERSION = 1;

/** Bauteile mit zwei Anschlüssen (zwischen zwei Knoten). */
export type TwoTerminalType = 'COND' | 'CONV' | 'RAD' | 'FLOW';
/** Bauteile mit einem Anschluss (an einem Knoten, gegen Bezugspunkt). */
export type OneTerminalType = 'CAP' | 'TSRC' | 'QSRC';
export type ElementType = TwoTerminalType | OneTerminalType;

export const TWO_TERMINAL_TYPES: readonly TwoTerminalType[] = ['COND', 'CONV', 'RAD', 'FLOW'];
export const ONE_TERMINAL_TYPES: readonly OneTerminalType[] = ['CAP', 'TSRC', 'QSRC'];
export const ELEMENT_TYPES: readonly ElementType[] = [...TWO_TERMINAL_TYPES, ...ONE_TERMINAL_TYPES];

export type Rotation = 0 | 90;

export interface ThermalNode {
  id: string;
  name: string;
  x: number;
  y: number;
  /** Anfangstemperatur in °C (für dynamische Simulation). */
  T0: number;
}

/** Strahlung: linear (fester R) oder nichtlinear (aus ε, A, F berechnet). */
export interface RadiationParams {
  mode: 'linear' | 'nonlinear';
  /** Emissionsgrad Fläche 1 (0..1) */
  epsilon1?: number;
  /** Emissionsgrad Fläche 2 (0..1); fehlt = Fläche gegen große Umgebung */
  epsilon2?: number;
  /** Fläche 1 in m² */
  area1?: number;
  /** Fläche 2 in m² */
  area2?: number;
  /** Sichtfaktor F12 (0..1) */
  viewFactor?: number;
}

/** Wie ein Wert über den Formelrechner entstanden ist (Phase 5). */
export interface FormulaRef {
  /** id der Formel im Katalog (src/physics/formulas.ts) */
  kind: string;
  inputs: Record<string, number>;
  /** Auswahlfelder, z. B. { fluid: 'air' } */
  options?: Record<string, string>;
}

/** Fitting-Einstellungen eines Parameters (Phase 7). */
export interface FitSettings {
  enabled: boolean;
  min?: number;
  max?: number;
}

/**
 * Zeitverlauf als Funktion (Alternative zu einer Tabelle/Zeitreihe).
 * Zeiten in Sekunden, Werte in der Einheit des Bauteils.
 */
export type Profile =
  | { kind: 'step'; before: number; after: number; t: number }
  | { kind: 'ramp'; from: number; to: number; t0: number; t1: number }
  | { kind: 'sine'; mean: number; amplitude: number; period: number; phase: number };

/** Bauteiltypen, deren Wert zeitabhängig sein darf. */
export const TIME_DEPENDENT_TYPES: readonly ElementType[] = ['TSRC', 'QSRC', 'FLOW'];

interface ElementBase {
  id: string;
  name: string;
  /** Position des Symbolmittelpunkts. */
  x: number;
  y: number;
  /**
   * Kennwert; Einheit hängt vom Typ ab (siehe ELEMENT_INFO).
   * `null` = noch nicht eingegeben.
   */
  value: number | null;
  /** Optionale Zeitreihe (id aus Project.series) statt konstantem Wert. */
  series?: string | null;
  /** Optionaler Zeitverlauf als Funktion statt konstantem Wert. */
  profile?: Profile | null;
  formula?: FormulaRef | null;
  fit?: FitSettings | null;
}

export interface TwoTerminalElement extends ElementBase {
  type: TwoTerminalType;
  /** Knoten-id Anschluss a (bei FLOW: Eintritt). */
  a: string;
  /** Knoten-id Anschluss b (bei FLOW: Austritt). */
  b: string;
  rotation: Rotation;
  /** Nur für RAD. */
  rad?: RadiationParams | null;
}

export interface OneTerminalElement extends ElementBase {
  type: OneTerminalType;
  /** Knoten-id des Anschlusses. */
  a: string;
}

export type CircuitElement = TwoTerminalElement | OneTerminalElement;

export interface TimeSeries {
  id: string;
  name: string;
  unit: string;
  /** Zeitpunkte in Sekunden. */
  t: number[];
  v: number[];
  /** Bauteil-id, wenn die Zeitreihe zu genau einem Bauteil gehört (wird mit ihm gelöscht). */
  owner?: string;
}

export interface SimulationSettings {
  mode: 'steady' | 'transient';
  /** Endzeit in s */
  tEnd: number;
  /** Zeitschritt in s */
  dt: number;
  method: 'implicit_euler' | 'crank_nicolson';
  /** Anfangszustand: Anfangstemperaturen der Knoten oder stationäre Lösung bei t = 0. */
  initial: 'T0' | 'steady';
}

export interface ProjectMeta {
  title: string;
  description: string;
  /** ISO-Datum */
  created: string;
  /** ISO-Datum */
  modified: string;
}

export interface Project {
  format: typeof FILE_FORMAT;
  version: number;
  meta: ProjectMeta;
  nodes: ThermalNode[];
  elements: CircuitElement[];
  series: TimeSeries[];
  simulation: SimulationSettings;
  /** Messdaten und Einstellungen für die Parameteranpassung. */
  fitting: FittingConfig;
}

export function isTwoTerminal(e: CircuitElement): e is TwoTerminalElement {
  return (TWO_TERMINAL_TYPES as readonly string[]).includes(e.type);
}

export function isOneTerminal(e: CircuitElement): e is OneTerminalElement {
  return (ONE_TERMINAL_TYPES as readonly string[]).includes(e.type);
}

/** Anzeige-Informationen je Bauteiltyp. */
export const ELEMENT_INFO: Record<
  ElementType,
  { label: string; short: string; unit: string; quantity: string; namePrefix: string }
> = {
  COND: { label: tk('Wärmeleitung'), short: 'COND', unit: 'K/W', quantity: 'R', namePrefix: 'R' },
  CONV: { label: tk('Konvektion'), short: 'CONV', unit: 'K/W', quantity: 'R', namePrefix: 'R' },
  RAD: { label: tk('Strahlung'), short: 'RAD', unit: 'K/W', quantity: 'R', namePrefix: 'R' },
  FLOW: { label: tk('Fluidstrom'), short: 'FLOW', unit: 'W/K', quantity: 'ṁ·cₚ', namePrefix: 'F' },
  CAP: { label: tk('Wärmekapazität'), short: 'C', unit: 'J/K', quantity: 'C', namePrefix: 'C' },
  TSRC: { label: tk('Temperaturquelle'), short: 'T', unit: '°C', quantity: 'T', namePrefix: 'T' },
  QSRC: { label: tk('Wärmestromquelle'), short: 'Q', unit: 'W', quantity: 'Q̇', namePrefix: 'Q' },
};
