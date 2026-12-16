/** Datei-Aktionen der Menüleiste: Neu, Öffnen, Speichern, Beispiel laden. */
import { createEmptyProject } from '../model/factory';
import { fileNameFor, parseProject, serializeProject } from '../model/fileFormat';
import { EXAMPLES } from '../model/examples';
import { sizeClass, track } from '../analytics';
import { useProjectStore } from './projectStore';
import { t, tr } from '../i18n';

function confirmDiscard(): boolean {
  return !useProjectStore.getState().dirty || window.confirm(t('Es gibt ungespeicherte Änderungen. Trotzdem fortfahren?'));
}

export function newProject(): void {
  if (!confirmDiscard()) return;
  useProjectStore.getState().replaceProject(createEmptyProject());
  useProjectStore.getState().setNotice({ kind: 'info', text: t('Neues Projekt angelegt.') });
  track('neues-projekt');
}

export function loadSample(id = 'kollektor'): void {
  const example = EXAMPLES.find((e) => e.id === id) ?? EXAMPLES[0];
  if (!confirmDiscard()) return;
  useProjectStore.getState().replaceProject(example.create());
  useProjectStore.getState().setNotice({ kind: 'info', text: t('Beispiel „{title}“ geladen.', { title: tr(example.title) }) });
  track('beispiel-laden', { beispiel: example.id });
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
  setNotice({ kind: 'info', text: t('Gespeichert als „{name}“.', { name: link.download }) });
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
  setNotice({ kind: 'info', text: t('„{name}“ geöffnet.', { name: file.name }) });
  track('oeffnen', { knoten: sizeClass(result.project.nodes.length) });
}
