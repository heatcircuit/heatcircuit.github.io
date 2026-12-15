/**
 * Automatische Zwischenspeicherung im Browser (localStorage).
 * Schützt vor Datenverlust beim versehentlichen Schließen des Tabs –
 * ersetzt aber nicht das Speichern als Datei.
 */
import { parseProject, serializeProject } from '../model/fileFormat';
import type { Project } from '../model/types';
import { useProjectStore } from './projectStore';

export const AUTOSAVE_KEY = 'heatcircuit.autosave';

interface AutosaveEnvelope {
  savedAt: string;
  dirty: boolean;
  project: string;
}

export function readAutosave(storage: Storage = localStorage): { project: Project; dirty: boolean } | null {
  try {
    const raw = storage.getItem(AUTOSAVE_KEY);
    if (!raw) return null;
    const env = JSON.parse(raw) as AutosaveEnvelope;
    const result = parseProject(env.project);
    return result.ok ? { project: result.project, dirty: env.dirty } : null;
  } catch {
    return null;
  }
}

export function writeAutosave(project: Project, dirty: boolean, storage: Storage = localStorage): void {
  const env: AutosaveEnvelope = { savedAt: new Date().toISOString(), dirty, project: serializeProject(project) };
  try {
    storage.setItem(AUTOSAVE_KEY, JSON.stringify(env));
  } catch {
    // Speicher voll oder gesperrt (z. B. privater Modus) – still ignorieren.
  }
}

/** Startet die Zwischenspeicherung; gibt eine Abmeldefunktion zurück. */
export function startAutosave(delayMs = 800): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const unsubscribe = useProjectStore.subscribe((state, prev) => {
    if (state.project === prev.project && state.dirty === prev.dirty) return;
    clearTimeout(timer);
    timer = setTimeout(() => writeAutosave(state.project, state.dirty), delayMs);
  });
  return () => {
    clearTimeout(timer);
    unsubscribe();
  };
}
