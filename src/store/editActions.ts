/**
 * Bearbeiten-Befehle für die Auswahl: Kopieren, Ausschneiden, Einfügen,
 * Duplizieren, Löschen, Ausrichten, Verteilen.
 */
import { alignItems, distributeItems, type AlignMode, type DistributeMode } from '../model/arrange';
import { copyFragment, parseFragment, pasteFragment, PASTE_OFFSET, type Fragment } from '../model/clipboard';
import { deleteItems } from '../model/edit';
import { useProjectStore } from './projectStore';

const CLIPBOARD_KEY = 'heatcircuit.clipboard';

/** Inhalt der Zwischenablage; zusätzlich im Browser gespeichert, damit sie auch in anderen Projekten/Tabs gilt. */
let clipboard: Fragment | null = null;
/** Wie oft der aktuelle Inhalt schon eingefügt wurde (für versetztes Einfügen). */
let pasteCount = 0;

function count(fragment: Fragment): string {
  const parts = [];
  if (fragment.nodes.length) parts.push(`${fragment.nodes.length} Knoten`);
  if (fragment.elements.length) parts.push(`${fragment.elements.length} Bauteil${fragment.elements.length === 1 ? '' : 'e'}`);
  return parts.join(' und ');
}

function readClipboard(): Fragment | null {
  if (clipboard) return clipboard;
  try {
    const raw = localStorage.getItem(CLIPBOARD_KEY);
    return raw ? parseFragment(raw) : null;
  } catch {
    return null;
  }
}

export function hasClipboard(): boolean {
  return readClipboard() !== null;
}

export function copySelection(): boolean {
  const { project, selection, setNotice } = useProjectStore.getState();
  const fragment = copyFragment(project, selection);
  if (!fragment) return false;
  clipboard = fragment;
  pasteCount = 0;
  try {
    localStorage.setItem(CLIPBOARD_KEY, JSON.stringify(fragment));
  } catch {
    // Speicher voll o. ä. – Zwischenablage gilt dann nur in diesem Tab
  }
  setNotice({ kind: 'info', text: `${count(fragment)} kopiert (Strg+V fügt ein).` });
  useProjectStore.setState((s) => ({ clipboardStamp: s.clipboardStamp + 1 }));
  return true;
}

export function deleteSelection(): void {
  const s = useProjectStore.getState();
  if (s.selection.length === 0) return;
  let result = { nodes: 0, elements: 0 };
  s.commit((d) => void (result = deleteItems(d, s.selection)));
  s.setSelection([]);
  const parts = [];
  if (result.nodes) parts.push(`${result.nodes} Knoten`);
  if (result.elements) parts.push(`${result.elements} Bauteil${result.elements === 1 ? '' : 'e'}`);
  s.setNotice({ kind: 'info', text: `${parts.join(' und ')} gelöscht (Strg+Z macht es rückgängig).` });
}

export function cutSelection(): void {
  if (copySelection()) {
    // Beim Einfügen nach dem Ausschneiden an derselben Stelle einsetzen
    pasteCount = -1;
    deleteSelection();
  }
}

function insert(fragment: Fragment, step: number) {
  const s = useProjectStore.getState();
  let created: string[] = [];
  const offset = { x: PASTE_OFFSET * step, y: PASTE_OFFSET * step };
  s.commit((d) => void (created = pasteFragment(d, fragment, offset)));
  s.setSelection(created);
  s.setTool('select');
  s.setNotice({ kind: 'info', text: `${count(fragment)} eingefügt.` });
}

export function paste(): void {
  const fragment = readClipboard();
  if (!fragment) {
    useProjectStore.getState().setNotice({ kind: 'info', text: 'Die Zwischenablage ist leer – zuerst Objekte kopieren (Strg+C).' });
    return;
  }
  pasteCount += 1;
  insert(fragment, pasteCount);
}

/** Auswahl direkt verdoppeln (ohne die Zwischenablage zu ändern). */
export function duplicateSelection(): void {
  const { project, selection } = useProjectStore.getState();
  const fragment = copyFragment(project, selection);
  if (fragment) insert(fragment, 1);
}

export function align(mode: AlignMode): void {
  const s = useProjectStore.getState();
  if (s.selection.length < 2) {
    s.setNotice({ kind: 'info', text: 'Zum Ausrichten mindestens 2 Objekte auswählen.' });
    return;
  }
  s.commit((d) => void alignItems(d, s.selection, mode));
}

export function distribute(mode: DistributeMode): void {
  const s = useProjectStore.getState();
  if (s.selection.length < 3) {
    s.setNotice({ kind: 'info', text: 'Zum Verteilen mindestens 3 Objekte auswählen.' });
    return;
  }
  s.commit((d) => void distributeItems(d, s.selection, mode));
}
