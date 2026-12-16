/**
 * Übersetzt ein Projekt in ein Rechennetz (Knotenpotentialverfahren).
 *
 * - Knoten mit Temperaturquelle sind fest (Randbedingung), alle anderen unbekannt.
 * - Widerstände (COND/CONV/RAD) sind symmetrische Leitwerte G = 1/R.
 * - Fluidstrom (FLOW) ist gerichtet: Der Austrittsknoten erhält W·(T_ein − T_aus).
 * - Intern wird in Kelvin gerechnet.
 */
import { isTwoTerminal, type Project, type RadiationParams } from '../model/types';
import { isTimeDependent, valueFunction } from '../model/timeFunctions';
import { validateProject } from '../model/validate';
import { Matrix } from './linalg';
import { t } from '../i18n';

export const KELVIN = 273.15;
/** Stefan-Boltzmann-Konstante in W/(m²·K⁴) */
export const SIGMA = 5.670374419e-8;

export interface SimIssue {
  severity: 'error' | 'warning';
  message: string;
  ref?: string;
}

export interface Conductor {
  id: string;
  a: string;
  b: string;
  /** Linearer Leitwert in W/K (bei nichtlinearer Strahlung undefined). */
  G?: number;
  /** Nichtlineare Strahlung: Q = σ·(Ta⁴ − Tb⁴) / radResistance */
  radResistance?: number;
}

export interface FlowLink {
  id: string;
  from: string;
  to: string;
  /** ṁ·cₚ in W/K (aktueller Wert) */
  W: number;
  /** Zeitverlauf von W, falls zeitabhängig */
  fn?: (t: number) => number;
}

/** Feste Temperatur (Temperaturquelle) */
export interface FixedNode {
  /** aktueller Wert in K */
  T: number;
  /** Element-id der Quelle */
  source: string;
  /** Zeitverlauf in °C, falls zeitabhängig */
  fn?: (t: number) => number;
}

export interface HeatSource {
  id: string;
  node: string;
  /** aktueller Wert in W */
  Q: number;
  fn?: (t: number) => number;
}

export interface Network {
  /** Knoten-ids der Unbekannten in Reihenfolge der Matrix. */
  unknowns: string[];
  /** Knoten-id → Index der Unbekannten. */
  index: Map<string, number>;
  /** Feste Knoten (Temperaturquelle): Knoten-id → Wert */
  fixed: Map<string, FixedNode>;
  conductors: Conductor[];
  flows: FlowLink[];
  /** Wärmestromquellen */
  heat: HeatSource[];
  /** Kapazitäten (für die dynamische Simulation) */
  capacities: { id: string; node: string; C: number }[];
  nodeNames: Map<string, string>;
  hasNonlinear: boolean;
  /** Gibt es zeitabhängige Quellen oder Fluidströme? */
  timeDependent: boolean;
  /** Ändert sich die Matrix mit der Zeit (zeitabhängiger Fluidstrom)? */
  flowsTimeDependent: boolean;
}

/** Setzt alle zeitabhängigen Werte des Netzes auf den Zeitpunkt t (s). */
export function setTime(net: Network, t: number): void {
  if (!net.timeDependent) return;
  for (const f of net.fixed.values()) if (f.fn) f.T = f.fn(t) + KELVIN;
  for (const h of net.heat) if (h.fn) h.Q = h.fn(t);
  for (const f of net.flows) if (f.fn) f.W = f.fn(t);
}

/**
 * Geometrieanteil des Strahlungswiderstands (1/m²):
 * (1−ε₁)/(ε₁A₁) + 1/(A₁F₁₂) + (1−ε₂)/(ε₂A₂).
 * Ohne ε₂/A₂: Fläche 1 gegen große Umgebung → 1/(ε₁A₁).
 */
export function radiationSpaceResistance(r: RadiationParams): number {
  const e1 = r.epsilon1!;
  const a1 = r.area1!;
  const f = r.viewFactor ?? 1;
  let res = (1 - e1) / (e1 * a1) + 1 / (a1 * f);
  if (r.epsilon2 !== undefined && r.area2 !== undefined) res += (1 - r.epsilon2) / (r.epsilon2 * r.area2);
  return res;
}

/** Linearisierter Strahlungsleitwert bei den Temperaturen Ta, Tb (Kelvin). */
export function radiationConductance(radResistance: number, Ta: number, Tb: number): number {
  return (SIGMA * (Ta * Ta + Tb * Tb) * (Ta + Tb)) / radResistance;
}

function checkRad(name: string, r: RadiationParams | null | undefined, id: string, issues: SimIssue[]) {
  const bad = (msg: string) => issues.push({ severity: 'error', message: `${name}: ${msg}`, ref: id });
  // Fehlende ε₁/A₁ meldet bereits validateProject
  if (!r || r.epsilon1 === undefined || r.area1 === undefined) {
    if (!r) bad(t('Strahlungsparameter fehlen'));
    return;
  }
  if (!(r.epsilon1 > 0 && r.epsilon1 <= 1)) bad(t('ε₁ muss zwischen 0 und 1 liegen'));
  if (!(r.area1 > 0)) bad(t('A₁ muss größer als 0 sein'));
  if (r.viewFactor !== undefined && !(r.viewFactor > 0 && r.viewFactor <= 1)) bad(t('Sichtfaktor F muss zwischen 0 und 1 liegen'));
  const has2 = r.epsilon2 !== undefined || r.area2 !== undefined;
  if (has2) {
    if (r.epsilon2 === undefined || r.area2 === undefined) bad(t('für Fläche 2 bitte ε₂ und A₂ angeben (oder beide leer lassen)'));
    else {
      if (!(r.epsilon2 > 0 && r.epsilon2 <= 1)) bad(t('ε₂ muss zwischen 0 und 1 liegen'));
      if (!(r.area2 > 0)) bad(t('A₂ muss größer als 0 sein'));
    }
  }
}

/** Prüft, ob das Projekt berechnet werden kann, und baut das Rechennetz. */
export function buildNetwork(project: Project): { net: Network | null; issues: SimIssue[] } {
  const issues: SimIssue[] = validateProject(project).map((i) =>
    // Fehlende Werte sind für die Simulation Fehler
    i.severity === 'warning' && /fehlt|fehlen/.test(i.message) ? { ...i, severity: 'error' as const } : i,
  );
  const nodeNames = new Map(project.nodes.map((n) => [n.id, n.name]));

  const fixed = new Map<string, FixedNode>();
  const conductors: Conductor[] = [];
  const flows: FlowLink[] = [];
  const heat: Network['heat'] = [];
  const capacities: Network['capacities'] = [];
  let hasNonlinear = false;
  let timeDependent = false;
  let flowsTimeDependent = false;

  for (const e of project.elements) {
    if (isTimeDependent(e)) {
      const fn = valueFunction(e, project.series);
      if (!fn) continue; // fehlende Zeitreihe ist bereits gemeldet
      const series = e.series ? project.series.find((s) => s.id === e.series) : undefined;
      switch (e.type) {
        case 'TSRC':
          fixed.set(e.a, { T: fn(0) + KELVIN, source: e.id, fn });
          timeDependent = true;
          break;
        case 'QSRC':
          heat.push({ id: e.id, node: e.a, Q: fn(0), fn });
          timeDependent = true;
          break;
        case 'FLOW':
          if (series && series.v.some((v) => !(v > 0))) {
            issues.push({ severity: 'error', message: t('{name}: Fluidstrom muss immer größer als 0 sein', { name: e.name }), ref: e.id });
          } else if (isTwoTerminal(e)) {
            flows.push({ id: e.id, from: e.a, to: e.b, W: fn(0), fn });
            timeDependent = true;
            flowsTimeDependent = true;
          }
          break;
        default:
          issues.push({ severity: 'error', message: t('{name}: Zeitverläufe sind nur bei Quellen und Fluidströmen möglich', { name: e.name }), ref: e.id });
      }
      continue;
    }
    if (e.type === 'RAD' && isTwoTerminal(e) && e.rad?.mode === 'nonlinear') {
      const before = issues.length;
      checkRad(e.name, e.rad, e.id, issues);
      if (issues.length === before && e.rad.epsilon1 !== undefined && e.rad.area1 !== undefined) {
        conductors.push({ id: e.id, a: e.a, b: e.b, radResistance: radiationSpaceResistance(e.rad) });
        hasNonlinear = true;
      }
      continue;
    }
    const v = e.value;
    if (v === null || !Number.isFinite(v)) continue; // bereits als Fehler gemeldet
    switch (e.type) {
      case 'COND':
      case 'CONV':
      case 'RAD':
        if (v > 0 && isTwoTerminal(e)) conductors.push({ id: e.id, a: e.a, b: e.b, G: 1 / v });
        break;
      case 'FLOW':
        if (v > 0 && isTwoTerminal(e)) flows.push({ id: e.id, from: e.a, to: e.b, W: v });
        break;
      case 'TSRC':
        fixed.set(e.a, { T: v + KELVIN, source: e.id });
        break;
      case 'QSRC':
        heat.push({ id: e.id, node: e.a, Q: v });
        break;
      case 'CAP':
        if (v > 0) capacities.push({ id: e.id, node: e.a, C: v });
        break;
    }
  }

  if (project.nodes.length === 0) {
    issues.push({ severity: 'error', message: t('Das Projekt enthält noch keine Knoten.') });
  } else if (!project.elements.some((e) => e.type === 'TSRC')) {
    issues.push({
      severity: 'error',
      message: t('Mindestens eine Temperaturquelle (z. B. Umgebung) ist nötig, sonst ist die Temperatur nicht bestimmt.'),
    });
  }

  for (const h of heat) {
    if (fixed.has(h.node)) {
      issues.push({
        severity: 'warning',
        message: t('Wärmestromquelle {name} sitzt an einem Knoten mit fester Temperatur – sie ändert dort nichts.', { name: project.elements.find((e) => e.id === h.id)?.name ?? '' }),
        ref: h.id,
      });
    }
  }

  // Zusammenhang: Jede Gruppe verbundener Knoten braucht eine feste Temperatur
  const adj = new Map<string, string[]>(project.nodes.map((n) => [n.id, []]));
  for (const e of project.elements) {
    if (isTwoTerminal(e) && adj.has(e.a) && adj.has(e.b)) {
      adj.get(e.a)!.push(e.b);
      adj.get(e.b)!.push(e.a);
    }
  }
  const seen = new Set<string>();
  for (const n of project.nodes) {
    if (seen.has(n.id)) continue;
    const group: string[] = [];
    const stack = [n.id];
    seen.add(n.id);
    while (stack.length) {
      const cur = stack.pop()!;
      group.push(cur);
      for (const nb of adj.get(cur) ?? []) {
        if (!seen.has(nb)) {
          seen.add(nb);
          stack.push(nb);
        }
      }
    }
    if (!group.some((id) => fixed.has(id)) && project.elements.some((e) => e.type === 'TSRC')) {
      const names = group.map((id) => t('„{name}“', { name: nodeNames.get(id) ?? '' })).join(', ');
      issues.push({
        severity: 'error',
        message:
          group.length === 1
            ? t('Knoten {names} hat keine Verbindung zu einer Temperaturquelle.', { names })
            : t('Die Knoten {names} haben keine Verbindung zu einer Temperaturquelle.', { names }),
        ref: group[0],
      });
    }
  }

  if (issues.some((i) => i.severity === 'error')) return { net: null, issues };

  const unknowns = project.nodes.filter((n) => !fixed.has(n.id)).map((n) => n.id);
  const index = new Map(unknowns.map((id, i) => [id, i]));
  return {
    net: { unknowns, index, fixed, conductors, flows, heat, capacities, nodeNames, hasNonlinear, timeDependent, flowsTimeDependent },
    issues,
  };
}

/** Aktueller Leitwert eines Leiters bei gegebenen Temperaturen (K). */
export function conductance(c: Conductor, Ta: number, Tb: number): number {
  return c.G ?? radiationConductance(c.radResistance!, Ta, Tb);
}

/**
 * Baut die Leitwertmatrix G und den rechten Vektor b für G·T = b.
 * `temp(nodeId)` liefert die aktuelle Schätzung (K) für nichtlineare Leitwerte.
 */
export function assemble(net: Network, temp: (nodeId: string) => number, heatScale = 1): { A: Matrix; b: Float64Array } {
  const n = net.unknowns.length;
  const A = new Matrix(n);
  const b = new Float64Array(n);
  const fixedT = (id: string) => net.fixed.get(id)!.T;

  for (const c of net.conductors) {
    const G = conductance(c, temp(c.a), temp(c.b));
    const ia = net.index.get(c.a);
    const ib = net.index.get(c.b);
    if (ia !== undefined) {
      A.add(ia, ia, G);
      if (ib !== undefined) A.add(ia, ib, -G);
      else b[ia] += G * fixedT(c.b);
    }
    if (ib !== undefined) {
      A.add(ib, ib, G);
      if (ia !== undefined) A.add(ib, ia, -G);
      else b[ib] += G * fixedT(c.a);
    }
  }
  for (const f of net.flows) {
    const j = net.index.get(f.to);
    if (j === undefined) continue; // Austritt fest: keine Gleichung
    A.add(j, j, f.W);
    const i = net.index.get(f.from);
    if (i !== undefined) A.add(j, i, -f.W);
    else b[j] += f.W * fixedT(f.from);
  }
  for (const h of net.heat) {
    const i = net.index.get(h.node);
    if (i !== undefined) b[i] += h.Q * heatScale;
  }
  return { A, b };
}
