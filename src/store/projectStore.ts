/**
 * Anwendungszustand: aktuelles Projekt, Undo/Redo-Verlauf, Auswahl, Werkzeug.
 *
 * Änderungen am Projekt laufen ausschließlich über `commit`, damit jede
 * Änderung im Verlauf landet und rückgängig gemacht werden kann.
 */
import { create } from 'zustand';
import { createEmptyProject } from '../model/factory';
import type { ElementType, Project } from '../model/types';
import type { SimIssue } from '../solver/network';
import type { SteadyResult } from '../solver/steady';
import type { TransientResult } from '../solver/transient';
import type { FitFailure, FitProgress, FitResult } from '../fitting/fit';

export const HISTORY_LIMIT = 100;

export type Tool = 'select' | 'pan' | 'node' | ElementType;

export interface Notice {
  kind: 'info' | 'error';
  text: string;
}

export type SimulationState =
  | { kind: 'steady'; project: Project; result: SteadyResult }
  | { kind: 'transient'; project: Project; result: TransientResult }
  | { kind: 'failed'; project: Project; issues: SimIssue[] };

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

  /**
   * Letztes Simulationsergebnis. `project` ist der Projektstand, mit dem
   * gerechnet wurde – weicht er vom aktuellen ab, ist das Ergebnis veraltet.
   */
  simulation: SimulationState | null;
  setSimulation: (s: SimulationState | null) => void;
  /** Laufende dynamische Rechnung (Fortschritt 0…1), sonst null. */
  running: { progress: number } | null;
  setRunning: (r: { progress: number } | null) => void;
  /** Gewählter Zeitpunkt (Index in result.times) für die Anzeige im Schaltbild. */
  timeIndex: number;
  setTimeIndex: (i: number) => void;
  /** Bauteil-id, für das der Formelrechner offen ist, sonst null. */
  formulaFor: string | null;
  openFormula: (id: string | null) => void;
  /** Zählt hoch, wenn etwas in die Zwischenablage kopiert wurde (für die Anzeige). */
  clipboardStamp: number;
  /** Laufendes Fitting (Fortschritt der letzten Iteration) */
  fitRun: { progress: FitProgress | null } | null;
  setFitRun: (r: { progress: FitProgress | null } | null) => void;
  fitResult: FitResult | FitFailure | null;
  setFitResult: (r: FitResult | FitFailure | null) => void;

  /** Beim Verbinden: zuerst angeklickter Knoten (id), sonst null. */
  connectFrom: string | null;

  /**
   * Ändert das Projekt über eine Kopie; landet im Undo-Verlauf.
   * `merge: true` fasst die Änderung mit der vorherigen zu einem Undo-Schritt
   * zusammen (z. B. Bauteil anlegen + direkt benennen).
   */
  commit: (mutate: (draft: Project) => void, options?: { merge?: boolean }) => void;
  setConnectFrom: (id: string | null) => void;
  undo: () => void;
  redo: () => void;
  /** Ersetzt das Projekt komplett (Neu/Öffnen); leert den Verlauf. */
  replaceProject: (project: Project, options?: { dirty?: boolean }) => void;
  markSaved: () => void;
  setSelection: (ids: string[]) => void;
  setTool: (tool: Tool) => void;
  setNotice: (notice: Notice | null) => void;
}

/** Auswahl auf Objekte beschränken, die es im Projekt gibt (z. B. nach Undo). */
function existing(project: Project, ids: string[]): string[] {
  const all = new Set([...project.nodes.map((n) => n.id), ...project.elements.map((e) => e.id)]);
  const kept = ids.filter((id) => all.has(id));
  return kept.length === ids.length ? ids : kept;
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

  connectFrom: null,
  simulation: null,
  setSimulation: (simulation) =>
    set({ simulation, timeIndex: simulation?.kind === 'transient' ? simulation.result.times.length - 1 : 0 }),
  running: null,
  setRunning: (running) => set({ running }),
  timeIndex: 0,
  setTimeIndex: (timeIndex) => set({ timeIndex }),
  formulaFor: null,
  openFormula: (formulaFor) => set({ formulaFor }),
  clipboardStamp: 0,
  fitRun: null,
  setFitRun: (fitRun) => set({ fitRun }),
  fitResult: null,
  setFitResult: (fitResult) => set({ fitResult }),

  commit: (mutate, options) => {
    const { project, past } = get();
    const draft = structuredClone(project);
    mutate(draft);
    const merge = options?.merge && past.length > 0;
    set({
      project: draft,
      past: merge ? past : [...past, project].slice(-HISTORY_LIMIT),
      future: [],
      dirty: true,
    });
  },
  setConnectFrom: (connectFrom) => set({ connectFrom }),

  undo: () => {
    const { project, past, future } = get();
    const previous = past[past.length - 1];
    if (!previous) return;
    set({ project: previous, past: past.slice(0, -1), future: [project, ...future], dirty: true, selection: existing(previous, get().selection) });
  },

  redo: () => {
    const { project, past, future } = get();
    const next = future[0];
    if (!next) return;
    set({ project: next, past: [...past, project], future: future.slice(1), dirty: true, selection: existing(next, get().selection) });
  },

  replaceProject: (project, options) =>
    set((s) => ({
      project,
      past: [],
      future: [],
      dirty: options?.dirty ?? false,
      selection: [],
      connectFrom: null,
      simulation: null,
      formulaFor: null,
      fitResult: null,
      loadId: s.loadId + 1,
    })),

  markSaved: () => set({ dirty: false }),
  setSelection: (selection) => set({ selection }),
  setTool: (tool) => set({ tool, connectFrom: null }),
  setNotice: (notice) => set({ notice }),
}));
