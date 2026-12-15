import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { readAutosave, startAutosave } from './store/autosave';
import { useProjectStore } from './store/projectStore';
import './styles.css';

// Letzten Stand aus dem Browser wiederherstellen
const restored = readAutosave();
if (restored) {
  useProjectStore.getState().replaceProject(restored.project, { dirty: restored.dirty });
  if (restored.project.nodes.length > 0) {
    useProjectStore.getState().setNotice({ kind: 'info', text: 'Letzter Stand wiederhergestellt.' });
  }
}
startAutosave();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
