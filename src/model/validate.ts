import { checkProfile } from './timeFunctions';
import { ELEMENT_INFO, isTwoTerminal, type Profile, type Project } from './types';

function profileExtremes(p: Profile): number[] {
  if (p.kind === 'step') return [p.before, p.after];
  if (p.kind === 'ramp') return [p.from, p.to];
  return [p.mean - Math.abs(p.amplitude), p.mean + Math.abs(p.amplitude)];
}

export interface Issue {
  severity: 'error' | 'warning';
  message: string;
  /** id des betroffenen Knotens/Bauteils, falls vorhanden. */
  ref?: string;
}

const NAME_PATTERN = /^[\p{L}\p{N}_\-.]+$/u;

/** Prüft, ob ein Name gültig ist. Gibt eine Fehlermeldung oder null zurück. */
export function checkName(name: string): string | null {
  if (name.trim() === '') return 'Name darf nicht leer sein';
  if (!NAME_PATTERN.test(name)) return 'Nur Buchstaben, Ziffern, _ - . erlaubt (keine Leerzeichen)';
  if (name.length > 40) return 'Name ist zu lang (max. 40 Zeichen)';
  return null;
}

/**
 * Inhaltliche Prüfung eines Projekts.
 * Fehler (error) verhindern später die Simulation, Warnungen nicht.
 */
export function validateProject(project: Project): Issue[] {
  const issues: Issue[] = [];
  const nodeIds = new Set(project.nodes.map((n) => n.id));
  const seriesIds = new Set(project.series.map((s) => s.id));

  // Namen: gültig und eindeutig über Knoten und Bauteile hinweg
  const seen = new Map<string, string>();
  const all = [
    ...project.nodes.map((n) => ({ id: n.id, name: n.name })),
    ...project.elements.map((e) => ({ id: e.id, name: e.name })),
  ];
  for (const { id, name } of all) {
    const nameError = checkName(name);
    if (nameError) issues.push({ severity: 'error', message: `„${name}“: ${nameError}`, ref: id });
    if (seen.has(name)) {
      issues.push({ severity: 'error', message: `Name „${name}“ ist doppelt vergeben`, ref: id });
    } else {
      seen.set(name, id);
    }
  }

  const connected = new Set<string>();
  const tsrcPerNode = new Map<string, number>();

  for (const e of project.elements) {
    const info = ELEMENT_INFO[e.type];
    if (!nodeIds.has(e.a)) {
      issues.push({ severity: 'error', message: `${e.name}: Anschluss verweist auf unbekannten Knoten`, ref: e.id });
    }
    connected.add(e.a);
    if (isTwoTerminal(e)) {
      if (!nodeIds.has(e.b)) {
        issues.push({ severity: 'error', message: `${e.name}: Anschluss verweist auf unbekannten Knoten`, ref: e.id });
      }
      if (e.a === e.b) {
        issues.push({ severity: 'error', message: `${e.name}: beide Anschlüsse am selben Knoten`, ref: e.id });
      }
      connected.add(e.b);
    }
    if (e.type === 'TSRC') tsrcPerNode.set(e.a, (tsrcPerNode.get(e.a) ?? 0) + 1);

    if (e.profile && !e.series) {
      const err = checkProfile(e.profile);
      if (err) issues.push({ severity: 'error', message: `${e.name}: ${err}`, ref: e.id });
      if (e.type === 'FLOW' && Math.min(...profileExtremes(e.profile)) <= 0) {
        issues.push({ severity: 'error', message: `${e.name}: Fluidstrom muss immer größer als 0 sein`, ref: e.id });
      }
      continue;
    }
    if (e.series) {
      if (!seriesIds.has(e.series)) {
        issues.push({ severity: 'error', message: `${e.name}: Zeitreihe nicht gefunden`, ref: e.id });
      }
      continue;
    }

    const radNonlinear = e.type === 'RAD' && isTwoTerminal(e) && e.rad?.mode === 'nonlinear';
    if (radNonlinear) {
      const r = e.rad!;
      if (r.epsilon1 === undefined || r.area1 === undefined) {
        issues.push({ severity: 'warning', message: `${e.name}: Strahlungsparameter (ε, A) fehlen`, ref: e.id });
      }
      continue;
    }

    if (e.value === null) {
      issues.push({ severity: 'warning', message: `${e.name}: Wert ${info.quantity} fehlt`, ref: e.id });
    } else if (!Number.isFinite(e.value)) {
      issues.push({ severity: 'error', message: `${e.name}: Wert ist keine gültige Zahl`, ref: e.id });
    } else if (e.type !== 'TSRC' && e.type !== 'QSRC' && e.value <= 0) {
      issues.push({ severity: 'error', message: `${e.name}: ${info.quantity} muss größer als 0 sein`, ref: e.id });
    }
  }

  for (const [nodeId, count] of tsrcPerNode) {
    if (count > 1) {
      const name = project.nodes.find((n) => n.id === nodeId)?.name ?? nodeId;
      issues.push({
        severity: 'error',
        message: `Knoten „${name}“ hat ${count} Temperaturquellen – nur eine ist erlaubt`,
        ref: nodeId,
      });
    }
  }

  for (const n of project.nodes) {
    if (!connected.has(n.id)) {
      issues.push({ severity: 'warning', message: `Knoten „${n.name}“ ist nicht verbunden`, ref: n.id });
    }
  }

  return issues;
}
