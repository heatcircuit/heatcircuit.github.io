/** Umschalter Deutsch / Englisch in der Menüleiste. */
import { track } from '../analytics';
import { setLanguage, t, useLang, type Lang } from '../i18n';

const OPTIONS: { id: Lang; label: string; name: string }[] = [
  { id: 'de', label: 'DE', name: 'Deutsch' },
  { id: 'en', label: 'EN', name: 'English' },
];

export function LanguageSwitch() {
  const current = useLang();
  return (
    <div className="lang-switch" role="radiogroup" aria-label={t('Sprache')}>
      {OPTIONS.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={current === o.id}
          className={current === o.id ? 'active' : undefined}
          title={o.name}
          lang={o.id}
          onClick={() => {
            if (current === o.id) return;
            setLanguage(o.id);
            track('sprache', { sprache: o.id });
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
