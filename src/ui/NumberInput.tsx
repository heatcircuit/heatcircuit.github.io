/**
 * Eingabefeld für Zahlen. Übernimmt den Wert bei Enter oder beim Verlassen
 * des Feldes; ungültige Eingaben werden markiert und nicht übernommen.
 */
import { useEffect, useState } from 'react';
import { formatForInput, parseNumber } from './format';
import { t } from '../i18n';

interface Props {
  value: number | null | undefined;
  onChange: (v: number | null) => void;
  /** Leeres Feld erlaubt (→ null)? */
  allowEmpty?: boolean;
  /** Zusätzliche Prüfung; gibt Fehlermeldung oder null zurück. */
  validate?: (v: number) => string | null;
  placeholder?: string;
  className?: string;
  ariaLabel: string;
}

export function NumberInput({ value, onChange, allowEmpty = true, validate, placeholder, className, ariaLabel }: Props) {
  const [text, setText] = useState(formatForInput(value));
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setText(formatForInput(value));
      setError(null);
    }
  }, [value, focused]);

  const apply = (): boolean => {
    const v = parseNumber(text);
    if (v === null) {
      if (!allowEmpty) {
        setError(t('Wert erforderlich'));
        return false;
      }
    } else if (Number.isNaN(v)) {
      setError(t('Keine gültige Zahl'));
      return false;
    } else {
      const err = validate?.(v);
      if (err) {
        setError(err);
        return false;
      }
    }
    setError(null);
    if (v !== (value ?? null)) onChange(v);
    return true;
  };

  return (
    <input
      className={`num-input${error ? ' invalid' : ''}${className ? ` ${className}` : ''}`}
      value={text}
      placeholder={placeholder}
      aria-label={ariaLabel}
      aria-invalid={error ? true : undefined}
      title={error ?? undefined}
      inputMode="decimal"
      onFocus={(e) => {
        setFocused(true);
        e.target.select();
      }}
      onChange={(e) => {
        setText(e.target.value);
        setError(null);
      }}
      onBlur={() => {
        apply();
        setFocused(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          if (apply()) (e.target as HTMLInputElement).blur();
        } else if (e.key === 'Escape') {
          setText(formatForInput(value));
          setError(null);
          (e.target as HTMLInputElement).blur();
        }
      }}
      onClick={(e) => e.stopPropagation()}
    />
  );
}
