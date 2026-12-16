/// <reference lib="webworker" />
/**
 * Web Worker für dynamische Simulation und Fitting: rechnet im Hintergrund,
 * damit die Oberfläche bedienbar bleibt. Abbrechen = Worker beenden (terminate).
 */
import { fitProject, type FitProgress } from '../fitting/fit';
import type { Project } from '../model/types';
import { solveTransient } from './transient';
import { setLanguage, type Lang } from '../i18n';

export type WorkerRequest = { type: 'transient' | 'fit'; project: Project; lang: Lang };
export type WorkerResponse =
  | { type: 'progress'; progress: number }
  | { type: 'done'; result: ReturnType<typeof solveTransient> }
  | { type: 'fitProgress'; progress: FitProgress }
  | { type: 'fitDone'; result: ReturnType<typeof fitProject> }
  | { type: 'error'; message: string };

const ctx = self as unknown as DedicatedWorkerGlobalScope;

ctx.onmessage = (e: MessageEvent<WorkerRequest>) => {
  let last = 0;
  try {
    setLanguage(e.data.lang, false); // Meldungen in der Sprache der Oberfläche
    if (e.data.type === 'fit') {
      const result = fitProject(e.data.project, {
        onProgress: (progress) => ctx.postMessage({ type: 'fitProgress', progress } satisfies WorkerResponse),
      });
      ctx.postMessage({ type: 'fitDone', result } satisfies WorkerResponse);
      return;
    }
    const result = solveTransient(e.data.project, {
      onProgress: (progress) => {
        const now = performance.now();
        if (now - last > 100) {
          last = now;
          ctx.postMessage({ type: 'progress', progress } satisfies WorkerResponse);
        }
      },
    });
    ctx.postMessage({ type: 'done', result } satisfies WorkerResponse);
  } catch (err) {
    ctx.postMessage({ type: 'error', message: err instanceof Error ? err.message : String(err) } satisfies WorkerResponse);
  }
};
