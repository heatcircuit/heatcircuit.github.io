/**
 * Bearbeiten-Befehle für die Auswahl: Kopieren, Ausschneiden, Einfügen,
 * Duplizieren, Löschen, Ausrichten, Verteilen.
 */
import { alignItems, distributeItems, type AlignMode, type DistributeMode } from '../model/arrange';
import { copyFragment, parseFragment, pasteFragment, PASTE_OFFSET, type Fragment } from '../model/clipboard';
import { deleteItems } from '../model/edit';
import { useProjectStore } from './projectStore';
import { t } from '../i18n';

const CLIPBOARD_KEY = 'heatcircuit.clipboard';

/** Inhalt der Zwischenablage; zusätzlich im Browser gespeichert, damit sie auch in anderen Projekten/Tabs gilt. */
let clipboard: Fragment | null = null;
/** Wie oft der aktuelle Inhalt schon eingefügt wurde (für versetztes Einfügen). */
let pasteCount = 0;

/** z. B. „2 Knoten und 1 Bauteil“ */
function countText(nodes: number, elements: number): string {
  const parts: string[] = [];
  if (nodes) parts.push(t('{n} Knoten', { n: nodes }));
  if (elements) parts.push(elements === 1 ? t('1 Bauteil') : t('{n} Bauteile', { n: elements }));
  return parts.join(t(' und '));
}

const count = (fragment: Fragment) => countText(fragment.nodes.length, fragment.elements.length);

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
  setNotice({ kind: 'info', text: t('{what} kopiert (Strg+V fügt ein).', { what: count(fragment) }) });
  useProjectStore.setState((s) => ({ clipboardStamp: s.clipboardStamp + 1 }));
  return true;
}

export function deleteSelection(): void {
  const s = useProjectStore.getState();
  if (s.selection.length === 0) return;
  let result = { nodes: 0, elements: 0 };
  s.commit((d) => void (result = deleteItems(d, s.selection)));
  s.setSelection([]);
  s.setNotice({
    kind: 'info',
    text: t('{what} gelöscht (Strg+Z macht es rückgängig).', { what: countText(result.nodes, result.elements) }),
  });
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
  s.setNotice({ kind: 'info', text: t('{what} eingefügt.', { what: count(fragment) }) });
}

export function paste(): void {
  const fragment = readClipboard();
  if (!fragment) {
    useProjectStore.getState().setNotice({ kind: 'info', text: t('Die Zwischenablage ist leer – zuerst Objekte kopieren (Strg+C).') });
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
    s.setNotice({ kind: 'info', text: t('Zum Ausrichten mindestens 2 Objekte auswählen.') });
    return;
  }
  s.commit((d) => void alignItems(d, s.selection, mode));
}

export function distribute(mode: DistributeMode): void {
  const s = useProjectStore.getState();
  if (s.selection.length < 3) {
    s.setNotice({ kind: 'info', text: t('Zum Verteilen mindestens 3 Objekte auswählen.') });
    return;
  }
  s.commit((d) => void distributeItems(d, s.selection, mode));
}
