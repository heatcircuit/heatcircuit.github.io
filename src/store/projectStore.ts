/**
 * Anwendungszustand: aktuelles Projekt, Undo/Redo-Verlauf, Auswahl, Werkzeug.
 *
 * Änderungen am Projekt laufen ausschließlich über `commit`, damit jede
 * Änderung im Verlauf landet und rückgängig gemacht werden kann.
 */
import { create } from 'zustand';
import { createEmptyProject } from '../model/factory';
import type { ElementType, Project } from '../model/types';

export const HISTORY_LIMIT = 100;

export type Tool = 'select' | 'node' | ElementType;

export interface Notice {
  kind: 'info' | 'error';
  text: string;
}

export interface ProjectState {
  project: Project;
  past: Project[];
  future: Project[];
  /** true, wenn es Änderungen seit dem letzten Speichern als Datei gibt. */
  dirty: boolean;
  selection: string[];
  tool: Tool;
  notice: Notice | null;
  /** Zählt hoch, wenn ein anderes Projekt geladen wird (z. B. für „Ansicht anpassen“). */
  loadId: number;

  /** Ändert das Projekt über eine Kopie; landet im Undo-Verlauf. */
  commit: (mutate: (draft: Project) => void) => void;
  undo: () => void;
  redo: () => void;
  /** Ersetzt das Projekt komplett (Neu/Öffnen); leert den Verlauf. */
  replaceProject: (project: Project, options?: { dirty?: boolean }) => void;
  markSaved: () => void;
  setSelection: (ids: string[]) => void;
  setTool: (tool: Tool) => void;
  setNotice: (notice: Notice | null) => void;
}

export const useProjectStore = create<ProjectState>()((set, get) => ({
  project: createEmptyProject(),
  past: [],
  future: [],
  dirty: false,
  selection: [],
  tool: 'select',
  notice: null,
  loadId: 0,

  commit: (mutate) => {
    const { project, past } = get();
    const draft = structuredClone(project);
    mutate(draft);
    set({
      project: draft,
      past: [...past, project].slice(-HISTORY_LIMIT),
      future: [],
      dirty: true,
    });
  },

  undo: () => {
    const { project, past, future } = get();
    const previous = past[past.length - 1];
    if (!previous) return;
    set({ project: previous, past: past.slice(0, -1), future: [project, ...future], dirty: true });
  },

  redo: () => {
    const { project, past, future } = get();
    const next = future[0];
    if (!next) return;
    set({ project: next, past: [...past, project], future: future.slice(1), dirty: true });
  },

  replaceProject: (project, options) =>
    set((s) => ({
      project,
      past: [],
      future: [],
      dirty: options?.dirty ?? false,
      selection: [],
      loadId: s.loadId + 1,
    })),

  markSaved: () => set({ dirty: false }),
  setSelection: (selection) => set({ selection }),
  setTool: (tool) => set({ tool }),
  setNotice: (notice) => set({ notice }),
}));
