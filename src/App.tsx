import { LegalLinks } from './legal/LegalLinks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, type Viewport } from './editor/Canvas';
import { validateProject } from './model/validate';
import { BottomPanel } from './panels/BottomPanel';
import { ComponentTable, IssuesList } from './panels/ComponentTable';
import { MenuBar } from './panels/MenuBar';
import { FormulaDialog } from './panels/FormulaDialog';
import { PropertiesPanel } from './panels/PropertiesPanel';
import { runSimulation } from './store/simulationActions';
import { Toolbar } from './panels/Toolbar';
import { saveProjectToFile } from './store/fileActions';
import { ELEMENT_INFO } from './model/types';
import { useProjectStore, type Tool } from './store/projectStore';
import { useRightWidth } from './ui/useRightWidth';
import { t, tr } from './i18n';

function toolHint(tool: Tool, connecting: boolean): string {
  if (tool === 'select') return t('Auswahl: Klicken wählt · Ziehen verschiebt · Doppelklick benennt · Entf löscht · R dreht');
  if (tool === 'pan') return t('Ansicht verschieben: Ziehen bewegt die Ansicht · Mausrad zoomt · Esc = Auswahl');
  if (tool === 'node') return t('Knoten: Auf die Fläche klicken · Alt = ohne Einrasten · Esc = fertig');
  if (tool === 'CAP' || tool === 'TSRC' || tool === 'QSRC') return t('{label}: Knoten anklicken · Esc = fertig', { label: tr(ELEMENT_INFO[tool].label) });
  const flow = tool === 'FLOW';
  const short = ELEMENT_INFO[tool].short;
  if (connecting) return flow ? t('{short}: Austrittsknoten anklicken · Esc = abbrechen', { short }) : t('{short}: zweiten Knoten anklicken · Esc = abbrechen', { short });
  return flow ? t('{short}: Eintrittsknoten anklicken', { short }) : t('{short}: ersten Knoten anklicken', { short });
}

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
}

export function App() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const project = useProjectStore((s) => s.project);
  const tool = useProjectStore((s) => s.tool);
  const connectFrom = useProjectStore((s) => s.connectFrom);
  const notice = useProjectStore((s) => s.notice);
  const issues = useMemo(() => validateProject(project), [project]);
  const [zoom, setZoom] = useState(1);
  const right = useRightWidth();
  const onViewportChange = useMemo(() => (v: Viewport) => setZoom(v.scale), []);

  // Tastenkürzel
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useProjectStore.getState();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveProjectToFile();
        return;
      }
      if (mod && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        fileInputRef.current?.click();
        return;
      }
      if (mod && e.key === 'Enter') {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur?.(); // offene Eingabe zuerst übernehmen
        runSimulation();
        return;
      }
      if (isTyping(e.target)) return;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        s.undo();
      } else if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        e.preventDefault();
        s.redo();
      } else if (e.key === 'Escape') {
        if (s.connectFrom) {
          s.setConnectFrom(null);
        } else {
          s.setTool('select');
          s.setSelection([]);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Warnung beim Schließen mit ungespeicherten Änderungen
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (useProjectStore.getState().dirty) e.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  // Hinweise nach einigen Sekunden ausblenden
  useEffect(() => {
    if (!notice || notice.kind === 'error') return;
    const timer = setTimeout(() => useProjectStore.getState().setNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  return (
    <div
      className="app"
      style={right.width ? { gridTemplateColumns: `68px minmax(0, 1fr) ${right.width}px` } : undefined}
    >
      <MenuBar fileInputRef={fileInputRef} />
      <Toolbar />
      <main className="center">
        <Canvas onViewportChange={onViewportChange} />
        <BottomPanel />
      </main>
      <aside className="right-panel">
        <div
          className="right-resize"
          role="separator"
          aria-orientation="vertical"
          aria-label={t('Breite ändern')}
          title={t('Ziehen, um die Breite zu ändern · Doppelklick = Standardbreite')}
          onPointerDown={right.startResize}
          onDoubleClick={right.reset}
        />
        <ComponentTable issues={issues} />
        <PropertiesPanel />
        <IssuesList issues={issues} />
      </aside>
      <FormulaDialog />
      <footer className="statusbar">
        <span className="hint">{toolHint(tool, connectFrom !== null)}</span>
        <span>
          {t('{n} Knoten', { n: project.nodes.length })} ·{' '}
          {project.elements.length === 1 ? t('1 Bauteil') : t('{n} Bauteile', { n: project.elements.length })}
        </span>
        <span>Zoom {Math.round(zoom * 100)} %</span>
        {notice && (
          <span className={`notice ${notice.kind}`} role="status">
            {notice.text}
            {notice.kind === 'error' && (
              <button type="button" onClick={() => useProjectStore.getState().setNotice(null)} aria-label={t('Meldung schließen')}>
                ×
              </button>
            )}
          </span>
        )}
        <LegalLinks />
      </footer>
    </div>
  );
}
