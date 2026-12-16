/**
 * Dynamische Simulation:  C·dT/dt = b(t) − A(T)·T
 *
 * Zeitschrittverfahren (θ-Verfahren):
 *   (C/Δt + θ·A₁)·T₁ = C/Δt·T₀ + θ·b₁ + (1−θ)·(b₀ − A₀·T₀)
 * - implizites Euler: θ = 1 (robust, gedämpft)
 * - Crank-Nicolson:   θ = ½ (genauer)
 * Knoten ohne Kapazität sind rein algebraisch und werden immer mit θ = 1
 * gerechnet (sonst schwingen sie bei Crank-Nicolson).
 * Bei nichtlinearer Strahlung wird in jedem Schritt iteriert.
 */
import type { Project } from '../model/types';
import { luDecompose, luSolve, SingularMatrixError, type LU, type Matrix } from './linalg';
import { assemble, buildNetwork, KELVIN, setTime, type SimIssue } from './network';
import { evaluate, iterateNetwork, singularIssue, type SimFailure } from './steady';
import { fmtInt, t } from '../i18n';

/** Höchstzahl der Zeitschritte (Schutz vor versehentlich riesigen Rechnungen). */
export const MAX_STEPS = 1_000_000;
/** Höchstzahl gespeicherter Zeitpunkte je Kurve. */
export const MAX_SAVED_POINTS = 4000;

export interface TransientResult {
  ok: true;
  /** gespeicherte Zeitpunkte in s */
  times: Float64Array;
  /** Knoten-id → Temperaturen in °C je gespeichertem Zeitpunkt */
  temperatures: Map<string, Float64Array>;
  /**
   * Bauteil-id → Wärmestrom in W je gespeichertem Zeitpunkt (Vorzeichen wie
   * stationär; Kapazität = gespeicherte Leistung C·dT/dt).
   */
  flows: Map<string, Float64Array>;
  steps: number;
  /** Jeder wievielte Schritt gespeichert wurde. */
  stride: number;
  issues: SimIssue[];
}

export interface TransientOptions {
  /** Wird regelmäßig mit dem Fortschritt 0…1 aufgerufen. */
  onProgress?: (fraction: number) => void;
  /** Gibt true zurück, wenn abgebrochen werden soll. */
  shouldCancel?: () => boolean;
  maxIterations?: number;
  tol?: number;
}

export class CancelledError extends Error {
  constructor() {
    super(t('Abgebrochen'));
  }
}

/** Prüft Endzeit und Schrittweite; gibt Fehlermeldung oder null zurück. */
export function checkTimeSettings(tEnd: number, dt: number): string | null {
  if (!(tEnd > 0)) return t('Endzeit muss größer als 0 sein');
  if (!(dt > 0)) return t('Zeitschritt muss größer als 0 sein');
  if (dt > tEnd) return t('Zeitschritt ist größer als die Endzeit');
  const steps = Math.ceil(tEnd / dt - 1e-9);
  if (steps > MAX_STEPS) return t('Zu viele Zeitschritte ({n}, maximal {max}) – Zeitschritt vergrößern', { n: fmtInt(steps), max: fmtInt(MAX_STEPS) });
  return null;
}

export function solveTransient(project: Project, options: TransientOptions = {}): TransientResult | SimFailure {
  const settings = project.simulation;
  const { net, issues } = buildNetwork(project);
  const timeError = checkTimeSettings(settings.tEnd, settings.dt);
  if (timeError) issues.push({ severity: 'error', message: timeError });
  if (!net || timeError) return { ok: false, issues };

  if (net.capacities.length === 0) {
    issues.push({
      severity: 'warning',
      message: t('Keine Wärmekapazität im Netz – die Temperaturen folgen den Quellen ohne Verzögerung.'),
    });
  }

  const maxIter = options.maxIterations ?? 50;
  const tol = options.tol ?? 1e-6;
  const n = net.unknowns.length;
  const theta = settings.method === 'crank_nicolson' ? 0.5 : 1;

  // Kapazität je Unbekannter (mehrere Kapazitäten am selben Knoten addieren sich)
  const C = new Float64Array(n);
  let capOnFixed = false;
  for (const c of net.capacities) {
    const i = net.index.get(c.node);
    if (i === undefined) capOnFixed = true;
    else C[i] += c.C;
  }
  if (capOnFixed) {
    issues.push({
      severity: 'warning',
      message: t('Eine Wärmekapazität sitzt an einem Knoten mit fester Temperatur – sie wirkt dort nicht.'),
    });
  }
  const th = new Float64Array(n).map((_, i) => (C[i] > 0 ? theta : 1));

  const steps = Math.ceil(settings.tEnd / settings.dt - 1e-9);
  const stride = Math.max(1, Math.ceil(steps / (MAX_SAVED_POINTS - 1)));
  const saved = Math.floor(steps / stride) + 1 + (steps % stride === 0 ? 0 : 1);

  const times = new Float64Array(saved);
  const temperatures = new Map(project.nodes.map((nd) => [nd.id, new Float64Array(saved)]));
  const flowIds = [...net.conductors.map((c) => c.id), ...net.flows.map((f) => f.id), ...net.heat.map((h) => h.id)];
  for (const f of net.fixed.values()) flowIds.push(f.source);
  for (const c of net.capacities) flowIds.push(c.id);
  const flows = new Map(flowIds.map((id) => [id, new Float64Array(saved)]));

  // Anfangszustand
  setTime(net, 0);
  let x: Float64Array;
  const nodeT0 = new Map(project.nodes.map((nd) => [nd.id, nd.T0 + KELVIN]));
  try {
    if (settings.initial === 'steady') {
      const r = iterateNetwork(net, new Float64Array(net.unknowns.map((id) => nodeT0.get(id)!)), 200, tol);
      x = r.x;
    } else {
      x = new Float64Array(net.unknowns.map((id) => nodeT0.get(id)!));
    }
  } catch (err) {
    if (err instanceof SingularMatrixError) return { ok: false, issues: [...issues, singularIssue(net, err)] };
    throw err;
  }

  let current = x;
  const temp = (id: string) => net.fixed.get(id)?.T ?? current[net.index.get(id)!];

  let savedCount = 0;
  const save = (t: number, prev: Float64Array | null, dt: number) => {
    times[savedCount] = t;
    for (const nd of project.nodes) temperatures.get(nd.id)![savedCount] = temp(nd.id) - KELVIN;
    const ev = evaluate(project, net, temp);
    for (const [id, q] of ev.flows) {
      const arr = flows.get(id);
      if (arr) arr[savedCount] = q;
    }
    for (const c of net.capacities) {
      const i = net.index.get(c.node);
      flows.get(c.id)![savedCount] = prev && i !== undefined ? (c.C * (current[i] - prev[i])) / dt : 0;
    }
    savedCount++;
  };
  save(0, null, settings.dt);

  /** r = b − A·T für den aktuellen Zustand (für Crank-Nicolson) */
  const residual = (): Float64Array => {
    const { A, b } = assemble(net, temp);
    const r = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s = b[i];
      for (let j = 0; j < n; j++) s -= A.get(i, j) * current[j];
      r[i] = s;
    }
    return r;
  };
  const needResidual = theta < 1 && C.some((c) => c > 0);
  let r0 = needResidual ? residual() : null;

  // Bei linearem Netz mit konstanten Fluidströmen bleibt die Matrix gleich: einmal zerlegen
  const constantMatrix = !net.hasNonlinear && !net.flowsTimeDependent;
  let lu: LU | null = null;
  let maxIterWarned = false;

  try {
    for (let k = 1; k <= steps; k++) {
      const t0 = (k - 1) * settings.dt;
      const t1 = k === steps ? settings.tEnd : k * settings.dt;
      const dt = t1 - t0;
      setTime(net, t1);
      const prev = current;

      const modify = (A: Matrix, b: Float64Array) => {
        for (let i = 0; i < n; i++) {
          const ci = C[i] / dt;
          if (th[i] !== 1) {
            for (let j = 0; j < n; j++) A.set(i, j, A.get(i, j) * th[i]);
            b[i] *= th[i];
          }
          A.add(i, i, ci);
          b[i] += ci * prev[i];
          if (r0 && th[i] !== 1) b[i] += (1 - th[i]) * r0[i];
        }
      };

      if (constantMatrix) {
        const { A, b } = assemble(net, temp);
        modify(A, b);
        // Matrix neu zerlegen nur beim ersten Schritt und wenn der letzte Schritt kürzer ist
        if (!lu || k === steps) lu = luDecompose(A);
        current = luSolve(lu, b);
      } else {
        const res = iterateNetwork(net, prev, maxIter, tol, modify);
        current = res.x;
        if (!res.converged && !maxIterWarned) {
          maxIterWarned = true;
          issues.push({
            severity: 'warning',
            message: t('Strahlungsiteration bei t = {t} s nicht vollständig konvergiert – ggf. Zeitschritt verkleinern.', { t: t1 }),
          });
        }
      }
      if (needResidual) r0 = residual();

      if (k % stride === 0 || k === steps) save(t1, prev, dt);
      if (k % 500 === 0) {
        if (options.shouldCancel?.()) throw new CancelledError();
        options.onProgress?.(k / steps);
      }
    }
  } catch (err) {
    if (err instanceof SingularMatrixError) return { ok: false, issues: [...issues, singularIssue(net, err)] };
    throw err;
  }
  options.onProgress?.(1);

  return { ok: true, times, temperatures, flows, steps, stride, issues };
}

/** Für Tests und Auswertung: Index des gespeicherten Zeitpunkts, der t am nächsten liegt. */
export function nearestIndex(times: Float64Array, t: number): number {
  let best = 0;
  for (let i = 1; i < times.length; i++) if (Math.abs(times[i] - t) < Math.abs(times[best] - t)) best = i;
  return best;
}
