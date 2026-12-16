/**
 * Parameteranpassung (Fitting) an gemessene Temperaturverläufe.
 *
 * Verfahren: Levenberg-Marquardt auf die Summe der quadrierten Abweichungen
 * Simulation − Messung an allen Messzeitpunkten im Auswertezeitraum.
 *
 * - Jeder Parameter p wird intern auf eine unbeschränkte Größe z abgebildet:
 *     s = 1 / (1 + e^−z)  ∈ (0, 1)
 *     p = exp(ln pmin + s·(ln pmax − ln pmin))   (positive Größen: R, C, ṁcₚ)
 *     p = pmin + s·(pmax − pmin)                  (Temperatur, Wärmestrom)
 *   So bleiben die Grenzen immer eingehalten und Größen über mehrere
 *   Zehnerpotenzen werden gleichmäßig behandelt.
 * - Jacobi-Matrix per Vorwärtsdifferenzen in z (je Parameter eine Simulation).
 * - Die Simulation rechnet auf ihrem eigenen Zeitraster; die Ergebnisse
 *   werden linear auf die Messzeitpunkte interpoliert.
 * - Unsicherheit: Kovarianz ≈ σ²·(JᵀJ)⁻¹ mit σ² = SSE/(m − n);
 *   stark korrelierte Parameter werden gemeldet (nicht getrennt bestimmbar).
 */
import { boundsOf, checkBounds, fitParameters, isPositiveQuantity } from '../model/fitting';
import type { Project } from '../model/types';
import { luDecompose, luSolve, Matrix, SingularMatrixError } from '../solver/linalg';
import { checkTimeSettings, solveTransient } from '../solver/transient';
import { fmtFixed, t } from '../i18n';

export interface FitParameter {
  id: string;
  name: string;
  unit: string;
  start: number;
  min: number;
  max: number;
  log: boolean;
}

export interface FitTarget {
  /** Knoten-id */
  node: string;
  /** Anzeige: „Messspalte → Knoten“ */
  label: string;
  t: number[];
  v: number[];
}

export interface FitProblem {
  /** Projekt mit Simulationsende = letzter Messzeitpunkt */
  project: Project;
  params: FitParameter[];
  targets: FitTarget[];
  /** Gesamtzahl der Messwerte */
  m: number;
}

export interface FitProgress {
  iteration: number;
  rmse: number;
  values: number[];
  /** Anzahl Simulationen bisher */
  evaluations: number;
}

export interface FitResult {
  ok: true;
  params: FitParameter[];
  values: number[];
  /** Standardabweichung je Parameter (null = nicht bestimmbar oder an der Grenze) */
  sigma: (number | null)[];
  atBound: boolean[];
  /** Korrelationsmatrix (null, wenn nicht berechenbar) */
  correlation: number[][] | null;
  rmseStart: number;
  rmse: number;
  /** RMSE je Messgröße */
  rmseByTarget: number[];
  iterations: number;
  evaluations: number;
  converged: boolean;
  warnings: string[];
  /** Simulierte Werte an den Messzeitpunkten je Messgröße (Anfang / Ende) */
  simStart: number[][];
  simEnd: number[][];
  targets: FitTarget[];
}

export interface FitFailure {
  ok: false;
  message: string;
}

export class FitError extends Error {}

export interface FitOptions {
  maxIterations?: number;
  onProgress?: (p: FitProgress) => void;
}

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));
const logit = (s: number) => Math.log(s / (1 - s));
const S_EPS = 1e-6;

function toValue(p: FitParameter, z: number): number {
  const s = sigmoid(z);
  if (p.log) return Math.exp(Math.log(p.min) + s * (Math.log(p.max) - Math.log(p.min)));
  return p.min + s * (p.max - p.min);
}

function toZ(p: FitParameter, v: number): number {
  let s = p.log ? (Math.log(v) - Math.log(p.min)) / (Math.log(p.max) - Math.log(p.min)) : (v - p.min) / (p.max - p.min);
  s = Math.min(1 - S_EPS, Math.max(S_EPS, s));
  return logit(s);
}

/** dp/dz – für die Umrechnung der Unsicherheit. */
function slope(p: FitParameter, z: number): number {
  const s = sigmoid(z);
  const ds = s * (1 - s);
  return p.log ? toValue(p, z) * (Math.log(p.max) - Math.log(p.min)) * ds : (p.max - p.min) * ds;
}

/**
 * Stellt die Aufgabe aus dem Projekt zusammen; gibt bei unvollständigen
 * Angaben eine verständliche Meldung zurück.
 */
export function buildProblem(project: Project): FitProblem | FitFailure {
  const cfg = project.fitting;
  if (!cfg.data) return { ok: false, message: t('Zuerst Messdaten laden.') };
  const elements = fitParameters(project);
  if (elements.length === 0) return { ok: false, message: t('Mindestens einen Parameter zum Anpassen auswählen.') };
  for (const e of elements) {
    const err = checkBounds(e);
    if (err) return { ok: false, message: `${e.name}: ${err}` };
  }
  const nodes = new Map(project.nodes.map((n) => [n.id, n]));
  const from = cfg.tFrom ?? -Infinity;
  const to = cfg.tTo ?? Infinity;
  const targets: FitTarget[] = [];
  for (const col of cfg.data.columns) {
    const m = cfg.mapping[col.name];
    if (m?.kind !== 'node') continue;
    const node = nodes.get(m.id);
    if (!node) continue;
    const t: number[] = [];
    const v: number[] = [];
    cfg.data.t.forEach((time, i) => {
      const val = col.v[i];
      if (val !== null && time >= from && time <= to) {
        t.push(time);
        v.push(val);
      }
    });
    if (t.length > 0) targets.push({ node: node.id, label: `${col.name} → ${node.name}`, t, v });
  }
  if (targets.length === 0) {
    return { ok: false, message: t('Mindestens eine Messspalte einem Knoten zuordnen (und Auswertezeitraum prüfen).') };
  }
  const m = targets.reduce((s, x) => s + x.t.length, 0);
  if (m <= elements.length) {
    return { ok: false, message: t('Zu wenige Messwerte ({m}) für {n} Parameter.', { m, n: elements.length }) };
  }
  const tEnd = Math.max(...targets.map((x) => x.t[x.t.length - 1]));
  const sim = { ...project.simulation, mode: 'transient' as const, tEnd: Math.max(tEnd, project.simulation.dt) };
  const timeError = checkTimeSettings(sim.tEnd, sim.dt);
  if (timeError) return { ok: false, message: t('Simulation über den Messzeitraum: {error}', { error: timeError }) };

  const params = elements.map((e): FitParameter => {
    const b = boundsOf(e);
    return { id: e.id, name: e.name, unit: unitOf(e.type), start: e.value!, min: b.min, max: b.max, log: isPositiveQuantity(e) };
  });
  return { project: { ...project, simulation: sim }, params, targets, m };
}

function unitOf(type: string): string {
  return { COND: 'K/W', CONV: 'K/W', RAD: 'K/W', FLOW: 'W/K', CAP: 'J/K', TSRC: '°C', QSRC: 'W' }[type] ?? '';
}

/** Lineare Interpolation einer gespeicherten Kurve an aufsteigenden Zeitpunkten. */
export function interpolateAt(times: ArrayLike<number>, values: ArrayLike<number>, at: number[]): number[] {
  const out = new Array<number>(at.length);
  let k = 0;
  const n = times.length;
  for (let i = 0; i < at.length; i++) {
    const t = at[i];
    while (k < n - 2 && times[k + 1] < t) k++;
    if (t <= times[0]) out[i] = values[0];
    else if (t >= times[n - 1]) out[i] = values[n - 1];
    else {
      const w = (t - times[k]) / (times[k + 1] - times[k]);
      out[i] = values[k] + w * (values[k + 1] - values[k]);
    }
  }
  return out;
}

/** Simuliert mit den gegebenen Parameterwerten; liefert Werte je Messgröße. */
export function simulate(problem: FitProblem, values: number[]): number[][] {
  const byId = new Map(problem.params.map((p, i) => [p.id, values[i]]));
  const project: Project = {
    ...problem.project,
    elements: problem.project.elements.map((e) => (byId.has(e.id) ? { ...e, value: byId.get(e.id)! } : e)),
  };
  const r = solveTransient(project);
  if (!r.ok) {
    const msg = r.issues.find((i) => i.severity === 'error')?.message ?? t('Simulation fehlgeschlagen');
    throw new FitError(msg);
  }
  return problem.targets.map((tg) => interpolateAt(r.times, r.temperatures.get(tg.node)!, tg.t));
}

function residuals(problem: FitProblem, sim: number[][]): Float64Array {
  const r = new Float64Array(problem.m);
  let k = 0;
  problem.targets.forEach((tg, j) => {
    for (let i = 0; i < tg.v.length; i++) r[k++] = sim[j][i] - tg.v[i];
  });
  return r;
}

const sumSq = (r: ArrayLike<number>) => {
  let s = 0;
  for (let i = 0; i < r.length; i++) s += r[i] * r[i];
  return s;
};

/** Löst A·x = b für eine kleine symmetrische Matrix (Zeilen als Arrays). */
function solveSmall(a: number[][], b: number[]): Float64Array {
  const n = b.length;
  const m = new Matrix(n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) m.set(i, j, a[i][j]);
  return luSolve(luDecompose(m), b);
}

function inverse(a: number[][]): number[][] {
  const n = a.length;
  const m = new Matrix(n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) m.set(i, j, a[i][j]);
  const lu = luDecompose(m, 1e-14);
  const cols = Array.from({ length: n }, (_, j) => luSolve(lu, Array.from({ length: n }, (_, i) => (i === j ? 1 : 0))));
  return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => cols[j][i]));
}

export function runFit(problem: FitProblem, options: FitOptions = {}): FitResult | FitFailure {
  const { params, m } = problem;
  const n = params.length;
  const maxIter = options.maxIterations ?? 50;
  const H = 1e-3;
  let evaluations = 0;
  const evaluate = (z: number[]) => {
    evaluations++;
    const values = z.map((zi, i) => toValue(params[i], zi));
    const sim = simulate(problem, values);
    return { values, sim, r: residuals(problem, sim) };
  };

  try {
    let z = params.map((p) => toZ(p, p.start));
    let cur = evaluate(z);
    const simStart = cur.sim;
    let cost = sumSq(cur.r);
    const rmseStart = Math.sqrt(cost / m);
    let lambda = 1e-3;
    let iterations = 0;
    let converged = false;
    let J: Float64Array[] = [];

    const jacobian = (zc: number[], rc: Float64Array) =>
      zc.map((_, j) => {
        const zh = [...zc];
        zh[j] += H;
        const rh = evaluate(zh).r;
        const col = new Float64Array(m);
        for (let i = 0; i < m; i++) col[i] = (rh[i] - rc[i]) / H;
        return col;
      });
    const normal = (Jc: Float64Array[], rc: Float64Array) => {
      const A = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => dot(Jc[i], Jc[j])));
      const g = Jc.map((col) => dot(col, rc));
      return { A, g };
    };

    options.onProgress?.({ iteration: 0, rmse: rmseStart, values: cur.values, evaluations });
    while (iterations < maxIter) {
      iterations++;
      J = jacobian(z, cur.r);
      const { A, g } = normal(J, cur.r);
      let accepted = false;
      let step = 0;
      for (let tries = 0; tries < 12; tries++) {
        const M = A.map((row, i) => row.map((v, j) => (i === j ? v + lambda * Math.max(v, 1e-12) : v)));
        let delta: Float64Array;
        try {
          delta = solveSmall(M, g.map((x) => -x));
        } catch (err) {
          if (!(err instanceof SingularMatrixError)) throw err;
          lambda *= 10;
          continue;
        }
        const zNew = z.map((zi, i) => Math.max(-30, Math.min(30, zi + delta[i])));
        const next = evaluate(zNew);
        const costNew = sumSq(next.r);
        if (costNew < cost) {
          const gain = cost - costNew;
          step = Math.max(...delta.map(Math.abs));
          z = zNew;
          cur = next;
          const old = cost;
          cost = costNew;
          lambda = Math.max(lambda / 3, 1e-9);
          accepted = true;
          if (gain <= 1e-10 * old + 1e-14) converged = true;
          break;
        }
        lambda *= 4;
      }
      options.onProgress?.({ iteration: iterations, rmse: Math.sqrt(cost / m), values: cur.values, evaluations });
      if (!accepted) {
        // Kein Schritt verbessert mehr → lokales Minimum erreicht
        converged = true;
        break;
      }
      if (converged || step < 1e-7) {
        converged = true;
        break;
      }
    }

    // Unsicherheit am Endpunkt
    J = jacobian(z, cur.r);
    const { A } = normal(J, cur.r);
    const warnings: string[] = [];
    const atBound = z.map((zi) => Math.abs(zi) > logit(1 - 1e-3));
    let sigma: (number | null)[] = params.map(() => null);
    let correlation: number[][] | null = null;
    const dof = m - n;
    const s2 = cost / Math.max(1, dof);
    try {
      const cov = inverse(A);
      sigma = params.map((p, i) =>
        atBound[i] || !(cov[i][i] > 0) ? null : Math.abs(slope(p, z[i])) * Math.sqrt(s2 * cov[i][i]),
      );
      correlation = cov.map((row, i) => row.map((c, j) => c / Math.sqrt(Math.abs(cov[i][i] * cov[j][j]))));
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const c = correlation[i][j];
          if (Math.abs(c) > 0.95 && !atBound[i] && !atBound[j]) {
            warnings.push(
              t('{a} und {b} sind stark korreliert (r = {r}) – aus diesen Messdaten kaum getrennt bestimmbar.', { a: params[i].name, b: params[j].name, r: fmtFixed(c, 2) }),
            );
          }
        }
      }
    } catch (err) {
      if (!(err instanceof SingularMatrixError)) throw err;
      warnings.push(t('Die Parameter sind aus diesen Messdaten nicht eindeutig bestimmbar (Matrix singulär) – weniger Parameter wählen oder weitere Messgrößen zuordnen.'));
    }
    params.forEach((p, i) => {
      const influence = Math.sqrt(A[i][i] / m);
      if (atBound[i]) {
        warnings.push(
          sigmoid(z[i]) > 0.5
            ? t('{name} liegt an der Obergrenze – Grenzen prüfen oder Modell überdenken.', { name: p.name })
            : t('{name} liegt an der Untergrenze – Grenzen prüfen oder Modell überdenken.', { name: p.name }),
        );
      } else if (influence < 1e-9) {
        warnings.push(t('{name} hat praktisch keinen Einfluss auf die Messgrößen.', { name: p.name }));
      }
    });
    if (!converged) warnings.push(t('Nach {n} Iterationen noch nicht konvergiert – Ergebnis übernehmen und erneut starten, um weiterzurechnen.', { n: maxIter }));

    const rmseByTarget = problem.targets.map((tg, j) =>
      Math.sqrt(tg.v.reduce((s, v, i) => s + (cur.sim[j][i] - v) ** 2, 0) / tg.v.length),
    );
    return {
      ok: true,
      params,
      values: cur.values,
      sigma,
      atBound,
      correlation,
      rmseStart,
      rmse: Math.sqrt(cost / m),
      rmseByTarget,
      iterations,
      evaluations,
      converged,
      warnings,
      simStart,
      simEnd: cur.sim,
      targets: problem.targets,
    };
  } catch (err) {
    if (err instanceof FitError) return { ok: false, message: t('Simulation fehlgeschlagen: {msg}', { msg: err.message }) };
    throw err;
  }
}

function dot(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

/** Komplett: Aufgabe bauen und anpassen. */
export function fitProject(project: Project, options: FitOptions = {}): FitResult | FitFailure {
  const problem = buildProblem(project);
  if ('ok' in problem) return problem;
  return runFit(problem, options);
}
