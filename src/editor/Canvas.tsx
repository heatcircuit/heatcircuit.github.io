/**
 * Zeichenfläche (SVG) mit Raster, Zoom und Verschieben der Ansicht.
 * Phase 1: Anzeige und Auswahl. Platzieren/Verschieben folgt in Phase 2.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isOneTerminal, isTwoTerminal, type Project, type ThermalNode } from '../model/types';
import { useProjectStore } from '../store/projectStore';
import { routeOneTerminal, routeTwoTerminal, toSvgPath } from './routing';
import { NodeSymbol, OneTerminalSymbol, TwoTerminalSymbol } from './Symbols';

export const GRID_SIZE = 20;
const MIN_SCALE = 0.25;
const MAX_SCALE = 4;

export interface Viewport {
  x: number;
  y: number;
  scale: number;
}

function boundingBox(project: Project) {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const n of project.nodes) {
    xs.push(n.x);
    ys.push(n.y);
  }
  for (const e of project.elements) {
    xs.push(e.x);
    ys.push(e.y);
  }
  if (xs.length === 0) return null;
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

export function Canvas({ onViewportChange }: { onViewportChange?: (v: Viewport) => void }) {
  const project = useProjectStore((s) => s.project);
  const selection = useProjectStore((s) => s.selection);
  const setSelection = useProjectStore((s) => s.setSelection);
  const loadId = useProjectStore((s) => s.loadId);

  const svgRef = useRef<SVGSVGElement>(null);
  const [view, setView] = useState<Viewport>({ x: 40, y: 40, scale: 1 });
  const pan = useRef<{ startX: number; startY: number; viewX: number; viewY: number; moved: boolean } | null>(null);

  useEffect(() => onViewportChange?.(view), [view, onViewportChange]);

  const fitToView = useCallback(() => {
    const svg = svgRef.current;
    const box = boundingBox(project);
    if (!svg || !box) {
      setView({ x: 40, y: 40, scale: 1 });
      return;
    }
    const margin = 80;
    const rect = svg.getBoundingClientRect();
    const w = box.maxX - box.minX + 2 * margin;
    const h = box.maxY - box.minY + 2 * margin;
    const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.min(rect.width / w, rect.height / h, 1.5)));
    setView({
      scale,
      x: rect.width / 2 - ((box.minX + box.maxX) / 2) * scale,
      y: rect.height / 2 - ((box.minY + box.maxY) / 2) * scale,
    });
  }, [project]);

  // Beim Laden eines anderen Projekts: Ansicht einpassen
  const fitRef = useRef(fitToView);
  fitRef.current = fitToView;
  useEffect(() => {
    fitRef.current();
  }, [loadId]);

  useEffect(() => {
    const onFit = () => fitRef.current();
    window.addEventListener('heatcircuit:fit-view', onFit);
    return () => window.removeEventListener('heatcircuit:fit-view', onFit);
  }, []);

  // Mausrad-Zoom um die Mausposition (nicht-passiver Listener für preventDefault)
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (ev: WheelEvent) => {
      ev.preventDefault();
      const rect = svg.getBoundingClientRect();
      const mx = ev.clientX - rect.left;
      const my = ev.clientY - rect.top;
      setView((v) => {
        const factor = Math.exp(-ev.deltaY * 0.0015);
        const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale * factor));
        const k = scale / v.scale;
        return { scale, x: mx - (mx - v.x) * k, y: my - (my - v.y) * k };
      });
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, []);

  const onBackgroundPointerDown = (ev: React.PointerEvent<SVGSVGElement>) => {
    if (ev.button !== 0 && ev.button !== 1) return;
    pan.current = { startX: ev.clientX, startY: ev.clientY, viewX: view.x, viewY: view.y, moved: false };
    ev.currentTarget.setPointerCapture(ev.pointerId);
  };
  const onPointerMove = (ev: React.PointerEvent<SVGSVGElement>) => {
    const p = pan.current;
    if (!p) return;
    const dx = ev.clientX - p.startX;
    const dy = ev.clientY - p.startY;
    if (Math.abs(dx) + Math.abs(dy) > 3) p.moved = true;
    if (p.moved) setView((v) => ({ ...v, x: p.viewX + dx, y: p.viewY + dy }));
  };
  const onPointerUp = () => {
    const p = pan.current;
    pan.current = null;
    if (p && !p.moved) setSelection([]);
  };

  const selectHandler = (id: string) => (ev: React.PointerEvent) => {
    if (ev.button !== 0) return;
    ev.stopPropagation();
    if (ev.ctrlKey || ev.metaKey || ev.shiftKey) {
      setSelection(selection.includes(id) ? selection.filter((s) => s !== id) : [...selection, id]);
    } else {
      setSelection([id]);
    }
  };

  const nodeById = useMemo(() => new Map<string, ThermalNode>(project.nodes.map((n) => [n.id, n])), [project.nodes]);
  const selected = useMemo(() => new Set(selection), [selection]);

  const wires: React.ReactNode[] = [];
  const symbols: React.ReactNode[] = [];
  for (const el of project.elements) {
    const a = nodeById.get(el.a);
    if (!a) continue;
    if (isTwoTerminal(el)) {
      const b = nodeById.get(el.b);
      if (!b) continue;
      const [ra, rb] = routeTwoTerminal(el, a, b);
      wires.push(<path key={`${el.id}-a`} d={toSvgPath(ra)} className="wire" />);
      wires.push(<path key={`${el.id}-b`} d={toSvgPath(rb)} className="wire" />);
      symbols.push(
        <TwoTerminalSymbol key={el.id} el={el} a={a} b={b} selected={selected.has(el.id)} onPointerDown={selectHandler(el.id)} />,
      );
    } else if (isOneTerminal(el)) {
      wires.push(<path key={`${el.id}-a`} d={toSvgPath(routeOneTerminal(el, a))} className="wire" />);
      symbols.push(<OneTerminalSymbol key={el.id} el={el} selected={selected.has(el.id)} onPointerDown={selectHandler(el.id)} />);
    }
  }

  const g = GRID_SIZE * view.scale;

  return (
    <div className="canvas-wrap">
      <svg
        ref={svgRef}
        className="canvas"
        onPointerDown={onBackgroundPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        role="img"
        aria-label="Zeichenfläche des Ersatzschaltbilds"
      >
        <defs>
          <pattern id="grid" width={g} height={g} patternUnits="userSpaceOnUse" x={view.x} y={view.y}>
            <circle cx={0.75} cy={0.75} r={0.75} className="grid-dot" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#grid)" />
        <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
          <g>{wires}</g>
          <g>{symbols}</g>
          <g>
            {project.nodes.map((n) => (
              <NodeSymbol key={n.id} node={n} selected={selected.has(n.id)} onPointerDown={selectHandler(n.id)} />
            ))}
          </g>
        </g>
      </svg>
      {project.nodes.length === 0 && (
        <div className="canvas-empty">
          <p>Das Projekt ist noch leer.</p>
          <p className="muted">Zum Ausprobieren: Menü „Beispiel laden“.</p>
        </div>
      )}
      <div className="canvas-controls">
        <button type="button" onClick={() => setView((v) => ({ ...v, scale: Math.min(MAX_SCALE, v.scale * 1.2) }))} title="Vergrößern">
          +
        </button>
        <button type="button" onClick={() => setView((v) => ({ ...v, scale: Math.max(MIN_SCALE, v.scale / 1.2) }))} title="Verkleinern">
          −
        </button>
        <button type="button" onClick={fitToView} title="Alles anzeigen">
          ⤢
        </button>
      </div>
    </div>
  );
}
