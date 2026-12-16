import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { readAutosave, startAutosave } from './store/autosave';
import { useProjectStore } from './store/projectStore';
import { lang, t, useLang } from './i18n';
import './styles.css';

// Letzten Stand aus dem Browser wiederherstellen
const restored = readAutosave();
if (restored) {
  useProjectStore.getState().replaceProject(restored.project, { dirty: restored.dirty });
  if (restored.project.nodes.length > 0) {
    useProjectStore.getState().setNotice({ kind: 'info', text: t('Letzter Stand wiederhergestellt.') });
  }
}
startAutosave();

document.documentElement.lang = lang();

/** Beim Umschalten der Sprache wird die Oberfläche neu aufgebaut (Projekt bleibt im Store). */
function Root() {
  const l = useLang();
  return <App key={l} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
