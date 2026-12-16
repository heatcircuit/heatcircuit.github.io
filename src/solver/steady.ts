/**
 * Stationäre Lösung: G·T = b.
 * Mit nichtlinearer Strahlung wird iteriert (Picard): Leitwerte mit den
 * aktuellen Temperaturen berechnen, lösen, wiederholen bis zur Konvergenz.
 */
import type { Project } from '../model/types';
import { luDecompose, luSolve, SingularMatrixError, type Matrix } from './linalg';
import { assemble, buildNetwork, KELVIN, setTime, SIGMA, type Network, type SimIssue } from './network';
import { t } from '../i18n';

export interface SteadyOptions {
  maxIterations?: number;
  /** Abbruch, wenn sich keine Temperatur mehr als tol (K) ändert. */
  tol?: number;
  /** Zeitpunkt (s) für zeitabhängige Werte; Standard 0. */
  time?: number;
}

export interface IterationResult {
  x: Float64Array;
  iterations: number;
  converged: boolean;
  maxDelta: number;
}

/**
 * Löst A·x = b für das Netz; bei nichtlinearer Strahlung per Picard-Iteration.
 * `modify` kann A und b vor dem Lösen ergänzen (z. B. Kapazitätsterme der
 * dynamischen Rechnung). Wirft SingularMatrixError.
 */
export function iterateNetwork(
  net: Network,
  start: Float64Array,
  maxIter: number,
  tol: number,
  modify?: (A: Matrix, b: Float64Array) => void,
): IterationResult {
  let x = start;
  const temp = (id: string) => net.fixed.get(id)?.T ?? x[net.index.get(id)!];
  if (net.unknowns.length === 0) return { x, iterations: 0, converged: true, maxDelta: 0 };
  for (let it = 1; ; it++) {
    const { A, b } = assemble(net, temp);
    modify?.(A, b);
    const next = luSolve(luDecompose(A), b);
    if (!net.hasNonlinear) return { x: next, iterations: it, converged: true, maxDelta: 0 };
    let maxDelta = 0;
    for (let i = 0; i < next.length; i++) {
      if (!(next[i] > 0)) next[i] = 1; // physikalisch unsinnige Zwischenwerte abfangen
      maxDelta = Math.max(maxDelta, Math.abs(next[i] - x[i]));
    }
    x = next;
    if (maxDelta < tol) return { x, iterations: it, converged: true, maxDelta };
    if (it >= maxIter) return { x, iterations: it, converged: false, maxDelta };
  }
}

/** Fehlermeldung für eine singuläre Matrix. */
export function singularIssue(net: Network, err: SingularMatrixError): SimIssue {
  const name = net.nodeNames.get(net.unknowns[err.index]) ?? '?';
  return {
    severity: 'error',
    message: t('Gleichungssystem nicht lösbar – die Temperatur von Knoten „{name}“ ist nicht bestimmt. Häufige Ursache: Knoten hängt nur am Eintritt eines Fluidstroms.', { name }),
    ref: net.unknowns[err.index],
  };
}

export interface EnergyBalance {
  /** Summe der Wärme, die Temperaturquellen ins Netz abgeben (W). */
  fromTemperatureSources: number;
  /** Summe der Wärmestromquellen an freien Knoten (W). */
  fromHeatSources: number;
  /** Vom Fluid aufgenommene Wärme (W, positiv = Fluid wird erwärmt). */
  toFluid: number;
  /** Rest der Bilanz (sollte ≈ 0 sein). */
  residual: number;
}

export interface SteadyResult {
  ok: true;
  /** Knotentemperaturen in °C */
  temperatures: Map<string, number>;
  /**
   * Wärmestrom je Bauteil in W:
   * Widerstände von a nach b, FLOW = vom Fluid aufgenommene Wärme W·(T_aus − T_ein),
   * Temperaturquelle = ans Netz abgegebene Wärme, Wärmestromquelle = Q.
   */
  flows: Map<string, number>;
  iterations: number;
  balance: EnergyBalance;
  issues: SimIssue[];
}

export interface SimFailure {
  ok: false;
  issues: SimIssue[];
}

export function solveSteady(project: Project, options: SteadyOptions = {}): SteadyResult | SimFailure {
  const { net, issues } = buildNetwork(project);
  if (!net) return { ok: false, issues };
  const maxIter = options.maxIterations ?? 200;
  const tol = options.tol ?? 1e-6;
  const time = options.time ?? 0;
  if (net.timeDependent) {
    setTime(net, time);
    issues.push({
      severity: 'warning',
      message: t('Zeitabhängige Werte: stationär mit dem Wert bei t = {time} s gerechnet.', { time }),
    });
  }

  // Startwerte: Anfangstemperaturen der Knoten
  const T0 = new Map(project.nodes.map((n) => [n.id, n.T0 + KELVIN]));
  let x: Float64Array = new Float64Array(net.unknowns.map((id) => T0.get(id)!));
  const temp = (id: string) => net.fixed.get(id)?.T ?? x[net.index.get(id)!];

  let iterations = 0;
  try {
    const r = iterateNetwork(net, x, maxIter, tol);
    x = r.x;
    iterations = r.iterations;
    if (!r.converged) {
      issues.push({
        severity: 'warning',
        message: t('Strahlungsiteration nach {n} Schritten nicht vollständig konvergiert (Änderung {delta} K).', { n: maxIter, delta: r.maxDelta.toExponential(1) }),
      });
    }
  } catch (err) {
    if (err instanceof SingularMatrixError) return { ok: false, issues: [...issues, singularIssue(net, err)] };
    throw err;
  }
  return { ok: true, ...evaluate(project, net, temp), iterations, issues };
}

/** Wärmeströme und Energiebilanz aus den Temperaturen berechnen. */
export function evaluate(project: Project, net: Network, temp: (id: string) => number) {
  const temperatures = new Map<string, number>();
  for (const n of project.nodes) temperatures.set(n.id, temp(n.id) - KELVIN);

  const flows = new Map<string, number>();
  const sourceHeat = new Map<string, number>(); // fester Knoten → abgegebene Wärme
  for (const c of net.conductors) {
    const Ta = temp(c.a);
    const Tb = temp(c.b);
    const Q = c.G !== undefined ? c.G * (Ta - Tb) : (SIGMA * (Ta ** 4 - Tb ** 4)) / c.radResistance!;
    flows.set(c.id, Q);
    if (net.fixed.has(c.a)) sourceHeat.set(c.a, (sourceHeat.get(c.a) ?? 0) + Q);
    if (net.fixed.has(c.b)) sourceHeat.set(c.b, (sourceHeat.get(c.b) ?? 0) - Q);
  }
  let toFluid = 0;
  for (const f of net.flows) {
    const Q = f.W * (temp(f.to) - temp(f.from));
    flows.set(f.id, Q);
    if (net.index.has(f.to)) toFluid += Q;
  }
  let fromHeatSources = 0;
  for (const h of net.heat) {
    flows.set(h.id, h.Q);
    if (net.index.has(h.node)) fromHeatSources += h.Q;
  }
  let fromTemperatureSources = 0;
  for (const [nodeId, { source }] of net.fixed) {
    const Q = sourceHeat.get(nodeId) ?? 0;
    flows.set(source, Q);
    fromTemperatureSources += Q;
  }
  const residual = fromTemperatureSources + fromHeatSources - toFluid;
  return { temperatures, flows, balance: { fromTemperatureSources, fromHeatSources, toFluid, residual } };
}
