/// <reference lib="webworker" />
/**
 * Web Worker für die dynamische Simulation: rechnet im Hintergrund, damit die
 * Oberfläche bedienbar bleibt. Abbrechen = Worker beenden (terminate).
 */
import type { Project } from '../model/types';
import { solveTransient } from './transient';

export type WorkerRequest = { type: 'transient'; project: Project };
export type WorkerResponse =
  | { type: 'progress'; progress: number }
  | { type: 'done'; result: ReturnType<typeof solveTransient> }
  | { type: 'error'; message: string };

const ctx = self as unknown as DedicatedWorkerGlobalScope;

ctx.onmessage = (e: MessageEvent<WorkerRequest>) => {
  let last = 0;
  try {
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
