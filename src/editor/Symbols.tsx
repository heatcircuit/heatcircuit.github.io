/** SVG-Symbole der Bauteile. Koordinaten sind Zeichenflächen-Koordinaten. */
import { ELEMENT_INFO, type OneTerminalElement, type ThermalNode, type TwoTerminalElement } from '../model/types';
import { formatValue } from '../ui/format';
import { assignPins, ONE_TERMINAL_PIN_OFFSET, twoTerminalPins, type Point } from './routing';

export const TYPE_COLORS: Record<string, string> = {
  COND: '#2563eb',
  CONV: '#0d9488',
  RAD: '#d97706',
  FLOW: '#7c3aed',
  CAP: '#475569',
  TSRC: '#dc2626',
  QSRC: '#ea580c',
};

interface SelectableProps {
  selected: boolean;
  onPointerDown: (e: React.PointerEvent) => void;
  /** Zusätzliche CSS-Klasse, z. B. "pending" beim Verbinden. */
  extraClass?: string;
  /** Ergebnistext (z. B. "Q̇ = 12 W"); ersetzt die Wertanzeige. */
  result?: string;
}

/** Simulationsergebnis an einem Knoten. */
export interface NodeResult {
  text: string;
  color: string;
}

function cls(base: string, selected: boolean, extra?: string): string {
  return `sym ${base}${selected ? ' selected' : ''}${extra ? ` ${extra}` : ''}`;
}

export function NodeSymbol({
  node,
  selected,
  onPointerDown,
  extraClass,
  nodeResult,
}: { node: ThermalNode; nodeResult?: NodeResult } & SelectableProps) {
  return (
    <g className={cls('node', selected, extraClass)} onPointerDown={onPointerDown} data-id={node.id}>
      <circle cx={node.x} cy={node.y} r={14} className="hit" />
      {nodeResult && <circle cx={node.x} cy={node.y} r={9} fill={nodeResult.color} className="node-heat" />}
      <circle cx={node.x} cy={node.y} r={6} className="node-dot" style={nodeResult ? { fill: nodeResult.color } : undefined} />
      <text x={node.x} y={node.y - 13} className="label name" textAnchor="middle">
        {node.name}
      </text>
      {nodeResult && (
        <text x={node.x + 10} y={node.y + 20} className="label result" textAnchor="start">
          {nodeResult.text}
        </text>
      )}
    </g>
  );
}

function bodySize(rotation: 0 | 90): { w: number; h: number } {
  return rotation === 90 ? { w: 44, h: 40 } : { w: 52, h: 22 };
}

export function TwoTerminalSymbol({
  el,
  a,
  b,
  selected,
  onPointerDown,
  extraClass,
  result,
}: { el: TwoTerminalElement; a: ThermalNode; b: ThermalNode } & SelectableProps) {
  const color = TYPE_COLORS[el.type];
  const { w, h } = bodySize(el.rotation);
  const [p1, p2] = twoTerminalPins(el);
  const vertical = el.rotation === 90;
  const edge1: Point = vertical ? { x: el.x, y: el.y - h / 2 } : { x: el.x - w / 2, y: el.y };
  const edge2: Point = vertical ? { x: el.x, y: el.y + h / 2 } : { x: el.x + w / 2, y: el.y };

  // Fluidstrom: Pfeil zeigt zum Austrittsknoten b
  let arrow: React.ReactNode = null;
  if (el.type === 'FLOW') {
    const [, pinB] = assignPins(a, b, [p1, p2]);
    const dx = Math.sign(pinB.x - el.x);
    const dy = Math.sign(pinB.y - el.y);
    const tip = { x: el.x + dx * (vertical ? 0 : w / 2 + 9), y: el.y + dy * (vertical ? h / 2 + 9 : 0) };
    const s = 5;
    const pts = vertical
      ? `${tip.x},${tip.y} ${tip.x - s},${tip.y - dy * 2 * s} ${tip.x + s},${tip.y - dy * 2 * s}`
      : `${tip.x},${tip.y} ${tip.x - dx * 2 * s},${tip.y - s} ${tip.x - dx * 2 * s},${tip.y + s}`;
    arrow = <polygon points={pts} fill={color} />;
  }

  const nameX = vertical ? el.x + w / 2 + 6 : el.x;
  const nameY = vertical ? el.y - 4 : el.y - h / 2 - 6;
  const valueY = vertical ? el.y + 10 : el.y + h / 2 + 13;

  return (
    <g className={cls('two', selected, extraClass)} onPointerDown={onPointerDown} data-id={el.id}>
      <rect x={el.x - w / 2 - 4} y={el.y - h / 2 - 4} width={w + 8} height={h + 8} className="hit" />
      <path d={`M${p1.x} ${p1.y} L${edge1.x} ${edge1.y} M${edge2.x} ${edge2.y} L${p2.x} ${p2.y}`} className="lead" />
      <rect x={el.x - w / 2} y={el.y - h / 2} width={w} height={h} rx={2} className="body" stroke={color} />
      <text x={el.x} y={el.y + 4} className="type-text" textAnchor="middle" fill={color}>
        {ELEMENT_INFO[el.type].short}
      </text>
      {arrow}
      <text x={nameX} y={nameY} className="label name" textAnchor={vertical ? 'start' : 'middle'}>
        {el.name}
      </text>
      <text x={nameX} y={valueY} className={`label ${result ? 'result' : 'value'}`} textAnchor={vertical ? 'start' : 'middle'}>
        {result ?? formatValue(el)}
      </text>
    </g>
  );
}

function Ground({ x, y }: { x: number; y: number }) {
  return (
    <path
      d={`M${x - 9} ${y} L${x + 9} ${y} M${x - 5.5} ${y + 4} L${x + 5.5} ${y + 4} M${x - 2} ${y + 8} L${x + 2} ${y + 8}`}
      className="lead"
    />
  );
}

export function OneTerminalSymbol({ el, selected, onPointerDown, extraClass, result }: { el: OneTerminalElement } & SelectableProps) {
  const { x, y } = el;
  const color = TYPE_COLORS[el.type];
  const pinY = y - ONE_TERMINAL_PIN_OFFSET;
  let body: React.ReactNode;
  if (el.type === 'CAP') {
    body = (
      <>
        <path d={`M${x} ${pinY} L${x} ${y - 4} M${x} ${y + 4} L${x} ${y + 12}`} className="lead" />
        <path d={`M${x - 12} ${y - 4} L${x + 12} ${y - 4} M${x - 12} ${y + 4} L${x + 12} ${y + 4}`} stroke={color} className="plate" />
        <Ground x={x} y={y + 12} />
      </>
    );
  } else {
    const r = 11;
    body = (
      <>
        <path d={`M${x} ${pinY} L${x} ${y - r} M${x} ${y + r} L${x} ${y + 16}`} className="lead" />
        <circle cx={x} cy={y} r={r} className="body" stroke={color} />
        {el.type === 'TSRC' ? (
          <text x={x} y={y + 4} className="type-text" textAnchor="middle" fill={color}>
            T
          </text>
        ) : (
          <path d={`M${x} ${y + 6} L${x} ${y - 6} M${x - 4} ${y - 2} L${x} ${y - 6} L${x + 4} ${y - 2}`} stroke={color} className="plate" />
        )}
        <Ground x={x} y={y + 16} />
      </>
    );
  }
  return (
    <g className={cls('one', selected, extraClass)} onPointerDown={onPointerDown} data-id={el.id}>
      <rect x={x - 16} y={pinY} width={32} height={ONE_TERMINAL_PIN_OFFSET + 26} className="hit" />
      {body}
      <text x={x + 17} y={y - 2} className="label name">
        {el.name}
      </text>
      <text x={x + 17} y={y + 11} className={`label ${result ? 'result' : 'value'}`}>
        {result ?? formatValue(el)}
      </text>
    </g>
  );
}
