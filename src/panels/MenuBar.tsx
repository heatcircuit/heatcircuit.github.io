import { useEffect, useRef, useState } from 'react';
import { FILE_EXTENSION } from '../model/fileFormat';
import { newProject, openProjectFile, saveProjectToFile } from '../store/fileActions';
import { ExamplesMenu } from './ExamplesMenu';
import { HelpButton } from './HelpDialog';
import { LanguageSwitch } from './LanguageSwitch';
import { t } from '../i18n';
import { useProjectStore } from '../store/projectStore';

export function MenuBar({ fileInputRef }: { fileInputRef: React.RefObject<HTMLInputElement | null> }) {
  const title = useProjectStore((s) => s.project.meta.title);
  const dirty = useProjectStore((s) => s.dirty);
  const canUndo = useProjectStore((s) => s.past.length > 0);
  const canRedo = useProjectStore((s) => s.future.length > 0);
  const { undo, redo, commit } = useProjectStore.getState();

  const [draftTitle, setDraftTitle] = useState(title);
  const editing = useRef(false);
  useEffect(() => {
    if (!editing.current) setDraftTitle(title);
  }, [title]);

  const applyTitle = () => {
    editing.current = false;
    const next = draftTitle.trim() || t('Unbenannt');
    if (next !== title) commit((p) => void (p.meta.title = next));
    else setDraftTitle(title);
  };

  return (
    <header className="menubar">
      <div className="brand" aria-label="HeatCircuit">
        <img src="./favicon.svg" alt="" width={22} height={22} />
        <span>HeatCircuit</span>
      </div>
      <nav className="menu-actions" aria-label={t('Datei')}>
        <button type="button" onClick={newProject} title={t('Neues Projekt')}>
          {t('Neu')}
        </button>
        <button type="button" onClick={() => fileInputRef.current?.click()} title={t('Projektdatei öffnen (Strg+O)')}>
          {t('Öffnen…')}
        </button>
        <button type="button" onClick={saveProjectToFile} title={t('Als Datei speichern (Strg+S)')}>
          {t('Speichern')}
        </button>
        <span className="sep" />
        <button type="button" onClick={undo} disabled={!canUndo} title={t('Rückgängig (Strg+Z)')}>
          ↶
        </button>
        <button type="button" onClick={redo} disabled={!canRedo} title={t('Wiederholen (Strg+Y)')}>
          ↷
        </button>
        <span className="sep" />
        <ExamplesMenu />
        <HelpButton />
      </nav>
      <div className="project-title">
        <input
          aria-label={t('Projekttitel')}
          value={draftTitle}
          onFocus={() => (editing.current = true)}
          onChange={(e) => setDraftTitle(e.target.value)}
          onBlur={applyTitle}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            if (e.key === 'Escape') {
              editing.current = false;
              setDraftTitle(title);
              (e.target as HTMLInputElement).blur();
            }
          }}
        />
        {dirty && (
          <span className="dirty" title={t('Ungespeicherte Änderungen (im Browser zwischengespeichert)')}>
            ●
          </span>
        )}
      </div>
      <LanguageSwitch />
      <input
        ref={fileInputRef}
        type="file"
        accept={`${FILE_EXTENSION},.json,application/json`}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void openProjectFile(file);
        }}
      />
    </header>
  );
}
