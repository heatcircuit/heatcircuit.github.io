/** Auswahlmenü „Beispiele“ in der Menüleiste. */
import { useEffect, useRef, useState } from 'react';
import { EXAMPLES } from '../model/examples';
import { loadSample } from '../store/fileActions';
import { t, tr } from '../i18n';

export function ExamplesMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  return (
    <div className="menu-dropdown" ref={ref}>
      <button type="button" onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} title={t('Beispielprojekt laden')}>
        {t('Beispiele')} ▾
      </button>
      {open && (
        <div className="menu-popup" role="menu">
          {EXAMPLES.map((ex) => (
            <button
              key={ex.id}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                loadSample(ex.id);
              }}
            >
              <strong>{tr(ex.title)}</strong>
              <span>{tr(ex.description)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
