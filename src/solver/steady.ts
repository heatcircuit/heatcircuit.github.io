/**
 * Stationäre Lösung: G·T = b.
 * Mit nichtlinearer Strahlung wird iteriert (Picard): Leitwerte mit den
 * aktuellen Temperaturen berechnen, lösen, wiederholen bis zur Konvergenz.
 */
import type { Project } from '../model/types';
import { luDecompose, luSolve, SingularMatrixError } from './linalg';
import { assemble, buildNetwork, KELVIN, SIGMA, type Network, type SimIssue } from './network';

export interface SteadyOptions {
  maxIterations?: number;
  /** Abbruch, wenn sich keine Temperatur mehr als tol (K) ändert. */
  tol?: number;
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

  // Startwerte: Anfangstemperaturen der Knoten
  const T0 = new Map(project.nodes.map((n) => [n.id, n.T0 + KELVIN]));
  let x: Float64Array = new Float64Array(net.unknowns.map((id) => T0.get(id)!));
  const temp = (id: string) => net.fixed.get(id)?.T ?? x[net.index.get(id)!];

  let iterations = 0;
  try {
    if (net.unknowns.length > 0) {
      for (;;) {
        iterations += 1;
        const { A, b } = assemble(net, temp);
        const next = luSolve(luDecompose(A), b);
        if (!net.hasNonlinear) {
          x = next;
          break;
        }
        let maxDelta = 0;
        for (let i = 0; i < next.length; i++) {
          if (!(next[i] > 0)) next[i] = 1; // physikalisch unsinnige Zwischenwerte abfangen
          maxDelta = Math.max(maxDelta, Math.abs(next[i] - x[i]));
        }
        x = next;
        if (maxDelta < tol) break;
        if (iterations >= maxIter) {
          issues.push({
            severity: 'warning',
            message: `Strahlungsiteration nach ${maxIter} Schritten nicht vollständig konvergiert (Änderung ${maxDelta.toExponential(1)} K).`,
          });
          break;
        }
      }
    }
  } catch (err) {
    if (err instanceof SingularMatrixError) {
      const name = net.nodeNames.get(net.unknowns[err.index]) ?? '?';
      return {
        ok: false,
        issues: [
          ...issues,
          {
            severity: 'error',
            message: `Gleichungssystem nicht lösbar – die Temperatur von Knoten „${name}“ ist nicht bestimmt. Häufige Ursache: Knoten hängt nur am Eintritt eines Fluidstroms.`,
            ref: net.unknowns[err.index],
          },
        ],
      };
    }
    throw err;
  }

  return { ok: true, ...evaluate(project, net, temp), iterations, issues };
}

/** Wärmeströme und Energiebilanz aus den Temperaturen berechnen. */
function evaluate(project: Project, net: Network, temp: (id: string) => number) {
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
