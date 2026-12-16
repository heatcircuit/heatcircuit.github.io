/**
 * Fitting starten, abbrechen, Ergebnis übernehmen.
 */
import { buildProblem, fitProject, type FitResult } from '../fitting/fit';
import { setElementValue } from '../model/edit';
import type { WorkerRequest, WorkerResponse } from '../solver/worker';
import { track } from '../analytics';
import { useProjectStore } from './projectStore';
import { lang, locale, t } from '../i18n';

let worker: Worker | null = null;

function stop() {
  worker?.terminate();
  worker = null;
  useProjectStore.getState().setFitRun(null);
}

export function startFit(): void {
  const s = useProjectStore.getState();
  if (s.fitRun || s.running) return;
  const check = buildProblem(s.project);
  if ('ok' in check) {
    s.setFitResult(check);
    return;
  }
  s.setFitResult(null);
  const project = s.project;
  track('fitting-start', { parameter: check.params.length, messgroessen: check.targets.length });
  if (typeof Worker === 'undefined') {
    s.setFitResult(fitProject(project));
    return;
  }
  s.setFitRun({ progress: null });
  const w = new Worker(new URL('../solver/worker.ts', import.meta.url), { type: 'module' });
  worker = w;
  w.onmessage = (e: MessageEvent<WorkerResponse>) => {
    const msg = e.data;
    const st = useProjectStore.getState();
    if (msg.type === 'fitProgress') {
      st.setFitRun({ progress: msg.progress });
      return;
    }
    stop();
    if (msg.type === 'fitDone') {
      st.setFitResult(msg.result);
      track('fitting-fertig', { ok: msg.result.ok, ...(msg.result.ok ? { konvergiert: msg.result.converged } : {}) });
      st.setNotice(
        msg.result.ok
          ? { kind: 'info', text: t('Fitting fertig: RMSE {from} → {to}.', { from: fmtK(msg.result.rmseStart), to: fmtK(msg.result.rmse) }) }
          : { kind: 'error', text: msg.result.message },
      );
    } else if (msg.type === 'error') {
      st.setFitResult({ ok: false, message: t('Rechenfehler: {msg}', { msg: msg.message }) });
    }
  };
  w.onerror = (e) => {
    stop();
    useProjectStore.getState().setFitResult({ ok: false, message: t('Rechenfehler: {msg}', { msg: e.message || t('unbekannt') }) });
  };
  w.postMessage({ type: 'fit', project, lang: lang() } satisfies WorkerRequest);
}

export function cancelFit(): void {
  if (!worker) return;
  stop();
  useProjectStore.getState().setNotice({ kind: 'info', text: t('Fitting abgebrochen.') });
}

/** Angepasste Werte in die Bauteile schreiben (rückgängig machbar). */
export function applyFit(result: FitResult): void {
  const s = useProjectStore.getState();
  const present = new Set(s.project.elements.map((e) => e.id));
  const items = result.params.map((p, i) => ({ id: p.id, value: round6(result.values[i]) })).filter((x) => present.has(x.id));
  s.commit((d) => {
    for (const { id, value } of items) setElementValue(d, id, value);
  });
  s.setFitResult(null);
  track('fitting-uebernommen', { parameter: items.length });
  s.setNotice({ kind: 'info', text:
      items.length === 1
        ? t('1 angepasster Wert übernommen (Strg+Z macht es rückgängig).')
        : t('{n} angepasste Werte übernommen (Strg+Z macht es rückgängig).', { n: items.length }) });
}

function round6(x: number): number {
  return Number(x.toPrecision(6));
}

function fmtK(x: number): string {
  return `${x.toLocaleString(locale(), { maximumSignificantDigits: 3 })} K`;
}
