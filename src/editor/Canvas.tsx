/**
 * Zeichenfläche (SVG): Anzeige, Auswahl, Platzieren, Verbinden, Verschieben,
 * Zoom und Verschieben der Ansicht.
 *
 * Bedienung:
 * - Mausrad: Zoom · mittlere Maustaste oder Leertaste + Ziehen: Ansicht verschieben
 * - Auswahl-Werkzeug: Klick wählt, Ziehen verschiebt, Ziehen auf leerer Fläche = Rahmenauswahl
 * - Alt gedrückt halten: Einrasthilfe vorübergehend aus
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addNode,
  addOneTerminal,
  addTwoTerminal,
  checkRename,
  GRID,
  itemPosition,
  itemsInRect,
  movedCopy,
  moveItems,
  renameItem,
  rotateItems,
} from '../model/edit';
import {
  ELEMENT_INFO,
  isOneTerminal,
  isTwoTerminal,
  ONE_TERMINAL_TYPES,
  TWO_TERMINAL_TYPES,
  type OneTerminalType,
  type Project,
  type ThermalNode,
  type TwoTerminalType,
} from '../model/types';
import { copySelection, cutSelection, deleteSelection, duplicateSelection, paste } from '../store/editActions';
import { useProjectStore, type Tool } from '../store/projectStore';
import { NameEditor } from './NameEditor';
import { SelectionBar } from './SelectionBar';
import { routeOneTerminal, routeTwoTerminal, toSvgPath, type Point } from './routing';
import { snapPoint, type Guide } from './snap';
import { NodeSymbol, OneTerminalSymbol, TwoTerminalSymbol, type NodeResult } from './Symbols';
import { temperatureColor } from '../ui/colors';
import { formatNumber } from '../ui/format';
import { t, tr } from '../i18n';

export const GRID_SIZE = GRID;
const MIN_SCALE = 0.25;
const MAX_SCALE = 4;
/** Fangbereich der Einrasthilfe in Bildschirm-Pixeln. */
const SNAP_PX = 8;
/** Ab dieser Mausbewegung (px) wird aus einem Klick ein Ziehen. */
const DRAG_START_PX = 3;

export interface Viewport {
  x: number;
  y: number;
  scale: number;
}

type Gesture =
  | { kind: 'pan'; startX: number; startY: number; viewX: number; viewY: number }
  | { kind: 'press'; id: string; startX: number; startY: number; startWorld: Point }
  | { kind: 'move'; ids: Set<string>; origin: Point; startWorld: Point }
  | { kind: 'marquee'; startWorld: Point; additive: boolean; base: string[] };

const isTwoTerminalTool = (t: Tool): t is TwoTerminalType => (TWO_TERMINAL_TYPES as readonly string[]).includes(t);
const isOneTerminalTool = (t: Tool): t is OneTerminalType => (ONE_TERMINAL_TYPES as readonly string[]).includes(t);

function boundingBox(project: Project) {
  const pts = [...project.nodes, ...project.elements];
  if (pts.length === 0) return null;
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

function allPositions(project: Project, exclude?: ReadonlySet<string>): Point[] {
  const out: Point[] = [];
  for (const n of project.nodes) if (!exclude?.has(n.id)) out.push({ x: n.x, y: n.y });
  for (const e of project.elements) if (!exclude?.has(e.id)) out.push({ x: e.x, y: e.y });
  return out;
}

export function Canvas({ onViewportChange }: { onViewportChange?: (v: Viewport) => void }) {
  const project = useProjectStore((s) => s.project);
  const selection = useProjectStore((s) => s.selection);
  const tool = useProjectStore((s) => s.tool);
  const connectFrom = useProjectStore((s) => s.connectFrom);
  const loadId = useProjectStore((s) => s.loadId);
  const { setSelection, commit, setConnectFrom, setNotice } = useProjectStore.getState();

  const svgRef = useRef<SVGSVGElement>(null);
  const [view, setView] = useState<Viewport>({ x: 40, y: 40, scale: 1 });
  const viewRef = useRef(view);
  viewRef.current = view;

  const gesture = useRef<Gesture | null>(null);
  const [move, setMove] = useState<{ ids: Set<string>; delta: Point } | null>(null);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [marquee, setMarquee] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [cursor, setCursor] = useState<Point | null>(null);
  const [ghost, setGhost] = useState<Point | null>(null);
  const [editing, setEditing] = useState<{ id: string; created: boolean } | null>(null);
  const spaceDown = useRef(false);
  const lastPress = useRef<{ id: string; time: number } | null>(null);
  const [panning, setPanning] = useState(false);

  useEffect(() => onViewportChange?.(view), [view, onViewportChange]);

  // Beim Werkzeugwechsel Vorschauen zurücksetzen
  useEffect(() => {
    setGhost(null);
    setGuides([]);
  }, [tool]);

  const toWorld = useCallback((clientX: number, clientY: number): Point => {
    const rect = svgRef.current!.getBoundingClientRect();
    const v = viewRef.current;
    return { x: (clientX - rect.left - v.x) / v.scale, y: (clientY - rect.top - v.y) / v.scale };
  }, []);

  const snapOpts = (alt: boolean) => ({ grid: GRID, threshold: SNAP_PX / viewRef.current.scale, enabled: !alt });

  // ---------- Ansicht einpassen ----------
  const fitToView = useCallback(() => {
    const svg = svgRef.current;
    const box = boundingBox(useProjectStore.getState().project);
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
  }, []);

  useEffect(() => {
    fitToView();
    setEditing(null);
  }, [loadId, fitToView]);

  // ---------- Mausrad / Touchpad ----------
  // Mausrad und Zwei-Finger-Zoom (Strg) zoomen; Umschalt + Rad sowie
  // Touchpad-Wischen mit seitlichem Anteil verschieben die Ansicht.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (ev: WheelEvent) => {
      ev.preventDefault();
      const unit = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? svg.clientHeight : 1;
      const dx = ev.deltaX * unit;
      const dy = ev.deltaY * unit;
      if (!ev.ctrlKey && (ev.shiftKey || dx !== 0)) {
        // Umschalt + Rad: senkrechtes Rad bewegt waagerecht
        const [px, py] = ev.shiftKey && dx === 0 ? [dy, 0] : [dx, dy];
        setView((v) => ({ ...v, x: v.x - px, y: v.y - py }));
        return;
      }
      const rect = svg.getBoundingClientRect();
      const mx = ev.clientX - rect.left;
      const my = ev.clientY - rect.top;
      setView((v) => {
        const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale * Math.exp(-dy * (ev.ctrlKey ? 0.01 : 0.0015))));
        const k = scale / v.scale;
        return { scale, x: mx - (mx - v.x) * k, y: my - (my - v.y) * k };
      });
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, []);

  const zoomBy = (factor: number) => {
    const rect = svgRef.current!.getBoundingClientRect();
    const mx = rect.width / 2;
    const my = rect.height / 2;
    setView((v) => {
      const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale * factor));
      const k = scale / v.scale;
      return { scale, x: mx - (mx - v.x) * k, y: my - (my - v.y) * k };
    });
  };

  // ---------- Tastatur ----------
  useEffect(() => {
    const isTyping = (t: EventTarget | null) =>
      t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      const s = useProjectStore.getState();
      if (e.key === ' ') {
        spaceDown.current = true;
        setPanning(true);
        e.preventDefault();
        return;
      }
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      // Pfeiltasten verschieben die Ansicht (mit Umschalt weiter)
      const arrows: Record<string, [number, number]> = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
      if (e.key in arrows && !mod && !e.altKey) {
        e.preventDefault();
        const step = e.shiftKey ? 300 : 80;
        const [ax, ay] = arrows[e.key];
        setView((v) => ({ ...v, x: v.x + ax * step, y: v.y + ay * step }));
        return;
      }
      if (key === 'h' && !mod && !e.altKey) {
        s.setTool('pan');
        return;
      }
      if (mod && !e.shiftKey && !e.altKey && ['c', 'x', 'v', 'd'].includes(key)) {
        if (key === 'v') {
          e.preventDefault();
          paste();
        } else if (s.selection.length > 0) {
          e.preventDefault();
          if (key === 'c') copySelection();
          else if (key === 'x') cutSelection();
          else duplicateSelection();
        } else if (key === 'd') {
          e.preventDefault(); // Browser-Lesezeichen nicht auslösen
        }
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && s.selection.length > 0) {
        e.preventDefault();
        deleteSelection();
      } else if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey && s.selection.length > 0) {
        let n = 0;
        const sel = s.selection;
        const p = s.project;
        if (p.elements.some((el) => sel.includes(el.id) && isTwoTerminal(el))) {
          s.commit((d) => void (n = rotateItems(d, sel)));
        }
        if (n === 0) s.setNotice({ kind: 'info', text: t('Drehen geht nur bei Widerständen und Fluidströmen.') });
      } else if (e.key === 'F2' && s.selection.length === 1) {
        e.preventDefault();
        setEditing({ id: s.selection[0], created: false });
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        s.setSelection([...s.project.nodes.map((n) => n.id), ...s.project.elements.map((el) => el.id)]);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ') {
        spaceDown.current = false;
        setPanning(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // ---------- Anlegen ----------
  const createNodeAt = (p: Point) => {
    let id = '';
    commit((d) => void (id = addNode(d, p).id));
    setSelection([id]);
    setEditing({ id, created: true });
  };

  const connectTo = (nodeId: string) => {
    if (!isTwoTerminalTool(tool)) return;
    if (!connectFrom) {
      setConnectFrom(nodeId);
      return;
    }
    if (connectFrom === nodeId) {
      setConnectFrom(null);
      return;
    }
    const nodes = useProjectStore.getState().project.nodes;
    const a = nodes.find((n) => n.id === connectFrom);
    const b = nodes.find((n) => n.id === nodeId);
    setConnectFrom(null);
    if (!a || !b) return;
    let id = '';
    commit((d) => void (id = addTwoTerminal(d, tool, a, b).id));
    setSelection([id]);
    setEditing({ id, created: true });
  };

  const attachTo = (nodeId: string) => {
    if (!isOneTerminalTool(tool)) return;
    const node = useProjectStore.getState().project.nodes.find((n) => n.id === nodeId);
    if (!node) return;
    const p = useProjectStore.getState().project;
    if (tool === 'TSRC' && p.elements.some((e) => e.type === 'TSRC' && e.a === nodeId)) {
      setNotice({ kind: 'error', text: t('Knoten „{name}“ hat schon eine Temperaturquelle.', { name: node.name }) });
      return;
    }
    let id = '';
    commit((d) => void (id = addOneTerminal(d, tool, node).id));
    setSelection([id]);
    setEditing({ id, created: true });
  };

  // ---------- Zeiger-Ereignisse ----------
  /** Zeiger festhalten; schlägt bei bereits beendeten Zeigern fehl – dann ohne. */
  const capture = (pointerId: number) => {
    try {
      svgRef.current?.setPointerCapture(pointerId);
    } catch {
      // ignorieren
    }
  };

  const startPan = (ev: React.PointerEvent) => {
    const v = viewRef.current;
    gesture.current = { kind: 'pan', startX: ev.clientX, startY: ev.clientY, viewX: v.x, viewY: v.y };
    capture(ev.pointerId);
    setPanning(true);
  };

  /** Offenes Namensfeld abschließen, bevor etwas Neues passiert. */
  const finishEditing = () => {
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.closest('.name-editor')) active.blur();
  };

  const onBackgroundPointerDown = (ev: React.PointerEvent<SVGSVGElement>) => {
    finishEditing();
    // Ansicht verschieben: mittlere/rechte Maustaste, Leertaste + Ziehen oder Werkzeug „Verschieben“
    if (ev.button === 1 || ev.button === 2 || (ev.button === 0 && (spaceDown.current || tool === 'pan'))) {
      ev.preventDefault();
      startPan(ev);
      return;
    }
    if (ev.button !== 0) return;
    const world = toWorld(ev.clientX, ev.clientY);
    if (tool === 'select') {
      const additive = ev.ctrlKey || ev.metaKey || ev.shiftKey;
      gesture.current = { kind: 'marquee', startWorld: world, additive, base: additive ? selection : [] };
      capture(ev.pointerId);
    } else if (tool === 'node') {
      ev.preventDefault(); // Fokus nicht an die Fläche verlieren (Namensfeld)
      createNodeAt(snapPoint(world, allPositions(project), snapOpts(ev.altKey)).point);
      setGhost(null);
      setGuides([]);
    } else if (isTwoTerminalTool(tool) && connectFrom) {
      setConnectFrom(null);
    } else if (isTwoTerminalTool(tool) || isOneTerminalTool(tool)) {
      setNotice({ kind: 'info', text: t('Bitte auf einen Knoten klicken.') });
    }
  };

  const onItemPointerDown = (id: string, isNode: boolean) => (ev: React.PointerEvent) => {
    if (ev.button === 1 || ev.button === 2 || spaceDown.current || tool === 'pan') return; // an die Fläche weiterreichen (Ansicht verschieben)
    if (ev.button !== 0) return;
    ev.stopPropagation();
    ev.preventDefault();
    finishEditing();
    if (tool === 'select') {
      // Doppelklick selbst erkennen: wegen Pointer-Capture kommt dblclick nicht am Symbol an
      const now = performance.now();
      const last = lastPress.current;
      lastPress.current = { id, time: now };
      if (last && last.id === id && now - last.time < 400) {
        lastPress.current = null;
        setSelection([id]);
        setEditing({ id, created: false });
        return;
      }
      if (ev.ctrlKey || ev.metaKey || ev.shiftKey) {
        setSelection(selection.includes(id) ? selection.filter((s) => s !== id) : [...selection, id]);
        return;
      }
      if (!selection.includes(id)) setSelection([id]);
      gesture.current = { kind: 'press', id, startX: ev.clientX, startY: ev.clientY, startWorld: toWorld(ev.clientX, ev.clientY) };
      capture(ev.pointerId);
    } else if (isNode && isTwoTerminalTool(tool)) {
      connectTo(id);
    } else if (isNode && isOneTerminalTool(tool)) {
      attachTo(id);
    }
  };

  const onPointerMove = (ev: React.PointerEvent<SVGSVGElement>) => {
    const g = gesture.current;
    const world = toWorld(ev.clientX, ev.clientY);

    if (!g) {
      if (tool === 'node') {
        const r = snapPoint(world, allPositions(project), snapOpts(ev.altKey));
        setGhost(r.point);
        setGuides(r.guides);
      } else if (connectFrom) {
        setCursor(world);
      }
      return;
    }

    if (g.kind === 'pan') {
      setView((v) => ({ ...v, x: g.viewX + ev.clientX - g.startX, y: g.viewY + ev.clientY - g.startY }));
    } else if (g.kind === 'press') {
      if (Math.abs(ev.clientX - g.startX) + Math.abs(ev.clientY - g.startY) < DRAG_START_PX) return;
      const sel = useProjectStore.getState().selection;
      const ids = new Set(sel.includes(g.id) ? sel : [g.id]);
      const origin = itemPosition(project, g.id);
      if (!origin) return;
      gesture.current = { kind: 'move', ids, origin, startWorld: g.startWorld };
      onPointerMove(ev);
    } else if (g.kind === 'move') {
      const raw = { x: g.origin.x + world.x - g.startWorld.x, y: g.origin.y + world.y - g.startWorld.y };
      const r = snapPoint(raw, allPositions(project, g.ids), snapOpts(ev.altKey));
      setMove({ ids: g.ids, delta: { x: r.point.x - g.origin.x, y: r.point.y - g.origin.y } });
      setGuides(r.guides);
    } else if (g.kind === 'marquee') {
      setMarquee({ x1: g.startWorld.x, y1: g.startWorld.y, x2: world.x, y2: world.y });
    }
  };

  const onPointerUp = (ev: React.PointerEvent<SVGSVGElement>) => {
    const g = gesture.current;
    gesture.current = null;
    setPanning(spaceDown.current);
    if (!g) return;
    if (g.kind === 'move') {
      const delta = move?.delta;
      if (delta && (delta.x !== 0 || delta.y !== 0)) commit((d) => moveItems(d, g.ids, delta));
      setMove(null);
      setGuides([]);
    } else if (g.kind === 'press') {
      setSelection([g.id]);
    } else if (g.kind === 'marquee') {
      const world = toWorld(ev.clientX, ev.clientY);
      const rect = { x1: g.startWorld.x, y1: g.startWorld.y, x2: world.x, y2: world.y };
      const tiny = Math.abs(rect.x2 - rect.x1) + Math.abs(rect.y2 - rect.y1) < DRAG_START_PX / viewRef.current.scale;
      if (tiny) {
        if (!g.additive) setSelection([]);
      } else {
        const ids = itemsInRect(project, rect);
        setSelection(g.additive ? [...new Set([...g.base, ...ids])] : ids);
      }
      setMarquee(null);
    }
  };

  const onPointerLeave = () => {
    if (!gesture.current) {
      setGhost(null);
      if (tool === 'node') setGuides([]);
    }
  };

  // ---------- Darstellung ----------
  const shown = useMemo(() => (move ? movedCopy(project, move.ids, move.delta) : project), [project, move]);
  const nodeById = useMemo(() => new Map<string, ThermalNode>(shown.nodes.map((n) => [n.id, n])), [shown.nodes]);

  // Ergebnisse der letzten Rechnung einblenden (nur wenn sie zum aktuellen Stand passen)
  const simulation = useProjectStore((s) => s.simulation);
  const timeIndex = useProjectStore((s) => s.timeIndex);
  // Dynamisch: Farbskala über den ganzen Zeitraum, damit Farben zwischen Zeitpunkten vergleichbar sind
  const transientRange = useMemo(() => {
    if (simulation?.kind !== 'transient') return null;
    let min = Infinity;
    let max = -Infinity;
    for (const arr of simulation.result.temperatures.values()) {
      for (const v of arr) {
        if (v < min) min = v;
        if (v > max) max = v;
      }
    }
    return { min, max };
  }, [simulation]);
  const overlay = useMemo(() => {
    if (!simulation || simulation.kind === 'failed' || simulation.project !== project) return null;
    let temperatures: Map<string, number>;
    let flows: Map<string, number>;
    let min: number;
    let max: number;
    if (simulation.kind === 'steady') {
      ({ temperatures, flows } = simulation.result);
      const temps = [...temperatures.values()];
      min = Math.min(...temps);
      max = Math.max(...temps);
    } else {
      const i = Math.min(timeIndex, simulation.result.times.length - 1);
      temperatures = new Map([...simulation.result.temperatures].map(([id, arr]) => [id, arr[i]]));
      flows = new Map([...simulation.result.flows].map(([id, arr]) => [id, arr[i]]));
      ({ min, max } = transientRange!);
    }
    const nodes = new Map<string, NodeResult>();
    for (const [id, t] of temperatures) {
      nodes.set(id, { text: `${formatNumber(Number(t.toFixed(1)))} °C`, color: temperatureColor(t, min, max) });
    }
    const elements = new Map<string, string>();
    for (const [id, q] of flows) elements.set(id, `Q̇ = ${formatNumber(Number(q.toFixed(1)))} W`);
    return { nodes, elements };
  }, [simulation, project, timeIndex, transientRange]);
  const selected = useMemo(() => new Set(selection), [selection]);

  const wires: React.ReactNode[] = [];
  const symbols: React.ReactNode[] = [];
  for (const el of shown.elements) {
    const a = nodeById.get(el.a);
    if (!a) continue;
    if (isTwoTerminal(el)) {
      const b = nodeById.get(el.b);
      if (!b) continue;
      const [ra, rb] = routeTwoTerminal(el, a, b);
      wires.push(<path key={`${el.id}-a`} d={toSvgPath(ra)} className="wire" />);
      wires.push(<path key={`${el.id}-b`} d={toSvgPath(rb)} className="wire" />);
      symbols.push(
        <TwoTerminalSymbol
          key={el.id}
          el={el}
          a={a}
          b={b}
          selected={selected.has(el.id)}
          result={overlay?.elements.get(el.id)}
          onPointerDown={onItemPointerDown(el.id, false)}
        />,
      );
    } else if (isOneTerminal(el)) {
      wires.push(<path key={`${el.id}-a`} d={toSvgPath(routeOneTerminal(el, a))} className="wire" />);
      symbols.push(
        <OneTerminalSymbol
          key={el.id}
          el={el}
          selected={selected.has(el.id)}
          result={overlay?.elements.get(el.id)}
          onPointerDown={onItemPointerDown(el.id, false)}
        />,
      );
    }
  }

  const fromNode = connectFrom ? nodeById.get(connectFrom) : undefined;
  const g = GRID * view.scale;
  const editPos = editing ? itemPosition(shown, editing.id) : null;
  const editItem = editing ? (shown.nodes.find((n) => n.id === editing.id) ?? shown.elements.find((e) => e.id === editing.id)) : null;
  const connectMode = isTwoTerminalTool(tool) || isOneTerminalTool(tool);

  return (
    <div className="canvas-wrap">
      <svg
        ref={svgRef}
        className={`canvas tool-${connectMode ? 'connect' : tool}${panning ? ' panning' : ''}`}
        onPointerDown={onBackgroundPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={onPointerLeave}
        onContextMenu={(e) => e.preventDefault()}
        role="application"
        aria-label={t('Zeichenfläche des Ersatzschaltbilds')}
      >
        <defs>
          <pattern id="grid" width={g} height={g} patternUnits="userSpaceOnUse" x={view.x} y={view.y}>
            <circle cx={0.75} cy={0.75} r={0.75} className="grid-dot" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#grid)" />
        <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
          <g>{wires}</g>
          {fromNode && cursor && (
            <path d={`M${fromNode.x} ${fromNode.y} L${cursor.x} ${cursor.y}`} className="connect-preview" />
          )}
          <g>{symbols}</g>
          <g>
            {shown.nodes.map((n) => (
              <NodeSymbol
                key={n.id}
                node={n}
                selected={selected.has(n.id)}
                nodeResult={overlay?.nodes.get(n.id)}
                extraClass={n.id === connectFrom ? 'pending' : undefined}
                onPointerDown={onItemPointerDown(n.id, true)}
              />
            ))}
          </g>
          {ghost && <circle cx={ghost.x} cy={ghost.y} r={6} className="ghost-node" />}
          <g className="guides">
            {guides.map((gd, i) => (
              <GuideLine key={i} guide={gd} scale={view.scale} />
            ))}
          </g>
          {marquee && (
            <rect
              className="marquee"
              x={Math.min(marquee.x1, marquee.x2)}
              y={Math.min(marquee.y1, marquee.y2)}
              width={Math.abs(marquee.x2 - marquee.x1)}
              height={Math.abs(marquee.y2 - marquee.y1)}
            />
          )}
        </g>
      </svg>

      {editing && editPos && editItem && (
        <NameEditor
          key={editing.id}
          initial={editItem.name}
          title={'type' in editItem ? t('Name {what}', { what: tr(ELEMENT_INFO[editItem.type].label) }) : t('Name Knoten')}
          left={editPos.x * view.scale + view.x}
          top={editPos.y * view.scale + view.y}
          validate={(name) => checkRename(useProjectStore.getState().project, editing.id, name)}
          onCommit={(name) => {
            if (name !== editItem.name) commit((d) => renameItem(d, editing.id, name), { merge: editing.created });
            setEditing(null);
          }}
          onCancel={() => setEditing(null)}
        />
      )}

      {project.nodes.length === 0 && tool !== 'node' && (
        <div className="canvas-empty">
          <p>{t('Das Projekt ist noch leer.')}</p>
          <p className="muted">
            {t('Links das Werkzeug „Knoten“ wählen und auf die Fläche klicken – oder oben unter „Beispiele“ ein fertiges Projekt laden.')}
          </p>
        </div>
      )}
      <SelectionBar />
      <div className="canvas-controls">
        <button type="button" onClick={() => zoomBy(1.2)} title={t('Vergrößern')}>
          +
        </button>
        <button type="button" onClick={() => zoomBy(1 / 1.2)} title={t('Verkleinern')}>
          −
        </button>
        <button type="button" onClick={fitToView} title={t('Alles anzeigen')}>
          ⤢
        </button>
      </div>
    </div>
  );
}

function GuideLine({ guide, scale }: { guide: Guide; scale: number }) {
  const { from, to } = guide;
  if (guide.kind === 'align') {
    return <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} className="guide-align" strokeWidth={1 / scale} />;
  }
  // Maßlinie etwas neben die Objektreihe legen, damit sie nichts verdeckt
  const horizontal = from.y === to.y;
  const shift = 26 / scale;
  const a = horizontal ? { x: from.x, y: from.y + shift } : { x: from.x + shift, y: from.y };
  const b = horizontal ? { x: to.x, y: to.y + shift } : { x: to.x + shift, y: to.y };
  const t = 5 / scale;
  const ticks = horizontal
    ? `M${a.x} ${a.y - t} L${a.x} ${a.y + t} M${b.x} ${b.y - t} L${b.x} ${b.y + t}`
    : `M${a.x - t} ${a.y} L${a.x + t} ${a.y} M${b.x - t} ${b.y} L${b.x + t} ${b.y}`;
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  return (
    <g className="guide-spacing" strokeWidth={1.2 / scale}>
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
      <path d={ticks} />
      {guide.label && (
        <text
          x={horizontal ? mx : mx + 6 / scale}
          y={horizontal ? my + 13 / scale : my + 4 / scale}
          fontSize={11 / scale}
          textAnchor={horizontal ? 'middle' : 'start'}
        >
          {guide.label}
        </text>
      )}
    </g>
  );
}
