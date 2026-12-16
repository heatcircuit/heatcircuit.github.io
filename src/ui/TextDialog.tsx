/**
 * Fenster für längere Texte (Impressum, Datenschutz, Kurzanleitung).
 * Wird per Portal an <body> gehängt; Tasten gehen nicht an den Editor,
 * Esc schließt, Strg+A markiert nur den Fenstertext.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../i18n';

export function TextDialog({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Escape') onClose();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && ref.current) {
        e.preventDefault();
        const range = document.createRange();
        range.selectNodeContents(ref.current.querySelector('.legal-body') ?? ref.current);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  return createPortal(
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={ref}
        className={`dialog legal-dialog${wide ? ' wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
      >
        <header className="legal-head">
          <h2>{title}</h2>
          <button type="button" className="dialog-close" onClick={onClose} aria-label={t('Schließen')}>
            ×
          </button>
        </header>
        <div className="legal-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
