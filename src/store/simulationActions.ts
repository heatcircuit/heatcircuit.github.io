import { solveSteady } from '../solver/steady';
import { solveTransient } from '../solver/transient';
import type { WorkerRequest, WorkerResponse } from '../solver/worker';
import { sizeClass, track } from '../analytics';
import { useProjectStore } from './projectStore';
import { fmtFixed, fmtInt, lang, t } from '../i18n';

/** Stationäre Rechnung mit dem aktuellen Projektstand starten. */
export function runSteady(): boolean {
  const { project, setSimulation, setNotice } = useProjectStore.getState();
  const result = solveSteady(project);
  if (result.ok) {
    setSimulation({ kind: 'steady', project, result });
    setNotice({ kind: 'info', text: t('Stationäre Lösung berechnet.') });
    track('simulation', { art: 'stationaer', knoten: sizeClass(project.nodes.length) });
    return true;
  }
  setSimulation({ kind: 'failed', project, issues: result.issues });
  setNotice({ kind: 'error', text: t('Berechnung nicht möglich – siehe Simulation.') });
  return false;
}

let worker: Worker | null = null;

/** Dynamische Rechnung im Hintergrund starten. */
export function runTransient(): void {
  const { project, running, setRunning, setNotice } = useProjectStore.getState();
  if (running) return;
  if (typeof Worker === 'undefined') {
    finish(project, solveTransient(project));
    return;
  }
  setRunning({ progress: 0 });
  const w = new Worker(new URL('../solver/worker.ts', import.meta.url), { type: 'module' });
  worker = w;
  const started = performance.now();
  w.onmessage = (e: MessageEvent<WorkerResponse>) => {
    const msg = e.data;
    if (msg.type === 'progress') {
      useProjectStore.getState().setRunning({ progress: msg.progress });
      return;
    }
    stopWorker();
    if (msg.type === 'error') {
      setNotice({ kind: 'error', text: t('Rechenfehler: {msg}', { msg: msg.message }) });
      return;
    }
    if (msg.type === 'done') finish(project, msg.result, performance.now() - started);
  };
  w.onerror = (e) => {
    stopWorker();
    setNotice({ kind: 'error', text: t('Rechenfehler: {msg}', { msg: e.message || t('unbekannt') }) });
  };
  w.postMessage({ type: 'transient', project, lang: lang() } satisfies WorkerRequest);
}

function finish(
  project: ReturnType<typeof useProjectStore.getState>['project'],
  result: ReturnType<typeof solveTransient>,
  ms?: number,
) {
  const { setSimulation, setNotice } = useProjectStore.getState();
  if (result.ok) {
    setSimulation({ kind: 'transient', project, result });
    track('simulation', { art: 'dynamisch', knoten: sizeClass(project.nodes.length) });
    const time = ms === undefined ? '' : ms < 1000 ? `${Math.round(ms)} ms` : `${fmtFixed(ms / 1000, 1)} s`;
    setNotice({ kind: 'info', text: time
        ? t('Dynamische Rechnung fertig ({steps} Schritte in {time}).', { steps: fmtInt(result.steps), time })
        : t('Dynamische Rechnung fertig ({steps} Schritte).', { steps: fmtInt(result.steps) }) });
  } else {
    setSimulation({ kind: 'failed', project, issues: result.issues });
    setNotice({ kind: 'error', text: t('Berechnung nicht möglich – siehe Simulation.') });
  }
}

function stopWorker() {
  worker?.terminate();
  worker = null;
  useProjectStore.getState().setRunning(null);
}

/** Laufende dynamische Rechnung abbrechen. */
export function cancelSimulation(): void {
  if (!worker) return;
  stopWorker();
  useProjectStore.getState().setNotice({ kind: 'info', text: t('Rechnung abgebrochen.') });
}

/** Rechnet je nach eingestellter Art stationär oder dynamisch. */
export function runSimulation(): void {
  if (useProjectStore.getState().project.simulation.mode === 'transient') runTransient();
  else runSteady();
}
