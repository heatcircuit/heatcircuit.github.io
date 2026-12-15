import { TYPE_COLORS } from '../editor/Symbols';
import { ELEMENT_INFO } from '../model/types';
import { useProjectStore, type Tool } from '../store/projectStore';

function Icon({ tool }: { tool: Tool }) {
  const c = tool === 'select' || tool === 'node' ? '#1f2937' : TYPE_COLORS[tool];
  switch (tool) {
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

const TOOLS: { tool: Tool; label: string }[] = [
  { tool: 'select', label: 'Auswählen' },
  { tool: 'node', label: 'Temperaturknoten' },
  { tool: 'COND', label: `${ELEMENT_INFO.COND.label} (COND)` },
  { tool: 'CONV', label: `${ELEMENT_INFO.CONV.label} (CONV)` },
  { tool: 'RAD', label: `${ELEMENT_INFO.RAD.label} (RAD)` },
  { tool: 'FLOW', label: `${ELEMENT_INFO.FLOW.label} (FLOW)` },
  { tool: 'CAP', label: ELEMENT_INFO.CAP.label },
  { tool: 'TSRC', label: ELEMENT_INFO.TSRC.label },
  { tool: 'QSRC', label: ELEMENT_INFO.QSRC.label },
];

export function Toolbar() {
  const active = useProjectStore((s) => s.tool);
  const setTool = useProjectStore((s) => s.setTool);
  return (
    <aside className="toolbar" aria-label="Werkzeuge">
      {TOOLS.map(({ tool, label }, i) => (
        <button
          key={tool}
          type="button"
          className={`tool${active === tool ? ' active' : ''}${i === 2 || i === 6 ? ' group-start' : ''}`}
          onClick={() => setTool(tool)}
          title={label}
          aria-label={label}
          aria-pressed={active === tool}
        >
          <svg viewBox="0 0 24 24" width={24} height={24} aria-hidden="true">
            <Icon tool={tool} />
          </svg>
          <span className="tool-label">{tool === 'select' ? 'Auswahl' : tool === 'node' ? 'Knoten' : ELEMENT_INFO[tool].short}</span>
        </button>
      ))}
    </aside>
  );
}
