import { solveSteady } from '../solver/steady';
import { useProjectStore } from './projectStore';

/** Stationäre Rechnung mit dem aktuellen Projektstand starten. */
export function runSteady(): boolean {
  const { project, setSimulation, setNotice } = useProjectStore.getState();
  const result = solveSteady(project);
  if (result.ok) {
    setSimulation({ kind: 'steady', project, result });
    setNotice({ kind: 'info', text: 'Stationäre Lösung berechnet.' });
    return true;
  }
  setSimulation({ kind: 'failed', project, issues: result.issues });
  setNotice({ kind: 'error', text: 'Berechnung nicht möglich – siehe Simulation.' });
  return false;
}
