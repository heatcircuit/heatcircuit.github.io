/**
 * Leiste über der Zeichenfläche mit Befehlen für die Auswahl:
 * Kopieren/Ausschneiden/Einfügen/Duplizieren/Löschen, Drehen, Ausrichten, Verteilen.
 */
import type { ReactNode } from 'react';
import { ALIGN_LABELS, type AlignMode } from '../model/arrange';
import { rotateItems } from '../model/edit';
import { isTwoTerminal } from '../model/types';
import {
  align,
  copySelection,
  cutSelection,
  deleteSelection,
  distribute,
  duplicateSelection,
  hasClipboard,
  paste,
} from '../store/editActions';
import { useProjectStore } from '../store/projectStore';
import { t, tr } from '../i18n';

const S = { stroke: 'currentColor', strokeWidth: 1.6, fill: 'none' } as const;

function AlignIcon({ mode }: { mode: AlignMode }) {
  const horizontal = mode === 'left' || mode === 'hcenter' || mode === 'right';
  // Referenzlinie + zwei Balken unterschiedlicher Länge
  const pos = mode === 'left' || mode === 'top' ? 3 : mode === 'right' || mode === 'bottom' ? 17 : 10;
  if (horizontal) {
    const bar = (y: number, w: number) => {
      const x = mode === 'left' ? 3 : mode === 'right' ? 17 - w : 10 - w / 2;
      return <rect x={x} y={y} width={w} height={4} rx={1} fill="currentColor" opacity={0.55} />;
    };
    return (
      <>
        <line x1={pos} y1={1.5} x2={pos} y2={18.5} {...S} />
        {bar(4, 12)}
        {bar(12, 7)}
      </>
    );
  }
  const bar = (x: number, h: number) => {
    const y = mode === 'top' ? 3 : mode === 'bottom' ? 17 - h : 10 - h / 2;
    return <rect x={x} y={y} width={4} height={h} rx={1} fill="currentColor" opacity={0.55} />;
  };
  return (
    <>
      <line x1={1.5} y1={pos} x2={18.5} y2={pos} {...S} />
      {bar(4, 12)}
      {bar(12, 7)}
    </>
  );
}

function DistributeIcon({ vertical }: { vertical: boolean }) {
  const r = (i: number) =>
    vertical ? (
      <rect key={i} x={5} y={2 + i * 6.5} width={10} height={3} rx={1} fill="currentColor" opacity={0.55} />
    ) : (
      <rect key={i} x={2 + i * 6.5} y={5} width={3} height={10} rx={1} fill="currentColor" opacity={0.55} />
    );
  return (
    <>
      {vertical ? <path d="M2 1.5 H18 M2 18.5 H18" {...S} /> : <path d="M1.5 2 V18 M18.5 2 V18" {...S} />}
      {[0, 1, 2].map(r)}
    </>
  );
}

function Btn({
  title,
  onClick,
  disabled,
  children,
}: {
  title: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button type="button" title={title} aria-label={title} onClick={onClick} disabled={disabled}>
      <svg viewBox="0 0 20 20" width={18} height={18} aria-hidden="true">
        {children}
      </svg>
    </button>
  );
}

export function SelectionBar() {
  const selection = useProjectStore((s) => s.selection);
  const project = useProjectStore((s) => s.project);
  useProjectStore((s) => s.clipboardStamp); // neu darstellen, wenn kopiert wurde
  const canPaste = hasClipboard();
  const n = selection.length;
  if (n === 0 && !canPaste) return null;
  const canRotate = project.elements.some((e) => selection.includes(e.id) && isTwoTerminal(e));

  const rotate = () => {
    const s = useProjectStore.getState();
    s.commit((d) => void rotateItems(d, s.selection));
  };

  return (
    <div className="selection-bar" role="toolbar" aria-label={t('Bearbeiten')}>
      {n > 0 && <span className="sel-count">{t('{n} gewählt', { n })}</span>}
      <Btn title={t('Kopieren (Strg+C)')} onClick={copySelection} disabled={n === 0}>
        <rect x={6.5} y={6.5} width={10} height={11} rx={1.5} {...S} />
        <path d="M4 13.5 V3.5 a1 1 0 0 1 1 -1 H12" {...S} />
      </Btn>
      <Btn title={t('Ausschneiden (Strg+X)')} onClick={cutSelection} disabled={n === 0}>
        <circle cx={6} cy={15} r={2.5} {...S} />
        <circle cx={14} cy={15} r={2.5} {...S} />
        <path d="M7.5 13 L14 2.5 M12.5 13 L6 2.5" {...S} />
      </Btn>
      <Btn title={t('Einfügen (Strg+V)')} onClick={paste} disabled={!canPaste}>
        <rect x={4} y={4} width={12} height={14} rx={1.5} {...S} />
        <rect x={7} y={2} width={6} height={4} rx={1} fill="#fff" stroke="currentColor" strokeWidth={1.4} />
      </Btn>
      <Btn title={t('Duplizieren (Strg+D)')} onClick={duplicateSelection} disabled={n === 0}>
        <rect x={2.5} y={2.5} width={10} height={10} rx={1.5} {...S} />
        <rect x={7.5} y={7.5} width={10} height={10} rx={1.5} fill="#fff" stroke="currentColor" strokeWidth={1.6} />
      </Btn>
      <Btn title={t('Drehen (R)')} onClick={rotate} disabled={!canRotate}>
        <path d="M15.5 7 A6 6 0 1 0 16 12" {...S} />
        <path d="M16 2.5 V7.5 H11" {...S} />
      </Btn>
      <Btn title={t('Löschen (Entf)')} onClick={deleteSelection} disabled={n === 0}>
        <path d="M3.5 5.5 H16.5 M8 5.5 V3 H12 V5.5 M5.5 5.5 L6.5 17.5 H13.5 L14.5 5.5" {...S} />
      </Btn>
      <span className="sep" />
      {(Object.keys(ALIGN_LABELS) as AlignMode[]).map((m) => (
        <Btn key={m} title={n < 2 ? t('{what} (mind. 2 Objekte)', { what: tr(ALIGN_LABELS[m]) }) : tr(ALIGN_LABELS[m])} onClick={() => align(m)} disabled={n < 2}>
          <AlignIcon mode={m} />
        </Btn>
      ))}
      <span className="sep" />
      <Btn
        title={n < 3 ? t('Horizontal verteilen (mind. 3 Objekte)') : t('Horizontal gleichmäßig verteilen')}
        onClick={() => distribute('horizontal')}
        disabled={n < 3}
      >
        <DistributeIcon vertical={false} />
      </Btn>
      <Btn
        title={n < 3 ? t('Vertikal verteilen (mind. 3 Objekte)') : t('Vertikal gleichmäßig verteilen')}
        onClick={() => distribute('vertical')}
        disabled={n < 3}
      >
        <DistributeIcon vertical />
      </Btn>
    </div>
  );
}
