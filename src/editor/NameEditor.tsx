/** Eingabefeld zum Benennen direkt auf der Zeichenfläche. */
import { useEffect, useRef, useState } from 'react';
import { t } from '../i18n';

interface Props {
  initial: string;
  title: string;
  /** Position in Bildschirm-Pixeln relativ zur Zeichenfläche. */
  left: number;
  top: number;
  validate: (name: string) => string | null;
  onCommit: (name: string) => void;
  onCancel: () => void;
}

export function NameEditor({ initial, title, left, top, validate, onCommit, onCancel }: Props) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const done = useRef(false);

  useEffect(() => {
    const focus = () => {
      if (document.activeElement === inputRef.current) return;
      inputRef.current?.focus();
      inputRef.current?.select();
    };
    focus();
    // Falls der laufende Mausklick den Fokus noch wegnimmt: kurz danach erneut
    const id = setTimeout(focus, 0);
    return () => clearTimeout(id);
  }, []);

  const tryCommit = (): boolean => {
    const name = value.trim();
    const err = validate(name);
    if (err) {
      setError(err);
      return false;
    }
    done.current = true;
    onCommit(name);
    return true;
  };

  return (
    <div className="name-editor" style={{ left, top }} onPointerDown={(e) => e.stopPropagation()}>
      <label>
        <span>{title}</span>
        <input
          ref={inputRef}
          value={value}
          aria-invalid={error ? true : undefined}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') tryCommit();
            if (e.key === 'Escape') {
              done.current = true;
              onCancel();
            }
          }}
          onBlur={() => {
            if (done.current) return;
            // Beim Wegklicken: gültigen Namen übernehmen, sonst alten Namen behalten
            if (!tryCommit()) {
              done.current = true;
              onCancel();
            }
          }}
        />
      </label>
      {error ? <div className="name-error">{error}</div> : <div className="name-hint">{t('Enter = übernehmen · Esc = abbrechen')}</div>}
    </div>
  );
}
