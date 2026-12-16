import {
  ELEMENT_INFO,
  FILE_FORMAT,
  FILE_VERSION,
  type ElementType,
  type Project,
  type SimulationSettings,
} from './types';

import { defaultFitting } from './fitting';
import { t } from '../i18n';

let counter = 0;

/** Erzeugt eine eindeutige interne id (nicht der Anzeigename). */
export function newId(prefix: string): string {
  counter += 1;
  const rnd = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${rnd}`;
}

export function defaultSimulation(): SimulationSettings {
  return { mode: 'steady', tEnd: 3600, dt: 10, method: 'implicit_euler', initial: 'T0' };
}

export function createEmptyProject(title = t('Neues Projekt'), now = new Date()): Project {
  const iso = now.toISOString();
  return {
    format: FILE_FORMAT,
    version: FILE_VERSION,
    meta: { title, description: '', created: iso, modified: iso },
    nodes: [],
    elements: [],
    series: [],
    simulation: defaultSimulation(),
    fitting: defaultFitting(),
  };
}

/** Alle im Projekt vergebenen Namen (Knoten und Bauteile). */
export function usedNames(project: Project): Set<string> {
  const names = new Set<string>();
  for (const n of project.nodes) names.add(n.name);
  for (const e of project.elements) names.add(e.name);
  return names;
}

/** Schlägt den nächsten freien Namen vor, z. B. "N3" oder "R12". */
export function suggestName(project: Project, prefix: string): string {
  const names = usedNames(project);
  let i = 1;
  while (names.has(`${prefix}${i}`)) i += 1;
  return `${prefix}${i}`;
}

export function suggestNodeName(project: Project): string {
  return suggestName(project, 'N');
}

export function suggestElementName(project: Project, type: ElementType): string {
  return suggestName(project, ELEMENT_INFO[type].namePrefix);
}
