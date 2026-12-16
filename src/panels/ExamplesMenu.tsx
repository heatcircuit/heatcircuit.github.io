/** Auswahlmenü „Beispiele“ in der Menüleiste. */
import { useEffect, useRef, useState } from 'react';
import { EXAMPLES } from '../model/examples';
import { loadSample } from '../store/fileActions';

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
      <button type="button" onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} title="Beispielprojekt laden">
        Beispiele ▾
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
              <strong>{ex.title}</strong>
              <span>{ex.description}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
