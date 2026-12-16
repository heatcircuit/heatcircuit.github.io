/** Datei-Aktionen der Menüleiste: Neu, Öffnen, Speichern, Beispiel laden. */
import { createEmptyProject } from '../model/factory';
import { fileNameFor, parseProject, serializeProject } from '../model/fileFormat';
import { createSampleProject } from '../model/sample';
import { sizeClass, track } from '../analytics';
import { useProjectStore } from './projectStore';

const UNSAVED_WARNING = 'Es gibt ungespeicherte Änderungen. Trotzdem fortfahren?';

function confirmDiscard(): boolean {
  return !useProjectStore.getState().dirty || window.confirm(UNSAVED_WARNING);
}

export function newProject(): void {
  if (!confirmDiscard()) return;
  useProjectStore.getState().replaceProject(createEmptyProject());
  useProjectStore.getState().setNotice({ kind: 'info', text: 'Neues Projekt angelegt.' });
  track('neues-projekt');
}

export function loadSample(): void {
  if (!confirmDiscard()) return;
  useProjectStore.getState().replaceProject(createSampleProject());
  useProjectStore.getState().setNotice({ kind: 'info', text: 'Beispielprojekt geladen.' });
  track('beispiel-laden');
}

export function saveProjectToFile(): void {
  const { project, markSaved, setNotice } = useProjectStore.getState();
  const blob = new Blob([serializeProject(project)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileNameFor(project);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  markSaved();
  setNotice({ kind: 'info', text: `Gespeichert als „${link.download}“.` });
  track('speichern', { knoten: sizeClass(project.nodes.length) });
}

export async function openProjectFile(file: File): Promise<void> {
  const { replaceProject, setNotice } = useProjectStore.getState();
  if (!confirmDiscard()) return;
  const text = await file.text();
  const result = parseProject(text);
  if (!result.ok) {
    setNotice({ kind: 'error', text: result.error });
    return;
  }
  replaceProject(result.project);
  setNotice({ kind: 'info', text: `„${file.name}“ geöffnet.` });
  track('oeffnen', { knoten: sizeClass(result.project.nodes.length) });
}
