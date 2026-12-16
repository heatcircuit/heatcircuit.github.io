import { TYPE_COLORS } from '../editor/Symbols';
import { ELEMENT_INFO } from '../model/types';
import { useProjectStore, type Tool } from '../store/projectStore';
import { t, tr } from '../i18n';

function Icon({ tool }: { tool: Tool }) {
  const c = tool === 'select' || tool === 'node' || tool === 'pan' ? '#1f2937' : TYPE_COLORS[tool];
  switch (tool) {
    case 'pan':
      return (
        <path
          d="M8.5 12.5 V6.5 a1.3 1.3 0 0 1 2.6 0 V11 M11.1 11 V5 a1.3 1.3 0 0 1 2.6 0 V11 M13.7 11 V6 a1.3 1.3 0 0 1 2.6 0 V12 M16.3 9.5 a1.3 1.3 0 0 1 2.6 0 V14 c0 4 -2.6 6.5 -6 6.5 c-2.6 0 -4 -1.2 -5.5 -3.5 L4.6 13.8 a1.3 1.3 0 0 1 2 -1.6 L8.5 14"
          fill="none"
          stroke={c}
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    case 'select':
      return <path d="M7 4 L7 19 L11 15 L14 21 L16.5 20 L13.5 14 L19 14 Z" fill="none" stroke={c} strokeWidth={1.6} strokeLinejoin="round" />;
    case 'node':
      return <circle cx={12} cy={12} r={5} fill={c} />;
    case 'CAP':
      return <path d="M12 3 V9.5 M5 9.5 H19 M5 14.5 H19 M12 14.5 V21" stroke={c} strokeWidth={1.8} fill="none" />;
    case 'TSRC':
    case 'QSRC':
      return (
        <>
          <circle cx={12} cy={12} r={8} fill="none" stroke={c} strokeWidth={1.8} />
          {tool === 'TSRC' ? (
            <text x={12} y={16} textAnchor="middle" fontSize={11} fontWeight={700} fill={c}>
              T
            </text>
          ) : (
            <path d="M12 16.5 V7.5 M9 10.5 L12 7.5 L15 10.5" stroke={c} strokeWidth={1.8} fill="none" />
          )}
        </>
      );
    default:
      return (
        <>
          <path d="M1 12 H4 M20 12 H23" stroke="#374151" strokeWidth={1.5} />
          <rect x={4} y={7} width={16} height={10} rx={1.5} fill="#fff" stroke={c} strokeWidth={1.8} />
        </>
      );
  }
}

const tools = (): { tool: Tool; label: string }[] => [
  { tool: 'select', label: t('Auswählen') },
  { tool: 'pan', label: t('Ansicht verschieben (H) – auch: rechte oder mittlere Maustaste ziehen, Leertaste + Ziehen, Pfeiltasten') },
  { tool: 'node', label: t('Temperaturknoten') },
  { tool: 'COND', label: `${tr(ELEMENT_INFO.COND.label)} (COND)` },
  { tool: 'CONV', label: `${tr(ELEMENT_INFO.CONV.label)} (CONV)` },
  { tool: 'RAD', label: `${tr(ELEMENT_INFO.RAD.label)} (RAD)` },
  { tool: 'FLOW', label: `${tr(ELEMENT_INFO.FLOW.label)} (FLOW)` },
  { tool: 'CAP', label: tr(ELEMENT_INFO.CAP.label) },
  { tool: 'TSRC', label: tr(ELEMENT_INFO.TSRC.label) },
  { tool: 'QSRC', label: tr(ELEMENT_INFO.QSRC.label) },
];

export function Toolbar() {
  const active = useProjectStore((s) => s.tool);
  const setTool = useProjectStore((s) => s.setTool);
  return (
    <aside className="toolbar" aria-label={t('Werkzeuge')}>
      {tools().map(({ tool, label }) => (
        <button
          key={tool}
          type="button"
          className={`tool${active === tool ? ' active' : ''}${tool === 'node' || tool === 'COND' || tool === 'CAP' ? ' group-start' : ''}`}
          onClick={() => setTool(tool)}
          title={label}
          aria-label={label}
          aria-pressed={active === tool}
        >
          <svg viewBox="0 0 24 24" width={24} height={24} aria-hidden="true">
            <Icon tool={tool} />
          </svg>
          <span className="tool-label">{tool === 'select' ? t('Auswahl') : tool === 'pan' ? t('Ansicht') : tool === 'node' ? t('Knoten') : ELEMENT_INFO[tool].short}</span>
        </button>
      ))}
    </aside>
  );
}
